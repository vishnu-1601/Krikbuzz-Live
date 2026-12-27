import { useEffect, useRef, useState } from 'react';
import {
  Radio,
  Star,
  FileText,
  Users,
  Sparkles,
  Clock,
  MessageSquare,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import { apiRequest } from '../lib/api';

function getBallBadgeStyle(ball) {
  if (ball.is_wicket) return 'bg-rose-500 text-white border-rose-400 shadow-rose-500/30';
  if (ball.runs_bat === 6) return 'bg-blue-500 text-white border-blue-300 shadow-blue-500/30';
  if (ball.runs_bat === 4) return 'bg-cyan-500 text-slate-950 border-cyan-300 shadow-cyan-500/30';
  if (ball.extra_type === 'wide' || ball.extra_type === 'noball') {
    return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
  }
  const total = (ball.runs_bat || 0) + (ball.extras || 0);
  if (total === 0) return 'bg-slate-800 text-slate-400 border-slate-700';
  return 'bg-blue-600/80 text-white border-blue-400/50';
}

function getBallShortLabel(ball) {
  if (ball.is_wicket) return 'W';
  if (ball.extra_type === 'wide') return 'Wd';
  if (ball.extra_type === 'noball') return 'Nb';
  const total = (ball.runs_bat || 0) + (ball.extras || 0);
  return total === 0 ? '•' : String(total);
}

function getRightPillLabel(ball) {
  if (ball.is_wicket) return { text: 'WICKET', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40' };
  if (ball.runs_bat === 6) return { text: '6 runs', cls: 'bg-blue-500/20 text-blue-300 border-blue-400/40' };
  if (ball.runs_bat === 4) return { text: '4 runs', cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/40' };
  return null;
}

const SUB_TABS = [
  { id: 'commentary', label: 'Live Commentary', icon: Radio },
  { id: 'moments', label: 'Key Moments', icon: Star },
  { id: 'scorecard', label: 'Scorecard', icon: FileText },
  { id: 'stats', label: 'Player Stats', icon: Users },
];

export default function BallFeed({
  matchId = 'demo',
  balls,
  scoreboard,
  inningsSummary,
  onSummaryLoaded,
  onOpenChat,
  loading,
}) {
  const [subTab, setSubTab] = useState('commentary');
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState('');
  const summaryResetTimer = useRef(null);
  const summaryBeforeFetch = useRef(null);

  useEffect(() => () => {
    if (summaryResetTimer.current) clearTimeout(summaryResetTimer.current);
  }, []);

  const ordered = [...balls].reverse();
  const latestBall = ordered[0] || null;
  const keyMoments = ordered.filter(
    (b) => b.is_wicket || b.runs_bat === 4 || b.runs_bat === 6
  );

  async function handleFetchSummary() {
    if (!summaryResetTimer.current) summaryBeforeFetch.current = inningsSummary || null;
    setSummaryLoading(true);
    setSummaryError('');
    try {
      const res = await apiRequest(`/api/matches/${matchId}/summary`);
      onSummaryLoaded?.(res);
      if (summaryResetTimer.current) clearTimeout(summaryResetTimer.current);
      summaryResetTimer.current = setTimeout(() => {
        onSummaryLoaded?.(summaryBeforeFetch.current);
        summaryBeforeFetch.current = null;
        summaryResetTimer.current = null;
      }, 60_000);
    } catch (err) {
      setSummaryError(err.message || 'Failed to generate AI innings summary');
    } finally {
      setSummaryLoading(false);
    }
  }

  return (
    <section aria-label="Match feed and details" className="space-y-4">
      {/* Sub-navigation pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {SUB_TABS.map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap border transition ${
                active
                  ? 'bg-gradient-to-r from-blue-600 to-blue-500 text-white border-blue-400/40 shadow-lg shadow-blue-500/25'
                  : 'bg-[#0d1629]/80 text-slate-300 border-slate-800 hover:border-slate-700 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Prominent AI Commentary Card */}
      <div className="rounded-2xl p-4 sm:p-5 bg-gradient-to-r from-indigo-950/90 via-[#1b1f4b]/90 to-purple-950/85 border border-indigo-400/35 shadow-xl shadow-indigo-950/40">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-cyan-300" aria-hidden="true" />
              <h2 className="text-sm sm:text-base font-bold text-white">AI Commentary</h2>
            </div>

            <button
              type="button"
              disabled={summaryLoading}
              onClick={handleFetchSummary}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-500/25 hover:bg-indigo-500/40 border border-indigo-300/30 text-[11px] font-semibold text-indigo-100 disabled:opacity-50 transition"
            >
              <RefreshCw className={`w-3 h-3 ${summaryLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{summaryLoading ? 'Summarizing...' : 'Innings Summary'}</span>
            </button>
          </div>

            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              {inningsSummary?.summary
                ? inningsSummary.summary
                : latestBall?.commentary
                ? latestBall.commentary
                : 'AI commentary is standing by for the next live delivery.'}
            </p>

            {summaryError && (
              <p role="alert" className="text-xs text-rose-300">
                {summaryError}
              </p>
            )}

          {inningsSummary?.highlights?.length > 0 && (
            <ul className="pt-1.5 space-y-1 text-xs text-indigo-100/90 border-t border-indigo-400/20">
              {inningsSummary.highlights.map((h, i) => (
                <li key={i} className="flex items-start gap-1.5">
                  <span className="text-cyan-300 font-bold">•</span>
                  <span>{h}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Sub-tab 1 & 2: Ball-by-Ball Commentary / Key Moments */}
      {(subTab === 'commentary' || subTab === 'moments') && (
        <div className="space-y-2.5" aria-live="polite">
          {loading ? (
            <div className="space-y-2.5" aria-busy="true">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-16 animate-pulse rounded-xl glass-card" />
              ))}
            </div>
          ) : (subTab === 'moments' ? keyMoments : ordered).length === 0 ? (
            <div className="p-8 rounded-2xl glass-card text-center space-y-2">
              <Clock className="w-7 h-7 text-slate-500 mx-auto" aria-hidden="true" />
              <p className="text-sm text-slate-300 font-medium">
                {subTab === 'moments'
                  ? 'No boundaries or wickets recorded yet.'
                  : 'Waiting for the first delivery...'}
              </p>
            </div>
          ) : (
            (subTab === 'moments' ? keyMoments : ordered).map((ball) => {
              const pill = getRightPillLabel(ball);
              return (
                <article
                  key={ball.seq}
                  className="px-4 py-3 rounded-xl glass-card hover:border-cyan-400/35 transition flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span
                      className={`w-9 h-9 rounded-full inline-flex items-center justify-center text-xs font-black border shadow-md shrink-0 tabular-nums ${getBallBadgeStyle(
                        ball
                      )}`}
                    >
                      {getBallShortLabel(ball)}
                    </span>
                    <span className="text-xs font-mono text-slate-400 w-9 shrink-0 tabular-nums">
                      {ball.over_num}.{ball.ball_in_over}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">
                        {ball.bowler} to {ball.batter}
                      </div>
                      {ball.commentary ? (
                        <p className="text-xs sm:text-sm text-slate-300 leading-snug">
                          {ball.commentary}
                        </p>
                      ) : (
                        <p className="text-xs text-cyan-400/75 animate-pulse">
                          Generating AI commentary...
                        </p>
                      )}
                    </div>
                  </div>

                  {pill && (
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold border shrink-0 ${pill.cls}`}
                    >
                      {pill.text}
                    </span>
                  )}
                </article>
              );
            })
          )}
        </div>
      )}

      {/* Sub-tab 3: Scorecard */}
      {subTab === 'scorecard' && (
        <div className="rounded-2xl glass-card p-4 space-y-4">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-300 mb-2">
              Batting — {scoreboard?.teamBatting || 'IND'}
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-2">Batter</th>
                    <th className="py-2 px-2 text-right">R</th>
                    <th className="py-2 px-2 text-right">B</th>
                    <th className="py-2 px-2 text-right">4s</th>
                    <th className="py-2 px-2 text-right">6s</th>
                    <th className="py-2 pl-2 text-right">SR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {(scoreboard?.batters || []).map((b) => (
                    <tr key={b.name}>
                      <td className="py-2 pr-2 font-semibold text-white">
                        {b.name} {!b.out && <span className="text-emerald-400">*</span>}
                      </td>
                      <td className="py-2 px-2 text-right font-bold text-white tabular-nums">{b.runs}</td>
                      <td className="py-2 px-2 text-right text-slate-300 tabular-nums">{b.balls}</td>
                      <td className="py-2 px-2 text-right text-slate-300 tabular-nums">{b.fours}</td>
                      <td className="py-2 px-2 text-right text-slate-300 tabular-nums">{b.sixes}</td>
                      <td className="py-2 pl-2 text-right text-cyan-300 tabular-nums">
                        {b.balls ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300 mb-2">
              Bowling — {scoreboard?.teamBowling || 'AUS'}
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-2">Bowler</th>
                    <th className="py-2 px-2 text-right">O</th>
                    <th className="py-2 px-2 text-right">R</th>
                    <th className="py-2 px-2 text-right">W</th>
                    <th className="py-2 pl-2 text-right">Econ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {(scoreboard?.bowlers || []).map((bw) => (
                    <tr key={bw.name}>
                      <td className="py-2 pr-2 font-semibold text-white">{bw.name}</td>
                      <td className="py-2 px-2 text-right text-slate-300 tabular-nums">{bw.overs}</td>
                      <td className="py-2 px-2 text-right text-slate-300 tabular-nums">{bw.runsConceded}</td>
                      <td className="py-2 px-2 text-right font-bold text-amber-300 tabular-nums">{bw.wickets}</td>
                      <td className="py-2 pl-2 text-right text-cyan-300 tabular-nums">
                        {bw.legalBalls ? ((bw.runsConceded / bw.legalBalls) * 6).toFixed(2) : '0.00'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Sub-tab 4: Player Stats */}
      {subTab === 'stats' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-2xl glass-card p-4 space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-300">
              Top Batters
            </h3>
            {(scoreboard?.batters || []).length === 0 ? (
              <p className="text-xs text-slate-400">No batting data yet.</p>
            ) : (
              [...(scoreboard?.batters || [])]
                .sort((a, b) => b.runs - a.runs)
                .slice(0, 4)
                .map((b) => (
                  <div key={b.name} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-800/60 last:border-none">
                    <span className="font-semibold text-white">{b.name}</span>
                    <span className="text-slate-300 tabular-nums">
                      <strong className="text-emerald-400">{b.runs}</strong> ({b.balls}b · {b.fours}×4 {b.sixes}×6)
                    </span>
                  </div>
                ))
            )}
          </div>

          <div className="rounded-2xl glass-card p-4 space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300">
              Top Bowlers
            </h3>
            {(scoreboard?.bowlers || []).length === 0 ? (
              <p className="text-xs text-slate-400">No bowling data yet.</p>
            ) : (
              [...(scoreboard?.bowlers || [])]
                .sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded)
                .slice(0, 4)
                .map((bw) => (
                  <div key={bw.name} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-800/60 last:border-none">
                    <span className="font-semibold text-white">{bw.name}</span>
                    <span className="text-slate-300 tabular-nums">
                      <strong className="text-amber-300">{bw.wickets}/{bw.runsConceded}</strong> ({bw.overs} ov)
                    </span>
                  </div>
                ))
            )}
          </div>
        </div>
      )}

      {/* Bottom Fan Chat CTA */}
      <div className="rounded-2xl px-4 py-3 bg-gradient-to-r from-indigo-950/85 via-blue-950/75 to-purple-950/85 border border-indigo-400/30 flex flex-wrap items-center justify-between gap-3 shadow-lg">
        <div className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-white">
          <MessageSquare className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
          <span>Join the live chat and be part of the match!</span>
        </div>
        <button
          type="button"
          onClick={onOpenChat}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-slate-900/90 hover:bg-slate-800 border border-indigo-300/40 text-xs font-bold text-white transition"
        >
          <span>Open Fan Chat</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
