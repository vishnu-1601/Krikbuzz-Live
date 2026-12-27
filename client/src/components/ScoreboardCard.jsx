function TeamFlag({ code }) {
  const isIndia = code === 'IND';
  const src = isIndia ? '/flags/indian_flag.png' : '/flags/australia_flag.png';
  const alt = isIndia ? 'India flag' : 'Australia flag';

  return (
    <div className="w-[52px] h-9 sm:w-[88px] sm:h-[60px] rounded-xl overflow-hidden border border-white/65 shadow-md shrink-0 bg-white/55 flex items-center justify-center">
      <img
        src={src}
        alt={alt}
        className="w-full h-full object-contain"
      />
    </div>
  );
}

const TEAM_NAMES = {
  IND: 'India',
  AUS: 'Australia',
};

export default function ScoreboardCard({ scoreboard, balls = [] }) {
  if (!scoreboard) {
    return (
      <section
        aria-label="Live Scoreboard"
        className="rounded-2xl glass-card p-6"
      >
        <div className="h-32 animate-pulse rounded-xl bg-slate-800/60" />
      </section>
    );
  }

  const activeBatters = (scoreboard.batters || []).filter((b) => !b.out).slice(-2);
  const striker = activeBatters[activeBatters.length - 1] || null;
  const lastBall = balls.length > 0 ? balls[balls.length - 1] : null;
  const currentBowler =
    (lastBall && (scoreboard.bowlers || []).find((bw) => bw.name === lastBall.bowler)) ||
    (scoreboard.bowlers && scoreboard.bowlers[scoreboard.bowlers.length - 1]) ||
    null;

  const totalBalls = (scoreboard.totalOvers || 20) * 6;
  const ballsRemaining = Math.max(0, totalBalls - scoreboard.legalBalls);
  const needRuns =
    scoreboard.targetRuns != null
      ? Math.max(0, scoreboard.targetRuns - scoreboard.runs)
      : null;

  return (
    <section
      aria-label="Live Scoreboard"
      aria-live="polite"
      className="overflow-hidden rounded-2xl border border-white/60 shadow-2xl backdrop-blur-[3px]"
      style={{
        backgroundImage: 'linear-gradient(rgba(255,255,255,0.12), rgba(255,255,255,0.12)), url(/images/cricket-stadium.jpg)',
        backgroundSize: 'cover',
        backgroundPosition: 'center 78%',
      }}
    >
      {/* Hero Score Banner */}
      <div className="relative min-h-[164px] px-4 py-4 sm:px-6">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(56,189,248,0.1),transparent_65%)] pointer-events-none" />

        <div className="relative grid min-h-[132px] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto_minmax(0,1fr)] sm:gap-4">
          {/* Batting team */}
          <div className="flex min-w-0 flex-col items-center gap-2 text-center sm:flex-row sm:justify-start sm:gap-4 sm:text-left">
            <TeamFlag code={scoreboard.teamBatting} />
            <div className="min-w-0">
              <div className="text-base sm:text-xl font-extrabold text-white tracking-tight drop-shadow-sm">
                {scoreboard.teamBatting}
              </div>
              <div className="text-xs font-semibold text-white drop-shadow-sm">
                {TEAM_NAMES[scoreboard.teamBatting] || scoreboard.teamBatting}
              </div>
            </div>
          </div>

          <div className="px-1 text-center sm:px-3">
            <div className="whitespace-nowrap text-4xl sm:text-6xl lg:text-7xl font-black tracking-tight text-white tabular-nums leading-none drop-shadow-sm">
              {scoreboard.runs}/{scoreboard.wickets}
            </div>
            <div className="text-sm sm:text-base font-bold text-white tabular-nums mt-2 drop-shadow-sm">
              ({scoreboard.overs} ov)
            </div>
          </div>

          <div className="hidden sm:flex h-9 w-9 items-center justify-center rounded-full border border-white/70 bg-slate-950/30 text-xs font-black uppercase tracking-wider text-white shadow-sm">
            vs
          </div>

          {/* Bowling team */}
          <div className="flex min-w-0 flex-col items-center gap-2 text-center sm:flex-row sm:justify-end sm:gap-4 sm:text-right">
            <div className="min-w-0 sm:order-1">
              <div className="text-base sm:text-xl font-extrabold text-white tracking-tight drop-shadow-sm">
                {scoreboard.teamBowling}
              </div>
              <div className="text-xs font-semibold text-white drop-shadow-sm">
                {TEAM_NAMES[scoreboard.teamBowling] || scoreboard.teamBowling}
              </div>
            </div>
            <TeamFlag code={scoreboard.teamBowling} />
          </div>
        </div>
      </div>

      {/* Bottom Info Strip */}
      <div className="min-h-[66px] bg-white/45 backdrop-blur-[3px] border-t border-white/70 px-4 py-3 sm:px-6 flex flex-wrap items-center justify-between gap-2 text-sm">
        <div className="space-y-0.5">
          {striker ? (
            <div className="text-white tabular-nums drop-shadow-sm">
              <span className="font-bold text-white">{striker.name}</span>{' '}
              <span className="text-emerald-400">*</span>{' '}
              <span className="font-bold text-white">{striker.runs}</span> ({striker.balls})
            </div>
          ) : (
            <div className="text-white italic drop-shadow-sm">Waiting for striker...</div>
          )}
          {currentBowler && (
            <div className="text-white tabular-nums drop-shadow-sm">
              <span className="text-white font-semibold">{currentBowler.name}</span> (bow){' '}
              <span className="text-white font-semibold">
                {currentBowler.wickets}-{currentBowler.runsConceded}
              </span>{' '}
              ({currentBowler.overs})
            </div>
          )}
        </div>

        <div className="px-5 py-2 rounded-full bg-gradient-to-r from-blue-600/85 to-indigo-600/85 border border-blue-400/35 text-white font-semibold text-sm shadow-md shadow-blue-500/20 tabular-nums">
          {needRuns !== null
            ? `${TEAM_NAMES[scoreboard.teamBatting] || scoreboard.teamBatting} need ${needRuns} runs in ${ballsRemaining} balls`
            : `${TEAM_NAMES[scoreboard.teamBatting] || scoreboard.teamBatting} batting Â· ${ballsRemaining} balls left`}
        </div>

        <div className="flex items-center gap-3 text-white tabular-nums drop-shadow-sm">
          <span>
            RR: <strong className="text-white">{scoreboard.runRate}</strong>
          </span>
          <span className="text-white/65">|</span>
          <span>
            Target:{' '}
            <strong className="text-white">
              {scoreboard.targetRuns ?? '1st Inn'}
            </strong>
          </span>
        </div>
      </div>
    </section>
  );
}
