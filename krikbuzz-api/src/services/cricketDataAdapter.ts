import { MatchStatus } from '../domain/types';

export interface ExternalScoreInning {
  inning: string;
  runs: number;
  wickets: number;
  overs: number;
}

export interface ExternalMatchSummary {
  id: string;
  source: 'cricketdata.org';
  simulated: false;
  name: string;
  matchType: string;
  statusText: string;
  status: MatchStatus;
  venue: string;
  dateTimeGmt: string | null;
  teams: string[];
  score: ExternalScoreInning[];
  matchStarted: boolean;
  matchEnded: boolean;
}

export interface ExternalQuotaInfo {
  configured: boolean;
  provider: 'cricketdata.org';
  date: string;
  hitsToday: number;
  dailyLimit: number;
  remainingToday: number;
  listCacheMs: number;
  detailCacheMs: number;
}

export interface CricketDataAdapterConfig {
  apiKey: string;
  dailyLimit: number;
  listCacheMs: number;
  detailCacheMs: number;
  fetchImpl?: typeof fetch;
  onLiveUpdate?: (match: ExternalMatchSummary) => void;
}

interface CricApiRawMatch {
  id?: string;
  name?: string;
  matchType?: string;
  status?: string;
  venue?: string;
  dateTimeGMT?: string;
  teams?: string[];
  score?: Array<{ r?: number; w?: number; o?: number; inning?: string }>;
  matchStarted?: boolean;
  matchEnded?: boolean;
}

interface CacheEntry<T> {
  data: T;
  fetchedAt: number;
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

export function normalizeCricApiMatch(raw: CricApiRawMatch): ExternalMatchSummary | null {
  if (!raw || typeof raw.id !== 'string' || !raw.id.trim()) return null;

  const started = Boolean(raw.matchStarted);
  const ended = Boolean(raw.matchEnded);
  const status: MatchStatus = ended ? 'completed' : started ? 'live' : 'upcoming';

  const score: ExternalScoreInning[] = Array.isArray(raw.score)
    ? raw.score.map((s) => ({
        inning: typeof s.inning === 'string' ? s.inning : 'Innings',
        runs: Number.isFinite(s.r) ? Number(s.r) : 0,
        wickets: Number.isFinite(s.w) ? Number(s.w) : 0,
        overs: Number.isFinite(s.o) ? Number(s.o) : 0
      }))
    : [];

  return {
    id: raw.id,
    source: 'cricketdata.org',
    simulated: false,
    name: typeof raw.name === 'string' ? raw.name : 'Cricket Match',
    matchType: typeof raw.matchType === 'string' ? raw.matchType.toUpperCase() : 'OTHER',
    statusText: typeof raw.status === 'string' ? raw.status : '',
    status,
    venue: typeof raw.venue === 'string' ? raw.venue : 'TBD',
    dateTimeGmt: typeof raw.dateTimeGMT === 'string' ? raw.dateTimeGMT : null,
    teams: Array.isArray(raw.teams) ? raw.teams.filter((t): t is string => typeof t === 'string') : [],
    score,
    matchStarted: started,
    matchEnded: ended
  };
}

/**
 * Quota-safe CricketData.org adapter.
 * - Keeps API key strictly server-side (never exposed in responses or logs).
 * - Enforces TTL caching so hundreds of fans share a single upstream hit.
 * - Enforces a daily UTC hit cap (default 90/day safety buffer under 100/day free quota).
 * - Notifies native `ws` hub (NOT Socket.IO) when live scores change.
 */
export class CricketDataAdapter {
  private readonly apiKey: string;
  private readonly dailyLimit: number;
  private readonly listCacheMs: number;
  private readonly detailCacheMs: number;
  private readonly fetchImpl: typeof fetch;
  private readonly onLiveUpdate?: (match: ExternalMatchSummary) => void;

  private quotaDate = todayUtc();
  private hitsToday = 0;
  private listCache: CacheEntry<ExternalMatchSummary[]> | null = null;
  private detailCache = new Map<string, CacheEntry<ExternalMatchSummary>>();
  private lastSignature = new Map<string, string>();

  constructor(config: CricketDataAdapterConfig) {
    this.apiKey = (config.apiKey ?? '').trim();
    this.dailyLimit = Math.max(1, config.dailyLimit);
    this.listCacheMs = Math.max(15000, config.listCacheMs);
    this.detailCacheMs = Math.max(15000, config.detailCacheMs);
    this.fetchImpl = config.fetchImpl ?? fetch;
    this.onLiveUpdate = config.onLiveUpdate;
  }

  isConfigured(): boolean {
    return this.apiKey.length >= 10;
  }

  private rollQuotaIfNeeded(): void {
    const today = todayUtc();
    if (this.quotaDate !== today) {
      this.quotaDate = today;
      this.hitsToday = 0;
    }
  }

  getQuotaInfo(): ExternalQuotaInfo {
    this.rollQuotaIfNeeded();
    return {
      configured: this.isConfigured(),
      provider: 'cricketdata.org',
      date: this.quotaDate,
      hitsToday: this.hitsToday,
      dailyLimit: this.dailyLimit,
      remainingToday: Math.max(0, this.dailyLimit - this.hitsToday),
      listCacheMs: this.listCacheMs,
      detailCacheMs: this.detailCacheMs
    };
  }

