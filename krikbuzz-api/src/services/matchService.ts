import { answerMatchQuestion, AskAnswer } from '../domain/askMatch';
import { AiClient, buildTemplateInningsSummary, InningsSummaryResult, todayUtcDate } from '../domain/commentary';
import {
  buildInningsScorecard,
  computeAiSuggestedBucket,
  computeRunRate,
  formatOvers,
  getCompletedOverRuns,
  getCurrentOverBalls,
  getNextPredictableOver,
  getRosterForMatch,
  MAX_LEGAL_BALLS
} from '../domain/cricket';
import { moderateChatMessage } from '../domain/moderation';
import {
  BallRecord,
  ChatMessageRecord,
  LeaderboardEntry,
  MatchRecord,
  MatchStatus,
  PredictionBucket,
  PredictionRecord,
  Role
} from '../domain/types';
import { AppStore, StoreError } from '../lib/store';
import { serializeBallEvent, WsHub } from './wsHub';

export class ServiceError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number
  ) {
    super(message);
    this.name = 'ServiceError';
  }
}

export class MatchService {
  private chatQuota = { date: todayUtcDate(), calls: 0 };
  private announcements: Array<{
    id: string;
    title: string;
    body: string;
    kind: 'announcement' | 'wicket' | 'match_start' | 'match_result';
    matchId?: string;
    createdAt: string;
  }> = [];

  private summariesProvider?: () => InningsSummaryResult[];

  constructor(
    private readonly store: AppStore,
    private readonly wsHub: WsHub,
    private readonly aiClient: AiClient
  ) {}

  setSummariesProvider(fn: () => InningsSummaryResult[]) {
    this.summariesProvider = fn;
  }

  async getInningsSummaries(matchId: string): Promise<InningsSummaryResult[]> {
    const match = await this.store.getMatchById(matchId);
    if (!match) throw new ServiceError('Match not found.', 404);
    const cached = (this.summariesProvider?.() ?? []).filter((s) => s.matchId === matchId);
    if (cached.length > 0) return cached;

    // Derive deterministic 3-highlight summary from stored DB balls so UI never stays empty
    const lastBall = await this.store.getLastBall(matchId);
    if (!lastBall) return [];
    const cycleBalls = await this.store.getCycleBalls(matchId, lastBall.cycle);
    const inn1 = cycleBalls.filter((b) => b.innings === 1);
    const inn2 = cycleBalls.filter((b) => b.innings === 2);
    const out: InningsSummaryResult[] = [];
    if (inn2.length > 0) out.push(buildTemplateInningsSummary(match, lastBall.cycle, 2, inn2));
    if (inn1.length > 0) out.push(buildTemplateInningsSummary(match, lastBall.cycle, 1, inn1));
    return out;
  }

  async getGlobalLeaderboard() {
    return this.store.getGlobalLeaderboard(50);
  }

  async getAdminOverview() {
    const counts = await this.store.getAdminOverviewCounts();
    const recentChat = await this.store.listAllChatMessages(undefined, 10);
    return {
      ...counts,
      connectedClients: this.wsHub.getConnectedCount(),
      recentChat: recentChat.map(serializeChat)
    };
  }

  async createMatch(input: {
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
    target: number | null;
  }) {
    const existing = await this.store.getMatchById(input.id);
    if (existing) throw new ServiceError('A match with that ID already exists.', 409);
    const created = await this.store.upsertMatch({
      ...input,
      currentCycle: 1,
      currentInnings: 1,
      runs: 0,
      wickets: 0,
      legalBalls: 0
    });
    return this.serializeMatch(created);
  }

  async updateMatch(
    id: string,
    patch: Partial<{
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
      currentInnings: number;
      target: number | null;
    }>
  ) {
    try {
      const updated = await this.store.updateMatch(id, patch);
      return this.serializeMatch(updated);
    } catch (err) {
      if (err instanceof StoreError && err.code === 'NOT_FOUND') {
        throw new ServiceError('Match not found.', 404);
      }
      throw err;
    }
  }

  async deleteMatch(id: string) {
    if (id === 'demo') {
      throw new ServiceError('The core "demo" match cannot be deleted.', 400);
    }
    try {
      await this.store.deleteMatch(id);
    } catch (err) {
      if (err instanceof StoreError && err.code === 'NOT_FOUND') {
        throw new ServiceError('Match not found.', 404);
      }
      throw err;
    }
  }

