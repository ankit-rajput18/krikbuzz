import { fileURLToPath } from 'node:url';
import path from 'node:path';
import type pg from 'pg';
import { closePool, getPool } from './pool.js';

export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'fan' CHECK (role IN ('fan', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  short_title TEXT NOT NULL,
  team_a TEXT NOT NULL,
  team_b TEXT NOT NULL,
  team_a_short TEXT NOT NULL,
  team_b_short TEXT NOT NULL,
  venue TEXT NOT NULL,
  format TEXT NOT NULL DEFAULT 'T5 Demo',
  overs_per_innings INT NOT NULL DEFAULT 5,
  status TEXT NOT NULL DEFAULT 'live' CHECK (status IN ('live', 'innings_break', 'completed', 'upcoming')),
  loop_number INT NOT NULL DEFAULT 1,
  current_innings INT NOT NULL DEFAULT 1 CHECK (current_innings IN (1, 2)),
  target INT,
  last_seq INT NOT NULL DEFAULT 0,
  result_text TEXT,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  sim_paused BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS balls (
  id UUID PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  loop_number INT NOT NULL DEFAULT 1,
  seq INT NOT NULL,
  innings INT NOT NULL CHECK (innings IN (1, 2)),
  over_number INT NOT NULL,
  ball_in_over INT NOT NULL,
  is_legal BOOLEAN NOT NULL,
  batting_team TEXT NOT NULL,
  bowling_team TEXT NOT NULL,
  batsman TEXT NOT NULL,
  non_striker TEXT NOT NULL,
  bowler TEXT NOT NULL,
  runs_batter INT NOT NULL DEFAULT 0,
  runs_extra INT NOT NULL DEFAULT 0,
  total_runs INT NOT NULL DEFAULT 0,
  extra_type TEXT NOT NULL DEFAULT 'none' CHECK (extra_type IN ('none', 'wide', 'no_ball', 'bye', 'leg_bye')),
  is_wicket BOOLEAN NOT NULL DEFAULT FALSE,
  wicket_type TEXT,
  dismissed_player TEXT,
  commentary TEXT,
  commentary_source TEXT CHECK (commentary_source IN ('gemini', 'fallback') OR commentary_source IS NULL),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (match_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_balls_match_seq ON balls (match_id, seq ASC);
CREATE INDEX IF NOT EXISTS idx_balls_match_loop_innings ON balls (match_id, loop_number, innings, seq ASC);

CREATE TABLE IF NOT EXISTS predictions (
  id UUID PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  loop_number INT NOT NULL DEFAULT 1,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  innings INT NOT NULL CHECK (innings IN (1, 2)),
  over_number INT NOT NULL,
  bucket TEXT NOT NULL CHECK (bucket IN ('0-5', '6-10', '11+')),
  actual_runs INT,
  actual_bucket TEXT CHECK (actual_bucket IN ('0-5', '6-10', '11+') OR actual_bucket IS NULL),
  points INT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'scored')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (match_id, loop_number, user_id, innings, over_number)
);

CREATE INDEX IF NOT EXISTS idx_predictions_match_lookup ON predictions (match_id, loop_number, innings, over_number, status);

CREATE TABLE IF NOT EXISTS chat_messages (
  id UUID PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_name TEXT NOT NULL,
  user_role TEXT NOT NULL DEFAULT 'fan',
  text TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_match_created ON chat_messages (match_id, created_at DESC);

CREATE TABLE IF NOT EXISTS innings_summaries (
  id UUID PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  loop_number INT NOT NULL DEFAULT 1,
  innings INT NOT NULL CHECK (innings IN (1, 2)),
  batting_team TEXT NOT NULL,
  bowling_team TEXT NOT NULL,
  total_runs INT NOT NULL,
  total_wickets INT NOT NULL,
  overs TEXT NOT NULL,
  summary_text TEXT NOT NULL,
  highlights_json JSONB NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('gemini', 'fallback')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (match_id, loop_number, innings)
);
`;

export async function runMigrations(pool: pg.Pool = getPool()): Promise<void> {
  await pool.query(SCHEMA_SQL);
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  runMigrations()
    .then(() => {
      console.log('[migrate] Database schema is up to date.');
    })
    .catch((err) => {
      console.error('[migrate] Failed:', err);
      process.exitCode = 1;
    })
    .finally(async () => {
      await closePool();
    });
}
