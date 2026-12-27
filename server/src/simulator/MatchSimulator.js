import { supabaseAdmin } from '../db/supabaseClient.js';
import { computeScoreboard, buildInningsSnapshot } from '../utils/scoreboard.js';
import { scorePrediction } from '../utils/scoring.js';
import { generateBallCommentary, generateInningsSummary } from '../services/geminiService.js';

const IND_BATTERS = [
  'R. Sharma', 'Y. Jaiswal', 'V. Kohli', 'S. Yadav', 'R. Pant',
  'H. Pandya', 'R. Jadeja', 'A. Patel', 'K. Yadav', 'J. Bumrah', 'A. Singh',
];

const AUS_BOWLERS = [
  'M. Starc', 'J. Hazlewood', 'P. Cummins', 'A. Zampa', 'G. Maxwell', 'M. Marsh',
];

const AUS_BATTERS = [
  'T. Head', 'M. Marsh', 'S. Smith', 'G. Maxwell', 'M. Stoinis',
  'T. David', 'M. Wade', 'P. Cummins', 'M. Starc', 'A. Zampa', 'J. Hazlewood',
];

const IND_BOWLERS = [
  'J. Bumrah', 'A. Singh', 'M. Siraj', 'H. Pandya', 'K. Yadav', 'R. Jadeja',
];

const WICKET_TYPES = ['caught', 'bowled', 'lbw', 'caught behind', 'run out'];

function pickDeliveryOutcome(forcedOutcome = null) {
  if (forcedOutcome === 'WICKET') {
    const wt = WICKET_TYPES[Math.floor(Math.random() * WICKET_TYPES.length)];
    return { isLegal: true, runsBat: 0, extras: 0, extraType: null, isWicket: true, wicketType: wt };
  }
  if (forcedOutcome === 'SIX') {
    return { isLegal: true, runsBat: 6, extras: 0, extraType: null, isWicket: false };
  }

  const r = Math.random();
  if (r < 0.05) return { isLegal: false, runsBat: 0, extras: 1, extraType: 'wide', isWicket: false };
  if (r < 0.07) return { isLegal: false, runsBat: 1, extras: 1, extraType: 'noball', isWicket: false };
  if (r < 0.13) {
    const wt = WICKET_TYPES[Math.floor(Math.random() * WICKET_TYPES.length)];
    return { isLegal: true, runsBat: 0, extras: 0, extraType: null, isWicket: true, wicketType: wt };
  }
  if (r < 0.42) return { isLegal: true, runsBat: 0, extras: 0, extraType: null, isWicket: false };
  if (r < 0.72) return { isLegal: true, runsBat: 1, extras: 0, extraType: null, isWicket: false };
  if (r < 0.84) return { isLegal: true, runsBat: 2, extras: 0, extraType: null, isWicket: false };
  if (r < 0.94) return { isLegal: true, runsBat: 4, extras: 0, extraType: null, isWicket: false };
  return { isLegal: true, runsBat: 6, extras: 0, extraType: null, isWicket: false };
}

export class MatchSimulator {
  constructor({ matchId = 'demo', intervalMs = 3000, hub }) {
    this.matchId = matchId;
    this.intervalMs = intervalMs;
    this.hub = hub;
    this.timer = null;
    this.busy = false;
  }

  async start() {
    await this.ensureDemoMatch();
    const match = await this.loadMatch();
    if (match?.sim_running) {
      this.scheduleLoop();
    }
  }

