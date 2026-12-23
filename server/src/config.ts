import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();

function parseBool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  return value.toLowerCase() === 'true' || value === '1';
}

function parseIntEnv(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export const config = {
  port: parseIntEnv(process.env.PORT, 4000),
  instanceId: process.env.INSTANCE_ID || `api-${process.pid}`,
  corsOrigin: process.env.CORS_ORIGIN || '*',
  nodeEnv: process.env.NODE_ENV || 'development',

  databaseUrl:
    process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/krikbuzz',
  redisUrl: process.env.REDIS_URL || '',

  jwtSecret: process.env.JWT_SECRET || 'dev-krikbuzz-secret-change-in-production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',

  adminEmail: (process.env.ADMIN_EMAIL || 'admin@krikbuzz.local').toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD || 'Admin@Krikbuzz2026',
  adminName: process.env.ADMIN_NAME || 'Match Admin',

  enableSimulator: parseBool(process.env.ENABLE_SIMULATOR, true),
  simIntervalMs: parseIntEnv(process.env.SIM_INTERVAL_MS, 2500),
  demoOversPerInnings: parseIntEnv(process.env.DEMO_OVERS_PER_INNINGS, 5),
  inningsPauseMs: parseIntEnv(process.env.INNINGS_PAUSE_MS, 6000),
  loopPauseMs: parseIntEnv(process.env.LOOP_PAUSE_MS, 8000),

  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.6-flash',
  aiTimeoutMs: parseIntEnv(process.env.AI_TIMEOUT_MS, 15_000),

  chatRateLimitMax: parseIntEnv(process.env.CHAT_RATE_LIMIT_MAX, 5),
  chatRateLimitWindowMs: parseIntEnv(process.env.CHAT_RATE_LIMIT_WINDOW_MS, 10_000),
};
