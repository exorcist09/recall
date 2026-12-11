import rateLimit from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { Redis } from 'ioredis';
import { getEnv } from '../config/env.js';

let redisClient: Redis | null = null;

function createRedisStore(prefix: string) {
  if (process.env.NODE_ENV === 'test') return undefined;

  try {
    if (!redisClient) {
      redisClient = new Redis(getEnv().REDIS_URL, {
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
        lazyConnect: true,
      });
      redisClient.on('error', () => {
        // Avoid crashing on transient Redis disconnect; rate limiter falls back cleanly
      });
    }

    const client = redisClient;
    return new RedisStore({
      prefix,
      sendCommand: async (...args: string[]) => {
        if (client.status === 'wait') {
          await client.connect().catch(() => undefined);
        }
        return client.call(...(args as [string, ...string[]])) as Promise<
          boolean | number | string | Array<boolean | number | string>
        >;
      },
    });
  } catch {
    return undefined;
  }
}

export function createApiRateLimiter() {
  return rateLimit({
    windowMs: 60 * 1000,
    limit: 120,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    passOnStoreError: true,
    store: createRedisStore('rl:api:'),
    message: {
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many requests, please try again shortly',
      },
    },
  });
}

export function createAuthRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 15,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    passOnStoreError: true,
    store: createRedisStore('rl:auth:'),
    message: {
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many authentication attempts, please wait 15 minutes',
      },
    },
  });
}
