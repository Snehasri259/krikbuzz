'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Radio,
  Sparkles
} from 'lucide-react';
import { TopHeader } from '@/components/TopHeader';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { MatchStatus, MatchSummary } from '@/lib/types';

export default function MatchesPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<MatchStatus>('live');
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = () => {
      api
        .listMatches()
        .then((res) => {
          if (!active) return;
          setMatches(res.matches);
          setError(null);
        })
        .catch(() => {
          if (active) setError('Could not load matches right now.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };
    load();
    const timer = setInterval(load, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const liveMatch = matches.find((m) => m.id === 'demo') ?? matches.find((m) => m.status === 'live');
  const filtered = matches.filter((m) => m.status === tab);

  return (
    <div className="min-h-screen flex flex-col">
      <TopHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 space-y-6">
        {/* Welcome / App Hub Header */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#B7F34A]">
              {user ? `Welcome back, ${user.name}` : 'Match Centre Hub'}
            </p>
            <h1 className="mt-1 font-display text-3xl sm:text-4xl font-bold text-[#F5F7FB]">
              Ongoing &amp; Upcoming Matches
            </h1>
            <p className="text-sm text-[#8995A8]">
              Pick a match to open the live feed, AI commentary, predictions, chat, and scorecard. All data is simulated.
            </p>
          </div>
          {!user && (
            <div className="flex items-center gap-2">
              <Link href="/login" className="kb-btn-primary inline-flex items-center px-4 text-sm">
                Sign in
              </Link>
              <Link href="/signup" className="kb-btn-secondary inline-flex items-center px-4 text-sm">
                Sign up
              </Link>
            </div>
          )}
        </div>

        {/* Featured Ongoing Match Spotlight */}
        {liveMatch && (
          <Link
            href={`/match/${liveMatch.id}`}
            className="block kb-card border-[#B7F34A]/35 bg-gradient-to-r from-[#16233a] via-[#111B2D] to-[#0f1c2e] p-5 sm:p-6 hover:border-[#B7F34A]/70 transition-colors"
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B7F34A]/40 bg-[#B7F34A]/15 px-2.5 py-0.5 text-[11px] font-bold uppercase text-[#B7F34A]">
                    <span className="h-2 w-2 rounded-full bg-[#B7F34A] live-dot" />
                    Featured Live Feed
                  </span>
                  <span className="rounded-full bg-white/5 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-[#8995A8]">
                    Simulated {liveMatch.format}
                  </span>
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-[#F5F7FB]">
                  {liveMatch.teamAName} vs {liveMatch.teamBName}
                </h2>
                <p className="text-xs text-[#8995A8]">
                  {liveMatch.venue} · {liveMatch.summaryText}
                </p>
              </div>

              <div className="flex items-center justify-between md:justify-end gap-5">
                <div className="text-left md:text-right">
                  <div className="tabular-score text-3xl sm:text-4xl font-bold text-[#F5F7FB] leading-none">
                    {liveMatch.runs}/{liveMatch.wickets}
                  </div>
                  <div className="mt-1 text-xs text-[#8995A8] tabular-score">
                    {liveMatch.overs} ov · RR {liveMatch.runRate.toFixed(2)}
                  </div>
                </div>
                <span className="kb-btn-primary inline-flex items-center gap-1.5 px-5 text-sm shrink-0">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Live Feed
                </span>
              </div>
            </div>
          </Link>
        )}

        {/* Filter tabs */}
        <div role="tablist" aria-label="Filter matches" className="flex gap-2 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'live', label: 'Live', icon: Radio },
              { id: 'upcoming', label: 'Upcoming', icon: CalendarClock },
              { id: 'completed', label: 'Completed', icon: CheckCircle2 }
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            const count = matches.filter((m) => m.status === t.id).length;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold min-h-[44px] transition-colors shrink-0 ${
                  active
                    ? 'bg-[#2878FF] text-[#F5F7FB]'
                    : 'bg-[#111B2D] border border-white/10 text-[#8995A8] hover:text-[#F5F7FB]'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {t.label}
                <span className={`ml-1 rounded-full px-1.5 py-0.5 text-[10px] font-mono ${active ? 'bg-white/20 text-white' : 'bg-white/10 text-[#8995A8]'}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="kb-card h-40 animate-pulse" />
            <div className="kb-card h-40 animate-pulse" />
          </div>
        ) : error ? (
          <div className="kb-card p-6 text-center text-sm text-[#FF5263]">{error}</div>
        ) : filtered.length === 0 ? (
          <div className="kb-card p-6 text-center text-sm text-[#8995A8]">
            No {tab} simulated matches right now.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filtered.map((m) => (
              <Link
                key={m.id}
                href={`/match/${m.id}`}
                className="kb-card p-5 flex flex-col justify-between gap-4 hover:border-[#2878FF]/60 transition-colors"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    {m.status === 'live' ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#B7F34A]/15 border border-[#B7F34A]/40 px-2.5 py-0.5 font-bold uppercase text-[#B7F34A]">
                        <span className="h-2 w-2 rounded-full bg-[#B7F34A] live-dot" />
                        Live
                      </span>
                    ) : (
                      <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-semibold uppercase text-[#8995A8]">
                        {m.status}
                      </span>
                    )}
                    <span className="text-[#8995A8]">Simulated {m.format}</span>
                  </div>

                  <h2 className="font-display text-lg font-bold text-[#F5F7FB]">{m.title}</h2>
                  <p className="text-xs text-[#8995A8]">{m.venue}</p>

                  {m.status !== 'upcoming' && (
                    <div className="pt-1 tabular-score text-2xl font-bold text-[#F5F7FB]">
                      {m.runs}/{m.wickets}{' '}
                      <span className="text-sm font-normal text-[#8995A8]">
                        ({m.overs} ov · RR {m.runRate.toFixed(2)})
                      </span>
                    </div>
                  )}
                  <p className="text-xs text-[#8995A8]">{m.summaryText}</p>
                </div>

                <div className="flex items-center justify-end gap-1 text-sm font-semibold text-[#6BA6FF]">
                  Open Match Centre
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
