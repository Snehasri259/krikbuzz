import http from 'http';
import { describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { AiClient, buildTemplateInningsSummary } from '../src/domain/commentary';
import { InMemoryStore } from '../src/lib/memoryStore';
import { seedMatchesAndSimulator } from '../src/lib/seedData';
import { MatchSimulator } from '../src/services/simulator';
import { WsHub } from '../src/services/wsHub';
import { InMemoryPubSubBus } from '../src/services/wsPubSub';

describe('G1: Multi-instance WebSocket fan-out over Pub/Sub bus', () => {
  it('delivers balls emitted on instance A to clients connected on instance B without duplicates', async () => {
    const store = new InMemoryStore();
    await store.init();
    await seedMatchesAndSimulator(store, false);

    const bus = new InMemoryPubSubBus('test:ws:fanout');
    const hubA = new WsHub(store, bus, 'instance-a');
    const hubB = new WsHub(store, bus, 'instance-b');

    const srvA = http.createServer();
    const srvB = http.createServer();
    hubA.attach(srvA);
    hubB.attach(srvB);

    await new Promise<void>((r) => srvA.listen(0, '127.0.0.1', () => r()));
    await new Promise<void>((r) => srvB.listen(0, '127.0.0.1', () => r()));
    const portA = (srvA.address() as { port: number }).port;
    const portB = (srvB.address() as { port: number }).port;

    const aiClient = new AiClient({
      geminiApiKey: '',
      geminiModel: 'gemini-2.5-flash',
      geminiDailyQuota: 200,
      groqApiKey: '',
      groqModel: 'openai/gpt-oss-20b'
    });
    const sim = new MatchSimulator(store, hubA, aiClient, 'demo', 60000);

    const receivedA: number[] = [];
    const receivedB: number[] = [];

    const openClient = (port: number, out: number[]) =>
      new Promise<WebSocket>((resolve, reject) => {
        const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&since=0`);
        ws.on('message', (raw) => {
          const msg = JSON.parse(raw.toString()) as { type: string; seq?: number };
          if (msg.type === 'ball' && typeof msg.seq === 'number') out.push(msg.seq);
          if (msg.type === 'ready') resolve(ws);
        });
        ws.on('error', reject);
      });

    const [wsA, wsB] = await Promise.all([openClient(portA, receivedA), openClient(portB, receivedB)]);

    // Emit 3 balls strictly through hubA's simulator
    for (let i = 0; i < 3; i++) {
      await sim.stepOnce();
    }
    await new Promise((r) => setTimeout(r, 120));

    expect(receivedA).toEqual([1, 2, 3]);
    expect(receivedB).toEqual([1, 2, 3]);

    wsA.close();
    wsB.close();
    await hubA.close();
    await hubB.close();
    await bus.close();
    await new Promise<void>((r) => srvA.close(() => r()));
    await new Promise<void>((r) => srvB.close(() => r()));
  });
});

describe('G2: Grounded 3-highlight innings summary', () => {
  it('builds exactly 3 factual highlights from stored balls with template fallback', async () => {
    const store = new InMemoryStore();
    await store.init();
    await seedMatchesAndSimulator(store, false);

    const aiClient = new AiClient({
      geminiApiKey: '',
      geminiModel: 'gemini-2.5-flash',
      geminiDailyQuota: 200,
      groqApiKey: '',
      groqModel: 'openai/gpt-oss-20b'
    });
    const hub = new WsHub(store);
    const sim = new MatchSimulator(store, hub, aiClient, 'demo', 60000);

    for (let i = 0; i < 6; i++) {
      await sim.stepOnce();
    }

    const match = (await store.getMatchById('demo'))!;
    const balls = await store.getCycleBalls('demo', 1);
    const summary = buildTemplateInningsSummary(match, 1, 1, balls);

    expect(summary.highlights).toHaveLength(3);
    expect(summary.source).toBe('template');
    expect(summary.scoreText).toContain(`${balls[balls.length - 1].scoreRuns}/${balls[balls.length - 1].scoreWickets}`);
    expect(summary.highlights[0]).toContain(String(balls[balls.length - 1].scoreRuns));
  });
});
