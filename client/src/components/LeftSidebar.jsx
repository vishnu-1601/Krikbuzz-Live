import { Trophy, ArrowRight, Info } from 'lucide-react';
import { useState } from 'react';

export default function LeftSidebar({
  tabs,
  activeTab,
  onSelectTab,
  chatCount = 0,
}) {
  const [aboutOpen, setAboutOpen] = useState(false);

  return (
    <aside
      aria-label="Primary sidebar"
      className="hidden lg:flex lg:flex-col lg:justify-between w-72 shrink-0 rounded-2xl glass-card p-5 h-full"
    >
      <div className="space-y-6">
        {/* Brand */}
        <div className="flex items-center gap-3 px-1">
          <img
            src="/images/krikbuzz-live-logo.png"
            alt=""
            aria-hidden="true"
            className="h-12 w-[72px] shrink-0 rounded-xl border border-white/20 bg-slate-950 object-contain p-0.5 shadow-md"
          />
          <h1 className="font-extrabold text-lg tracking-tight text-white leading-tight">
            Krikbuzz Live
          </h1>
        </div>

        {/* Navigation */}
        <nav aria-label="Dashboard sections" className="space-y-1.5">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-base font-semibold transition ${
                  active
                    ? 'bg-gradient-to-r from-blue-600/90 to-indigo-600/75 text-white border border-blue-400/35 shadow-lg shadow-blue-500/20'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/50 border border-transparent'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={`w-4 h-4 ${active ? 'text-cyan-300' : 'text-slate-400'}`}
                    aria-hidden="true"
                  />
                  <span>{tab.label}</span>
                </span>
                {tab.id === 'chat' && chatCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500 text-white tabular-nums">
                    {chatCount > 99 ? '99+' : chatCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3">
        {/* Prediction Promo Card */}
        <div className="rounded-2xl p-4 bg-gradient-to-br from-indigo-950/90 via-[#131c3a] to-purple-950/70 border border-indigo-400/25 text-center space-y-2.5 shadow-lg">
          <div className="w-10 h-10 mx-auto rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center">
            <Trophy className="w-5 h-5 text-amber-400" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">Predict. Win. Enjoy!</h2>
            <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">
              Take predictions and see how you rank.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectTab('predict')}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-400 hover:to-purple-400 text-white text-sm font-bold shadow-md shadow-indigo-500/25 transition"
          >
            <span>Start Prediction</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* About Krikbuzz */}
        <button
          type="button"
          onClick={() => setAboutOpen((v) => !v)}
          className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm text-slate-400 hover:text-slate-200 hover:bg-slate-800/40 transition"
        >
          <Info className="w-3.5 h-3.5" aria-hidden="true" />
          <span>About Krikbuzz</span>
        </button>

        {aboutOpen && (
          <div className="rounded-xl bg-slate-900/90 border border-slate-700/70 p-3 text-[11px] text-slate-300 leading-relaxed">
            Real-time ball-by-ball cricket match centre powered by Socket.IO, Supabase, and grounded Gemini AI.
          </div>
        )}
      </div>
    </aside>
  );
}
