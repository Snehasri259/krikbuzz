import {
  BallRecord,
  BattingRow,
  BowlingRow,
  ExtraType,
  FallOfWicket,
  InningsScorecard,
  MatchEngineState,
  MatchRecord,
  PlannedBallItem,
  PredictionBucket,
  WicketType
} from './types';

export interface TeamRoster {
  name: string;
  short: string;
  batters: string[];
  bowlers: number[]; // indices into batters array (usually last 5)
}

export const DEMO_TEAM_A: TeamRoster = {
  name: 'Deccan Strikers',
  short: 'DEC',
  batters: [
    'Aarav Kulkarni',
    'Rohan Deshmukh',
    'Vikram Nair',
    'Kabir Reddy',
    'Siddharth Rao',
    'Dev Malhotra',
    'Pranav Joshi',
    'Arjun Verma',
    'Nikhil Menon',
    'Harsh Iyer',
    'Karan Shetty'
  ],
  bowlers: [6, 7, 8, 9, 10]
};

export const DEMO_TEAM_B: TeamRoster = {
  name: 'Coastal Royals',
  short: 'CST',
  batters: [
    'Ishaan Chatterjee',
    'Vivaan Mehta',
    'Aditya Pillai',
    'Rishi Banerjee',
    'Tanmay Kapoor',
    'Yash Agarwal',
    'Samarth Das',
    'Rahul Sinha',
    'Omkar Patil',
    'Manav Bhat',
    'Zaid Khan'
  ],
  bowlers: [6, 7, 8, 9, 10]
};

export const MAX_OVERS = 20;
export const MAX_LEGAL_BALLS = MAX_OVERS * 6;
export const MAX_WICKETS = 10;

export function getRosterForMatch(_matchId: string, side: 'A' | 'B'): TeamRoster {
  return side === 'A' ? DEMO_TEAM_A : DEMO_TEAM_B;
}

export function formatOvers(legalBalls: number): string {
  const safe = Math.max(0, Math.floor(legalBalls));
  const completed = Math.floor(safe / 6);
  const balls = safe % 6;
  return `${completed}.${balls}`;
}

export function computeRunRate(runs: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Number(((runs * 6) / legalBalls).toFixed(2));
}

export function bucketForRuns(runs: number): PredictionBucket {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function scorePrediction(
  picked: PredictionBucket,
  actualRuns: number
): { actualBucket: PredictionBucket; points: number; exactHit: boolean } {
  const actualBucket = bucketForRuns(actualRuns);
  if (picked === actualBucket) {
    return { actualBucket, points: 10, exactHit: true };
  }
  const order: PredictionBucket[] = ['0-5', '6-10', '11+'];
  const diff = Math.abs(order.indexOf(picked) - order.indexOf(actualBucket));
  if (diff === 1) {
    return { actualBucket, points: 3, exactHit: false };
  }
  return { actualBucket, points: 0, exactHit: false };
}

export function computeAiSuggestedBucket(completedOverRuns: number[]): {
  bucket: PredictionBucket;
  averageRuns: number;
  sampleOvers: number;
  rationale: string;
} {
  if (completedOverRuns.length === 0) {
    return {
      bucket: '6-10',
      averageRuns: 7.5,
      sampleOvers: 0,
      rationale: 'No completed overs yet; default T20 opening pace is 6–10 runs per over.'
    };
  }
  const window = completedOverRuns.slice(-5);
  const sum = window.reduce((acc, r) => acc + r, 0);
  const avg = Number((sum / window.length).toFixed(2));
  const bucket = bucketForRuns(Math.round(avg));
  return {
    bucket,
    averageRuns: avg,
    sampleOvers: window.length,
    rationale: `Based on the last ${window.length} completed over${window.length === 1 ? '' : 's'} averaging ${avg.toFixed(1)} runs/over.`
  };
}

export function createInitialEngineState(cycle = 1, seed = 421337): MatchEngineState {
  return {
    cycle,
    innings: 1,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    target: null,
    battingTeam: 'A',
    strikerIndex: 0,
    nonStrikerIndex: 1,
    nextBatterIndex: 2,
    bowlerIndex: 6,
    lastBowlerIndex: -1,
    lastCycleSummary: '',
    rngSeed: seed >>> 0,
    pendingCycleReset: false
  };
}

function nextRandom(seed: number): { value: number; nextSeed: number } {
  // Deterministic Mulberry32 PRNG step
  let t = (seed + 0x6d2b79f5) >>> 0;
  const nextSeed = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, nextSeed };
}

