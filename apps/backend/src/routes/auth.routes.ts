/**
 * UberCole Auth Routes
 * 
 * MVP local authentication:
 * - Register (email or phone + password)
 * - Login (email or phone + password)
 * - Refresh token
 * - Logout (revoke refresh token)
 * - Get current user
 * 
 * Security: Argon2 password hashing, JWT access (15m) + refresh (7d) tokens
 */

import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import argon2 from 'argon2';
import crypto from 'crypto';
import { logger } from '../utils/logger.js';
import { ensureReferralCode, applyReferral } from '../services/referral.service.js';

// --- Validation Schemas ---

const registerSchema = z.object({
  email: z.string().email().optional(),
  phone: z.string().min(8).max(20).optional(),
  password: z.string().min(8).max(128),
  fullName: z.string().min(2).max(100),
  role: z.enum(['RIDER', 'DRIVER']).default('RIDER'),
  referralCode: z.string().max(20).optional(),
}).refine(data => data.email || data.phone, {
  message: 'Either email or phone is required',
});

const loginSchema = z.object({
  email: z.string().email().optional(),
  phone: z.string().min(8).max(20).optional(),
  password: z.string().min(1),
}).refine(data => data.email || data.phone, {
  message: 'Either email or phone is required',
});

const refreshSchema = z.object({
  refreshToken: z.string(),
});

// --- Route Plugin ---

