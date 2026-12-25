import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.string().optional().default(''),
  JWT_SECRET: z
    .string()
    .min(32, 'JWT_SECRET must be at least 32 characters long')
    .default('dev-only-jwt-secret-change-me-in-production-32chars'),
  FRONTEND_ORIGIN: z.string().default('http://localhost:3000'),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),
  GEMINI_DAILY_QUOTA: z.coerce.number().int().min(1).max(100000).default(200),
  GROQ_API_KEY: z.string().optional().default(''),
  GROQ_MODEL: z.string().default('openai/gpt-oss-20b'),
  CRICAPI_KEY: z.string().optional().default(''),
  CRICAPI_DAILY_LIMIT: z.coerce.number().int().min(1).max(100000).default(90),
  CRICAPI_LIST_CACHE_MS: z.coerce.number().int().min(15000).max(3600000).default(300000),
  CRICAPI_DETAIL_CACHE_MS: z.coerce.number().int().min(15000).max(3600000).default(60000),
  REDIS_URL: z.string().optional().default(''),
  ADMIN_EMAIL: z.string().email().optional().or(z.literal('')).default(''),
  ADMIN_PASSWORD: z.string().min(8).max(72).optional().or(z.literal('')).default(''),
  SIMULATOR_INTERVAL_MS: z.coerce.number().int().min(50).max(60000).default(2800),
  SIMULATOR_AUTOSTART: z
    .enum(['true', 'false'])
    .optional()
    .default('true')
    .transform((v) => v === 'true'),
  USE_IN_MEMORY_STORE: z
    .enum(['true', 'false'])
    .optional()
    .default('false')
    .transform((v) => v === 'true')
});

export type AppEnv = z.infer<typeof EnvSchema>;

export function loadEnv(overrides: Partial<NodeJS.ProcessEnv> = {}): AppEnv {
  const merged = { ...process.env, ...overrides };
  const parsed = EnvSchema.parse(merged);

  if (parsed.NODE_ENV === 'production') {
    if (!merged.JWT_SECRET || merged.JWT_SECRET.length < 32) {
      throw new Error('Production requires JWT_SECRET of at least 32 characters.');
    }
    if (!parsed.USE_IN_MEMORY_STORE && !parsed.DATABASE_URL) {
      throw new Error('Production requires DATABASE_URL.');
    }
  }

  return parsed;
}

export function parseAllowedOrigins(frontendOrigin: string): string[] {
  return frontendOrigin
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}
