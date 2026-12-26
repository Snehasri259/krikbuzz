'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Globe,
  Radio,
  Search,
  Sparkles,
  X
} from 'lucide-react';
import { AuthGate } from '@/components/AuthGate';
import { TopHeader } from '@/components/TopHeader';
import { TeamBadge } from '@/components/TeamBadge';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import {
  ExternalMatchScorecard,
  ExternalMatchSummary,
  ExternalQuotaInfo,
  MatchStatus,
  MatchSummary
} from '@/lib/types';

type MatchTab = MatchStatus | 'external';

export default function MatchesPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<MatchTab>('live');
  const [query, setQuery] = useState('');
  const [formatFilter, setFormatFilter] = useState<'ALL' | 'T20' | 'ODI' | 'TEST'>('ALL');
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Real external feed (CricketData.org) state
  const [extLoaded, setExtLoaded] = useState(false);
  const [extLoading, setExtLoading] = useState(false);
  const [extConfigured, setExtConfigured] = useState(false);
  const [extCached, setExtCached] = useState(false);
  const [extFetchedAt, setExtFetchedAt] = useState<string | null>(null);
  const [extQuota, setExtQuota] = useState<ExternalQuotaInfo | null>(null);
  const [extMessage, setExtMessage] = useState<string | null>(null);
  const [extMatches, setExtMatches] = useState<ExternalMatchSummary[]>([]);
  const [extError, setExtError] = useState<string | null>(null);

  // Selected real scorecard modal/panel
  const [selectedCard, setSelectedCard] = useState<ExternalMatchScorecard | null>(null);
  const [cardLoading, setCardLoading] = useState(false);
  const [cardError, setCardError] = useState<string | null>(null);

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

  async function loadExternalMatches() {
    setExtLoading(true);
    setExtError(null);
    try {
      const res = await api.getExternalMatches();
      setExtConfigured(res.configured);
      setExtCached(res.cached);
      setExtFetchedAt(res.fetchedAt);
      setExtQuota(res.quota ?? null);
      setExtMatches(res.matches ?? []);
      setExtMessage(res.message ?? null);
      setExtLoaded(true);
    } catch {
      setExtError('Could not load real matches from CricketData.org right now.');
    } finally {
      setExtLoading(false);
    }
  }

  useEffect(() => {
    if (tab === 'external' && !extLoaded && !extLoading) {
      void loadExternalMatches();
    }
  }, [tab, extLoaded, extLoading]);

  async function openScorecard(matchId: string) {
    setCardLoading(true);
    setCardError(null);
    setSelectedCard(null);
    try {
      const res = await api.getExternalScorecard(matchId);
      if (res.quota) setExtQuota(res.quota);
      if (res.match) {
        setSelectedCard(res.match);
      } else {
        setCardError(res.message ?? 'Scorecard unavailable for this match.');
      }
    } catch {
      setCardError('Could not fetch scorecard from CricketData.org.');
    } finally {
      setCardLoading(false);
    }
  }

  const liveMatch = matches.find((m) => m.id === 'demo') ?? matches.find((m) => m.status === 'live');
  const q = query.trim().toLowerCase();
  const filtered =
    tab === 'external'
      ? []
      : matches.filter((m) => {
          if (m.status !== tab) return false;
          if (formatFilter !== 'ALL' && m.format.toUpperCase() !== formatFilter) return false;
          if (!q) return true;
          return (
            m.title.toLowerCase().includes(q) ||
            m.venue.toLowerCase().includes(q) ||
            m.teamAName.toLowerCase().includes(q) ||
            m.teamBName.toLowerCase().includes(q)
          );
        });

  const filteredExt = extMatches.filter((m) => {
    if (!q) return true;
    return m.name.toLowerCase().includes(q) || m.venue.toLowerCase().includes(q);
  });

  return (
    <AuthGate>
    <div className="kb-app-bg min-h-screen flex flex-col pb-24 md:pb-10">
      <TopHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#2BC48A]">
              {user ? `Welcome back, ${user.name}` : 'Public Match Discovery'}
            </p>
            <h1 className="mt-1 font-display text-3xl sm:text-4xl font-bold text-[#F8FAF7]">
              Matches
            </h1>
            <p className="text-sm text-[#A3BBB2]">
              Demonstration fixtures are clearly labelled <strong className="text-[#F47A35]">DEMO</strong>. Switch to <strong>Real Feeds</strong> for cached CricketData.org live scores.
            </p>
          </div>
          {!user && (
            <div className="flex items-center gap-2">
              <Link href="/auth" className="kb-btn-primary inline-flex items-center px-5 text-sm rounded-full">
                Login / Get Started
              </Link>
            </div>
          )}
        </div>

        {/* Featured live banner */}
        {liveMatch && (
          <Link
            href={`/match/${liveMatch.id}`}
            className="relative block overflow-hidden rounded-2xl border border-[#087A50]/55 hover:border-[#F47A35] transition-colors"
          >
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-cover bg-center opacity-35"
              style={{ backgroundImage: "url('/hero-stadium.jpg')" }}
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-[#081A15]/95 via-[#123D30]/85 to-[#081A15]/95"
            />
            <div className="relative p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F47A35] px-2.5 py-0.5 text-[11px] font-bold uppercase text-white">
                    <span className="h-2 w-2 rounded-full bg-white live-dot" />
                    Live Now
                  </span>
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#F8FAF7]">
                    {liveMatch.simulated ? 'DEMO' : ''} {liveMatch.format}
                  </span>
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-[#F8FAF7]">
                  {liveMatch.teamAName} vs {liveMatch.teamBName}
                </h2>
                <p className="text-xs text-[#A3BBB2]">
                  {liveMatch.venue} · {liveMatch.summaryText}
                </p>
              </div>

              <div className="flex items-center justify-between md:justify-end gap-5">
                <div className="text-left md:text-right">
                  <div className="tabular-score text-3xl sm:text-4xl font-bold text-[#F8FAF7] leading-none">
                    {liveMatch.runs}/{liveMatch.wickets}
                  </div>
                  <div className="mt-1 text-xs text-[#A3BBB2] tabular-score">
                    {liveMatch.overs} ov · RR {liveMatch.runRate.toFixed(2)}
                  </div>
                </div>
                <span className="kb-btn-tangerine inline-flex items-center gap-1.5 px-5 text-sm rounded-full shrink-0">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Live Feed
                </span>
              </div>
            </div>
          </Link>
        )}

        {/* Filter tabs + Search + Format filter */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div role="tablist" aria-label="Filter matches" className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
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
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold min-h-[42px] transition-colors shrink-0 ${
                    active
                      ? 'bg-[#087A50] text-[#F8FAF7]'
                      : 'bg-[#0F2B22] border border-white/10 text-[#A3BBB2] hover:text-[#F8FAF7]'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {t.label}
                  <span className={`ml-1 rounded-full px-1.5 py-0.5 text-[10px] font-mono ${active ? 'bg-white/20 text-white' : 'bg-white/10 text-[#A3BBB2]'}`}>
                    {count}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              role="tab"
              aria-selected={tab === 'external'}
              onClick={() => setTab('external')}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold min-h-[42px] transition-colors shrink-0 ${
                tab === 'external'
                  ? 'bg-[#F47A35] text-white'
                  : 'bg-[#0F2B22] border border-white/10 text-[#A3BBB2] hover:text-[#F8FAF7]'
              }`}
            >
              <Globe className="h-4 w-4" aria-hidden="true" />
              Real Feeds (Beta)
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 md:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#A3BBB2]" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search teams or venue..."
                className="min-h-[40px] w-full rounded-full border border-white/15 bg-[#0F2B22] pl-9 pr-3 text-xs text-[#F8FAF7] placeholder:text-[#A3BBB2]/70"
              />
            </div>
            {tab !== 'external' && (
              <select
                aria-label="Filter by format"
                value={formatFilter}
                onChange={(e) => setFormatFilter(e.target.value as 'ALL' | 'T20' | 'ODI' | 'TEST')}
                className="min-h-[40px] rounded-full border border-white/15 bg-[#0F2B22] px-3 text-xs font-semibold text-[#F8FAF7]"
              >
                <option value="ALL">All</option>
                <option value="T20">T20</option>
                <option value="ODI">ODI</option>
                <option value="TEST">TEST</option>
              </select>
            )}
          </div>
        </div>

        {/* Simulated/DB matches */}
        {tab !== 'external' && (
          loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="kb-card h-40 animate-pulse" />
              <div className="kb-card h-40 animate-pulse" />
            </div>
          ) : error ? (
            <div className="kb-card p-6 text-center text-sm text-[#F47A35]">{error}</div>
          ) : filtered.length === 0 ? (
            <div className="kb-card p-6 text-center text-sm text-[#A3BBB2]">
              No {tab} matches match your filter right now.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filtered.map((m) => (
                <Link
                  key={m.id}
                  href={`/match/${m.id}`}
                  className="kb-card p-5 flex flex-col justify-between gap-4 hover:border-[#087A50] transition-colors"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      {m.status === 'live' ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F47A35] px-2.5 py-0.5 font-bold uppercase text-white">
                          <span className="h-2 w-2 rounded-full bg-white live-dot" />
                          Live
                        </span>
                      ) : (
                        <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-semibold uppercase text-[#A3BBB2]">
                          {m.status}
                        </span>
                      )}
                      <span className="text-[#A3BBB2]">
                        {m.simulated ? 'DEMO · ' : ''}{m.format}
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <TeamBadge code={m.teamAShort} size="sm" />
                      <div className="min-w-0 flex-1">
                        <h2 className="font-display text-lg font-bold text-[#F8FAF7] truncate">
                          {m.title}
                        </h2>
                        <p className="text-xs text-[#A3BBB2] truncate">{m.venue}</p>
                      </div>
                      <TeamBadge code={m.teamBShort} size="sm" />
                    </div>

                    {m.status !== 'upcoming' && (
                      <div className="tabular-score text-2xl font-bold text-[#F8FAF7]">
                        {m.runs}/{m.wickets}{' '}
                        <span className="text-sm font-normal text-[#A3BBB2]">
                          ({m.overs} ov · RR {m.runRate.toFixed(2)})
                        </span>
                      </div>
                    )}
                    <p className="text-xs text-[#A3BBB2]">{m.summaryText}</p>
                  </div>

                  <div className="flex items-center justify-end gap-1 text-sm font-semibold text-[#2BC48A]">
                    Open Match Centre
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </div>
                </Link>
              ))}
            </div>
          )
        )}

        {/* Real External Feeds (CricketData.org) */}
        {tab === 'external' && (
          <div className="space-y-4">
            <div className="kb-card p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 text-sm font-bold text-[#F8FAF7]">
                  <Globe className="h-4 w-4 text-[#F47A35]" aria-hidden="true" />
                  CricketData.org Live Matches
                  {extCached && (
                    <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-[#A3BBB2]">
                      Cached
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#A3BBB2]">
                  Uses server-cached <code className="text-[#F8FAF7]">currentMatches</code>,{' '}
                  <code className="text-[#F8FAF7]">match_info</code>, and{' '}
                  <code className="text-[#F8FAF7]">match_scorecard</code> endpoints to protect your daily quota.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {extQuota && (
                  <span className="rounded-full border border-[#087A50]/50 bg-[#087A50]/20 px-3 py-1 text-xs font-mono font-semibold text-[#2BC48A]">
                    {extQuota.hitsToday}/{extQuota.dailyLimit} hits today
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => void loadExternalMatches()}
                  disabled={extLoading}
                  className="kb-btn-secondary px-4 text-xs disabled:opacity-50"
                >
                  {extLoading ? 'Loading...' : 'Refresh'}
                </button>
              </div>
            </div>

            {extError && (
              <div className="kb-card border-[#F47A35]/40 bg-[#F47A35]/10 p-4 text-sm text-[#F47A35]">
                {extError}
              </div>
            )}

            {extLoading && !extLoaded ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="kb-card h-36 animate-pulse" />
                <div className="kb-card h-36 animate-pulse" />
              </div>
            ) : !extConfigured ? (
              <div className="kb-card border-[#F4A935]/40 bg-[#F4A935]/5 p-5 space-y-2">
                <h2 className="font-display text-lg font-bold text-[#F8FAF7]">
                  Real Feed API Not Configured
                </h2>
                <p className="text-sm text-[#A3BBB2]">
                  Add <code className="text-[#F8FAF7]">CRICAPI_KEY</code> to{' '}
                  <code className="text-[#F8FAF7]">krikbuzz-api/.env</code> and restart the API server.
                </p>
              </div>
            ) : filteredExt.length === 0 ? (
              <div className="kb-card p-6 text-center text-sm text-[#A3BBB2]">
                {extMessage ?? 'No matching external fixtures returned right now.'}
              </div>
            ) : (
              <>
                {extMessage && (
                  <div className="rounded-xl border border-[#F47A35]/35 bg-[#F47A35]/10 px-4 py-2.5 text-xs font-medium text-[#F47A35]">
                    {extMessage}
                  </div>
                )}
                {extFetchedAt && (
                  <p className="text-xs text-[#A3BBB2]">
                    Last fetched: {new Date(extFetchedAt).toLocaleTimeString()} · {extMatches.length} fixtures loaded
                  </p>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredExt.map((m) => (
                    <article key={m.id} className="kb-card p-5 flex flex-col justify-between gap-3">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-bold uppercase ${
                              m.status === 'live'
                                ? 'bg-[#F47A35] text-white'
                                : 'bg-white/10 text-[#A3BBB2]'
                            }`}
                          >
                            {m.status === 'live' && <span className="h-2 w-2 rounded-full bg-white live-dot" />}
                            {m.status}
                          </span>
                          <span className="text-[#A3BBB2]">{m.matchType} · CricketData.org</span>
                        </div>
                        <h3 className="font-display text-base font-bold text-[#F8FAF7]">{m.name}</h3>
                        <p className="text-xs text-[#A3BBB2]">{m.venue}</p>

                        {m.score.length > 0 && (
                          <div className="space-y-1 pt-1">
                            {m.score.map((s, idx) => (
                              <div key={idx} className="flex items-center justify-between text-xs bg-[#081A15]/70 rounded-lg px-2.5 py-1.5">
                                <span className="text-[#A3BBB2] truncate pr-2">{s.inning}</span>
                                <span className="tabular-score font-bold text-[#F8FAF7] shrink-0">
                                  {s.runs}/{s.wickets} ({s.overs} ov)
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                        <p className="text-xs text-[#2BC48A]">{m.statusText}</p>
                      </div>

                      <button
                        type="button"
                        onClick={() => void openScorecard(m.id)}
                        className="kb-btn-secondary inline-flex items-center justify-center gap-1.5 px-4 text-xs w-full"
                      >
                        <ClipboardList className="h-4 w-4" aria-hidden="true" />
                        View Real Scorecard (1 API hit, cached 60s)
                      </button>
                    </article>
                  ))}
                </div>
              </>
            )}

            {/* Real Scorecard Panel */}
            {(cardLoading || cardError || selectedCard) && (
              <section className="kb-card border-[#087A50]/50 p-5 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-bold text-[#F8FAF7]">
                      {selectedCard ? selectedCard.name : 'Match Scorecard'}
                    </h3>
                    <p className="text-xs text-[#A3BBB2]">Source: CricketData.org (Real Match Data)</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCard(null);
                      setCardError(null);
                    }}
                    className="rounded-lg p-1.5 text-[#A3BBB2] hover:bg-white/10 hover:text-[#F8FAF7]"
                    aria-label="Close scorecard"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                {cardLoading && <div className="h-28 animate-pulse rounded-xl bg-white/5" />}
                {cardError && <p className="text-sm text-[#F47A35]">{cardError}</p>}

                {selectedCard && selectedCard.scorecard.length === 0 && (
                  <p className="text-sm text-[#A3BBB2]">Detailed scorecard isn&apos;t available for this match yet.</p>
                )}

                {selectedCard?.scorecard.map((inn, idx) => (
                  <div key={idx} className="space-y-3 border-t border-white/10 pt-3">
                    <h4 className="font-display text-base font-bold text-[#2BC48A]">{inn.inning}</h4>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[320px] text-left text-xs">
                        <thead className="border-b border-white/10 text-[#A3BBB2] uppercase">
                          <tr>
                            <th className="py-2 pr-2">Batter</th>
                            <th className="py-2 px-1.5 text-right">R</th>
                            <th className="py-2 px-1.5 text-right">B</th>
                            <th className="py-2 px-1.5 text-right">4s</th>
                            <th className="py-2 px-1.5 text-right">6s</th>
                            <th className="py-2 pl-1.5 text-right">SR</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                          {inn.batting.map((b, bi) => (
                            <tr key={bi}>
                              <td className="py-2 pr-2">
                                <div className="font-medium text-[#F8FAF7]">{b.batsman}</div>
                                <div className="text-[11px] text-[#A3BBB2]">{b.dismissal}</div>
                              </td>
                              <td className="py-2 px-1.5 text-right tabular-score font-bold text-[#F8FAF7]">{b.runs}</td>
                              <td className="py-2 px-1.5 text-right tabular-score text-[#A3BBB2]">{b.balls}</td>
                              <td className="py-2 px-1.5 text-right tabular-score text-[#4CC997]">{b.fours}</td>
                              <td className="py-2 px-1.5 text-right tabular-score text-[#F47A35]">{b.sixes}</td>
                              <td className="py-2 pl-1.5 text-right tabular-score text-[#A3BBB2]">{b.strikeRate.toFixed(1)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="text-xs text-[#A3BBB2]">
                      Extras: <strong className="text-[#F8FAF7]">{inn.extras.total}</strong> (w {inn.extras.wides}, nb {inn.extras.noBalls}, b {inn.extras.byes}, lb {inn.extras.legByes})
                    </p>

                    {inn.bowling.length > 0 && (
                      <div className="overflow-x-auto border-t border-white/10 pt-2">
                        <table className="w-full min-w-[320px] text-left text-xs">
                          <thead className="border-b border-white/10 text-[#A3BBB2] uppercase">
                            <tr>
                              <th className="py-2 pr-2">Bowler</th>
                              <th className="py-2 px-1.5 text-right">O</th>
                              <th className="py-2 px-1.5 text-right">M</th>
                              <th className="py-2 px-1.5 text-right">R</th>
                              <th className="py-2 px-1.5 text-right">W</th>
                              <th className="py-2 pl-1.5 text-right">Econ</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/5">
                            {inn.bowling.map((bw, bwi) => (
                              <tr key={bwi}>
                                <td className="py-2 pr-2 font-medium text-[#F8FAF7]">{bw.bowler}</td>
                                <td className="py-2 px-1.5 text-right tabular-score text-[#A3BBB2]">{bw.overs}</td>
                                <td className="py-2 px-1.5 text-right tabular-score text-[#A3BBB2]">{bw.maidens}</td>
                                <td className="py-2 px-1.5 text-right tabular-score text-[#F8FAF7]">{bw.runs}</td>
                                <td className="py-2 px-1.5 text-right tabular-score font-bold text-[#F47A35]">{bw.wickets}</td>
                                <td className="py-2 pl-1.5 text-right tabular-score text-[#A3BBB2]">{bw.economy.toFixed(2)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                ))}
              </section>
            )}
          </div>
        )}
      </main>
    </div>
    </AuthGate>
  );
}
