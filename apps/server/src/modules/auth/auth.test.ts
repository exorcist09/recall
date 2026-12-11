import { beforeAll, describe, expect, test } from 'bun:test';
import jwt from 'jsonwebtoken';
import { createApp } from '../../app.js';
import { resetEnvCache } from '../../config/env.js';
import { issueTokenPair } from './auth.service.js';

describe('auth security & app boundary', () => {
  beforeAll(() => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/postgres';
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
    process.env.JWT_SECRET = 'test-jwt-secret-must-be-at-least-32-chars-long';
    process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-must-be-at-least-32-chars';
    resetEnvCache();
  });

  test('issueTokenPair signs distinct access and refresh tokens', () => {
    const pair = issueTokenPair({ id: 'user_123', email: 'a@b.com' });
    const access = jwt.verify(pair.accessToken, process.env.JWT_SECRET!) as {
      sub: string;
      type: string;
    };
    const refresh = jwt.verify(pair.refreshToken, process.env.JWT_REFRESH_SECRET!) as {
      sub: string;
      type: string;
    };

    expect(access.sub).toBe('user_123');
    expect(access.type).toBe('access');
    expect(refresh.sub).toBe('user_123');
    expect(refresh.type).toBe('refresh');
    expect(pair.accessToken).not.toBe(pair.refreshToken);
  });

  test('GET /api/v1/auth/me rejects unauthenticated requests with 401 and sets helmet headers', async () => {
    const app = createApp();
    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    try {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const res = await fetch(`http://127.0.0.1:${port}/api/v1/auth/me`);
      expect(res.status).toBe(401);
      expect(res.headers.get('x-content-type-options')).toBe('nosniff');
      expect(res.headers.get('x-frame-options')).toBe('SAMEORIGIN');
    } finally {
      server.close();
    }
  });

  test('POST /api/v1/auth/register rejects weak password with 422', async () => {
    const app = createApp();
    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    try {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const res = await fetch(`http://127.0.0.1:${port}/api/v1/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Test User', email: 'test@example.com', password: '123' }),
      });
      expect(res.status).toBe(422);
    } finally {
      server.close();
    }
  });
});
