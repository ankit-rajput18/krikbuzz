import pg from 'pg';
import { config } from '../config.js';

const { Pool } = pg;

export type Queryable = Pick<pg.Pool, 'query'>;

let activePool: pg.Pool | null = null;

export function createPool(connectionString = config.databaseUrl): pg.Pool {
  const isLocal =
    connectionString.includes('localhost') ||
    connectionString.includes('127.0.0.1') ||
    connectionString.includes('@postgres:');

  const pool = new Pool({
    connectionString,
    max: 20,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });

  pool.on('error', (err) => {
    console.error('[db] Unexpected idle client error:', err.message);
  });

  return pool;
}

export function getPool(): pg.Pool {
  if (!activePool) {
    activePool = createPool();
  }
  return activePool;
}

/** Allow tests to inject an alternative pool (e.g., isolated test DB or pg-mem). */
export function setPool(pool: pg.Pool): void {
  activePool = pool;
}

export async function checkDbHealth(): Promise<boolean> {
  try {
    await getPool().query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}

export async function closePool(): Promise<void> {
  if (activePool) {
    await activePool.end();
    activePool = null;
  }
}
