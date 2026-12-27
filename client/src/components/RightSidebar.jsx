import { BarChart2, Lightbulb, TrendingUp, Flame, Target, Trophy } from 'lucide-react';

function computeWinProbability(scoreboard) {
  if (!scoreboard) return 50;
  const { runs, wickets, legalBalls, totalOvers, targetRuns } = scoreboard;
  const totalBalls = (totalOvers || 20) * 6;
  const ballsRemaining = Math.max(0, totalBalls - legalBalls);

  if (targetRuns && targetRuns > 0) {
    const need = Math.max(0, targetRuns - runs);
    if (need === 0) return 100;
    if (wickets >= 10 || ballsRemaining === 0) return 0;
    const crr = legalBalls > 0 ? (runs / legalBalls) * 6 : 7.5;
    const rrr = (need / ballsRemaining) * 6;
    const rateDiff = crr - rrr;
    const wicketPenalty = wickets * 4.5;
    const raw = 58 + rateDiff * 6 - wicketPenalty;
    return Math.max(5, Math.min(95, Math.round(raw)));
  }

  // 1st innings batting strength indicator
  const crr = legalBalls > 0 ? (runs / legalBalls) * 6 : 7.0;
  const raw = 50 + (crr - 7.5) * 5 - wickets * 4;
  return Math.max(10, Math.min(90, Math.round(raw)));
}

export default function RightSidebar({ scoreboard, balls = [] }) {
  const activeBalls = balls.filter(
    (b) => !scoreboard || b.inning === scoreboard.inning
  );
  const foursCount = activeBalls.filter((b) => b.runs_bat === 4).length;
  const sixesCount = activeBalls.filter((b) => b.runs_bat === 6).length;

  const totalBalls = (scoreboard?.totalOvers ?? 20) * 6;
  const ballsRemaining = Math.max(0, totalBalls - (scoreboard?.legalBalls ?? 0));
  const needRuns =
    scoreboard?.targetRuns != null
      ? Math.max(0, scoreboard.targetRuns - scoreboard.runs)
      : null;

  const reqRunRate =
    needRuns !== null && ballsRemaining > 0
      ? ((needRuns / ballsRemaining) * 6).toFixed(2)
      : '—';

  const winProb = computeWinProbability(scoreboard);

  const topBatter = scoreboard?.batters?.length
    ? [...scoreboard.batters].sort((a, b) => b.runs - a.runs)[0]
    : null;

  const teamBat = scoreboard?.teamBatting || 'IND';
  const teamBowl = scoreboard?.teamBowling || 'AUS';

  return (
    <aside aria-label="Match statistics and live insights" className="space-y-4">
      {/* Match Stats Card */}
      <section className="rounded-2xl glass-card p-4 space-y-3.5">
        <div className="flex items-center gap-2">
          <BarChart2 className="w-4 h-4 text-cyan-400" aria-hidden="true" />
          <h2 className="text-sm font-bold text-white">Match Stats</h2>
        </div>

        {/* Team Comparison Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="text-blue-400">{teamBat}</span>
            <span className="text-amber-400">{teamBowl}</span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden flex">
            <div
              className="h-full bg-gradient-to-r from-blue-500 to-cyan-400 transition-all duration-500"
              style={{ width: `${winProb}%` }}
            />
            <div
              className="h-full bg-gradient-to-r from-amber-400 to-yellow-500 transition-all duration-500"
              style={{ width: `${100 - winProb}%` }}
            />
          </div>
        </div>

        <div className="divide-y divide-slate-800/70 text-xs">
          <div className="py-2 flex items-center justify-between font-bold">
            <span className="text-white tabular-nums">
              {scoreboard ? `${scoreboard.runs}/${scoreboard.wickets}` : '0/0'}
            </span>
            <span className="text-slate-400 font-medium">Score</span>
            <span className="text-slate-200 tabular-nums">
              {scoreboard?.targetRuns ? scoreboard.targetRuns - 1 : '1st Inn'}
            </span>
          </div>

          <div className="py-2 flex items-center justify-between">
            <span className="text-slate-200 font-semibold tabular-nums">
              {scoreboard?.overs ?? '0.0'}
            </span>
            <span className="text-slate-400">Overs</span>
            <span className="text-slate-300 tabular-nums">
              {scoreboard?.totalOvers ?? 20}.0
            </span>
          </div>

          <div className="py-2 flex items-center justify-between">
            <span className="text-cyan-300 font-semibold tabular-nums">
              {scoreboard?.runRate ?? '0.00'}
            </span>
            <span className="text-slate-400">Run Rate</span>
            <span className="text-slate-300 tabular-nums">{reqRunRate}</span>
          </div>

          <div className="py-2 flex items-center justify-between">
            <span className="text-emerald-400 font-semibold tabular-nums">{foursCount}</span>
            <span className="text-slate-400">Fours (Recent)</span>
            <span className="text-slate-500 tabular-nums">—</span>
          </div>

          <div className="py-2 flex items-center justify-between">
            <span className="text-amber-400 font-semibold tabular-nums">{sixesCount}</span>
            <span className="text-slate-400">Sixes (Recent)</span>
            <span className="text-slate-500 tabular-nums">—</span>
          </div>
        </div>
      </section>

      {/* Live Insights Card */}
      <section className="rounded-2xl glass-card p-4 space-y-3.5">
        <div className="flex items-center gap-2">
          <Lightbulb className="w-4 h-4 text-amber-400" aria-hidden="true" />
          <h2 className="text-sm font-bold text-white">Live Insights</h2>
        </div>

        {/* Win Probability Box */}
        <div className="rounded-xl p-3.5 bg-gradient-to-br from-emerald-950/80 to-slate-900/90 border border-emerald-500/30 space-y-2.5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5 text-emerald-400" aria-hidden="true" />
            </div>
            <div>
              <div className="text-xs text-slate-300">
                {teamBat}&apos;s {needRuns !== null ? 'win probability' : 'momentum'}
              </div>
              <div className="text-lg font-extrabold text-white tabular-nums">
                is now {winProb}%
              </div>
            </div>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 transition-all duration-500"
              style={{ width: `${winProb}%` }}
            />
          </div>
        </div>

        {/* Grounded Observations */}
        <ul className="space-y-2.5 text-xs">
          <li className="flex items-start gap-2.5">
            <Flame className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span className="text-slate-200 leading-snug">
              {topBatter
                ? `${topBatter.name} leads with ${topBatter.runs} runs (${topBatter.balls} balls)`
                : 'Waiting for batters to build an innings'}
            </span>
          </li>

          <li className="flex items-start gap-2.5">
            <Target className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span className="text-slate-200 leading-snug">
              {needRuns !== null
                ? `Need ${needRuns} runs in ${ballsRemaining} balls`
                : `${ballsRemaining} legal balls remaining in Innings ${scoreboard?.inning ?? 1}`}
            </span>
          </li>

          <li className="flex items-start gap-2.5">
            <Trophy className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span className="text-slate-200 leading-snug">
              Current run rate: <strong className="text-cyan-300">{scoreboard?.runRate ?? '0.00'}</strong> ·{' '}
              {scoreboard?.wickets ?? 0} wicket{(scoreboard?.wickets ?? 0) === 1 ? '' : 's'} down
            </span>
          </li>
        </ul>
      </section>
    </aside>
  );
}
