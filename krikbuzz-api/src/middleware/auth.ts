import { NextFunction, Request, Response } from 'express';
import { AuthError, AuthService, JwtPayload } from '../services/authService';

declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload;
    }
  }
}

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header) return null;
  const parts = header.split(' ');
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer' || !parts[1]) {
    return null;
  }
  return parts[1];
}

export function createAuthMiddleware(authService: AuthService) {
  const requireAuth = (req: Request, res: Response, next: NextFunction) => {
    const token = extractBearer(req);
    if (!token) {
      res.status(401).json({ error: 'Authentication required. Provide a Bearer token.' });
      return;
    }
    try {
      req.user = authService.verifyToken(token);
      next();
    } catch (err) {
      if (err instanceof AuthError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(401).json({ error: 'Invalid authentication token.' });
    }
  };

  const optionalAuth = (req: Request, _res: Response, next: NextFunction) => {
    const token = extractBearer(req);
    if (token) {
      try {
        req.user = authService.verifyToken(token);
      } catch {
        // Ignore invalid optional token
      }
    }
    next();
  };

  const requireAdmin = (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (req.user.role !== 'admin') {
      res.status(403).json({ error: 'Forbidden: admin role required.' });
      return;
    }
    next();
  };

  return { requireAuth, optionalAuth, requireAdmin };
}
