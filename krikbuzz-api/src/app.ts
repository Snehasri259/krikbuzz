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

const UpdateProfileSchema = z.object({
  name: z.string().trim().min(2).max(60)
});

const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(72),
  newPassword: z.string().min(8, 'New password must be 8–72 characters.').max(72)
});

const CreateMatchSchema = z.object({
  id: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9-]{1,47}$/, 'Match ID must be 2–48 lowercase letters, digits, or hyphens.'),
  title: z.string().trim().min(3).max(120),
  shortTitle: z.string().trim().min(2).max(40),
  venue: z.string().trim().min(2).max(120),
  format: z.enum(['T20', 'ODI', 'TEST']).default('T20'),
  status: z.enum(['live', 'upcoming', 'completed']).default('upcoming'),
  simulated: z.boolean().default(true),
  teamAName: z.string().trim().min(2).max(60),
  teamAShort: z.string().trim().min(2).max(6).toUpperCase(),
  teamBName: z.string().trim().min(2).max(60),
  teamBShort: z.string().trim().min(2).max(6).toUpperCase(),
  tossText: z.string().trim().max(140).default('Toss pending'),
  startTime: z.string().datetime().optional(),
  summaryText: z.string().trim().max(160).default(''),
  target: z.coerce.number().int().min(1).max(1000).nullable().optional()
});

const UpdateMatchSchema = CreateMatchSchema.omit({ id: true }).partial();

const ManualScoreSchema = z.object({
  innings: z.coerce.number().int().min(1).max(4).default(1),
  runsBat: z.coerce.number().int().min(0).max(6).default(0),
  extrasRuns: z.coerce.number().int().min(0).max(5).default(0),
  extraType: z.enum(['wide', 'noball']).nullable().default(null),
  isWicket: z.boolean().default(false),
  wicketType: z.enum(['bowled', 'caught', 'lbw', 'run out', 'stumped']).nullable().default(null),
  batter: z.string().trim().min(1).max(60),
  nonStriker: z.string().trim().min(1).max(60).default('Partner'),
  bowler: z.string().trim().min(1).max(60),
  dismissed: z.string().trim().max(60).nullable().default(null),
  teamBatting: z.string().trim().min(2).max(6).toUpperCase(),
  commentary: z.string().trim().min(2).max(240),
  summaryText: z.string().trim().max(160).optional()
});

const UpdateRoleSchema = z.object({
  role: z.enum(['fan', 'admin'])
});

