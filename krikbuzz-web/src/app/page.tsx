'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Bot,
  CalendarClock,
  MessageSquare,
  Sparkles,
  Wifi
} from 'lucide-react';
import { TopHeader } from '@/components/TopHeader';
import { api } from '@/lib/api';
import { MatchSummary } from '@/lib/types';

export default function LandingPage() {
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await api.listMatches();
        if (active) setMatches(res.matches);
      } catch {
        // Leave fallback empty state cleanly
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    const timer = setInterval(() => void load(), 6000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const liveMatch = matches.find((m) => m.id === 'demo') ?? matches.find((m) => m.status === 'live');
  const upcomingMatches = matches.filter((m) => m.status === 'upcoming');

  const features = [
    {
      title: 'Live Score & Replay',
      desc: 'Every delivery streamed via native WebSocket with zero gaps and instant reconnect replay.',
      icon: Activity,
      accent: 'text-[#B7F34A] bg-[#B7F34A]/10 border-[#B7F34A]/25'
    },
    {
      title: 'Over Predictions',
      desc: 'Predict 0–5, 6–10, or 11+ runs before the over starts. 10 pts exact, 3 pts adjacent, AI hint included.',
      icon: Sparkles,
      accent: 'text-[#FFBE55] bg-[#FFBE55]/10 border-[#FFBE55]/25'
    },
    {
      title: 'Ask the Match AI',
      desc: 'Grounded answers computed directly from stored deliveries. Never invents stats — refuses unknowns.',
      icon: Bot,
      accent: 'text-[#6BA6FF] bg-[#6BA6FF]/10 border-[#6BA6FF]/25'
    },
    {
      title: 'Moderated Fan Chat',
      desc: 'Real-time match room with plain-text safety, 5 msg/10s rate limits, and automated abuse blocking.',
      icon: MessageSquare,
      accent: 'text-[#3DDC84] bg-[#3DDC84]/10 border-[#3DDC84]/25'
    }
  ];

  return (
    <div className="min-h-screen flex flex-col">
      <TopHeader />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:py-10 space-y-8">
        {/* Hero Section */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#B7F34A]/35 bg-[#B7F34A]/10 px-3 py-1 text-xs font-semibold text-[#B7F34A]">
              <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
              Real-Time Match Centre · Simulated Cricket
            </div>

            <div className="space-y-2">
              <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-[#F5F7FB] leading-[1.08]">
                Feel the Game.{' '}
                <span className="text-[#B7F34A]">Live!</span>
              </h1>
              <p className="max-w-xl text-base text-[#8995A8] leading-relaxed">
                Follow every ball with instant WebSocket updates, verified AI commentary,
                next-over predictions, grounded match Q&amp;A, moderated fan chat, and an
                offline-ready mobile scorecard.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/match/demo"
                className="kb-btn-primary inline-flex items-center justify-center gap-2 px-6 text-sm"
              >
                Open Live Match
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/signup"
                className="kb-btn-secondary inline-flex items-center justify-center px-6 text-sm"
              >
                Sign up free
              </Link>
            </div>
          </div>

          {/* Live Demo Score Card */}
          <div className="lg:col-span-5">
            <div className="kb-card border-[#2878FF]/35 bg-gradient-to-br from-[#16233a] via-[#111B2D] to-[#0b1322] p-5 shadow-2xl shadow-black/50 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B7F34A]/40 bg-[#B7F34A]/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#B7F34A]">
                  <span className="h-2 w-2 rounded-full bg-[#B7F34A] live-dot" />
                  Live Demo
                </span>
                <span className="rounded-full bg-white/5 px-2.5 py-0.5 text-[11px] font-semibold text-[#8995A8]">
                  Simulated T20
                </span>
              </div>

              {loading ? (
                <div className="space-y-3 animate-pulse">
                  <div className="h-5 w-3/4 rounded bg-white/10" />
                  <div className="h-12 w-1/2 rounded bg-white/10" />
                  <div className="h-4 w-2/3 rounded bg-white/10" />
                </div>
              ) : liveMatch ? (
                <>
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#F5F7FB]">
                      {liveMatch.teamAName} vs {liveMatch.teamBName}
                    </h2>
                    <p className="text-xs text-[#8995A8]">{liveMatch.venue}</p>
                  </div>

                  <div className="flex items-baseline justify-between gap-4 border-y border-white/10 py-3">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-[#8995A8]">
                        {liveMatch.currentInnings === 2 ? liveMatch.teamBShort : liveMatch.teamAShort} · Inn {liveMatch.currentInnings}
                      </div>
                      <div className="tabular-score text-[40px] font-bold leading-none text-[#F5F7FB]">
                        {liveMatch.runs}/{liveMatch.wickets}
                      </div>
                    </div>
                    <div className="text-right text-sm text-[#8995A8] space-y-1">
                      <div>
                        Overs{' '}
                        <strong className="tabular-score text-[#F5F7FB]">{liveMatch.overs}</strong>
                      </div>
                      <div>
                        RR{' '}
                        <strong className="tabular-score text-[#F5F7FB]">
                          {liveMatch.runRate.toFixed(2)}
                        </strong>
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-[#8995A8] truncate">
                    {liveMatch.summaryText || 'Live simulated innings in progress'}
                  </p>
                </>
              ) : (
                <div className="text-sm text-[#8995A8] py-4">
                  Start the API server to stream the live simulated demo match.
                </div>
              )}

              <Link
                href="/match/demo"
                className="kb-btn-primary flex w-full items-center justify-center gap-2 text-sm"
              >
                Watch Ball-by-Ball
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>

        {/* Feature Cards */}
        <section aria-labelledby="features-heading" className="space-y-4">
          <h2 id="features-heading" className="font-display text-2xl font-bold text-[#F5F7FB]">
            Built for Match-Day Speed
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {features.map((feat) => {
              const Icon = feat.icon;
              return (
                <article key={feat.title} className="kb-card p-5 space-y-3">
                  <div className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border ${feat.accent}`}>
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-base font-bold text-[#F5F7FB]">{feat.title}</h3>
                  <p className="text-sm text-[#8995A8] leading-relaxed">{feat.desc}</p>
                </article>
              );
            })}
          </div>
        </section>

        {/* Upcoming Simulated Matches */}
        <section aria-labelledby="upcoming-heading" className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 id="upcoming-heading" className="font-display text-2xl font-bold text-[#F5F7FB]">
              Upcoming Simulated Fixtures
            </h2>
            <Link href="/matches" className="text-sm font-semibold text-[#6BA6FF] hover:underline">
              View all
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {upcomingMatches.length === 0 ? (
              <div className="kb-card p-5 text-sm text-[#8995A8] md:col-span-2">
                No upcoming fixtures loaded yet. Visit the Matches page to check live and completed games.
              </div>
            ) : (
              upcomingMatches.map((m) => (
                <Link
                  key={m.id}
                  href={`/match/${m.id}`}
                  className="kb-card p-4 hover:border-[#2878FF]/50 transition-colors flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 font-semibold text-[#6BA6FF]">
                      <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                      Upcoming
                    </span>
                    <span className="rounded-full bg-white/5 px-2 py-0.5 text-[10px] font-semibold uppercase text-[#8995A8]">
                      Simulated
                    </span>
                  </div>
                  <h3 className="font-display text-base font-bold text-[#F5F7FB]">{m.title}</h3>
                  <p className="text-xs text-[#8995A8]">
                    {m.venue} · {new Date(m.startTime).toLocaleString()}
                  </p>
                </Link>
              ))
            )}
          </div>
        </section>
      </main>

      <footer className="border-t border-white/10 py-6 text-center text-xs text-[#8995A8] px-4">
        <p className="font-medium text-[#F5F7FB]/80">All data is simulated.</p>
        <p className="mt-1">
          Fictional teams, players, schedules and live scores built for demonstration — no real video streaming.
        </p>
      </footer>
    </div>
  );
}
