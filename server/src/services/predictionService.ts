import crypto from 'node:crypto';
import type pg from 'pg';
import { getPool } from '../db/pool.js';
import { mapPredictionRow } from '../db/mappers.js';
import { HttpError } from './authService.js';
import type {
  LeaderboardEntry,
  PredictionBucket,
  PredictionRecord,
} from '../types.js';

export const VALID_BUCKETS: PredictionBucket[] = ['0-5', '6-10', '11+'];

const BUCKET_INDEX: Record<PredictionBucket, number> = {
  '0-5': 0,
  '6-10': 1,
  '11+': 2,
};

export function bucketForRuns(runs: number): PredictionBucket {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function scorePrediction(
  predicted: PredictionBucket,
  actualRuns: number,
): { actualBucket: PredictionBucket; points: number } {
  const actualBucket = bucketForRuns(actualRuns);
  const diff = Math.abs(BUCKET_INDEX[predicted] - BUCKET_INDEX[actualBucket]);
  const points = diff === 0 ? 10 : diff === 1 ? 3 : 0;
  return { actualBucket, points };
}

export function isOverLocked(
  currentInnings: 1 | 2,
  startedOverInCurrentInnings: number,
  targetInnings: 1 | 2,
  targetOver: number,
): boolean {
  if (targetInnings < currentInnings) return true;
  if (targetInnings === currentInnings && targetOver <= startedOverInCurrentInnings) {
    return true;
  }
  return false;
}

export async function createPrediction(input: {
  matchId: string;
  userId: string;
  innings: 1 | 2;
  over: number;
  bucket: PredictionBucket;
}): Promise<PredictionRecord> {
  if (!VALID_BUCKETS.includes(input.bucket)) {
    throw new HttpError(400, 'Bucket must be one of: 0-5, 6-10, 11+', 'INVALID_BUCKET');
  }

  const pool = getPool();
  const matchRes = await pool.query(
    `SELECT id, loop_number, current_innings, overs_per_innings, status
     FROM matches WHERE id = $1`,
    [input.matchId],
  );
  if (!matchRes.rowCount || matchRes.rowCount === 0) {
    throw new HttpError(404, 'Match not found', 'MATCH_NOT_FOUND');
  }

  const match = matchRes.rows[0];
  const loopNumber = Number(match.loop_number);
  const currentInnings = Number(match.current_innings) as 1 | 2;
  const oversPerInnings = Number(match.overs_per_innings);
  const status = String(match.status);

  if (input.over < 1 || input.over > oversPerInnings) {
    throw new HttpError(
      400,
      `Over must be between 1 and ${oversPerInnings}`,
      'INVALID_OVER',
    );
  }

  if (status === 'completed') {
    throw new HttpError(409, 'Match is completed; predictions are locked', 'OVER_LOCKED');
  }

  // Check highest over that has ALREADY started in the target innings for the current loop.
  const startedRes = await pool.query(
    `SELECT COALESCE(MAX(over_number), 0) AS started_over
     FROM balls
     WHERE match_id = $1 AND loop_number = $2 AND innings = $3`,
    [input.matchId, loopNumber, input.innings],
  );
  const startedOver = Number(startedRes.rows[0].started_over);

  if (input.innings < currentInnings || startedOver >= input.over) {
    throw new HttpError(
      409,
      `Over ${input.over} of innings ${input.innings} has already started and predictions are locked`,
      'OVER_LOCKED',
    );
  }

  // Prevent duplicate predictions per fan per over per loop
  try {
    const inserted = await pool.query(
      `INSERT INTO predictions (
         id, match_id, loop_number, user_id, innings, over_number, bucket, status
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')
       RETURNING *`,
      [
        crypto.randomUUID(),
        input.matchId,
        loopNumber,
        input.userId,
        input.innings,
        input.over,
        input.bucket,
      ],
    );
    return mapPredictionRow(inserted.rows[0]);
  } catch (err: unknown) {
    const pgErr = err as { code?: string };
    if (pgErr && pgErr.code === '23505') {
      throw new HttpError(
        409,
        `You already predicted innings ${input.innings}, over ${input.over}`,
        'DUPLICATE_PREDICTION',
      );
    }
    throw err;
  }
}

export async function scoreCompletedOver(
  client: pg.PoolClient | pg.Pool,
  input: {
    matchId: string;
    loopNumber: number;
    innings: 1 | 2;
    over: number;
    actualRuns: number;
  },
): Promise<{ scoredCount: number; actualBucket: PredictionBucket }> {
  const actualBucket = bucketForRuns(input.actualRuns);

  const pending = await client.query(
    `SELECT id, bucket FROM predictions
     WHERE match_id = $1 AND loop_number = $2 AND innings = $3
       AND over_number = $4 AND status = 'pending'`,
    [input.matchId, input.loopNumber, input.innings, input.over],
  );

  for (const row of pending.rows) {
    const { points } = scorePrediction(row.bucket as PredictionBucket, input.actualRuns);
    await client.query(
      `UPDATE predictions
       SET actual_runs = $1, actual_bucket = $2, points = $3, status = 'scored'
       WHERE id = $4`,
      [input.actualRuns, actualBucket, points, row.id],
    );
  }

  return { scoredCount: pending.rowCount ?? 0, actualBucket };
}

export async function getUserPredictions(
  matchId: string,
  userId: string,
): Promise<PredictionRecord[]> {
  const result = await getPool().query(
    `SELECT p.*, u.name AS user_name
     FROM predictions p
     JOIN users u ON u.id = p.user_id
     WHERE p.match_id = $1 AND p.user_id = $2
     ORDER BY p.created_at DESC
     LIMIT 50`,
    [matchId, userId],
  );
  return result.rows.map(mapPredictionRow);
}

export async function getLeaderboard(
  matchId: string,
  queryClient: pg.Pool | pg.PoolClient = getPool(),
): Promise<LeaderboardEntry[]> {
  const result = await queryClient.query(
    `SELECT
       u.id AS user_id,
       u.name,
       COALESCE(SUM(CASE WHEN p.status = 'scored' THEN p.points ELSE 0 END), 0) AS total_points,
       COUNT(p.id) AS predictions_count,
       SUM(CASE WHEN p.status = 'scored' THEN 1 ELSE 0 END) AS scored_count,
       SUM(CASE WHEN p.points = 10 THEN 1 ELSE 0 END) AS exact_hits,
       SUM(CASE WHEN p.points = 3 THEN 1 ELSE 0 END) AS adjacent_hits
     FROM predictions p
     JOIN users u ON u.id = p.user_id
     WHERE p.match_id = $1
     GROUP BY u.id, u.name
     ORDER BY total_points DESC, exact_hits DESC, adjacent_hits DESC, u.name ASC
     LIMIT 100`,
    [matchId],
  );

  return result.rows.map((row, idx) => ({
    rank: idx + 1,
    userId: String(row.user_id),
    name: String(row.name),
    totalPoints: Number(row.total_points),
    predictionsCount: Number(row.predictions_count),
    scoredCount: Number(row.scored_count),
    exactHits: Number(row.exact_hits),
    adjacentHits: Number(row.adjacent_hits),
  }));
}
