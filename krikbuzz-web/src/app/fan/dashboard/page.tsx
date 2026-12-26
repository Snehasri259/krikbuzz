'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Bell,
  Bot,
  MessageSquare,
  Mic,
  Play,
  Sparkles,
  Trophy,
  Zap
} from 'lucide-react';
import { AuthGate } from '@/components/AuthGate';
import { TopHeader } from '@/components/TopHeader';
import { TeamBadge } from '@/components/TeamBadge';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { LeaderboardEntry, MatchStatus, MatchSummary } from '@/lib/types';

export default function FanDashboardPage() {
  const { user, token } = useAuth();
  const [tab, setTab] = useState<MatchStatus>('live');
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [myPoints, setMyPoints] = useState<{ totalPoints: number; exactHits: number; totalPredictions: number } | null>(null);
  const [loading, setLoading] = useState(true);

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
    const timer = setInterval(() => void load(), 6000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!token) return;
    api
      .getMyPredictions(token)
      .then((res) =>
        setMyPoints({
          totalPoints: res.totalPoints,
          exactHits: res.exactHits,
          totalPredictions: res.totalPredictions
        })
      )
      .catch(() => setMyPoints(null));
  }, [token]);

  const featured = matches.find((m) => m.status === tab) ?? matches.find((m) => m.id === 'demo') ?? matches[0];
  const filtered = matches.filter((m) => m.status === tab);

  const tiles = [
    { href: featured ? `/match/${featured.id}` : '/matches', label: 'Live Scores', icon: Activity },
    { href: '/match/demo?tab=feed', label: 'Commentary', icon: Mic },
    { href: '/predictions', label: 'Predictions', icon: Trophy },
    { href: '/leaderboard', label: 'Leaderboard', icon: Zap },
    { href: '/match/demo?tab=chat', label: 'Fan Chat', icon: MessageSquare },
    { href: '/match/demo?tab=ask', label: 'Ask the Match', icon: Bot },
    { href: '/notifications', label: 'Wicket Alerts', icon: Bell },
    { href: '/match/demo', label: 'Simulator', icon: Play }
  ];

  return (
    <AuthGate>
    <div className="kb-app-bg min-h-screen flex flex-col pb-24 md:pb-10">
      <TopHeader />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-5 space-y-6">
        {/* Greeting strip */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#2BC48A]">
              {user ? `Welcome back, ${user.name}` : 'Fan Match Centre'}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F8FAF7]">
              Live Cricket Hub
            </h1>
          </div>
          {myPoints && (
            <Link
              href="/profile"
              className="rounded-xl border border-[#087A50]/40 bg-[#123D30] px-3.5 py-2 text-right"
            >
              <div className="text-[10px] uppercase tracking-wide text-[#A3BBB2]">Your Points</div>
              <div className="tabular-score text-lg font-bold text-[#F47A35] leading-tight">
                {myPoints.totalPoints} pts
              </div>
            </Link>
          )}
        </div>

        {/* Segmented pill tabs matching mobile concept */}
        <div className="grid grid-cols-3 gap-1.5 rounded-full bg-[#123D30]/80 p-1 border border-white/10 max-w-md">
          {(['live', 'upcoming', 'completed'] as MatchStatus[]).map((status) => {
            const active = tab === status;
            return (
              <button
                key={status}
                type="button"
                onClick={() => setTab(status)}
                className={`rounded-full py-2 text-xs sm:text-sm font-semibold capitalize transition-colors ${
                  active
                    ? 'bg-[#087A50] text-[#F8FAF7] shadow-sm'
                    : 'text-[#A3BBB2] hover:text-[#F8FAF7]'
                }`}
              >
                {status}
              </button>
            );
          })}
        </div>

        {/* Featured Stadium Backdrop Match Card */}
        {loading ? (
          <div className="kb-card h-56 animate-pulse" />
        ) : featured ? (
          <Link
            href={`/match/${featured.id}`}
            className="relative block overflow-hidden rounded-2xl border border-[#087A50]/50 shadow-2xl shadow-black/40 group"
          >
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-cover bg-center transition-transform duration-500 group-hover:scale-[1.02]"
              style={{ backgroundImage: "url('/hero-stadium.jpg')" }}
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-b from-[#081A15]/75 via-[#081A15]/75 to-[#081A15]/95"
            />
            <div className="relative p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                    featured.status === 'live'
                      ? 'bg-[#F47A35] text-white'
                      : 'bg-[#123D30] text-[#F8FAF7] border border-white/15'
                  }`}
                >
                  {featured.status === 'live' && (
                    <span className="h-2 w-2 rounded-full bg-white live-dot" />
                  )}
                  {featured.status}
                </span>
                <span className="rounded-full bg-black/40 border border-white/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-[#F8FAF7]">
                  {featured.format} {featured.simulated ? '· DEMO' : ''}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4 py-1">
                <div className="flex flex-col items-center gap-1.5 w-20">
                  <TeamBadge code={featured.teamAShort} size="lg" />
                  <span className="font-display text-sm font-bold text-[#F8FAF7]">
                    {featured.teamAShort}
                  </span>
                </div>

                <div className="text-center flex-1">
                  {featured.status !== 'upcoming' ? (
                    <>
                      <div className="tabular-score text-4xl sm:text-5xl font-bold text-[#F8FAF7] leading-none">
                        {featured.runs}/{featured.wickets}
                      </div>
                      <div className="mt-1.5 tabular-score text-sm text-[#A3BBB2]">
                        ({featured.overs} ov · RR {featured.runRate.toFixed(2)})
                      </div>
                    </>
                  ) : (
                    <div className="font-display text-xl font-bold text-[#F8FAF7]">
                      Starts Soon
                    </div>
                  )}
                </div>

                <div className="flex flex-col items-center gap-1.5 w-20">
                  <TeamBadge code={featured.teamBShort} size="lg" />
                  <span className="font-display text-sm font-bold text-[#F8FAF7]">
                    {featured.teamBShort}
                  </span>
                </div>
              </div>

              <p className="text-center text-xs sm:text-sm text-[#F8FAF7]/90 font-medium">
                {featured.summaryText || featured.venue}
              </p>

              <div className="mx-auto flex w-fit items-center gap-2 rounded-full bg-[#123D30]/90 border border-[#087A50]/50 px-4 py-1.5 text-xs font-semibold text-[#F8FAF7]">
                <Play className="h-3.5 w-3.5 text-[#2BC48A]" aria-hidden="true" />
                Open Live Match Centre
              </div>
            </div>
          </Link>
        ) : (
          <div className="kb-card p-6 text-center text-sm text-[#A3BBB2]">
            No matches available right now.
          </div>
        )}

        {/* Cricket Experience 4×2 tile grid */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#F8FAF7]">Cricket Experience</h2>
            <Link href="/matches" className="text-xs font-semibold text-[#2BC48A] hover:underline">
              All matches
            </Link>
          </div>
          <div className="grid grid-cols-4 gap-2.5 sm:gap-3">
            {tiles.map((t) => {
              const Icon = t.icon;
              return (
                <Link
                  key={t.label}
                  href={t.href}
                  className="kb-card bg-[#0F2B22] hover:bg-[#123D30] hover:border-[#087A50] transition-colors px-2 py-3.5 flex flex-col items-center justify-center text-center gap-1.5"
                >
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#087A50]/25 text-[#2BC48A]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="text-[11px] font-medium text-[#F8FAF7] leading-tight">
                    {t.label}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>

        {/* Trophy Competition Banner */}
        <section className="relative overflow-hidden rounded-2xl border border-[#087A50]/40 bg-[#123D30]">
          <img
            src="/compete-trophy.jpg"
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 h-full w-2/3 object-cover object-right opacity-85"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#123D30] via-[#123D30]/85 to-transparent"
          />
          <div className="relative p-5 sm:p-6 space-y-3 max-w-md">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#F8FAF7]">
              Don&apos;t Just Watch. Compete.
            </h2>
            <p className="text-xs sm:text-sm text-[#A3BBB2]">
              Predict next-over runs. Earn points. Climb the global fan leaderboard.
            </p>
            <Link
              href="/predictions"
              className="kb-btn-tangerine inline-flex items-center gap-1.5 px-5 text-xs rounded-full min-h-[40px]"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Join Predictions
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </section>

        {/* Filtered matches + Leaderboard preview */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <section className="lg:col-span-7 space-y-3">
            <h2 className="font-display text-lg font-bold text-[#F8FAF7] capitalize">
              {tab} Fixtures
            </h2>
            {filtered.length === 0 ? (
              <div className="kb-card p-5 text-sm text-[#A3BBB2]">
                No {tab} matches right now. Check the other tabs or{' '}
                <Link href="/matches" className="text-[#2BC48A] underline">
                  Real Feeds
                </Link>
                .
              </div>
            ) : (
              <div className="space-y-2.5">
                {filtered.map((m) => (
                  <Link
                    key={m.id}
                    href={`/match/${m.id}`}
                    className="kb-card p-4 flex items-center justify-between gap-3 hover:border-[#087A50] transition-colors"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase">
                        <span className={m.status === 'live' ? 'text-[#F47A35]' : 'text-[#A3BBB2]'}>
                          {m.status}
                        </span>
                        <span className="text-[#A3BBB2]">· {m.format}</span>
                        {m.simulated && (
                          <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] text-[#A3BBB2]">
                            DEMO
                          </span>
                        )}
                      </div>
                      <div className="font-display text-base font-bold text-[#F8FAF7] truncate">
                        {m.teamAName} vs {m.teamBName}
                      </div>
                      <div className="text-xs text-[#A3BBB2] truncate">{m.summaryText || m.venue}</div>
                    </div>
                    {m.status !== 'upcoming' ? (
                      <div className="text-right shrink-0">
                        <div className="tabular-score text-lg font-bold text-[#F8FAF7]">
                          {m.runs}/{m.wickets}
                        </div>
                        <div className="tabular-score text-[11px] text-[#A3BBB2]">{m.overs} ov</div>
                      </div>
                    ) : (
                      <ArrowRight className="h-4 w-4 text-[#2BC48A] shrink-0" aria-hidden="true" />
                    )}
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#F8FAF7]">Top Fans</h2>
              <Link href="/leaderboard" className="text-xs font-semibold text-[#2BC48A] hover:underline">
                Full rankings
              </Link>
            </div>
            <div className="kb-card p-4 space-y-2">
              {leaderboard.length === 0 ? (
                <p className="text-xs text-[#A3BBB2] py-3 text-center">
                  No predictions settled yet. Be the first on the board!
                </p>
              ) : (
                leaderboard.map((row) => (
                  <div
                    key={row.userId}
                    className="flex items-center justify-between rounded-xl bg-[#081A15]/60 px-3 py-2 text-sm"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="tabular-score w-5 font-bold text-[#F47A35]">#{row.rank}</span>
                      <span className="font-medium text-[#F8FAF7] truncate">{row.name}</span>
                    </div>
                    <span className="tabular-score font-bold text-[#2BC48A]">{row.points}</span>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
    </AuthGate>
  );
}
