import rateLimit from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { Redis } from 'ioredis';
import { resolveRedisUrl } from '../config/env.js';

let redisClient: Redis | null = null;
let readyPromise: Promise<void> | null = null;

function ensureRedisReady(client: Redis): Promise<void> {
  if (client.status === 'ready') return Promise.resolve();
  if (readyPromise) return readyPromise;

  readyPromise = new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      client.off('ready', onReady);
      client.off('error', onError);
      readyPromise = null;
    };
    const onReady = () => {
      cleanup();
      resolve();
    };
    const onError = (err: Error) => {
      cleanup();
      reject(err);
    };

    client.once('ready', onReady);
    client.once('error', onError);

    if (client.status === 'wait') {
      client.connect().catch((err: Error) => {
        cleanup();
        reject(err);
      });
    }
  });

  return readyPromise;
}

function createRedisStore(prefix: string) {
  if (process.env.NODE_ENV === 'test') return undefined;

  try {
    if (!redisClient) {
      redisClient = new Redis(resolveRedisUrl(), {
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
        lazyConnect: true,
        connectTimeout: 5000,
        commandTimeout: 3000,
      });
      redisClient.on('error', () => {
        // Avoid crashing on transient Redis disconnect; rate limiter falls back cleanly
      });
    }

    const client = redisClient;
    return new RedisStore({
      prefix,
      sendCommand: async (...args: string[]) => {
        await ensureRedisReady(client);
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
