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
import { useAuth } from '@/lib/auth';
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
  const { user } = useAuth();
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const [question, setQuestion] = useState('');
  const [askAnswer, setAskAnswer] = useState<string | null>(null);
  const [askBusy, setAskBusy] = useState(false);

  const appTarget = (authedHref: string) => (user ? authedHref : '/auth');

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
      setAskAnswer('Ask the Match is currently unavailable — sign in to open the live match centre.');
    } finally {
      setAskBusy(false);
    }
  }

  const liveMatch = matches.find((m) => m.id === 'demo') ?? matches.find((m) => m.status === 'live');
  const upcomingMatch = matches.find((m) => m.status === 'upcoming');
  const completedMatch = matches.find((m) => m.status === 'completed');
  const featuredCards = [liveMatch, upcomingMatch, completedMatch].filter(Boolean) as MatchSummary[];

  return (
    <div id="top" className="kb-light-bg min-h-screen flex flex-col">
      <PublicNav />

      <main className="flex-1">
        {/* SECTION 1: HERO — Cricketer photo completely unobstructed */}
        <section className="relative overflow-hidden bg-[#F8FAF7] border-b border-[#123D30]/10">
          <div
            aria-hidden="true"
            className="pointer-events-none hidden md:block absolute inset-y-0 right-0 w-[64%] bg-cover bg-top"
            style={{ backgroundImage: "url('/hero-cricket-action.jpg')" }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none hidden md:block absolute inset-0 bg-gradient-to-r from-[#F8FAF7] via-[#F8FAF7]/92 via-38% to-transparent to-62%"
          />

          <div className="relative mx-auto max-w-7xl px-4 sm:px-6 py-12 sm:py-20 lg:py-24">
            <div className="max-w-xl space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full bg-[#E8EFEA] border border-[#087A50]/20 px-3 py-1 text-xs font-semibold text-[#123D30]">
                <span className="h-2 w-2 rounded-full bg-[#F47A35] live-dot" />
                Krikbuzz Live · Feel the Game. Live!
              </div>

              <h1 className="font-display text-4xl sm:text-5xl lg:text-[60px] font-bold tracking-tight leading-[1.03] text-[#123D30]">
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
                <a
                  href="#matches"
                  className="kb-btn-primary inline-flex items-center gap-2 px-6 text-sm rounded-full shadow-md shadow-[#087A50]/20"
                >
                  Explore Matches
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
                <Link
                  href={user ? (user.role === 'admin' ? '/admin/dashboard' : '/fan/dashboard') : '/auth'}
                  className="kb-btn-outline-dark inline-flex items-center gap-2 px-6 text-sm rounded-full"
                >
                  {user ? 'Open App' : 'Get Started'}
                </Link>
              </div>
            </div>
          </div>

          {/* Mobile hero action photo — cropped right onto the cricketer with zero empty white strip */}
          <div className="md:hidden relative h-72 w-full overflow-hidden border-t border-[#123D30]/10 bg-[#123D30]">
            <img
              src="/hero-cricket-action.jpg"
              alt="Cricket batsman playing a lofted shot in stadium"
              className="h-full w-full object-cover object-[88%_18%] scale-125 origin-[88%_20%]"
            />
          </div>
        </section>

        {/* LIVE SCORE PREVIEW STRIP (neatly BELOW hero — never overlaps the cricketer!) */}
        <section aria-label="Live match preview" className="bg-[#E8EFEA]/65 border-b border-[#123D30]/10">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 py-5">
            <div className="rounded-2xl bg-white border border-[#123D30]/12 shadow-sm p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F47A35] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
                  <span className="h-2 w-2 rounded-full bg-white live-dot" />
                  {liveMatch ? 'Live Now' : 'Match Centre'}
                </span>
                <span className="rounded-full bg-[#E8EFEA] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#123D30]">
                  {liveMatch?.simulated ? 'DEMO' : 'Live Feed'}
                </span>
                {liveMatch && (
                  <span className="text-xs text-[#202923]/65 hidden sm:inline">
                    {liveMatch.venue}
                  </span>
                )}
              </div>

              {loading ? (
                <div className="h-8 w-56 rounded-lg bg-[#E8EFEA] animate-pulse" />
              ) : liveMatch ? (
                <div className="flex flex-wrap items-center gap-4 sm:gap-6">
                  <div className="flex items-center gap-2.5">
                    <TeamBadge code={liveMatch.teamAShort} size="sm" />
                    <span className="font-display text-base font-bold text-[#123D30]">
                      {liveMatch.teamAShort} vs {liveMatch.teamBShort}
                    </span>
                    <TeamBadge code={liveMatch.teamBShort} size="sm" />
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="tabular-score text-2xl font-bold text-[#123D30]">
                      {liveMatch.runs}/{liveMatch.wickets}
                    </span>
                    <span className="tabular-score text-xs font-semibold text-[#087A50]">
                      ({liveMatch.overs} ov · RR {liveMatch.runRate.toFixed(2)})
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-[#202923]/75">Sign in to view ongoing live matches.</p>
              )}

              <Link
                href={appTarget(liveMatch ? `/match/${liveMatch.id}` : '/fan/dashboard')}
                className="kb-btn-primary inline-flex items-center justify-center gap-1.5 px-5 text-xs rounded-full min-h-[40px] shrink-0"
              >
                {user ? 'Open Live Match' : 'Sign in to Follow Live'}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>

        {/* SECTION 2: FEATURED MATCHES */}
        <section id="matches" className="scroll-mt-20 mx-auto max-w-7xl px-4 sm:px-6 py-12 sm:py-16 space-y-6">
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
              <Link href="/auth" className="font-semibold text-[#087A50] underline">
                Sign in to explore live feeds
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
                    href={appTarget(`/match/${m.id}`)}
                    className="kb-btn-primary inline-flex items-center justify-center gap-1.5 text-xs rounded-full min-h-[38px]"
                  >
                    {user ? (m.status === 'completed' ? 'View Details' : 'View Match') : 'Sign in to View Match'}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* SECTION 3 & 4: FEATURES + ASK THE MATCH */}
        <section id="features" className="scroll-mt-20 bg-[#FFFFFF] border-y border-[#123D30]/10">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 py-12 sm:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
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
                href={appTarget('/match/demo?tab=ask')}
                className="kb-btn-primary inline-flex items-center gap-1.5 px-5 text-xs rounded-full min-h-[40px]"
              >
                {user ? 'Open Voice Ask the Match' : 'Sign in for Full Match AI'}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>

        {/* SECTION 5: PREDICTIONS & LEADERBOARD (Deep Green Full-Width Band) */}
        <section id="predictions" className="scroll-mt-20 relative overflow-hidden bg-[#123D30] text-[#F8FAF7]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 py-12 sm:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 space-y-5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F47A35]/20 border border-[#F47A35]/40 px-3 py-1 text-xs font-bold uppercase tracking-wide text-[#F47A35]">
                <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                Fan Predictions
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
                  href={appTarget('/predictions')}
                  className="kb-btn-tangerine inline-flex items-center gap-2 px-6 text-sm rounded-full"
                >
                  {user ? 'Join Predictions' : 'Sign in to Predict'}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <a
                  href="#leaderboard"
                  className="kb-btn-secondary inline-flex items-center gap-2 px-6 text-sm rounded-full"
                >
                  View Leaderboard
                </a>
              </div>
            </div>

            <div id="leaderboard" className="scroll-mt-24 lg:col-span-6 space-y-3">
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

        {/* SECTION 6: ABOUT & COMMUNITY */}
        <section id="about" className="scroll-mt-20 mx-auto max-w-7xl px-4 sm:px-6 py-12 sm:py-16">
          <div className="kb-mist-card p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-8 space-y-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#087A50]">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                About Krikbuzz Live · Community
              </span>
              <h2 className="font-display text-3xl font-bold text-[#123D30]">
                Cricket Is Better Together.
              </h2>
              <p className="text-sm sm:text-base text-[#202923]/75 max-w-2xl">
                Krikbuzz Live is a cricket-first digital match centre built for fans and match
                operators. Sign in to unlock live WebSocket commentary, offline scorecards,
                moderated fan chat (5 msgs / 10s rate limit), voice AI Q&amp;A, and predictions.
              </p>
            </div>
            <div className="lg:col-span-4 flex flex-wrap lg:justify-end gap-2.5">
              <Link
                href={appTarget('/fan/dashboard')}
                className="kb-btn-primary inline-flex items-center gap-2 px-6 text-sm rounded-full"
              >
                {user ? 'Open Live Chat' : 'Sign in to Join'}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/about"
                className="kb-btn-outline-dark inline-flex items-center px-5 text-sm rounded-full"
              >
                Learn More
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
                Sign in as a Fan, create an account, or enter as Admin to unlock the full experience.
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
              <a
                href="#matches"
                className="kb-btn-secondary inline-flex items-center gap-2 px-6 text-sm rounded-full"
              >
                Explore Sections
              </a>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
