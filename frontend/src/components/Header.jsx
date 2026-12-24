import React from 'react';
import { Bell, BellOff, LogIn, LogOut, Radio, Shield, WifiOff } from 'lucide-react';

export function Header({
  user,
  wsStatus,
  replayedCount,
  notificationsEnabled,
  onToggleNotifications,
  onOpenAuth,
  onLogout,
}) {
  const statusMap = {
    live: { label: 'LIVE', dot: 'bg-emerald-400 animate-pulse-live', text: 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10' },
    connecting: { label: 'SYNCING', dot: 'bg-amber-400 animate-pulse', text: 'text-amber-300 border-amber-500/30 bg-amber-500/10' },
    reconnecting: { label: 'RECONNECTING', dot: 'bg-amber-400 animate-pulse', text: 'text-amber-300 border-amber-500/30 bg-amber-500/10' },
    offline: { label: 'OFFLINE', dot: 'bg-rose-400', text: 'text-rose-300 border-rose-500/30 bg-rose-500/10' },
  };
  const badge = statusMap[wsStatus] || statusMap.connecting;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-pitch-950/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:px-5">
        {/* Brand */}
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 shadow-lg shadow-emerald-950/60">
            <Radio className="h-5 w-5 text-white" aria-hidden="true" />
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-2">
              <span className="text-base font-extrabold tracking-tight text-white sm:text-lg">
                Krikbuzz <span className="text-emerald-400">Live</span>
              </span>
              <span
                role="status"
                aria-live="polite"
                className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wider ${badge.text}`}
              >
                {wsStatus === 'offline' ? (
                  <WifiOff className="h-2.5 w-2.5" aria-hidden="true" />
                ) : (
                  <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} aria-hidden="true" />
                )}
                {badge.label}
              </span>
            </div>
            <p className="hidden text-[11px] text-slate-400 sm:block">
              Real-time AI Cricket Match Centre
            </p>
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2">
          {replayedCount > 0 && (
            <span className="hidden rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold text-sky-300 md:inline-flex">
              Caught up {replayedCount} ball{replayedCount === 1 ? '' : 's'}
            </span>
          )}

          <button
            type="button"
            onClick={onToggleNotifications}
            aria-label={notificationsEnabled ? 'Disable wicket notifications' : 'Enable wicket notifications'}
            title={notificationsEnabled ? 'Wicket alerts ON' : 'Enable wicket alerts'}
            className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition ${
              notificationsEnabled
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                : 'border-slate-700/80 bg-pitch-800/80 text-slate-300 hover:border-slate-600 hover:text-white'
            }`}
          >
            {notificationsEnabled ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
          </button>

          {user ? (
            <div className="flex items-center gap-2">
              <div className="hidden items-center gap-1.5 rounded-lg border border-slate-700/80 bg-pitch-800/80 px-2.5 py-1.5 text-xs sm:flex">
                {user.role === 'admin' && (
                  <Shield className="h-3.5 w-3.5 text-amber-400" aria-label="Admin" />
                )}
                <span className="max-w-[110px] truncate font-medium text-slate-100">{user.name}</span>
              </div>
              <button
                type="button"
                onClick={onLogout}
                aria-label="Log out"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-700/80 bg-pitch-800/80 px-3 text-xs font-semibold text-slate-200 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-200"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 text-xs font-bold text-pitch-950 shadow-sm shadow-emerald-950 transition hover:bg-emerald-400"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              Sign In
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
