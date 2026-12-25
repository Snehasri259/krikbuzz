import { AiClient, InningsSummaryResult, todayUtcDate } from '../domain/commentary';
import { planBallsBatch } from '../domain/cricket';
import { BallRecord, PlannedBallItem, SimulatorStateRecord } from '../domain/types';
import { AppStore } from '../lib/store';
import { WsHub } from './wsHub';

const PLAN_BATCH_SIZE = 36;
const REFILL_THRESHOLD = 14;

/**
 * Single-runner live match simulator for match "demo".
 * - Saves ball + updated simulator state atomically in ONE transaction, THEN broadcasts.
 * - seq NEVER resets across match cycles or server restarts.
 * - Plans 30-40 balls ahead and enriches their commentary via ONE batched AI call
 *   in the background so the live 2.8s feed is NEVER blocked.
 * - Planned balls are never exposed through any API endpoint.
 */
export class MatchSimulator {
  private timer: NodeJS.Timeout | null = null;
  private ticking = false;
  private refilling = false;
  private running = false;
  private inningsSummaries: InningsSummaryResult[] = [];

  getInningsSummaries(): InningsSummaryResult[] {
    return [...this.inningsSummaries];
  }

  constructor(
    private readonly store: AppStore,
    private readonly wsHub: WsHub,
    private readonly aiClient: AiClient,
    public readonly matchId = 'demo',
    private readonly intervalMs = 2800
  ) {}

  async start(persist = true): Promise<SimulatorStateRecord> {
    let sim = await this.store.getSimulatorState(this.matchId);
    if (!sim) {
      throw new Error(`Simulator state missing for match "${this.matchId}".`);
    }
    if (persist && !sim.running) {
      sim = await this.store.setSimulatorRunning(this.matchId, true);
    }

    this.running = true;
    this.scheduleNext();
    // Kick off background AI commentary enrichment without blocking start
    void this.maybeRefillQueue();

    this.wsHub.broadcastSimulatorStatus(this.matchId, {
      running: true,
      lastSeq: sim.lastSeq,
      cycle: sim.cycle,
      heartbeatAt: sim.heartbeatAt.toISOString()
    });
    return sim;
  }

  async stop(persist = true): Promise<SimulatorStateRecord> {
    this.running = false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    let sim = await this.store.getSimulatorState(this.matchId);
    if (!sim) {
      throw new Error(`Simulator state missing for match "${this.matchId}".`);
    }
    if (persist && sim.running) {
      sim = await this.store.setSimulatorRunning(this.matchId, false);
    }
    this.wsHub.broadcastSimulatorStatus(this.matchId, {
      running: false,
      lastSeq: sim.lastSeq,
      cycle: sim.cycle,
      heartbeatAt: sim.heartbeatAt.toISOString()
    });
    return sim;
  }

  async resumeFromPersistedState(): Promise<void> {
    const sim = await this.store.getSimulatorState(this.matchId);
    if (!sim) return;
    if (sim.running) {
      await this.start(false);
    } else {
      this.running = false;
    }
  }

  isRunning(): boolean {
    return this.running;
  }