function pickNextBowler(
  currentIndex: number,
  lastIndex: number,
  roster: TeamRoster,
  seed: number
): { bowlerIndex: number; nextSeed: number } {
  const candidates = roster.bowlers.filter((idx) => idx !== currentIndex && idx !== lastIndex);
  const pool = candidates.length > 0 ? candidates : roster.bowlers.filter((idx) => idx !== currentIndex);
  const { value, nextSeed } = nextRandom(seed);
  const picked = pool[Math.floor(value * pool.length) % pool.length];
  return { bowlerIndex: picked, nextSeed };
}

export function getNextPredictableOver(state: MatchEngineState): {
  cycle: number;
  innings: number;
  over: number;
  isOpen: boolean;
  reason?: string;
} {
  if (state.pendingCycleReset) {
    return {
      cycle: state.cycle + 1,
      innings: 1,
      over: 1,
      isOpen: true
    };
  }
  const currentOverCompleted = Math.floor(state.legalBalls / 6);
  // Current over in progress is currentOverCompleted + 1.
  // Next over (not started yet) is currentOverCompleted + 2.
  const nextOver = currentOverCompleted + 2;
  if (nextOver <= MAX_OVERS && state.wickets < MAX_WICKETS) {
    return {
      cycle: state.cycle,
      innings: state.innings,
      over: nextOver,
      isOpen: true
    };
  }
  // If innings 1 is on its final over (20th), allow predicting innings 2 over 1
  if (state.innings === 1) {
    return {
      cycle: state.cycle,
      innings: 2,
      over: 1,
      isOpen: true
    };
  }
  return {
    cycle: state.cycle,
    innings: 2,
    over: MAX_OVERS,
    isOpen: false,
    reason: 'Final over of the match is already underway.'
  };
}

export function templateCommentary(ball: {
  batter: string;
  bowler: string;
  runsBat: number;
  extrasRuns: number;
  extraType: ExtraType;
  totalRuns: number;
  isWicket: boolean;
  wicketType: WicketType;
  over: number;
  ballInOver: number;
  legal: boolean;
}): string {
  const overLabel = `${ball.over - 1}.${ball.ballInOver}`;
  if (ball.extraType === 'wide') {
    const extraTxt = ball.extrasRuns === 1 ? '1 extra' : `${ball.extrasRuns} extras`;
    return `${overLabel} ${ball.bowler} to ${ball.batter}: WIDE! Drifts down the tramline for ${extraTxt} (${ball.totalRuns} added).`;
  }
  if (ball.extraType === 'noball') {
    const batTxt =
      ball.runsBat === 0
        ? 'dot off the bat'
        : ball.runsBat === 4
          ? 'punched for FOUR off the bat'
          : ball.runsBat === 6
            ? 'launched for SIX off the bat'
            : `${ball.runsBat} off the bat`;
    return `${overLabel} ${ball.bowler} to ${ball.batter}: NO-BALL! Oversteps — ${batTxt}, ${ball.totalRuns} total runs added.`;
  }
  if (ball.isWicket) {
    const how = ball.wicketType ?? 'out';
    return `${overLabel} ${ball.bowler} to ${ball.batter}: WICKET! ${ball.batter} is ${how}. Huge moment in the innings!`;
  }
  if (ball.runsBat === 6) {
    return `${overLabel} ${ball.bowler} to ${ball.batter}: SIX! Clean strike launched deep over the ropes for 6 runs.`;
  }
  if (ball.runsBat === 4) {
    return `${overLabel} ${ball.bowler} to ${ball.batter}: FOUR! Cracked cleanly through the gap to the fence.`;
  }
  if (ball.runsBat === 0) {
    return `${overLabel} ${ball.bowler} to ${ball.batter}: Dot ball. Tight line and no run conceded.`;
  }
  if (ball.runsBat === 1) {
    return `${overLabel} ${ball.bowler} to ${ball.batter}: Worked into space for 1 run; strike rotated.`;
  }
  if (ball.runsBat === 2) {
    return `${overLabel} ${ball.bowler} to ${ball.batter}: Driven nicely into the deep for 2 runs.`;
  }
  return `${overLabel} ${ball.bowler} to ${ball.batter}: Hustled through the infield for ${ball.runsBat} runs.`;
}

