'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bell,
  BellOff,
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
  InningsSummary,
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
  const [summaries, setSummaries] = useState<InningsSummary[]>([]);
  const [alertPerm, setAlertPerm] = useState<'default' | 'granted' | 'denied' | 'unsupported'>('default');
  const [connStatus, setConnStatus] = useState<ConnStatus>('connecting');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [offlineSavedAt, setOfflineSavedAt] = useState<string | null>(null);
  const [scorePulseKey, setScorePulseKey] = useState(0);
  const [announcement, setAnnouncement] = useState('');

  const lastSeqRef = useRef<number>(0);
  const lastRefreshRef = useRef<number>(0);
  const wsRef = useRef<WebSocket | null>(null);
  const retryRef = useRef<number>(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setAlertPerm(Notification.permission);
    } else {
      setAlertPerm('unsupported');
    }
  }, []);

  const triggerWicketNotification = useCallback((title: string, body: string) => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    try {
      if (navigator.serviceWorker?.controller) {
        navigator.serviceWorker.ready
          .then((reg) => reg.showNotification(title, { body, icon: '/icon-192.png', tag: `kb-${matchId}` }))
          .catch(() => new Notification(title, { body, icon: '/icon-192.png' }));
      } else {
        new Notification(title, { body, icon: '/icon-192.png' });
      }
    } catch {
      // Ignore notification API errors
    }
  }, [matchId]);

  const toggleWicketAlerts = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission === 'default') {
      const res = await Notification.requestPermission();
      setAlertPerm(res);
    } else {
      setAlertPerm(Notification.permission);
    }
  }, []);

  const loadSnapshot = useCallback(async () => {
    try {
      const snap = await api.getSnapshot(matchId, token);
      if (!mountedRef.current) return;
      setSnapshot(snap);
      setFeedBalls(snap.recentBalls.slice().sort((a, b) => b.seq - a.seq));
      setChatMessages(snap.chat);
      setLeaderboard(snap.leaderboard);
      setMyPredictions(snap.myPredictions);
      if (Array.isArray(snap.inningsSummaries) && snap.inningsSummaries.length > 0) {
        setSummaries(snap.inningsSummaries);
      } else {
        api.getInningsSummaries(matchId).then((r) => {
          if (mountedRef.current && r.summaries.length > 0) setSummaries(r.summaries);
        }).catch(() => {});
      }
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

  // Throttled snapshot refresh (avoids per-ball HTTP storm at scale)
  const refreshQuietly = useCallback(async (force = false) => {
    const now = Date.now();
    if (!force && now - lastRefreshRef.current < 2500) return;
    lastRefreshRef.current = now;
    try {
      const snap = await api.getSnapshot(matchId, token);
      if (!mountedRef.current) return;
      setSnapshot(snap);
      setLeaderboard(snap.leaderboard);
      setMyPredictions(snap.myPredictions);
      if (Array.isArray(snap.inningsSummaries) && snap.inningsSummaries.length > 0) {
        setSummaries(snap.inningsSummaries);
      }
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
              const wTitle = `WICKET! ${ball.dismissed ?? ball.batter}`;
              const wBody = `${ball.wicketType ?? 'out'} · ${ball.teamBatting} ${ball.scoreRuns}/${ball.scoreWickets} (${ball.overs} ov)`;
              setAnnouncement(`${wTitle} is ${ball.wicketType ?? 'out'}. Score ${ball.scoreRuns} for ${ball.scoreWickets}.`);
              if (!ball.replayed) {
                triggerWicketNotification(wTitle, wBody);
              }
            }

            // Update scoreboard & thisOver strip directly from WS frame (no per-ball HTTP storm!)
            setSnapshot((prev) => {
              if (!prev) return prev;
              const sameInnings = prev.score.innings === ball.innings;
              const prevOverBalls = sameInnings && ball.ballInOver > 1 ? prev.thisOver : [];
              const nextThisOver = prevOverBalls.some((x) => x.seq === ball.seq)
                ? prevOverBalls
                : [...prevOverBalls, ball].slice(-8);
              const updated: MatchSnapshot = {
                ...prev,
                lastSeq: Math.max(prev.lastSeq, ball.seq),
                cycle: ball.cycle,
                battingTeamShort: ball.teamBatting,
                thisOver: nextThisOver,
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

            // Only refresh full scorecard/players over HTTP on wickets (throttled) or milestones below
            if (ball.isWicket) {
              void refreshQuietly(false);
            }
          } else if (data.type === 'innings_summary' && data.summary) {
            const incoming = data.summary as InningsSummary;
            setSummaries((prev) => [
              incoming,
              ...prev.filter((s) => !(s.cycle === incoming.cycle && s.innings === incoming.innings))
            ].slice(0, 4));
          } else if (data.type === 'notification' && data.notification) {
            const n = data.notification as { title?: string; body?: string };
            if (n.title && n.body) {
              triggerWicketNotification(n.title, n.body);
            }
          } else if (data.type === 'milestone') {
            if (Boolean(data.overCompleted) && typeof data.over === 'number') {
              setAnnouncement(
                `End of over ${data.over}. ${typeof data.overRuns === 'number' ? data.overRuns : 0} runs scored in that over.`
              );
            } else if (Boolean(data.matchEnded) && typeof data.summaryText === 'string') {
              setAnnouncement(`Match finished: ${data.summaryText}`);
            }
            void refreshQuietly(true);
          } else if (data.type === 'chat' && data.message) {
            const incoming = data.message as ChatMessage;
            setChatMessages((prev) => {
              if (prev.some((m) => m.id === incoming.id)) return prev;
              return [...prev, incoming].slice(-60);
            });
          } else if (data.type === 'leaderboard' && Array.isArray(data.leaderboard)) {
            setLeaderboard(data.leaderboard as LeaderboardEntry[]);
          } else if (data.type === 'chat_deleted' && typeof data.messageId === 'string') {
            setChatMessages((prev) => prev.filter((m) => m.id !== data.messageId));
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
  }, [matchId, snapshot?.match.status, refreshQuietly, triggerWicketNotification]);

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
      ? 'border-[#F47A35]/50 bg-[#F47A35] text-white'
      : connStatus === 'reconnecting'
        ? 'border-[#F4A935]/40 bg-[#F4A935]/15 text-[#F4A935]'
        : connStatus === 'offline'
          ? 'border-[#E85D5D]/40 bg-[#E85D5D]/15 text-[#E85D5D]'
          : 'border-[#087A50]/50 bg-[#087A50]/25 text-[#2BC48A]';

  const renderFeedList = () => (
    <section className="kb-card overflow-hidden">
      <div className="flex items-center justify-between border-b border-white/10 bg-[#123D30] px-4 py-3">
        <h3 className="font-display text-base font-bold text-[#F8FAF7]">
          Ball-by-Ball Commentary
        </h3>
        <span className="text-[11px] font-medium text-[#A3BBB2]">
          {feedBalls.length} recent · seq #{snapshot.lastSeq}
        </span>
      </div>

      {feedBalls.length === 0 ? (
        <div className="p-6 text-center text-sm text-[#A3BBB2]">
          Waiting for the opening delivery from the simulator...
        </div>
      ) : (
        <ul className="divide-y divide-white/5">
          {feedBalls.map((b) => (
            <li
              key={b.seq}
              className={`flex items-start gap-3 px-4 py-3.5 ${
                b.isWicket
                  ? 'bg-[#F47A35]/[0.12]'
                  : b.runsBat === 6
                    ? 'bg-[#F4B942]/[0.07]'
                    : b.runsBat === 4
                      ? 'bg-[#087A50]/[0.12]'
                      : ''
              }`}
            >
              <div className="flex flex-col items-center gap-1 pt-0.5 shrink-0">
                <BallBadge ball={b} />
                <span className="tabular-score text-[11px] text-[#A3BBB2]">
                  {b.over - 1}.{b.ballInOver}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm leading-relaxed text-[#F8FAF7]">{b.commentary}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#A3BBB2]">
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
        className="sticky top-16 z-30 kb-card border-[#087A50]/45 bg-[#123D30]/95 backdrop-blur-md p-3.5 sm:p-5 shadow-xl shadow-black/40"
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
              {alertPerm !== 'unsupported' && (
                <button
                  type="button"
                  onClick={() => void toggleWicketAlerts()}
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                    alertPerm === 'granted'
                      ? 'border-[#2BC48A]/50 bg-[#087A50]/25 text-[#2BC48A]'
                      : 'border-white/15 bg-white/5 text-[#A3BBB2] hover:text-[#F8FAF7]'
                  }`}
                  title={alertPerm === 'granted' ? 'Wicket push alerts active' : 'Enable browser wicket alerts'}
                >
                  {alertPerm === 'granted' ? (
                    <Bell className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <BellOff className="h-3 w-3" aria-hidden="true" />
                  )}
                  {alertPerm === 'granted' ? 'Alerts On' : 'Wicket Alerts'}
                </button>
              )}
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
              <span className="text-[#F47A35] font-semibold">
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
                <span className="ml-1 text-[#F47A35]">*</span>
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
              <span className="text-[#2BC48A] truncate">{currentPlayers.bowler.name}</span>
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
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-semibold whitespace-nowrap min-h-[42px] transition-colors shrink-0 ${
                active
                  ? 'bg-[#087A50] text-[#F8FAF7]'
                  : 'bg-[#0F2B22] text-[#A3BBB2] border border-white/10 hover:text-[#F8FAF7]'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Responsive layout: Desktop shows two columns (left primary feed/scorecard, right interactive side panel) */}
      {summaries.length > 0 && (
        <section className="kb-card border-[#087A50]/45 bg-[#123D30]/80 p-4 space-y-2.5" aria-label="Innings summary highlights">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#F47A35]" aria-hidden="true" />
              <h2 className="font-display text-sm font-bold text-[#F8FAF7]">
                Innings Summary — {summaries[0].scoreText}
              </h2>
            </div>
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-[#2BC48A]">
              {summaries[0].source === 'template' ? 'Verified' : `AI · ${summaries[0].source}`}
            </span>
          </div>
          <ul className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs text-[#F8FAF7]/90">
            {summaries[0].highlights.slice(0, 3).map((h, i) => (
              <li key={i} className="rounded-xl bg-[#081A15]/60 border border-white/10 px-3 py-2 leading-relaxed">
                <span className="mr-1.5 font-mono font-bold text-[#F47A35]">{i + 1}.</span>
                {h}
              </li>
            ))}
          </ul>
        </section>
      )}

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
      <footer className="pt-4 text-center text-xs text-[#A3BBB2]">
        DEMO match data is simulated for demonstration.{' '}
        <Link href="/matches" className="underline text-[#2BC48A] hover:text-[#F8FAF7]">
          Browse all matches
        </Link>
      </footer>
    </main>
  );
}
