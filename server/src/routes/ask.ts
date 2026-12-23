import { Router } from 'express';
import { z } from 'zod';
import { getMatchScorecardAndFacts } from '../services/ballService.js';
import { askTheMatch } from '../services/aiService.js';
import { optionalAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

export const askRouter = Router();

const askSchema = z.object({
  question: z.string().min(2, 'Question must be at least 2 characters').max(300),
});

askRouter.post(
  '/matches/:id/ask',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const matchId = String(req.params.id);
    const { question } = askSchema.parse(req.body);
    const { facts } = await getMatchScorecardAndFacts(matchId);
    const result = await askTheMatch(question, facts);
    res.status(200).json(result);
  }),
);