export function buildSummaryText(
  state: MatchEngineState,
  teamA: TeamRoster,
  teamB: TeamRoster
): string {
  const batting = state.battingTeam === 'A' ? teamA : teamB;
  const bowling = state.battingTeam === 'A' ? teamB : teamA;
  if (state.innings === 1) {
    return `${batting.short} ${state.runs}/${state.wickets} (${formatOvers(state.legalBalls)} ov) vs ${bowling.short}`;
  }
  const target = state.target ?? 0;
  const needed = Math.max(0, target - state.runs);
  const ballsLeft = Math.max(0, MAX_LEGAL_BALLS - state.legalBalls);
  if (state.runs >= target) {
    return `${batting.short} won by ${MAX_WICKETS - state.wickets} wickets (Target ${target})`;
  }
  if (state.wickets >= MAX_WICKETS || state.legalBalls >= MAX_LEGAL_BALLS) {
    if (state.runs === target - 1) {
      return `Match tied! Both sides finished on ${state.runs}.`;
    }
    const diff = target - 1 - state.runs;
    return `${bowling.short} won by ${diff} run${diff === 1 ? '' : 's'}`;
  }
  return `${batting.short} need ${needed} run${needed === 1 ? '' : 's'} in ${ballsLeft} ball${ballsLeft === 1 ? '' : 's'}`;
}

