import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import type pg from 'pg';
import { config } from '../config.js';
import { closePool, getPool } from './pool.js';
import { runMigrations } from './migrate.js';

export async function seedDatabase(pool: pg.Pool = getPool()): Promise<void> {
  await runMigrations(pool);

  // 1. Seed admin account idempotently
  const existingAdmin = await pool.query('SELECT id FROM users WHERE email = $1', [
    config.adminEmail,
  ]);

  if (existingAdmin.rowCount === 0) {
    const hash = await bcrypt.hash(config.adminPassword, 10);
    await pool.query(
      `INSERT INTO users (id, email, password_hash, name, role)
       VALUES ($1, $2, $3, $4, 'admin')
       ON CONFLICT (email) DO NOTHING`,
      [crypto.randomUUID(), config.adminEmail, hash, config.adminName],
    );
    console.log(`[seed] Seeded admin account: ${config.adminEmail}`);
  }

  // 2. Seed always-live 'demo' match
  await pool.query(
    `INSERT INTO matches (
       id, title, short_title, team_a, team_b, team_a_short, team_b_short,
       venue, format, overs_per_innings, status, loop_number, current_innings, is_demo
     ) VALUES (
       'demo',
       'Mumbai Mavericks vs Bengaluru Strikers',
       'MUM vs BLR',
       'Mumbai Mavericks',
       'Bengaluru Strikers',
       'MUM',
       'BLR',
       'Wankhede Stadium, Mumbai',
       $1,
       $2,
       'live',
       1,
       1,
       TRUE
     )
     ON CONFLICT (id) DO NOTHING`,
    [`${config.demoOversPerInnings}-Over Live Sim`, config.demoOversPerInnings],
  );

  // 3. Seed a secondary featured upcoming match so the match switcher feels authentic
  await pool.query(
    `INSERT INTO matches (
       id, title, short_title, team_a, team_b, team_a_short, team_b_short,
       venue, format, overs_per_innings, status, loop_number, current_innings, is_demo
     ) VALUES (
       'chennai-kolkata',
       'Chennai Kings vs Kolkata Knights',
       'CHE vs KOL',
       'Chennai Kings',
       'Kolkata Knights',
       'CHE',
       'KOL',
       'M. A. Chidambaram Stadium, Chennai',
       'T20 Exhibition',
       20,
       'upcoming',
       1,
       1,
       FALSE
     )
     ON CONFLICT (id) DO NOTHING`,
  );
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  seedDatabase()
    .then(() => {
      console.log('[seed] Seeding complete.');
    })
    .catch((err) => {
      console.error('[seed] Failed:', err);
      process.exitCode = 1;
    })
    .finally(async () => {
      await closePool();
    });
}
