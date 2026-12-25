import { describe, expect, it, vi } from 'vitest';
import { CricketDataAdapter, normalizeCricApiMatch } from '../src/services/cricketDataAdapter';

describe('CricketDataAdapter (quota-safe free tier wrapper)', () => {
  it('returns friendly unconfigured response without calling network when CRICAPI_KEY is missing', async () => {
    const mockFetch = vi.fn();
    const adapter = new CricketDataAdapter({
      apiKey: '',
      dailyLimit: 90,
      listCacheMs: 60000,
      detailCacheMs: 60000,
      fetchImpl: mockFetch as unknown as typeof fetch
    });

    const res = await adapter.getCurrentMatches();
    expect(res.configured).toBe(false);
    expect(res.matches).toEqual([]);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('normalizes live India vs Sri Lanka match cleanly', () => {
    const m = normalizeCricApiMatch({
      id: 'ind-sl-001',
      name: 'India vs Sri Lanka, 1st T20I',
      matchType: 't20',
      status: 'India need 28 runs in 18 balls',
      venue: 'Wankhede Stadium, Mumbai',
      teams: ['India', 'Sri Lanka'],
      score: [{ r: 145, w: 3, o: 17, inning: 'India Inning 1' }],
      matchStarted: true,
      matchEnded: false
    });

    expect(m).not.toBeNull();
    expect(m?.simulated).toBe(false);
    expect(m?.status).toBe('live');
    expect(m?.matchType).toBe('T20');
    expect(m?.score[0].runs).toBe(145);
  });

  it('caches match list within TTL and enforces daily safety quota', async () => {
    const updates: string[] = [];
    const mockFetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        status: 'success',
        data: [
          {
            id: 'ind-sl-live',
            name: 'India vs Sri Lanka',
            matchType: 't20',
            status: 'Live',
            teams: ['India', 'Sri Lanka'],
            score: [{ r: 102, w: 2, o: 12.4, inning: 'India Inning 1' }],
            matchStarted: true,
            matchEnded: false
          }
        ]
      })
    }));

    const adapter = new CricketDataAdapter({
      apiKey: 'fake-test-key-12345',
      dailyLimit: 2,
      listCacheMs: 300000,
      detailCacheMs: 60000,
      fetchImpl: mockFetch as unknown as typeof fetch,
      onLiveUpdate: (m) => updates.push(m.id)
    });

    // First call hits upstream
    const r1 = await adapter.getCurrentMatches();
    expect(r1.cached).toBe(false);
    expect(r1.matches.length).toBe(1);
    expect(r1.quota.hitsToday).toBe(1);
    expect(updates).toEqual(['ind-sl-live']);

    // Second call serves cache (0 extra upstream hits!)
    const r2 = await adapter.getCurrentMatches();
    expect(r2.cached).toBe(true);
    expect(r2.quota.hitsToday).toBe(1);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    // Exhaust quota via match_info
    await adapter.getMatchInfo('ind-sl-live');
    expect(adapter.getQuotaInfo().hitsToday).toBe(2);

    // Third upstream call should be blocked safely by dailyLimit
    const blocked = await adapter.getMatchInfo('another-match-id');
    expect(blocked.cached).toBe(true);
    expect(blocked.message).toContain('Daily CricketData.org safety quota reached');
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });
});
