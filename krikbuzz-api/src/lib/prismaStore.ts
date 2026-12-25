import { Prisma, PrismaClient } from '@prisma/client';
import {
  BallRecord,
  ChatMessageRecord,
  ExtraType,
  LeaderboardEntry,
  MatchEngineState,
  MatchRecord,
  MatchStatus,
  PlannedBallItem,
  PredictionBucket,
  PredictionRecord,
  Role,
  SimulatorStateRecord,
  UserRecord,
  WicketType
} from '../domain/types';
import { scorePrediction } from '../domain/cricket';
import {
  AppStore,
  CommitBallInput,
  CommitBallResult,
  CreatePredictionInput,
  StoreError
} from './store';

function toBallRecord(row: {
  id: string;
  matchId: string;
  seq: number;
  cycle: number;
  innings: number;
  over: number;
  ballInOver: number;
  legal: boolean;
  runsBat: number;
  extrasRuns: number;
  extraType: string | null;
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
  commentary: string;
  commentarySource: string;
  createdAt: Date;
}): BallRecord {
  return {
    ...row,
    extraType: (row.extraType as ExtraType) ?? null,
    wicketType: (row.wicketType as WicketType) ?? null
  };
}

function toPredictionRecord(row: {
  id: string;
  userId: string;
  matchId: string;
  cycle: number;
  innings: number;
  over: number;
  bucket: string;
  actualRuns: number | null;
  actualBucket: string | null;
  points: number | null;
  settled: boolean;
  exactHit: boolean;
  createdAt: Date;
  settledAt: Date | null;
}): PredictionRecord {
  return {
    ...row,
    bucket: row.bucket as PredictionBucket,
    actualBucket: (row.actualBucket as PredictionBucket | null) ?? null
  };
}

function toSimRecord(row: {
  matchId: string;
  running: boolean;
  lastSeq: number;
  cycle: number;
  heartbeatAt: Date;
  stateJson: Prisma.JsonValue;
  plannedJson: Prisma.JsonValue;
  aiDailyDate: string;
  aiDailyCalls: number;
  updatedAt: Date;
}): SimulatorStateRecord {
  return {
    ...row,
    stateJson: row.stateJson as unknown as MatchEngineState,
    plannedJson: row.plannedJson as unknown as PlannedBallItem[]
  };
}

export class PrismaStore implements AppStore {
  public readonly prisma: PrismaClient;

  constructor(databaseUrl?: string) {
    this.prisma = new PrismaClient(
      databaseUrl ? { datasources: { db: { url: databaseUrl } } } : undefined
    );
  }

  async init(): Promise<void> {
    await this.prisma.$connect();
  }

  async close(): Promise<void> {
    await this.prisma.$disconnect();
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const user = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    return user ? { ...user, role: user.role as Role } : null;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    return user ? { ...user, role: user.role as Role } : null;
  }

