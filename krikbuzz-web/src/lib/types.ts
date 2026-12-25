export type Role = 'fan' | 'admin';
export type MatchStatus = 'live' | 'upcoming' | 'completed';
export type PredictionBucket = '0-5' | '6-10' | '11+';

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  role: Role;
}

export interface MatchSummary {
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
  startTime: string;
  summaryText: string;
  currentCycle: number;
  currentInnings: number;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  target: number | null;
}

export interface BallEvent {
  type?: 'ball';
  matchId: string;
  seq: number;
  cycle: number;
  innings: number;
  over: number;
  ballInOver: number;
  legal: boolean;
  runsBat: number;
  extrasRuns: number;
  extraType: 'wide' | 'noball' | null;
  totalRuns: number;
  isWicket: boolean;
  wicketType: string | null;
  batter: string;
  nonStriker: string;
  bowler: string;
  dismissed: string | null;
  teamBatting: string;
  scoreRuns: number;
  scoreWickets: number;
  scoreLegalBalls: number;
  overs: string;
  runRate: number;
  commentary: string;
  commentarySource: string;
  replayed?: boolean;
  createdAt: string;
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
  extras: { total: number; wides: number; noBalls: number };
  batting: BattingRow[];
  bowling: BowlingRow[];
  fallOfWickets: FallOfWicket[];
}

export interface PredictionRecord {
  id: string;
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
  createdAt: string;
  settledAt: string | null;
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

export interface ChatMessage {
  id: string;
  matchId: string;
  userId: string;
  userName: string;
  userRole: Role;
  text: string;
  createdAt: string;
}

export interface PredictionWindow {
  cycle: number;
  innings: number;
  over: number;
  isOpen: boolean;
  reason?: string;
  aiSuggestion: {
    bucket: PredictionBucket;
    averageRuns: number;
    sampleOvers: number;
    rationale: string;
  };
}

export interface MatchSnapshot {
  match: MatchSummary;
  lastSeq: number;
  cycle: number;
  battingTeamShort: string;
  battingTeamName: string;
  score: {
    runs: number;
    wickets: number;
    legalBalls: number;
    overs: string;
    runRate: number;
    target: number | null;
    runsNeeded: number | null;
    ballsRemaining: number;
    innings: number;
  };
  currentPlayers: {
    striker: BattingRow | null;
    nonStriker: BattingRow | null;
    bowler: BowlingRow | null;
  };
  thisOver: BallEvent[];
  recentBalls: BallEvent[];
  scorecards: InningsScorecard[];
  predictionWindow: PredictionWindow;
  myPredictions: PredictionRecord[];
  leaderboard: LeaderboardEntry[];
  chat: ChatMessage[];
  connectedClients: number;
  simulatorRunning: boolean;
  lastCycleSummary: string;
  inningsSummaries?: InningsSummary[];
}

export interface InningsSummary {
  matchId: string;
  cycle: number;
  innings: number;
  teamName: string;
  teamShort: string;
  scoreText: string;
  highlights: string[];
  source: 'gemini' | 'groq' | 'template';
  createdAt: string;
}

export interface SimulatorStatus {
  matchId: string;
  running: boolean;
  activeLoop: boolean;
  lastSeq: number;
  cycle: number;
  innings: number;
  over: number;
  legalBalls: number;
  heartbeatAt: string | null;
  plannedBufferSize: number;
  connectedClients: number;
  totalConnectedClients: number;
  ai: {
    geminiConfigured: boolean;
    geminiModel: string;
    groqConfigured: boolean;
    groqModel: string;
    dailyQuota: number;
    callsToday: number;
    remainingToday: number;
  };
}

export interface AskResponse {
  answer: string;
  grounded: boolean;
  refused: boolean;
  category: string;
}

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

export interface AppNotification {
  id: string;
  kind: 'announcement' | 'wicket' | 'boundary' | 'match_start' | 'match_result';
  title: string;
  body: string;
  matchId?: string;
  createdAt: string;
}

export interface AdminOverview {
  totalMatches: number;
  liveMatches: number;
  upcomingMatches: number;
  completedMatches: number;
  totalUsers: number;
  fanCount: number;
  adminCount: number;
  totalPredictions: number;
  settledPredictions: number;
  totalChatMessages: number;
  totalBalls: number;
  connectedClients: number;
  recentChat: ChatMessage[];
}

export interface AdminUserRow {
  id: string;
  email: string;
  name: string;
  role: Role;
  createdAt: string;
  predictionsCount: number;
  chatCount: number;
}

export interface MatchFormPayload {
  id?: string;
  title: string;
  shortTitle: string;
  venue: string;
  format: 'T20' | 'ODI' | 'TEST';
  status: MatchStatus;
  simulated: boolean;
  teamAName: string;
  teamAShort: string;
  teamBName: string;
  teamBShort: string;
  tossText: string;
  summaryText: string;
  target: number | null;
}

export interface ManualScorePayload {
  innings: number;
  runsBat: number;
  extrasRuns: number;
  extraType: 'wide' | 'noball' | null;
  isWicket: boolean;
  wicketType: 'bowled' | 'caught' | 'lbw' | 'run out' | 'stumped' | null;
  batter: string;
  nonStriker: string;
  bowler: string;
  dismissed: string | null;
  teamBatting: string;
  commentary: string;
  summaryText?: string;
}