  scheduleLoop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => {
      this.tick().catch((err) => console.error('[simulator] tick error:', err));
    }, this.intervalMs);
  }

  async ensureDemoMatch() {
    const { data } = await supabaseAdmin
      .from('matches')
      .select('id')
      .eq('id', this.matchId)
      .maybeSingle();

    if (!data) {
      await supabaseAdmin.from('matches').insert({
        id: this.matchId,
        title: 'IND vs AUS - Live T20 Showcase',
        team_batting: 'IND',
        team_bowling: 'AUS',
        status: 'live',
        inning: 1,
        total_overs: 20,
        current_seq: 0,
        cycle_start_seq: 1,
        sim_running: true,
      });
    }
  }

  async loadMatch() {
    const { data, error } = await supabaseAdmin
      .from('matches')
      .select('*')
      .eq('id', this.matchId)
      .single();
    if (error) throw error;
    return data;
  }

  async setRunning(running) {
    const status = running ? 'live' : 'paused';
    const { data: updated, error } = await supabaseAdmin
      .from('matches')
      .update({ sim_running: running, status, updated_at: new Date().toISOString() })
      .eq('id', this.matchId)
      .select('*')
      .single();
    if (error) throw error;

    if (running) {
      this.scheduleLoop();
    } else if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }

    const scoreboard = await this.getCurrentScoreboard(updated);
    this.hub.emitMatchState(this.matchId, { scoreboard, intervalMs: this.intervalMs });
    return scoreboard;
  }

  setSpeed(intervalMs) {
    const clamped = Math.max(1000, Math.min(5000, Number(intervalMs) || 3000));
    this.intervalMs = clamped;
    if (this.timer) {
      this.scheduleLoop();
    }
    this.hub.emitMatchState(this.matchId, { intervalMs: this.intervalMs });
    return this.intervalMs;
  }

  async resetMatch() {
    const match = await this.loadMatch();
    const nextCycleStartSeq = (match.current_seq || 0) + 1;

    const { data: updated, error } = await supabaseAdmin
      .from('matches')
      .update({
        team_batting: 'IND',
        team_bowling: 'AUS',
        inning: 1,
        target_runs: null,
        cycle_start_seq: nextCycleStartSeq,
        status: match.sim_running ? 'live' : 'paused',
        updated_at: new Date().toISOString(),
      })
      .eq('id', this.matchId)
      .select('*')
      .single();
    if (error) throw error;

    const scoreboard = computeScoreboard([], updated);
    this.hub.emitMatchState(this.matchId, { scoreboard, reset: true });
    return scoreboard;
  }

  async getCurrentScoreboard(matchRow) {
    const match = matchRow || (await this.loadMatch());
    const { data: balls } = await supabaseAdmin
      .from('balls')
      .select('*')
      .eq('match_id', this.matchId)
      .gte('seq', match.cycle_start_seq)
      .order('seq', { ascending: true });

    return computeScoreboard(balls || [], match);
  }

  async tick(forceStep = false, forcedOutcome = null) {
    if (this.busy) return null;
    this.busy = true;

    try {
      let match = await this.loadMatch();
      if (!forceStep && !match.sim_running) {
        return null;
      }

      const { data: cycleBalls } = await supabaseAdmin
        .from('balls')
        .select('*')
        .eq('match_id', this.matchId)
        .gte('seq', match.cycle_start_seq)
        .order('seq', { ascending: true });

      const currentBalls = cycleBalls || [];
      let board = computeScoreboard(currentBalls, match);

      // Check if current inning / match has completed and loop seamlessly
      const inningEnded =
        board.wickets >= 10 ||
        board.legalBalls >= match.total_overs * 6 ||
        (match.inning === 2 && match.target_runs && board.runs >= match.target_runs);

      if (inningEnded) {
        // Non-blocking AI summary for the completed innings
        const completedSnapshot = buildInningsSnapshot(currentBalls, match);
        this.emitInningsSummaryAsync(completedSnapshot);

        if (match.inning === 1) {
          // Switch to 2nd innings
          const { data: nextInningMatch } = await supabaseAdmin
            .from('matches')
            .update({
              inning: 2,
              team_batting: match.team_bowling,
              team_bowling: match.team_batting,
              target_runs: board.runs + 1,
              updated_at: new Date().toISOString(),
            })
            .eq('id', this.matchId)
            .select('*')
            .single();
          match = nextInningMatch;
          board = computeScoreboard(currentBalls, match);
          this.hub.emitMatchState(this.matchId, { scoreboard: board });
        } else {
          // Endless loop: start fresh match cycle while keeping seq monotonic
          const nextCycleStart = (match.current_seq || 0) + 1;
          const { data: loopedMatch } = await supabaseAdmin
            .from('matches')
            .update({
              inning: 1,
              team_batting: 'IND',
              team_bowling: 'AUS',
              target_runs: null,
              cycle_start_seq: nextCycleStart,
              updated_at: new Date().toISOString(),
            })
            .eq('id', this.matchId)
            .select('*')
            .single();
          match = loopedMatch;
          board = computeScoreboard([], match);
          this.hub.emitMatchState(this.matchId, { scoreboard: board, reset: true });
        }
      }

      const battersPool = match.team_batting === 'IND' ? IND_BATTERS : AUS_BATTERS;
      const bowlersPool = match.team_bowling === 'AUS' ? AUS_BOWLERS : IND_BOWLERS;

      const batterIndex = Math.min(board.wickets, battersPool.length - 1);
      const batter = battersPool[batterIndex];
      const overNum = Math.floor(board.legalBalls / 6);
      const bowler = bowlersPool[overNum % bowlersPool.length];

      const outcome = pickDeliveryOutcome(forcedOutcome);
      const nextLegalCount = board.legalBalls + (outcome.isLegal ? 1 : 0);
      const ballInOver = outcome.isLegal
        ? ((nextLegalCount - 1) % 6) + 1
        : (board.legalBalls % 6) + 1;

      const nextSeq = (match.current_seq || 0) + 1;

      const newBallRow = {
        match_id: this.matchId,
        seq: nextSeq,
        inning: match.inning,
        over_num: overNum,
        ball_in_over: ballInOver,
        is_legal: outcome.isLegal,
        runs_bat: outcome.runsBat,
        extras: outcome.extras,
        extra_type: outcome.extraType,
        is_wicket: outcome.isWicket,
        wicket_type: outcome.wicketType || null,
        batter,
        bowler,
        commentary: null,
      };

      const { data: insertedBall, error: insertErr } = await supabaseAdmin
        .from('balls')
        .insert(newBallRow)
        .select('*')
        .single();

      if (insertErr) throw insertErr;

      await supabaseAdmin
        .from('matches')
        .update({ current_seq: nextSeq, updated_at: new Date().toISOString() })
        .eq('id', this.matchId);

      const updatedBalls = [...currentBalls, insertedBall];
      const updatedScoreboard = computeScoreboard(updatedBalls, {
        ...match,
        current_seq: nextSeq,
      });

      // M3: Fan out immediately (<1s) before AI commentary completes
      this.hub.emitBallNew(this.matchId, {
        ball: insertedBall,
        scoreboard: updatedScoreboard,
      });

      // M6(a): Non-blocking 1-line AI commentary using only ball data
      this.attachCommentaryAsync(insertedBall);

      // M4: If this was the 6th legal ball of the over, score locked predictions
      if (outcome.isLegal && nextLegalCount % 6 === 0) {
        await this.scoreOverPredictions(match, overNum, updatedBalls);
      }

      return { ball: insertedBall, scoreboard: updatedScoreboard };
    } finally {
      this.busy = false;
    }
  }

  async emitInningsSummaryAsync(snapshot) {
    try {
      const summary = await generateInningsSummary(snapshot);
      this.hub.emitInningsSummary(this.matchId, {
        matchId: this.matchId,
        inning: snapshot.scoreboard.inning,
        ...summary,
      });
    } catch (err) {
      console.warn('[simulator] async innings summary error:', err.message);
    }
  }

  async attachCommentaryAsync(ball) {
    try {
      const commentary = await generateBallCommentary(ball);
      await supabaseAdmin
        .from('balls')
        .update({ commentary })
        .eq('id', ball.id);

      this.hub.emitBallCommentary(this.matchId, {
        matchId: this.matchId,
        seq: ball.seq,
        ballId: ball.id,
        commentary,
      });
    } catch (err) {
      console.warn('[simulator] async commentary error:', err.message);
    }
  }

  async scoreOverPredictions(match, completedOverNum, cycleBalls) {
    const overBalls = cycleBalls.filter(
      (b) => b.inning === match.inning && b.over_num === completedOverNum
    );
    const actualRuns = overBalls.reduce(
      (sum, b) => sum + (b.runs_bat || 0) + (b.extras || 0),
      0
    );

    const { data: pendingPredictions, error } = await supabaseAdmin
      .from('predictions')
      .select('id, user_id, bucket')
      .eq('match_id', this.matchId)
      .eq('inning', match.inning)
      .eq('over_num', completedOverNum)
      .is('scored_at', null);

    if (error || !pendingPredictions?.length) {
      this.hub.emitPredictionsScored(this.matchId, {
        inning: match.inning,
        overNum: completedOverNum,
        actualRuns,
        results: [],
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const results = [];

    for (const pred of pendingPredictions) {
      const { actualBucket, points } = scorePrediction(pred.bucket, actualRuns);

      await supabaseAdmin
        .from('predictions')
        .update({
          actual_runs: actualRuns,
          points_awarded: points,
          scored_at: nowIso,
        })
        .eq('id', pred.id);

      if (points > 0) {
        const { data: profile } = await supabaseAdmin
          .from('profiles')
          .select('total_points')
          .eq('id', pred.user_id)
          .single();

        if (profile) {
          await supabaseAdmin
            .from('profiles')
            .update({ total_points: (profile.total_points || 0) + points })
            .eq('id', pred.user_id);
        }
      }

      results.push({
        predictionId: pred.id,
        userId: pred.user_id,
        predictedBucket: pred.bucket,
        actualBucket,
        actualRuns,
        points,
      });
    }

    this.hub.emitPredictionsScored(this.matchId, {
      inning: match.inning,
      overNum: completedOverNum,
      actualRuns,
      results,
    });

    const { data: leaderboard } = await supabaseAdmin
      .from('profiles')
      .select('id, username, total_points')
      .order('total_points', { ascending: false })
      .limit(15);

    this.hub.emitLeaderboardUpdate(this.matchId, {
      leaderboard: leaderboard || [],
    });
  }
}
