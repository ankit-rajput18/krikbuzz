import crypto from 'node:crypto';
import { config } from '../config.js';
import { getPool } from '../db/pool.js';
import { mapChatRow } from '../db/mappers.js';
import { HttpError } from './authService.js';
import { moderateChatMessage } from './aiService.js';
import { pubsub } from './pubsubService.js';
import type { AuthPayload, ChatMessageRecord } from '../types.js';

// In-memory sliding-window fallback when Redis is not connected
const memoryWindows = new Map<string, number[]>();

export function resetChatRateLimits(): void {
  memoryWindows.clear();
}

export async function isChatRateLimited(userId: string): Promise<{
  allowed: boolean;
  retryAfterSec: number;
}> {
  const max = config.chatRateLimitMax;
  const windowMs = config.chatRateLimitWindowMs;
  const now = Date.now();
  const cutoff = now - windowMs;

  const redis = pubsub.getRedisClient();
  if (redis) {
    const key = `krikbuzz:rl:chat:${userId}`;
    try {
      await redis.zremrangebyscore(key, 0, cutoff);
      const currentCount = await redis.zcard(key);
      if (currentCount >= max) {
        const oldest = await redis.zrange(key, 0, 0, 'WITHSCORES');
        const oldestTs = oldest.length >= 2 ? Number(oldest[1]) : now;
        const retryAfterSec = Math.max(1, Math.ceil((oldestTs + windowMs - now) / 1000));
        return { allowed: false, retryAfterSec };
      }
      return { allowed: true, retryAfterSec: 0 };
    } catch (err) {
      console.warn('[chat] Redis rate-limit fallback to memory:', err);
    }
  }

  const timestamps = (memoryWindows.get(userId) || []).filter((ts) => ts > cutoff);
  memoryWindows.set(userId, timestamps);
  if (timestamps.length >= max) {
    const oldestTs = timestamps[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldestTs + windowMs - now) / 1000));
    return { allowed: false, retryAfterSec };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export async function recordChatMessageHit(userId: string): Promise<void> {
  const windowMs = config.chatRateLimitWindowMs;
  const now = Date.now();
  const redis = pubsub.getRedisClient();
  if (redis) {
    const key = `krikbuzz:rl:chat:${userId}`;
    const member = `${now}-${crypto.randomUUID()}`;
    try {
      await redis
        .multi()
        .zadd(key, now, member)
        .pexpire(key, windowMs + 1000)
        .exec();
      return;
    } catch (err) {
      console.warn('[chat] Redis rate-limit write fallback to memory:', err);
    }
  }
  const cutoff = now - windowMs;
  const timestamps = (memoryWindows.get(userId) || []).filter((ts) => ts > cutoff);
  timestamps.push(now);
  memoryWindows.set(userId, timestamps);
}

export async function checkChatRateLimit(userId: string): Promise<{
  allowed: boolean;
  retryAfterSec: number;
}> {
  const check = await isChatRateLimited(userId);
  if (check.allowed) {
    await recordChatMessageHit(userId);
  }
  return check;
}

export async function getRecentChat(
  matchId: string,
  limit = 60,
): Promise<ChatMessageRecord[]> {
  const result = await getPool().query(
    `SELECT * FROM chat_messages
     WHERE match_id = $1
     ORDER BY created_at DESC
     LIMIT $2`,
    [matchId, Math.min(limit, 100)],
  );
  return result.rows.map(mapChatRow).reverse();
}

export async function postChatMessage(
  matchId: string,
  user: AuthPayload,
  rawText: string,
): Promise<ChatMessageRecord> {
  const text = rawText.trim();
  if (!text) {
    throw new HttpError(400, 'Message text cannot be empty', 'EMPTY_MESSAGE');
  }
  if (text.length > 400) {
    throw new HttpError(400, 'Message must be 400 characters or fewer', 'MESSAGE_TOO_LONG');
  }

  const matchCheck = await getPool().query('SELECT id FROM matches WHERE id = $1', [
    matchId,
  ]);
  if (!matchCheck.rowCount || matchCheck.rowCount === 0) {
    throw new HttpError(404, 'Match not found', 'MATCH_NOT_FOUND');
  }

  // 1. Check rate limit (5 messages per 10 seconds per user) without charging slot yet
  const rl = await isChatRateLimited(user.userId);
  if (!rl.allowed) {
    throw new HttpError(
      429,
      `Rate limit exceeded: max ${config.chatRateLimitMax} messages per ${Math.round(config.chatRateLimitWindowMs / 1000)} seconds`,
      'RATE_LIMITED',
      { retryAfterSec: rl.retryAfterSec },
    );
  }

  // 2. AI + rule-based moderation (returns HTTP 422 if abusive)
  const moderation = await moderateChatMessage(text);
  if (!moderation.allowed) {
    throw new HttpError(
      422,
      moderation.reason || 'Message blocked by moderation policy',
      'MODERATION_BLOCKED',
      { reason: moderation.reason, source: moderation.source },
    );
  }

  // 3. Record rate-limit hit for accepted message, persist & broadcast in real time
  await recordChatMessageHit(user.userId);
  const result = await getPool().query(
    `INSERT INTO chat_messages (id, match_id, user_id, user_name, user_role, text)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [crypto.randomUUID(), matchId, user.userId, user.name, user.role, text],
  );

  const message = mapChatRow(result.rows[0]);
  await pubsub.publish(matchId, {
    type: 'chat',
    matchId,
    message,
  });

  return message;
}