export function generateNextBall(
  inputState: MatchEngineState,
  matchId: string,
  currentOverRunsSoFar: number
): PlannedBallItem {
  let state: MatchEngineState = { ...inputState };
  const teamA = getRosterForMatch(matchId, 'A');
  const teamB = getRosterForMatch(matchId, 'B');

  // If the previous match finished on the last ball, roll smoothly into a brand new cycle
  if (state.pendingCycleReset) {
    state = createInitialEngineState(state.cycle + 1, state.rngSeed + 997);
    state.lastCycleSummary = inputState.lastCycleSummary;
  }

  const battingRoster = state.battingTeam === 'A' ? teamA : teamB;
  const bowlingRoster = state.battingTeam === 'A' ? teamB : teamA;

  const batter = battingRoster.batters[state.strikerIndex] ?? battingRoster.batters[0];
  const nonStriker = battingRoster.batters[state.nonStrikerIndex] ?? battingRoster.batters[1];
  const bowler = bowlingRoster.batters[state.bowlerIndex] ?? bowlingRoster.batters[6];

  const over = Math.floor(state.legalBalls / 6) + 1;

  // Draw deterministic random outcome
  const r1 = nextRandom(state.rngSeed);
  let seed = r1.nextSeed;
  const roll = r1.value;

  let legal = true;
  let extraType: ExtraType = null;
  let extrasRuns = 0;
  let runsBat = 0;
  let isWicket = false;
  let wicketType: WicketType = null;

  // Realistic T20 outcome distribution
  const deathBoost = over >= 16 ? 0.04 : 0;
  if (roll < 0.032) {
    // Wide
    legal = false;
    extraType = 'wide';
    extrasRuns = 1;
  } else if (roll < 0.048) {
    // No-ball (with possible bat runs)
    legal = false;
    extraType = 'noball';
    extrasRuns = 1;
    const rb = nextRandom(seed);
    seed = rb.nextSeed;
    runsBat = rb.value < 0.35 ? 0 : rb.value < 0.65 ? 1 : rb.value < 0.8 ? 2 : rb.value < 0.93 ? 4 : 6;
  } else if (roll < 0.105) {
    // Wicket
    isWicket = true;
    const rw = nextRandom(seed);
    seed = rw.nextSeed;
    const wTypes: WicketType[] = ['caught', 'bowled', 'lbw', 'caught', 'stumped', 'run out'];
    wicketType = wTypes[Math.floor(rw.value * wTypes.length) % wTypes.length];
  } else if (roll < 0.38 - deathBoost * 0.5) {
    runsBat = 0;
  } else if (roll < 0.67 - deathBoost * 0.5) {
    runsBat = 1;
  } else if (roll < 0.77) {
    runsBat = 2;
  } else if (roll < 0.79) {
    runsBat = 3;
  } else if (roll < 0.92 - deathBoost * 0.3) {
    runsBat = 4;
  } else {
    runsBat = 6;
  }

  const totalRuns = runsBat + extrasRuns;
  const newRuns = state.runs + totalRuns;
  const newWickets = state.wickets + (isWicket ? 1 : 0);
  const newLegalBalls = state.legalBalls + (legal ? 1 : 0);
  const ballInOver = legal ? ((state.legalBalls % 6) + 1) : (state.legalBalls % 6);
  const overCompleted = legal && newLegalBalls % 6 === 0;
  const overRunsTotal = overCompleted ? currentOverRunsSoFar + totalRuns : undefined;

  const baseBall = {
    cycle: state.cycle,
    innings: state.innings,
    over,
    ballInOver,
    legal,
    runsBat,
    extrasRuns,
    extraType,
    totalRuns,
    isWicket,
    wicketType,
    batter,
    nonStriker,
    bowler,
    dismissed: isWicket ? batter : null,
    teamBatting: battingRoster.short,
    scoreRuns: newRuns,
    scoreWickets: newWickets,
    scoreLegalBalls: newLegalBalls
  };

  const commentary = templateCommentary(baseBall);

  // Compute next engine state after this delivery
  let nextStriker = state.strikerIndex;
  let nextNonStriker = state.nonStrikerIndex;
  let nextBatter = state.nextBatterIndex;
  let nextBowler = state.bowlerIndex;
  let lastBowler = state.lastBowlerIndex;

  if (isWicket && newWickets < MAX_WICKETS) {
    nextStriker = nextBatter;
    nextBatter += 1;
  } else if (runsBat % 2 === 1) {
    // Rotate strike on odd bat runs (for wide no bat runs; noball uses runsBat)
    const tmp = nextStriker;
    nextStriker = nextNonStriker;
    nextNonStriker = tmp;
  }

  let inningsEnded = false;
  let matchEnded = false;
  let nextState: MatchEngineState;

  const chasedTarget = state.innings === 2 && state.target !== null && newRuns >= state.target;
  const allOut = newWickets >= MAX_WICKETS;
  const oversDone = newLegalBalls >= MAX_LEGAL_BALLS;

  const interimState: MatchEngineState = {
    ...state,
    runs: newRuns,
    wickets: newWickets,
    legalBalls: newLegalBalls,
    rngSeed: seed
  };
  const summaryText = buildSummaryText(interimState, teamA, teamB);

  if (chasedTarget || (state.innings === 2 && (allOut || oversDone))) {
    inningsEnded = true;
    matchEnded = true;
    nextState = {
      ...state,
      runs: newRuns,
      wickets: newWickets,
      legalBalls: newLegalBalls,
      strikerIndex: nextStriker,
      nonStrikerIndex: nextNonStriker,
      nextBatterIndex: nextBatter,
      bowlerIndex: nextBowler,
      lastBowlerIndex: lastBowler,
      rngSeed: seed,
      lastCycleSummary: summaryText,
      pendingCycleReset: true
    };
  } else if (state.innings === 1 && (allOut || oversDone)) {
    inningsEnded = true;
    const target = newRuns + 1;
    nextState = {
      cycle: state.cycle,
      innings: 2,
      runs: 0,
      wickets: 0,
      legalBalls: 0,
      target,
      battingTeam: state.battingTeam === 'A' ? 'B' : 'A',
      strikerIndex: 0,
      nonStrikerIndex: 1,
      nextBatterIndex: 2,
      bowlerIndex: 6,
      lastBowlerIndex: -1,
      lastCycleSummary: state.lastCycleSummary,
      rngSeed: seed,
      pendingCycleReset: false
    };
  } else {
    if (overCompleted) {
      // End of over: swap strike and choose a new bowler
      const tmp = nextStriker;
      nextStriker = nextNonStriker;
      nextNonStriker = tmp;
      const picked = pickNextBowler(state.bowlerIndex, state.lastBowlerIndex, bowlingRoster, seed);
      lastBowler = state.bowlerIndex;
      nextBowler = picked.bowlerIndex;
      seed = picked.nextSeed;
    }

    nextState = {
      ...state,
      runs: newRuns,
      wickets: newWickets,
      legalBalls: newLegalBalls,
      strikerIndex: nextStriker,
      nonStrikerIndex: nextNonStriker,
      nextBatterIndex: nextBatter,
      bowlerIndex: nextBowler,
      lastBowlerIndex: lastBowler,
      rngSeed: seed,
      pendingCycleReset: false
    };
  }

  return {
    ...baseBall,
    commentary,
    commentarySource: 'template',
    nextState,
    inningsEnded,
    matchEnded,
    overCompleted,
    overRuns: overRunsTotal,
    summaryText
  };
}