  async recordManualScore(
    matchId: string,
    input: {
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
  ) {
    try {
      const { ball, match } = await this.store.recordManualBall({ matchId, ...input });
      this.wsHub.broadcastBall(ball, { summaryText: match.summaryText, target: match.target });
      return {
        ball: serializeBallEvent(ball, false),
        match: this.serializeMatch(match)
      };
    } catch (err) {
      if (err instanceof StoreError && err.code === 'NOT_FOUND') {
        throw new ServiceError('Match not found.', 404);
      }
      throw err;
    }
  }

  async listChatForAdmin(matchId?: string) {
    const rows = await this.store.listAllChatMessages(matchId, 100);
    return rows.map(serializeChat);
  }

  async deleteChatMessage(id: string) {
    try {
      const deleted = await this.store.deleteChatMessage(id);
      this.wsHub.broadcastChatDeleted(deleted.matchId, deleted.id);
      return serializeChat(deleted);
    } catch (err) {
      if (err instanceof StoreError && err.code === 'NOT_FOUND') {
        throw new ServiceError('Chat message not found.', 404);
      }
      throw err;
    }
  }

  publishAnnouncement(input: {
    title: string;
    body: string;
    kind: 'announcement' | 'wicket' | 'match_start' | 'match_result';
    matchId?: string;
  }) {
    const note = {
      id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: input.title,
      body: input.body,
      kind: input.kind,
      matchId: input.matchId,
      createdAt: new Date().toISOString()
    };
    this.announcements.unshift(note);
    if (this.announcements.length > 30) this.announcements.length = 30;
    this.wsHub.broadcastAnnouncement(note);
    return note;
  }

  async getNotifications() {
    const keyBalls = await this.store.getRecentKeyBalls(15);
    const events = keyBalls.map((b) => ({
      id: `ball-${b.id}`,
      kind: b.isWicket ? ('wicket' as const) : ('boundary' as const),
      title: b.isWicket
        ? `WICKET! ${b.dismissed ?? b.batter} (${b.wicketType ?? 'out'})`
        : b.runsBat === 6
          ? `SIX! ${b.batter} launches one`
          : `FOUR! ${b.batter} finds the rope`,
      body: `${b.teamBatting} ${b.scoreRuns}/${b.scoreWickets} (${formatOvers(b.scoreLegalBalls)} ov) — ${b.commentary}`,
      matchId: b.matchId,
      createdAt: b.createdAt.toISOString()
    }));

    return {
      notifications: [...this.announcements, ...events]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 30)
    };
  }

  async listMatches(status?: MatchStatus) {
    const matches = await this.store.listMatches(status);
    return matches.map((m) => this.serializeMatch(m));
  }

  private serializeMatch(m: MatchRecord) {
    return {
      id: m.id,
      title: m.title,
      shortTitle: m.shortTitle,
      venue: m.venue,
      format: m.format,
      status: m.status,
      simulated: m.simulated,
      teamAName: m.teamAName,
      teamAShort: m.teamAShort,
      teamBName: m.teamBName,
      teamBShort: m.teamBShort,
      tossText: m.tossText,
      startTime: m.startTime.toISOString(),
      summaryText: m.summaryText,
      currentCycle: m.currentCycle,
      currentInnings: m.currentInnings,
      runs: m.runs,
      wickets: m.wickets,
      legalBalls: m.legalBalls,
      overs: formatOvers(m.legalBalls),
      runRate: computeRunRate(m.runs, m.legalBalls),
      target: m.target
    };
  }

  async getBallsSince(matchId: string, sinceSeq: number) {
    const match = await this.store.getMatchById(matchId);
    if (!match) throw new ServiceError('Match not found.', 404);
    const PAGE_SIZE = 500;
    let cursor = sinceSeq;
    const allBalls: Awaited<ReturnType<typeof this.store.getBallsSince>> = [];
    while (true) {
      const page = await this.store.getBallsSince(matchId, cursor, PAGE_SIZE);
      if (page.length === 0) break;
      allBalls.push(...page);
      cursor = page[page.length - 1].seq;
      if (page.length < PAGE_SIZE) break;
    }
    return allBalls.map((b) => serializeBallEvent(b, false));
  }

