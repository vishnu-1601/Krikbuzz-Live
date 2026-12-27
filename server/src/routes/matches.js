import { Router } from 'express';
import { z } from 'zod';
import { supabaseAdmin } from '../db/supabaseClient.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { computeScoreboard, buildInningsSnapshot } from '../utils/scoreboard.js';
import { PREDICTION_BUCKETS } from '../utils/scoring.js';
import { SlidingWindowRateLimiter } from '../utils/rateLimiter.js';
import { moderateChatMessage, askMatchAI, generateInningsSummary } from '../services/geminiService.js';

export function createMatchesRouter({ hub, simulator }) {
  const router = Router();
  const chatRateLimiter = new SlidingWindowRateLimiter({ maxRequests: 5, windowMs: 10_000 });

  // GET /api/matches — List all matches
  router.get('/', async (_req, res) => {
    try {
      const { data, error } = await supabaseAdmin
        .from('matches')
        .select('*')
        .order('updated_at', { ascending: false });

      if (error) throw error;
      return res.json({ matches: data || [] });
    } catch (err) {
      console.error('[matches] GET / error:', err);
      return res.status(500).json({ error: 'Failed to load matches' });
    }
  });

  // GET /api/matches/:id/balls?since=<seq> — Ordered balls strictly after `since`
  router.get('/:id/balls', async (req, res) => {
    const matchId = req.params.id;
    const sinceParam = req.query.since;
    const since = sinceParam !== undefined ? Number(sinceParam) : 0;

    if (!Number.isInteger(since) || since < 0) {
      return res.status(400).json({ error: 'Query parameter "since" must be a non-negative integer' });
    }

    try {
      const { data, error } = await supabaseAdmin
        .from('balls')
        .select('*')
        .eq('match_id', matchId)
        .gt('seq', since)
        .order('seq', { ascending: true });

      if (error) throw error;
      return res.json({ matchId, since, balls: data || [] });
    } catch (err) {
      console.error('[matches] GET /:id/balls error:', err);
      return res.status(500).json({ error: 'Failed to load balls' });
    }
  });

  // GET /api/matches/:id — Match state, scoreboard, and recent balls
  router.get('/:id', async (req, res) => {
    const matchId = req.params.id;
    try {
      const { data: match, error: matchErr } = await supabaseAdmin
        .from('matches')
        .select('*')
        .eq('id', matchId)
        .single();

      if (matchErr || !match) {
        return res.status(404).json({ error: 'Match not found' });
      }

      const { data: balls, error: ballsErr } = await supabaseAdmin
        .from('balls')
        .select('*')
        .eq('match_id', matchId)
        .gte('seq', match.cycle_start_seq)
        .order('seq', { ascending: true });

      if (ballsErr) throw ballsErr;

      const scoreboard = computeScoreboard(balls || [], match);
      return res.json({
        match,
        scoreboard,
        balls: (balls || []).slice(-60),
      });
    } catch (err) {
      console.error('[matches] GET /:id error:', err);
      return res.status(500).json({ error: 'Failed to load match state' });
    }
  });

  // GET /api/matches/:id/leaderboard
  router.get('/:id/leaderboard', async (_req, res) => {
    try {
      const { data, error } = await supabaseAdmin
        .from('profiles')
        .select('id, username, total_points')
        .order('total_points', { ascending: false })
        .limit(15);

      if (error) throw error;
      return res.json({ leaderboard: data || [] });
    } catch (err) {
      console.error('[matches] leaderboard error:', err);
      return res.status(500).json({ error: 'Failed to load leaderboard' });
    }
  });

  // GET /api/matches/:id/predictions/me
  router.get('/:id/predictions/me', requireAuth, async (req, res) => {
    try {
      const { data, error } = await supabaseAdmin
        .from('predictions')
        .select('*')
        .eq('match_id', req.params.id)
        .eq('user_id', req.user.id)
        .order('locked_at', { ascending: false })
        .limit(20);

      if (error) throw error;
      return res.json({ predictions: data || [] });
    } catch (err) {
      console.error('[matches] GET predictions/me error:', err);
      return res.status(500).json({ error: 'Failed to load predictions' });
    }
  });

  // POST /api/matches/:id/predictions — Lock 1 prediction per fan per upcoming over
  const predictionSchema = z
    .object({
      innings: z.number().int().min(1).max(2).optional(),
      over: z.number().int().min(0).optional(),
      over_num: z.number().int().min(0).optional(),
      bucket: z.enum(PREDICTION_BUCKETS),
    })
    .refine((d) => d.over !== undefined || d.over_num !== undefined, {
      message: 'over is required',
    });

  router.post('/:id/predictions', requireAuth, async (req, res) => {
    const parsed = predictionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Valid innings, over, and bucket (0-5, 6-10, 11+) required',
      });
    }

    const matchId = req.params.id;
    const { innings, over, over_num, bucket } = parsed.data;
    const targetOver = over !== undefined ? over : over_num;

    try {
      const { data: match, error: matchErr } = await supabaseAdmin
        .from('matches')
        .select('*')
        .eq('id', matchId)
        .single();

      if (matchErr || !match) {
        return res.status(404).json({ error: 'Match not found' });
      }

      const targetInnings = innings !== undefined ? innings : match.inning;
      if (targetInnings !== match.inning) {
        return res.status(400).json({
          error: `Predictions are only open for active innings #${match.inning}.`,
        });
      }

      const { data: balls } = await supabaseAdmin
        .from('balls')
        .select('*')
        .eq('match_id', matchId)
        .gte('seq', match.cycle_start_seq)
        .order('seq', { ascending: true });

      const board = computeScoreboard(balls || [], match);
      // Accept predictions only before the over starts (upcomingOver or later within totalOvers)
      const minOpenOver = board.legalBalls % 6 === 0 && board.legalBalls === 0 ? 0 : board.upcomingOver;
      if (targetOver < minOpenOver || targetOver >= match.total_overs) {
        return res.status(400).json({
          error: `Predictions are locked once an over starts. Open overs: ${minOpenOver}..${match.total_overs - 1}.`,
        });
      }

      const { data: inserted, error: insertErr } = await supabaseAdmin
        .from('predictions')
        .insert({
          match_id: matchId,
          user_id: req.user.id,
          inning: targetInnings,
          over_num: targetOver,
          bucket,
        })
        .select('*')
        .single();

      if (insertErr) {
        if (insertErr.code === '23505') {
          return res.status(409).json({ error: 'Prediction already locked for this over' });
        }
        throw insertErr;
      }

      return res.status(201).json({ prediction: inserted });
    } catch (err) {
      console.error('[matches] POST predictions error:', err);
      return res.status(500).json({ error: 'Failed to lock prediction' });
    }
  });

  // GET /api/matches/:id/chat
  router.get('/:id/chat', async (req, res) => {
    try {
      const { data, error } = await supabaseAdmin
        .from('chat_messages')
        .select('*')
        .eq('match_id', req.params.id)
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) throw error;
      return res.json({ messages: (data || []).reverse() });
    } catch (err) {
      console.error('[matches] GET chat error:', err);
      return res.status(500).json({ error: 'Failed to load chat' });
    }
  });

  // POST /api/matches/:id/chat — Rate-limited (5 msgs/10s) + Gemini moderation (HTTP 422)
  const chatSchema = z
    .object({
      text: z.string().trim().min(1, 'Message cannot be empty').max(300, 'Message too long (max 300 chars)').optional(),
      message: z.string().trim().min(1, 'Message cannot be empty').max(300, 'Message too long (max 300 chars)').optional(),
    })
    .refine((d) => Boolean(d.text || d.message), {
      message: 'Message text is required',
    });

  router.post('/:id/chat', requireAuth, async (req, res) => {
    const parsed = chatSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid message' });
    }

    const rate = chatRateLimiter.check(req.user.id);
    if (!rate.allowed) {
      res.set('Retry-After', String(rate.retryAfterSeconds));
      return res.status(429).json({
        error: `Rate limit exceeded (5 messages per 10s). Try again in ${rate.retryAfterSeconds}s.`,
        retryAfterSeconds: rate.retryAfterSeconds,
      });
    }

    const matchId = req.params.id;
    const message = parsed.data.text || parsed.data.message;

    try {
      const moderation = await moderateChatMessage(message);
      if (!moderation.allowed) {
        return res.status(422).json({
          error: 'Message blocked by moderation',
          reason: moderation.reason,
        });
      }

      const { data: saved, error: insertErr } = await supabaseAdmin
        .from('chat_messages')
        .insert({
          match_id: matchId,
          user_id: req.user.id,
          username: req.user.username,
          message,
        })
        .select('*')
        .single();

      if (insertErr) throw insertErr;

      hub.emitChatNew(matchId, { message: saved });
      return res.status(201).json({ message: saved });
    } catch (err) {
      console.error('[matches] POST chat error:', err);
      return res.status(500).json({ error: 'Failed to send chat message' });
    }
  });

  // POST /api/matches/:id/ask — "Ask the Match" strictly from stored DB state
  const askSchema = z.object({
    question: z.string().trim().min(2, 'Question is too short').max(300, 'Question too long'),
  });

  router.post('/:id/ask', async (req, res) => {
    const parsed = askSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid question' });
    }

    const matchId = req.params.id;
    try {
      const { data: match, error: matchErr } = await supabaseAdmin
        .from('matches')
        .select('*')
        .eq('id', matchId)
        .single();

      if (matchErr || !match) {
        return res.status(404).json({ error: 'Match not found' });
      }

      const { data: balls } = await supabaseAdmin
        .from('balls')
        .select('seq, inning, over_num, ball_in_over, is_legal, runs_bat, extras, extra_type, is_wicket, wicket_type, batter, bowler, commentary')
        .eq('match_id', matchId)
        .gte('seq', match.cycle_start_seq)
        .order('seq', { ascending: true });

      const allCycleBalls = balls || [];
      const scoreboard = computeScoreboard(allCycleBalls, match);

      const snapshot = {
        scoreboard,
        recentBalls: allCycleBalls.slice(-24),
        wicketsSummary: allCycleBalls
          .filter((b) => b.is_wicket)
          .map((b) => ({
            over: `${b.over_num}.${b.ball_in_over}`,
            batter: b.batter,
            bowler: b.bowler,
            wicketType: b.wicket_type,
          })),
      };

      const result = await askMatchAI(parsed.data.question, snapshot);
      return res.json(result);
    } catch (err) {
      console.error('[matches] POST ask error:', err);
      return res.status(500).json({ error: 'Ask the Match failed' });
    }
  });

  // GET /api/matches/:id/summary — Grounded AI Innings Summary
  router.get('/:id/summary', async (req, res) => {
    const matchId = req.params.id;
    const requestedInning = req.query.inning ? Number(req.query.inning) : null;

    try {
      const { data: match, error: matchErr } = await supabaseAdmin
        .from('matches')
        .select('*')
        .eq('id', matchId)
        .single();

      if (matchErr || !match) {
        return res.status(404).json({ error: 'Match not found' });
      }

      const targetMatch =
        requestedInning && (requestedInning === 1 || requestedInning === 2)
          ? { ...match, inning: requestedInning }
          : match;

      const { data: balls, error: ballsErr } = await supabaseAdmin
        .from('balls')
        .select('*')
        .eq('match_id', matchId)
        .gte('seq', match.cycle_start_seq)
        .order('seq', { ascending: true });

      if (ballsErr) throw ballsErr;

      const snapshot = buildInningsSnapshot(balls || [], targetMatch);
      const summaryData = await generateInningsSummary(snapshot);

      return res.json({
        matchId,
        inning: snapshot.scoreboard.inning,
        ...summaryData,
      });
    } catch (err) {
      console.error('[matches] GET summary error:', err);
      return res.status(500).json({ error: 'Failed to generate innings summary' });
    }
  });

  // POST /api/matches/:id/simulate — Admin-only simulator control
  const simulateSchema = z.object({
    action: z.enum(['step', 'start', 'pause', 'reset', 'speed']).default('step'),
    outcome: z.enum(['SIX', 'WICKET']).optional(),
    intervalMs: z.number().int().min(1000).max(5000).optional(),
  });

  router.post('/:id/simulate', requireAuth, requireAdmin, async (req, res) => {
    if (!simulator || req.params.id !== simulator.matchId) {
      return res.status(404).json({ error: 'Simulator not found for match' });
    }
    const parsed = simulateSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid simulate payload' });
    }

    const { action, outcome, intervalMs } = parsed.data;
    try {
      if (action === 'start') {
        const scoreboard = await simulator.setRunning(true);
        return res.json({ status: 'started', scoreboard });
      }
      if (action === 'pause') {
        const scoreboard = await simulator.setRunning(false);
        return res.json({ status: 'paused', scoreboard });
      }
      if (action === 'reset') {
        const scoreboard = await simulator.resetMatch();
        return res.json({ status: 'reset', scoreboard });
      }
      if (action === 'speed') {
        const updatedMs = simulator.setSpeed(intervalMs || 3000);
        return res.json({ status: 'speed_updated', intervalMs: updatedMs });
      }
      const result = await simulator.tick(true, outcome || null);
      return res.json({ status: 'stepped', result });
    } catch (err) {
      console.error('[matches] POST simulate error:', err);
      return res.status(500).json({ error: 'Simulate action failed' });
    }
  });

  return router;
}
