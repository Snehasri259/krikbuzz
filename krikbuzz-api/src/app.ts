import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { z } from 'zod';
import { AppEnv, parseAllowedOrigins } from './config/env';
import { AppStore } from './lib/store';
import { AuthService } from './services/authService';
import { MatchService } from './services/matchService';
import { MatchSimulator } from './services/simulator';
import { CricketDataAdapter } from './services/cricketDataAdapter';
import { createAuthMiddleware } from './middleware/auth';
import {
  ChatSlidingWindowLimiter,
  createAskRateLimiter,
  createAuthRateLimiter
} from './middleware/rateLimit';
import { errorHandler } from './middleware/errorHandler';
import { MatchStatus } from './domain/types';

export interface AppDependencies {
  env: AppEnv;
  store: AppStore;
  authService: AuthService;
  matchService: MatchService;
  simulator: MatchSimulator;
  externalFeed?: CricketDataAdapter;
}

const SignupSchema = z.object({
  email: z.string().trim().email().max(180),
  password: z.string().min(8, 'Password must be 8–72 characters.').max(72, 'Password must be 8–72 characters.'),
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(60)
});

const LoginSchema = z.object({
  email: z.string().trim().email().max(180),
  password: z.string().min(1).max(72)
});

const PredictionSchema = z.object({
  innings: z.coerce.number().int().min(1).max(2),
  over: z.coerce.number().int().min(1).max(20),
  bucket: z.enum(['0-5', '6-10', '11+'])
});

const ChatSchema = z.object({
  text: z.string().trim().min(1, 'Message cannot be empty.').max(280, 'Message cannot exceed 280 characters.')
});

const AskSchema = z.object({
  question: z.string().trim().min(2, 'Ask a question about the match.').max(240)
});

const SimulateSchema = z.object({
  action: z.enum(['start', 'stop', 'step']).optional()
});

function paramId(req: express.Request): string {
  const raw = req.params.id;
  return Array.isArray(raw) ? raw[0] ?? '' : raw ?? '';
}