  async getSnapshot(matchId: string, userId?: string) {
    const match = await this.store.getMatchById(matchId);
    if (!match) throw new ServiceError('Match not found.', 404);

    const sim = await this.store.getSimulatorState(matchId);
    const lastBall = await this.store.getLastBall(matchId);
    const activeCycle = lastBall ? lastBall.cycle : (sim?.stateJson.cycle ?? match.currentCycle);
    const cycleBalls = await this.store.getCycleBalls(matchId, activeCycle);
    const recentBalls = await this.store.getLatestBalls(matchId, 40);

    const inn1Balls = cycleBalls.filter((b) => b.innings === 1);
    const inn2Balls = cycleBalls.filter((b) => b.innings === 2);

    const state = sim?.stateJson;
    const scorecard1 = buildInningsScorecard(match, inn1Balls, 1, state);
    const scorecard2 = buildInningsScorecard(match, inn2Balls, 2, state);

    const activeInnings = lastBall ? lastBall.innings : (state?.innings ?? 1);
    const activeScorecard = activeInnings === 2 ? scorecard2 : scorecard1;
    const activeInningsBalls = activeInnings === 2 ? inn2Balls : inn1Balls;

    const currentOverBalls = getCurrentOverBalls(
      activeInningsBalls,
      activeInnings,
      lastBall ? lastBall.scoreLegalBalls : 0
    );

    const battingRoster = state ? getRosterForMatch(matchId, state.battingTeam) : null;
    const bowlingRoster = state
      ? getRosterForMatch(matchId, state.battingTeam === 'A' ? 'B' : 'A')
      : null;

    const strikerName = state && battingRoster ? battingRoster.batters[state.strikerIndex] : null;
    const nonStrikerName = state && battingRoster ? battingRoster.batters[state.nonStrikerIndex] : null;
    const bowlerName = state && bowlingRoster ? bowlingRoster.batters[state.bowlerIndex] : null;

    const strikerStats = activeScorecard?.batting.find((b) => b.name === strikerName) ?? null;
    const nonStrikerStats = activeScorecard?.batting.find((b) => b.name === nonStrikerName) ?? null;
    const bowlerStats = activeScorecard?.bowling.find((b) => b.name === bowlerName) ?? null;

    const completedOverRuns = getCompletedOverRuns(activeInningsBalls);
    const aiSuggestion = computeAiSuggestedBucket(completedOverRuns);

    const predictionWindow = state
      ? getNextPredictableOver(state)
      : { cycle: match.currentCycle, innings: match.currentInnings, over: 1, isOpen: false, reason: 'Match is not live.' };

    const leaderboard = await this.store.getLeaderboard(matchId, 20);
    const recentChat = await this.store.getRecentChatMessages(matchId, 50);
    const myPredictions = userId ? await this.store.getUserPredictionsForMatch(userId, matchId) : [];

    const target = activeInnings === 2 ? (state?.target ?? match.target) : null;
    const ballsRemaining = Math.max(0, MAX_LEGAL_BALLS - (lastBall?.scoreLegalBalls ?? 0));
    const runsNeeded = target !== null ? Math.max(0, target - (lastBall?.scoreRuns ?? 0)) : null;

    return {
      match: this.serializeMatch(match),
      lastSeq: sim?.lastSeq ?? (lastBall?.seq ?? 0),
      cycle: activeCycle,
      battingTeamShort: lastBall?.teamBatting ?? (state?.battingTeam === 'B' ? match.teamBShort : match.teamAShort),
      battingTeamName:
        (lastBall?.teamBatting ?? (state?.battingTeam === 'B' ? match.teamBShort : match.teamAShort)) ===
        match.teamAShort
          ? match.teamAName
          : match.teamBName,
      score: {
        runs: lastBall?.scoreRuns ?? match.runs,
        wickets: lastBall?.scoreWickets ?? match.wickets,
        legalBalls: lastBall?.scoreLegalBalls ?? match.legalBalls,
        overs: formatOvers(lastBall?.scoreLegalBalls ?? match.legalBalls),
        runRate: computeRunRate(lastBall?.scoreRuns ?? match.runs, lastBall?.scoreLegalBalls ?? match.legalBalls),
        target,
        runsNeeded,
        ballsRemaining,
        innings: activeInnings
      },
      currentPlayers: {
        striker: strikerStats,
        nonStriker: nonStrikerStats,
        bowler: bowlerStats
      },
      thisOver: currentOverBalls.map((b) => serializeBallEvent(b, false)),
      recentBalls: recentBalls.map((b) => serializeBallEvent(b, false)),
      scorecards: [scorecard1, scorecard2].filter(Boolean),
      predictionWindow: {
        ...predictionWindow,
        aiSuggestion
      },
      myPredictions: myPredictions.map(serializePrediction),
      leaderboard,
      chat: recentChat.map(serializeChat),
      connectedClients: this.wsHub.getConnectedCount(matchId),
      simulatorRunning: sim?.running ?? false,
      lastCycleSummary: state?.lastCycleSummary ?? '',
      inningsSummaries: (this.summariesProvider?.() ?? []).filter((s) => s.matchId === matchId)
    };
  }

