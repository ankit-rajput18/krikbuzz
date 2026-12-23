import { EventEmitter } from 'node:events';
import { Redis } from 'ioredis';
import { config } from '../config.js';
import type { RealtimeEvent } from '../types.js';

const CHANNEL_PREFIX = 'krikbuzz:match:';

export class PubSubService {
  private publisher: Redis | null = null;
  private subscriber: Redis | null = null;
  private localBus = new EventEmitter();
  private redisReady = false;
  private subscribedChannels = new Set<string>();
  private handlers = new Map<string, Set<(event: RealtimeEvent) => void>>();

  constructor() {
    this.localBus.setMaxListeners(1000);
  }

  async init(): Promise<void> {
    if (!config.redisUrl) {
      console.log('[pubsub] REDIS_URL not set — using single-instance in-process bus.');
      return;
    }

    try {
      const options = {
        maxRetriesPerRequest: 2,
        enableReadyCheck: true,
        lazyConnect: true,
        retryStrategy: (times: number) => (times > 5 ? null : Math.min(times * 250, 2000)),
      };

      this.publisher = new Redis(config.redisUrl, options);
      this.subscriber = new Redis(config.redisUrl, options);

      this.publisher.on('error', (err) => {
        if (this.redisReady) {
          console.warn('[pubsub] Redis publisher error:', err.message);
        }
      });
      this.subscriber.on('error', (err) => {
        if (this.redisReady) {
          console.warn('[pubsub] Redis subscriber error:', err.message);
        }
      });

      await Promise.all([this.publisher.connect(), this.subscriber.connect()]);
      this.redisReady = true;

      this.subscriber.on('message', (channel, message) => {
        const matchId = channel.startsWith(CHANNEL_PREFIX)
          ? channel.slice(CHANNEL_PREFIX.length)
          : '';
        if (!matchId) return;
        try {
          const event = JSON.parse(message) as RealtimeEvent;
          this.dispatchLocal(matchId, event);
        } catch (err) {
          console.warn('[pubsub] Failed to parse Redis message:', err);
        }
      });

      console.log(
        `[pubsub] Connected to Redis pub/sub (${config.instanceId}). Horizontal scaling active.`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(
        `[pubsub] Redis unavailable (${msg}) — falling back to in-process bus.`,
      );
      this.publisher?.disconnect();
      this.subscriber?.disconnect();
      this.publisher = null;
      this.subscriber = null;
      this.redisReady = false;
    }
  }

  isRedisConnected(): boolean {
    return this.redisReady && this.publisher?.status === 'ready';
  }

  getRedisClient(): Redis | null {
    return this.isRedisConnected() ? this.publisher : null;
  }

  private dispatchLocal(matchId: string, event: RealtimeEvent): void {
    const set = this.handlers.get(matchId);
    if (!set) return;
    for (const handler of set) {
      handler(event);
    }
  }

  async publish(matchId: string, event: RealtimeEvent): Promise<void> {
    if (this.isRedisConnected() && this.publisher) {
      try {
        await this.publisher.publish(`${CHANNEL_PREFIX}${matchId}`, JSON.stringify(event));
        return;
      } catch (err) {
        console.warn('[pubsub] Redis publish failed, falling back locally:', err);
      }
    }
    this.dispatchLocal(matchId, event);
  }

  async subscribe(
    matchId: string,
    handler: (event: RealtimeEvent) => void,
  ): Promise<() => void> {
    let set = this.handlers.get(matchId);
    if (!set) {
      set = new Set();
      this.handlers.set(matchId, set);
    }
    set.add(handler);

    const channel = `${CHANNEL_PREFIX}${matchId}`;
    if (this.isRedisConnected() && this.subscriber && !this.subscribedChannels.has(channel)) {
      this.subscribedChannels.add(channel);
      try {
        await this.subscriber.subscribe(channel);
      } catch (err) {
        this.subscribedChannels.delete(channel);
        console.warn('[pubsub] Redis subscribe failed:', err);
      }
    }

    return () => {
      const current = this.handlers.get(matchId);
      if (current) {
        current.delete(handler);
        if (current.size === 0) {
          this.handlers.delete(matchId);
          if (this.isRedisConnected() && this.subscriber && this.subscribedChannels.has(channel)) {
            this.subscribedChannels.delete(channel);
            this.subscriber.unsubscribe(channel).catch(() => {});
          }
        }
      }
    };
  }

  /**
   * Leader lock so running 2+ API instances (G1) never double-simulates the demo match.
   * Uses atomic SET NX PX when Redis is active; always returns true in single-instance mode.
   */
  async acquireLeaderLock(key: string, ttlMs: number): Promise<boolean> {
    const client = this.getRedisClient();
    if (!client) return true;
    try {
      const result = await client.set(key, config.instanceId, 'PX', ttlMs, 'NX');
      if (result === 'OK') return true;
      const holder = await client.get(key);
      if (holder === config.instanceId) {
        await client.pexpire(key, ttlMs);
        return true;
      }
      return false;
    } catch {
      return true;
    }
  }

  async close(): Promise<void> {
    this.redisReady = false;
    this.handlers.clear();
    this.subscribedChannels.clear();
    await Promise.all([
      this.publisher?.quit().catch(() => {}),
      this.subscriber?.quit().catch(() => {}),
    ]);
    this.publisher = null;
    this.subscriber = null;
  }
}

export const pubsub = new PubSubService();
