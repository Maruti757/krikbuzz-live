import React, { useState } from 'react';
import { CheckCircle2, Lock, Target } from 'lucide-react';
import { api } from '../api.js';

const BUCKETS = [
  { id: '0-5', label: '0–5', desc: 'Quiet over' },
  { id: '6-10', label: '6–10', desc: 'Steady over' },
  { id: '11+', label: '11+', desc: 'Big over' },
];

export function PredictionsPanel({ matchId, scorecard, user, predictions, onPredicted, onRequireAuth }) {
  const [selectedBucket, setSelectedBucket] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const openPred = scorecard?.openPrediction;
  const alreadyPredicted = openPred
    ? predictions.find((p) => p.innings === openPred.innings && p.over === openPred.over)
    : null;

  const handleSubmit = async (bucketId) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!openPred || !openPred.isOpen) return;

    setSelectedBucket(bucketId);
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await api.submitPrediction(matchId, {
        innings: openPred.innings,
        over: openPred.over,
        bucket: bucketId,
      });
      setFeedback({ type: 'success', text: `Locked in "${bucketId}" for Over ${openPred.overDisplay}!` });
      onPredicted(res.prediction);
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setSubmitting(false);
      setSelectedBucket(null);
    }
  };

  return (
    <section className="glass-card rounded-2xl p-4 space-y-4" aria-label="Over Predictions">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Target className="h-4 w-4 text-amber-400" aria-hidden="true" />
          <h2 className="text-sm font-bold text-white">Predict Next Over</h2>
        </div>
        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          10 exact · 3 adjacent
        </span>
      </div>

      {openPred?.isOpen ? (
        <div className="rounded-xl border border-slate-800 bg-pitch-900/70 p-3 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-200">
              Innings {openPred.innings} · Over {openPred.overDisplay}
            </span>
            {alreadyPredicted ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                <CheckCircle2 className="h-3 w-3" /> Picked {alreadyPredicted.bucket}
              </span>
            ) : (
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                OPEN
              </span>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {BUCKETS.map((b) => {
              const isPicked = alreadyPredicted?.bucket === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  disabled={submitting || Boolean(alreadyPredicted)}
                  onClick={() => handleSubmit(b.id)}
                  className={`flex flex-col items-center justify-center rounded-xl border px-2 py-3 text-center transition ${
                    isPicked
                      ? 'border-emerald-400 bg-emerald-500/20 text-white'
                      : alreadyPredicted
                      ? 'border-slate-800 bg-slate-900/50 text-slate-500 cursor-not-allowed'
                      : 'border-slate-700/80 bg-pitch-800/80 text-slate-100 hover:border-amber-400 hover:bg-amber-400/10'
                  }`}
                >
                  <span className="text-base font-extrabold tabular-nums">
                    {submitting && selectedBucket === b.id ? '…' : b.label}
                  </span>
                  <span className="mt-0.5 text-[10px] text-slate-400">{b.desc}</span>
                </button>
              );
            })}
          </div>

          {!user && (
            <p className="text-[11px] text-slate-400">
              <button
                type="button"
                onClick={onRequireAuth}
                className="font-semibold text-emerald-400 hover:underline"
              >
                Sign in
              </button>{' '}
              to lock in your prediction and climb the leaderboard.
            </p>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-pitch-900/70 p-3 text-xs text-slate-400">
          <Lock className="h-4 w-4 text-slate-500 shrink-0" />
          <span>Predictions are closed for this innings.</span>
        </div>
      )}

      {feedback && (
        <p
          role="alert"
          className={`rounded-lg px-3 py-2 text-xs font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/25'
              : 'bg-rose-500/10 text-rose-300 border border-rose-500/25'
          }`}
        >
          {feedback.text}
        </p>
      )}

      {/* User prediction history */}
      {user && predictions.length > 0 && (
        <div className="space-y-1.5">
          <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Your Predictions
          </h3>
          <div className="max-h-40 overflow-y-auto space-y-1.5">
            {predictions.map((p) => (
              <div
                key={p.id || `${p.innings}-${p.over}`}
                className="flex items-center justify-between rounded-lg border border-slate-800/70 bg-pitch-900/50 px-3 py-2 text-xs"
              >
                <span className="text-slate-300">
                  Inn {p.innings} · Ov {p.over + 1}{' '}
                  <strong className="ml-1 text-white">{p.bucket}</strong>
                </span>
                {p.status === 'scored' ? (
                  <span
                    className={`font-bold tabular-nums ${
                      p.points === 10
                        ? 'text-emerald-400'
                        : p.points === 3
                        ? 'text-amber-400'
                        : 'text-slate-500'
                    }`}
                  >
                    {p.actualRuns} runs → +{p.points} pts
                  </span>
                ) : (
                  <span className="text-[11px] text-amber-300/80">Pending…</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
