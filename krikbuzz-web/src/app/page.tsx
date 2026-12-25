'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bell,
  Bot,
  MessageSquare,
  Mic,
  Send,
  ShieldCheck,
  Sparkles,
  Trophy
} from 'lucide-react';
import { PublicNav } from '@/components/PublicNav';
import { PublicFooter } from '@/components/PublicFooter';
import { TeamBadge } from '@/components/TeamBadge';
import { api } from '@/lib/api';
import { LeaderboardEntry, MatchSummary } from '@/lib/types';

const FEATURES = [
  {
    title: 'Live Cricket Scores',
    desc: 'Sub-second WebSocket updates with gapless replay on reconnect.',
    icon: Activity
  },
  {
    title: 'Ball-by-Ball Commentary',
    desc: 'Verified live commentary lines powered by Gemini / Groq with template guards.',
    icon: Mic
  },
  {
    title: 'Player Statistics',
    desc: 'Live batting, bowling, extras, strike rates, and fall of wickets.',
    icon: BarChart3
  },
  {
    title: 'Match Predictions',
    desc: 'Call each over bucket (0–5, 6–10, 11+) before it locks.',
    icon: Sparkles
  },
  {
    title: 'Leaderboards',
    desc: 'Climb match and global rankings with exact-hit tie-breakers.',
    icon: Trophy
  },
  {
    title: 'Fan Community',
    desc: 'Moderated match-specific chat rooms with rate limiting.',
    icon: MessageSquare
  },
  {
    title: 'Ask the Match AI',
    desc: 'Grounded Q&A computed directly from stored deliveries.',
    icon: Bot
  },
  {
    title: 'Wicket Notifications',
    desc: 'Instant wicket, boundary, and match alerts in your header.',
    icon: Bell
  }
];

