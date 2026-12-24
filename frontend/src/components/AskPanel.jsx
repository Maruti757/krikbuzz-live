import React, { useState, useRef } from 'react';
import { Mic, MicOff, Send, Sparkles } from 'lucide-react';
import { api } from '../api.js';

const SUGGESTIONS = [
  'What is the current score?',
  'Who is the top scorer?',
  'Who took the most wickets?',
  'What are the extras?',
];

export function AskPanel({ matchId }) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [history, setHistory] = useState([]);
  const [error, setError] = useState(null);
  const recRef = useRef(null);

  const ask = async (qText) => {
    const clean = (qText ?? question).trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.askMatch(matchId, clean);
      setHistory((prev) => [{ question: clean, answer: res.answer, source: res.source }, ...prev].slice(0, 8));
      setQuestion('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Bonus: Voice "Ask the match" using Web Speech API
  const toggleVoice = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError('Voice input is not supported in this browser.');
      return;
    }

    if (listening && recRef.current) {
      recRef.current.stop();
      setListening(false);
      return;
    }

    const rec = new SpeechRecognition();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onstart = () => {
      setListening(true);
      setError(null);
    };
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setQuestion(transcript);
        ask(transcript);
      }
    };
    rec.onerror = () => {
      setError('Could not capture voice input. Try typing instead.');
      setListening(false);
    };
    rec.onend = () => {
      setListening(false);
    };

    recRef.current = rec;
    rec.start();
  };

  return (
    <section className="glass-card rounded-2xl p-4 space-y-3" aria-label="Ask the Match AI">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          <h2 className="text-sm font-bold text-white">Ask the Match</h2>
        </div>
        <span className="text-[10px] font-medium text-emerald-300/80">
          Grounded · Zero hallucinations
        </span>
      </div>

      {/* Quick chips */}
      <div className="flex flex-wrap gap-1.5">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            disabled={loading}
            onClick={() => ask(s)}
            className="rounded-full border border-slate-700/80 bg-pitch-900 px-2.5 py-1 text-[11px] text-slate-300 transition hover:border-emerald-500/50 hover:text-emerald-200"
          >
            {s}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask();
        }}
        className="flex items-center gap-2"
      >
        <label htmlFor="ask-match-input" className="sr-only">
          Ask a question about the match
        </label>
        <input
          id="ask-match-input"
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about score, batters, wickets…"
          className="flex-1 rounded-xl border border-slate-700/80 bg-pitch-900 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
        />
        <button
          type="button"
          onClick={toggleVoice}
          aria-label={listening ? 'Stop voice input' : 'Ask with voice'}
          title="Voice Ask the Match"
          className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition ${
            listening
              ? 'border-rose-400 bg-rose-500/20 text-rose-300 animate-pulse'
              : 'border-slate-700/80 bg-pitch-800 text-slate-300 hover:border-emerald-400 hover:text-emerald-300'
          }`}
        >
          {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>
        <button
          type="submit"
          disabled={loading}
          aria-label="Ask question"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-pitch-950 transition hover:bg-emerald-400 disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>

      {error && <p className="text-xs text-rose-300" role="alert">{error}</p>}
      {loading && <p className="text-xs text-emerald-300 animate-pulse">Checking stored match data…</p>}

      {history.length > 0 && (
        <div className="space-y-2 max-h-56 overflow-y-auto pt-1">
          {history.map((item, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-800/80 bg-pitch-900/70 p-3 text-xs space-y-1 animate-slide-in"
            >
              <p className="font-semibold text-slate-300">Q: {item.question}</p>
              <p className="text-emerald-100 leading-relaxed">{item.answer}</p>
              <p className="text-[10px] text-slate-500 uppercase tracking-wider">
                Source: {item.source}
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
