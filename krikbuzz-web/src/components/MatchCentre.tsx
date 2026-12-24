'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bot,
  ClipboardList,
  MessageSquare,
  RefreshCw,
  Sparkles,
  Trophy,
  WifiOff
} from 'lucide-react';
import { api, getWsUrl } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { loadOfflineSnapshot, saveOfflineSnapshot } from '@/lib/offlineCache';
import {
  BallEvent,
  ChatMessage,
  LeaderboardEntry,
  MatchSnapshot,
  PredictionRecord
} from '@/lib/types';
import { AskPanel } from './AskPanel';
import { BallBadge } from './BallBadge';
import { ChatPanel } from './ChatPanel';
import { LeaderboardPanel } from './LeaderboardPanel';
import { PredictPanel } from './PredictPanel';
import { ScorecardView } from './ScorecardView';

type TabId = 'feed' | 'scorecard' | 'predict' | 'leaderboard' | 'chat' | 'ask';
type ConnStatus = 'connecting' | 'live' | 'reconnecting' | 'offline';

const TABS: Array<{ id: TabId; label: string; icon: typeof Activity }> = [
  { id: 'feed', label: 'Feed', icon: Activity },
  { id: 'scorecard', label: 'Scorecard', icon: ClipboardList },
  { id: 'predict', label: 'Predict', icon: Sparkles },
  { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'ask', label: 'Ask', icon: Bot }
];

