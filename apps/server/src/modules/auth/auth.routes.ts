import { Router, type Response } from 'express';
import { loginSchema, registerSchema } from '@recall/validators';
import { getEnv } from '../../config/env.js';
import {
  ACCESS_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  getAuthUserId,
  requireAuth,
  type AuthenticatedRequest,
} from '../../middleware/authMiddleware.js';
import { AppError } from '../../middleware/errorHandler.js';
import { createAuthRateLimiter } from '../../middleware/rateLimiter.js';
import { validateBody } from '../../middleware/validate.js';
import {
  getUserProfile,
  loginUser,
  logoutUser,
  refreshUserSession,
  registerUser,
} from './auth.service.js';

export const authRouter: Router = Router();
const authLimiter = createAuthRateLimiter();

function setAuthCookies(res: Response, accessToken: string, refreshToken: string): void {
  const isProd = getEnv().NODE_ENV === 'production';
  const sameSite = isProd ? ('none' as const) : ('lax' as const);

  res.cookie(ACCESS_COOKIE_NAME, accessToken, {
    httpOnly: true,
    secure: isProd,
    sameSite,
    path: '/',
    maxAge: 15 * 60 * 1000,
  });

  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    httpOnly: true,
    secure: isProd,
    sameSite,
    path: '/api/v1/auth',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function clearAuthCookies(res: Response): void {
  const isProd = getEnv().NODE_ENV === 'production';
  const sameSite = isProd ? ('none' as const) : ('lax' as const);
  res.clearCookie(ACCESS_COOKIE_NAME, { httpOnly: true, secure: isProd, sameSite, path: '/' });
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: isProd,
    sameSite,
    path: '/api/v1/auth',
  });
}

authRouter.post('/register', authLimiter, validateBody(registerSchema), async (req, res) => {
  const result = await registerUser(req.body);
  setAuthCookies(res, result.accessToken, result.refreshToken);
  res.status(201).json({ user: result.user });
});

authRouter.post('/login', authLimiter, validateBody(loginSchema), async (req, res) => {
  const result = await loginUser(req.body);
  setAuthCookies(res, result.accessToken, result.refreshToken);
  res.json({ user: result.user });
});

authRouter.post('/refresh', authLimiter, async (req, res) => {
  const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  if (!refreshToken) {
    throw new AppError(401, 'MISSING_REFRESH_TOKEN', 'Refresh token missing');
  }
  const result = await refreshUserSession(refreshToken);
  setAuthCookies(res, result.accessToken, result.refreshToken);
  res.json({ user: result.user });
});

authRouter.post('/logout', requireAuth, async (req: AuthenticatedRequest, res) => {
  await logoutUser(getAuthUserId(req));
  clearAuthCookies(res);
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = await getUserProfile(getAuthUserId(req));
  res.json({ user });
});
