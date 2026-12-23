import { Bell, BellOff, LogOut, RefreshCw, Shield, User as UserIcon, Wifi, WifiOff } from 'lucide-react';
import type { ConnectionState } from '../hooks/useMatchSocket';
import type { MatchRecord, User } from '../types';

interface HeaderProps {
  matches: MatchRecord[];
  activeMatchId: string;
  onSelectMatch: (matchId: string) => void;
  connectionState: ConnectionState;
  user: User | null;
  wicketAlerts: boolean;
  onToggleWicketAlerts: () => void;
  onOpenAuth: () => void;
  onLogout: () => void;
}

export function Header({
  matches,
  activeMatchId,
  onSelectMatch,
  connectionState,
  user,
  wicketAlerts,
  onToggleWicketAlerts,
  onOpenAuth,
  onLogout,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-stadium-700/70 bg-stadium-950/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
        {/* Brand */}
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/krikbuzz.png"
            alt="Krikbuzz Live logo"
            className="h-9 w-9 shrink-0 rounded-xl object-cover shadow-lg shadow-turf-500/20"
          />
          <div className="leading-tight min-w-0">
            <h1 className="font-display text-lg font-bold tracking-tight text-white">
              Krik<span className="text-turf-400">buzz</span>
              <span className="ml-1.5 rounded-md bg-turf-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-turf-400">
                Live
              </span>
            </h1>
            <p className="hidden text-[11px] text-slate-400 sm:block truncate">
              AI Match Centre · Real-time WebSocket Feed
            </p>
          </div>
        </div>

        {/* Match switcher (desktop) */}
        <nav aria-label="Matches" className="hidden items-center gap-1.5 md:flex">
          {matches.map((m) => {
            const active = m.id === activeMatchId;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectMatch(m.id)}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-turf-400 ${
                  active
                    ? 'bg-stadium-700 text-white ring-1 ring-turf-500/40'
                    : 'text-slate-400 hover:bg-stadium-850 hover:text-slate-200'
                }`}
              >
                {m.isDemo && (
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-turf-400 animate-pulse"
                    aria-hidden="true"
                  />
                )}
                {m.shortTitle}
              </button>
            );
          })}
        </nav>

        {/* Right: connection badge + user */}
        <div className="flex items-center gap-2 shrink-0">
          <div
            role="status"
            aria-live="polite"
            className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold tracking-wide ${
              connectionState === 'live'
                ? 'border-turf-500/40 bg-turf-500/10 text-turf-400'
                : connectionState === 'reconnecting'
                  ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                  : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
            }`}
          >
            {connectionState === 'live' ? (
              <>
                <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
                <span>LIVE</span>
              </>
            ) : connectionState === 'reconnecting' ? (
              <>
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">RECONNECTING</span>
              </>
            ) : (
              <>
                <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span className="hidden sm:inline">SYNCING</span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleWicketAlerts}
            title={wicketAlerts ? 'Wicket alerts enabled' : 'Enable wicket push notifications'}
            aria-label={wicketAlerts ? 'Disable wicket notifications' : 'Enable wicket notifications'}
            aria-pressed={wicketAlerts}
            className={`flex h-8 w-8 items-center justify-center rounded-full border transition focus:outline-none focus:ring-2 focus:ring-turf-400 ${
              wicketAlerts
                ? 'border-amber-400/50 bg-amber-400/15 text-amber-300'
                : 'border-stadium-700 bg-stadium-850 text-slate-400 hover:text-white'
            }`}
          >
            {wicketAlerts ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
          </button>

          {user ? (
            <div className="flex items-center gap-1.5 rounded-full border border-stadium-700 bg-stadium-850 py-1 pl-2.5 pr-1.5">
              {user.role === 'admin' ? (
                <Shield className="h-3.5 w-3.5 text-amber-400" aria-label="Admin role" />
              ) : (
                <UserIcon className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              )}
              <span className="max-w-[90px] truncate text-xs font-medium text-slate-200 sm:max-w-[130px]">
                {user.name}
              </span>
              <button
                type="button"
                onClick={onLogout}
                title="Sign out"
                aria-label="Sign out"
                className="rounded-full p-1 text-slate-400 transition hover:bg-stadium-700 hover:text-white focus:outline-none focus:ring-2 focus:ring-turf-400"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="rounded-full bg-turf-500 px-3.5 py-1.5 text-xs font-semibold text-stadium-950 transition hover:bg-turf-400 focus:outline-none focus:ring-2 focus:ring-turf-400 focus:ring-offset-2 focus:ring-offset-stadium-950"
            >
              Sign in
            </button>
          )}
        </div>
      </div>

      {/* Match switcher (mobile) */}
      {matches.length > 1 && (
        <div className="flex gap-1.5 overflow-x-auto border-t border-stadium-800 px-4 py-2 md:hidden">
          {matches.map((m) => {
            const active = m.id === activeMatchId;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectMatch(m.id)}
                className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                  active
                    ? 'bg-stadium-700 text-white'
                    : 'bg-stadium-900 text-slate-400'
                }`}
              >
                {m.isDemo && (
                  <span className="h-1.5 w-1.5 rounded-full bg-turf-400 animate-pulse" />
                )}
                {m.shortTitle}
              </button>
            );
          })}
        </div>
      )}
    </header>
  );
}