export function MatchCentre({
  matchId,
  initialTab = 'feed'
}: {
  matchId: string;
  initialTab?: string;
}) {
  const { user, token } = useAuth();

  const normalizedInitialTab: TabId = TABS.some((t) => t.id === initialTab)
    ? (initialTab as TabId)
    : 'feed';

  const [tab, setTab] = useState<TabId>(normalizedInitialTab);
  const [snapshot, setSnapshot] = useState<MatchSnapshot | null>(null);
  const [feedBalls, setFeedBalls] = useState<BallEvent[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [myPredictions, setMyPredictions] = useState<PredictionRecord[]>([]);
  const [connStatus, setConnStatus] = useState<ConnStatus>('connecting');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [offlineSavedAt, setOfflineSavedAt] = useState<string | null>(null);
  const [scorePulseKey, setScorePulseKey] = useState(0);
  const [announcement, setAnnouncement] = useState('');

  const lastSeqRef = useRef<number>(0);
  const wsRef = useRef<WebSocket | null>(null);
  const retryRef = useRef<number>(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  const loadSnapshot = useCallback(async () => {
    try {
      const snap = await api.getSnapshot(matchId, token);
      if (!mountedRef.current) return;
      setSnapshot(snap);
      setFeedBalls(snap.recentBalls.slice().sort((a, b) => b.seq - a.seq));
      setChatMessages(snap.chat);
      setLeaderboard(snap.leaderboard);
      setMyPredictions(snap.myPredictions);
      lastSeqRef.current = Math.max(lastSeqRef.current, snap.lastSeq);
      setOfflineSavedAt(null);
      setError(null);
      saveOfflineSnapshot(matchId, snap);
    } catch {
      if (!mountedRef.current) return;
      // Fallback to cached offline snapshot for scorecard PWA bonus
      const cached = loadOfflineSnapshot(matchId);
      if (cached) {
        setSnapshot(cached.snapshot);
        setFeedBalls(cached.snapshot.recentBalls.slice().sort((a, b) => b.seq - a.seq));
        setChatMessages(cached.snapshot.chat);
        setLeaderboard(cached.snapshot.leaderboard);
        setMyPredictions(cached.snapshot.myPredictions);
        setOfflineSavedAt(cached.savedAt);
        setConnStatus('offline');
        setError(null);
      } else {
        setError('Unable to load match right now. Check your connection and retry.');
        setConnStatus('offline');
      }
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [matchId, token]);

  useEffect(() => {
    setTab(normalizedInitialTab);
  }, [normalizedInitialTab]);

  useEffect(() => {
    mountedRef.current = true;
    void loadSnapshot();
    return () => {
      mountedRef.current = false;
    };
  }, [loadSnapshot]);

  // Refresh snapshot quietly when an over completes or when user logs in
  const refreshQuietly = useCallback(async () => {
    try {
      const snap = await api.getSnapshot(matchId, token);
      if (!mountedRef.current) return;
      setSnapshot(snap);
      setLeaderboard(snap.leaderboard);
      setMyPredictions(snap.myPredictions);
      setOfflineSavedAt(null);
      saveOfflineSnapshot(matchId, snap);
    } catch {
      // Keep existing state silently
    }
  }, [matchId, token]);

  // Native WebSocket with automatic replay (?since=lastSeq) and exponential backoff
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (snapshot && snapshot.match.status !== 'live') return;

    let stopped = false;

    const connect = () => {
      if (stopped || !mountedRef.current) return;
      if (!navigator.onLine) {
        setConnStatus('offline');
        return;
      }

      setConnStatus(retryRef.current === 0 ? 'connecting' : 'reconnecting');

      const ws = new WebSocket(getWsUrl(matchId, lastSeqRef.current));
      wsRef.current = ws;

      ws.onopen = () => {
        if (stopped || !mountedRef.current) {
          ws.close();
          return;
        }
        retryRef.current = 0;
        setConnStatus('live');
      };

      ws.onmessage = (event) => {
        if (stopped || !mountedRef.current) return;
        try {
          const data = JSON.parse(event.data) as Record<string, unknown>;

          if (data.type === 'ball' && typeof data.seq === 'number') {
            const ball = data as unknown as BallEvent;
            if (ball.seq > lastSeqRef.current) {
              lastSeqRef.current = ball.seq;
            }
            setFeedBalls((prev) => {
              if (prev.some((b) => b.seq === ball.seq)) return prev;
              const next = [ball, ...prev];
              return next.slice(0, 60);
            });
            setScorePulseKey((k) => k + 1);

            if (ball.isWicket) {
              setAnnouncement(
                `Wicket! ${ball.dismissed ?? ball.batter} is ${ball.wicketType ?? 'out'}. Score ${ball.scoreRuns} for ${ball.scoreWickets}.`
              );
            }

            // Refresh structured scorecard & prediction window quietly after new balls
            setSnapshot((prev) => {
              if (!prev) return prev;
              const updated: MatchSnapshot = {
                ...prev,
                lastSeq: Math.max(prev.lastSeq, ball.seq),
                cycle: ball.cycle,
                battingTeamShort: ball.teamBatting,
                score: {
                  ...prev.score,
                  runs: ball.scoreRuns,
                  wickets: ball.scoreWickets,
                  legalBalls: ball.scoreLegalBalls,
                  overs: ball.overs,
                  runRate: ball.runRate,
                  innings: ball.innings
                }
              };
              return updated;
            });

            if (ball.legal && ball.scoreLegalBalls % 6 === 0) {
              void refreshQuietly();
            } else if (ball.isWicket || ball.seq % 3 === 0) {
              void refreshQuietly();
            }
          } else if (data.type === 'milestone') {
            if (Boolean(data.overCompleted) && typeof data.over === 'number') {
              setAnnouncement(
                `End of over ${data.over}. ${typeof data.overRuns === 'number' ? data.overRuns : 0} runs scored in that over.`
              );
            } else if (Boolean(data.matchEnded) && typeof data.summaryText === 'string') {
              setAnnouncement(`Match finished: ${data.summaryText}`);
            }
            void refreshQuietly();
          } else if (data.type === 'chat' && data.message) {
            const incoming = data.message as ChatMessage;
            setChatMessages((prev) => {
              if (prev.some((m) => m.id === incoming.id)) return prev;
              return [...prev, incoming].slice(-60);
            });
          } else if (data.type === 'leaderboard' && Array.isArray(data.leaderboard)) {
            setLeaderboard(data.leaderboard as LeaderboardEntry[]);
          }
        } catch {
          // Ignore malformed WS frame
        }
      };

      ws.onclose = () => {
        if (stopped || !mountedRef.current) return;
        setConnStatus(navigator.onLine ? 'reconnecting' : 'offline');
        const delay = Math.min(15000, 1000 * Math.pow(2, retryRef.current));
        retryRef.current += 1;
        reconnectTimerRef.current = setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    const handleOnline = () => {
      retryRef.current = 0;
      void refreshQuietly();
      connect();
    };
    const handleOffline = () => {
      setConnStatus('offline');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    connect();

    return () => {
      stopped = true;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
      }
    };
  }, [matchId, snapshot?.match.status, refreshQuietly]);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-4 space-y-4" aria-busy="true" aria-label="Loading match centre">
        <div className="kb-card h-44 animate-pulse bg-[#111B2D]" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 kb-card h-80 animate-pulse bg-[#111B2D]" />
          <div className="lg:col-span-5 kb-card h-80 animate-pulse bg-[#111B2D]" />
        </div>
      </div>
    );
  }

  if (error && !snapshot) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 text-center">
        <div className="kb-card p-6 space-y-3">
          <WifiOff className="mx-auto h-10 w-10 text-[#FF5263]" aria-hidden="true" />
          <h1 className="font-display text-xl font-bold text-[#F5F7FB]">Could not load match</h1>
          <p className="text-sm text-[#8995A8]">{error}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void loadSnapshot();
            }}
            className="kb-btn-primary inline-flex items-center gap-2 px-5 text-sm"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!snapshot) return null;

  const { match, score, currentPlayers, thisOver } = snapshot;
  const connLabel =
    connStatus === 'live'
      ? 'LIVE'
      : connStatus === 'reconnecting'
        ? 'Reconnecting'
        : connStatus === 'offline'
          ? 'Offline'
          : 'Connecting';

  const connClasses =
    connStatus === 'live'
      ? 'border-[#B7F34A]/40 bg-[#B7F34A]/15 text-[#B7F34A]'
      : connStatus === 'reconnecting'
        ? 'border-[#FFB020]/40 bg-[#FFB020]/15 text-[#FFB020]'
        : connStatus === 'offline'
          ? 'border-[#FF5263]/40 bg-[#FF5263]/15 text-[#FF5263]'
          : 'border-[#6BA6FF]/40 bg-[#6BA6FF]/15 text-[#6BA6FF]';

  const renderFeedList = () => (
    <section className="kb-card overflow-hidden">
      <div className="flex items-center justify-between border-b border-white/10 bg-[#16233a] px-4 py-3">
        <h3 className="font-display text-base font-bold text-[#F5F7FB]">
          Ball-by-Ball AI Commentary
        </h3>
        <span className="text-[11px] font-medium text-[#8995A8]">
          {feedBalls.length} recent · seq #{snapshot.lastSeq}
        </span>
      </div>

      {feedBalls.length === 0 ? (
        <div className="p-6 text-center text-sm text-[#8995A8]">
          Waiting for the opening delivery from the simulator...
        </div>
      ) : (
        <ul className="divide-y divide-white/5">
          {feedBalls.map((b) => (
            <li
              key={b.seq}
              className={`flex items-start gap-3 px-4 py-3.5 ${
                b.isWicket
                  ? 'bg-[#FF5263]/[0.07]'
                  : b.runsBat === 6
                    ? 'bg-[#FFBE55]/[0.06]'
                    : b.runsBat === 4
                      ? 'bg-[#6BA6FF]/[0.06]'
                      : ''
              }`}
            >
              <div className="flex flex-col items-center gap-1 pt-0.5 shrink-0">
                <BallBadge ball={b} />
                <span className="tabular-score text-[11px] text-[#8995A8]">
                  {b.over - 1}.{b.ballInOver}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm leading-relaxed text-[#F5F7FB]">{b.commentary}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#8995A8]">
                  <span className="tabular-score">
                    Score {b.teamBatting} {b.scoreRuns}/{b.scoreWickets} ({b.overs})
                  </span>
                  <span className="uppercase tracking-wide rounded bg-white/5 px-1.5 py-0.5 text-[10px]">
                    {b.commentarySource === 'template' ? 'Verified' : b.commentarySource}
                  </span>
                  <span className="tabular-score">#{b.seq}</span>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  return (
    <main className="mx-auto max-w-7xl px-3 sm:px-4 pt-3 pb-6 space-y-4">
      {/* Screen-reader live region for wickets & over totals */}
      <div className="sr-only" aria-live="assertive" aria-atomic="true">
        {announcement}
      </div>

      {/* Offline banner when viewing cached scorecard */}
      {(connStatus === 'offline' || offlineSavedAt) && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FFB020]/40 bg-[#FFB020]/10 px-4 py-2.5 text-xs text-[#FFB020]"
        >
          <span className="flex items-center gap-2">
            <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
            Offline mode — showing last saved scorecard. Live updates resume automatically when back online.
          </span>
          <button
            type="button"
            onClick={() => void loadSnapshot()}
            className="rounded-lg border border-[#FFB020]/50 px-2.5 py-1 font-semibold hover:bg-[#FFB020]/20"
          >
            Retry
          </button>
        </div>
      )}

      {/* Sticky Scoreboard (visible without scrolling on mobile 360px+) */}
      <section
        aria-label="Live scoreboard"
        className="sticky top-16 z-30 kb-card border-[#2878FF]/25 bg-[#111B2D]/95 backdrop-blur-md p-3.5 sm:p-5 shadow-xl shadow-black/40"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${connClasses}`}>
                <span className={`h-2 w-2 rounded-full bg-current ${connStatus === 'live' ? 'live-dot' : ''}`} />
                {connLabel}
              </span>
              <span className="rounded-full bg-white/5 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#8995A8]">
                Simulated {match.format}
              </span>
              <span className="hidden sm:inline text-xs text-[#8995A8] truncate">
                {match.venue}
              </span>
            </div>
            <h1 className="mt-1 font-display text-base sm:text-xl font-bold text-[#F5F7FB] truncate">
              {match.teamAName} vs {match.teamBName}
            </h1>
          </div>

          <div className="text-right shrink-0">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[#8995A8]">
              {snapshot.battingTeamShort} · Inn {score.innings}
            </div>
            <div
              key={scorePulseKey}
              className="score-pulse tabular-score text-[38px] leading-none sm:text-[46px] font-bold text-[#F5F7FB]"
            >
              {score.runs}/{score.wickets}
            </div>
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs sm:text-sm text-[#8995A8]">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              Overs: <strong className="tabular-score text-[#F5F7FB]">{score.overs}</strong>
            </span>
            <span>
              RR: <strong className="tabular-score text-[#F5F7FB]">{score.runRate.toFixed(2)}</strong>
            </span>
            {score.target !== null && (
              <span className="text-[#B7F34A] font-medium">
                Target {score.target} · Need{' '}
                <strong className="tabular-score">{score.runsNeeded}</strong> in{' '}
                <strong className="tabular-score">{score.ballsRemaining}</strong>b
              </span>
            )}
          </div>
          {match.status === 'live' && (
            <span className="hidden sm:inline text-xs text-[#8995A8]">
              Cycle #{snapshot.cycle}
            </span>
          )}
        </div>

        {/* Active batters & bowler */}
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2 border-t border-white/10 pt-2.5 text-xs">
          {currentPlayers.striker && (
            <div className="flex items-center justify-between rounded-lg bg-[#080d19]/50 px-2.5 py-1.5">
              <span className="font-medium text-[#F5F7FB] truncate">
                {currentPlayers.striker.name}
                <span className="ml-1 text-[#B7F34A]">*</span>
              </span>
              <span className="tabular-score font-bold text-[#F5F7FB] shrink-0">
                {currentPlayers.striker.runs}({currentPlayers.striker.balls})
              </span>
            </div>
          )}
          {currentPlayers.nonStriker && (
            <div className="flex items-center justify-between rounded-lg bg-[#080d19]/50 px-2.5 py-1.5">
              <span className="text-[#8995A8] truncate">{currentPlayers.nonStriker.name}</span>
              <span className="tabular-score font-semibold text-[#F5F7FB] shrink-0">
                {currentPlayers.nonStriker.runs}({currentPlayers.nonStriker.balls})
              </span>
            </div>
          )}
          {currentPlayers.bowler && (
            <div className="flex items-center justify-between rounded-lg bg-[#080d19]/50 px-2.5 py-1.5">
              <span className="text-[#6BA6FF] truncate">{currentPlayers.bowler.name}</span>
              <span className="tabular-score font-semibold text-[#F5F7FB] shrink-0">
                {currentPlayers.bowler.wickets}-{currentPlayers.bowler.runs} ({currentPlayers.bowler.overs})
              </span>
            </div>
          )}
        </div>

        {/* This Over strip */}
        <div className="mt-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar pt-1">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[#8995A8] shrink-0">
            This Over:
          </span>
          {thisOver.length === 0 ? (
            <span className="text-xs text-[#8995A8]">New over starting</span>
          ) : (
            thisOver.map((b) => <BallBadge key={b.seq} ball={b} size="sm" />)
          )}
        </div>
      </section>

      {/* Tabs bar */}
      <div
        role="tablist"
        aria-label="Match centre sections"
        className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1"
      >
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold whitespace-nowrap min-h-[44px] transition-colors shrink-0 ${
                active
                  ? 'bg-[#2878FF] text-[#F5F7FB]'
                  : 'bg-[#111B2D] text-[#8995A8] border border-white/10 hover:text-[#F5F7FB]'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Responsive layout: Desktop shows two columns (left primary feed/scorecard, right interactive side panel) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-7 space-y-4">
          {tab === 'scorecard' ? (
            <ScorecardView scorecards={snapshot.scorecards} offlineSavedAt={offlineSavedAt} />
          ) : (
            <>
              {/* On mobile, hide feed when another tab is selected; on desktop keep feed visible in left column */}
              <div className={tab === 'feed' ? 'block' : 'hidden lg:block'}>
                {renderFeedList()}
              </div>
              {tab !== 'feed' && (
                <div className="lg:hidden">
                  {tab === 'predict' && (
                    <PredictPanel
                      matchId={matchId}
                      windowInfo={snapshot.predictionWindow}
                      myPredictions={myPredictions}
                      onPredictionCreated={(p) => setMyPredictions((prev) => [p, ...prev])}
                    />
                  )}
                  {tab === 'leaderboard' && (
                    <LeaderboardPanel entries={leaderboard} currentUserId={user?.id} />
                  )}
                  {tab === 'chat' && (
                    <ChatPanel
                      matchId={matchId}
                      messages={chatMessages}
                      onMessageSent={(m) =>
                        setChatMessages((prev) =>
                          prev.some((x) => x.id === m.id) ? prev : [...prev, m]
                        )
                      }
                    />
                  )}
                  {tab === 'ask' && <AskPanel matchId={matchId} />}
                </div>
              )}
            </>
          )}
        </div>

        {/* Desktop right column: always interactive side panels */}
        <aside className="hidden lg:block lg:col-span-5 space-y-4 sticky top-[240px]">
          {(tab === 'feed' || tab === 'predict' || tab === 'scorecard') && (
            <PredictPanel
              matchId={matchId}
              windowInfo={snapshot.predictionWindow}
              myPredictions={myPredictions}
              onPredictionCreated={(p) => setMyPredictions((prev) => [p, ...prev])}
            />
          )}
          {tab === 'leaderboard' && (
            <LeaderboardPanel entries={leaderboard} currentUserId={user?.id} />
          )}
          {tab === 'chat' && (
            <ChatPanel
              matchId={matchId}
              messages={chatMessages}
              onMessageSent={(m) =>
                setChatMessages((prev) =>
                  prev.some((x) => x.id === m.id) ? prev : [...prev, m]
                )
              }
            />
          )}
          {tab === 'ask' && <AskPanel matchId={matchId} />}
          {(tab === 'feed' || tab === 'scorecard') && (
            <LeaderboardPanel entries={leaderboard} currentUserId={user?.id} />
          )}
        </aside>
      </div>

      {/* Footer note */}
      <footer className="pt-4 text-center text-xs text-[#8995A8]">
        All teams, players, scores and schedules are simulated for demonstration.{' '}
        <Link href="/matches" className="underline hover:text-[#F5F7FB]">
          Browse all matches
        </Link>
      </footer>
    </main>
  );
}
