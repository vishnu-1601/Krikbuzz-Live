import { useState } from 'react';
import { Sparkles, RefreshCw } from 'lucide-react';
import { apiRequest } from '../lib/api';

export default function InningsSummaryCard({
  matchId = 'demo',
  summaryData,
  onSummaryLoaded,
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleGenerateSummary() {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest(`/api/matches/${matchId}/summary`);
      onSummaryLoaded(res);
    } catch (err) {
      setError(err.message || 'Failed to load AI innings summary');
    } finally {
      setLoading(false);
    }
  }

  return (
    <section
      aria-label="AI Innings Summary"
      className="rounded-2xl bg-[#111827] border border-slate-800 p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-emerald-400" aria-hidden="true" />
          <h2 className="text-sm font-bold text-white">AI Innings Summary</h2>
          {summaryData?.inning && (
            <span className="px-2 py-0.5 rounded-full bg-slate-800 text-[10px] font-semibold text-emerald-400">
              Innings {summaryData.inning}
            </span>
          )}
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={handleGenerateSummary}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-semibold disabled:opacity-50 transition"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          {loading ? 'Summarizing...' : summaryData ? 'Refresh Summary' : 'Generate Summary'}
        </button>
      </div>

      {loading && !summaryData && (
        <div className="h-14 animate-pulse rounded-xl bg-slate-800/60" aria-busy="true" />
      )}

      {error && (
        <p role="alert" className="text-xs text-rose-400">
          {error}
        </p>
      )}

      {!loading && !error && !summaryData && (
        <p className="text-xs text-slate-400">
          Generate a grounded AI summary of the current innings, or it will appear automatically when the innings concludes.
        </p>
      )}

      {summaryData && (
        <div className="space-y-2.5" aria-live="polite">
          <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
            {summaryData.summary}
          </p>
          {summaryData.highlights?.length > 0 && (
            <ul className="space-y-1.5 border-t border-slate-800/80 pt-2.5">
              {summaryData.highlights.map((item, idx) => (
                <li key={idx} className="text-xs text-slate-300 flex items-start gap-2">
                  <span className="text-emerald-400 font-bold">•</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
