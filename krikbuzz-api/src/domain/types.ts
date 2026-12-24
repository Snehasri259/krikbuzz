export type Role = 'fan' | 'admin';
export type MatchStatus = 'live' | 'upcoming' | 'completed';
export type PredictionBucket = '0-5' | '6-10' | '11+';
export type ExtraType = 'wide' | 'noball' | null;
export type WicketType = 'bowled' | 'caught' | 'lbw' | 'run out' | 'stumped' | null;

export interface UserRecord {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  role: Role;
  createdAt: Date;
}

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  role: Role;
}

export interface MatchRecord {
  id: string;
  title: string;
  shortTitle: string;
  venue: string;
  format: string;
  status: MatchStatus;
  simulated: boolean;
  teamAName: string;
  teamAShort: string;
  teamBName: string;
  teamBShort: string;
  tossText: string;
  startTime: Date;
  summaryText: string;
  currentCycle: number;
  currentInnings: number;
  runs: number;
  wickets: number;
  legalBalls: number;
  target: number | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface BallRecord {
  id: string;
  matchId: string;
  seq: number;
  cycle: number;
  innings: number;
  over: number; // 1-based over number (1..20)
  ballInOver: number; // legal balls in over AFTER this ball (0..6); for extra before first legal ball it is 0
  legal: boolean;
  runsBat: number;
  extrasRuns: number;
  extraType: ExtraType;
  totalRuns: number;
  isWicket: boolean;
  wicketType: WicketType;
  batter: string;
  nonStriker: string;
  bowler: string;
  dismissed: string | null;
  teamBatting: string;
  scoreRuns: number;
  scoreWickets: number;
  scoreLegalBalls: number;
  commentary: string;
  commentarySource: string;
  createdAt: Date;
}

export interface PredictionRecord {
  id: string;
  userId: string;
  matchId: string;
  cycle: number;
  innings: number;
  over: number;
  bucket: PredictionBucket;
  actualRuns: number | null;
  actualBucket: PredictionBucket | null;
  points: number | null;
  settled: boolean;
  exactHit: boolean;
  createdAt: Date;
  settledAt: Date | null;
}

export interface ChatMessageRecord {
  id: string;
  matchId: string;
  userId: string;
  userName: string;
  userRole: Role;
  text: string;
  moderationSource: string;
  createdAt: Date;
}

export interface PlannedBallItem {
  cycle: number;
  innings: number;
  over: number;
  ballInOver: number;
  legal: boolean;
  runsBat: number;
  extrasRuns: number;
  extraType: ExtraType;
  totalRuns: number;
  isWicket: boolean;
  wicketType: WicketType;
  batter: string;
  nonStriker: string;
  bowler: string;
  dismissed: string | null;
  teamBatting: string;
  scoreRuns: number;
  scoreWickets: number;
  scoreLegalBalls: number;
  commentary: string;
  commentarySource: string;
  nextState: MatchEngineState;
  inningsEnded: boolean;
  matchEnded: boolean;
  overCompleted: boolean;
  overRuns?: number;
  summaryText: string;
}

export interface MatchEngineState {
  cycle: number;
  innings: number; // 1 or 2
  runs: number;
  wickets: number;
  legalBalls: number; // 0..120
  target: number | null;
  battingTeam: 'A' | 'B';
  strikerIndex: number;
  nonStrikerIndex: number;
  nextBatterIndex: number;
  bowlerIndex: number;
  lastBowlerIndex: number;
  lastCycleSummary: string;
  rngSeed: number;
  pendingCycleReset: boolean;
}

export interface SimulatorStateRecord {
  matchId: string;
  running: boolean;
  lastSeq: number;
  cycle: number;
  heartbeatAt: Date;
  stateJson: MatchEngineState;
  plannedJson: PlannedBallItem[];
  aiDailyDate: string;
  aiDailyCalls: number;
  updatedAt: Date;
}

export interface BattingRow {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  outText: string;
  isOut: boolean;
  onStrike?: boolean;
  atCrease?: boolean;
}

export interface BowlingRow {
  name: string;
  overs: string;
  legalBalls: number;
  runs: number;
  wickets: number;
  economy: number;
  wides: number;
  noBalls: number;
}

export interface FallOfWicket {
  wicketNumber: number;
  score: number;
  overs: string;
  batter: string;
  howOut: string;
}

export interface InningsScorecard {
  innings: number;
  teamName: string;
  teamShort: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  extras: {
    total: number;
    wides: number;
    noBalls: number;
  };
  batting: BattingRow[];
  bowling: BowlingRow[];
  fallOfWickets: FallOfWicket[];
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  points: number;
  exactHits: number;
  totalPredictions: number;
  settledPredictions: number;
}
