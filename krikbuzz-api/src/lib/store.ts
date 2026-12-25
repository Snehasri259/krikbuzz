import {
  BallRecord,
  ChatMessageRecord,
  LeaderboardEntry,
  MatchEngineState,
  MatchRecord,
  MatchStatus,
  PlannedBallItem,
  PredictionBucket,
  PredictionRecord,
  Role,
  SimulatorStateRecord,
  UserRecord
} from '../domain/types';

export interface CommitBallInput {
  matchId: string;
  planned: PlannedBallItem;
  nextPlannedQueue: PlannedBallItem[];
  nextCycle: number;
  aiDailyDate?: string;
  aiDailyCalls?: number;
}

export interface CommitBallResult {
  ball: BallRecord;
  match: MatchRecord;
  simState: SimulatorStateRecord;
  settledPredictions: PredictionRecord[];
}

export interface CreatePredictionInput {
  userId: string;
  matchId: string;
  cycle: number;
  innings: number;
  over: number;
  bucket: PredictionBucket;
}

export interface AppStore {
  // Lifecycle
  init(): Promise<void>;
  close(): Promise<void>;

  // Users
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;
  createUser(data: { email: string; name: string; passwordHash: string; role: Role }): Promise<UserRecord>;
  ensureAdminUser(email: string, passwordHash: string): Promise<void>;
  listUsers(query?: string): Promise<Array<UserRecord & { predictionsCount: number; chatCount: number }>>;
  updateUserRole(id: string, role: Role): Promise<UserRecord>;
  updateUserName(id: string, name: string): Promise<UserRecord>;
  updateUserPassword(id: string, passwordHash: string): Promise<void>;

  // Matches
  listMatches(status?: MatchStatus): Promise<MatchRecord[]>;
  getMatchById(id: string): Promise<MatchRecord | null>;
  upsertMatch(match: Omit<MatchRecord, 'createdAt' | 'updatedAt'>): Promise<MatchRecord>;
  updateMatch(
    id: string,
    patch: Partial<
      Pick<
        MatchRecord,
        | 'title'
        | 'shortTitle'
        | 'venue'
        | 'format'
        | 'status'
        | 'simulated'
        | 'teamAName'
        | 'teamAShort'
        | 'teamBName'
        | 'teamBShort'
        | 'tossText'
        | 'startTime'
        | 'summaryText'
        | 'currentInnings'
        | 'target'
      >
    >
  ): Promise<MatchRecord>;
  deleteMatch(id: string): Promise<void>;
  recordManualBall(input: {
    matchId: string;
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
  }): Promise<{ ball: BallRecord; match: MatchRecord }>;

  // Balls
  getBallsSince(matchId: string, sinceSeq: number, limit?: number): Promise<BallRecord[]>;
  getCycleBalls(matchId: string, cycle: number): Promise<BallRecord[]>;
  getLatestBalls(matchId: string, limit?: number): Promise<BallRecord[]>;
  getLastBall(matchId: string): Promise<BallRecord | null>;
  getRecentKeyBalls(limit?: number): Promise<BallRecord[]>;

  // Simulator state (atomic commit with ball!)
  getSimulatorState(matchId: string): Promise<SimulatorStateRecord | null>;
  initSimulatorState(
    matchId: string,
    state: MatchEngineState,
    planned: PlannedBallItem[],
    running: boolean
  ): Promise<SimulatorStateRecord>;
  setSimulatorRunning(matchId: string, running: boolean): Promise<SimulatorStateRecord>;
  updateSimulatorPlannedQueue(
    matchId: string,
    planned: PlannedBallItem[],
    aiDailyDate: string,
    aiDailyCalls: number
  ): Promise<void>;
  touchSimulatorHeartbeat(matchId: string): Promise<void>;
  commitBallAndState(input: CommitBallInput): Promise<CommitBallResult>;

  // Predictions
  createPrediction(input: CreatePredictionInput): Promise<PredictionRecord>;
  getUserPredictionsForMatch(userId: string, matchId: string): Promise<PredictionRecord[]>;
  getAllUserPredictions(userId: string): Promise<PredictionRecord[]>;
  getLeaderboard(matchId: string, limit?: number): Promise<LeaderboardEntry[]>;
  getGlobalLeaderboard(limit?: number): Promise<LeaderboardEntry[]>;

  // Chat
  createChatMessage(data: {
    matchId: string;
    userId: string;
    userName: string;
    userRole: Role;
    text: string;
    moderationSource: string;
  }): Promise<ChatMessageRecord>;
  getRecentChatMessages(matchId: string, limit?: number): Promise<ChatMessageRecord[]>;
  listAllChatMessages(matchId?: string, limit?: number): Promise<ChatMessageRecord[]>;
  deleteChatMessage(id: string): Promise<ChatMessageRecord>;

  // Admin analytics overview
  getAdminOverviewCounts(): Promise<{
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
  }>;
}

export class StoreError extends Error {
  constructor(
    message: string,
    public readonly code: 'UNIQUE_VIOLATION' | 'NOT_FOUND' | 'CONFLICT'
  ) {
    super(message);
    this.name = 'StoreError';
  }
}
