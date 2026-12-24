import http from 'http';
import { WebSocket } from 'ws';
import { loadEnv } from '../src/config/env';
import { AiClient } from '../src/domain/commentary';
import { InMemoryStore } from '../src/lib/memoryStore';
import { seedMatchesAndSimulator } from '../src/lib/seedData';
import { AuthService } from '../src/services/authService';
import { MatchService } from '../src/services/matchService';
import { MatchSimulator } from '../src/services/simulator';
import { WsHub } from '../src/services/wsHub';
import { createApp } from '../src/app';

interface ClientMetrics {
  id: number;
  receivedSeqs: number[];
  latenciesMs: number[];
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

async function runLoadTest() {
  const clientCount = 50;
  const liveBallsToEmit = 10;
  const externalUrl = process.env.LOADTEST_WS_URL;

  let server: http.Server | null = null;
  let wsHub: WsHub | null = null;
  let simulator: MatchSimulator | null = null;
  let wsBase = externalUrl;

  if (!wsBase) {
    const env = loadEnv({
      NODE_ENV: 'test',
      USE_IN_MEMORY_STORE: 'true',
      SIMULATOR_AUTOSTART: 'false',
      SIMULATOR_INTERVAL_MS: '60000'
    });
    const store = new InMemoryStore();
    await store.init();
    await seedMatchesAndSimulator(store, false);
    const aiClient = new AiClient({
      geminiApiKey: '',
      geminiModel: 'gemini-2.5-flash',
      geminiDailyQuota: 200,
      groqApiKey: '',
      groqModel: 'llama-3.1-8b-instant'
    });
    wsHub = new WsHub(store);
    simulator = new MatchSimulator(store, wsHub, aiClient, 'demo', 60000);
    const authService = new AuthService(store, env.JWT_SECRET);
    const matchService = new MatchService(store, wsHub, aiClient);
    const { app } = createApp({ env, store, authService, matchService, simulator });
    server = http.createServer(app);
    wsHub.attach(server);

    await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address() as { port: number };
    wsBase = `ws://127.0.0.1:${addr.port}/ws?matchId=demo`;

    // Pre-emit 5 balls so reconnect replay can also be tested
    for (let i = 0; i < 5; i++) {
      await simulator.stepOnce();
    }
  }

  console.log(`Connecting ${clientCount} WebSocket clients to ${wsBase}&since=5 ...`);

  const emitTimes = new Map<number, number>();
  const metrics: ClientMetrics[] = [];
  const sockets: WebSocket[] = [];

  await Promise.all(
    Array.from({ length: clientCount }, (_, idx) => {
      return new Promise<void>((resolve, reject) => {
        const m: ClientMetrics = { id: idx, receivedSeqs: [], latenciesMs: [] };
        metrics.push(m);
        const ws = new WebSocket(`${wsBase}&since=5`);
        sockets.push(ws);
        ws.on('message', (raw) => {
          const msg = JSON.parse(raw.toString()) as { type: string; seq?: number };
          if (msg.type === 'ball' && typeof msg.seq === 'number') {
            m.receivedSeqs.push(msg.seq);
            const sentAt = emitTimes.get(msg.seq);
            if (sentAt !== undefined) {
              m.latenciesMs.push(Date.now() - sentAt);
            }
          } else if (msg.type === 'ready') {
            resolve();
          }
        });
        ws.on('error', reject);
      });
    })
  );

  // Emit live balls across all 50 connected clients
  const targetSeqs: number[] = [];
  if (simulator) {
    for (let i = 0; i < liveBallsToEmit; i++) {
      const start = Date.now();
      const ball = await simulator.stepOnce();
      if (ball) {
        emitTimes.set(ball.seq, start);
        targetSeqs.push(ball.seq);
      }
      await new Promise((r) => setTimeout(r, 80));
    }
  }

  // Wait briefly for all frames to arrive
  await new Promise((r) => setTimeout(r, 500));

  // Verify ALL 50 clients received every live ball in exact order with no duplicates
  let missingClients = 0;
  let dupClients = 0;
  let orderErrors = 0;
  const allLatencies: number[] = [];

  for (const m of metrics) {
    const unique = new Set(m.receivedSeqs);
    if (unique.size !== m.receivedSeqs.length) dupClients++;
    for (let i = 1; i < m.receivedSeqs.length; i++) {
      if (m.receivedSeqs[i] <= m.receivedSeqs[i - 1]) orderErrors++;
    }
    for (const seq of targetSeqs) {
      if (!unique.has(seq)) {
        missingClients++;
        break;
      }
    }
    allLatencies.push(...m.latenciesMs);
  }

  // Test RECONNECT replay: client disconnects at seq=8, 4 more balls happen, reconnects with since=8
  let replayPass = true;
  let replayReceived: number[] = [];
  if (simulator) {
    const lastBeforeDisconnect = 8;
    const reconnectTargetSeqs: number[] = [];
    for (let i = 0; i < 4; i++) {
      const b = await simulator.stepOnce();
      if (b) reconnectTargetSeqs.push(b.seq);
    }

    replayReceived = await new Promise<number[]>((resolve, reject) => {
      const seqs: number[] = [];
      const rws = new WebSocket(`${wsBase}&since=${lastBeforeDisconnect}`);
      rws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString()) as { type: string; seq?: number };
        if (msg.type === 'ball' && typeof msg.seq === 'number') {
          seqs.push(msg.seq);
        } else if (msg.type === 'ready') {
          rws.close();
          resolve(seqs);
        }
      });
      rws.on('error', reject);
    });

    const uniqueReplay = new Set(replayReceived);
    const strictlyOrdered = replayReceived.every((v, i, arr) => i === 0 || v > arr[i - 1]);
    const expectedAll = [];
    for (let s = lastBeforeDisconnect + 1; s <= reconnectTargetSeqs[reconnectTargetSeqs.length - 1]; s++) {
      expectedAll.push(s);
    }
    replayPass =
      strictlyOrdered &&
      uniqueReplay.size === replayReceived.length &&
      expectedAll.every((s) => uniqueReplay.has(s));
  }

  for (const ws of sockets) ws.close();
  if (wsHub) await wsHub.close();
  if (server) await new Promise<void>((r) => server!.close(() => r()));

  const p50 = percentile(allLatencies, 50);
  const p95 = percentile(allLatencies, 95);
  const max = allLatencies.length > 0 ? Math.max(...allLatencies) : 0;

  console.log('\n=== KRIKBUZZ 50-CLIENT WEBSOCKET LOAD TEST REPORT ===');
  console.log(`Clients connected:    ${clientCount}`);
  console.log(`Live balls emitted:   ${liveBallsToEmit} (seqs ${targetSeqs[0]}..${targetSeqs[targetSeqs.length - 1]})`);
  console.log(`Total deliveries:     ${allLatencies.length}`);
  console.log(`Latency p50:          ${p50} ms`);
  console.log(`Latency p95:          ${p95} ms`);
  console.log(`Latency max:          ${max} ms`);
  console.log(`Missing clients:      ${missingClients}`);
  console.log(`Duplicate clients:    ${dupClients}`);
  console.log(`Ordering errors:      ${orderErrors}`);
  console.log(`Reconnect replay:     ${replayPass ? 'PASS' : 'FAIL'} (replayed seqs: ${replayReceived.join(',')})`);
  console.log(`SLA (<1000 ms):       ${max < 1000 ? 'PASS' : 'FAIL'}`);

  if (missingClients > 0 || dupClients > 0 || orderErrors > 0 || !replayPass || max >= 1000) {
    process.exit(1);
  }
}

runLoadTest().catch((err) => {
  console.error('Load test failed:', err);
  process.exit(1);
});