  private signatureFor(m: ExternalMatchSummary): string {
    return JSON.stringify({ status: m.statusText, score: m.score });
  }

  private emitIfChanged(match: ExternalMatchSummary): void {
    if (!this.onLiveUpdate) return;
    const sig = this.signatureFor(match);
    const prev = this.lastSignature.get(match.id);
    if (prev !== sig) {
      this.lastSignature.set(match.id, sig);
      if (match.status === 'live') {
        this.onLiveUpdate(match);
      }
    }
  }

  async getCurrentMatches(): Promise<{
    configured: boolean;
    cached: boolean;
    fetchedAt: string | null;
    quota: ExternalQuotaInfo;
    matches: ExternalMatchSummary[];
    message?: string;
  }> {
    this.rollQuotaIfNeeded();
    if (!this.isConfigured()) {
      return {
        configured: false,
        cached: false,
        fetchedAt: null,
        quota: this.getQuotaInfo(),
        matches: [],
        message: 'Set CRICAPI_KEY in krikbuzz-api/.env to enable live external matches from CricketData.org.'
      };
    }

    const now = Date.now();
    if (this.listCache && now - this.listCache.fetchedAt < this.listCacheMs) {
      return {
        configured: true,
        cached: true,
        fetchedAt: new Date(this.listCache.fetchedAt).toISOString(),
        quota: this.getQuotaInfo(),
        matches: this.listCache.data
      };
    }

    // Enforce daily free-tier safety limit — serve stale cache instead of failing if exhausted
    if (this.hitsToday >= this.dailyLimit) {
      return {
        configured: true,
        cached: true,
        fetchedAt: this.listCache ? new Date(this.listCache.fetchedAt).toISOString() : null,
        quota: this.getQuotaInfo(),
        matches: this.listCache?.data ?? [],
        message: 'Daily CricketData.org safety quota reached; serving last cached data until UTC reset.'
      };
    }

    const url = `https://api.cricapi.com/v1/currentMatches?apikey=${encodeURIComponent(this.apiKey)}&offset=0`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      this.hitsToday += 1;
      const res = await this.fetchImpl(url, { signal: controller.signal });
      if (!res.ok) {
        throw new Error(`CricketData.org HTTP ${res.status}`);
      }
      const json = (await res.json()) as {
        status?: string;
        data?: CricApiRawMatch[];
        reason?: string;
      };
      if (json.status !== 'success' || !Array.isArray(json.data)) {
        throw new Error(json.reason || 'Unexpected response from CricketData.org.');
      }

      const normalized = json.data
        .map(normalizeCricApiMatch)
        .filter((m): m is ExternalMatchSummary => m !== null);

      const rank = (s: MatchStatus) => (s === 'live' ? 0 : s === 'upcoming' ? 1 : 2);
      normalized.sort((a, b) => rank(a.status) - rank(b.status));

      for (const m of normalized) {
        this.emitIfChanged(m);
      }

      this.listCache = { data: normalized, fetchedAt: now };
      return {
        configured: true,
        cached: false,
        fetchedAt: new Date(now).toISOString(),
        quota: this.getQuotaInfo(),
        matches: normalized
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async getMatchInfo(matchId: string): Promise<{
    configured: boolean;
    cached: boolean;
    fetchedAt: string | null;
    quota: ExternalQuotaInfo;
    match: ExternalMatchSummary | null;
    message?: string;
  }> {
    this.rollQuotaIfNeeded();
    if (!this.isConfigured()) {
      return {
        configured: false,
        cached: false,
        fetchedAt: null,
        quota: this.getQuotaInfo(),
        match: null,
        message: 'Set CRICAPI_KEY in krikbuzz-api/.env to fetch real match details.'
      };
    }

    const now = Date.now();
    const cached = this.detailCache.get(matchId);
    if (cached && now - cached.fetchedAt < this.detailCacheMs) {
      return {
        configured: true,
        cached: true,
        fetchedAt: new Date(cached.fetchedAt).toISOString(),
        quota: this.getQuotaInfo(),
        match: cached.data
      };
    }

    if (this.hitsToday >= this.dailyLimit) {
      return {
        configured: true,
        cached: true,
        fetchedAt: cached ? new Date(cached.fetchedAt).toISOString() : null,
        quota: this.getQuotaInfo(),
        match: cached?.data ?? null,
        message: 'Daily CricketData.org safety quota reached; serving last cached match info.'
      };
    }

    const url = `https://api.cricapi.com/v1/match_info?apikey=${encodeURIComponent(this.apiKey)}&id=${encodeURIComponent(matchId)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      this.hitsToday += 1;
      const res = await this.fetchImpl(url, { signal: controller.signal });
      if (!res.ok) {
        throw new Error(`CricketData.org HTTP ${res.status}`);
      }
      const json = (await res.json()) as {
        status?: string;
        data?: CricApiRawMatch;
        reason?: string;
      };
      if (json.status !== 'success' || !json.data) {
        throw new Error(json.reason || 'Match not found on CricketData.org.');
      }

      const normalized = normalizeCricApiMatch(json.data);
      if (normalized) {
        this.detailCache.set(matchId, { data: normalized, fetchedAt: now });
        this.emitIfChanged(normalized);
      }

      return {
        configured: true,
        cached: false,
        fetchedAt: new Date(now).toISOString(),
        quota: this.getQuotaInfo(),
        match: normalized
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
