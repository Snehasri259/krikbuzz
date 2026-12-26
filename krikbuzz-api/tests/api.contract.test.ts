import http from 'http';
import request from 'supertest';
import { WebSocket } from 'ws';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadEnv } from '../src/config/env';
import { AiClient } from '../src/domain/commentary';
import { InMemoryStore } from '../src/lib/memoryStore';
import { seedMatchesAndSimulator } from '../src/lib/seedData';
import { AuthService } from '../src/services/authService';
import { MatchService } from '../src/services/matchService';
import { MatchSimulator } from '../src/services/simulator';
import { WsHub } from '../src/services/wsHub';
import { createApp } from '../src/app';

describe('Krikbuzz Live API & WebSocket contract tests (M1–M6)', () => {
  let server: http.Server;
  let baseUrl: string;
  let wsUrl: string;
  let store: InMemoryStore;
  let wsHub: WsHub;
  let simulator: MatchSimulator;
  let fanToken: string;
  let fan2Token: string;
  let adminToken: string;
  let chatLimiterReset: () => void;

  beforeAll(async () => {
    const env = loadEnv({
      NODE_ENV: 'test',
      USE_IN_MEMORY_STORE: 'true',
      SIMULATOR_AUTOSTART: 'false',
      SIMULATOR_INTERVAL_MS: '60000',
      JWT_SECRET: 'test-jwt-secret-must-be-at-least-32-chars-long!'
    });

    store = new InMemoryStore();
    await store.init();
    await seedMatchesAndSimulator(store, false);

    const authService = new AuthService(store, env.JWT_SECRET);
    await authService.seedAdminIfConfigured('admin@krikbuzz.test', 'AdminPass123!');

    const aiClient = new AiClient({
      geminiApiKey: '',
      geminiModel: 'gemini-2.5-flash',
      geminiDailyQuota: 200,
      groqApiKey: '',
      groqModel: 'llama-3.1-8b-instant'
    });

    wsHub = new WsHub(store);
    simulator = new MatchSimulator(store, wsHub, aiClient, 'demo', 60000);
    const matchService = new MatchService(store, wsHub, aiClient);
    const { app, chatRateLimiter } = createApp({ env, store, authService, matchService, simulator });
    chatLimiterReset = () => chatRateLimiter.reset();

    server = http.createServer(app);
    wsHub.attach(server);

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;
    wsUrl = `ws://127.0.0.1:${addr.port}/ws`;
  });

  afterAll(async () => {
    await wsHub.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await store.close();
  });

  it('GET /api/health returns {"status":"ok"}', async () => {
    const res = await request(baseUrl).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('M1: signup creates fan only, login works for fan & admin, RBAC enforced', async () => {
    const s1 = await request(baseUrl)
      .post('/api/auth/signup')
      .send({ email: 'fan1@test.com', password: 'Password123!', name: 'Fan One', role: 'admin' });
    expect(s1.status).toBe(201);
    expect(s1.body.user.role).toBe('fan'); // server ignores client role escalation!
    expect(s1.body.token).toBeTruthy();
    fanToken = s1.body.token;

    const s2 = await request(baseUrl)
      .post('/api/auth/signup')
      .send({ email: 'fan2@test.com', password: 'Password123!', name: 'Fan Two' });
    expect(s2.status).toBe(201);
    fan2Token = s2.body.token;

    // Duplicate signup blocked
    const dup = await request(baseUrl)
      .post('/api/auth/signup')
      .send({ email: 'fan1@test.com', password: 'Password123!', name: 'Fan Dup' });
    expect(dup.status).toBe(409);

    // Password too short rejected
    const badPw = await request(baseUrl)
      .post('/api/auth/signup')
      .send({ email: 'short@test.com', password: '123', name: 'Short' });
    expect(badPw.status).toBe(400);

    // Login as admin
    const adminLogin = await request(baseUrl)
      .post('/api/auth/login')
      .send({ email: 'admin@krikbuzz.test', password: 'AdminPass123!' });
    expect(adminLogin.status).toBe(200);
    expect(adminLogin.body.user.role).toBe('admin');
    adminToken = adminLogin.body.token;

    // /simulate without token -> 401
    const noAuth = await request(baseUrl).post('/api/matches/demo/simulate').send({ action: 'step' });
    expect(noAuth.status).toBe(401);

    // /simulate as fan -> 403
    const fanAuth = await request(baseUrl)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ action: 'step' });
    expect(fanAuth.status).toBe(403);

    // /simulate as admin -> 200
    const admAuth = await request(baseUrl)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'step' });
    expect(admAuth.status).toBe(200);
    expect(admAuth.body.simulator.lastSeq).toBe(1);
  });

  it('M2 & M3: sequential balls persist, replay via REST and WS without duplicates', async () => {
    // Advance 4 more balls (total seq 1..5)
    for (let i = 0; i < 4; i++) {
      await simulator.stepOnce();
    }

    const restBalls = await request(baseUrl).get('/api/matches/demo/balls?since=2');
    expect(restBalls.status).toBe(200);
    expect(restBalls.body.balls.map((b: { seq: number }) => b.seq)).toEqual([3, 4, 5]);

    // Connect WS with since=1, verify balls 2..5 replayed in order, then live ball 6 arrives once
    const received: Array<{ type: string; seq?: number }> = [];
    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(`${wsUrl}?matchId=demo&since=1`);
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString()) as { type: string; seq?: number };
        if (msg.type === 'ball') received.push(msg);
        if (msg.type === 'ready') {
          void simulator.stepOnce();
        }
        if (received.length === 5) {
          ws.close();
          resolve();
        }
      });
      ws.on('error', reject);
    });

    expect(received.map((m) => m.seq)).toEqual([2, 3, 4, 5, 6]);
    expect(received.every((m) => m.type === 'ball')).toBe(true);
  });

  it('M4: next-over predictions lock, prevent duplicates, settle points, and rank leaderboard', async () => {
    // Currently in over 2? Check snapshot to see open window
    const snap = await request(baseUrl).get('/api/matches/demo/snapshot');
    const win = snap.body.predictionWindow;
    expect(win.isOpen).toBe(true);

    // Reject wrong/locked over (e.g. over 1 already started/completed)
    const latePick = await request(baseUrl)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: win.innings, over: 1, bucket: '6-10' });
    expect(latePick.status).toBe(409);

    // Valid picks for open over
    const p1 = await request(baseUrl)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: win.innings, over: win.over, bucket: '6-10' });
    expect(p1.status).toBe(201);

    const p2 = await request(baseUrl)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fan2Token}`)
      .send({ innings: win.innings, over: win.over, bucket: '0-5' });
    expect(p2.status).toBe(201);

    // Duplicate pick for same over rejected
    const dup = await request(baseUrl)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: win.innings, over: win.over, bucket: '11+' });
    expect(dup.status).toBe(409);

    // Step until target over completes so predictions settle
    for (let i = 0; i < 20; i++) {
      const b = await simulator.stepOnce();
      if (!b) break;
      const check = await request(baseUrl)
        .get('/api/me/predictions')
        .set('Authorization', `Bearer ${fanToken}`);
      if (check.body.predictions[0]?.settled) break;
    }

    const myPreds = await request(baseUrl)
      .get('/api/me/predictions')
      .set('Authorization', `Bearer ${fanToken}`);
    expect(myPreds.status).toBe(200);
    expect(myPreds.body.predictions[0].settled).toBe(true);
    expect([0, 3, 10]).toContain(myPreds.body.predictions[0].points);

    const lb = await request(baseUrl).get('/api/matches/demo/leaderboard');
    expect(lb.status).toBe(200);
    expect(lb.body.leaderboard.length).toBe(2);
    expect(lb.body.leaderboard[0].points).toBeGreaterThanOrEqual(lb.body.leaderboard[1].points);
  });

  it('M5: chat enforces moderation (422) and 5 messages per 10 s rate limit (429)', async () => {
    chatLimiterReset();

    // Unauthenticated chat rejected
    const unauth = await request(baseUrl).post('/api/matches/demo/chat').send({ text: 'Hello' });
    expect(unauth.status).toBe(401);

    // Abusive message blocked with 422 — must NOT consume a rate-limit slot
    const abuse = await request(baseUrl)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'You asshole bowler' });
    expect(abuse.status).toBe(422);

    // Immediately send 5 valid messages without resetting limiter — all 5 must succeed (201), 6th => 429
    for (let i = 1; i <= 5; i++) {
      const ok = await request(baseUrl)
        .post('/api/matches/demo/chat')
        .set('Authorization', `Bearer ${fanToken}`)
        .send({ text: `Great shot #${i}!` });
      expect(ok.status).toBe(201);
    }

    const blocked = await request(baseUrl)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'One too many!' });
    expect(blocked.status).toBe(429);

    // Concurrent burst: 8 simultaneous valid messages must yield exactly 5× 201 and 3× 429
    chatLimiterReset();
    const burst = await Promise.all(
      Array.from({ length: 8 }, (_, idx) =>
        request(baseUrl)
          .post('/api/matches/demo/chat')
          .set('Authorization', `Bearer ${fanToken}`)
          .send({ text: `Concurrent shot #${idx + 1}!` })
      )
    );
    const statuses = burst.map((r) => r.status);
    expect(statuses.filter((s) => s === 201)).toHaveLength(5);
    expect(statuses.filter((s) => s === 429)).toHaveLength(3);
  });

  it('M6: Ask the Match returns grounded score and refuses unknown questions', async () => {
    const score = await request(baseUrl)
      .post('/api/matches/demo/ask')
      .send({ question: 'What is the current score and run rate?' });
    expect(score.status).toBe(200);
    expect(score.body.refused).toBe(false);
    expect(score.body.answer).toMatch(/\d+\/\d+/);

    const refuse = await request(baseUrl)
      .post('/api/matches/demo/ask')
      .send({ question: 'What is the weather in London tomorrow?' });
    expect(refuse.status).toBe(200);
    expect(refuse.body.refused).toBe(true);
  });

  it('never exposes planned future balls in snapshot or matches', async () => {
    const snap = await request(baseUrl).get('/api/matches/demo/snapshot');
    expect(snap.status).toBe(200);
    const jsonText = JSON.stringify(snap.body);
    expect(jsonText).not.toContain('plannedJson');
    expect(jsonText).not.toContain('plannedBuffer');
    expect(snap.body.match.simulated).toBe(true);
  });
});
