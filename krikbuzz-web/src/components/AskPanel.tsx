'use client';

import { FormEvent, useState } from 'react';
import { AlertCircle, Bot, Send, ShieldCheck } from 'lucide-react';
import { api, ApiError } from '@/lib/api';

interface QaItem {
  id: string;
  question: string;
  answer: string;
  refused: boolean;
}

const SUGGESTED_QUESTIONS = [
  'What is the current score and run rate?',
  'Who is the top scorer?',
  'Who is the best bowler?',
  'What happened in the previous over?',
  'How many extras and wides?',
  'What is the weather forecast?'
];

export function AskPanel({ matchId }: { matchId: string }) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<QaItem[]>([]);

  async function ask(q: string) {
    const trimmed = q.trim();
    if (!trimmed) return;
    setError(null);
    setLoading(true);
    try {
      const res = await api.askMatch(matchId, trimmed);
      setHistory((prev) => [
        { id: `${Date.now()}-${Math.random()}`, question: trimmed, answer: res.answer, refused: res.refused },
        ...prev
      ]);
      setQuestion('');
    } catch (err) {
      if (err instanceof ApiError) setError(err.message);
      else setError('Could not reach Ask the Match right now.');
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void ask(question);
  }

  return (
    <section className="kb-card p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 font-display text-lg font-bold text-[#F8FAF7]">
            <Bot className="h-5 w-5 text-[#2BC48A]" aria-hidden="true" />
            Ask the Match
          </h3>
          <p className="mt-0.5 text-xs text-[#A3BBB2]">
            Verified answers computed directly from stored deliveries — never invents stats.
          </p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-[#087A50]/50 bg-[#087A50]/25 px-2.5 py-1 text-[11px] font-semibold text-[#2BC48A]">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Grounded AI
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => void ask(q)}
            disabled={loading}
            className="rounded-full border border-white/10 bg-[#081A15]/75 px-3 py-1.5 text-xs text-[#F8FAF7] hover:border-[#087A50] hover:bg-[#123D30] min-h-[36px]"
          >
            {q}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2">
        <label htmlFor="ask-input" className="sr-only">Ask a question about this match</label>
        <input
          id="ask-input"
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about score, top scorer, run rate, last over..."
          maxLength={240}
          className="min-h-[44px] flex-1 rounded-xl border border-white/15 bg-[#081A15] px-3.5 text-sm text-[#F8FAF7] placeholder:text-[#A3BBB2]/65 focus:border-[#087A50]"
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="kb-btn-primary inline-flex items-center gap-1.5 px-4 text-sm disabled:opacity-50"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          <span>{loading ? '...' : 'Ask'}</span>
        </button>
      </form>

      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-[#F47A35]/40 bg-[#F47A35]/10 px-3 py-2 text-xs text-[#F47A35]">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          {error}
        </div>
      )}

      <div className="space-y-3" aria-live="polite">
        {history.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/10 p-5 text-center text-xs text-[#A3BBB2]">
            Tap a quick question above or ask anything verifiable about the current match.
          </div>
        ) : (
          history.map((item) => (
            <article key={item.id} className="rounded-xl border border-white/10 bg-[#081A15]/70 p-3.5 space-y-1.5">
              <div className="text-xs font-semibold text-[#2BC48A]">Q: {item.question}</div>
              <p className="text-sm leading-relaxed text-[#F8FAF7]">{item.answer}</p>
              <div className="pt-1">
                {item.refused ? (
                  <span className="inline-flex rounded-full bg-[#F47A35]/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-[#F47A35]">
                    Refused — outside match data
                  </span>
                ) : (
                  <span className="inline-flex rounded-full bg-[#087A50]/25 px-2 py-0.5 text-[10px] font-semibold uppercase text-[#2BC48A]">
                    Computed from database
                  </span>
                )}
              </div>
            </article>
          ))
        )}
      </div>
    </section>
  );
}
