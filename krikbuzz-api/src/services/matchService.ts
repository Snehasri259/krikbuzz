import { answerMatchQuestion, AskAnswer } from '../domain/askMatch';
import { AiClient, todayUtcDate } from '../domain/commentary';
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

  constructor(
    private readonly store: AppStore,
    private readonly wsHub: WsHub,
    private readonly aiClient: AiClient
  ) {}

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
    const balls = await this.store.getBallsSince(matchId, sinceSeq, 1000);
    return balls.map((b) => serializeBallEvent(b, false));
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
      lastCycleSummary: state?.lastCycleSummary ?? ''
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
