'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { AlertTriangle, Send, ShieldCheck } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { ChatMessage } from '@/lib/types';

export function ChatPanel({
  matchId,
  messages,
  onMessageSent
}: {
  matchId: string;
  messages: ChatMessage[];
  onMessageSent: (msg: ChatMessage) => void;
}) {
  const { user, token } = useAuth();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!token || !text.trim()) return;
    setError(null);
    setSending(true);
    try {
      const res = await api.postChat(matchId, text.trim(), token);
      onMessageSent(res.message);
      setText('');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 429) {
          setError(`Slow down! ${err.message}`);
        } else if (err.status === 422) {
          setError(`Blocked by moderation: ${err.message}`);
        } else {
          setError(err.message);
        }
      } else {
        setError('Failed to send message.');
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="kb-card flex flex-col overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#16233a] px-4 py-3">
        <h3 className="font-display text-base font-bold text-[#F5F7FB]">Live Fan Chat</h3>
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#8995A8]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#3DDC84]" aria-hidden="true" />
          Moderated · 5 msgs / 10s
        </span>
      </div>

      {/* Plain-text message list — NEVER renders raw HTML */}
      <div
        className="flex flex-col gap-2.5 overflow-y-auto p-4 max-h-[360px] min-h-[220px]"
        role="log"
        aria-live="polite"
        aria-label="Match chat messages"
      >
        {messages.length === 0 ? (
          <div className="my-auto text-center text-sm text-[#8995A8]">
            No messages yet. Start the match-day banter!
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className="rounded-xl border border-white/5 bg-[#080d19]/60 px-3 py-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-[#6BA6FF]">
                  {m.userName}
                  {m.userRole === 'admin' && (
                    <span className="rounded bg-[#B7F34A]/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#B7F34A]">
                      Admin
                    </span>
                  )}
                </span>
                <span className="text-[11px] text-[#8995A8]">
                  {new Date(m.createdAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit'
                  })}
                </span>
              </div>
              <p className="mt-1 break-words text-sm text-[#F5F7FB]">{m.text}</p>
            </div>
          ))
        )}
      </div>

      <div className="border-t border-white/10 p-3">
        {!user ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8995A8]">
            <span>Log in to join the live chat.</span>
            <Link href="/login" className="kb-btn-primary inline-flex items-center px-4 text-xs">
              Log in
            </Link>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-2">
            {error && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-lg border border-[#FF5263]/40 bg-[#FF5263]/10 px-3 py-2 text-xs text-[#FF5263]"
              >
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                {error}
              </div>
            )}
            <div className="flex gap-2">
              <label htmlFor="chat-input" className="sr-only">
                Chat message
              </label>
              <input
                id="chat-input"
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Write a message (plain text only)..."
                maxLength={280}
                className="min-h-[44px] flex-1 rounded-xl border border-white/15 bg-[#080d19] px-3.5 text-sm text-[#F5F7FB] placeholder:text-[#8995A8]/70 focus:border-[#2878FF]"
              />
              <button
                type="submit"
                disabled={sending || !text.trim()}
                className="kb-btn-primary inline-flex items-center justify-center gap-1.5 px-4 text-sm disabled:opacity-50"
                aria-label="Send message"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
