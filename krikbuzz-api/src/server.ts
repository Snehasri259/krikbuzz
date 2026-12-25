import http from 'http';
import { loadEnv } from './config/env';
import { AiClient } from './domain/commentary';
import { InMemoryStore } from './lib/memoryStore';
import { PrismaStore } from './lib/prismaStore';
import { seedMatchesAndSimulator } from './lib/seedData';
import { AppStore } from './lib/store';
import { AuthService } from './services/authService';
import { MatchService } from './services/matchService';
import { MatchSimulator } from './services/simulator';
import { CricketDataAdapter } from './services/cricketDataAdapter';
import { WsHub } from './services/wsHub';
import { RedisPubSubBus } from './services/wsPubSub';
import { createApp } from './app';

async function bootstrap() {
  const env = loadEnv();

  const store: AppStore =
    env.USE_IN_MEMORY_STORE || !env.DATABASE_URL
      ? new InMemoryStore()
      : new PrismaStore(env.DATABASE_URL);

  if (store instanceof InMemoryStore && env.NODE_ENV === 'production') {
    throw new Error('Cannot use in-memory store in production.');
  }

  await store.init();
  await seedMatchesAndSimulator(store, env.SIMULATOR_AUTOSTART);

  const authService = new AuthService(store, env.JWT_SECRET);
  await authService.seedAdminIfConfigured(env.ADMIN_EMAIL, env.ADMIN_PASSWORD);

  const aiClient = new AiClient({
    geminiApiKey: env.GEMINI_API_KEY,
    geminiModel: env.GEMINI_MODEL,
    geminiDailyQuota: env.GEMINI_DAILY_QUOTA,
    groqApiKey: env.GROQ_API_KEY,
    groqModel: env.GROQ_MODEL
  });

  const pubSub = env.REDIS_URL ? new RedisPubSubBus(env.REDIS_URL) : undefined;
  const wsHub = new WsHub(store, pubSub);
  const simulator = new MatchSimulator(store, wsHub, aiClient, 'demo', env.SIMULATOR_INTERVAL_MS);
  const matchService = new MatchService(store, wsHub, aiClient);
  matchService.setSummariesProvider(() => simulator.getInningsSummaries());
  const externalFeed = new CricketDataAdapter({
    apiKey: env.CRICAPI_KEY,
    dailyLimit: env.CRICAPI_DAILY_LIMIT,
    listCacheMs: env.CRICAPI_LIST_CACHE_MS,
    detailCacheMs: env.CRICAPI_DETAIL_CACHE_MS,
    onLiveUpdate: (m) => wsHub.broadcastExternalMatchUpdate(m)
  });

  const { app } = createApp({ env, store, authService, matchService, simulator, externalFeed });
  const server = http.createServer(app);
  wsHub.attach(server);

  await simulator.resumeFromPersistedState();

  server.listen(env.PORT, () => {
    console.log(
      `[krikbuzz-api] listening on :${env.PORT} | store=${
        store instanceof PrismaStore ? 'postgres' : 'memory'
      } | wsCluster=${wsHub.getClusterMode()} | simRunning=${simulator.isRunning()}`
    );
  });

  const shutdown = async () => {
    console.log('[krikbuzz-api] shutting down...');
    await simulator.stop(false).catch(() => undefined);
    await wsHub.close();
    if (pubSub) await pubSub.close();
    server.close();
    await store.close();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

bootstrap().catch((err) => {
  console.error('[krikbuzz-api] failed to start:', err);
  process.exit(1);
});
