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
 * 5 messages per 10 seconds per (user, match), returning HTTP 429.
 */
export class ChatSlidingWindowLimiter {
  private buckets = new Map<string, number[]>();

  constructor(
    private readonly maxMessages = 5,
    private readonly windowMs = 10000
  ) {}

  middleware = (req: Request, res: Response, next: NextFunction) => {
    const userKey = req.user?.sub ?? req.ip ?? 'anon';
    const rawId = req.params.id;
    const matchId = Array.isArray(rawId) ? (rawId[0] ?? 'global') : (rawId ?? 'global');
    const key = `${userKey}:${matchId}`;
    const now = Date.now();
    const cutoff = now - this.windowMs;

    const history = (this.buckets.get(key) ?? []).filter((ts) => ts > cutoff);
    if (history.length >= this.maxMessages) {
      const oldest = history[0];
      const retryAfterSec = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: `Rate limit exceeded: maximum ${this.maxMessages} messages per ${this.windowMs / 1000} seconds.`,
        retryAfterSeconds: retryAfterSec
      });
      return;
    }

    history.push(now);
    this.buckets.set(key, history);
    next();
  };

  reset(): void {
    this.buckets.clear();
  }
}
