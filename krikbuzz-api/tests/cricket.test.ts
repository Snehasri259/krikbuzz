import { describe, expect, it } from 'vitest';
import {
  buildInningsScorecard,
  computeAiSuggestedBucket,
  computeRunRate,
  createInitialEngineState,
  formatOvers,
  generateNextBall,
  getNextPredictableOver,
  planBallsBatch,
  scorePrediction
} from '../src/domain/cricket';
import { BallRecord, MatchRecord } from '../src/domain/types';

const sampleMatch: MatchRecord = {
  id: 'demo',
  title: 'Deccan Strikers vs Coastal Royals',
  shortTitle: 'DEC vs CST',
  venue: 'Simulated Arena',
  format: 'T20',
  status: 'live',
  simulated: true,
  teamAName: 'Deccan Strikers',
  teamAShort: 'DEC',
  teamBName: 'Coastal Royals',
  teamBShort: 'CST',
  tossText: 'DEC won toss',
  startTime: new Date(),
  summaryText: '',
  currentCycle: 1,
  currentInnings: 1,
  runs: 0,
  wickets: 0,
  legalBalls: 0,
  target: null,
  createdAt: new Date(),
  updatedAt: new Date()
};

describe('Cricket scoring & simulator domain', () => {
  it('formats overs and computes run rate using legal balls only', () => {
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(5)).toBe('0.5');
    expect(formatOvers(6)).toBe('1.0');
    expect(formatOvers(13)).toBe('2.1');
    expect(formatOvers(120)).toBe('20.0');
    expect(computeRunRate(0, 0)).toBe(0);
    expect(computeRunRate(12, 6)).toBe(12);
    expect(computeRunRate(15, 10)).toBe(9);
  });

  it('scores predictions accurately (10 exact, 3 adjacent, 0 far)', () => {
    expect(scorePrediction('0-5', 4)).toEqual({ actualBucket: '0-5', points: 10, exactHit: true });
    expect(scorePrediction('6-10', 4)).toEqual({ actualBucket: '0-5', points: 3, exactHit: false });
    expect(scorePrediction('11+', 4)).toEqual({ actualBucket: '0-5', points: 0, exactHit: false });
    expect(scorePrediction('6-10', 10)).toEqual({ actualBucket: '6-10', points: 10, exactHit: true });
    expect(scorePrediction('11+', 14)).toEqual({ actualBucket: '11+', points: 10, exactHit: true });
    expect(scorePrediction('6-10', 14)).toEqual({ actualBucket: '11+', points: 3, exactHit: false });
  });

  it('computes AI suggestion bucket from recent completed overs', () => {
    const def = computeAiSuggestedBucket([]);
    expect(def.bucket).toBe('6-10');
    expect(def.sampleOvers).toBe(0);

    const high = computeAiSuggestedBucket([12, 14, 11, 15, 13]);
    expect(high.bucket).toBe('11+');
    expect(high.sampleOvers).toBe(5);

    const low = computeAiSuggestedBucket([2, 4, 3, 5]);
    expect(low.bucket).toBe('0-5');
  });

  it('handles wides, no-balls, wickets, innings transition, target, and forever loop', () => {
    let state = createInitialEngineState(1, 123456);
    let seenWide = false;
    let seenNoBall = false;
    let seenWicket = false;
    let sawInnings2 = false;
    let sawCycle2 = false;

    for (let i = 0; i < 320; i++) {
      const ball = generateNextBall(state, 'demo', 0);
      if (ball.extraType === 'wide') {
        seenWide = true;
        expect(ball.legal).toBe(false);
        expect(ball.scoreLegalBalls).toBe(state.pendingCycleReset ? 0 : state.legalBalls);
      }
      if (ball.extraType === 'noball') {
        seenNoBall = true;
        expect(ball.legal).toBe(false);
      }
      if (ball.isWicket) {
        seenWicket = true;
      }
      if (ball.nextState.innings === 2) {
        sawInnings2 = true;
        expect(ball.nextState.target).toBeGreaterThan(0);
      }
      if (ball.nextState.cycle >= 2) {
        sawCycle2 = true;
        break;
      }
      state = ball.nextState;
    }

    expect(seenWide).toBe(true);
    expect(seenNoBall).toBe(true);
    expect(seenWicket).toBe(true);
    expect(sawInnings2).toBe(true);
    expect(sawCycle2).toBe(true);
  });

  it('plans batch of 36 deliveries and builds accurate scorecard', () => {
    const start = createInitialEngineState(1, 77777);
    const batch = planBallsBatch(start, 'demo', 36, 0);
    expect(batch.length).toBe(36);

    const ballRecords: BallRecord[] = batch.map((b, i) => ({
      id: `b-${i}`,
      matchId: 'demo',
      seq: i + 1,
      cycle: b.cycle,
      innings: b.innings,
      over: b.over,
      ballInOver: b.ballInOver,
      legal: b.legal,
      runsBat: b.runsBat,
      extrasRuns: b.extrasRuns,
      extraType: b.extraType,
      totalRuns: b.totalRuns,
      isWicket: b.isWicket,
      wicketType: b.wicketType,
      batter: b.batter,
      nonStriker: b.nonStriker,
      bowler: b.bowler,
      dismissed: b.dismissed,
      teamBatting: b.teamBatting,
      scoreRuns: b.scoreRuns,
      scoreWickets: b.scoreWickets,
      scoreLegalBalls: b.scoreLegalBalls,
      commentary: b.commentary,
      commentarySource: b.commentarySource,
      createdAt: new Date()
    }));

    const inn1 = ballRecords.filter((b) => b.innings === 1);
    const card = buildInningsScorecard(sampleMatch, inn1, 1)!;
    const expectedRuns = inn1.reduce((acc, b) => acc + b.totalRuns, 0);
    const expectedLegal = inn1.filter((b) => b.legal).length;
    const expectedBatRuns = card.batting.reduce((acc, r) => acc + r.runs, 0);
    expect(card.runs).toBe(expectedRuns);
    expect(card.legalBalls).toBe(expectedLegal);
    expect(expectedBatRuns + card.extras.total).toBe(expectedRuns);
    expect(card.runRate).toBe(computeRunRate(expectedRuns, expectedLegal));
  });

  it('opens only the next over for predictions', () => {
    const start = createInitialEngineState(1, 42);
    expect(getNextPredictableOver(start)).toEqual({
      cycle: 1,
      innings: 1,
      over: 2,
      isOpen: true
    });

    const midOver = { ...start, legalBalls: 5 };
    expect(getNextPredictableOver(midOver).over).toBe(2);

    const nextOverStarted = { ...start, legalBalls: 6 };
    expect(getNextPredictableOver(nextOverStarted).over).toBe(3);

    const lastOverInn1 = { ...start, legalBalls: 114 };
    expect(getNextPredictableOver(lastOverInn1)).toEqual({
      cycle: 1,
      innings: 2,
      over: 1,
      isOpen: true
    });
  });
});
