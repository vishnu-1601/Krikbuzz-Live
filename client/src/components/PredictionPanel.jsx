import { useEffect, useState } from 'react';
import { Trophy, Lock, Flame, CheckCircle2 } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';

const BUCKETS = [
  { id: '0-5', label: '0–5' },
  { id: '6-10', label: '6–10' },
  { id: '11+', label: '11+' },
];

export default function PredictionPanel({
  matchId = 'demo',
  scoreboard,
  leaderboard,
  lastScoredEvent,
  onOpenAuth,
}) {
  const { user, token } = useAuth();
  const [myPredictions, setMyPredictions] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const upcomingOver = scoreboard?.upcomingOver ?? 1;
  const currentInning = scoreboard?.inning ?? 1;

  useEffect(() => {
    if (!token) {
      setMyPredictions([]);
      return;
    }
    apiRequest(`/api/matches/${matchId}/predictions/me`, { token })
      .then((res) => setMyPredictions(res.predictions || []))
      .catch(() => {});
  }, [matchId, token, lastScoredEvent]);

  const lockedForUpcoming = myPredictions.find(
    (p) => p.inning === currentInning && p.over_num === upcomingOver
  );

  async function handlePredict(bucket) {
    if (!user) {
      onOpenAuth();
      return;
    }
    setSubmitting(true);
    setError('');
    setSuccessMsg('');
    try {
      const res = await apiRequest(`/api/matches/${matchId}/predictions`, {
        method: 'POST',
        token,
        body: { innings: currentInning, over: upcomingOver, bucket },
      });
      setMyPredictions((prev) => [res.prediction, ...prev]);
      setSuccessMsg(`Locked "${bucket}" runs for Over #${upcomingOver + 1}!`);
    } catch (err) {
      setError(err.message || 'Could not lock prediction');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      aria-label="Predictions and Leaderboard"
      className="grid grid-cols-1 lg:grid-cols-2 gap-4"
    >
      {/* Prediction Card */}
      <div className="p-5 rounded-2xl glass-card space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Flame className="w-4 h-4 text-amber-400" aria-hidden="true" />
              Predict Over {upcomingOver + 1} Runs
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Pick the runs bucket before Over {upcomingOver + 1} begins. +10 exact, +3 adjacent.
            </p>
          </div>
          <span className="px-2 py-1 rounded-lg bg-slate-800 text-[11px] font-semibold text-emerald-400 shrink-0">
            Inn {currentInning} · Open
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {BUCKETS.map((bucket) => {
            const chosen = lockedForUpcoming?.bucket === bucket.id;
            const locked = Boolean(lockedForUpcoming) || submitting;
            return (
              <button
                key={bucket.id}
                type="button"
                disabled={locked}
                onClick={() => handlePredict(bucket.id)}
                className={`p-4 rounded-xl border text-center transition ${
                  chosen
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 ring-2 ring-emerald-500/30'
                    : lockedForUpcoming
                    ? 'bg-slate-900/50 border-slate-800 text-slate-500 cursor-not-allowed'
                    : 'bg-slate-900 border-slate-700 hover:border-emerald-500/60 hover:bg-slate-800 text-white disabled:opacity-50'
                }`}
              >
                <div className="text-lg font-black tabular-nums">{bucket.label}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  runs in over {upcomingOver + 1}
                </div>
              </button>
            );
          })}
        </div>

        {lockedForUpcoming && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
            <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              Locked! You predicted <strong>{lockedForUpcoming.bucket}</strong> runs for Over{' '}
              {upcomingOver + 1}. One prediction per over.
            </span>
          </div>
        )}

        {error && (
          <p role="alert" className="text-xs text-rose-400">
            {error}
          </p>
        )}
        {successMsg && !lockedForUpcoming && (
          <p role="status" className="flex items-center gap-1.5 text-xs text-emerald-400">
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            {successMsg}
          </p>
        )}

        {myPredictions.length > 0 && (
          <div className="pt-3 border-t border-slate-800 space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Your Recent Picks
            </h3>
            {myPredictions.slice(0, 5).map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between text-xs px-3 py-2 rounded-lg bg-slate-900"
              >
                <span className="text-slate-300 tabular-nums">
                  Inn {p.inning} · Over {p.over_num + 1}: Pred <strong>{p.bucket}</strong>
                  {p.scored_at ? ` · Actual ${p.actual_runs} runs` : ''}
                </span>
                {p.scored_at ? (
                  <span
                    className={`font-bold tabular-nums ${
                      p.points_awarded === 10
                        ? 'text-emerald-400'
                        : p.points_awarded === 3
                        ? 'text-amber-400'
                        : 'text-slate-500'
                    }`}
                  >
                    +{p.points_awarded} pts
                  </span>
                ) : (
                  <span className="text-amber-300 font-medium">Locked</span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Live Leaderboard */}
      <div className="p-5 rounded-2xl glass-card space-y-4">
        <h2 className="text-base font-bold text-white flex items-center gap-2">
          <Trophy className="w-4 h-4 text-amber-400" aria-hidden="true" />
          Live Leaderboard
        </h2>

        {leaderboard.length === 0 ? (
          <p className="text-xs text-slate-400 py-8 text-center">
            No fan scores yet. Lock a prediction to climb the board!
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-2">#</th>
                  <th className="py-2 px-2">Fan</th>
                  <th className="py-2 pl-2 text-right">Pts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {leaderboard.slice(0, 15).map((entry, idx) => {
                  const isYou = user?.id === entry.id;
                  return (
                    <tr key={entry.id} className={isYou ? 'bg-emerald-500/10' : ''}>
                      <td className="py-2.5 pr-2 font-bold text-slate-400 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-2 font-semibold text-white">
                        @{entry.username}
                        {isYou && (
                          <span className="ml-1.5 text-[10px] text-emerald-400">(You)</span>
                        )}
                      </td>
                      <td className="py-2.5 pl-2 text-right font-black text-amber-300 tabular-nums">
                        {entry.total_points}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
