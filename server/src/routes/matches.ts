import { Router } from 'express';
import { z } from 'zod';
import {
  getBallsSince,
  getInningsSummaries,
  getMatchScorecardAndFacts,
  listMatches,
} from '../services/ballService.js';
import {
  setSimulatorPaused,
  simulateOneBall,
  type ForcedOutcome,
} from '../services/simulatorService.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { HttpError } from '../services/authService.js';

export const matchesRouter = Router();

matchesRouter.get(
  '/matches',
  asyncHandler(async (_req, res) => {
    const matches = await listMatches();
    res.status(200).json({ matches });
  }),
);

matchesRouter.get(
  '/matches/:id',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const [{ match, scorecard }, summaries] = await Promise.all([
      getMatchScorecardAndFacts(id),
      getInningsSummaries(id),
    ]);
    res.status(200).json({ match, scorecard, summaries });
  }),
);

matchesRouter.get(
  '/matches/:id/balls',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const rawSince = req.query.since;
    let sinceSeq = 0;
    if (rawSince !== undefined && rawSince !== '') {
      const parsed = Number.parseInt(String(rawSince), 10);
      if (!Number.isFinite(parsed) || parsed < 0) {
        throw new HttpError(400, 'since must be a non-negative integer', 'INVALID_SINCE');
      }
      sinceSeq = parsed;
    }

    const { balls, latestSeq } = await getBallsSince(id, sinceSeq);
    res.status(200).json({ matchId: id, since: sinceSeq, latestSeq, balls });
  }),
);

matchesRouter.get(
  '/matches/:id/scorecard',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const { scorecard } = await getMatchScorecardAndFacts(id);
    res.status(200).json({ scorecard });
  }),
);

matchesRouter.get(
  '/matches/:id/summaries',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const summaries = await getInningsSummaries(id);
    res.status(200).json({ summaries });
  }),
);

const simulateSchema = z
  .object({
    action: z.enum(['ball', 'pause', 'resume', 'status']).optional(),
    outcome: z
      .enum([
        'DOT',
        'SINGLE',
        'TWO',
        'THREE',
        'FOUR',
        'SIX',
        'WIDE',
        'NO_BALL',
        'BYE',
        'LEG_BYE',
        'WICKET',
      ])
      .optional(),
  })
  .optional();

matchesRouter.post(
  '/matches/:id/simulate',
  requireAuth,
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const body = simulateSchema.parse(req.body ?? {}) ?? {};
    const action = body.action ?? 'ball';

    if (action === 'pause') {
      const match = await setSimulatorPaused(id, true);
      res.status(200).json({ status: 'paused', match });
      return;
    }

    if (action === 'resume') {
      const match = await setSimulatorPaused(id, false);
      res.status(200).json({ status: 'running', match });
      return;
    }

    if (action === 'status') {
      const { match, scorecard } = await getMatchScorecardAndFacts(id);
      res.status(200).json({ status: match.simPaused ? 'paused' : 'running', match, scorecard });
      return;
    }

    const result = await simulateOneBall(id, body.outcome as ForcedOutcome | undefined);
    res.status(200).json({
      ball: result.ball,
      scorecard: result.scorecard,
      match: result.match,
      overCompleted: result.overCompleted,
      inningsEnded: result.inningsEnded,
      matchEnded: result.matchEnded,
    });
  }),
);
