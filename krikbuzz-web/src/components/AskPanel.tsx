'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import { AlertCircle, Bot, Mic, MicOff, Send, ShieldCheck, Volume2, VolumeX } from 'lucide-react';
import { api, ApiError } from '@/lib/api';

interface QaItem {
  id: string;
  question: string;
  answer: string;
  refused: boolean;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechCtor = new () => SpeechRecognitionLike;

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

  // Bonus: Voice "Ask the Match" state (Web Speech API)
  const [voiceSupported, setVoiceSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [speakAnswers, setSpeakAnswers] = useState(false);
  const recogRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const win = window as unknown as {
      SpeechRecognition?: SpeechCtor;
      webkitSpeechRecognition?: SpeechCtor;
    };
    setVoiceSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));
    return () => {
      recogRef.current?.stop();
    };
  }, []);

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

      if (speakAnswers && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          const utt = new SpeechSynthesisUtterance(res.answer);
          utt.lang = 'en-IN';
          window.speechSynthesis.speak(utt);
        } catch {
          // Ignore speech synthesis errors
        }
      }
    } catch (err) {
      if (err instanceof ApiError) setError(err.message);
      else setError('Could not reach Ask the Match right now.');
    } finally {
      setLoading(false);
    }
  }

  function toggleVoice() {
    if (typeof window === 'undefined') return;
    if (listening) {
      recogRef.current?.stop();
      setListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: SpeechCtor;
      webkitSpeechRecognition?: SpeechCtor;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) {
      setError('Voice input is not supported in this browser. Try Chrome or Edge.');
      return;
    }

    setError(null);
    const recognition = new Ctor();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim() ?? '';
      if (transcript) {
        setQuestion(transcript);
        void ask(transcript);
      }
    };
    recognition.onerror = () => {
      setListening(false);
      setError('Could not capture voice input. Check microphone permission and retry.');
    };
    recognition.onend = () => {
      setListening(false);
    };
    recogRef.current = recognition;
    setListening(true);
    try {
      recognition.start();
    } catch {
      setListening(false);
      setError('Could not start microphone.');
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
            Verified answers computed directly from stored deliveries — type or ask by voice.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSpeakAnswers((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              speakAnswers
                ? 'border-[#F47A35] bg-[#F47A35]/20 text-[#F47A35]'
                : 'border-white/15 bg-white/5 text-[#A3BBB2] hover:text-[#F8FAF7]'
            }`}
            aria-pressed={speakAnswers}
            title="Read answers aloud"
          >
            {speakAnswers ? <Volume2 className="h-3.5 w-3.5" aria-hidden="true" /> : <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />}
            {speakAnswers ? 'Voice On' : 'Read Aloud'}
          </button>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#087A50]/50 bg-[#087A50]/25 px-2.5 py-1 text-[11px] font-semibold text-[#2BC48A]">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Grounded AI
          </span>
        </div>
      </div>

      <div className="flex gap-1.5 overflow-x-auto no-scrollbar px-1 -mx-1 scroll-pl-1 pb-1 sm:mx-0 sm:px-0 sm:flex-wrap sm:overflow-visible">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => void ask(q)}
            disabled={loading}
            className="shrink-0 whitespace-nowrap rounded-full border border-white/10 bg-[#081A15]/75 px-3 py-1.5 text-xs text-[#F8FAF7] hover:border-[#087A50] hover:bg-[#123D30] min-h-[36px]"
          >
            {q}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="flex items-center gap-2 min-w-0">
        <label htmlFor="ask-input" className="sr-only">Ask a question about this match</label>
        <input
          id="ask-input"
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={listening ? 'Listening...' : 'Ask score, top scorer, RR...'}
          maxLength={240}
          className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-white/15 bg-[#081A15] px-3 text-sm text-[#F8FAF7] placeholder:text-[#A3BBB2]/65 focus:border-[#087A50]"
        />
        <button
          type="button"
          onClick={toggleVoice}
          disabled={!voiceSupported || loading}
          title={voiceSupported ? (listening ? 'Stop listening' : 'Ask by voice') : 'Voice input unsupported in this browser'}
          aria-label={listening ? 'Stop voice input' : 'Ask the match by voice'}
          className={`inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl border transition-colors disabled:opacity-40 ${
            listening
              ? 'border-[#F47A35] bg-[#F47A35] text-white live-dot'
              : 'border-white/15 bg-[#123D30] text-[#2BC48A] hover:border-[#087A50]'
          }`}
        >
          {listening ? <MicOff className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
        </button>
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="kb-btn-primary inline-flex h-[44px] shrink-0 items-center justify-center gap-1.5 px-3.5 sm:px-4 text-sm disabled:opacity-50"
          aria-label="Send question"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">{loading ? '...' : 'Ask'}</span>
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
            Tap a quick question, type, or use the mic button to ask about the current match.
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