  async createUser(data: {
    email: string;
    name: string;
    passwordHash: string;
    role: Role;
  }): Promise<UserRecord> {
    try {
      const user = await this.prisma.user.create({
        data: {
          email: data.email.toLowerCase(),
          name: data.name,
          passwordHash: data.passwordHash,
          role: data.role
        }
      });
      return { ...user, role: user.role as Role };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new StoreError('Email already registered.', 'UNIQUE_VIOLATION');
      }
      throw err;
    }
  }

  async ensureAdminUser(email: string, passwordHash: string): Promise<void> {
    const normalized = email.toLowerCase();
    await this.prisma.user.upsert({
      where: { email: normalized },
      update: { role: 'admin' },
      create: {
        email: normalized,
        name: 'Krikbuzz Admin',
        passwordHash,
        role: 'admin'
      }
    });
  }

  async listUsers(query?: string): Promise<Array<UserRecord & { predictionsCount: number; chatCount: number }>> {
    const q = query?.trim();
    const rows = await this.prisma.user.findMany({
      where: q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { email: { contains: q, mode: 'insensitive' } }
            ]
          }
        : undefined,
      include: {
        _count: { select: { predictions: true, chatMessages: true } }
      },
      orderBy: { createdAt: 'desc' },
      take: 200
    });
    return rows.map((r) => ({
      id: r.id,
      email: r.email,
      name: r.name,
      passwordHash: r.passwordHash,
      role: r.role as Role,
      createdAt: r.createdAt,
      predictionsCount: r._count.predictions,
      chatCount: r._count.chatMessages
    }));
  }

  async updateUserRole(id: string, role: Role): Promise<UserRecord> {
    try {
      const updated = await this.prisma.user.update({
        where: { id },
        data: { role }
      });
      return { ...updated, role: updated.role as Role };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
        throw new StoreError('User not found.', 'NOT_FOUND');
      }
      throw err;
    }
  }

  async updateUserName(id: string, name: string): Promise<UserRecord> {
    try {
      const updated = await this.prisma.user.update({
        where: { id },
        data: { name }
      });
      return { ...updated, role: updated.role as Role };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
        throw new StoreError('User not found.', 'NOT_FOUND');
      }
      throw err;
    }
  }

  async updateUserPassword(id: string, passwordHash: string): Promise<void> {
    try {
      await this.prisma.user.update({
        where: { id },
        data: { passwordHash }
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
        throw new StoreError('User not found.', 'NOT_FOUND');
      }
      throw err;
    }
  }

  async listMatches(status?: MatchStatus): Promise<MatchRecord[]> {
    const rows = await this.prisma.match.findMany({
      where: status ? { status } : undefined,
      orderBy: [{ startTime: 'asc' }]
    });
    const rank = (s: MatchStatus) => (s === 'live' ? 0 : s === 'upcoming' ? 1 : 2);
    return rows
      .map((r) => ({ ...r, status: r.status as MatchStatus }))
      .sort((a, b) => rank(a.status) - rank(b.status) || a.startTime.getTime() - b.startTime.getTime());
  }

  async getMatchById(id: string): Promise<MatchRecord | null> {
    const row = await this.prisma.match.findUnique({ where: { id } });
    return row ? { ...row, status: row.status as MatchStatus } : null;
  }

  async upsertMatch(match: Omit<MatchRecord, 'createdAt' | 'updatedAt'>): Promise<MatchRecord> {
    const existing = await this.prisma.match.findUnique({ where: { id: match.id } });
    if (existing) {
      return { ...existing, status: existing.status as MatchStatus };
    }
    const created = await this.prisma.match.create({
      data: {
        id: match.id,
        title: match.title,
        shortTitle: match.shortTitle,
        venue: match.venue,
        format: match.format,
        status: match.status,
        simulated: match.simulated,
        teamAName: match.teamAName,
        teamAShort: match.teamAShort,
        teamBName: match.teamBName,
        teamBShort: match.teamBShort,
        tossText: match.tossText,
        startTime: match.startTime,
        summaryText: match.summaryText,
        currentCycle: match.currentCycle,
        currentInnings: match.currentInnings,
        runs: match.runs,
        wickets: match.wickets,
        legalBalls: match.legalBalls,
        target: match.target
      }
    });
    return { ...created, status: created.status as MatchStatus };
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
    try {
      const updated = await this.prisma.match.update({
        where: { id },
        data: patch
      });
      return { ...updated, status: updated.status as MatchStatus };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
        throw new StoreError('Match not found.', 'NOT_FOUND');
      }
      throw err;
    }
  }

  async deleteMatch(id: string): Promise<void> {
    try {
      await this.prisma.match.delete({ where: { id } });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
        throw new StoreError('Match not found.', 'NOT_FOUND');
      }
      throw err;
    }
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
    const now = new Date();
    const legal = input.extraType !== 'wide' && input.extraType !== 'noball';
    const totalRuns = input.runsBat + input.extrasRuns;

    return this.prisma.$transaction(async (tx) => {
      const match = await tx.match.findUnique({ where: { id: input.matchId } });
      if (!match) throw new StoreError('Match not found.', 'NOT_FOUND');

      const lastBall = await tx.ball.findFirst({
        where: { matchId: input.matchId },
        orderBy: { seq: 'desc' }
      });
      const sim = await tx.simulatorState.findUnique({ where: { matchId: input.matchId } });
      const nextSeq = Math.max(sim?.lastSeq ?? 0, lastBall?.seq ?? 0) + 1;

      const over = Math.floor(match.legalBalls / 6) + 1;
      const ballInOver = legal ? (match.legalBalls % 6) + 1 : match.legalBalls % 6;
      const nextRuns = match.runs + totalRuns;
      const nextWickets = Math.min(10, match.wickets + (input.isWicket ? 1 : 0));
      const nextLegalBalls = match.legalBalls + (legal ? 1 : 0);

      const ballRow = await tx.ball.create({
        data: {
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
        }
      });

      const matchRow = await tx.match.update({
        where: { id: input.matchId },
        data: {
          status: match.status === 'upcoming' ? 'live' : match.status,
          currentInnings: input.innings,
          runs: nextRuns,
          wickets: nextWickets,
          legalBalls: nextLegalBalls,
          summaryText: input.summaryText ?? `${input.teamBatting} ${nextRuns}/${nextWickets}`
        }
      });

      if (sim) {
        await tx.simulatorState.update({
          where: { matchId: input.matchId },
          data: { lastSeq: nextSeq, heartbeatAt: now }
        });
      }

      return {
        ball: toBallRecord(ballRow),
        match: { ...matchRow, status: matchRow.status as MatchStatus }
      };
    });
  }

  async getRecentKeyBalls(limit = 20): Promise<BallRecord[]> {
    const rows = await this.prisma.ball.findMany({
      where: {
        OR: [{ isWicket: true }, { runsBat: { gte: 4 } }]
      },
      orderBy: { createdAt: 'desc' },
      take: limit
    });
    return rows.map(toBallRecord);
  }

  async getBallsSince(matchId: string, sinceSeq: number, limit = 500): Promise<BallRecord[]> {
    const rows = await this.prisma.ball.findMany({
      where: { matchId, seq: { gt: sinceSeq } },
      orderBy: { seq: 'asc' },
      take: limit
    });
    return rows.map(toBallRecord);
  }

  async getCycleBalls(matchId: string, cycle: number): Promise<BallRecord[]> {
    const rows = await this.prisma.ball.findMany({
      where: { matchId, cycle },
      orderBy: { seq: 'asc' }
    });
    return rows.map(toBallRecord);
  }

  async getLatestBalls(matchId: string, limit = 50): Promise<BallRecord[]> {
    const rows = await this.prisma.ball.findMany({
      where: { matchId },
      orderBy: { seq: 'desc' },
      take: limit
    });
    return rows.reverse().map(toBallRecord);
  }

  async getLastBall(matchId: string): Promise<BallRecord | null> {
    const row = await this.prisma.ball.findFirst({
      where: { matchId },
      orderBy: { seq: 'desc' }
    });
    return row ? toBallRecord(row) : null;
  }

  async getSimulatorState(matchId: string): Promise<SimulatorStateRecord | null> {
    const row = await this.prisma.simulatorState.findUnique({ where: { matchId } });
    return row ? toSimRecord(row) : null;
  }

  async initSimulatorState(
    matchId: string,
    state: MatchEngineState,
    planned: PlannedBallItem[],
    running: boolean
  ): Promise<SimulatorStateRecord> {
    const row = await this.prisma.simulatorState.upsert({
      where: { matchId },
      update: {},
      create: {
        matchId,
        running,
        lastSeq: 0,
        cycle: state.cycle,
        heartbeatAt: new Date(),
        stateJson: state as unknown as Prisma.InputJsonValue,
        plannedJson: planned as unknown as Prisma.InputJsonValue,
        aiDailyDate: '',
        aiDailyCalls: 0
      }
    });
    return toSimRecord(row);
  }

  async setSimulatorRunning(matchId: string, running: boolean): Promise<SimulatorStateRecord> {
    const row = await this.prisma.simulatorState.update({
      where: { matchId },
      data: { running, heartbeatAt: new Date() }
    });
    return toSimRecord(row);
  }

  async updateSimulatorPlannedQueue(
    matchId: string,
    planned: PlannedBallItem[],
    aiDailyDate: string,
    aiDailyCalls: number
  ): Promise<void> {
    await this.prisma.simulatorState.update({
      where: { matchId },
      data: {
        plannedJson: planned as unknown as Prisma.InputJsonValue,
        aiDailyDate,
        aiDailyCalls
      }
    });
  }

  async touchSimulatorHeartbeat(matchId: string): Promise<void> {
    await this.prisma.simulatorState.update({
      where: { matchId },
      data: { heartbeatAt: new Date() }
    });
  }

  async commitBallAndState(input: CommitBallInput): Promise<CommitBallResult> {
    const p = input.planned;
    const now = new Date();

    return this.prisma.$transaction(async (tx) => {
      const sim = await tx.simulatorState.findUnique({ where: { matchId: input.matchId } });
      if (!sim) throw new StoreError('Simulator state not found.', 'NOT_FOUND');

      const nextSeq = sim.lastSeq + 1;

      const ballRow = await tx.ball.create({
        data: {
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
        }
      });

      const matchRow = await tx.match.update({
        where: { id: input.matchId },
        data: {
          currentCycle: p.nextState.cycle,
          currentInnings: p.nextState.pendingCycleReset ? p.innings : p.nextState.innings,
          runs: p.scoreRuns,
          wickets: p.scoreWickets,
          legalBalls: p.scoreLegalBalls,
          target: p.nextState.target,
          summaryText: p.summaryText
        }
      });

      const updatedSim = await tx.simulatorState.update({
        where: { matchId: input.matchId },
        data: {
          lastSeq: nextSeq,
          cycle: input.nextCycle,
          heartbeatAt: now,
          stateJson: p.nextState as unknown as Prisma.InputJsonValue,
          plannedJson: input.nextPlannedQueue as unknown as Prisma.InputJsonValue,
          ...(input.aiDailyDate !== undefined ? { aiDailyDate: input.aiDailyDate } : {}),
          ...(input.aiDailyCalls !== undefined ? { aiDailyCalls: input.aiDailyCalls } : {})
        }
      });

      const settledPredictions: PredictionRecord[] = [];
      if (p.overCompleted) {
        const overBalls = await tx.ball.findMany({
          where: {
            matchId: input.matchId,
            cycle: p.cycle,
            innings: p.innings,
            over: p.over
          },
          select: { totalRuns: true }
        });
        const overRuns = overBalls.reduce((acc, b) => acc + b.totalRuns, 0);

        const pending = await tx.prediction.findMany({
          where: {
            matchId: input.matchId,
            cycle: p.cycle,
            innings: p.innings,
            over: p.over,
            settled: false
          }
        });

        for (const pred of pending) {
          const scored = scorePrediction(pred.bucket as PredictionBucket, overRuns);
          const updatedPred = await tx.prediction.update({
            where: { id: pred.id },
            data: {
              actualRuns: overRuns,
              actualBucket: scored.actualBucket,
              points: scored.points,
              exactHit: scored.exactHit,
              settled: true,
              settledAt: now
            }
          });
          settledPredictions.push(toPredictionRecord(updatedPred));
        }
      }

      return {
        ball: toBallRecord(ballRow),
        match: { ...matchRow, status: matchRow.status as MatchStatus },
        simState: toSimRecord(updatedSim),
        settledPredictions
      };
    });
  }

  async createPrediction(input: CreatePredictionInput): Promise<PredictionRecord> {
    try {
      const row = await this.prisma.prediction.create({
        data: {
          userId: input.userId,
          matchId: input.matchId,
          cycle: input.cycle,
          innings: input.innings,
          over: input.over,
          bucket: input.bucket
        }
      });
      return toPredictionRecord(row);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new StoreError('You have already submitted a prediction for this over.', 'UNIQUE_VIOLATION');
      }
      throw err;
    }
  }

  async getUserPredictionsForMatch(userId: string, matchId: string): Promise<PredictionRecord[]> {
    const rows = await this.prisma.prediction.findMany({
      where: { userId, matchId },
      orderBy: { createdAt: 'desc' }
    });
    return rows.map(toPredictionRecord);
  }

  async getAllUserPredictions(userId: string): Promise<PredictionRecord[]> {
    const rows = await this.prisma.prediction.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' }
    });
    return rows.map(toPredictionRecord);
  }

  async getLeaderboard(matchId: string, limit = 50): Promise<LeaderboardEntry[]> {
    const rows = await this.prisma.prediction.findMany({
      where: { matchId },
      include: { user: { select: { id: true, name: true } } }
    });

    const agg = new Map<
      string,
      { userId: string; name: string; points: number; exactHits: number; total: number; settled: number }
    >();

    for (const pred of rows) {
      const entry = agg.get(pred.userId) ?? {
        userId: pred.userId,
        name: pred.user.name,
        points: 0,
        exactHits: 0,
        total: 0,
        settled: 0
      };
      entry.total += 1;
      if (pred.settled) {
        entry.settled += 1;
        entry.points += pred.points ?? 0;
        if (pred.exactHit) entry.exactHits += 1;
      }
      agg.set(pred.userId, entry);
    }

    return Array.from(agg.values())
      .sort(
        (a, b) =>
          b.points - a.points ||
          b.exactHits - a.exactHits ||
          a.userId.localeCompare(b.userId)
      )
      .slice(0, limit)
      .map((r, idx) => ({
        rank: idx + 1,
        userId: r.userId,
        name: r.name,
        points: r.points,
        exactHits: r.exactHits,
        totalPredictions: r.total,
        settledPredictions: r.settled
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
    const row = await this.prisma.chatMessage.create({ data });
    return { ...row, userRole: row.userRole as Role };
  }

  async getRecentChatMessages(matchId: string, limit = 50): Promise<ChatMessageRecord[]> {
    const rows = await this.prisma.chatMessage.findMany({
      where: { matchId },
      orderBy: { createdAt: 'desc' },
      take: limit
    });
    return rows.reverse().map((r) => ({ ...r, userRole: r.userRole as Role }));
  }

  async listAllChatMessages(matchId?: string, limit = 100): Promise<ChatMessageRecord[]> {
    const rows = await this.prisma.chatMessage.findMany({
      where: matchId ? { matchId } : undefined,
      orderBy: { createdAt: 'desc' },
      take: limit
    });
    return rows.map((r) => ({ ...r, userRole: r.userRole as Role }));
  }

  async deleteChatMessage(id: string): Promise<ChatMessageRecord> {
    try {
      const deleted = await this.prisma.chatMessage.delete({ where: { id } });
      return { ...deleted, userRole: deleted.userRole as Role };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
        throw new StoreError('Chat message not found.', 'NOT_FOUND');
      }
      throw err;
    }
  }

  async getGlobalLeaderboard(limit = 50): Promise<LeaderboardEntry[]> {
    const rows = await this.prisma.prediction.findMany({
      include: { user: { select: { id: true, name: true } } }
    });
    const agg = new Map<
      string,
      { userId: string; name: string; points: number; exactHits: number; total: number; settled: number }
    >();
    for (const pred of rows) {
      const entry = agg.get(pred.userId) ?? {
        userId: pred.userId,
        name: pred.user.name,
        points: 0,
        exactHits: 0,
        total: 0,
        settled: 0
      };
      entry.total += 1;
      if (pred.settled) {
        entry.settled += 1;
        entry.points += pred.points ?? 0;
        if (pred.exactHit) entry.exactHits += 1;
      }
      agg.set(pred.userId, entry);
    }
    return Array.from(agg.values())
      .sort(
        (a, b) =>
          b.points - a.points ||
          b.exactHits - a.exactHits ||
          a.userId.localeCompare(b.userId)
      )
      .slice(0, limit)
      .map((r, idx) => ({
        rank: idx + 1,
        userId: r.userId,
        name: r.name,
        points: r.points,
        exactHits: r.exactHits,
        totalPredictions: r.total,
        settledPredictions: r.settled
      }));
  }

  async getAdminOverviewCounts() {
    const [
      totalMatches,
      liveMatches,
      upcomingMatches,
      completedMatches,
      totalUsers,
      fanCount,
      adminCount,
      totalPredictions,
      settledPredictions,
      totalChatMessages,
      totalBalls
    ] = await Promise.all([
      this.prisma.match.count(),
      this.prisma.match.count({ where: { status: 'live' } }),
      this.prisma.match.count({ where: { status: 'upcoming' } }),
      this.prisma.match.count({ where: { status: 'completed' } }),
      this.prisma.user.count(),
      this.prisma.user.count({ where: { role: 'fan' } }),
      this.prisma.user.count({ where: { role: 'admin' } }),
      this.prisma.prediction.count(),
      this.prisma.prediction.count({ where: { settled: true } }),
      this.prisma.chatMessage.count(),
      this.prisma.ball.count()
    ]);

    return {
      totalMatches,
      liveMatches,
      upcomingMatches,
      completedMatches,
      totalUsers,
      fanCount,
      adminCount,
      totalPredictions,
      settledPredictions,
      totalChatMessages,
      totalBalls
    };
  }
}
