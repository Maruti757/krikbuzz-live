import React from 'react';
import { Trophy } from 'lucide-react';

export function LeaderboardPanel({ leaderboard, currentUserId }) {
  return (
    <section className="glass-card rounded-2xl overflow-hidden" aria-label="Prediction Leaderboard">
      <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-3">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-amber-400" aria-hidden="true" />
          <h2 className="text-sm font-bold text-white">Live Leaderboard</h2>
        </div>
        <span className="text-[11px] text-slate-400">{leaderboard.length} fans</span>
      </div>

      {leaderboard.length === 0 ? (
        <div className="p-6 text-center text-xs text-slate-400">
          No predictions scored yet. Pick the next over&apos;s runs bucket to claim #1!
        </div>
      ) : (
        <div className="divide-y divide-slate-800/60 max-h-64 overflow-y-auto">
          {leaderboard.map((row) => {
            const isMe = currentUserId && row.userId === currentUserId;
            return (
              <div
                key={row.userId}
                className={`flex items-center justify-between px-4 py-2.5 text-xs ${
                  isMe ? 'bg-emerald-500/10' : ''
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold tabular-nums ${
                      row.rank === 1
                        ? 'bg-amber-400 text-pitch-950'
                        : row.rank === 2
                        ? 'bg-slate-300 text-pitch-950'
                        : row.rank === 3
                        ? 'bg-amber-700 text-white'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {row.rank}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-slate-100">
                      {row.userName} {isMe && <span className="text-emerald-400">(you)</span>}
                    </div>
                    <div className="text-[10px] text-slate-500 tabular-nums">
                      {row.exactHits} exact · {row.nearHits} close · {row.scoredPredictions}/{row.totalPredictions} scored
                    </div>
                  </div>
                </div>
                <span className="font-extrabold text-sm tabular-nums text-emerald-400">
                  {row.points} <span className="text-[10px] font-semibold text-slate-400">pts</span>
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
