import { Router } from 'express';
import { z } from 'zod';
import { getRecentChat, postChatMessage } from '../services/chatService.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

export const chatRouter = Router();

const chatSchema = z.object({
  text: z.string().min(1, 'Message text is required').max(400),
});

chatRouter.get(
  '/matches/:id/chat',
  asyncHandler(async (req, res) => {
    const matchId = String(req.params.id);
    const limit = req.query.limit ? Number.parseInt(String(req.query.limit), 10) : 60;
    const messages = await getRecentChat(matchId, Number.isFinite(limit) ? limit : 60);
    res.status(200).json({ matchId, messages });
  }),
);

chatRouter.post(
  '/matches/:id/chat',
  requireAuth,
  asyncHandler(async (req, res) => {
    const matchId = String(req.params.id);
    const body = chatSchema.parse(req.body);
    const message = await postChatMessage(matchId, req.user!, body.text);
    res.status(201).json({ message });
  }),
);