export const authRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma } = fastify as any;

  // Stricter rate limit for auth endpoints (brute-force protection).
  // Kept strict in production; relaxed in development so the multi-panel
  // simulator and repeated E2E runs (rider+driver+admin logins) don't hit 429.
  const isProd = process.env.NODE_ENV === 'production';
  await fastify.register(import('@fastify/rate-limit'), {
    max: isProd ? 10 : 200,
    timeWindow: '1 minute',
  });

  // POST /auth/register
  fastify.post('/register', async (request, reply) => {
    const parseResult = registerSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: 'VALIDATION_ERROR',
        message: 'Invalid input',
        details: parseResult.error.flatten(),
      });
    }

    const { email, phone, password, fullName, role, referralCode } = parseResult.data;

    // Check if user already exists
    const existing = await prisma.user.findFirst({
      where: {
        OR: [
          ...(email ? [{ email }] : []),
          ...(phone ? [{ phone }] : []),
        ],
      },
    });

    if (existing) {
      return reply.status(409).send({
        error: 'USER_EXISTS',
        message: 'A user with this email or phone already exists',
      });
    }

    // Hash password with Argon2
    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 4,
    });

    // Create user + profile
    const user = await prisma.user.create({
      data: {
        email: email || null,
        phone: phone || null,
        passwordHash,
        fullName,
        role,
        isVerified: true, // MVP: auto-verify
        ...(email ? { emailVerified: true } : {}),
        ...(phone ? { phoneVerified: true } : {}),
        ...(role === 'RIDER' ? {
          riderProfile: { create: {} },
        } : {}),
        ...(role === 'DRIVER' ? {
          driverProfile: { create: {} },
        } : {}),
      },
      include: {
        riderProfile: true,
        driverProfile: true,
      },
    });

    // Generate tokens
    const accessToken = fastify.jwt.sign(
      { userId: user.id, role: user.role },
      { expiresIn: '15m' }
    );
    const refreshToken = crypto.randomBytes(48).toString('hex');
    const refreshExpiry = new Date();
    refreshExpiry.setDate(refreshExpiry.getDate() + 7);

    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        token: refreshToken,
        expiresAt: refreshExpiry,
      },
    });

    logger.info({ userId: user.id, role: user.role }, 'User registered');

    // Generate a referral code for this user (lazy — idempotent)
    const userReferralCode = await ensureReferralCode(prisma, user.id);

    // If they signed up via someone's referral code, apply it
    let referralResult: { success: boolean; error?: string } | null = null;
    if (referralCode) {
      referralResult = await applyReferral(prisma, { id: user.id, fullName }, referralCode);
    }

    return reply.status(201).send({
      user: {
        id: user.id,
        email: user.email,
        phone: user.phone,
        fullName: user.fullName,
        role: user.role,
        referralCode: userReferralCode,
      },
      accessToken,
      refreshToken,
      ...(referralResult ? { referral: referralResult } : {}),
    });
  });

  // POST /auth/login
  fastify.post('/login', async (request, reply) => {
    const parseResult = loginSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: 'VALIDATION_ERROR',
        message: 'Invalid input',
        details: parseResult.error.flatten(),
      });
    }

    const { email, phone, password } = parseResult.data;

    // Find user
    const user = await prisma.user.findFirst({
      where: {
        OR: [
          ...(email ? [{ email }] : []),
          ...(phone ? [{ phone }] : []),
        ],
      },
    });

    if (!user) {
      return reply.status(401).send({
        error: 'INVALID_CREDENTIALS',
        message: 'Invalid email/phone or password',
      });
    }

    // Verify password
    const valid = await argon2.verify(user.passwordHash, password);
    if (!valid) {
      return reply.status(401).send({
        error: 'INVALID_CREDENTIALS',
        message: 'Invalid email/phone or password',
      });
    }

    // Check status
    if (user.status === 'SUSPENDED') {
      return reply.status(403).send({
        error: 'ACCOUNT_SUSPENDED',
        message: 'Your account has been suspended. Contact support.',
      });
    }

    // Generate tokens
    const accessToken = fastify.jwt.sign(
      { userId: user.id, role: user.role },
      { expiresIn: '15m' }
    );
    const refreshToken = crypto.randomBytes(48).toString('hex');
    const refreshExpiry = new Date();
    refreshExpiry.setDate(refreshExpiry.getDate() + 7);

    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        token: refreshToken,
        expiresAt: refreshExpiry,
      },
    });

    logger.info({ userId: user.id }, 'User logged in');

    return reply.send({
      user: {
        id: user.id,
        email: user.email,
        phone: user.phone,
        fullName: user.fullName,
        role: user.role,
      },
      accessToken,
      refreshToken,
    });
  });

  // POST /auth/refresh
  fastify.post('/refresh', async (request, reply) => {
    const parseResult = refreshSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: 'VALIDATION_ERROR',
        message: 'refreshToken is required',
      });
    }

    const { refreshToken } = parseResult.data;

    // Find token
    const storedToken = await prisma.refreshToken.findUnique({
      where: { token: refreshToken },
      include: { user: true },
    });

    if (!storedToken || storedToken.revoked || storedToken.expiresAt < new Date()) {
      return reply.status(401).send({
        error: 'INVALID_REFRESH_TOKEN',
        message: 'Refresh token is invalid or expired',
      });
    }

    // Revoke old token (rotation)
    await prisma.refreshToken.update({
      where: { id: storedToken.id },
      data: { revoked: true },
    });

    // Generate new token pair
    const newAccessToken = fastify.jwt.sign(
      { userId: storedToken.user.id, role: storedToken.user.role },
      { expiresIn: '15m' }
    );
    const newRefreshToken = crypto.randomBytes(48).toString('hex');
    const refreshExpiry = new Date();
    refreshExpiry.setDate(refreshExpiry.getDate() + 7);

    await prisma.refreshToken.create({
      data: {
        userId: storedToken.user.id,
        token: newRefreshToken,
        expiresAt: refreshExpiry,
      },
    });

    return reply.send({
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
    });
  });

  // POST /auth/logout
  fastify.post('/logout', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    const { refreshToken } = request.body as { refreshToken?: string };
    
    if (refreshToken) {
      await prisma.refreshToken.updateMany({
        where: { token: refreshToken, userId: (request.user as any).userId },
        data: { revoked: true },
      });
    }

    return reply.send({ message: 'Logged out successfully' });
  });

  // GET /auth/me
  fastify.get('/me', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    const user = await prisma.user.findUnique({
      where: { id: (request.user as any).userId },
      select: {
        id: true,
        email: true,
        phone: true,
        fullName: true,
        avatarUrl: true,
        role: true,
        status: true,
        isVerified: true,
        referralCode: true,
        riderProfile: true,
        driverProfile: {
          include: {
            activeVehicle: true,
          },
        },
      },
    });

    if (!user) {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'User not found' });
    }

    return reply.send({ user });
  });

  // POST /auth/apply-referral — apply a referral code post-registration
  fastify.post('/apply-referral', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    const schema = z.object({ referralCode: z.string().min(3).max(20) });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }
    const userId = (request.user as any).userId;
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { fullName: true, riderProfile: { select: { referredBy: true } } },
    });
    if (!user) return reply.status(404).send({ error: 'NOT_FOUND' });
    if (user.riderProfile?.referredBy) {
      return reply.status(409).send({ error: 'ALREADY_REFERRED', message: 'A referral code has already been applied' });
    }
    const result = await applyReferral(prisma, { id: userId, fullName: user.fullName }, parsed.data.referralCode);
    if (!result.success) {
      return reply.status(400).send({ error: result.error });
    }
    return reply.send({ applied: true, message: 'Referral applied — you and your referrer both received a promo!' });
  });
};
