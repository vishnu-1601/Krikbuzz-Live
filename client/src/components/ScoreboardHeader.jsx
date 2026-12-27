import { Wifi, WifiOff, Shield, User, LogOut, LogIn, Bell, BellOff, Users, Zap } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function ScoreboardHeader({
  matchId = 'demo',
  scoreboard,
  connected,
  simulatedDisconnect,
  onToggleConnection,
  wicketAlertsEnabled,
  notificationPermission,
  onToggleWicketAlerts,
  onOpenAuth,
}) {
  const { user, logout } = useAuth();
  const initial = user?.username?.[0]?.toUpperCase() || 'G';

  return (
    <header className="flex flex-wrap items-center justify-between gap-2 pb-1">
      {/* Left: Mobile Brand + Live Match Pill */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="lg:hidden w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-400 to-cyan-500 flex items-center justify-center shadow-md shrink-0">
          <Zap className="w-4 h-4 text-slate-950 fill-slate-950" aria-hidden="true" />
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
            connected
              ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35'
              : 'bg-amber-500/15 text-amber-300 border-amber-500/35'
          }`}
          role="status"
          aria-live="polite"
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              connected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
            }`}
          />
          {connected ? 'LIVE' : 'OFFLINE'}
        </span>

        <span className="text-xs sm:text-sm font-semibold text-slate-200 truncate">
          {scoreboard ? `${scoreboard.teamBatting} vs ${scoreboard.teamBowling}` : 'IND vs AUS'} ·{' '}
          <span className="text-slate-400 font-normal">
            Inn {scoreboard?.inning ?? 1} · seq #{scoreboard?.lastSeq ?? 0}
          </span>
        </span>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onToggleWicketAlerts}
          title={
            notificationPermission === 'unsupported'
              ? 'Browser notifications unsupported'
              : wicketAlertsEnabled
              ? 'Disable wicket alerts'
              : 'Enable wicket alerts (while tab is open)'
          }
          aria-label={wicketAlertsEnabled ? 'Disable wicket alerts' : 'Enable wicket alerts'}
          aria-pressed={wicketAlertsEnabled}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium border transition ${
            wicketAlertsEnabled
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35 hover:bg-emerald-500/25'
              : 'bg-slate-900/80 text-slate-300 border-slate-700/80 hover:bg-slate-800'
          }`}
        >
          {wicketAlertsEnabled ? (
            <Bell className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
          ) : (
            <BellOff className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
          )}
          <span className="hidden xl:inline">
            {wicketAlertsEnabled ? 'Alerts On' : 'Wicket Alerts'}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleConnection}
          title={simulatedDisconnect ? 'Reconnect & catch up missed balls' : 'Simulate disconnect'}
          aria-label={simulatedDisconnect ? 'Reconnect feed' : 'Simulate disconnect'}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium border transition ${
            simulatedDisconnect || !connected
              ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30'
              : 'bg-slate-900/80 text-slate-300 border-slate-700/80 hover:bg-slate-800'
          }`}
        >
          {simulatedDisconnect || !connected ? (
            <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <Wifi className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
          )}
          <span className="hidden md:inline">
            {simulatedDisconnect ? 'Reconnect' : connected ? 'Disconnect' : 'Reconnecting'}
          </span>
        </button>

        <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/80 border border-slate-700/80 text-xs text-slate-200">
          <Users className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
          <span>Match: {matchId}</span>
        </div>

        {user ? (
          <div className="flex items-center gap-1.5">
            <div className="inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full bg-slate-900/90 border border-slate-700/80 text-xs font-medium">
              <span className="w-6 h-6 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-[11px] font-bold text-white">
                {initial}
              </span>
              <span className="max-w-[70px] sm:max-w-[100px] truncate text-slate-100">
                {user.username}
              </span>
              {user.role === 'admin' ? (
                <Shield className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
              ) : (
                <User className="w-3.5 h-3.5 text-cyan-400 hidden sm:inline" aria-hidden="true" />
              )}
            </div>
            <button
              type="button"
              onClick={logout}
              aria-label="Log out"
              title="Log out"
              className="inline-flex items-center justify-center p-1.5 rounded-full bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-slate-300 transition"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenAuth}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gradient-to-r from-blue-500 to-indigo-500 hover:from-blue-400 hover:to-indigo-400 text-white text-xs font-bold shadow-md shadow-blue-500/20 transition"
          >
            <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign In</span>
          </button>
        )}
      </div>
    </header>
  );
}
