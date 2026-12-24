import React, { useState } from 'react';
import { FastForward, Play, RotateCcw, Shield } from 'lucide-react';
import { api } from '../api.js';

export function AdminPanel({ matchId }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const run = async (action, label) => {
    setBusy(true);
    setMsg(null);
    try {
      await api.simulate(matchId, { action });
      setMsg(`✓ ${label}`);
    } catch (err) {
      setMsg(`✗ ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-3.5 space-y-2.5"
      aria-label="Admin Match Controls"
    >
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300">
          <Shield className="h-3.5 w-3.5" /> Admin Simulator Controls
        </span>
        {msg && <span className="text-[11px] text-slate-300">{msg}</span>}
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => run('ball', 'Bowled 1 delivery')}
          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-pitch-950 hover:bg-amber-400 disabled:opacity-50"
        >
          <Play className="h-3 w-3" /> Bowl Ball
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => run('over', 'Simulated 1 over')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-500/25 disabled:opacity-50"
        >
          <FastForward className="h-3 w-3" /> Bowl Over
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => run('reset', 'Match reset')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-500/20 disabled:opacity-50"
        >
          <RotateCcw className="h-3 w-3" /> Reset Match
        </button>
      </div>
    </section>
  );
}