  private scheduleNext(): void {
    if (!this.running) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      void this.tickAndSchedule();
    }, this.intervalMs);
    this.timer.unref();
  }

  private async tickAndSchedule(): Promise<void> {
    if (!this.running) return;
    try {
      await this.stepOnce();
    } catch (err) {
      console.error('[simulator] tick error:', err instanceof Error ? err.message : err);
    } finally {
      this.scheduleNext();
    }
  }

  /**
   * Produces and atomically commits exactly one delivery, then broadcasts it.
   * Safe to invoke directly from tests to advance the match deterministically.
   */
  async stepOnce(): Promise<BallRecord | null> {
    if (this.ticking) return null;
    this.ticking = true;

    try {
      const sim = await this.store.getSimulatorState(this.matchId);
      if (!sim) return null;

      let queue = [...sim.plannedJson];
      if (queue.length === 0) {
        // Emergency synchronous template-only batch so feed never stalls
        const overRunsSoFar = this.computeCurrentOverRuns(sim, queue);
        queue = planBallsBatch(sim.stateJson, this.matchId, PLAN_BATCH_SIZE, overRunsSoFar);
      }

      const nextPlanned = queue.shift()!;
      const nextCycle = nextPlanned.nextState.cycle;

      const result = await this.store.commitBallAndState({
        matchId: this.matchId,
        planned: nextPlanned,
        nextPlannedQueue: queue,
        nextCycle
      });

      this.wsHub.broadcastBall(result.ball, {
        summaryText: nextPlanned.summaryText,
        target: nextPlanned.nextState.target,
        overCompleted: nextPlanned.overCompleted,
        overRuns: nextPlanned.overRuns,
        inningsEnded: nextPlanned.inningsEnded,
        matchEnded: nextPlanned.matchEnded
      });

      if (result.settledPredictions.length > 0) {
        const leaderboard = await this.store.getLeaderboard(this.matchId);
        this.wsHub.broadcastLeaderboard(this.matchId, leaderboard);
      }

      // G2: Generate 3-highlight AI innings summary asynchronously (never blocks feed!)
      if (nextPlanned.inningsEnded) {
        void this.generateAndBroadcastSummary(nextPlanned.cycle, nextPlanned.innings);
      }

      // Async refill ahead of time so AI calls never block delivery cadence
      if (queue.length < REFILL_THRESHOLD) {
        void this.maybeRefillQueue();
      }

      return result.ball;
    } finally {
      this.ticking = false;
    }
  }

  private async generateAndBroadcastSummary(cycle: number, innings: number): Promise<void> {
    try {
      const [match, cycleBalls, sim] = await Promise.all([
        this.store.getMatchById(this.matchId),
        this.store.getCycleBalls(this.matchId, cycle),
        this.store.getSimulatorState(this.matchId)
      ]);
      if (!match) return;
      const innBalls = cycleBalls.filter((b) => b.innings === innings);
      const quota = {
        date: sim?.aiDailyDate || todayUtcDate(),
        calls: sim?.aiDailyCalls ?? 0
      };
      const res = await this.aiClient.generateInningsSummary(match, cycle, innings, innBalls, quota);
      this.inningsSummaries = [
        res.summary,
        ...this.inningsSummaries.filter((s) => !(s.cycle === cycle && s.innings === innings))
      ].slice(0, 6);
      this.wsHub.broadcastInningsSummary(res.summary);
    } catch (err) {
      console.error('[simulator] innings summary error:', err instanceof Error ? err.message : err);
    }
  }

  private computeCurrentOverRuns(sim: SimulatorStateRecord, _queue: PlannedBallItem[]): number {
    // When rebuilding from empty queue mid-over, fallback to 0 — actual settlement sums DB balls directly!
    return sim.stateJson.legalBalls % 6 === 0 ? 0 : 0;
  }

  private async maybeRefillQueue(): Promise<void> {
    if (this.refilling) return;
    if (!this.aiClient.hasGemini() && !this.aiClient.hasGroq()) {
      // No AI keys configured; keep template queue topped up synchronously without network calls
      const sim = await this.store.getSimulatorState(this.matchId);
      if (!sim || sim.plannedJson.length >= REFILL_THRESHOLD) return;
      const tailState =
        sim.plannedJson.length > 0
          ? sim.plannedJson[sim.plannedJson.length - 1].nextState
          : sim.stateJson;
      const batch = planBallsBatch(tailState, this.matchId, PLAN_BATCH_SIZE, 0);
      const merged = [...sim.plannedJson, ...batch];
      await this.store.updateSimulatorPlannedQueue(
        this.matchId,
        merged,
        sim.aiDailyDate || todayUtcDate(),
        sim.aiDailyCalls
      );
      return;
    }

    this.refilling = true;
    try {
      const sim = await this.store.getSimulatorState(this.matchId);
      if (!sim) return;

      // Determine whether we should plan new balls or enrich template lines already queued
      const tailState =
        sim.plannedJson.length > 0
          ? sim.plannedJson[sim.plannedJson.length - 1].nextState
          : sim.stateJson;

      let batch: PlannedBallItem[] = [];
      let shouldAppend = false;

      if (sim.plannedJson.length < REFILL_THRESHOLD) {
        batch = planBallsBatch(tailState, this.matchId, PLAN_BATCH_SIZE, 0);
        shouldAppend = true;
      } else {
        // Enrich upcoming template-only balls if they haven't been AI-commented yet
        const unenriched = sim.plannedJson.filter((b) => b.commentarySource === 'template');
        if (unenriched.length >= 20) {
          batch = unenriched.slice(0, PLAN_BATCH_SIZE);
          shouldAppend = false;
        } else {
          return;
        }
      }

      const aiResult = await this.aiClient.generateBatchCommentary(batch, {
        date: sim.aiDailyDate || todayUtcDate(),
        calls: sim.aiDailyCalls
      });

      const enrichedBatch = batch.map((b, idx) => ({
        ...b,
        commentary: aiResult.lines[idx] ?? b.commentary,
        commentarySource: aiResult.source
      }));

      // Re-read latest queue because live ticks may have popped items while AI ran!
      const freshSim = await this.store.getSimulatorState(this.matchId);
      if (!freshSim) return;

      let finalQueue: PlannedBallItem[];
      if (shouldAppend) {
        finalQueue = [...freshSim.plannedJson, ...enrichedBatch];
      } else {
        // Match by (cycle, innings, over, ballInOver, legal, scoreRuns, scoreWickets)
        const map = new Map<string, PlannedBallItem>();
        for (const item of enrichedBatch) {
          const key = `${item.cycle}:${item.innings}:${item.over}:${item.ballInOver}:${item.scoreRuns}:${item.scoreWickets}:${item.totalRuns}`;
          map.set(key, item);
        }
        finalQueue = freshSim.plannedJson.map((item) => {
          const key = `${item.cycle}:${item.innings}:${item.over}:${item.ballInOver}:${item.scoreRuns}:${item.scoreWickets}:${item.totalRuns}`;
          const replacement = map.get(key);
          return replacement && item.commentarySource === 'template' ? replacement : item;
        });
      }

      await this.store.updateSimulatorPlannedQueue(
        this.matchId,
        finalQueue,
        aiResult.quotaDate,
        aiResult.quotaUsed
      );
    } catch (err) {
      console.error('[simulator] refill error:', err instanceof Error ? err.message : err);
    } finally {
      this.refilling = false;
    }
  }

  async getStatusSnapshot() {
    const sim = await this.store.getSimulatorState(this.matchId);
    const quota = {
      date: sim?.aiDailyDate || todayUtcDate(),
      calls: sim?.aiDailyCalls ?? 0
    };
    return {
      matchId: this.matchId,
      running: sim?.running ?? false,
      activeLoop: this.running,
      lastSeq: sim?.lastSeq ?? 0,
      cycle: sim?.cycle ?? 1,
      innings: sim?.stateJson.innings ?? 1,
      over: sim ? Math.floor(sim.stateJson.legalBalls / 6) + 1 : 1,
      legalBalls: sim?.stateJson.legalBalls ?? 0,
      heartbeatAt: sim?.heartbeatAt.toISOString() ?? null,
      plannedBufferSize: sim?.plannedJson.length ?? 0,
      connectedClients: this.wsHub.getConnectedCount(this.matchId),
      totalConnectedClients: this.wsHub.getConnectedCount(),
      ai: this.aiClient.getProviderSummary(quota)
    };
  }
}
