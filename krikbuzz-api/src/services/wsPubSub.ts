import { EventEmitter } from 'events';
import Redis from 'ioredis';

export interface WsBusMessage {
  originId: string;
  matchId: string | null; // null = broadcast to all rooms
  kind: 'ball' | 'json';
  payload: unknown;
}

export interface WsPubSubBus {
  readonly mode: 'memory' | 'redis';
  publish(message: WsBusMessage): Promise<void>;
  subscribe(handler: (message: WsBusMessage) => void): void;
  close(): Promise<void>;
}

/**
 * In-process pub/sub bus used for testing 2-instance WsHub fan-out
 * without requiring an external Redis daemon.
 */
export class InMemoryPubSubBus implements WsPubSubBus {
  readonly mode = 'memory' as const;
  private emitter = new EventEmitter();
  private readonly channel: string;

  constructor(channel = 'krikbuzz:ws:events') {
    this.channel = channel;
    this.emitter.setMaxListeners(50);
  }

  async publish(message: WsBusMessage): Promise<void> {
    this.emitter.emit(this.channel, message);
  }

  subscribe(handler: (message: WsBusMessage) => void): void {
    this.emitter.on(this.channel, handler);
  }

  async close(): Promise<void> {
    this.emitter.removeAllListeners(this.channel);
  }
}

/**
 * Redis pub/sub bus for horizontal multi-instance WebSocket fan-out (G1).
 * Enabled only when REDIS_URL is configured — never mandatory for local/free-tier runs.
 */
export class RedisPubSubBus implements WsPubSubBus {
  readonly mode = 'redis' as const;
  private readonly pub: Redis;
  private readonly sub: Redis;
  private readonly channel: string;
  private handlers: Array<(message: WsBusMessage) => void> = [];
  private closed = false;

  constructor(redisUrl: string, channel = 'krikbuzz:ws:events') {
    this.channel = channel;
    const opts = { maxRetriesPerRequest: 2, enableReadyCheck: true, lazyConnect: false };
    this.pub = new Redis(redisUrl, opts);
    this.sub = new Redis(redisUrl, opts);

    this.pub.on('error', (err) => {
      console.error('[ws-redis-pub] error:', err.message);
    });
    this.sub.on('error', (err) => {
      console.error('[ws-redis-sub] error:', err.message);
    });

    this.sub.subscribe(this.channel).catch((err) => {
      console.error('[ws-redis-sub] subscribe failed:', err instanceof Error ? err.message : err);
    });

    this.sub.on('message', (ch, raw) => {
      if (ch !== this.channel) return;
      try {
        const parsed = JSON.parse(raw) as WsBusMessage;
        for (const h of this.handlers) h(parsed);
      } catch {
        // Ignore malformed pub/sub message
      }
    });
  }

  async publish(message: WsBusMessage): Promise<void> {
    if (this.closed) return;
    try {
      await this.pub.publish(this.channel, JSON.stringify(message));
    } catch (err) {
      console.error('[ws-redis-pub] publish failed:', err instanceof Error ? err.message : err);
    }
  }

  subscribe(handler: (message: WsBusMessage) => void): void {
    this.handlers.push(handler);
  }

  async close(): Promise<void> {
    this.closed = true;
    this.handlers = [];
    await Promise.allSettled([this.sub.unsubscribe(this.channel), this.sub.quit(), this.pub.quit()]);
  }
}
