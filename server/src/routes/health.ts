import { Router } from 'express';
import { config } from '../config.js';
import { checkDbHealth } from '../db/pool.js';
import { pubsub } from '../services/pubsubService.js';
import { wsHub } from '../ws/hub.js';
import { asyncHandler } from '../middleware/errorHandler.js';

export const healthRouter = Router();

healthRouter.get(
  '/health',
  asyncHandler(async (_req, res) => {
    const dbOk = await checkDbHealth();
    res.status(dbOk ? 200 : 503).json({
      status: dbOk ? 'ok' : 'degraded',
      instanceId: config.instanceId,
      db: dbOk ? 'up' : 'down',
      redis: pubsub.isRedisConnected() ? 'connected' : 'fallback',
      connectedClients: wsHub.getConnectedCount(),
    });
  }),
);
