import { randomUUID } from 'crypto';
import http from 'http';
import { URL } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import { BallRecord, ChatMessageRecord, LeaderboardEntry } from '../domain/types';
import { computeRunRate, formatOvers } from '../domain/cricket';
import { AppStore } from '../lib/store';
import { WsBusMessage, WsPubSubBus } from './wsPubSub';

export interface WsBallEvent {
  type: 'ball';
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
  overs: string;
  runRate: number;
  commentary: string;
  commentarySource: string;
  replayed?: boolean;
  createdAt: string;
}

export function serializeBallEvent(ball: BallRecord, replayed = false): WsBallEvent {
  return {
    type: 'ball',
    matchId: ball.matchId,
    seq: ball.seq,
    cycle: ball.cycle,
    innings: ball.innings,
    over: ball.over,
    ballInOver: ball.ballInOver,
    legal: ball.legal,
    runsBat: ball.runsBat,
    extrasRuns: ball.extrasRuns,
    extraType: ball.extraType,
    totalRuns: ball.totalRuns,
    isWicket: ball.isWicket,
    wicketType: ball.wicketType,
    batter: ball.batter,
    nonStriker: ball.nonStriker,
    bowler: ball.bowler,
    dismissed: ball.dismissed,
    teamBatting: ball.teamBatting,
    scoreRuns: ball.scoreRuns,
    scoreWickets: ball.scoreWickets,
    scoreLegalBalls: ball.scoreLegalBalls,
    overs: formatOvers(ball.scoreLegalBalls),
    runRate: computeRunRate(ball.scoreRuns, ball.scoreLegalBalls),
    commentary: ball.commentary,
    commentarySource: ball.commentarySource,
    ...(replayed ? { replayed: true } : {}),
    createdAt: ball.createdAt.toISOString()
  };
}

interface ClientSession {
  ws: WebSocket;
  matchId: string;
  buffering: boolean;
  buffer: WsBallEvent[];
  lastSentSeq: number;
  isAlive: boolean;
}

export class WsHub {
  private wss: WebSocketServer | null = null;
  private rooms = new Map<string, Set<ClientSession>>();
  private pingInterval: NodeJS.Timeout | null = null;
  public readonly instanceId: string;

  constructor(
    private readonly store: AppStore,
    private readonly pubSub?: WsPubSubBus,
    instanceId?: string
  ) {
    this.instanceId = instanceId ?? randomUUID();
    if (this.pubSub) {
      this.pubSub.subscribe((msg) => this.handleRemoteMessage(msg));
    }
  }

  getClusterMode(): 'single' | 'memory' | 'redis' {
    return this.pubSub?.mode ?? 'single';
  }

  private handleRemoteMessage(msg: WsBusMessage): void {
    // Ignore our own published messages — local sockets already received them directly
    if (msg.originId === this.instanceId) return;

    if (msg.matchId === null) {
      const encoded = JSON.stringify(msg.payload);
      for (const room of this.rooms.values()) {
        for (const session of room) {
          if (session.ws.readyState === WebSocket.OPEN) {
            session.ws.send(encoded);
          }
        }
      }
      return;
    }

    if (msg.kind === 'ball') {
      this.deliverLocalBall(msg.payload as WsBallEvent);
    } else {
      this.deliverLocalJson(msg.matchId, msg.payload);
    }
  }

  private deliverLocalBall(event: WsBallEvent): void {
    const room = this.rooms.get(event.matchId);
    if (!room || room.size === 0) return;
    const encoded = JSON.stringify(event);
    for (const session of room) {
      if (session.ws.readyState !== WebSocket.OPEN) continue;
      if (session.buffering) {
        session.buffer.push(event);
      } else if (event.seq > session.lastSentSeq) {
        session.ws.send(encoded);
        session.lastSentSeq = event.seq;
      }
    }
  }

  private deliverLocalJson(matchId: string, payload: unknown): void {
    const room = this.rooms.get(matchId);
    if (!room || room.size === 0) return;
    const encoded = JSON.stringify(payload);
    for (const session of room) {
      if (session.ws.readyState === WebSocket.OPEN) {
        session.ws.send(encoded);
      }
    }
  }

