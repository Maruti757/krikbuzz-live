import React, { useState, useRef, useEffect } from 'react';
import { MessageSquare, Send, Shield, AlertCircle } from 'lucide-react';
import { api } from '../api.js';

export function ChatPanel({ matchId, messages, user, onRequireAuth }) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    const trimmed = text.trim();
    if (!trimmed) return;

    setSending(true);
    setError(null);
    try {
      await api.sendChat(matchId, trimmed);
      setText('');
    } catch (err) {
      setError(
        err.status === 422
          ? `Blocked: ${err.message}`
          : err.status === 429
          ? err.message
          : err.message
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="glass-card rounded-2xl overflow-hidden flex flex-col" aria-label="Fan Chat">
      <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-sky-400" aria-hidden="true" />
          <h2 className="text-sm font-bold text-white">Fan Chat</h2>
        </div>
        <span className="text-[10px] font-medium text-slate-400">
          AI moderated · 5/10s
        </span>
      </div>

      <div className="h-64 overflow-y-auto px-3 py-3 space-y-2" role="log" aria-live="polite">
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-xs text-slate-500">
            Be the first fan to cheer!
          </div>
        ) : (
          messages.map((m) => {
            const isMe = user && m.userId === user.id;
            return (
              <div
                key={m.id}
                className={`rounded-xl px-3 py-2 text-xs ${
                  isMe
                    ? 'ml-6 bg-emerald-500/15 border border-emerald-500/25'
                    : 'mr-6 bg-pitch-900/80 border border-slate-800/70'
                }`}
              >
                <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                  <span className="font-bold text-slate-200">{m.userName}</span>
                  {m.userRole === 'admin' && (
                    <Shield className="h-3 w-3 text-amber-400" aria-label="Admin" />
                  )}
                  <span className="ml-auto tabular-nums">
                    {new Date(m.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <p className="mt-0.5 break-words text-slate-100">{m.text}</p>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {error && (
        <div
          role="alert"
          className="mx-3 mb-2 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-200"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSend} className="flex items-center gap-2 border-t border-slate-800/80 p-2.5">
        <label htmlFor="fan-chat-input" className="sr-only">
          Chat message
        </label>
        <input
          id="fan-chat-input"
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={400}
          placeholder={user ? 'Say something nice…' : 'Sign in to join fan chat…'}
          className="flex-1 rounded-xl border border-slate-700/80 bg-pitch-900 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending}
          aria-label="Send message"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-pitch-950 transition hover:bg-emerald-400 disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </section>
  );
}
