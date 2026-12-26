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

export interface ExternalScorecardInning {
  inning: string;
  batting: Array<{
    batsman: string;
    dismissal: string;
    runs: number;
    balls: number;
    fours: number;
    sixes: number;
    strikeRate: number;
  }>;
  bowling: Array<{
    bowler: string;
    overs: number;
    maidens: number;
    runs: number;
    wickets: number;
    economy: number;
  }>;
  extras: {
    total: number;
    wides: number;
    noBalls: number;
    byes: number;
    legByes: number;
  };
}

export interface ExternalMatchScorecard extends ExternalMatchSummary {
  scorecard: ExternalScorecardInning[];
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
  private upstreamHitsLimit: number | null = null;
  private listCache: CacheEntry<{ matches: ExternalMatchSummary[]; message?: string }> | null = null;
  private detailCache = new Map<string, CacheEntry<ExternalMatchSummary>>();
  private scorecardCache = new Map<string, CacheEntry<ExternalMatchScorecard>>();
  private genericCache = new Map<string, CacheEntry<unknown>>();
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

  private syncUpstreamInfo(info?: { hitsToday?: number; hitsLimit?: number }): void {
    if (!info) return;
    if (typeof info.hitsToday === 'number' && Number.isFinite(info.hitsToday) && info.hitsToday >= 0) {
      this.hitsToday = Math.max(this.hitsToday, Math.floor(info.hitsToday));
    }
    if (typeof info.hitsLimit === 'number' && Number.isFinite(info.hitsLimit) && info.hitsLimit > 0) {
      this.upstreamHitsLimit = Math.floor(info.hitsLimit);
    }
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
        matches: this.listCache.data.matches,
        ...(this.listCache.data.message ? { message: this.listCache.data.message } : {})
      };
    }

    // Enforce daily free-tier safety limit — serve stale cache instead of failing if exhausted
    if (this.hitsToday >= this.dailyLimit) {
      return {
        configured: true,
        cached: true,
        fetchedAt: this.listCache ? new Date(this.listCache.fetchedAt).toISOString() : null,
        quota: this.getQuotaInfo(),
        matches: this.listCache?.data.matches ?? [],
        message: 'Daily CricketData.org safety quota reached; serving last cached data until UTC reset.'
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const fetchPage = async (offset: number) => {
        const url = `https://api.cricapi.com/v1/currentMatches?apikey=${encodeURIComponent(this.apiKey)}&offset=${offset}`;
        this.hitsToday += 1;
        const res = await this.fetchImpl(url, { signal: controller.signal });
        if (!res.ok) throw new Error(`CricketData.org HTTP ${res.status}`);
        const json = (await res.json()) as {
          status?: string;
          data?: CricApiRawMatch[];
          reason?: string;
          info?: { hitsToday?: number; hitsLimit?: number; totalRows?: number };
        };
        if (json.status !== 'success' || !Array.isArray(json.data)) {
          throw new Error(json.reason || 'Unexpected response from CricketData.org.');
        }
        this.syncUpstreamInfo(json.info);
        return json;
      };

      const page1 = await fetchPage(0);
      const seenIds = new Set<string>();
      const rawItems: CricApiRawMatch[] = [];
      for (const item of page1.data ?? []) {
        if (item?.id && !seenIds.has(item.id)) {
          seenIds.add(item.id);
          rawItems.push(item);
        }
      }

      // Fetch page 2 (offset=25) when totalRows > 25 so upcoming/live fixtures aren't missed
      const totalRows = page1.info?.totalRows ?? rawItems.length;
      if (totalRows > rawItems.length && this.hitsToday < this.dailyLimit - 1) {
        try {
          const page2 = await fetchPage(rawItems.length);
          for (const item of page2.data ?? []) {
            if (item?.id && !seenIds.has(item.id)) {
              seenIds.add(item.id);
              rawItems.push(item);
            }
          }
        } catch {
          // Keep page 1 cleanly if page 2 fails
        }
      }

      const normalized = rawItems
        .map(normalizeCricApiMatch)
        .filter((m): m is ExternalMatchSummary => m !== null);

      const rank = (s: MatchStatus) => (s === 'live' ? 0 : s === 'upcoming' ? 1 : 2);
      normalized.sort((a, b) => rank(a.status) - rank(b.status));

      for (const m of normalized) {
        this.emitIfChanged(m);
      }

      const liveCount = normalized.filter((m) => m.status === 'live').length;
      const upcomingCount = normalized.filter((m) => m.status === 'upcoming').length;
      const completedCount = normalized.filter((m) => m.status === 'completed').length;
      const message =
        liveCount === 0 && normalized.length > 0
          ? `0 matches are live on CricketData.org right now — showing ${upcomingCount} upcoming and ${completedCount} completed fixtures.`
          : undefined;

      this.listCache = { data: { matches: normalized, message }, fetchedAt: now };
      return {
        configured: true,
        cached: false,
        fetchedAt: new Date(now).toISOString(),
        quota: this.getQuotaInfo(),
        matches: normalized,
        ...(message ? { message } : {})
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
        info?: { hitsToday?: number; hitsLimit?: number };
      };
      if (json.status !== 'success' || !json.data) {
        throw new Error(json.reason || 'Match not found on CricketData.org.');
      }
      this.syncUpstreamInfo(json.info);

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

  async getMatchScorecard(matchId: string): Promise<{
    configured: boolean;
    cached: boolean;
    fetchedAt: string | null;
    quota: ExternalQuotaInfo;
    match: ExternalMatchScorecard | null;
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
        message: 'Set CRICAPI_KEY in krikbuzz-api/.env to fetch real match scorecards.'
      };
    }

    const now = Date.now();
    const cached = this.scorecardCache.get(matchId);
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
        message: 'Daily CricketData.org safety quota reached; serving last cached scorecard.'
      };
    }

    const url = `https://api.cricapi.com/v1/match_scorecard?apikey=${encodeURIComponent(this.apiKey)}&id=${encodeURIComponent(matchId)}`;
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
        reason?: string;
        info?: { hitsToday?: number; hitsLimit?: number };
        data?: CricApiRawMatch & {
          scorecard?: Array<{
            inning?: string;
            batting?: Array<{
              batsman?: { name?: string };
              'dismissal-text'?: string;
              r?: number;
              b?: number;
              '4s'?: number;
              '6s'?: number;
              sr?: number;
            }>;
            bowling?: Array<{
              bowler?: { name?: string };
              o?: number;
              m?: number;
              r?: number;
              w?: number;
              eco?: number;
            }>;
            extras?: { t?: number; w?: number; nb?: number; b?: number; lb?: number };
          }>;
        };
      };
      if (json.status !== 'success' || !json.data) {
        throw new Error(json.reason || 'Scorecard unavailable on CricketData.org.');
      }
      this.syncUpstreamInfo(json.info);

      const base = normalizeCricApiMatch(json.data);
      if (!base) {
        return {
          configured: true,
          cached: false,
          fetchedAt: new Date(now).toISOString(),
          quota: this.getQuotaInfo(),
          match: null,
          message: 'Invalid match payload returned by CricketData.org.'
        };
      }

      const scorecard: ExternalScorecardInning[] = Array.isArray(json.data.scorecard)
        ? json.data.scorecard.map((inn) => ({
            inning: typeof inn.inning === 'string' ? inn.inning : 'Innings',
            batting: Array.isArray(inn.batting)
              ? inn.batting.map((b) => ({
                  batsman: b.batsman?.name ?? 'Batter',
                  dismissal: b['dismissal-text'] ?? 'not out',
                  runs: Number(b.r ?? 0),
                  balls: Number(b.b ?? 0),
                  fours: Number(b['4s'] ?? 0),
                  sixes: Number(b['6s'] ?? 0),
                  strikeRate: Number(b.sr ?? 0)
                }))
              : [],
            bowling: Array.isArray(inn.bowling)
              ? inn.bowling.map((bw) => ({
                  bowler: bw.bowler?.name ?? 'Bowler',
                  overs: Number(bw.o ?? 0),
                  maidens: Number(bw.m ?? 0),
                  runs: Number(bw.r ?? 0),
                  wickets: Number(bw.w ?? 0),
                  economy: Number(bw.eco ?? 0)
                }))
              : [],
            extras: {
              total: Number(inn.extras?.t ?? 0),
              wides: Number(inn.extras?.w ?? 0),
              noBalls: Number(inn.extras?.nb ?? 0),
              byes: Number(inn.extras?.b ?? 0),
              legByes: Number(inn.extras?.lb ?? 0)
            }
          }))
        : [];

      const full: ExternalMatchScorecard = { ...base, scorecard };
      this.scorecardCache.set(matchId, { data: full, fetchedAt: now });
      this.emitIfChanged(base);

      return {
        configured: true,
        cached: false,
        fetchedAt: new Date(now).toISOString(),
        quota: this.getQuotaInfo(),
        match: full
      };
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Generic TTL-cached CricketData.org GET proxy for countries, series, series_info,
   * matches, players, and players_info. Never exposes the API key and gracefully
   * falls back to stale cache on errors or quota exhaustion.
   */
  async fetchCachedEndpoint(
    endpoint: 'countries' | 'series' | 'series_info' | 'matches' | 'players' | 'players_info',
    params: { id?: string; search?: string; offset?: number } = {},
    ttlMs = 15 * 60 * 1000
  ): Promise<{
    configured: boolean;
    cached: boolean;
    fallback: boolean;
    fetchedAt: string | null;
    quota: ExternalQuotaInfo;
    data: unknown;
    message?: string;
  }> {
    this.rollQuotaIfNeeded();
    if (!this.isConfigured()) {
      return {
        configured: false,
        cached: false,
        fallback: true,
        fetchedAt: null,
        quota: this.getQuotaInfo(),
        data: [],
        message: 'CRICAPI_KEY not configured; use simulated data.'
      };
    }

    const offset = Number.isFinite(params.offset) && (params.offset ?? 0) >= 0 ? Math.floor(params.offset ?? 0) : 0;
    const search = (params.search ?? '').trim();
    const id = (params.id ?? '').trim();
    const cacheKey = `${endpoint}|offset=${offset}|search=${search.toLowerCase()}|id=${id}`;
    const now = Date.now();
    const cached = this.genericCache.get(cacheKey);
    if (cached && now - cached.fetchedAt < ttlMs) {
      return {
        configured: true,
        cached: true,
        fallback: false,
        fetchedAt: new Date(cached.fetchedAt).toISOString(),
        quota: this.getQuotaInfo(),
        data: cached.data
      };
    }

    if (this.hitsToday >= this.dailyLimit) {
      return {
        configured: true,
        cached: Boolean(cached),
        fallback: true,
        fetchedAt: cached ? new Date(cached.fetchedAt).toISOString() : null,
        quota: this.getQuotaInfo(),
        data: cached?.data ?? [],
        message: 'Daily CricketData.org safety quota reached; falling back to cached/simulated data.'
      };
    }

    const qs = new URLSearchParams({ apikey: this.apiKey, offset: String(offset) });
    if (search) qs.set('search', search);
    if (id) qs.set('id', id);
    const url = `https://api.cricapi.com/v1/${endpoint}?${qs.toString()}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      this.hitsToday += 1;
      const res = await this.fetchImpl(url, { signal: controller.signal });
      if (!res.ok) throw new Error(`CricketData.org HTTP ${res.status}`);
      const json = (await res.json()) as { status?: string; data?: unknown; reason?: string; info?: { hitsToday?: number; hitsLimit?: number } };
      if (json.status !== 'success') {
        throw new Error(json.reason || 'Unexpected CricketData.org response.');
      }
      this.syncUpstreamInfo(json.info);
      this.genericCache.set(cacheKey, { data: json.data ?? [], fetchedAt: now });
      return {
        configured: true,
        cached: false,
        fallback: false,
        fetchedAt: new Date(now).toISOString(),
        quota: this.getQuotaInfo(),
        data: json.data ?? []
      };
    } catch (err) {
      return {
        configured: true,
        cached: Boolean(cached),
        fallback: true,
        fetchedAt: cached ? new Date(cached.fetchedAt).toISOString() : null,
        quota: this.getQuotaInfo(),
        data: cached?.data ?? [],
        message: err instanceof Error ? err.message : 'External API unavailable; fallback active.'
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