  attach(server: http.Server): void {
    this.wss = new WebSocketServer({
      server,
      path: '/ws',
      maxPayload: 16 * 1024
    });

    this.wss.on('connection', (ws, req) => {
      void this.handleConnection(ws, req);
    });

    // Keepalive ping/pong every 25s
    this.pingInterval = setInterval(() => {
      for (const room of this.rooms.values()) {
        for (const client of room) {
          if (!client.isAlive) {
            client.ws.terminate();
            continue;
          }
          client.isAlive = false;
          if (client.ws.readyState === WebSocket.OPEN) {
            client.ws.ping();
          }
        }
      }
    }, 25000);
    this.pingInterval.unref();
  }

  private async handleConnection(ws: WebSocket, req: http.IncomingMessage): Promise<void> {
    let matchId = 'demo';
    let sinceSeq = 0;

    try {
      const url = new URL(req.url ?? '/ws', 'http://localhost');
      const m = url.searchParams.get('matchId');
      if (m && m.trim().length > 0 && m.length <= 64) {
        matchId = m.trim();
      }
      const s = url.searchParams.get('since');
      if (s !== null) {
        const parsed = Number.parseInt(s, 10);
        if (Number.isFinite(parsed) && parsed >= 0) {
          sinceSeq = parsed;
        }
      }
    } catch {
      ws.close(1008, 'Invalid connection URL');
      return;
    }

    const session: ClientSession = {
      ws,
      matchId,
      buffering: true,
      buffer: [],
      lastSentSeq: sinceSeq,
      isAlive: true
    };

    let room = this.rooms.get(matchId);
    if (!room) {
      room = new Set();
      this.rooms.set(matchId, room);
    }
    room.add(session);

    ws.on('pong', () => {
      session.isAlive = true;
    });

    ws.on('close', () => {
      const r = this.rooms.get(matchId);
      if (r) {
        r.delete(session);
        if (r.size === 0) this.rooms.delete(matchId);
      }
    });

    ws.on('error', () => {
      // Handled by close event
    });

    ws.on('message', (raw) => {
      try {
        const parsed = JSON.parse(raw.toString()) as { type?: string };
        if (parsed.type === 'ping') {
          this.sendJson(ws, { type: 'pong', ts: Date.now() });
        }
      } catch {
        // Ignore malformed client frames
      }
    });

    try {
      // Replay protocol:
      // 1) Client is ALREADY in buffering mode so any concurrent broadcastBall goes into session.buffer.
      // 2) Paginate all stored balls with seq > sinceSeq in ascending order so long
      //    reconnect gaps (or since=0 past 1,000 balls) never drop the middle range.
      const PAGE_SIZE = 500;
      let cursor = sinceSeq;
      let replayedCount = 0;
      while (ws.readyState === WebSocket.OPEN) {
        const page = await this.store.getBallsSince(matchId, cursor, PAGE_SIZE);
        if (page.length === 0) break;
        for (const ball of page) {
          if (ws.readyState !== WebSocket.OPEN) return;
          if (ball.seq > session.lastSentSeq) {
            this.sendJson(ws, serializeBallEvent(ball, true));
            session.lastSentSeq = ball.seq;
            replayedCount += 1;
          }
          cursor = ball.seq;
        }
        if (page.length < PAGE_SIZE) break;
      }

      // 3) Flush buffered live events skipping duplicates (seq <= lastSentSeq)
      while (session.buffer.length > 0) {
        const queued = session.buffer.shift()!;
        if (ws.readyState !== WebSocket.OPEN) return;
        if (queued.seq > session.lastSentSeq) {
          this.sendJson(ws, queued);
          session.lastSentSeq = queued.seq;
        }
      }

      // 4) Switch client to live streaming mode and announce ready
      session.buffering = false;
      this.sendJson(ws, {
        type: 'ready',
        matchId,
        lastSentSeq: session.lastSentSeq,
        replayedCount
      });
    } catch {
      session.buffering = false;
      this.sendJson(ws, { type: 'error', message: 'Failed to replay missed deliveries.' });
    }
  }

