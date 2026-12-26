import { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';

export function createAuthRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Please try again later.' }
  });
}

export function createAskRateLimiter() {
  return rateLimit({
    windowMs: 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many questions asked. Please wait a moment.' }
  });
}

/**
 * Exact sliding-window rate limiter for match chat:
 * 5 accepted messages per 10 seconds per (user, match), returning HTTP 429.
 * Call `reserve` before moderation and `refund` on HTTP 422 so moderation blocks
 * do NOT consume a user's valid message quota.
 */
export class ChatSlidingWindowLimiter {
  private buckets = new Map<string, number[]>();

  constructor(
    private readonly maxMessages = 5,
    private readonly windowMs = 10000
  ) {}

  private keyFor(req: Request): string {
    const userKey = req.user?.sub ?? req.ip ?? 'anon';
    const rawId = req.params.id;
    const matchId = Array.isArray(rawId) ? (rawId[0] ?? 'global') : (rawId ?? 'global');
    return `${userKey}:${matchId}`;
  }

  checkLimit(req: Request, res: Response): { allowed: boolean; key: string } {
    const key = this.keyFor(req);
    const now = Date.now();
    const cutoff = now - this.windowMs;
    const history = (this.buckets.get(key) ?? []).filter((ts) => ts > cutoff);
    this.buckets.set(key, history);

    if (history.length >= this.maxMessages) {
      const oldest = history[0];
      const retryAfterSec = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: `Rate limit exceeded: maximum ${this.maxMessages} messages per ${this.windowMs / 1000} seconds.`,
        retryAfterSeconds: retryAfterSec
      });
      return { allowed: false, key };
    }

    return { allowed: true, key };
  }

  record(key: string): void {
    const now = Date.now();
    const cutoff = now - this.windowMs;
    const history = (this.buckets.get(key) ?? []).filter((ts) => ts > cutoff);
    history.push(now);
    this.buckets.set(key, history);
  }

  /**
   * Standard Express middleware (reserves slot immediately and refunds on 422).
   */
  middleware = (req: Request, res: Response, next: NextFunction) => {
    const { allowed, key } = this.checkLimit(req, res);
    if (!allowed) return;
    const ts = Date.now();
    const history = this.buckets.get(key) ?? [];
    history.push(ts);
    this.buckets.set(key, history);

    res.on('finish', () => {
      if (res.statusCode === 422) {
        const current = this.buckets.get(key);
        if (current) {
          const idx = current.lastIndexOf(ts);
          if (idx !== -1) current.splice(idx, 1);
        }
      }
    });
    next();
  };

  reset(): void {
    this.buckets.clear();
  }
}