export function createApp(deps: AppDependencies) {
  const { env, authService, matchService, simulator } = deps;
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());

  const allowedOrigins = parseAllowedOrigins(env.FRONTEND_ORIGIN);
  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow server-to-server, curl, and load tests with no Origin header
        if (!origin) return callback(null, true);
        const normalized = origin.replace(/\/+$/, '');
        if (allowedOrigins.includes(normalized)) {
          return callback(null, true);
        }
        return callback(new Error('Origin not allowed by CORS policy.'));
      },
      credentials: false,
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization']
    })
  );

  app.use(express.json({ limit: '64kb' }));

  const { requireAuth, optionalAuth, requireAdmin } = createAuthMiddleware(authService);
  const authRateLimiter = createAuthRateLimiter();
  const askRateLimiter = createAskRateLimiter();
  const chatRateLimiter = new ChatSlidingWindowLimiter(5, 10000);

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Auth routes
  app.post('/api/auth/signup', authRateLimiter, async (req, res) => {
    const body = SignupSchema.parse(req.body);
    const result = await authService.signup(body);
    res.status(201).json(result);
  });

  app.post('/api/auth/login', authRateLimiter, async (req, res) => {
    const body = LoginSchema.parse(req.body);
    const result = await authService.login(body);
    res.json(result);
  });

  app.get('/api/auth/me', requireAuth, async (req, res) => {
    const user = await deps.store.findUserById(req.user!.sub);
    if (!user) {
      res.status(401).json({ error: 'User no longer exists.' });
      return;
    }
    res.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role
      }
    });
  });

  // Matches list
  app.get('/api/matches', async (req, res) => {
    const rawStatus = typeof req.query.status === 'string' ? req.query.status : undefined;
    const validStatus: MatchStatus | undefined =
      rawStatus === 'live' || rawStatus === 'upcoming' || rawStatus === 'completed'
        ? rawStatus
        : undefined;
    const matches = await matchService.listMatches(validStatus);
    res.json({ matches });
  });

  // Balls replay endpoint
  app.get('/api/matches/:id/balls', async (req, res) => {
    const sinceRaw = typeof req.query.since === 'string' ? req.query.since : '0';
    const sinceSeq = Number.parseInt(sinceRaw, 10);
    if (!Number.isFinite(sinceSeq) || sinceSeq < 0) {
      res.status(400).json({ error: 'Query parameter "since" must be a non-negative integer.' });
      return;
    }
    const balls = await matchService.getBallsSince(paramId(req), sinceSeq);
    res.json({ balls });
  });

  // Full match snapshot (extra route for fast initial load + offline PWA cache)
  app.get('/api/matches/:id/snapshot', optionalAuth, async (req, res) => {
    const snapshot = await matchService.getSnapshot(paramId(req), req.user?.sub);
    res.json(snapshot);
  });

  // Predictions
  app.post('/api/matches/:id/predictions', requireAuth, async (req, res) => {
    const body = PredictionSchema.parse(req.body);
    const prediction = await matchService.submitPrediction(req.user!.sub, paramId(req), body);
    res.status(201).json({ prediction });
  });

  // Leaderboard
  app.get('/api/matches/:id/leaderboard', async (req, res) => {
    const leaderboard = await matchService.getLeaderboard(paramId(req));
    res.json({ leaderboard });
  });

  // Chat (5 messages / 10s -> 429, moderation -> 422)
  app.post(
    '/api/matches/:id/chat',
    requireAuth,
    chatRateLimiter.middleware,
    async (req, res) => {
      const body = ChatSchema.parse(req.body);
      const message = await matchService.postChatMessage(
        {
          id: req.user!.sub,
          name: req.user!.name,
          role: req.user!.role
        },
        paramId(req),
        body.text
      );
      res.status(201).json({ message });
    }
  );

  // Ask the Match (grounded, deterministic, zero hallucinated stats)
  app.post('/api/matches/:id/ask', askRateLimiter, async (req, res) => {
    const body = AskSchema.parse(req.body);
    const result = await matchService.askMatch(paramId(req), body.question);
    res.json(result);
  });

  // Admin simulator control (401 missing/invalid, 403 for fan)
  app.get('/api/matches/:id/simulate', requireAuth, requireAdmin, async (req, res) => {
    if (paramId(req) !== simulator.matchId) {
      res.status(404).json({ error: 'Simulator only exists for match "demo".' });
      return;
    }
    const status = await simulator.getStatusSnapshot();
    res.json({ simulator: status });
  });

  app.post('/api/matches/:id/simulate', requireAuth, requireAdmin, async (req, res) => {
    if (paramId(req) !== simulator.matchId) {
      res.status(404).json({ error: 'Simulator only exists for match "demo".' });
      return;
    }
    const body = SimulateSchema.parse(req.body ?? {});
    const action = body.action ?? (simulator.isRunning() ? 'stop' : 'start');

    if (action === 'start') {
      await simulator.start(true);
    } else if (action === 'stop') {
      await simulator.stop(true);
    } else if (action === 'step') {
      await simulator.stepOnce();
    }

    const status = await simulator.getStatusSnapshot();
    res.json({ simulator: status });
  });

  // Extra: current user predictions & points history
  app.get('/api/me/predictions', requireAuth, async (req, res) => {
    const data = await matchService.getMyPredictions(req.user!.sub);
    res.json(data);
  });

  // Optional external live feed (CricketData.org) with TTL caching & daily free-tier quota guard
  app.get('/api/external/status', (_req, res) => {
    if (!deps.externalFeed) {
      res.json({
        configured: false,
        provider: 'cricketdata.org',
        hitsToday: 0,
        dailyLimit: 90,
        remainingToday: 90
      });
      return;
    }
    res.json(deps.externalFeed.getQuotaInfo());
  });

  app.get('/api/external/matches', async (_req, res) => {
    if (!deps.externalFeed) {
      res.json({
        configured: false,
        cached: false,
        fetchedAt: null,
        matches: [],
        message: 'External feed adapter not enabled.'
      });
      return;
    }
    const result = await deps.externalFeed.getCurrentMatches();
    res.json(result);
  });

  app.get('/api/external/matches/:id', async (req, res) => {
    if (!deps.externalFeed) {
      res.status(404).json({ error: 'External feed adapter not enabled.' });
      return;
    }
    const result = await deps.externalFeed.getMatchInfo(paramId(req));
    res.json(result);
  });

  app.get('/api/external/matches/:id/scorecard', async (req, res) => {
    if (!deps.externalFeed) {
      res.status(404).json({ error: 'External feed adapter not enabled.' });
      return;
    }
    const result = await deps.externalFeed.getMatchScorecard(paramId(req));
    res.json(result);
  });

  app.use((_req, res) => {
    res.status(404).json({ error: 'Route not found.' });
  });

  app.use(errorHandler);

  return { app, chatRateLimiter };
}