export function planBallsBatch(
  startState: MatchEngineState,
  matchId: string,
  count: number,
  initialOverRuns: number
): PlannedBallItem[] {
  const planned: PlannedBallItem[] = [];
  let cursor = startState;
  let overRuns = initialOverRuns;

  for (let i = 0; i < count; i++) {
    const ball = generateNextBall(cursor, matchId, overRuns);
    planned.push(ball);
    if (ball.overCompleted || ball.inningsEnded || ball.matchEnded) {
      overRuns = 0;
    } else {
      overRuns += ball.totalRuns;
    }
    cursor = ball.nextState;
  }

  return planned;
}

export function buildInningsScorecard(
  match: MatchRecord,
  inningsBalls: BallRecord[],
  inningsNumber: number,
  currentState?: MatchEngineState
): InningsScorecard | null {
  if (inningsBalls.length === 0) {
    if (currentState && currentState.innings === inningsNumber && !currentState.pendingCycleReset) {
      const side = currentState.battingTeam;
      const roster = getRosterForMatch(match.id, side);
      const striker = roster.batters[currentState.strikerIndex];
      const nonStriker = roster.batters[currentState.nonStrikerIndex];
      const bowlerRoster = getRosterForMatch(match.id, side === 'A' ? 'B' : 'A');
      const bowler = bowlerRoster.batters[currentState.bowlerIndex];
      return {
        innings: inningsNumber,
        teamName: side === 'A' ? match.teamAName : match.teamBName,
        teamShort: side === 'A' ? match.teamAShort : match.teamBShort,
        runs: 0,
        wickets: 0,
        legalBalls: 0,
        overs: '0.0',
        runRate: 0,
        extras: { total: 0, wides: 0, noBalls: 0 },
        batting: [
          { name: striker, runs: 0, balls: 0, fours: 0, sixes: 0, strikeRate: 0, outText: 'batting', isOut: false, onStrike: true, atCrease: true },
          { name: nonStriker, runs: 0, balls: 0, fours: 0, sixes: 0, strikeRate: 0, outText: 'batting', isOut: false, onStrike: false, atCrease: true }
        ],
        bowling: [
          { name: bowler, overs: '0.0', legalBalls: 0, runs: 0, wickets: 0, economy: 0, wides: 0, noBalls: 0 }
        ],
        fallOfWickets: []
      };
    }
    return null;
  }

  const ordered = [...inningsBalls].sort((a, b) => a.seq - b.seq);
  const teamShort = ordered[0].teamBatting;
  const teamName = teamShort === match.teamAShort ? match.teamAName : match.teamBName;

  const battingMap = new Map<string, BattingRow>();
  const bowlingMap = new Map<string, BowlingRow>();
  const fallOfWickets: FallOfWicket[] = [];

  let totalRuns = 0;
  let totalWickets = 0;
  let legalBalls = 0;
  let wides = 0;
  let noBalls = 0;

  const ensureBatter = (name: string): BattingRow => {
    let row = battingMap.get(name);
    if (!row) {
      row = {
        name,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        outText: 'not out',
        isOut: false
      };
      battingMap.set(name, row);
    }
    return row;
  };

  const ensureBowler = (name: string): BowlingRow => {
    let row = bowlingMap.get(name);
    if (!row) {
      row = {
        name,
        overs: '0.0',
        legalBalls: 0,
        runs: 0,
        wickets: 0,
        economy: 0,
        wides: 0,
        noBalls: 0
      };
      bowlingMap.set(name, row);
    }
    return row;
  };

  for (const ball of ordered) {
    totalRuns += ball.totalRuns;
    if (ball.legal) legalBalls += 1;
    if (ball.extraType === 'wide') wides += ball.extrasRuns;
    if (ball.extraType === 'noball') noBalls += ball.extrasRuns;

    const batRow = ensureBatter(ball.batter);
    ensureBatter(ball.nonStriker);

    if (ball.extraType !== 'wide') {
      batRow.balls += 1;
      batRow.runs += ball.runsBat;
      if (ball.runsBat === 4) batRow.fours += 1;
      if (ball.runsBat === 6) batRow.sixes += 1;
    }

    const bowlRow = ensureBowler(ball.bowler);
    bowlRow.runs += ball.totalRuns;
    if (ball.legal) bowlRow.legalBalls += 1;
    if (ball.extraType === 'wide') bowlRow.wides += 1;
    if (ball.extraType === 'noball') bowlRow.noBalls += 1;

    if (ball.isWicket) {
      totalWickets += 1;
      const dismissedName = ball.dismissed ?? ball.batter;
      const dRow = ensureBatter(dismissedName);
      dRow.isOut = true;
      dRow.outText = ball.wicketType === 'run out'
        ? 'run out'
        : `${ball.wicketType ?? 'out'} b ${ball.bowler}`;
      if (ball.wicketType !== 'run out') {
        bowlRow.wickets += 1;
      }
      fallOfWickets.push({
        wicketNumber: totalWickets,
        score: totalRuns,
        overs: formatOvers(legalBalls),
        batter: dismissedName,
        howOut: dRow.outText
      });
    }
  }

  let activeStriker: string | null = null;
  let activeNonStriker: string | null = null;
  if (currentState && currentState.innings === inningsNumber && !currentState.pendingCycleReset) {
    const roster = getRosterForMatch(match.id, currentState.battingTeam);
    activeStriker = roster.batters[currentState.strikerIndex] ?? null;
    activeNonStriker = roster.batters[currentState.nonStrikerIndex] ?? null;
    if (activeStriker) ensureBatter(activeStriker);
    if (activeNonStriker) ensureBatter(activeNonStriker);
  }

  const batting = Array.from(battingMap.values()).map((r) => ({
    ...r,
    strikeRate: r.balls > 0 ? Number(((r.runs * 100) / r.balls).toFixed(1)) : 0,
    onStrike: activeStriker === r.name && !r.isOut,
    atCrease: (activeStriker === r.name || activeNonStriker === r.name) && !r.isOut,
    outText: !r.isOut && (activeStriker === r.name || activeNonStriker === r.name) ? 'batting' : r.outText
  }));

  const bowling = Array.from(bowlingMap.values()).map((r) => ({
    ...r,
    overs: formatOvers(r.legalBalls),
    economy: r.legalBalls > 0 ? Number(((r.runs * 6) / r.legalBalls).toFixed(2)) : 0
  }));

  return {
    innings: inningsNumber,
    teamName,
    teamShort,
    runs: totalRuns,
    wickets: totalWickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate: computeRunRate(totalRuns, legalBalls),
    extras: {
      total: wides + noBalls,
      wides,
      noBalls
    },
    batting,
    bowling,
    fallOfWickets
  };
}

export function getCompletedOverRuns(balls: BallRecord[]): number[] {
  const byOver = new Map<string, { runs: number; legal: number }>();
  for (const ball of balls) {
    const key = `${ball.innings}-${ball.over}`;
    const entry = byOver.get(key) ?? { runs: 0, legal: 0 };
    entry.runs += ball.totalRuns;
    if (ball.legal) entry.legal += 1;
    byOver.set(key, entry);
  }
  const completed: number[] = [];
  for (const [, val] of byOver.entries()) {
    if (val.legal >= 6) completed.push(val.runs);
  }
  return completed;
}

export function getCurrentOverBalls(balls: BallRecord[], innings: number, legalBalls: number): BallRecord[] {
  if (balls.length === 0) return [];
  const activeOver = Math.floor(legalBalls / 6) + 1;
  return balls
    .filter((b) => b.innings === innings && b.over === activeOver)
    .sort((a, b) => a.seq - b.seq);
}
