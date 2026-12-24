import { MatchSnapshot } from './types';

const SNAPSHOT_PREFIX = 'krikbuzz_offline_snapshot_v1_';

export interface CachedSnapshot {
  snapshot: MatchSnapshot;
  savedAt: string;
}

export function saveOfflineSnapshot(matchId: string, snapshot: MatchSnapshot): void {
  try {
    const payload: CachedSnapshot = {
      snapshot,
      savedAt: new Date().toISOString()
    };
    localStorage.setItem(`${SNAPSHOT_PREFIX}${matchId}`, JSON.stringify(payload));
  } catch {
    // Quota or private mode
  }
}

export function loadOfflineSnapshot(matchId: string): CachedSnapshot | null {
  try {
    const raw = localStorage.getItem(`${SNAPSHOT_PREFIX}${matchId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedSnapshot;
    if (parsed && parsed.snapshot && parsed.savedAt) return parsed;
    return null;
  } catch {
    return null;
  }
}

export function formatBallBadge(ball: {
  extraType: 'wide' | 'noball' | null;
  isWicket: boolean;
  runsBat: number;
  extrasRuns: number;
}): { label: string; kind: 'wicket' | 'six' | 'four' | 'extra' | 'dot' | 'run'; aria: string } {
  if (ball.extraType === 'wide') {
    return { label: 'Wd', kind: 'extra', aria: `Wide, ${ball.extrasRuns} extra run` };
  }
  if (ball.extraType === 'noball') {
    return {
      label: ball.runsBat > 0 ? `Nb+${ball.runsBat}` : 'Nb',
      kind: 'extra',
      aria: `No-ball plus ${ball.runsBat} runs`
    };
  }
  if (ball.isWicket) {
    return { label: 'W', kind: 'wicket', aria: 'Wicket' };
  }
  if (ball.runsBat === 6) {
    return { label: '6', kind: 'six', aria: 'Six runs' };
  }
  if (ball.runsBat === 4) {
    return { label: '4', kind: 'four', aria: 'Four runs' };
  }
  if (ball.runsBat === 0) {
    return { label: '0', kind: 'dot', aria: 'Dot ball, zero runs' };
  }
  return { label: String(ball.runsBat), kind: 'run', aria: `${ball.runsBat} run${ball.runsBat === 1 ? '' : 's'}` };
}
