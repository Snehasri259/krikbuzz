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

  // Matches
  listMatches(status?: MatchStatus): Promise<MatchRecord[]>;
  getMatchById(id: string): Promise<MatchRecord | null>;
  upsertMatch(match: Omit<MatchRecord, 'createdAt' | 'updatedAt'>): Promise<MatchRecord>;

  // Balls
  getBallsSince(matchId: string, sinceSeq: number, limit?: number): Promise<BallRecord[]>;
  getCycleBalls(matchId: string, cycle: number): Promise<BallRecord[]>;
  getLatestBalls(matchId: string, limit?: number): Promise<BallRecord[]>;
  getLastBall(matchId: string): Promise<BallRecord | null>;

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