export default function LandingPage() {
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  // Interactive Ask the Match mini-preview wired to real backend
  const [question, setQuestion] = useState('');
  const [askAnswer, setAskAnswer] = useState<string | null>(null);
  const [askBusy, setAskBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [mRes, lRes] = await Promise.all([
          api.listMatches(),
          api.getGlobalLeaderboard().catch(() => ({ leaderboard: [] }))
        ]);
        if (!active) return;
        setMatches(mRes.matches);
        setLeaderboard(lRes.leaderboard.slice(0, 5));
      } catch {
        // Keep clean empty state
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    const timer = setInterval(() => void load(), 8000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  async function handleAsk(e: FormEvent) {
    e.preventDefault();
    const q = question.trim();
    if (!q || askBusy) return;
    setAskBusy(true);
    try {
      const res = await api.askMatch('demo', q);
      setAskAnswer(res.answer);
    } catch {
      setAskAnswer('Ask the Match is currently unavailable — open the live match centre to retry.');
    } finally {
      setAskBusy(false);
    }
  }

  const liveMatch = matches.find((m) => m.id === 'demo') ?? matches.find((m) => m.status === 'live');
  const upcomingMatch = matches.find((m) => m.status === 'upcoming');
  const completedMatch = matches.find((m) => m.status === 'completed');

  const featuredCards = [liveMatch, upcomingMatch, completedMatch].filter(Boolean) as MatchSummary[];

  return (
    <div className="kb-light-bg min-h-screen flex flex-col">
      <PublicNav />

      <main className="flex-1">
        {/* SECTION 1: HERO */}
        <section className="relative overflow-hidden bg-[#F8FAF7] border-b border-[#123D30]/10">
          {/* Background stadium action photo on right blending into soft white */}
          <div
            aria-hidden="true"
            className="pointer-events-none hidden md:block absolute inset-y-0 right-0 w-[68%] bg-cover bg-center"
            style={{ backgroundImage: "url('/hero-cricket-action.jpg')" }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none hidden md:block absolute inset-0 bg-gradient-to-r from-[#F8FAF7] via-[#F8FAF7]/88 to-transparent"
          />

          <div className="relative mx-auto max-w-7xl px-4 sm:px-6 py-10 sm:py-16 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full bg-[#E8EFEA] border border-[#087A50]/20 px-3 py-1 text-xs font-semibold text-[#123D30]">
                <span className="h-2 w-2 rounded-full bg-[#F47A35] live-dot" />
                Krikbuzz Live · Feel the Game. Live!
              </div>

              <h1 className="font-display text-4xl sm:text-5xl lg:text-[58px] font-bold tracking-tight leading-[1.03] text-[#123D30]">
                Every Ball.
                <br />
                Every Moment.
                <br />
                <span className="text-[#F47A35]">Every Emotion.</span>
              </h1>

              <p className="max-w-lg text-base sm:text-lg text-[#202923]/80 leading-relaxed">
                Your game-day companion for live cricket scores, ball-by-ball updates, match insights
                and a community that lives every moment of cricket.
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/matches"
                  className="kb-btn-primary inline-flex items-center gap-2 px-6 text-sm rounded-full shadow-md shadow-[#087A50]/20"
                >
                  Explore Matches
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/auth"
                  className="kb-btn-outline-dark inline-flex items-center gap-2 px-6 text-sm rounded-full"
                >
                  Get Started
                </Link>
              </div>
            </div>

            {/* Right: Floating realistic match score preview (real backend data only) */}
            <div className="lg:col-span-6 flex lg:justify-end">
              <div className="w-full max-w-sm rounded-2xl bg-white/95 backdrop-blur-md border border-[#123D30]/12 shadow-xl shadow-[#081A15]/12 p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F47A35]/12 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#F47A35]">
                    <span className="h-2 w-2 rounded-full bg-[#F47A35] live-dot" />
                    {liveMatch ? 'Live' : 'Match Centre'}
                  </span>
                  <span className="rounded-full bg-[#E8EFEA] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#123D30]">
                    {liveMatch?.simulated ? 'DEMO' : 'Live Feed'}
                  </span>
                </div>

                {loading ? (
                  <div className="space-y-2.5 animate-pulse py-2">
                    <div className="h-6 w-2/3 rounded bg-[#E8EFEA]" />
                    <div className="h-6 w-1/2 rounded bg-[#E8EFEA]" />
                  </div>
                ) : liveMatch ? (
                  <>
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <TeamBadge code={liveMatch.teamAShort} size="sm" />
                          <span className="font-display text-base font-bold text-[#123D30] truncate">
                            {liveMatch.teamAShort}
                          </span>
                        </div>
                        <span className="tabular-score text-xl font-bold text-[#123D30]">
                          {liveMatch.currentInnings === 1
                            ? `${liveMatch.runs}/${liveMatch.wickets}`
                            : liveMatch.target !== null
                              ? `${liveMatch.target - 1}`
                              : '—'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <TeamBadge code={liveMatch.teamBShort} size="sm" />
                          <span className="font-display text-base font-bold text-[#123D30] truncate">
                            {liveMatch.teamBShort}
                          </span>
                        </div>
                        <span className="tabular-score text-xl font-bold text-[#123D30]">
                          {liveMatch.currentInnings === 2
                            ? `${liveMatch.runs}/${liveMatch.wickets}`
                            : 'Yet to bat'}
                        </span>
                      </div>
                    </div>

                    <div className="border-t border-[#123D30]/10 pt-2.5 flex items-center justify-between gap-2 text-xs text-[#202923]/75">
                      <span className="truncate font-medium">
                        {liveMatch.summaryText || `${liveMatch.overs} ov · RR ${liveMatch.runRate.toFixed(2)}`}
                      </span>
                      <span className="tabular-score font-semibold text-[#087A50] shrink-0">
                        ({liveMatch.overs} ov)
                      </span>
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-[#202923]/75 py-2">
                    Open Matches to view live simulated and cached real fixtures.
                  </p>
                )}

                <Link
                  href={liveMatch ? `/match/${liveMatch.id}` : '/matches'}
                  className="kb-btn-primary flex w-full items-center justify-center gap-1.5 text-xs rounded-xl min-h-[40px]"
                >
                  Open Live Match Centre
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>

          {/* Mobile action image */}
          <div className="md:hidden relative h-44 w-full overflow-hidden border-t border-[#123D30]/10">
            <img
              src="/hero-cricket-action.jpg"
              alt="Cricket batsman playing a lofted shot in stadium"
              className="h-full w-full object-cover object-right"
            />
          </div>
        </section>

        {/* SECTION 2: FEATURED MATCHES */}
        <section id="matches" className="mx-auto max-w-7xl px-4 sm:px-6 py-12 sm:py-16 space-y-6">
          <div className="text-center max-w-2xl mx-auto space-y-1.5">
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#123D30]">
              The Game Never Stops.
            </h2>
            <p className="text-sm sm:text-base text-[#202923]/70">
              Stay connected to every delivery, every wicket, and every turning point.
            </p>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="kb-light-card h-44 animate-pulse" />
              <div className="kb-light-card h-44 animate-pulse" />
              <div className="kb-light-card h-44 animate-pulse" />
            </div>
          ) : featuredCards.length === 0 ? (
            <div className="kb-mist-card p-8 text-center text-sm text-[#202923]/75">
              No matches scheduled right now.{' '}
              <Link href="/matches" className="font-semibold text-[#087A50] underline">
                Browse Real Feeds
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {featuredCards.map((m) => (
                <article
                  key={m.id}
                  className="kb-light-card p-5 flex flex-col justify-between gap-4 hover:border-[#087A50]/45 transition-colors"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                          m.status === 'live'
                            ? 'bg-[#087A50] text-white'
                            : m.status === 'upcoming'
                              ? 'bg-[#F47A35] text-white'
                              : 'bg-[#E8EFEA] text-[#123D30]'
                        }`}
                      >
                        {m.status === 'live' && (
                          <span className="h-1.5 w-1.5 rounded-full bg-white live-dot" />
                        )}
                        {m.status}
                      </span>
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-[#202923]/60">
                        {m.format} {m.simulated ? '· DEMO' : ''}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <TeamBadge code={m.teamAShort} size="sm" />
                      <div className="text-center min-w-0 flex-1">
                        <div className="font-display text-base font-bold text-[#123D30] truncate">
                          {m.teamAShort} vs {m.teamBShort}
                        </div>
                        {m.status !== 'upcoming' ? (
                          <div className="tabular-score text-lg font-bold text-[#202923]">
                            {m.runs}/{m.wickets}{' '}
                            <span className="text-xs font-medium text-[#202923]/60">
                              ({m.overs} ov)
                            </span>
                          </div>
                        ) : (
                          <div className="text-xs font-medium text-[#202923]/65">
                            {new Date(m.startTime).toLocaleDateString([], {
                              weekday: 'short',
                              day: 'numeric',
                              month: 'short'
                            })}
                          </div>
                        )}
                      </div>
                      <TeamBadge code={m.teamBShort} size="sm" />
                    </div>

                    <p className="text-xs text-[#202923]/75 text-center truncate">
                      {m.summaryText || m.venue}
                    </p>
                  </div>

                  <Link
                    href={`/match/${m.id}`}
                    className="kb-btn-primary inline-flex items-center justify-center gap-1.5 text-xs rounded-full min-h-[38px]"
                  >
                    {m.status === 'completed' ? 'View Details' : 'View Match'}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </article>
              ))}
            </div>
          )}

          <div className="text-center">
            <Link
              href="/matches"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#087A50] hover:underline"
            >
              See all simulated &amp; real CricketData.org matches
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </section>

        {/* SECTION 3 & 4: FEATURES + ASK THE MATCH */}
        <section id="features" className="bg-[#FFFFFF] border-y border-[#123D30]/10">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 py-12 sm:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left: Features grid */}
            <div className="lg:col-span-7 space-y-5">
              <div className="space-y-1.5">
                <h2 className="font-display text-3xl font-bold text-[#123D30]">
                  More Than Just a Scoreboard.
                </h2>
                <p className="text-sm text-[#202923]/70">
                  Built specifically for live cricket fans who want speed, context, and competition.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {FEATURES.map((f) => {
                  const Icon = f.icon;
                  return (
                    <article
                      key={f.title}
                      className="kb-mist-card p-3.5 flex flex-col items-center text-center gap-2 hover:border-[#087A50]/40 transition-colors"
                    >
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#087A50] shadow-sm">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <h3 className="font-display text-xs font-bold text-[#123D30] leading-snug">
                        {f.title}
                      </h3>
                      <p className="text-[11px] text-[#202923]/70 leading-snug">{f.desc}</p>
                    </article>
                  );
                })}
              </div>
            </div>

            {/* Right: Ask the Match interactive preview */}
            <div className="lg:col-span-5 kb-mist-card p-6 space-y-4">
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#087A50]/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[#087A50]">
                  <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                  Grounded AI Assistant
                </span>
                <h2 className="font-display text-2xl font-bold text-[#123D30]">
                  Got a Cricket Question? Ask the Match.
                </h2>
                <p className="text-xs sm:text-sm text-[#202923]/75">
                  Answers are computed directly from stored match deliveries — refusing unknowns
                  instead of inventing statistics.
                </p>
              </div>

              <form onSubmit={(e) => void handleAsk(e)} className="flex gap-2">
                <label htmlFor="landing-ask" className="sr-only">
                  Ask a cricket question
                </label>
                <input
                  id="landing-ask"
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="What is the current score and run rate?"
                  maxLength={240}
                  className="min-h-[44px] flex-1 rounded-xl border border-[#123D30]/15 bg-white px-3.5 text-sm text-[#202923] placeholder:text-[#202923]/45"
                />
                <button
                  type="submit"
                  disabled={askBusy || !question.trim()}
                  className="kb-btn-primary inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl disabled:opacity-50"
                  aria-label="Send question"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                </button>
              </form>

              {askAnswer && (
                <div className="rounded-xl bg-white border border-[#087A50]/25 p-3 text-xs leading-relaxed text-[#202923]">
                  <strong className="text-[#087A50]">Match Assistant:</strong> {askAnswer}
                </div>
              )}

              <Link
                href="/match/demo?tab=ask"
                className="kb-btn-primary inline-flex items-center gap-1.5 px-5 text-xs rounded-full min-h-[40px]"
              >
                Explore Ask the Match
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>

        {/* SECTION 5: FAN COMPETITION (Deep Green Full-Width Band) */}
        <section className="relative overflow-hidden bg-[#123D30] text-[#F8FAF7]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 py-12 sm:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 space-y-5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F47A35]/20 border border-[#F47A35]/40 px-3 py-1 text-xs font-bold uppercase tracking-wide text-[#F47A35]">
                <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                Fan Competition
              </span>
              <h2 className="font-display text-3xl sm:text-4xl font-bold leading-tight">
                Don&apos;t Just Watch. Compete.
              </h2>
              <p className="text-sm sm:text-base text-[#A3BBB2] max-w-lg leading-relaxed">
                Predict every upcoming over (0–5, 6–10, or 11+ runs) before the first delivery is
                bowled. Score 10 points for an exact bucket and 3 points for an adjacent call.
              </p>

              <div className="flex flex-wrap gap-3">
                <Link
                  href="/predictions"
                  className="kb-btn-tangerine inline-flex items-center gap-2 px-6 text-sm rounded-full"
                >
                  Join Predictions
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/leaderboard"
                  className="kb-btn-secondary inline-flex items-center gap-2 px-6 text-sm rounded-full"
                >
                  View Leaderboard
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6 space-y-3">
              <div className="rounded-2xl overflow-hidden border border-white/10 bg-[#081A15]/75">
                <img
                  src="/compete-trophy.jpg"
                  alt="Golden cricket championship trophy"
                  className="h-40 w-full object-cover object-right"
                />
                <div className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-[#A3BBB2]">
                    <span>Live Leaderboard</span>
                    <span>Points</span>
                  </div>
                  {leaderboard.length === 0 ? (
                    <p className="text-xs text-[#A3BBB2] py-2">
                      No prediction entries yet. Sign up and lock the first over pick to top the table.
                    </p>
                  ) : (
                    leaderboard.map((row) => (
                      <div
                        key={row.userId}
                        className="flex items-center justify-between rounded-xl bg-[#123D30]/60 px-3 py-2 text-sm"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="tabular-score w-5 font-bold text-[#F47A35]">
                            #{row.rank}
                          </span>
                          <span className="font-medium text-[#F8FAF7] truncate">{row.name}</span>
                        </div>
                        <span className="tabular-score font-bold text-[#2BC48A]">{row.points}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 6: COMMUNITY */}
        <section className="mx-auto max-w-7xl px-4 sm:px-6 py-12 sm:py-16">
          <div className="kb-mist-card p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-8 space-y-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#087A50]">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Moderated Fan Community
              </span>
              <h2 className="font-display text-3xl font-bold text-[#123D30]">
                Cricket Is Better Together.
              </h2>
              <p className="text-sm sm:text-base text-[#202923]/75 max-w-2xl">
                Jump into match-specific live chat rooms built for real cricket banter — safe
                plain-text rendering, sliding-window rate limits (5 msgs / 10s), automated
                moderation, and admin oversight.
              </p>
            </div>
            <div className="lg:col-span-4 flex lg:justify-end">
              <Link
                href="/match/demo?tab=chat"
                className="kb-btn-primary inline-flex items-center gap-2 px-6 text-sm rounded-full"
              >
                Open Live Chat
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>

        {/* SECTION 7: FINAL CTA BANNER */}
        <section className="relative overflow-hidden bg-[#123D30] text-[#F8FAF7]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-25"
            style={{ backgroundImage: "url('/hero-stadium.jpg')" }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#081A15]/90 via-[#123D30]/80 to-[#081A15]/90"
          />
          <div className="relative mx-auto max-w-7xl px-4 sm:px-6 py-12 sm:py-14 flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="space-y-1.5 text-center md:text-left">
              <h2 className="font-display text-2xl sm:text-4xl font-bold">
                Your Cricket Experience Starts Here.
              </h2>
              <p className="text-sm sm:text-base text-[#A3BBB2]">
                Follow the game. Understand every moment. Compete with the fans.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 shrink-0">
              <Link
                href="/auth"
                className="kb-btn-tangerine inline-flex items-center gap-2 px-6 text-sm rounded-full"
              >
                Get Started
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/matches"
                className="kb-btn-secondary inline-flex items-center gap-2 px-6 text-sm rounded-full"
              >
                Explore Matches
              </Link>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
