import 'dotenv/config';
import { PrismaStore } from '../src/lib/prismaStore';
import { seedMatchesAndSimulator } from '../src/lib/seedData';
import { AuthService } from '../src/services/authService';

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required to run prisma seed.');
  }
  const store = new PrismaStore(databaseUrl);
  await store.init();
  await seedMatchesAndSimulator(store, process.env.SIMULATOR_AUTOSTART !== 'false');

  const jwtSecret =
    process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32
      ? process.env.JWT_SECRET
      : 'seed-temporary-secret-not-used-in-runtime-32ch';
  const auth = new AuthService(store, jwtSecret);

  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    await auth.seedAdminIfConfigured(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
    console.log(`Seeded admin user: ${process.env.ADMIN_EMAIL}`);
  } else {
    console.log('ADMIN_EMAIL / ADMIN_PASSWORD not set; skipped admin user creation.');
  }

  console.log('Seeded matches and demo simulator state.');
  await store.close();
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
