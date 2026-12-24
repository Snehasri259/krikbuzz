'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Bot,
  CheckCircle2,
  LogIn,
  MessageSquare,
  Shield,
  Sparkles,
  Star,
  UserPlus,
  Users,
  Wifi,
  WifiOff,
  Zap
} from 'lucide-react';
import { TopHeader } from '@/components/TopHeader';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { MatchSummary } from '@/lib/types';

const DEMO_REVIEWS = [
  {
    name: 'Riya Sharma',
    tag: 'Demo Fan · T20 Follower',
    rating: 5,
    quote:
      'Every ball hits in under a second and the scorecard even stayed available when my mobile data dropped on the metro.'
  },
  {
    name: 'Karthik Reddy',
    tag: 'Demo Fan · Prediction Player',
    rating: 5,
    quote:
      'Predicting the next over bucket with the AI pace hint makes every tight over feel thrilling.'
  },
  {
    name: 'Meera Nair',
    tag: 'Demo Fan · Stats Nerd',
    rating: 4,
    quote:
      'Love that Ask the Match actually refuses unknown questions instead of making up fake cricket stats.'
  }
];

export default function LandingPage() {
  const { user } = useAuth();
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await api.listMatches();
        if (active) setMatches(res.matches);
      } catch {
        // Keep clean fallback state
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
  const ongoingCount = matches.filter((m) => m.status === 'live').length;

  const features = [
    {
      title: 'Sub-Second Live Feed',
      desc: 'Native WebSocket delivery with gapless, duplicate-free replay whenever you reconnect.',
      icon: Activity,
      accent: 'text-[#B7F34A] bg-[#B7F34A]/10 border-[#B7F34A]/25'
    },
    {
      title: 'Next-Over Predictions',
      desc: 'Pick 0–5, 6–10, or 11+ runs before the over locks. Earn 10 pts exact, 3 pts adjacent, with AI hints.',
      icon: Sparkles,
      accent: 'text-[#FFBE55] bg-[#FFBE55]/10 border-[#FFBE55]/25'
    },
    {
      title: 'Grounded Ask the Match',
      desc: 'Ask about scores, top scorer, run rate, or the last over. Zero hallucinations — refuses unknowns.',
      icon: Bot,
      accent: 'text-[#6BA6FF] bg-[#6BA6FF]/10 border-[#6BA6FF]/25'
    },
    {
      title: 'Moderated Fan Chat',
      desc: 'Per-match room with plain-text rendering, 5 msg/10s rate limits, and automated abuse blocking.',
      icon: MessageSquare,
      accent: 'text-[#3DDC84] bg-[#3DDC84]/10 border-[#3DDC84]/25'
    },
    {
      title: 'Offline PWA Scorecard',
      desc: 'Service Worker + snapshot cache keep your batting, bowling, and fall-of-wickets readable offline.',
      icon: WifiOff,
      accent: 'text-[#6BA6FF] bg-[#6BA6FF]/10 border-[#6BA6FF]/25'
    },
    {
      title: 'Role-Enforced Admin Console',
      desc: 'Server-verified RBAC lets admins start, stop, or step the live simulator and monitor connected fans.',
      icon: Shield,
      accent: 'text-[#FF5263] bg-[#FF5263]/10 border-[#FF5263]/25'
    }
  ];

  const steps = [
    {
      num: '01',
      title: 'Sign in or Create Account',
      desc: 'Fans register in seconds to unlock predictions, chat, and rankings. Admins use the same server-verified login.'
    },
    {
      num: '02',
      title: 'Open Ongoing Matches',
      desc: 'Browse Live, Upcoming, and Completed simulated fixtures with real-time score cards and match summaries.'
    },
    {
      num: '03',
      title: 'Follow, Predict & Ask Live',
      desc: 'Stream every delivery with AI commentary, lock next-over picks, chat safely, and query match facts instantly.'
    }
  ];

  return (
    <div className="min-h-screen flex flex-col">
      <TopHeader />

      <main className="flex-1">
        {/* 1. HERO SECTION */}
        <section className="relative overflow-hidden border-b border-white/10">
          {/* Subtle stadium backdrop + gradient overlay */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-25"
            style={{ backgroundImage: "url('/hero-stadium.jpg')" }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#080d19]/75 via-[#080d19]/85 to-[#080d19]"
          />

          <div className="relative mx-auto max-w-7xl px-4 py-10 sm:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-[#B7F34A]/35 bg-[#B7F34A]/10 px-3 py-1 text-xs font-semibold text-[#B7F34A]">
                <span className="h-2 w-2 rounded-full bg-[#B7F34A] live-dot" />
                {ongoingCount > 0 ? `${ongoingCount} Live Match Streaming Now` : 'Live Cricket Match Centre'}
                <span className="text-[#8995A8]">·</span>
                <span className="text-[#F5F7FB]/90">Simulated</span>
              </div>

              <div className="space-y-3">
                <h1 className="font-display text-4xl sm:text-6xl font-bold tracking-tight text-[#F5F7FB] leading-[1.05]">
                  Feel the Game.{' '}
                  <span className="text-[#B7F34A]">Live!</span>
                </h1>
                <p className="max-w-xl text-base sm:text-lg text-[#8995A8] leading-relaxed">
                  Your mobile-first cricket stadium with ball-by-ball WebSocket updates,
                  verified AI commentary, next-over predictions, grounded match Q&amp;A,
                  and moderated fan chat — all in one fast PWA.
                </p>
              </div>

              {/* Auth-first CTAs */}
              <div className="flex flex-wrap items-center gap-3">
                {user ? (
                  <>
                    <Link
                      href={user.role === 'admin' ? '/admin' : '/matches'}
                      className="kb-btn-primary inline-flex items-center justify-center gap-2 px-6 text-sm"
                    >
                      {user.role === 'admin' ? 'Open Admin Console' : 'Go to Ongoing Matches'}
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    <Link
                      href="/match/demo"
                      className="kb-btn-secondary inline-flex items-center justify-center gap-2 px-5 text-sm"
                    >
                      Open Live Feed
                    </Link>
                  </>
                ) : (
                  <>
                    <Link
                      href="/login"
                      className="kb-btn-primary inline-flex items-center justify-center gap-2 px-6 text-sm"
                    >
                      <LogIn className="h-4 w-4" aria-hidden="true" />
                      Sign in
                    </Link>
                    <Link
                      href="/signup"
                      className="kb-btn-secondary inline-flex items-center justify-center gap-2 px-6 text-sm"
                    >
                      <UserPlus className="h-4 w-4" aria-hidden="true" />
                      Create Account
                    </Link>
                    <Link
                      href="/login?mode=admin"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#FFBE55]/35 bg-[#FFBE55]/10 px-4 min-h-[44px] text-sm font-semibold text-[#FFBE55] hover:bg-[#FFBE55]/20 transition-colors"
                    >
                      <Shield className="h-4 w-4" aria-hidden="true" />
                      Login as Admin
                    </Link>
                  </>
                )}
              </div>

              {/* Quick rating + users strip right in hero */}
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-1 text-xs sm:text-sm text-[#8995A8]">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-4 w-4 text-[#6BA6FF]" aria-hidden="true" />
                  <strong className="text-[#F5F7FB]">12.4k+</strong> demo fans
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Star className="h-4 w-4 fill-[#FFBE55] text-[#FFBE55]" aria-hidden="true" />
                  <strong className="text-[#F5F7FB]">4.8/5</strong> sample rating
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Zap className="h-4 w-4 text-[#B7F34A]" aria-hidden="true" />
                  <strong className="text-[#F5F7FB]">129 ms</strong> max WS latency (50 clients)
                </span>
              </div>
            </div>

            {/* Right: Live Demo Match Preview Card */}
            <div className="lg:col-span-5">
              <div className="kb-card border-[#2878FF]/40 bg-[#111B2D]/95 backdrop-blur-md p-5 shadow-2xl shadow-black/60 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B7F34A]/40 bg-[#B7F34A]/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#B7F34A]">
                    <span className="h-2 w-2 rounded-full bg-[#B7F34A] live-dot" />
                    Ongoing Now
                  </span>
                  <span className="rounded-full bg-white/5 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-[#8995A8]">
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
                        <div className="tabular-score text-[42px] font-bold leading-none text-[#F5F7FB]">
                          {liveMatch.runs}/{liveMatch.wickets}
                        </div>
                      </div>
                      <div className="text-right text-sm text-[#8995A8] space-y-1">
                        <div>
                          Overs <strong className="tabular-score text-[#F5F7FB]">{liveMatch.overs}</strong>
                        </div>
                        <div>
                          RR <strong className="tabular-score text-[#F5F7FB]">{liveMatch.runRate.toFixed(2)}</strong>
                        </div>
                      </div>
                    </div>
                    <p className="text-xs text-[#8995A8] truncate">
                      {liveMatch.summaryText || 'Live simulated innings underway'}
                    </p>
                  </>
                ) : (
                  <div className="py-4 text-sm text-[#8995A8]">
                    Live simulated feed ready — sign in to open ongoing matches.
                  </div>
                )}

                <Link
                  href="/match/demo"
                  className="kb-btn-primary flex w-full items-center justify-center gap-2 text-sm"
                >
                  Preview Live Feed
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* 2. FEATURES SECTION */}
        <section id="features" className="mx-auto max-w-7xl px-4 py-12 sm:py-16 space-y-6">
          <div className="max-w-2xl space-y-2">
            <span className="text-xs font-semibold uppercase tracking-widest text-[#B7F34A]">
              Platform Features
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#F5F7FB]">
              Everything You Need on Match Day
            </h2>
            <p className="text-sm sm:text-base text-[#8995A8]">
              Engineered for instant live updates, fair predictions, grounded AI answers, and safe fan chat.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {features.map((feat) => {
              const Icon = feat.icon;
              return (
                <article key={feat.title} className="kb-card p-5 space-y-3 hover:border-[#2878FF]/40 transition-colors">
                  <div className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border ${feat.accent}`}>
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-[#F5F7FB]">{feat.title}</h3>
                  <p className="text-sm text-[#8995A8] leading-relaxed">{feat.desc}</p>
                </article>
              );
            })}
          </div>
        </section>

        {/* 3. HOW THE FLOW WORKS */}
        <section className="border-y border-white/10 bg-[#111B2D]/40">
          <div className="mx-auto max-w-7xl px-4 py-12 sm:py-14 space-y-6">
            <div className="text-center max-w-xl mx-auto space-y-1.5">
              <span className="text-xs font-semibold uppercase tracking-widest text-[#6BA6FF]">
                Simple Flow
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F7FB]">
                From Sign-In to Ball-by-Ball Action
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {steps.map((s) => (
                <div key={s.num} className="kb-card p-5 space-y-2">
                  <span className="font-mono text-2xl font-bold text-[#B7F34A]">{s.num}</span>
                  <h3 className="font-display text-base font-bold text-[#F5F7FB]">{s.title}</h3>
                  <p className="text-sm text-[#8995A8] leading-relaxed">{s.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 4. USERS & RATINGS (clearly labelled simulated/demo metrics) */}
        <section id="ratings" className="mx-auto max-w-7xl px-4 py-12 sm:py-16 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1.5">
              <span className="text-xs font-semibold uppercase tracking-widest text-[#FFBE55]">
                Community &amp; Ratings (Demo Data)
              </span>
              <h2 className="font-display text-3xl font-bold text-[#F5F7FB]">
                Loved by Cricket Fans
              </h2>
            </div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#FFBE55]/35 bg-[#FFBE55]/10 px-3.5 py-1.5 text-sm font-semibold text-[#FFBE55]">
              <Star className="h-4 w-4 fill-[#FFBE55]" aria-hidden="true" />
              4.8 / 5.0 · 2,140 sample ratings
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="kb-card p-4 text-center">
              <div className="tabular-score text-2xl sm:text-3xl font-bold text-[#F5F7FB]">12,480</div>
              <div className="mt-1 text-xs text-[#8995A8]">Simulated Demo Fans</div>
            </div>
            <div className="kb-card p-4 text-center">
              <div className="tabular-score text-2xl sm:text-3xl font-bold text-[#FFBE55]">4.8★</div>
              <div className="mt-1 text-xs text-[#8995A8]">Sample App Rating</div>
            </div>
            <div className="kb-card p-4 text-center">
              <div className="tabular-score text-2xl sm:text-3xl font-bold text-[#3DDC84]">94,200+</div>
              <div className="mt-1 text-xs text-[#8995A8]">Sample Predictions</div>
            </div>
            <div className="kb-card p-4 text-center">
              <div className="tabular-score text-2xl sm:text-3xl font-bold text-[#6BA6FF]">60 ms</div>
              <div className="mt-1 text-xs text-[#8995A8]">Verified p50 WS Latency</div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {DEMO_REVIEWS.map((r) => (
              <article key={r.name} className="kb-card p-5 space-y-3">
                <div className="flex items-center gap-0.5" aria-label={`${r.rating} out of 5 stars`}>
                  {Array.from({ length: 5 }).map((_, idx) => (
                    <Star
                      key={idx}
                      className={`h-4 w-4 ${
                        idx < r.rating
                          ? 'fill-[#FFBE55] text-[#FFBE55]'
                          : 'text-[#8995A8]/40'
                      }`}
                      aria-hidden="true"
                    />
                  ))}
                </div>
                <p className="text-sm text-[#F5F7FB]/90 leading-relaxed">&ldquo;{r.quote}&rdquo;</p>
                <div className="pt-1">
                  <div className="text-sm font-semibold text-[#F5F7FB]">{r.name}</div>
                  <div className="text-xs text-[#8995A8]">{r.tag}</div>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* 5. SIGN IN / CREATE ACCOUNT / ADMIN GATEWAY */}
        <section className="mx-auto max-w-7xl px-4 pb-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Fan Gateway */}
            <div className="lg:col-span-7 kb-card border-[#2878FF]/40 bg-gradient-to-br from-[#16233a] to-[#111B2D] p-6 sm:p-8 flex flex-col justify-between gap-5">
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#B7F34A]">
                  <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
                  For Cricket Fans
                </span>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F7FB]">
                  Ready to Join the Ongoing Matches?
                </h2>
                <p className="text-sm text-[#8995A8] max-w-lg">
                  Sign in if you already have an account, or create a new fan account to predict
                  next-over totals, chat live, and track your leaderboard rank.
                </p>
                <ul className="flex flex-wrap gap-x-4 gap-y-1.5 pt-1 text-xs text-[#F5F7FB]/85">
                  <li className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#3DDC84]" aria-hidden="true" />
                    Free fan account
                  </li>
                  <li className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#3DDC84]" aria-hidden="true" />
                    Live predictions &amp; points
                  </li>
                  <li className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#3DDC84]" aria-hidden="true" />
                    Offline scorecard PWA
                  </li>
                </ul>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link href="/login" className="kb-btn-primary inline-flex items-center gap-2 px-6 text-sm">
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  Sign in
                </Link>
                <Link href="/signup" className="kb-btn-secondary inline-flex items-center gap-2 px-6 text-sm">
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  Create New Account
                </Link>
              </div>
            </div>

            {/* Admin Gateway */}
            <div className="lg:col-span-5 kb-card border-[#FFBE55]/35 bg-gradient-to-br from-[#231f16]/70 to-[#111B2D] p-6 sm:p-8 flex flex-col justify-between gap-5">
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#FFBE55]">
                  <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                  For Match Admins
                </span>
                <h2 className="font-display text-2xl font-bold text-[#F5F7FB]">
                  Manage the Live Simulator
                </h2>
                <p className="text-sm text-[#8995A8]">
                  Start, stop, or step deliveries, watch simulator heartbeat, sequence numbers,
                  connected WebSocket clients, and AI provider quota. Role is verified strictly on the server.
                </p>
              </div>
              <Link
                href="/login?mode=admin"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#FFBE55]/50 bg-[#FFBE55]/15 px-6 min-h-[44px] text-sm font-semibold text-[#FFBE55] hover:bg-[#FFBE55]/25 transition-colors w-full sm:w-fit"
              >
                <Shield className="h-4 w-4" aria-hidden="true" />
                Login as Admin
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* 6. FOOTER WITH USERS, RATINGS & DISCLAIMER */}
      <footer className="border-t border-white/10 bg-[#060a14]">
        <div className="mx-auto max-w-7xl px-4 py-10 space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
            <div className="md:col-span-5 space-y-3">
              <img src="/krikbuzz-logo.svg" alt="Krikbuzz Live" className="h-9 w-auto" />
              <p className="text-sm text-[#8995A8] max-w-sm">
                Feel the Game. Live! Mobile-first cricket match centre powered by WebSockets,
                grounded AI, and an offline-capable scorecard.
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[#F5F7FB]/90">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1">
                  <Users className="h-3.5 w-3.5 text-[#6BA6FF]" aria-hidden="true" />
                  12,480 demo users
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FFBE55]/30 bg-[#FFBE55]/10 px-3 py-1 text-[#FFBE55]">
                  <Star className="h-3.5 w-3.5 fill-[#FFBE55]" aria-hidden="true" />
                  4.8 / 5.0 sample rating
                </span>
              </div>
            </div>

            <div className="md:col-span-3 space-y-2.5 text-sm">
              <h3 className="font-display font-bold text-[#F5F7FB]">App</h3>
              <ul className="space-y-1.5 text-[#8995A8]">
                <li><Link href="/matches" className="hover:text-[#F5F7FB]">Ongoing Matches</Link></li>
                <li><Link href="/match/demo" className="hover:text-[#F5F7FB]">Live Match Centre</Link></li>
                <li><Link href="#features" className="hover:text-[#F5F7FB]">Features</Link></li>
                <li><Link href="#ratings" className="hover:text-[#F5F7FB]">Users &amp; Ratings</Link></li>
              </ul>
            </div>

            <div className="md:col-span-4 space-y-2.5 text-sm">
              <h3 className="font-display font-bold text-[#F5F7FB]">Account Access</h3>
              <ul className="space-y-1.5 text-[#8995A8]">
                <li><Link href="/login" className="hover:text-[#F5F7FB]">Fan Sign in</Link></li>
                <li><Link href="/signup" className="hover:text-[#F5F7FB]">Create New Account</Link></li>
                <li><Link href="/login?mode=admin" className="hover:text-[#FFBE55]">Login as Admin</Link></li>
                <li><Link href="/profile" className="hover:text-[#F5F7FB]">Profile &amp; Points</Link></li>
              </ul>
            </div>
          </div>

          <div className="border-t border-white/10 pt-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#8995A8]">
            <p className="font-medium text-[#F5F7FB]/80">
              All data is simulated — fictional teams, players, schedules, user counts, ratings, and scores.
            </p>
            <p>© {new Date().getFullYear()} Krikbuzz Live · No video streaming</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
