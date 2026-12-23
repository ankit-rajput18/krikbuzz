import http from 'node:http';
import crypto from 'node:crypto';
import { newDb } from 'pg-mem';
import type pg from 'pg';
import { createApp } from '../../src/app.js';
import { setPool } from '../../src/db/pool.js';
import { seedDatabase } from '../../src/db/seed.js';
import { wsHub } from '../../src/ws/hub.js';
import { resetChatRateLimits } from '../../src/services/chatService.js';

export interface TestHarness {
  server: http.Server;
  baseUrl: string;
  wsUrl: string;
  pool: pg.Pool;
  close: () => Promise<void>;
}

export async function createTestHarness(): Promise<TestHarness> {
  resetChatRateLimits();

  const memDb = newDb({ autoCreateForeignKeyIndices: true });

  // Register minimal Postgres helpers used by our schema
  memDb.public.registerFunction({
    name: 'gen_random_uuid',
    returns: memDb.public.getType('uuid' as never),
    implementation: () => crypto.randomUUID(),
    impure: true,
  });

  const pgAdapter = memDb.adapters.createPg();
  const pool = new pgAdapter.Pool() as unknown as pg.Pool;

  // pg-mem doesn't natively support FOR UPDATE lock clause in strict SQL checks?
  // Wrap pool.connect/query lightly only if needed — pg-mem parses FOR UPDATE cleanly in v3.
  setPool(pool);
  await seedDatabase(pool);

  const app = createApp();
  const server = http.createServer(app);
  wsHub.attach(server);

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const addr = server.address() as { port: number };
  return {
    server,
    baseUrl: `http://127.0.0.1:${addr.port}`,
    wsUrl: `ws://127.0.0.1:${addr.port}`,
    pool,
    close: async () => {
      await wsHub.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await pool.end().catch(() => {});
    },
  };
}
