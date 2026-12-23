import { Router } from 'express';
import { z } from 'zod';
import {
  createPrediction,
  getLeaderboard,
  getUserPredictions,
} from '../services/predictionService.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

export const predictionsRouter = Router();

const predictionSchema = z.object({
  innings: z.coerce.number().int().min(1).max(2),
  over: z.coerce.number().int().min(1).max(50),
  bucket: z.enum(['0-5', '6-10', '11+']),
});

predictionsRouter.post(
  '/matches/:id/predictions',
  requireAuth,
  asyncHandler(async (req, res) => {
    const matchId = String(req.params.id);
    const body = predictionSchema.parse(req.body);
    const prediction = await createPrediction({
      matchId,
      userId: req.user!.userId,
      innings: body.innings as 1 | 2,
      over: body.over,
      bucket: body.bucket,
    });
    res.status(201).json({ prediction });
  }),
);

predictionsRouter.get(
  '/matches/:id/predictions/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const matchId = String(req.params.id);
    const predictions = await getUserPredictions(matchId, req.user!.userId);
    res.status(200).json({ predictions });
  }),
);

predictionsRouter.get(
  '/matches/:id/leaderboard',
  asyncHandler(async (req, res) => {
    const matchId = String(req.params.id);
    const leaderboard = await getLeaderboard(matchId);
    res.status(200).json({ matchId, leaderboard });
  }),
);
