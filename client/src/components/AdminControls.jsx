import { useState } from 'react';
import { Play, Pause, RotateCcw, Shield } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';

export default function AdminControls({ scoreboard, intervalMs = 3000 }) {
  const { user, token } = useAuth();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');

  if (!user || user.role !== 'admin') {
    return null;
  }

  async function runAction(action, body = undefined) {
    setBusy(true);
    setFeedback('');
    try {
      await apiRequest(`/api/admin/simulator/${action}`, {
        method: 'POST',
        token,
        body,
      });
      setFeedback(`Simulator: ${action} executed`);
    } catch (err) {
      setFeedback(err.message || `Failed to ${action}`);
    } finally {
      setBusy(false);
    }
  }

  const isRunning = Boolean(scoreboard?.simRunning);

  return (
    <section
      aria-label="Admin simulator controls"
      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/30"
    >
      <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
        <Shield className="w-4 h-4" aria-hidden="true" />
        <span>Admin Simulator Controls</span>
        {feedback && <span className="text-[11px] font-normal text-slate-300">· {feedback}</span>}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => runAction(isRunning ? 'pause' : 'start')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-white disabled:opacity-40 transition"
        >
          {isRunning ? (
            <>
              <Pause className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
              Pause
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              Resume
            </>
          )}
        </button>

        <div className="inline-flex rounded-lg bg-slate-900 border border-slate-700 overflow-hidden text-xs">
          {[1000, 3000, 5000].map((ms) => (
            <button
              key={ms}
              type="button"
              disabled={busy}
              onClick={() => runAction('speed', { intervalMs: ms })}
              className={`px-2.5 py-1.5 font-semibold transition ${
                intervalMs === ms
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {ms / 1000}s
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => runAction('step', { outcome: 'SIX' })}
          className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 text-xs font-bold disabled:opacity-40 transition"
        >
          + Trigger Six
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => runAction('step', { outcome: 'WICKET' })}
          className="px-3 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 text-red-300 text-xs font-bold disabled:opacity-40 transition"
        >
          + Trigger Wicket
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => runAction('reset')}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-semibold disabled:opacity-40 transition"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          Reset
        </button>
      </div>
    </section>
  );
}
