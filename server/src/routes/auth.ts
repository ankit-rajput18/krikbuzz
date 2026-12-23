import { Router } from 'express';
import { z } from 'zod';
import { getUserById, HttpError, login, signup } from '../services/authService.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

export const authRouter = Router();

const signupSchema = z.object({
  email: z.string().email('Valid email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
  name: z.string().min(1, 'Name is required').max(80),
});

const loginSchema = z.object({
  email: z.string().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

authRouter.post(
  '/auth/signup',
  asyncHandler(async (req, res) => {
    const parsed = signupSchema.parse(req.body);
    const result = await signup(parsed);
    res.status(201).json(result);
  }),
);

authRouter.post(
  '/auth/login',
  asyncHandler(async (req, res) => {
    const parsed = loginSchema.parse(req.body);
    const result = await login(parsed);
    res.status(200).json(result);
  }),
);

authRouter.get(
  '/auth/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await getUserById(req.user!.userId);
    if (!user) throw new HttpError(404, 'User not found', 'USER_NOT_FOUND');
    res.status(200).json({ user });
  }),
);
