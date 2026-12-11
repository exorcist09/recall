import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { getEnv } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { createApiRateLimiter } from './middleware/rateLimiter.js';
import { aiRouter } from './modules/ai/ai.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { bookmarksRouter } from './modules/bookmarks/bookmarks.routes.js';
import { dashboardRouter } from './modules/dashboard/dashboard.routes.js';
import { documentsRouter } from './modules/documents/documents.routes.js';
import { foldersRouter } from './modules/folders/folders.routes.js';
import { searchRouter } from './modules/search/search.routes.js';

export function createApp(): Express {
  const env = getEnv();
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.use(
    cors({
      origin: [env.FRONTEND_URL],
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }),
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));
  app.use('/api/v1', createApiRateLimiter());

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'recall-api' });
  });

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/documents', documentsRouter);
  app.use('/api/v1/folders', foldersRouter);
  app.use('/api/v1/bookmarks', bookmarksRouter);
  app.use('/api/v1/dashboard', dashboardRouter);
  app.use('/api/v1/search', searchRouter);
  app.use('/api/v1/ai', aiRouter);

  app.use((_req, res) => {
    res.status(404).json({
      error: { code: 'NOT_FOUND', message: 'Endpoint not found' },
    });
  });

  app.use(errorHandler);
  return app;
}
