'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BarChart3,
  Bell,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Play,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Shield,
  SkipForward,
  Sparkles,
  Square,
  Trash2,
  Trophy,
  Users,
  X
} from 'lucide-react';
import { api, ApiError, getApiBaseUrl } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import {
  AdminOverview,
  AdminUserRow,
  AppNotification,
  ChatMessage,
  ExternalQuotaInfo,
  LeaderboardEntry,
  ManualScorePayload,
  MatchStatus,
  MatchSummary,
  SimulatorStatus
} from '@/lib/types';

type SectionId =
  | 'dashboard'
  | 'matches'
  | 'teams'
  | 'score'
  | 'predictions'
  | 'users'
  | 'chat'
  | 'notifications'
  | 'simulator'
  | 'analytics'
  | 'settings';

const NAV_ITEMS: Array<{ id: SectionId; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'matches', label: 'Matches', icon: ClipboardList },
  { id: 'teams', label: 'Teams & Players', icon: Users },
  { id: 'score', label: 'Score Management', icon: Activity },
  { id: 'predictions', label: 'Predictions', icon: Sparkles },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'chat', label: 'Chat Moderation', icon: MessageSquare },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'simulator', label: 'Match Simulator', icon: Play },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings }
];

export function AdminConsole() {
  const router = useRouter();
  const { user, token, loading: authLoading, logout } = useAuth();
  const [section, setSection] = useState<SectionId>('dashboard');
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [simulator, setSimulator] = useState<SimulatorStatus | null>(null);
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [userQuery, setUserQuery] = useState('');
  const [chatRows, setChatRows] = useState<ChatMessage[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [extQuota, setExtQuota] = useState<ExternalQuotaInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Create match form
  const [newMatch, setNewMatch] = useState({
    id: '',
    title: '',
    shortTitle: '',
    venue: '',
    format: 'T20' as 'T20' | 'ODI' | 'TEST',
    status: 'upcoming' as MatchStatus,
    simulated: true,
    teamAName: '',
    teamAShort: '',
    teamBName: '',
    teamBShort: '',
    tossText: 'Toss pending',
    summaryText: ''
  });

  // Manual score entry form
  const [scoreForm, setScoreForm] = useState<ManualScorePayload & { matchId: string }>({
    matchId: 'demo',
    innings: 1,
    runsBat: 1,
    extrasRuns: 0,
    extraType: null,
    isWicket: false,
    wicketType: null,
    batter: 'Batter',
    nonStriker: 'Partner',
    bowler: 'Bowler',
    dismissed: null,
    teamBatting: 'IND',
    commentary: 'Pushed into the gap for a single.'
  });

  // Announcement form
  const [annForm, setAnnForm] = useState({
    title: '',
    body: '',
    kind: 'announcement' as 'announcement' | 'wicket' | 'match_start' | 'match_result',
    matchId: 'demo'
  });

  const refreshAll = useCallback(async () => {
    if (!token || user?.role !== 'admin') return;
    try {
      const [ov, mRes, uRes, cRes, lRes, nRes] = await Promise.all([
        api.getAdminOverview(token),
        api.listMatches(),
        api.listAdminUsers(token, userQuery),
        api.listAdminChat(token),
        api.getGlobalLeaderboard(),
        api.getNotifications()
      ]);
      setOverview(ov.overview);
      setSimulator(ov.simulator);
      setMatches(mRes.matches);
      setUsers(uRes.users);
      setChatRows(cRes.messages);
      setLeaderboard(lRes.leaderboard);
      setNotifications(nRes.notifications);
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof ApiError ? err.message : 'Failed to load admin data.'
      });
    }
    try {
      const qRes = await api.getExternalMatches();
      setExtQuota(qRes.quota ?? null);
    } catch {
      // Optional
    }
  }, [token, user?.role, userQuery]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    if (!token || user?.role !== 'admin') return;
    const t = setInterval(() => {
      api
        .getAdminOverview(token)
        .then((res) => {
          setOverview(res.overview);
          setSimulator(res.simulator);
        })
        .catch(() => {});
    }, 5000);
    return () => clearInterval(t);
  }, [token, user?.role]);

  async function runSim(action: 'start' | 'stop' | 'step') {
    if (!token) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await api.controlSimulator('demo', action, token);
      setSimulator(res.simulator);
      setNotice({ kind: 'ok', text: `Simulator action "${action}" applied.` });
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof ApiError ? err.message : 'Simulator error.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateMatch(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setBusy(true);
    setNotice(null);
    try {
      await api.createMatch({ ...newMatch, target: null }, token);
      setNewMatch({
        id: '',
        title: '',
        shortTitle: '',
        venue: '',
        format: 'T20',
        status: 'upcoming',
        simulated: true,
        teamAName: '',
        teamAShort: '',
        teamBName: '',
        teamBShort: '',
        tossText: 'Toss pending',
        summaryText: ''
      });
      setNotice({ kind: 'ok', text: 'Match created successfully.' });
      await refreshAll();
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof ApiError ? err.message : 'Create match failed.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleMatchStatus(id: string, status: MatchStatus) {
    if (!token) return;
    setBusy(true);
    try {
      await api.updateMatch(id, { status }, token);
      setNotice({ kind: 'ok', text: `Match "${id}" status updated to ${status}.` });
      await refreshAll();
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof ApiError ? err.message : 'Status update failed.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteMatch(id: string) {
    if (!token || id === 'demo') return;
    setBusy(true);
    try {
      await api.deleteMatch(id, token);
      setNotice({ kind: 'ok', text: `Match "${id}" deleted.` });
      await refreshAll();
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof ApiError ? err.message : 'Delete failed.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleRecordScore(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setBusy(true);
    setNotice(null);
    try {
      const { matchId, ...payload } = scoreForm;
      const res = await api.recordManualScore(matchId, payload, token);
      setNotice({
        kind: 'ok',
        text: `Recorded delivery #${res.ball.seq} — ${res.match.teamAShort}/${res.match.teamBShort}: ${res.match.runs}/${res.match.wickets} (${res.match.overs} ov)`
      });
      await refreshAll();
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof ApiError ? err.message : 'Score update failed.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleRole(target: AdminUserRow) {
    if (!token) return;
    const nextRole = target.role === 'admin' ? 'fan' : 'admin';
    setBusy(true);
    try {
      await api.updateUserRole(target.id, nextRole, token);
      setNotice({ kind: 'ok', text: `${target.name} role updated to ${nextRole}.` });
      await refreshAll();
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof ApiError ? err.message : 'Role change failed.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteChat(id: string) {
    if (!token) return;
    setBusy(true);
    try {
      await api.deleteAdminChat(id, token);
      setChatRows((prev) => prev.filter((c) => c.id !== id));
      setNotice({ kind: 'ok', text: 'Chat message removed.' });
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof ApiError ? err.message : 'Could not delete message.' });
    } finally {
      setBusy(false);
    }
  }

  async function handlePublishAnnouncement(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setBusy(true);
    try {
      await api.publishAnnouncement(annForm, token);
      setAnnForm({ title: '', body: '', kind: 'announcement', matchId: 'demo' });
      setNotice({ kind: 'ok', text: 'Announcement published and broadcast to connected fans.' });
      await refreshAll();
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof ApiError ? err.message : 'Publish failed.' });
    } finally {
      setBusy(false);
    }
  }

  if (authLoading) {
    return <div className="kb-app-bg min-h-screen flex items-center justify-center text-sm text-[#A3BBB2]">Verifying admin session...</div>;
  }

  if (!user || user.role !== 'admin') {
    return (
      <div className="kb-app-bg min-h-screen flex items-center justify-center px-4">
        <div className="kb-card max-w-md w-full p-8 text-center space-y-4 border-[#F47A35]/40">
          <AlertCircle className="mx-auto h-11 w-11 text-[#F47A35]" aria-hidden="true" />
          <h1 className="font-display text-2xl font-bold text-[#F8FAF7]">Admin Access Required</h1>
          <p className="text-sm text-[#A3BBB2]">
            This control centre is strictly protected on the backend (HTTP 403 for fan accounts).
            Sign in with an authorized Admin account to continue.
          </p>
          <div className="flex justify-center gap-2">
            <Link href="/login/admin" className="kb-btn-tangerine inline-flex items-center px-6 text-sm rounded-full">
              Admin Login
            </Link>
            <Link href="/" className="kb-btn-secondary inline-flex items-center px-5 text-sm rounded-full">
              Landing Page
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-2 px-1">
          <Link href="/" aria-label="Krikbuzz Live home">
            <img src="/krikbuzz-logo.svg" alt="Krikbuzz Live" className="h-8 w-auto" />
          </Link>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="lg:hidden rounded-lg p-1.5 text-[#A3BBB2] hover:bg-white/10"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="space-y-1" aria-label="Admin navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSection(item.id);
                  setDrawerOpen(false);
                }}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors text-left ${
                  active
                    ? 'bg-[#087A50] text-white shadow-sm'
                    : 'text-[#A3BBB2] hover:bg-[#123D30] hover:text-[#F8FAF7]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-2 border-t border-white/10 pt-4">
        <div className="px-2 text-xs">
          <div className="font-semibold text-[#F8FAF7] truncate">{user.name}</div>
          <div className="text-[#F47A35] uppercase text-[10px] font-bold">Authorized Admin</div>
        </div>
        <button
          type="button"
          onClick={() => {
            logout();
            router.push('/');
          }}
          className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-[#F47A35] hover:bg-white/5"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="kb-app-bg min-h-screen flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-white/10 bg-[#061410] sticky top-0 h-screen overflow-y-auto">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 max-w-[85vw] bg-[#061410] border-r border-white/10 h-full overflow-y-auto">
            {sidebarContent}
          </div>
          <div className="flex-1 bg-black/60" onClick={() => setDrawerOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 border-b border-white/10 bg-[#081A15]/95 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden rounded-xl border border-white/15 p-2 text-[#F8FAF7]"
              aria-label="Open admin menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-widest text-[#F47A35]">
                Control Centre
              </div>
              <h1 className="font-display text-lg font-bold text-[#F8FAF7] truncate capitalize">
                {NAV_ITEMS.find((n) => n.id === section)?.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void refreshAll()}
              className="kb-btn-secondary inline-flex items-center gap-1.5 px-3 text-xs min-h-[38px]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <Link
              href="/fan/dashboard"
              className="kb-btn-primary inline-flex items-center px-3.5 text-xs min-h-[38px]"
            >
              Fan View
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 space-y-5 max-w-6xl w-full">
          {notice && (
            <div
              role="status"
              className={`rounded-xl border px-4 py-3 text-xs font-medium flex items-center justify-between gap-2 ${
                notice.kind === 'ok'
                  ? 'border-[#2BC48A]/40 bg-[#087A50]/20 text-[#2BC48A]'
                  : 'border-[#F47A35]/40 bg-[#F47A35]/15 text-[#F47A35]'
              }`}
            >
              <span>{notice.text}</span>
              <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss">
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* 1. DASHBOARD */}
          {section === 'dashboard' && overview && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                  { label: 'Total Matches', val: overview.totalMatches, color: 'text-[#F8FAF7]' },
                  { label: 'Live Matches', val: overview.liveMatches, color: 'text-[#F47A35]' },
                  { label: 'Registered Fans', val: overview.fanCount, color: 'text-[#2BC48A]' },
                  { label: 'Active WS Clients', val: overview.connectedClients, color: 'text-[#4CC997]' },
                  { label: 'Upcoming', val: overview.upcomingMatches, color: 'text-[#F8FAF7]' },
                  { label: 'Completed', val: overview.completedMatches, color: 'text-[#A3BBB2]' },
                  { label: 'Predictions Placed', val: overview.totalPredictions, color: 'text-[#F47A35]' },
                  { label: 'Chat Messages', val: overview.totalChatMessages, color: 'text-[#2BC48A]' }
                ].map((stat) => (
                  <div key={stat.label} className="kb-card p-4">
                    <div className="text-xs text-[#A3BBB2]">{stat.label}</div>
                    <div className={`mt-1 tabular-score text-2xl font-bold ${stat.color}`}>{stat.val}</div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <section className="kb-card p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-base font-bold text-[#F8FAF7]">Demo Simulator</h2>
                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${simulator?.running ? 'bg-[#087A50] text-white' : 'bg-[#F47A35]/20 text-[#F47A35]'}`}>
                      {simulator?.running ? 'Running' : 'Stopped'}
                    </span>
                  </div>
                  <p className="text-xs text-[#A3BBB2]">
                    Last Seq: <strong className="tabular-score text-[#F8FAF7]">#{simulator?.lastSeq ?? 0}</strong> ·
                    Cycle <strong className="text-[#F8FAF7]">{simulator?.cycle ?? 1}</strong> ·
                    Balls stored: <strong className="text-[#F8FAF7]">{overview.totalBalls}</strong>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={busy || simulator?.running} onClick={() => void runSim('start')} className="kb-btn-primary px-4 text-xs min-h-[38px] disabled:opacity-50">Start</button>
                    <button type="button" disabled={busy || !simulator?.running} onClick={() => void runSim('stop')} className="kb-btn-secondary px-4 text-xs min-h-[38px] text-[#F47A35] disabled:opacity-50">Stop</button>
                    <button type="button" disabled={busy} onClick={() => void runSim('step')} className="kb-btn-secondary px-4 text-xs min-h-[38px] disabled:opacity-50">Bowl 1 Ball</button>
                  </div>
                </section>

                <section className="kb-card p-5 space-y-3">
                  <h2 className="font-display text-base font-bold text-[#F8FAF7]">Recent Fan Chat</h2>
                  {overview.recentChat.length === 0 ? (
                    <p className="text-xs text-[#A3BBB2]">No chat messages yet.</p>
                  ) : (
                    <div className="space-y-2 max-h-40 overflow-y-auto">
                      {overview.recentChat.slice(0, 5).map((c) => (
                        <div key={c.id} className="rounded-lg bg-[#081A15]/70 px-3 py-2 text-xs">
                          <strong className="text-[#2BC48A]">{c.userName}</strong>{' '}
                          <span className="text-[#A3BBB2]">({c.matchId}):</span>{' '}
                          <span className="text-[#F8FAF7]">{c.text}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}

          {/* 2. MATCHES */}
          {section === 'matches' && (
            <div className="space-y-5">
              <form onSubmit={(e) => void handleCreateMatch(e)} className="kb-card p-5 space-y-4">
                <h2 className="font-display text-base font-bold text-[#F8FAF7] flex items-center gap-2">
                  <Plus className="h-4 w-4 text-[#2BC48A]" /> Create Match
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <input required placeholder="Match ID (e.g. ind-aus-t20)" value={newMatch.id} onChange={(e) => setNewMatch({ ...newMatch, id: e.target.value })} className="min-h-[40px] rounded-xl border border-white/15 bg-[#081A15] px-3 text-[#F8FAF7]" />
                  <input required placeholder="Full Title" value={newMatch.title} onChange={(e) => setNewMatch({ ...newMatch, title: e.target.value })} className="min-h-[40px] rounded-xl border border-white/15 bg-[#081A15] px-3 text-[#F8FAF7]" />
                  <input required placeholder="Short Title (e.g. IND vs AUS)" value={newMatch.shortTitle} onChange={(e) => setNewMatch({ ...newMatch, shortTitle: e.target.value })} className="min-h-[40px] rounded-xl border border-white/15 bg-[#081A15] px-3 text-[#F8FAF7]" />
                  <input required placeholder="Venue" value={newMatch.venue} onChange={(e) => setNewMatch({ ...newMatch, venue: e.target.value })} className="min-h-[40px] rounded-xl border border-white/15 bg-[#081A15] px-3 text-[#F8FAF7]" />
                  <input required placeholder="Team A Name" value={newMatch.teamAName} onChange={(e) => setNewMatch({ ...newMatch, teamAName: e.target.value })} className="min-h-[40px] rounded-xl border border-white/15 bg-[#081A15] px-3 text-[#F8FAF7]" />
                  <input required placeholder="Team A Code (IND)" maxLength={6} value={newMatch.teamAShort} onChange={(e) => setNewMatch({ ...newMatch, teamAShort: e.target.value })} className="min-h-[40px] rounded-xl border border-white/15 bg-[#081A15] px-3 text-[#F8FAF7]" />
                  <input required placeholder="Team B Name" value={newMatch.teamBName} onChange={(e) => setNewMatch({ ...newMatch, teamBName: e.target.value })} className="min-h-[40px] rounded-xl border border-white/15 bg-[#081A15] px-3 text-[#F8FAF7]" />
                  <input required placeholder="Team B Code (AUS)" maxLength={6} value={newMatch.teamBShort} onChange={(e) => setNewMatch({ ...newMatch, teamBShort: e.target.value })} className="min-h-[40px] rounded-xl border border-white/15 bg-[#081A15] px-3 text-[#F8FAF7]" />
                  <div className="grid grid-cols-2 gap-2">
                    <select value={newMatch.format} onChange={(e) => setNewMatch({ ...newMatch, format: e.target.value as 'T20' | 'ODI' | 'TEST' })} className="min-h-[40px] rounded-xl border border-white/15 bg-[#081A15] px-2 text-[#F8FAF7]">
                      <option value="T20">T20</option>
                      <option value="ODI">ODI</option>
                      <option value="TEST">TEST</option>
                    </select>
                    <select value={newMatch.status} onChange={(e) => setNewMatch({ ...newMatch, status: e.target.value as MatchStatus })} className="min-h-[40px] rounded-xl border border-white/15 bg-[#081A15] px-2 text-[#F8FAF7]">
                      <option value="upcoming">Upcoming</option>
                      <option value="live">Live</option>
                      <option value="completed">Completed</option>
                    </select>
                  </div>
                </div>
                <button type="submit" disabled={busy} className="kb-btn-primary px-5 text-xs min-h-[40px] disabled:opacity-50">
                  Save Match
                </button>
              </form>

              <div className="kb-card overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[600px] text-left text-xs">
                    <thead className="bg-[#123D30] text-[#A3BBB2] uppercase">
                      <tr>
                        <th className="px-4 py-3">Match</th>
                        <th className="px-3 py-3">Format</th>
                        <th className="px-3 py-3">Score</th>
                        <th className="px-3 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {matches.map((m) => (
                        <tr key={m.id}>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-[#F8FAF7]">{m.title}</div>
                            <div className="text-[11px] text-[#A3BBB2]">ID: {m.id} · {m.venue}</div>
                          </td>
                          <td className="px-3 py-3 text-[#A3BBB2]">{m.format} {m.simulated ? '· DEMO' : ''}</td>
                          <td className="px-3 py-3 tabular-score text-[#F8FAF7]">{m.runs}/{m.wickets} ({m.overs})</td>
                          <td className="px-3 py-3">
                            <select
                              value={m.status}
                              onChange={(e) => void handleMatchStatus(m.id, e.target.value as MatchStatus)}
                              className="rounded-lg border border-white/15 bg-[#081A15] px-2 py-1 text-xs text-[#F8FAF7]"
                            >
                              <option value="live">live</option>
                              <option value="upcoming">upcoming</option>
                              <option value="completed">completed</option>
                            </select>
                          </td>
                          <td className="px-4 py-3 text-right">
                            {m.id !== 'demo' ? (
                              <button
                                type="button"
                                onClick={() => void handleDeleteMatch(m.id)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#F47A35]/15 px-2.5 py-1 text-[#F47A35] hover:bg-[#F47A35]/25"
                              >
                                <Trash2 className="h-3.5 w-3.5" /> Delete
                              </button>
                            ) : (
                              <span className="text-[#A3BBB2] text-[11px]">Protected demo</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 3. TEAMS & PLAYERS */}
          {section === 'teams' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {matches.map((m) => (
                <article key={m.id} className="kb-card p-5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#2BC48A]">{m.teamAShort} vs {m.teamBShort}</span>
                    <span className="text-[#A3BBB2]">{m.simulated ? 'DEMO Fixture' : 'Fixture'}</span>
                  </div>
                  <div className="text-sm font-semibold text-[#F8FAF7]">{m.teamAName}</div>
                  <div className="text-sm font-semibold text-[#F8FAF7]">{m.teamBName}</div>
                  <p className="text-xs text-[#A3BBB2]">
                    Manage full player squads inside the match simulator engine (`src/domain/cricket.ts`) or manual score entry.
                  </p>
                </article>
              ))}
            </div>
          )}

          {/* 4. SCORE MANAGEMENT */}
          {section === 'score' && (
            <form onSubmit={(e) => void handleRecordScore(e)} className="kb-card p-5 space-y-4 max-w-3xl">
              <h2 className="font-display text-lg font-bold text-[#F8FAF7]">Manual Ball-by-Ball Score Entry</h2>
              <p className="text-xs text-[#A3BBB2]">
                Validates runs, extras, wickets, and legal deliveries on the backend and broadcasts over native WebSockets immediately.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="text-[#A3BBB2]">Match</span>
                  <select value={scoreForm.matchId} onChange={(e) => setScoreForm({ ...scoreForm, matchId: e.target.value })} className="min-h-[40px] w-full rounded-xl border border-white/15 bg-[#081A15] px-2.5 text-[#F8FAF7]">
                    {matches.map((m) => <option key={m.id} value={m.id}>{m.shortTitle} ({m.id})</option>)}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[#A3BBB2]">Batting Team Code</span>
                  <input required value={scoreForm.teamBatting} onChange={(e) => setScoreForm({ ...scoreForm, teamBatting: e.target.value })} className="min-h-[40px] w-full rounded-xl border border-white/15 bg-[#081A15] px-3 text-[#F8FAF7]" />
                </label>
                <label className="space-y-1">
                  <span className="text-[#A3BBB2]">Innings</span>
                  <input type="number" min={1} max={4} value={scoreForm.innings} onChange={(e) => setScoreForm({ ...scoreForm, innings: Number(e.target.value) })} className="min-h-[40px] w-full rounded-xl border border-white/15 bg-[#081A15] px-3 text-[#F8FAF7]" />
                </label>
                <label className="space-y-1">
                  <span className="text-[#A3BBB2]">Batter</span>
                  <input required value={scoreForm.batter} onChange={(e) => setScoreForm({ ...scoreForm, batter: e.target.value })} className="min-h-[40px] w-full rounded-xl border border-white/15 bg-[#081A15] px-3 text-[#F8FAF7]" />
                </label>
                <label className="space-y-1">
                  <span className="text-[#A3BBB2]">Bowler</span>
                  <input required value={scoreForm.bowler} onChange={(e) => setScoreForm({ ...scoreForm, bowler: e.target.value })} className="min-h-[40px] w-full rounded-xl border border-white/15 bg-[#081A15] px-3 text-[#F8FAF7]" />
                </label>
                <label className="space-y-1">
                  <span className="text-[#A3BBB2]">Runs off bat (0–6)</span>
                  <input type="number" min={0} max={6} value={scoreForm.runsBat} onChange={(e) => setScoreForm({ ...scoreForm, runsBat: Number(e.target.value) })} className="min-h-[40px] w-full rounded-xl border border-white/15 bg-[#081A15] px-3 text-[#F8FAF7]" />
                </label>
                <label className="space-y-1">
                  <span className="text-[#A3BBB2]">Extra Type</span>
                  <select value={scoreForm.extraType ?? ''} onChange={(e) => setScoreForm({ ...scoreForm, extraType: e.target.value === '' ? null : (e.target.value as 'wide' | 'noball') })} className="min-h-[40px] w-full rounded-xl border border-white/15 bg-[#081A15] px-2.5 text-[#F8FAF7]">
                    <option value="">None (legal ball)</option>
                    <option value="wide">Wide</option>
                    <option value="noball">No Ball</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[#A3BBB2]">Extra Runs</span>
                  <input type="number" min={0} max={5} value={scoreForm.extrasRuns} onChange={(e) => setScoreForm({ ...scoreForm, extrasRuns: Number(e.target.value) })} className="min-h-[40px] w-full rounded-xl border border-white/15 bg-[#081A15] px-3 text-[#F8FAF7]" />
                </label>
                <label className="flex items-center gap-2 pt-5 text-[#F8FAF7]">
                  <input type="checkbox" checked={scoreForm.isWicket} onChange={(e) => setScoreForm({ ...scoreForm, isWicket: e.target.checked, wicketType: e.target.checked ? 'caught' : null })} className="h-4 w-4 accent-[#F47A35]" />
                  Wicket fell on this ball
                </label>
              </div>

              <label className="block space-y-1 text-xs">
                <span className="text-[#A3BBB2]">Commentary</span>
                <input required value={scoreForm.commentary} onChange={(e) => setScoreForm({ ...scoreForm, commentary: e.target.value })} className="min-h-[42px] w-full rounded-xl border border-white/15 bg-[#081A15] px-3 text-[#F8FAF7]" />
              </label>

              <button type="submit" disabled={busy} className="kb-btn-primary px-6 text-xs min-h-[42px] disabled:opacity-50">
                Commit Delivery &amp; Broadcast
              </button>
            </form>
          )}

          {/* 5. PREDICTIONS */}
          {section === 'predictions' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="kb-card p-4">
                  <div className="text-xs text-[#A3BBB2]">Total Predictions</div>
                  <div className="tabular-score text-2xl font-bold text-[#F8FAF7]">{overview?.totalPredictions ?? 0}</div>
                </div>
                <div className="kb-card p-4">
                  <div className="text-xs text-[#A3BBB2]">Settled</div>
                  <div className="tabular-score text-2xl font-bold text-[#2BC48A]">{overview?.settledPredictions ?? 0}</div>
                </div>
                <div className="kb-card p-4">
                  <div className="text-xs text-[#A3BBB2]">Pending</div>
                  <div className="tabular-score text-2xl font-bold text-[#F47A35]">
                    {(overview?.totalPredictions ?? 0) - (overview?.settledPredictions ?? 0)}
                  </div>
                </div>
              </div>
              <div className="kb-card p-5 space-y-2">
                <h2 className="font-display text-base font-bold text-[#F8FAF7] flex items-center gap-2">
                  <Trophy className="h-4 w-4 text-[#F47A35]" /> Global Leaderboard
                </h2>
                {leaderboard.length === 0 ? (
                  <p className="text-xs text-[#A3BBB2]">No prediction rankings yet.</p>
                ) : (
                  leaderboard.map((r) => (
                    <div key={r.userId} className="flex items-center justify-between rounded-xl bg-[#081A15]/60 px-3 py-2 text-xs">
                      <span className="text-[#F8FAF7] font-medium">#{r.rank} {r.name} ({r.exactHits} exact)</span>
                      <span className="tabular-score font-bold text-[#2BC48A]">{r.points} pts</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* 6. USERS */}
          {section === 'users' && (
            <div className="space-y-4">
              <div className="flex gap-2">
                <div className="relative flex-1 max-w-sm">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#A3BBB2]" />
                  <input
                    value={userQuery}
                    onChange={(e) => setUserQuery(e.target.value)}
                    placeholder="Search users by name or email..."
                    className="min-h-[40px] w-full rounded-xl border border-white/15 bg-[#0F2B22] pl-9 pr-3 text-xs text-[#F8FAF7]"
                  />
                </div>
                <button type="button" onClick={() => void refreshAll()} className="kb-btn-primary px-4 text-xs min-h-[40px]">Search</button>
              </div>
              <div className="kb-card overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[580px] text-left text-xs">
                    <thead className="bg-[#123D30] text-[#A3BBB2] uppercase">
                      <tr>
                        <th className="px-4 py-3">User</th>
                        <th className="px-3 py-3">Role</th>
                        <th className="px-3 py-3 text-right">Picks</th>
                        <th className="px-3 py-3 text-right">Chats</th>
                        <th className="px-4 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {users.map((u) => (
                        <tr key={u.id}>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-[#F8FAF7]">{u.name}</div>
                            <div className="text-[11px] text-[#A3BBB2]">{u.email}</div>
                          </td>
                          <td className="px-3 py-3">
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${u.role === 'admin' ? 'bg-[#F47A35] text-white' : 'bg-[#087A50]/30 text-[#2BC48A]'}`}>
                              {u.role}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right tabular-score text-[#F8FAF7]">{u.predictionsCount}</td>
                          <td className="px-3 py-3 text-right tabular-score text-[#F8FAF7]">{u.chatCount}</td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              disabled={busy || u.id === user.id}
                              onClick={() => void handleToggleRole(u)}
                              className="rounded-lg border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-[#F8FAF7] hover:bg-white/10 disabled:opacity-40"
                            >
                              {u.role === 'admin' ? 'Set Fan' : 'Make Admin'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 7. CHAT MODERATION */}
          {section === 'chat' && (
            <div className="kb-card p-5 space-y-3">
              <h2 className="font-display text-base font-bold text-[#F8FAF7]">Live Chat Moderation</h2>
              {chatRows.length === 0 ? (
                <p className="text-xs text-[#A3BBB2]">No chat messages stored right now.</p>
              ) : (
                <div className="space-y-2">
                  {chatRows.map((c) => (
                    <div key={c.id} className="flex items-start justify-between gap-3 rounded-xl bg-[#081A15]/70 px-3.5 py-2.5 text-xs">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[#2BC48A]">{c.userName}</span>
                          <span className="text-[#A3BBB2]">Room: {c.matchId}</span>
                        </div>
                        <p className="mt-0.5 text-[#F8FAF7] break-words">{c.text}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteChat(c.id)}
                        className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-[#F47A35]/15 px-2.5 py-1 text-[#F47A35] hover:bg-[#F47A35]/25"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 8. NOTIFICATIONS */}
          {section === 'notifications' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <form onSubmit={(e) => void handlePublishAnnouncement(e)} className="kb-card p-5 space-y-3">
                <h2 className="font-display text-base font-bold text-[#F8FAF7]">Publish Announcement</h2>
                <input required placeholder="Headline" value={annForm.title} onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })} className="min-h-[40px] w-full rounded-xl border border-white/15 bg-[#081A15] px-3 text-xs text-[#F8FAF7]" />
                <textarea required rows={3} placeholder="Message broadcast to all connected fans..." value={annForm.body} onChange={(e) => setAnnForm({ ...annForm, body: e.target.value })} className="w-full rounded-xl border border-white/15 bg-[#081A15] p-3 text-xs text-[#F8FAF7]" />
                <select value={annForm.kind} onChange={(e) => setAnnForm({ ...annForm, kind: e.target.value as 'announcement' | 'wicket' | 'match_start' | 'match_result' })} className="min-h-[40px] w-full rounded-xl border border-white/15 bg-[#081A15] px-2.5 text-xs text-[#F8FAF7]">
                  <option value="announcement">General Announcement</option>
                  <option value="match_start">Match Start Alert</option>
                  <option value="wicket">Wicket Highlight</option>
                  <option value="match_result">Match Result</option>
                </select>
                <button type="submit" disabled={busy} className="kb-btn-tangerine px-5 text-xs min-h-[40px] rounded-full disabled:opacity-50">
                  Broadcast Notification
                </button>
              </form>

              <div className="kb-card p-5 space-y-2.5 max-h-96 overflow-y-auto">
                <h2 className="font-display text-base font-bold text-[#F8FAF7]">Recent Alerts</h2>
                {notifications.slice(0, 10).map((n) => (
                  <div key={n.id} className="rounded-xl bg-[#081A15]/70 px-3 py-2 text-xs">
                    <div className="font-bold text-[#F8FAF7]">{n.title}</div>
                    <div className="text-[#A3BBB2]">{n.body}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 9. MATCH SIMULATOR */}
          {section === 'simulator' && simulator && (
            <div className="space-y-4">
              <div className="kb-card p-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#F8FAF7]">Demo Match Simulator</h2>
                  <p className="text-xs text-[#A3BBB2]">Single-runner T20 loop · 1 ball every 2.8s · seq never resets</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={busy || simulator.running} onClick={() => void runSim('start')} className="kb-btn-primary inline-flex items-center gap-1.5 px-4 text-xs disabled:opacity-50"><Play className="h-4 w-4" /> Start</button>
                  <button type="button" disabled={busy || !simulator.running} onClick={() => void runSim('stop')} className="kb-btn-secondary inline-flex items-center gap-1.5 px-4 text-xs text-[#F47A35] disabled:opacity-50"><Square className="h-4 w-4" /> Stop</button>
                  <button type="button" disabled={busy} onClick={() => void runSim('step')} className="kb-btn-secondary inline-flex items-center gap-1.5 px-4 text-xs disabled:opacity-50"><SkipForward className="h-4 w-4" /> Bowl 1 Ball</button>
                </div>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="kb-card p-4"><div className="text-xs text-[#A3BBB2]">Last Seq</div><div className="tabular-score text-2xl font-bold text-[#F8FAF7]">#{simulator.lastSeq}</div></div>
                <div className="kb-card p-4"><div className="text-xs text-[#A3BBB2]">WS Clients</div><div className="tabular-score text-2xl font-bold text-[#2BC48A]">{simulator.connectedClients}</div></div>
                <div className="kb-card p-4"><div className="text-xs text-[#A3BBB2]">Cycle / Inn / Over</div><div className="tabular-score text-2xl font-bold text-[#F47A35]">C{simulator.cycle} · I{simulator.innings}.{simulator.over}</div></div>
                <div className="kb-card p-4"><div className="text-xs text-[#A3BBB2]">Buffer Queue</div><div className="tabular-score text-2xl font-bold text-[#F8FAF7]">{simulator.plannedBufferSize} balls</div></div>
                <div className="kb-card p-4 col-span-2"><div className="text-xs text-[#A3BBB2]">AI Providers</div><div className="mt-1 text-xs text-[#F8FAF7] space-y-1"><div>Gemini ({simulator.ai.geminiModel}): <strong>{simulator.ai.geminiConfigured ? 'Configured' : 'Template fallback'}</strong></div><div>Groq ({simulator.ai.groqModel}): <strong>{simulator.ai.groqConfigured ? 'Ready' : 'Not set'}</strong></div><div>Daily quota: {simulator.ai.callsToday}/{simulator.ai.dailyQuota} used</div></div></div>
                <div className="kb-card p-4 col-span-2"><div className="text-xs text-[#A3BBB2]">Heartbeat</div><div className="mt-1 font-mono text-sm text-[#F8FAF7]">{simulator.heartbeatAt ? new Date(simulator.heartbeatAt).toLocaleString() : '—'}</div></div>
              </div>
            </div>
          )}

          {/* 10. ANALYTICS */}
          {section === 'analytics' && overview && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="kb-card p-5 space-y-2 text-sm">
                <h2 className="font-display text-base font-bold text-[#F8FAF7]">Database Activity</h2>
                <div className="flex justify-between text-xs"><span className="text-[#A3BBB2]">Total deliveries stored</span><strong className="tabular-score text-[#F8FAF7]">{overview.totalBalls}</strong></div>
                <div className="flex justify-between text-xs"><span className="text-[#A3BBB2]">Prediction settlement rate</span><strong className="tabular-score text-[#2BC48A]">{overview.totalPredictions > 0 ? Math.round((overview.settledPredictions / overview.totalPredictions) * 100) : 0}%</strong></div>
                <div className="flex justify-between text-xs"><span className="text-[#A3BBB2]">Fan vs Admin ratio</span><strong className="tabular-score text-[#F8FAF7]">{overview.fanCount} : {overview.adminCount}</strong></div>
              </div>
              <div className="kb-card p-5 space-y-2 text-sm">
                <h2 className="font-display text-base font-bold text-[#F8FAF7]">External Feed Quota (CricketData.org)</h2>
                {extQuota ? (
                  <>
                    <div className="flex justify-between text-xs"><span className="text-[#A3BBB2]">Hits used today</span><strong className="tabular-score text-[#F47A35]">{extQuota.hitsToday} / {extQuota.dailyLimit}</strong></div>
                    <div className="flex justify-between text-xs"><span className="text-[#A3BBB2]">Remaining today</span><strong className="tabular-score text-[#2BC48A]">{extQuota.remainingToday}</strong></div>
                    <div className="flex justify-between text-xs"><span className="text-[#A3BBB2]">List cache TTL</span><strong className="tabular-score text-[#F8FAF7]">{Math.round(extQuota.listCacheMs / 1000)}s</strong></div>
                  </>
                ) : (
                  <p className="text-xs text-[#A3BBB2]">External feed status unavailable right now.</p>
                )}
              </div>
            </div>
          )}

          {/* 11. SETTINGS */}
          {section === 'settings' && (
            <div className="kb-card p-5 space-y-3 max-w-2xl text-xs">
              <h2 className="font-display text-base font-bold text-[#F8FAF7] flex items-center gap-2">
                <Shield className="h-4 w-4 text-[#F47A35]" /> Security &amp; Environment
              </h2>
              <div className="flex justify-between border-b border-white/10 pb-2"><span className="text-[#A3BBB2]">Signed in as</span><strong className="text-[#F8FAF7]">{user.email}</strong></div>
              <div className="flex justify-between border-b border-white/10 pb-2"><span className="text-[#A3BBB2]">Verified Server Role</span><strong className="text-[#F47A35] uppercase">{user.role}</strong></div>
              <div className="flex justify-between border-b border-white/10 pb-2"><span className="text-[#A3BBB2]">API Base URL</span><strong className="font-mono text-[#2BC48A]">{getApiBaseUrl()}</strong></div>
              <p className="text-[#A3BBB2]">
                All API keys (Gemini, Groq, CricketData.org) and JWT secrets live strictly on the backend server. No privileged secrets are exposed to client code.
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