const AnnouncementSchema = z.object({
  title: z.string().trim().min(2).max(90),
  body: z.string().trim().min(2).max(260),
  kind: z.enum(['announcement', 'wicket', 'match_start', 'match_result']).default('announcement'),
  matchId: z.string().trim().max(64).optional()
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
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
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

  // Chat (5 accepted messages / 10s -> 429, moderation -> 422 without consuming quota)
  app.post('/api/matches/:id/chat', requireAuth, async (req, res) => {
    const body = ChatSchema.parse(req.body);
    const check = chatRateLimiter.checkLimit(req, res);
    if (!check.allowed) return;

    const message = await matchService.postChatMessage(
      {
        id: req.user!.sub,
        name: req.user!.name,
        role: req.user!.role
      },
      paramId(req),
      body.text
    );
    chatRateLimiter.record(check.key);
    res.status(201).json({ message });
  });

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

  // G2: Innings summaries (3 grounded highlights)
  app.get('/api/matches/:id/summaries', async (req, res) => {
    const summaries = await matchService.getInningsSummaries(paramId(req));
    res.json({ summaries });
  });

  // Profile update & password change
  app.patch('/api/auth/me', requireAuth, async (req, res) => {
    const body = UpdateProfileSchema.parse(req.body);
    const user = await authService.updateProfileName(req.user!.sub, body.name);
    res.json({ user });
  });

  app.patch('/api/auth/password', requireAuth, authRateLimiter, async (req, res) => {
    const body = ChangePasswordSchema.parse(req.body);
    await authService.changePassword(req.user!.sub, body.currentPassword, body.newPassword);
    res.json({ ok: true });
  });

  // Global leaderboard & live notifications
  app.get('/api/leaderboard', async (_req, res) => {
    const leaderboard = await matchService.getGlobalLeaderboard();
    res.json({ leaderboard });
  });

  app.get('/api/notifications', async (_req, res) => {
    const result = await matchService.getNotifications();
    res.json(result);
  });

  // Admin Control Centre APIs (strictly server-enforced RBAC)
  app.get('/api/admin/overview', requireAuth, requireAdmin, async (_req, res) => {
    const overview = await matchService.getAdminOverview();
    const simulatorStatus = await simulator.getStatusSnapshot().catch(() => null);
    res.json({ overview, simulator: simulatorStatus });
  });

  app.post('/api/admin/matches', requireAuth, requireAdmin, async (req, res) => {
    const body = CreateMatchSchema.parse(req.body);
    const match = await matchService.createMatch({
      ...body,
      startTime: body.startTime ? new Date(body.startTime) : new Date(),
      target: body.target ?? null
    });
    res.status(201).json({ match });
  });

  app.patch('/api/admin/matches/:id', requireAuth, requireAdmin, async (req, res) => {
    const body = UpdateMatchSchema.parse(req.body);
    const { startTime, ...rest } = body;
    const match = await matchService.updateMatch(paramId(req), {
      ...rest,
      ...(startTime ? { startTime: new Date(startTime) } : {})
    });
    res.json({ match });
  });

  app.delete('/api/admin/matches/:id', requireAuth, requireAdmin, async (req, res) => {
    await matchService.deleteMatch(paramId(req));
    res.json({ ok: true });
  });

  app.post('/api/admin/matches/:id/score', requireAuth, requireAdmin, async (req, res) => {
    const body = ManualScoreSchema.parse(req.body);
    const result = await matchService.recordManualScore(paramId(req), body);
    res.status(201).json(result);
  });

  app.get('/api/admin/users', requireAuth, requireAdmin, async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const users = await deps.store.listUsers(q);
    res.json({
      users: users.map((u) => ({
        id: u.id,
        email: u.email,
        name: u.name,
        role: u.role,
        createdAt: u.createdAt.toISOString(),
        predictionsCount: u.predictionsCount,
        chatCount: u.chatCount
      }))
    });
  });

  app.patch('/api/admin/users/:id/role', requireAuth, requireAdmin, async (req, res) => {
    const targetId = paramId(req);
    const body = UpdateRoleSchema.parse(req.body);
    if (targetId === req.user!.sub && body.role !== 'admin') {
      res.status(400).json({ error: 'You cannot demote your own admin account.' });
      return;
    }
    const updated = await deps.store.updateUserRole(targetId, body.role);
    res.json({
      user: {
        id: updated.id,
        email: updated.email,
        name: updated.name,
        role: updated.role
      }
    });
  });

  app.get('/api/admin/chat', requireAuth, requireAdmin, async (req, res) => {
    const matchId = typeof req.query.matchId === 'string' && req.query.matchId.trim() ? req.query.matchId.trim() : undefined;
    const messages = await matchService.listChatForAdmin(matchId);
    res.json({ messages });
  });

  app.delete('/api/admin/chat/:id', requireAuth, requireAdmin, async (req, res) => {
    const deleted = await matchService.deleteChatMessage(paramId(req));
    res.json({ deleted });
  });

  app.post('/api/admin/announcements', requireAuth, requireAdmin, async (req, res) => {
    const body = AnnouncementSchema.parse(req.body);
    const notification = matchService.publishAnnouncement(body);
    res.status(201).json({ notification });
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

  // Additional quota-safe CricketData.org endpoints (countries, series, matches, players)
  app.get('/api/external/countries', async (req, res) => {
    if (!deps.externalFeed) {
      res.json({ configured: false, cached: false, fallback: true, data: [] });
      return;
    }
    const offset = Number.parseInt(String(req.query.offset ?? '0'), 10) || 0;
    const result = await deps.externalFeed.fetchCachedEndpoint('countries', { offset }, 24 * 60 * 60 * 1000);
    res.json(result);
  });

  app.get('/api/external/series', async (req, res) => {
    if (!deps.externalFeed) {
      res.json({ configured: false, cached: false, fallback: true, data: [] });
      return;
    }
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const offset = Number.parseInt(String(req.query.offset ?? '0'), 10) || 0;
    const result = await deps.externalFeed.fetchCachedEndpoint('series', { search, offset }, 30 * 60 * 1000);
    res.json(result);
  });

  app.get('/api/external/series/:id', async (req, res) => {
    if (!deps.externalFeed) {
      res.status(404).json({ error: 'External feed adapter not enabled.' });
      return;
    }
    const result = await deps.externalFeed.fetchCachedEndpoint('series_info', { id: paramId(req) }, 15 * 60 * 1000);
    res.json(result);
  });

  app.get('/api/external/all-matches', async (req, res) => {
    if (!deps.externalFeed) {
      res.json({ configured: false, cached: false, fallback: true, data: [] });
      return;
    }
    const offset = Number.parseInt(String(req.query.offset ?? '0'), 10) || 0;
    const result = await deps.externalFeed.fetchCachedEndpoint('matches', { offset }, 10 * 60 * 1000);
    res.json(result);
  });

  app.get('/api/external/players', async (req, res) => {
    if (!deps.externalFeed) {
      res.json({ configured: false, cached: false, fallback: true, data: [] });
      return;
    }
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const offset = Number.parseInt(String(req.query.offset ?? '0'), 10) || 0;
    const result = await deps.externalFeed.fetchCachedEndpoint('players', { search, offset }, 15 * 60 * 1000);
    res.json(result);
  });

  app.get('/api/external/players/:id', async (req, res) => {
    if (!deps.externalFeed) {
      res.status(404).json({ error: 'External feed adapter not enabled.' });
      return;
    }
    const result = await deps.externalFeed.fetchCachedEndpoint('players_info', { id: paramId(req) }, 15 * 60 * 1000);
    res.json(result);
  });

  app.use((_req, res) => {
    res.status(404).json({ error: 'Route not found.' });
  });

  app.use(errorHandler);

  return { app, chatRateLimiter };
}
