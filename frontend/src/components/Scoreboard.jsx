import React, { useState } from 'react';
import { Award, MapPin, Sparkles, TrendingUp, Users } from 'lucide-react';

function ballBadgeClass(ball) {
  if (ball.isWicket) return 'bg-rose-500 text-white border-rose-400';
  if (ball.isSix) return 'bg-amber-400 text-pitch-950 border-amber-300';
  if (ball.isBoundary) return 'bg-sky-500 text-white border-sky-400';
  if (!ball.isLegal) return 'bg-purple-500/25 text-purple-200 border-purple-400/40';
  if (ball.totalRuns === 0) return 'bg-slate-800 text-slate-300 border-slate-700';
  return 'bg-emerald-500/20 text-emerald-200 border-emerald-500/35';
}

export function Scoreboard({ scorecard, isOfflineCache, connectedFans }) {
  const [showFullCard, setShowFullCard] = useState(false);

  if (!scorecard) {
    return (
      <section className="glass-card rounded-2xl p-5 animate-pulse" aria-busy="true">
        <div className="h-4 w-40 rounded bg-slate-800 mb-3" />
        <div className="h-10 w-52 rounded bg-slate-800 mb-2" />
        <div className="h-3 w-64 rounded bg-slate-800" />
      </section>
    );
  }

  const active = scorecard.activeInnings;
  const inn1 = scorecard.innings?.[0];
  const currentOverBalls = active?.currentOverBalls || [];

  return (
    <section
      className="glass-card overflow-hidden rounded-2xl shadow-xl shadow-black/40"
      aria-label="Live Match Scoreboard"
    >
      {/* Match meta bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-pitch-900/70 px-4 py-2 text-[11px] text-slate-400">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-semibold text-emerald-400 uppercase tracking-wider">
            {scorecard.status === 'completed' ? 'FINAL' : `INNINGS ${scorecard.currentInnings}`}
          </span>
          <span className="text-slate-600">•</span>
          <span className="truncate flex items-center gap-1">
            <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
            {scorecard.venue}
          </span>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {isOfflineCache && (
            <span className="rounded-full bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
              Cached Offline
            </span>
          )}
          <span className="inline-flex items-center gap-1 text-slate-400">
            <Users className="h-3 w-3" aria-hidden="true" />
            {connectedFans ?? '—'}
          </span>
        </div>
      </div>

      {/* Main score hero */}
      <div className="p-4 sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              {scorecard.title}
            </p>
            <div className="mt-1 flex items-baseline gap-3">
              <span className="text-sm font-bold text-slate-300 sm:text-base">
                {scorecard.battingTeam || scorecard.teams?.[0]?.name}
              </span>
              <div
                className="flex items-baseline gap-1.5 font-extrabold tracking-tight text-white"
                aria-live="polite"
                aria-atomic="true"
              >
                <span className="text-4xl sm:text-5xl tabular-nums">
                  {scorecard.runs}/{scorecard.wickets}
                </span>
                <span className="text-base font-semibold text-emerald-400 sm:text-lg tabular-nums">
                  ({scorecard.overs} / {scorecard.totalOvers})
                </span>
              </div>
            </div>

            {/* Target / Result / Toss */}
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
              <span className="inline-flex items-center gap-1 font-medium text-slate-300">
                <TrendingUp className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                CRR: <strong className="text-white tabular-nums">{scorecard.runRate}</strong>
              </span>
              {scorecard.target !== null && (
                <>
                  <span className="text-slate-300">
                    Target: <strong className="text-amber-300 tabular-nums">{scorecard.target}</strong>
                  </span>
                  {scorecard.status !== 'completed' && (
                    <span className="text-emerald-300 font-semibold">
                      Need {scorecard.runsNeeded} off {scorecard.ballsRemaining} balls
                      {scorecard.requiredRunRate ? ` (RRR ${scorecard.requiredRunRate})` : ''}
                    </span>
                  )}
                </>
              )}
              {scorecard.currentInnings === 2 && inn1 && (
                <span className="text-slate-400">
                  {inn1.battingTeam}: {inn1.runs}/{inn1.wickets} ({inn1.overs})
                </span>
              )}
            </div>
            {scorecard.result && (
              <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 border border-amber-400/30 px-3 py-1 text-xs font-bold text-amber-300">
                <Award className="h-3.5 w-3.5" aria-hidden="true" />
                {scorecard.result}
              </div>
            )}
          </div>

          {/* Current Over Pills */}
          <div className="flex flex-col items-start sm:items-end gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              This Over ({active ? active.currentOver + 1 : 1})
            </span>
            <div className="flex flex-wrap items-center gap-1.5" aria-label="Deliveries in current over">
              {currentOverBalls.length === 0 ? (
                <span className="text-xs text-slate-500 italic">Waiting for next delivery…</span>
              ) : (
                currentOverBalls.map((b) => (
                  <span
                    key={b.seq}
                    className={`inline-flex h-7 min-w-[28px] items-center justify-center rounded-full border px-1.5 text-[11px] font-extrabold tabular-nums transition-all ${ballBadgeClass(
                      b
                    )}`}
                  >
                    {b.label}
                  </span>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Crease & Bowler Strip */}
        <div className="mt-4 grid grid-cols-1 gap-2.5 border-t border-slate-800/80 pt-3.5 sm:grid-cols-2">
          <div className="rounded-xl bg-pitch-900/70 p-2.5 border border-slate-800/70">
            <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              <span>Batting</span>
              <span>R (B) · SR</span>
            </div>
            {(active?.activeBatters || []).slice(0, 2).map((bt) => (
              <div key={bt.name} className="flex items-center justify-between py-0.5 text-xs">
                <span className={`font-medium ${bt.isOnStrike ? 'text-white' : 'text-slate-300'}`}>
                  {bt.name}
                  {bt.isOnStrike && <span className="ml-1 text-emerald-400" title="On strike">*</span>}
                </span>
                <span className="tabular-nums text-slate-300">
                  <strong className="text-white">{bt.runs}</strong> ({bt.balls}) · {bt.strikeRate}
                </span>
              </div>
            ))}
            {(!active?.activeBatters || active.activeBatters.length === 0) && (
              <p className="text-xs text-slate-500">Innings starting shortly…</p>
            )}
          </div>

          <div className="rounded-xl bg-pitch-900/70 p-2.5 border border-slate-800/70">
            <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              <span>Bowling</span>
              <span>O-R-W · ECO</span>
            </div>
            {active?.currentBowler ? (
              <div className="flex items-center justify-between py-0.5 text-xs">
                <span className="font-medium text-white">{active.currentBowler.name}</span>
                <span className="tabular-nums text-slate-300">
                  {active.currentBowler.overs}-{active.currentBowler.runs}-
                  <strong className="text-rose-300">{active.currentBowler.wickets}</strong> ·{' '}
                  {active.currentBowler.economy}
                </span>
              </div>
            ) : (
              <p className="text-xs text-slate-500">No bowler active yet…</p>
            )}
            <div className="mt-1.5 text-[11px] text-slate-400">
              Extras: <span className="text-slate-200 tabular-nums">{active?.extras?.total ?? 0}</span>{' '}
              (WD {active?.extras?.wide ?? 0}, NB {active?.extras?.noball ?? 0}, B {active?.extras?.bye ?? 0}, LB {active?.extras?.legbye ?? 0})
            </div>
          </div>
        </div>

        {/* Toggle Full Scorecard */}
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            onClick={() => setShowFullCard((v) => !v)}
            className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 transition"
          >
            {showFullCard ? 'Hide full scorecard ▲' : 'View full scorecard ▼'}
          </button>
        </div>

        {showFullCard && (
          <div className="mt-3 space-y-4 border-t border-slate-800/80 pt-4 animate-slide-in">
            {scorecard.innings.map((inn) => (
              <div key={inn.innings} className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  Innings {inn.innings}: {inn.battingTeam} — {inn.runs}/{inn.wickets} ({inn.overs} ov)
                </h3>
                <div className="overflow-x-auto rounded-lg border border-slate-800/80">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-pitch-900 text-[10px] uppercase text-slate-400">
                      <tr>
                        <th className="px-3 py-2">Batter</th>
                        <th className="px-2 py-2 text-right">R</th>
                        <th className="px-2 py-2 text-right">B</th>
                        <th className="px-2 py-2 text-right">4s</th>
                        <th className="px-2 py-2 text-right">6s</th>
                        <th className="px-3 py-2 text-right">SR</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {inn.batters.map((bt) => (
                        <tr key={bt.name} className="hover:bg-slate-800/30">
                          <td className="px-3 py-1.5">
                            <div className="font-medium text-slate-100">{bt.name}</div>
                            <div className="text-[10px] text-slate-500">{bt.dismissal}</div>
                          </td>
                          <td className="px-2 py-1.5 text-right font-bold tabular-nums text-white">{bt.runs}</td>
                          <td className="px-2 py-1.5 text-right tabular-nums text-slate-300">{bt.balls}</td>
                          <td className="px-2 py-1.5 text-right tabular-nums text-slate-400">{bt.fours}</td>
                          <td className="px-2 py-1.5 text-right tabular-nums text-slate-400">{bt.sixes}</td>
                          <td className="px-3 py-1.5 text-right tabular-nums text-slate-300">{bt.strikeRate}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {inn.bowlers.length > 0 && (
                  <div className="overflow-x-auto rounded-lg border border-slate-800/80">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-pitch-900 text-[10px] uppercase text-slate-400">
                        <tr>
                          <th className="px-3 py-2">Bowler</th>
                          <th className="px-2 py-2 text-right">O</th>
                          <th className="px-2 py-2 text-right">M</th>
                          <th className="px-2 py-2 text-right">R</th>
                          <th className="px-2 py-2 text-right">W</th>
                          <th className="px-3 py-2 text-right">ECO</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {inn.bowlers.map((bw) => (
                          <tr key={bw.name} className="hover:bg-slate-800/30">
                            <td className="px-3 py-1.5 font-medium text-slate-100">{bw.name}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums text-slate-300">{bw.overs}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums text-slate-400">{bw.maidens}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums text-slate-300">{bw.runs}</td>
                            <td className="px-2 py-1.5 text-right font-bold tabular-nums text-rose-300">{bw.wickets}</td>
                            <td className="px-3 py-1.5 text-right tabular-nums text-slate-300">{bw.economy}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* AI Innings Summaries (G2) */}
        {scorecard.inningsSummaries?.length > 0 && (
          <div className="mt-4 space-y-2 border-t border-slate-800/80 pt-3.5">
            {scorecard.inningsSummaries.map((s) => (
              <div
                key={s.innings}
                className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3"
              >
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  AI Innings {s.innings} Summary · {s.battingTeam} ({s.runs}/{s.wickets})
                </div>
                <p className="mt-1 text-xs text-slate-200">{s.summary}</p>
                <ul className="mt-2 space-y-1 text-xs text-slate-300">
                  {s.highlights.map((h, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
