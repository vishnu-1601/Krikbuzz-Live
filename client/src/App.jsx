import { useState } from 'react';
import {
  Home,
  Trophy,
  MessageSquare,
  Sparkles,
  RefreshCw,
  CheckCircle2,
  WifiOff,
  X,
} from 'lucide-react';
import { AuthProvider } from './context/AuthContext';
import { useMatchSocket } from './hooks/useMatchSocket';
import LeftSidebar from './components/LeftSidebar';
import RightSidebar from './components/RightSidebar';
import ScoreboardHeader from './components/ScoreboardHeader';
import ScoreboardCard from './components/ScoreboardCard';
import BallFeed from './components/BallFeed';
import PredictionPanel from './components/PredictionPanel';
import FanChat from './components/FanChat';
import AskMatchPanel from './components/AskMatchPanel';
import AdminControls from './components/AdminControls';
import AuthModal from './components/AuthModal';

const TABS = [
  { id: 'feed', label: 'Live Match', icon: Home },
  { id: 'predict', label: 'Predict & Rank', icon: Trophy },
  { id: 'chat', label: 'Fan Chat', icon: MessageSquare },
  { id: 'ask', label: 'Ask AI', icon: Sparkles },
];

function MatchCentre() {
  const [activeTab, setActiveTab] = useState('feed');
  const [authOpen, setAuthOpen] = useState(false);

  const {
    scoreboard,
    balls,
    chatMessages,
    leaderboard,
    lastScoredEvent,
    inningsSummary,
    setInningsSummary,
    intervalMs,
    connected,
    simulatedDisconnect,
    catchUpBanner,
    dismissCatchUpBanner,
    toggleConnection,
    wicketAlertsEnabled,
    notificationPermission,
    notificationNotice,
    dismissNotificationNotice,
    wicketToast,
    dismissWicketToast,
    toggleWicketAlerts,
    loading,
    error,
    reload,
  } = useMatchSocket('demo');

  return (
    <div className="h-dvh w-full overflow-hidden text-slate-100">
      <div className="flex h-full w-full items-stretch gap-3 p-3 lg:gap-4">
        {/* LEFT SIDEBAR (Desktop) */}
        <LeftSidebar
          tabs={TABS}
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          chatCount={chatMessages.length}
        />

        {/* CENTER + RIGHT AREA */}
        <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col space-y-3 overflow-y-auto pb-24 lg:pb-3">
          <ScoreboardHeader
            matchId="demo"
            scoreboard={scoreboard}
            connected={connected}
            simulatedDisconnect={simulatedDisconnect}
            onToggleConnection={toggleConnection}
            wicketAlertsEnabled={wicketAlertsEnabled}
            notificationPermission={notificationPermission}
            onToggleWicketAlerts={toggleWicketAlerts}
            onOpenAuth={() => setAuthOpen(true)}
          />

          {/* Alerts / Notices */}
          {error && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={reload}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-400 transition"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry
              </button>
            </div>
          )}

          {catchUpBanner && (
            <div
              role="status"
              className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" aria-hidden="true" />
                <span>{catchUpBanner}</span>
              </div>
              <button
                type="button"
                onClick={dismissCatchUpBanner}
                aria-label="Dismiss catch-up notice"
                className="text-emerald-400 hover:text-white"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {simulatedDisconnect && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs"
            >
              <div className="flex items-center gap-2">
                <WifiOff className="w-4 h-4 shrink-0 text-amber-400" aria-hidden="true" />
                <span>
                  WebSocket disconnected. Server continues persisting deliveries for catch-up replay.
                </span>
              </div>
              <button
                type="button"
                onClick={toggleConnection}
                className="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 transition"
              >
                Reconnect &amp; Catch Up
              </button>
            </div>
          )}

          {notificationNotice && (
            <div
              role="status"
              className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-slate-800/80 border border-slate-700 text-slate-200 text-xs"
            >
              <span>{notificationNotice}</span>
              <button
                type="button"
                onClick={dismissNotificationNotice}
                aria-label="Dismiss notification notice"
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {wicketToast && (
            <div
              role="alert"
              className="flex items-center justify-between gap-2 px-4 py-3 rounded-xl bg-rose-500/20 border border-rose-500/50 text-rose-100 text-xs shadow-lg"
            >
              <div>
                <strong className="font-bold text-rose-300">{wicketToast.title}</strong>
                <span className="ml-2 text-rose-100/90">{wicketToast.body}</span>
              </div>
              <button
                type="button"
                onClick={dismissWicketToast}
                aria-label="Dismiss wicket alert"
                className="text-rose-300 hover:text-white"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          <AdminControls scoreboard={scoreboard} intervalMs={intervalMs} />

          {/* MAIN GRID: Center Content + Right Sidebar */}
          <div className="grid min-w-0 grid-cols-1 items-start gap-3 xl:grid-cols-[minmax(0,1fr)_360px]">
            <main className="min-w-0 space-y-3">
              <ScoreboardCard scoreboard={scoreboard} balls={balls} />

              {activeTab === 'feed' && (
                <BallFeed
                  matchId="demo"
                  balls={balls}
                  scoreboard={scoreboard}
                  inningsSummary={inningsSummary}
                  onSummaryLoaded={setInningsSummary}
                  onOpenChat={() => setActiveTab('chat')}
                  loading={loading}
                />
              )}

              {activeTab === 'predict' && (
                <PredictionPanel
                  matchId="demo"
                  scoreboard={scoreboard}
                  leaderboard={leaderboard}
                  lastScoredEvent={lastScoredEvent}
                  onOpenAuth={() => setAuthOpen(true)}
                />
              )}

              {activeTab === 'chat' && (
                <FanChat
                  matchId="demo"
                  messages={chatMessages}
                  onOpenAuth={() => setAuthOpen(true)}
                />
              )}

              {activeTab === 'ask' && <AskMatchPanel matchId="demo" />}
            </main>

            {/* RIGHT SIDEBAR */}
            <RightSidebar scoreboard={scoreboard} balls={balls} />
          </div>
        </div>
      </div>

      {/* Mobile / Tablet Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#060b18]/95 backdrop-blur-md border-t border-slate-800 grid grid-cols-4"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex flex-col items-center justify-center py-2.5 gap-1 text-[10px] font-semibold transition ${
              active ? 'text-cyan-400' : 'text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
              <span>{tab.label.split(' ')[0]}</span>
            </button>
          );
        })}
      </nav>

      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <MatchCentre />
    </AuthProvider>
  );
}
