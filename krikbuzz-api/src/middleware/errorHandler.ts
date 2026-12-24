import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AuthError } from '../services/authService';
import { ServiceError } from '../services/matchService';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Validation failed',
      details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }))
    });
    return;
  }

  if (err instanceof AuthError || err instanceof ServiceError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }

  if (
    typeof err === 'object' &&
    err !== null &&
    'type' in err &&
    (err as { type?: string }).type === 'entity.too.large'
  ) {
    res.status(413).json({ error: 'Request payload is too large.' });
    return;
  }

  if (
    typeof err === 'object' &&
    err !== null &&
    'type' in err &&
    (err as { type?: string }).type === 'entity.parse.failed'
  ) {
    res.status(400).json({ error: 'Invalid JSON body.' });
    return;
  }

  console.error('[api] unhandled error:', err instanceof Error ? err.message : err);
  res.status(500).json({ error: 'Internal server error.' });
}
