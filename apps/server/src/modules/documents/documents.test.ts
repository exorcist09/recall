import { beforeAll, describe, expect, test } from 'bun:test';
import jwt from 'jsonwebtoken';
import { createApp } from '../../app.js';
import { resetEnvCache } from '../../config/env.js';

describe('documents upload & access control', () => {
  let validAccessToken = '';

  beforeAll(() => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/postgres';
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
    process.env.JWT_SECRET = 'test-jwt-secret-must-be-at-least-32-chars-long';
    process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-must-be-at-least-32-chars';
    resetEnvCache();

    validAccessToken = jwt.sign(
      { sub: 'user_test_1', email: 'test@example.com', type: 'access' },
      process.env.JWT_SECRET,
      { expiresIn: 900 },
    );
  });

  test('rejects unauthenticated document list with 401', async () => {
    const app = createApp();
    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    try {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const res = await fetch(`http://127.0.0.1:${port}/api/v1/documents`);
      expect(res.status).toBe(401);
    } finally {
      server.close();
    }
  });

  test('rejects spoofed PDF upload lacking %PDF- magic header with 422', async () => {
    const app = createApp();
    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    try {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;

      const form = new FormData();
      form.append(
        'file',
        new Blob(['<html>not a pdf</html>'], { type: 'application/pdf' }),
        'fake.pdf',
      );

      const res = await fetch(`http://127.0.0.1:${port}/api/v1/documents/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${validAccessToken}` },
        body: form,
      });
      expect(res.status).toBe(422);
    } finally {
      server.close();
    }
  });
});
