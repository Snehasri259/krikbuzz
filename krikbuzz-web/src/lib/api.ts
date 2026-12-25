import {
  AdminOverview,
  AdminUserRow,
  AppNotification,
  AskResponse,
  BallEvent,
  ChatMessage,
  ExternalMatchScorecard,
  ExternalMatchSummary,
  ExternalQuotaInfo,
  InningsSummary,
  LeaderboardEntry,
  ManualScorePayload,
  MatchFormPayload,
  MatchSnapshot,
  MatchSummary,
  PredictionBucket,
  PredictionRecord,
  PublicUser,
  Role,
  SimulatorStatus
} from './types';

export function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (configured && configured.trim().length > 0) {
    return configured.trim().replace(/\/+$/, '');
  }
  return 'http://localhost:4000';
}

export function getWsUrl(matchId: string, sinceSeq: number): string {
  const base = getApiBaseUrl();
  const wsBase = base.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://');
  return `${wsBase}/ws?matchId=${encodeURIComponent(matchId)}&since=${encodeURIComponent(String(sinceSeq))}`;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string> | undefined) ?? {})
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${getApiBaseUrl()}${path}`, {
    ...options,
    headers,
    cache: 'no-store'
  });

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const errMsg =
      typeof data === 'object' &&
      data !== null &&
      'error' in data &&
      typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed (${res.status})`;
    throw new ApiError(errMsg, res.status);
  }
  return data as T;
}

