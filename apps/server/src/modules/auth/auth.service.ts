import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { AuthUser } from '@recall/types';
import type { LoginInput, RegisterInput } from '@recall/validators';
import { getEnv } from '../../config/env.js';
import { prisma } from '../../database/prisma.js';
import { AppError } from '../../middleware/errorHandler.js';

const BCRYPT_ROUNDS = 12;
const ACCESS_TTL_SECONDS = 15 * 60;
const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60;

interface RefreshTokenPayload {
  sub: string;
  type: 'refresh';
  jti: string;
}

export interface AuthTokensResult {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function safeHashEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function toAuthUser(user: {
  id: string;
  email: string;
  name: string;
  createdAt: Date;
}): AuthUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    createdAt: user.createdAt.toISOString(),
  };
}

export function issueTokenPair(user: { id: string; email: string }): {
  accessToken: string;
  refreshToken: string;
} {
  const env = getEnv();
  const accessToken = jwt.sign(
    { sub: user.id, email: user.email, type: 'access' },
    env.JWT_SECRET,
    { expiresIn: ACCESS_TTL_SECONDS },
  );
  const refreshToken = jwt.sign(
    { sub: user.id, type: 'refresh', jti: crypto.randomUUID() },
    env.JWT_REFRESH_SECRET,
    { expiresIn: REFRESH_TTL_SECONDS },
  );
  return { accessToken, refreshToken };
}

export async function registerUser(input: RegisterInput): Promise<AuthTokensResult> {
  const existing = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });
  if (existing) {
    throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const user = await prisma.user.create({
    data: {
      email: input.email,
      name: input.name,
      passwordHash,
    },
    select: { id: true, email: true, name: true, createdAt: true },
  });

  const tokens = issueTokenPair(user);
  await prisma.user.update({
    where: { id: user.id },
    data: { refreshTokenHash: hashToken(tokens.refreshToken) },
  });

  return { user: toAuthUser(user), ...tokens };
}

export async function loginUser(input: LoginInput): Promise<AuthTokensResult> {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true, email: true, name: true, passwordHash: true, createdAt: true },
  });

  if (!user) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const valid = await bcrypt.compare(input.password, user.passwordHash);
  if (!valid) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const tokens = issueTokenPair(user);
  await prisma.user.update({
    where: { id: user.id },
    data: { refreshTokenHash: hashToken(tokens.refreshToken) },
  });

  return { user: toAuthUser(user), ...tokens };
}

export async function refreshUserSession(refreshToken: string): Promise<AuthTokensResult> {
  let payload: RefreshTokenPayload;
  try {
    payload = jwt.verify(refreshToken, getEnv().JWT_REFRESH_SECRET) as RefreshTokenPayload;
  } catch {
    throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Invalid or expired refresh token');
  }

  if (payload.type !== 'refresh' || !payload.sub) {
    throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Invalid refresh token');
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { id: true, email: true, name: true, refreshTokenHash: true, createdAt: true },
  });

  if (!user || !user.refreshTokenHash || !safeHashEqual(user.refreshTokenHash, hashToken(refreshToken))) {
    if (user) {
      // Revoke stored refresh token on suspected replay
      await prisma.user.update({
        where: { id: user.id },
        data: { refreshTokenHash: null },
      });
    }
    throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Session expired, please sign in again');
  }

  const tokens = issueTokenPair(user);
  await prisma.user.update({
    where: { id: user.id },
    data: { refreshTokenHash: hashToken(tokens.refreshToken) },
  });

  return { user: toAuthUser(user), ...tokens };
}

export async function logoutUser(userId: string): Promise<void> {
  await prisma.user.updateMany({
    where: { id: userId },
    data: { refreshTokenHash: null },
  });
}

export async function getUserProfile(userId: string): Promise<AuthUser> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, name: true, createdAt: true },
  });
  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }
  return toAuthUser(user);
}
