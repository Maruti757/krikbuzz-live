import React from 'react';
import { Activity, Sparkles } from 'lucide-react';

function getBallStyle(ball) {
  if (ball.isWicket) return { badge: 'W', cls: 'bg-rose-500 text-white border-rose-400' };
  if (ball.isSix) return { badge: '6', cls: 'bg-amber-400 text-pitch-950 border-amber-300' };
  if (ball.isBoundary) return { badge: '4', cls: 'bg-sky-500 text-white border-sky-400' };
  if (ball.extraType === 'wide') return { badge: 'WD', cls: 'bg-purple-500/25 text-purple-200 border-purple-400/40' };
  if (ball.extraType === 'noball') return { badge: 'NB', cls: 'bg-purple-500/25 text-purple-200 border-purple-400/40' };
  if (ball.totalRuns === 0) return { badge: '0', cls: 'bg-slate-800 text-slate-300 border-slate-700' };
  return { badge: String(ball.totalRuns), cls: 'bg-emerald-500/20 text-emerald-200 border-emerald-500/35' };
}

export function BallFeed({ balls, loading }) {
  const ordered = [...balls].sort((a, b) => b.seq - a.seq);

  return (
    <section className="glass-card rounded-2xl overflow-hidden flex flex-col" aria-label="Ball-by-Ball Feed">
      <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-3">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          <h2 className="text-sm font-bold text-white">Ball-by-Ball Commentary</h2>
        </div>
        <span className="text-[11px] font-medium text-slate-400 tabular-nums">
          {balls.length} deliveries
        </span>
      </div>

      <div
        className="max-h-[480px] overflow-y-auto divide-y divide-slate-800/60"
        role="log"
        aria-live="polite"
      >
        {loading && ordered.length === 0 && (
          <div className="p-6 text-center text-xs text-slate-400">Loading live deliveries…</div>
        )}

        {!loading && ordered.length === 0 && (
          <div className="p-8 text-center">
            <p className="text-sm font-semibold text-slate-300">Waiting for first ball</p>
            <p className="mt-1 text-xs text-slate-500">
              The live match simulator bowls automatically every few seconds.
            </p>
          </div>
        )}

        {ordered.map((ball, idx) => {
          const { badge, cls } = getBallStyle(ball);
          return (
            <article
              key={`${ball.matchId}-${ball.seq}`}
              className={`flex items-start gap-3 px-4 py-3 transition hover:bg-slate-800/25 ${
                idx === 0 ? 'animate-slide-in bg-emerald-500/[0.04]' : ''
              }`}
            >
              <div className="flex flex-col items-center gap-1 shrink-0 w-10">
                <span className="text-[11px] font-bold tabular-nums text-slate-300">
                  {ball.overLabel}
                </span>
                <span
                  className={`inline-flex h-7 min-w-[28px] items-center justify-center rounded-full border px-1.5 text-[11px] font-extrabold ${cls}`}
                >
                  {badge}
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                  <span className="font-semibold text-slate-100">
                    {ball.bowler} <span className="text-slate-500 font-normal">to</span> {ball.batter}
                  </span>
                  <span className="text-[10px] text-slate-500 tabular-nums">#{ball.seq}</span>
                  {ball.isReplay && (
                    <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[9px] font-bold text-sky-300 uppercase">
                      replayed
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  {ball.commentary || (
                    <span className="inline-flex items-center gap-1 text-slate-500 italic">
                      <Sparkles className="h-3 w-3 animate-pulse text-emerald-400/70" />
                      Generating AI commentary…
                    </span>
                  )}
                </p>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
