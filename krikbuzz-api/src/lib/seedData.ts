import { MatchRecord } from '../domain/types';
import { AppStore } from './store';
import { createInitialEngineState, planBallsBatch } from '../domain/cricket';

export function buildSeedMatches(now = new Date()): Array<Omit<MatchRecord, 'createdAt' | 'updatedAt'>> {
  const hour = 3600 * 1000;
  return [
    {
      id: 'demo',
      title: 'Deccan Strikers vs Coastal Royals',
      shortTitle: 'DEC vs CST',
      venue: 'Simulated Arena, Hyderabad',
      format: 'T20',
      status: 'live',
      simulated: true,
      teamAName: 'Deccan Strikers',
      teamAShort: 'DEC',
      teamBName: 'Coastal Royals',
      teamBShort: 'CST',
      tossText: 'Deccan Strikers won the toss and elected to bat (Simulated)',
      startTime: new Date(now.getTime() - 15 * 60 * 1000),
      summaryText: 'DEC 0/0 (0.0 ov) vs CST',
      currentCycle: 1,
      currentInnings: 1,
      runs: 0,
      wickets: 0,
      legalBalls: 0,
      target: null
    },
    {
      id: 'sim-upcoming-1',
      title: 'Northern Mavericks vs Western Blazers',
      shortTitle: 'NMV vs WBL',
      venue: 'Simulated Dome, Bengaluru',
      format: 'T20',
      status: 'upcoming',
      simulated: true,
      teamAName: 'Northern Mavericks',
      teamAShort: 'NMV',
      teamBName: 'Western Blazers',
      teamBShort: 'WBL',
      tossText: 'Toss 30 mins before start (Simulated fixture)',
      startTime: new Date(now.getTime() + 4 * hour),
      summaryText: 'Starts soon • Simulated fixture',
      currentCycle: 1,
      currentInnings: 1,
      runs: 0,
      wickets: 0,
      legalBalls: 0,
      target: null
    },
    {
      id: 'sim-upcoming-2',
      title: 'Eastern Titans vs Central Falcons',
      shortTitle: 'ETN vs CFL',
      venue: 'Simulated Oval, Kolkata',
      format: 'T20',
      status: 'upcoming',
      simulated: true,
      teamAName: 'Eastern Titans',
      teamAShort: 'ETN',
      teamBName: 'Central Falcons',
      teamBShort: 'CFL',
      tossText: 'Toss 30 mins before start (Simulated fixture)',
      startTime: new Date(now.getTime() + 26 * hour),
      summaryText: 'Tomorrow • Simulated fixture',
      currentCycle: 1,
      currentInnings: 1,
      runs: 0,
      wickets: 0,
      legalBalls: 0,
      target: null
    },
    {
      id: 'sim-completed-1',
      title: 'Metro Knights vs Harbor Sharks',
      shortTitle: 'MTK vs HBK',
      venue: 'Simulated Stadium, Mumbai',
      format: 'T20',
      status: 'completed',
      simulated: true,
      teamAName: 'Metro Knights',
      teamAShort: 'MTK',
      teamBName: 'Harbor Sharks',
      teamBShort: 'HBK',
      tossText: 'Harbor Sharks elected to field (Simulated result)',
      startTime: new Date(now.getTime() - 28 * hour),
      summaryText: 'MTK won by 14 runs (Simulated result)',
      currentCycle: 1,
      currentInnings: 2,
      runs: 158,
      wickets: 8,
      legalBalls: 120,
      target: 173
    }
  ];
}

export async function seedMatchesAndSimulator(
  store: AppStore,
  runningDefault: boolean
): Promise<void> {
  const matches = buildSeedMatches();
  for (const m of matches) {
    await store.upsertMatch(m);
  }

  const existingSim = await store.getSimulatorState('demo');
  if (!existingSim) {
    const initialState = createInitialEngineState(1, 20261224);
    const initialQueue = planBallsBatch(initialState, 'demo', 40, 0);
    await store.initSimulatorState('demo', initialState, initialQueue, runningDefault);
  }
}