export const api = {
  signup: (payload: { name: string; email: string; password: string }) =>
    apiFetch<{ token: string; user: PublicUser }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  login: (payload: { email: string; password: string }) =>
    apiFetch<{ token: string; user: PublicUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  me: (token: string) => apiFetch<{ user: PublicUser }>('/api/auth/me', {}, token),

  listMatches: (status?: string) =>
    apiFetch<{ matches: MatchSummary[] }>(
      status ? `/api/matches?status=${encodeURIComponent(status)}` : '/api/matches'
    ),

  getSnapshot: (matchId: string, token?: string | null) =>
    apiFetch<MatchSnapshot>(`/api/matches/${encodeURIComponent(matchId)}/snapshot`, {}, token),

  getBallsSince: (matchId: string, since: number) =>
    apiFetch<{ balls: BallEvent[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/balls?since=${encodeURIComponent(String(since))}`
    ),

  submitPrediction: (
    matchId: string,
    payload: { innings: number; over: number; bucket: PredictionBucket },
    token: string
  ) =>
    apiFetch<{ prediction: PredictionRecord }>(
      `/api/matches/${encodeURIComponent(matchId)}/predictions`,
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  getLeaderboard: (matchId: string) =>
    apiFetch<{ leaderboard: LeaderboardEntry[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/leaderboard`
    ),

  getInningsSummaries: (matchId: string) =>
    apiFetch<{ summaries: InningsSummary[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/summaries`
    ),

  postChat: (matchId: string, text: string, token: string) =>
    apiFetch<{ message: ChatMessage }>(
      `/api/matches/${encodeURIComponent(matchId)}/chat`,
      { method: 'POST', body: JSON.stringify({ text }) },
      token
    ),

  askMatch: (matchId: string, question: string) =>
    apiFetch<AskResponse>(`/api/matches/${encodeURIComponent(matchId)}/ask`, {
      method: 'POST',
      body: JSON.stringify({ question })
    }),

  getMyPredictions: (token: string) =>
    apiFetch<{
      totalPoints: number;
      exactHits: number;
      totalPredictions: number;
      predictions: PredictionRecord[];
    }>('/api/me/predictions', {}, token),

  getSimulatorStatus: (matchId: string, token: string) =>
    apiFetch<{ simulator: SimulatorStatus }>(
      `/api/matches/${encodeURIComponent(matchId)}/simulate`,
      {},
      token
    ),

  controlSimulator: (matchId: string, action: 'start' | 'stop' | 'step', token: string) =>
    apiFetch<{ simulator: SimulatorStatus }>(
      `/api/matches/${encodeURIComponent(matchId)}/simulate`,
      { method: 'POST', body: JSON.stringify({ action }) },
      token
    ),

  getExternalMatches: () =>
    apiFetch<{
      configured: boolean;
      cached: boolean;
      fetchedAt: string | null;
      quota?: ExternalQuotaInfo;
      matches: ExternalMatchSummary[];
      message?: string;
    }>('/api/external/matches'),

  getExternalScorecard: (matchId: string) =>
    apiFetch<{
      configured: boolean;
      cached: boolean;
      fetchedAt: string | null;
      quota?: ExternalQuotaInfo;
      match: ExternalMatchScorecard | null;
      message?: string;
    }>(`/api/external/matches/${encodeURIComponent(matchId)}/scorecard`),

  // Profile & account
  updateProfileName: (name: string, token: string) =>
    apiFetch<{ user: PublicUser }>(
      '/api/auth/me',
      { method: 'PATCH', body: JSON.stringify({ name }) },
      token
    ),

  changePassword: (currentPassword: string, newPassword: string, token: string) =>
    apiFetch<{ ok: boolean }>(
      '/api/auth/password',
      { method: 'PATCH', body: JSON.stringify({ currentPassword, newPassword }) },
      token
    ),

  // Global leaderboard & notifications
  getGlobalLeaderboard: () =>
    apiFetch<{ leaderboard: LeaderboardEntry[] }>('/api/leaderboard'),

  getNotifications: () =>
    apiFetch<{ notifications: AppNotification[] }>('/api/notifications'),

  // Admin control centre endpoints
  getAdminOverview: (token: string) =>
    apiFetch<{ overview: AdminOverview; simulator: SimulatorStatus | null }>(
      '/api/admin/overview',
      {},
      token
    ),

  createMatch: (payload: MatchFormPayload & { id: string }, token: string) =>
    apiFetch<{ match: MatchSummary }>(
      '/api/admin/matches',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  updateMatch: (matchId: string, payload: Partial<MatchFormPayload>, token: string) =>
    apiFetch<{ match: MatchSummary }>(
      `/api/admin/matches/${encodeURIComponent(matchId)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token
    ),

  deleteMatch: (matchId: string, token: string) =>
    apiFetch<{ ok: boolean }>(
      `/api/admin/matches/${encodeURIComponent(matchId)}`,
      { method: 'DELETE' },
      token
    ),

  recordManualScore: (matchId: string, payload: ManualScorePayload, token: string) =>
    apiFetch<{ ball: BallEvent; match: MatchSummary }>(
      `/api/admin/matches/${encodeURIComponent(matchId)}/score`,
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  listAdminUsers: (token: string, query?: string) =>
    apiFetch<{ users: AdminUserRow[] }>(
      query ? `/api/admin/users?q=${encodeURIComponent(query)}` : '/api/admin/users',
      {},
      token
    ),

  updateUserRole: (userId: string, role: Role, token: string) =>
    apiFetch<{ user: PublicUser }>(
      `/api/admin/users/${encodeURIComponent(userId)}/role`,
      { method: 'PATCH', body: JSON.stringify({ role }) },
      token
    ),

  listAdminChat: (token: string, matchId?: string) =>
    apiFetch<{ messages: ChatMessage[] }>(
      matchId ? `/api/admin/chat?matchId=${encodeURIComponent(matchId)}` : '/api/admin/chat',
      {},
      token
    ),

  deleteAdminChat: (messageId: string, token: string) =>
    apiFetch<{ deleted: ChatMessage }>(
      `/api/admin/chat/${encodeURIComponent(messageId)}`,
      { method: 'DELETE' },
      token
    ),

  publishAnnouncement: (
    payload: { title: string; body: string; kind: 'announcement' | 'wicket' | 'match_start' | 'match_result'; matchId?: string },
    token: string
  ) =>
    apiFetch<{ notification: AppNotification }>(
      '/api/admin/announcements',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    )
};