  private sendJson(ws: WebSocket, payload: unknown): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  broadcastBall(ball: BallRecord, extraMeta?: { summaryText?: string; target?: number | null; overCompleted?: boolean; overRuns?: number; inningsEnded?: boolean; matchEnded?: boolean }): void {
    const event = serializeBallEvent(ball, false);
    this.deliverLocalBall(event);
    if (this.pubSub) {
      void this.pubSub.publish({
        originId: this.instanceId,
        matchId: ball.matchId,
        kind: 'ball',
        payload: event
      });
    }

    if (extraMeta && (extraMeta.overCompleted || extraMeta.inningsEnded || extraMeta.matchEnded)) {
      this.broadcastJson(ball.matchId, {
        type: 'milestone',
        matchId: ball.matchId,
        seq: ball.seq,
        over: ball.over,
        innings: ball.innings,
        overCompleted: Boolean(extraMeta.overCompleted),
        overRuns: extraMeta.overRuns ?? null,
        inningsEnded: Boolean(extraMeta.inningsEnded),
        matchEnded: Boolean(extraMeta.matchEnded),
        summaryText: extraMeta.summaryText ?? '',
        target: extraMeta.target ?? null
      });
    }
  }

  broadcastChat(matchId: string, message: ChatMessageRecord): void {
    this.broadcastJson(matchId, {
      type: 'chat',
      matchId,
      message: {
        id: message.id,
        matchId: message.matchId,
        userId: message.userId,
        userName: message.userName,
        userRole: message.userRole,
        text: message.text,
        createdAt: message.createdAt.toISOString()
      }
    });
  }

  broadcastLeaderboard(matchId: string, leaderboard: LeaderboardEntry[]): void {
    this.broadcastJson(matchId, {
      type: 'leaderboard',
      matchId,
      leaderboard
    });
  }

  broadcastSimulatorStatus(matchId: string, status: { running: boolean; lastSeq: number; cycle: number; heartbeatAt: string }): void {
    this.broadcastJson(matchId, {
      type: 'simulator',
      matchId,
      ...status
    });
  }

  broadcastExternalMatchUpdate(match: { id: string; name: string; status: string; statusText: string; score: unknown[] }): void {
    this.broadcastJson(match.id, {
      type: 'external_match_update',
      matchId: match.id,
      match
    });
  }

  broadcastChatDeleted(matchId: string, messageId: string): void {
    this.broadcastJson(matchId, {
      type: 'chat_deleted',
      matchId,
      messageId
    });
  }

  broadcastAnnouncement(notification: {
    id: string;
    title: string;
    body: string;
    kind: 'announcement' | 'wicket' | 'match_start' | 'match_result';
    matchId?: string;
    createdAt: string;
  }): void {
    const payload = { type: 'notification', notification };
    const encoded = JSON.stringify(payload);
    for (const room of this.rooms.values()) {
      for (const session of room) {
        if (session.ws.readyState === WebSocket.OPEN) {
          session.ws.send(encoded);
        }
      }
    }
    if (this.pubSub) {
      void this.pubSub.publish({
        originId: this.instanceId,
        matchId: null,
        kind: 'json',
        payload
      });
    }
  }

  broadcastInningsSummary(summary: {
    matchId: string;
    cycle: number;
    innings: number;
    teamName: string;
    teamShort: string;
    scoreText: string;
    highlights: string[];
    source: 'gemini' | 'groq' | 'template';
    createdAt: string;
  }): void {
    this.broadcastJson(summary.matchId, {
      type: 'innings_summary',
      matchId: summary.matchId,
      summary
    });
  }

  private broadcastJson(matchId: string, payload: unknown): void {
    this.deliverLocalJson(matchId, payload);
    if (this.pubSub) {
      void this.pubSub.publish({
        originId: this.instanceId,
        matchId,
        kind: 'json',
        payload
      });
    }
  }

  getConnectedCount(matchId?: string): number {
    if (matchId) return this.rooms.get(matchId)?.size ?? 0;
    let total = 0;
    for (const room of this.rooms.values()) total += room.size;
    return total;
  }

  close(): Promise<void> {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
    if (!this.wss) return Promise.resolve();
    return new Promise((resolve) => {
      for (const room of this.rooms.values()) {
        for (const session of room) {
          session.ws.terminate();
        }
      }
      this.rooms.clear();
      this.wss!.close(() => resolve());
      this.wss = null;
    });
  }
}
