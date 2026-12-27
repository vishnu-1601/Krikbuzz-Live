/**
 * Compute authoritative scoreboard and player summaries from persisted ball rows.
 * Only balls belonging to the active cycle/inning (seq >= cycle_start_seq) are counted.
 */
export function computeScoreboard(balls, match) {
  const cycleStartSeq = match?.cycle_start_seq ?? 1;
  const activeInning = match?.inning ?? 1;

  const inningBalls = balls.filter(
    (b) => b.seq >= cycleStartSeq && b.inning === activeInning
  );

  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;

  const batterStats = new Map();
  const bowlerStats = new Map();

  for (const ball of inningBalls) {
    const ballRuns = (ball.runs_bat || 0) + (ball.extras || 0);
    runs += ballRuns;
    if (ball.is_wicket) wickets += 1;
    if (ball.is_legal) legalBalls += 1;

    // Batter summary
    if (!batterStats.has(ball.batter)) {
      batterStats.set(ball.batter, { name: ball.batter, runs: 0, balls: 0, fours: 0, sixes: 0, out: false });
    }
    const bat = batterStats.get(ball.batter);
    bat.runs += ball.runs_bat || 0;
    if (ball.extra_type !== 'wide') {
      bat.balls += 1;
    }
    if (ball.runs_bat === 4) bat.fours += 1;
    if (ball.runs_bat === 6) bat.sixes += 1;
    if (ball.is_wicket) bat.out = true;

    // Bowler summary
    if (!bowlerStats.has(ball.bowler)) {
      bowlerStats.set(ball.bowler, { name: ball.bowler, legalBalls: 0, runsConceded: 0, wickets: 0 });
    }
    const bowl = bowlerStats.get(ball.bowler);
    if (ball.is_legal) bowl.legalBalls += 1;
    if (ball.extra_type !== 'bye' && ball.extra_type !== 'legbye') {
      bowl.runsConceded += ballRuns;
    }
    if (ball.is_wicket && ball.wicket_type !== 'run out') {
      bowl.wickets += 1;
    }
  }

  const completedOvers = Math.floor(legalBalls / 6);
  const ballsInCurrentOver = legalBalls % 6;
  const overs = `${completedOvers}.${ballsInCurrentOver}`;
  const runRate = legalBalls > 0 ? ((runs / legalBalls) * 6).toFixed(2) : '0.00';

  // Upcoming over (0-indexed): if 0.0..0.5, current over is 0 and upcoming is 1
  const currentOver = completedOvers;
  const upcomingOver = completedOvers + 1;

  return {
    matchId: match?.id ?? 'demo',
    title: match?.title ?? 'Live Match',
    teamBatting: match?.team_batting ?? 'IND',
    teamBowling: match?.team_bowling ?? 'AUS',
    inning: activeInning,
    totalOvers: match?.total_overs ?? 20,
    targetRuns: match?.target_runs ?? null,
    status: match?.status ?? 'live',
    simRunning: Boolean(match?.sim_running),
    runs,
    wickets,
    legalBalls,
    overs,
    runRate,
    currentOver,
    upcomingOver,
    lastSeq: match?.current_seq ?? (inningBalls.length ? inningBalls[inningBalls.length - 1].seq : 0),
    batters: Array.from(batterStats.values()),
    bowlers: Array.from(bowlerStats.values()).map((b) => ({
      ...b,
      overs: `${Math.floor(b.legalBalls / 6)}.${b.legalBalls % 6}`,
    })),
  };
}

/**
 * Build a grounded DB snapshot for AI Innings Summary & Ask the Match.
 */
export function buildInningsSnapshot(balls, match) {
  const scoreboard = computeScoreboard(balls, match);
  const inningBalls = balls.filter(
    (b) => b.seq >= (match?.cycle_start_seq ?? 1) && b.inning === scoreboard.inning
  );

  return {
    scoreboard,
    totalDeliveries: inningBalls.length,
    boundariesCount: inningBalls.filter((b) => b.runs_bat === 4 || b.runs_bat === 6).length,
    wicketsSummary: inningBalls
      .filter((b) => b.is_wicket)
      .map((b) => ({
        over: `${b.over_num}.${b.ball_in_over}`,
        batter: b.batter,
        bowler: b.bowler,
        wicketType: b.wicket_type,
      })),
  };
}