  async submitPrediction(
    userId: string,
    matchId: string,
    input: { innings: number; over: number; bucket: PredictionBucket }
  ) {
    const match = await this.store.getMatchById(matchId);
    if (!match) throw new ServiceError('Match not found.', 404);
    if (match.status !== 'live') {
      throw new ServiceError('Predictions are only open for live matches.', 400);
    }

    const sim = await this.store.getSimulatorState(matchId);
    if (!sim) throw new ServiceError('Simulator state not found for match.', 404);

    const openWindow = getNextPredictableOver(sim.stateJson);
    if (!openWindow.isOpen) {
      throw new ServiceError(openWindow.reason ?? 'Predictions are closed for this over.', 409);
    }

    // Strict server-side lock check: only the exact open next over is allowed
    if (input.innings !== openWindow.innings || input.over !== openWindow.over) {
      throw new ServiceError(
        `Predictions are locked for innings ${input.innings} over ${input.over}. Only innings ${openWindow.innings} over ${openWindow.over} is open right now.`,
        409
      );
    }

    try {
      const created = await this.store.createPrediction({
        userId,
        matchId,
        cycle: openWindow.cycle,
        innings: input.innings,
        over: input.over,
        bucket: input.bucket
      });
      return serializePrediction(created);
    } catch (err) {
      if (err instanceof StoreError && err.code === 'UNIQUE_VIOLATION') {
        throw new ServiceError('You already placed a prediction for this over.', 409);
      }
      throw err;
    }
  }

  async getLeaderboard(matchId: string): Promise<LeaderboardEntry[]> {
    const match = await this.store.getMatchById(matchId);
    if (!match) throw new ServiceError('Match not found.', 404);
    return this.store.getLeaderboard(matchId, 50);
  }

  async getMyPredictions(userId: string) {
    const preds = await this.store.getAllUserPredictions(userId);
    const totalPoints = preds.reduce((sum, p) => sum + (p.points ?? 0), 0);
    const exactHits = preds.filter((p) => p.exactHit).length;
    return {
      totalPoints,
      exactHits,
      totalPredictions: preds.length,
      predictions: preds.map(serializePrediction)
    };
  }

  async postChatMessage(
    user: { id: string; name: string; role: Role },
    matchId: string,
    text: string
  ) {
    const match = await this.store.getMatchById(matchId);
    if (!match) throw new ServiceError('Match not found.', 404);

    const mod = await moderateChatMessage(text, this.aiClient, this.chatQuota);
    this.chatQuota = mod.quota;

    if (!mod.result.allowed) {
      throw new ServiceError(mod.result.reason ?? 'Message blocked by moderation.', 422);
    }

    const saved = await this.store.createChatMessage({
      matchId,
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      text: text.trim(),
      moderationSource: mod.result.source
    });

    this.wsHub.broadcastChat(matchId, saved);
    return serializeChat(saved);
  }

  async askMatch(matchId: string, question: string): Promise<AskAnswer> {
    const match = await this.store.getMatchById(matchId);
    if (!match) throw new ServiceError('Match not found.', 404);

    const lastBall = await this.store.getLastBall(matchId);
    const cycleBalls: BallRecord[] = lastBall
      ? await this.store.getCycleBalls(matchId, lastBall.cycle)
      : [];

    return answerMatchQuestion(question, match, cycleBalls);
  }
}

function serializePrediction(p: PredictionRecord) {
  return {
    id: p.id,
    matchId: p.matchId,
    cycle: p.cycle,
    innings: p.innings,
    over: p.over,
    bucket: p.bucket,
    actualRuns: p.actualRuns,
    actualBucket: p.actualBucket,
    points: p.points,
    settled: p.settled,
    exactHit: p.exactHit,
    createdAt: p.createdAt.toISOString(),
    settledAt: p.settledAt?.toISOString() ?? null
  };
}

function serializeChat(c: ChatMessageRecord) {
  return {
    id: c.id,
    matchId: c.matchId,
    userId: c.userId,
    userName: c.userName,
    userRole: c.userRole,
    text: c.text,
    moderationSource: c.moderationSource,
    createdAt: c.createdAt.toISOString()
  };
}
