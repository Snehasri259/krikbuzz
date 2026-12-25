import { randomUUID } from 'crypto';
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
import { scorePrediction } from '../domain/cricket';
import {
  AppStore,
  CommitBallInput,
  CommitBallResult,
  CreatePredictionInput,
  StoreError
} from './store';

/**
 * Transactional in-memory AppStore used for automated unit/contract/load tests
 * and optional local demo mode when PostgreSQL isn't reachable.
 * Enforces the EXACT same unique constraints, sorting, and atomic commit semantics as Postgres/Prisma.
 */
export class InMemoryStore implements AppStore {
  private users = new Map<string, UserRecord>();
  private usersByEmail = new Map<string, string>();
  private matches = new Map<string, MatchRecord>();
  private ballsByMatch = new Map<string, BallRecord[]>();
  private predictions = new Map<string, PredictionRecord>();
  private predUniqueIndex = new Set<string>();
  private chatByMatch = new Map<string, ChatMessageRecord[]>();
  private simulators = new Map<string, SimulatorStateRecord>();

  async init(): Promise<void> {}
  async close(): Promise<void> {}

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const id = this.usersByEmail.get(email.toLowerCase());
    return id ? this.users.get(id) ?? null : null;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    return this.users.get(id) ?? null;
  }

  async createUser(data: {
    email: string;
    name: string;
    passwordHash: string;
    role: Role;
  }): Promise<UserRecord> {
    const key = data.email.toLowerCase();
    if (this.usersByEmail.has(key)) {
      throw new StoreError('Email already registered.', 'UNIQUE_VIOLATION');
    }
    const user: UserRecord = {
      id: randomUUID(),
      email: key,
      name: data.name,
      passwordHash: data.passwordHash,
      role: data.role,
      createdAt: new Date()
    };
    this.users.set(user.id, user);
    this.usersByEmail.set(key, user.id);
    return { ...user };
  }

  async ensureAdminUser(email: string, passwordHash: string): Promise<void> {
    const key = email.toLowerCase();
    const existingId = this.usersByEmail.get(key);
    if (existingId) {
      const existing = this.users.get(existingId);
      if (existing) {
        existing.role = 'admin';
      }
      return;
    }
    await this.createUser({
      email: key,
      name: 'Krikbuzz Admin',
      passwordHash,
      role: 'admin'
    });
  }

  async listUsers(query?: string): Promise<Array<UserRecord & { predictionsCount: number; chatCount: number }>> {
    const q = query?.trim().toLowerCase();
    return Array.from(this.users.values())
      .filter((u) => !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 200)
      .map((u) => {
        let predictionsCount = 0;
        for (const p of this.predictions.values()) {
          if (p.userId === u.id) predictionsCount += 1;
        }
        let chatCount = 0;
        for (const list of this.chatByMatch.values()) {
          for (const c of list) {
            if (c.userId === u.id) chatCount += 1;
          }
        }
        return { ...u, predictionsCount, chatCount };
      });
  }

  async updateUserRole(id: string, role: Role): Promise<UserRecord> {
    const user = this.users.get(id);
    if (!user) throw new StoreError('User not found.', 'NOT_FOUND');
    user.role = role;
    return { ...user };
  }

  async updateUserName(id: string, name: string): Promise<UserRecord> {
    const user = this.users.get(id);
    if (!user) throw new StoreError('User not found.', 'NOT_FOUND');
    user.name = name;
    return { ...user };
  }

  async updateUserPassword(id: string, passwordHash: string): Promise<void> {
    const user = this.users.get(id);
    if (!user) throw new StoreError('User not found.', 'NOT_FOUND');
    user.passwordHash = passwordHash;
  }

  async listMatches(status?: MatchStatus): Promise<MatchRecord[]> {
    const all = Array.from(this.matches.values());
    const filtered = status ? all.filter((m) => m.status === status) : all;
    const rank = (s: MatchStatus) => (s === 'live' ? 0 : s === 'upcoming' ? 1 : 2);
    return filtered
      .sort((a, b) => rank(a.status) - rank(b.status) || a.startTime.getTime() - b.startTime.getTime())
      .map((m) => ({ ...m }));
  }

  async getMatchById(id: string): Promise<MatchRecord | null> {
    const m = this.matches.get(id);
    return m ? { ...m } : null;
  }

  async upsertMatch(match: Omit<MatchRecord, 'createdAt' | 'updatedAt'>): Promise<MatchRecord> {
    const existing = this.matches.get(match.id);
    const now = new Date();
    const saved: MatchRecord = {
      ...match,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now
    };
    this.matches.set(saved.id, saved);
    if (!this.ballsByMatch.has(saved.id)) this.ballsByMatch.set(saved.id, []);
    if (!this.chatByMatch.has(saved.id)) this.chatByMatch.set(saved.id, []);
    return { ...saved };
  }

  async updateMatch(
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
  ): Promise<MatchRecord> {
    const match = this.matches.get(id);
    if (!match) throw new StoreError('Match not found.', 'NOT_FOUND');
    Object.assign(match, patch);
    match.updatedAt = new Date();
    return { ...match };
  }

  async deleteMatch(id: string): Promise<void> {
    if (!this.matches.has(id)) throw new StoreError('Match not found.', 'NOT_FOUND');
    this.matches.delete(id);
    this.ballsByMatch.delete(id);
    this.chatByMatch.delete(id);
    this.simulators.delete(id);
  }

  async recordManualBall(input: {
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
  }): Promise<{ ball: BallRecord; match: MatchRecord }> {
    const match = this.matches.get(input.matchId);
    if (!match) throw new StoreError('Match not found.', 'NOT_FOUND');
    const list = this.ballsByMatch.get(input.matchId) ?? [];
    const sim = this.simulators.get(input.matchId);
    const lastSeq = list.length > 0 ? list[list.length - 1].seq : 0;
    const nextSeq = Math.max(sim?.lastSeq ?? 0, lastSeq) + 1;
    const legal = input.extraType !== 'wide' && input.extraType !== 'noball';
    const totalRuns = input.runsBat + input.extrasRuns;
    const over = Math.floor(match.legalBalls / 6) + 1;
    const ballInOver = legal ? (match.legalBalls % 6) + 1 : match.legalBalls % 6;
    const nextRuns = match.runs + totalRuns;
    const nextWickets = Math.min(10, match.wickets + (input.isWicket ? 1 : 0));
    const nextLegalBalls = match.legalBalls + (legal ? 1 : 0);
    const now = new Date();

    const ball: BallRecord = {
      id: randomUUID(),
      matchId: input.matchId,
      seq: nextSeq,
      cycle: match.currentCycle,
      innings: input.innings,
      over,
      ballInOver,
      legal,
      runsBat: input.runsBat,
      extrasRuns: input.extrasRuns,
      extraType: input.extraType,
      totalRuns,
      isWicket: input.isWicket,
      wicketType: input.isWicket ? input.wicketType : null,
      batter: input.batter,
      nonStriker: input.nonStriker,
      bowler: input.bowler,
      dismissed: input.isWicket ? (input.dismissed ?? input.batter) : null,
      teamBatting: input.teamBatting,
      scoreRuns: nextRuns,
      scoreWickets: nextWickets,
      scoreLegalBalls: nextLegalBalls,
      commentary: input.commentary,
      commentarySource: 'admin',
      createdAt: now
    };
    list.push(ball);
    this.ballsByMatch.set(input.matchId, list);

    if (match.status === 'upcoming') match.status = 'live';
    match.currentInnings = input.innings;
    match.runs = nextRuns;
    match.wickets = nextWickets;
    match.legalBalls = nextLegalBalls;
    match.summaryText = input.summaryText ?? `${input.teamBatting} ${nextRuns}/${nextWickets}`;
    match.updatedAt = now;
    if (sim) {
      sim.lastSeq = nextSeq;
      sim.heartbeatAt = now;
    }
    return { ball: { ...ball }, match: { ...match } };
  }

  async getRecentKeyBalls(limit = 20): Promise<BallRecord[]> {
    const all: BallRecord[] = [];
    for (const list of this.ballsByMatch.values()) {
      for (const b of list) {
        if (b.isWicket || b.runsBat >= 4) all.push(b);
      }
    }
    return all
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit)
      .map((b) => ({ ...b }));
  }

  async getBallsSince(matchId: string, sinceSeq: number, limit = 500): Promise<BallRecord[]> {
    const list = this.ballsByMatch.get(matchId) ?? [];
    return list
      .filter((b) => b.seq > sinceSeq)
      .sort((a, b) => a.seq - b.seq)
      .slice(0, limit)
      .map((b) => ({ ...b }));
  }

  async getCycleBalls(matchId: string, cycle: number): Promise<BallRecord[]> {
    const list = this.ballsByMatch.get(matchId) ?? [];
    return list
      .filter((b) => b.cycle === cycle)
      .sort((a, b) => a.seq - b.seq)
      .map((b) => ({ ...b }));
  }

  async getLatestBalls(matchId: string, limit = 50): Promise<BallRecord[]> {
    const list = this.ballsByMatch.get(matchId) ?? [];
    return list
      .slice()
      .sort((a, b) => b.seq - a.seq)
      .slice(0, limit)
      .reverse()
      .map((b) => ({ ...b }));
  }

  async getLastBall(matchId: string): Promise<BallRecord | null> {
    const list = this.ballsByMatch.get(matchId) ?? [];
    if (list.length === 0) return null;
    return { ...list[list.length - 1] };
  }

  async getSimulatorState(matchId: string): Promise<SimulatorStateRecord | null> {
    const sim = this.simulators.get(matchId);
    if (!sim) return null;
    return {
      ...sim,
      stateJson: structuredClone(sim.stateJson),
      plannedJson: structuredClone(sim.plannedJson)
    };
  }

  async initSimulatorState(
    matchId: string,
    state: MatchEngineState,
    planned: PlannedBallItem[],
    running: boolean
  ): Promise<SimulatorStateRecord> {
    const existing = this.simulators.get(matchId);
    if (existing) {
      return this.getSimulatorState(matchId) as Promise<SimulatorStateRecord>;
    }
    const now = new Date();
    const record: SimulatorStateRecord = {
      matchId,
      running,
      lastSeq: 0,
      cycle: state.cycle,
      heartbeatAt: now,
      stateJson: structuredClone(state),
      plannedJson: structuredClone(planned),
      aiDailyDate: '',
      aiDailyCalls: 0,
      updatedAt: now
    };
    this.simulators.set(matchId, record);
    return this.getSimulatorState(matchId) as Promise<SimulatorStateRecord>;
  }

  async setSimulatorRunning(matchId: string, running: boolean): Promise<SimulatorStateRecord> {
    const sim = this.simulators.get(matchId);
    if (!sim) throw new StoreError('Simulator state not found.', 'NOT_FOUND');
    sim.running = running;
    sim.heartbeatAt = new Date();
    sim.updatedAt = new Date();
    return this.getSimulatorState(matchId) as Promise<SimulatorStateRecord>;
  }

  async updateSimulatorPlannedQueue(
    matchId: string,
    planned: PlannedBallItem[],
    aiDailyDate: string,
    aiDailyCalls: number
  ): Promise<void> {
    const sim = this.simulators.get(matchId);
    if (!sim) return;
    sim.plannedJson = structuredClone(planned);
    sim.aiDailyDate = aiDailyDate;
    sim.aiDailyCalls = aiDailyCalls;
    sim.updatedAt = new Date();
  }

  async touchSimulatorHeartbeat(matchId: string): Promise<void> {
    const sim = this.simulators.get(matchId);
    if (!sim) return;
    sim.heartbeatAt = new Date();
    sim.updatedAt = new Date();
  }

  async commitBallAndState(input: CommitBallInput): Promise<CommitBallResult> {
    const sim = this.simulators.get(input.matchId);
    const match = this.matches.get(input.matchId);
    if (!sim || !match) {
      throw new StoreError('Match or simulator state not found.', 'NOT_FOUND');
    }

    const now = new Date();
    const nextSeq = sim.lastSeq + 1;
    const p = input.planned;

    const ball: BallRecord = {
      id: randomUUID(),
      matchId: input.matchId,
      seq: nextSeq,
      cycle: p.cycle,
      innings: p.innings,
      over: p.over,
      ballInOver: p.ballInOver,
      legal: p.legal,
      runsBat: p.runsBat,
      extrasRuns: p.extrasRuns,
      extraType: p.extraType,
      totalRuns: p.totalRuns,
      isWicket: p.isWicket,
      wicketType: p.wicketType,
      batter: p.batter,
      nonStriker: p.nonStriker,
      bowler: p.bowler,
      dismissed: p.dismissed,
      teamBatting: p.teamBatting,
      scoreRuns: p.scoreRuns,
      scoreWickets: p.scoreWickets,
      scoreLegalBalls: p.scoreLegalBalls,
      commentary: p.commentary,
      commentarySource: p.commentarySource,
      createdAt: now
    };

    const list = this.ballsByMatch.get(input.matchId) ?? [];
    list.push(ball);
    this.ballsByMatch.set(input.matchId, list);

    // Update match summary
    match.currentCycle = p.nextState.cycle;
    match.currentInnings = p.nextState.pendingCycleReset ? p.innings : p.nextState.innings;
    match.runs = p.scoreRuns;
    match.wickets = p.scoreWickets;
    match.legalBalls = p.scoreLegalBalls;
    match.target = p.nextState.target;
    match.summaryText = p.summaryText;
    match.updatedAt = now;

    // Update simulator state atomically
    sim.lastSeq = nextSeq;
    sim.cycle = input.nextCycle;
    sim.heartbeatAt = now;
    sim.stateJson = structuredClone(p.nextState);
    sim.plannedJson = structuredClone(input.nextPlannedQueue);
    if (input.aiDailyDate !== undefined) sim.aiDailyDate = input.aiDailyDate;
    if (input.aiDailyCalls !== undefined) sim.aiDailyCalls = input.aiDailyCalls;
    sim.updatedAt = now;

    // Settle predictions if this ball completed an over
    const settledPredictions: PredictionRecord[] = [];
    if (p.overCompleted) {
      const overRuns = list
        .filter((b) => b.cycle === p.cycle && b.innings === p.innings && b.over === p.over)
        .reduce((acc, b) => acc + b.totalRuns, 0);

      for (const pred of this.predictions.values()) {
        if (
          !pred.settled &&
          pred.matchId === input.matchId &&
          pred.cycle === p.cycle &&
          pred.innings === p.innings &&
          pred.over === p.over
        ) {
          const result = scorePrediction(pred.bucket, overRuns);
          pred.actualRuns = overRuns;
          pred.actualBucket = result.actualBucket;
          pred.points = result.points;
          pred.exactHit = result.exactHit;
          pred.settled = true;
          pred.settledAt = now;
          settledPredictions.push({ ...pred });
        }
      }
    }

    return {
      ball: { ...ball },
      match: { ...match },
      simState: (await this.getSimulatorState(input.matchId)) as SimulatorStateRecord,
      settledPredictions
    };
  }

  async createPrediction(input: CreatePredictionInput): Promise<PredictionRecord> {
    const key = `${input.userId}|${input.matchId}|${input.cycle}|${input.innings}|${input.over}`;
    if (this.predUniqueIndex.has(key)) {
      throw new StoreError('You have already submitted a prediction for this over.', 'UNIQUE_VIOLATION');
    }
    const pred: PredictionRecord = {
      id: randomUUID(),
      userId: input.userId,
      matchId: input.matchId,
      cycle: input.cycle,
      innings: input.innings,
      over: input.over,
      bucket: input.bucket,
      actualRuns: null,
      actualBucket: null,
      points: null,
      settled: false,
      exactHit: false,
      createdAt: new Date(),
      settledAt: null
    };
    this.predictions.set(pred.id, pred);
    this.predUniqueIndex.add(key);
    return { ...pred };
  }

  async getUserPredictionsForMatch(userId: string, matchId: string): Promise<PredictionRecord[]> {
    return Array.from(this.predictions.values())
      .filter((p) => p.userId === userId && p.matchId === matchId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((p) => ({ ...p }));
  }

  async getAllUserPredictions(userId: string): Promise<PredictionRecord[]> {
    return Array.from(this.predictions.values())
      .filter((p) => p.userId === userId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((p) => ({ ...p }));
  }

  async getLeaderboard(matchId: string, limit = 50): Promise<LeaderboardEntry[]> {
    const agg = new Map<
      string,
      { userId: string; name: string; points: number; exactHits: number; total: number; settled: number }
    >();

    for (const pred of this.predictions.values()) {
      if (pred.matchId !== matchId) continue;
      const user = this.users.get(pred.userId);
      if (!user) continue;
      const row = agg.get(user.id) ?? {
        userId: user.id,
        name: user.name,
        points: 0,
        exactHits: 0,
        total: 0,
        settled: 0
      };
      row.total += 1;
      if (pred.settled) {
        row.settled += 1;
        row.points += pred.points ?? 0;
        if (pred.exactHit) row.exactHits += 1;
      }
      agg.set(user.id, row);
    }

    const sorted = Array.from(agg.values()).sort(
      (a, b) =>
        b.points - a.points ||
        b.exactHits - a.exactHits ||
        a.userId.localeCompare(b.userId)
    );

    return sorted.slice(0, limit).map((row, idx) => ({
      rank: idx + 1,
      userId: row.userId,
      name: row.name,
      points: row.points,
      exactHits: row.exactHits,
      totalPredictions: row.total,
      settledPredictions: row.settled
    }));
  }

  async createChatMessage(data: {
    matchId: string;
    userId: string;
    userName: string;
    userRole: Role;
    text: string;
    moderationSource: string;
  }): Promise<ChatMessageRecord> {
    const msg: ChatMessageRecord = {
      id: randomUUID(),
      ...data,
      createdAt: new Date()
    };
    const list = this.chatByMatch.get(data.matchId) ?? [];
    list.push(msg);
    if (list.length > 200) list.splice(0, list.length - 200);
    this.chatByMatch.set(data.matchId, list);
    return { ...msg };
  }

  async getRecentChatMessages(matchId: string, limit = 50): Promise<ChatMessageRecord[]> {
    const list = this.chatByMatch.get(matchId) ?? [];
    return list.slice(-limit).map((m) => ({ ...m }));
  }

  async listAllChatMessages(matchId?: string, limit = 100): Promise<ChatMessageRecord[]> {
    const all: ChatMessageRecord[] = [];
    for (const [mId, list] of this.chatByMatch.entries()) {
      if (matchId && mId !== matchId) continue;
      for (const msg of list) all.push(msg);
    }
    return all
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit)
      .map((m) => ({ ...m }));
  }

  async deleteChatMessage(id: string): Promise<ChatMessageRecord> {
    for (const [mId, list] of this.chatByMatch.entries()) {
      const idx = list.findIndex((m) => m.id === id);
      if (idx !== -1) {
        const [removed] = list.splice(idx, 1);
        this.chatByMatch.set(mId, list);
        return { ...removed };
      }
    }
    throw new StoreError('Chat message not found.', 'NOT_FOUND');
  }

  async getGlobalLeaderboard(limit = 50): Promise<LeaderboardEntry[]> {
    const agg = new Map<
      string,
      { userId: string; name: string; points: number; exactHits: number; total: number; settled: number }
    >();
    for (const pred of this.predictions.values()) {
      const user = this.users.get(pred.userId);
      if (!user) continue;
      const row = agg.get(user.id) ?? {
        userId: user.id,
        name: user.name,
        points: 0,
        exactHits: 0,
        total: 0,
        settled: 0
      };
      row.total += 1;
      if (pred.settled) {
        row.settled += 1;
        row.points += pred.points ?? 0;
        if (pred.exactHit) row.exactHits += 1;
      }
      agg.set(user.id, row);
    }
    return Array.from(agg.values())
      .sort(
        (a, b) =>
          b.points - a.points ||
          b.exactHits - a.exactHits ||
          a.userId.localeCompare(b.userId)
      )
      .slice(0, limit)
      .map((row, idx) => ({
        rank: idx + 1,
        userId: row.userId,
        name: row.name,
        points: row.points,
        exactHits: row.exactHits,
        totalPredictions: row.total,
        settledPredictions: row.settled
      }));
  }

  async getAdminOverviewCounts() {
    const allMatches = Array.from(this.matches.values());
    const allUsers = Array.from(this.users.values());
    const allPreds = Array.from(this.predictions.values());
    let totalChatMessages = 0;
    for (const list of this.chatByMatch.values()) totalChatMessages += list.length;
    let totalBalls = 0;
    for (const list of this.ballsByMatch.values()) totalBalls += list.length;

    return {
      totalMatches: allMatches.length,
      liveMatches: allMatches.filter((m) => m.status === 'live').length,
      upcomingMatches: allMatches.filter((m) => m.status === 'upcoming').length,
      completedMatches: allMatches.filter((m) => m.status === 'completed').length,
      totalUsers: allUsers.length,
      fanCount: allUsers.filter((u) => u.role === 'fan').length,
      adminCount: allUsers.filter((u) => u.role === 'admin').length,
      totalPredictions: allPreds.length,
      settledPredictions: allPreds.filter((p) => p.settled).length,
      totalChatMessages,
      totalBalls
    };
  }
}
