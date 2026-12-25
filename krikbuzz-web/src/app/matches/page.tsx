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
  Sparkles,
  X
} from 'lucide-react';
import { TopHeader } from '@/components/TopHeader';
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
  const filtered = tab === 'external' ? [] : matches.filter((m) => m.status === tab);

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
              Demo match uses our live simulated engine. Switch to <strong>Real Feeds</strong> for cached live matches from CricketData.org.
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

          <button
            type="button"
            role="tab"
            aria-selected={tab === 'external'}
            onClick={() => setTab('external')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold min-h-[44px] transition-colors shrink-0 ${
              tab === 'external'
                ? 'bg-[#B7F34A]/20 text-[#B7F34A] border border-[#B7F34A]/50'
                : 'bg-[#111B2D] border border-white/10 text-[#8995A8] hover:text-[#F5F7FB]'
            }`}
          >
            <Globe className="h-4 w-4" aria-hidden="true" />
            Real Feeds (Beta)
          </button>
        </div>

        {/* Simulated matches view */}
        {tab !== 'external' && (
          loading ? (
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
          )
        )}

        {/* Real External Feeds (CricketData.org) view */}
        {tab === 'external' && (
          <div className="space-y-4">
            <div className="kb-card p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 text-sm font-bold text-[#F5F7FB]">
                  <Globe className="h-4 w-4 text-[#B7F34A]" aria-hidden="true" />
                  CricketData.org Live Matches
                  {extCached && (
                    <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-[#8995A8]">
                      Cached
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#8995A8]">
                  Uses only 3 endpoints: <code className="text-[#F5F7FB]">currentMatches</code>,{' '}
                  <code className="text-[#F5F7FB]">match_info</code>, and{' '}
                  <code className="text-[#F5F7FB]">match_scorecard</code> — server-cached to protect your free 100 hits/day quota.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {extQuota && (
                  <span className="rounded-full border border-[#6BA6FF]/35 bg-[#6BA6FF]/10 px-3 py-1 text-xs font-mono font-semibold text-[#6BA6FF]">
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
              <div className="kb-card border-[#FF5263]/40 bg-[#FF5263]/10 p-4 text-sm text-[#FF5263]">
                {extError}
              </div>
            )}

            {extLoading && !extLoaded ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="kb-card h-36 animate-pulse" />
                <div className="kb-card h-36 animate-pulse" />
              </div>
            ) : !extConfigured ? (
              <div className="kb-card border-[#FFB020]/40 bg-[#FFB020]/5 p-5 space-y-3">
                <h2 className="font-display text-lg font-bold text-[#F5F7FB]">
                  Add Your CricketData.org API Key to Enable Real Matches
                </h2>
                <p className="text-sm text-[#8995A8]">
                  Copy your API key from your CricketData.org dashboard and add it to{' '}
                  <code className="text-[#F5F7FB]">krikbuzz-api/.env</code> (keep it private, never commit it):
                </p>
                <pre className="overflow-x-auto rounded-xl bg-[#080d19] border border-white/10 p-3 text-xs text-[#B7F34A]">
{`CRICAPI_KEY=your-api-key-here
CRICAPI_DAILY_LIMIT=90
CRICAPI_LIST_CACHE_MS=300000
CRICAPI_DETAIL_CACHE_MS=60000`}
                </pre>
                <p className="text-xs text-[#8995A8]">
                  Then restart the API server and click <strong>Refresh</strong> above to load live matches (including India games when live).
                </p>
              </div>
            ) : extMatches.length === 0 ? (
              <div className="kb-card p-6 text-center text-sm text-[#8995A8]">
                {extMessage ?? 'No current matches returned by CricketData.org right now.'}
              </div>
            ) : (
              <>
                {extFetchedAt && (
                  <p className="text-xs text-[#8995A8]">
                    Last fetched from CricketData.org: {new Date(extFetchedAt).toLocaleTimeString()}
                  </p>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {extMatches.map((m) => (
                    <article key={m.id} className="kb-card p-5 flex flex-col justify-between gap-3">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-bold uppercase ${
                              m.status === 'live'
                                ? 'bg-[#B7F34A]/15 border border-[#B7F34A]/40 text-[#B7F34A]'
                                : 'bg-white/10 text-[#8995A8]'
                            }`}
                          >
                            {m.status === 'live' && <span className="h-2 w-2 rounded-full bg-[#B7F34A] live-dot" />}
                            {m.status}
                          </span>
                          <span className="text-[#8995A8]">{m.matchType} · CricketData.org</span>
                        </div>
                        <h3 className="font-display text-base font-bold text-[#F5F7FB]">{m.name}</h3>
                        <p className="text-xs text-[#8995A8]">{m.venue}</p>

                        {m.score.length > 0 && (
                          <div className="space-y-1 pt-1">
                            {m.score.map((s, idx) => (
                              <div key={idx} className="flex items-center justify-between text-xs bg-[#080d19]/60 rounded-lg px-2.5 py-1.5">
                                <span className="text-[#8995A8] truncate pr-2">{s.inning}</span>
                                <span className="tabular-score font-bold text-[#F5F7FB] shrink-0">
                                  {s.runs}/{s.wickets} ({s.overs} ov)
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                        <p className="text-xs text-[#6BA6FF]">{m.statusText}</p>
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
              <section className="kb-card border-[#2878FF]/40 p-5 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-bold text-[#F5F7FB]">
                      {selectedCard ? selectedCard.name : 'Match Scorecard'}
                    </h3>
                    <p className="text-xs text-[#8995A8]">
                      Source: CricketData.org (Real Match Data)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCard(null);
                      setCardError(null);
                    }}
                    className="rounded-lg p-1.5 text-[#8995A8] hover:bg-white/10 hover:text-[#F5F7FB]"
                    aria-label="Close scorecard"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                {cardLoading && <div className="h-28 animate-pulse rounded-xl bg-white/5" />}
                {cardError && <p className="text-sm text-[#FF5263]">{cardError}</p>}

                {selectedCard && selectedCard.scorecard.length === 0 && (
                  <p className="text-sm text-[#8995A8]">Detailed scorecard isn&apos;t available for this match yet.</p>
                )}

                {selectedCard?.scorecard.map((inn, idx) => (
                  <div key={idx} className="space-y-3 border-t border-white/10 pt-3">
                    <h4 className="font-display text-base font-bold text-[#B7F34A]">{inn.inning}</h4>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[320px] text-left text-xs">
                        <thead className="border-b border-white/10 text-[#8995A8] uppercase">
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
                                <div className="font-medium text-[#F5F7FB]">{b.batsman}</div>
                                <div className="text-[11px] text-[#8995A8]">{b.dismissal}</div>
                              </td>
                              <td className="py-2 px-1.5 text-right tabular-score font-bold text-[#F5F7FB]">{b.runs}</td>
                              <td className="py-2 px-1.5 text-right tabular-score text-[#8995A8]">{b.balls}</td>
                              <td className="py-2 px-1.5 text-right tabular-score text-[#6BA6FF]">{b.fours}</td>
                              <td className="py-2 px-1.5 text-right tabular-score text-[#FFBE55]">{b.sixes}</td>
                              <td className="py-2 pl-1.5 text-right tabular-score text-[#8995A8]">{b.strikeRate.toFixed(1)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="text-xs text-[#8995A8]">
                      Extras: <strong className="text-[#F5F7FB]">{inn.extras.total}</strong> (w {inn.extras.wides}, nb {inn.extras.noBalls}, b {inn.extras.byes}, lb {inn.extras.legByes})
                    </p>
                  </div>
                ))}
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
