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
import { trackEvent } from '../services/analytics.service.js';

// --- Validation Schemas ---

const registerSchema = z.object({
  email: z.string().email().optional(),
  phone: z.string().min(8).max(20).optional(),
  password: z.string().min(8).max(128),
  fullName: z.string().min(2).max(100),
  role: z.enum(['RIDER', 'DRIVER', 'MERCHANT']).default('RIDER'),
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

const revokeOthersSchema = z.object({
  refreshToken: z.string().min(1),
});

// --- Route Plugin ---

export const authRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma } = fastify as any;

  // Stricter rate limit for auth endpoints (brute-force protection).
  // Kept strict in production; relaxed in development so the multi-panel
  // simulator and repeated E2E runs (rider+driver+admin logins) don't hit 429.
  const isProd = process.env.NODE_ENV === 'production';
  await fastify.register(import('@fastify/rate-limit'), {
    max: Number(process.env.AUTH_RATE_LIMIT_MAX) || (isProd ? 10 : 200),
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

    // G3: server-side analytics
    trackEvent(prisma, { userId: user.id, eventType: 'login_success', eventData: { role: user.role }, platform: 'SERVER' });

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

  // GET /auth/sessions — list active refresh sessions without exposing tokens.
  // Access tokens are stateless and expire naturally within 15 minutes; this
  // surface lets a user recognize and revoke a lost/stolen device's session.
  fastify.get('/sessions', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    const userId = (request.user as any).userId;
    const sessions = await prisma.refreshToken.findMany({
      where: { userId, revoked: false, expiresAt: { gt: new Date() } },
      select: { id: true, createdAt: true, expiresAt: true },
      orderBy: { createdAt: 'desc' },
    });
    return reply.send({ sessions });
  });

  // DELETE /auth/sessions/:id — revoke one of the caller's own sessions.
  fastify.delete('/sessions/:id', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const result = await prisma.refreshToken.updateMany({
      where: { id, userId: (request.user as any).userId, revoked: false },
      data: { revoked: true },
    });
    if (result.count === 0) {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'Active session not found' });
    }
    return reply.send({ revoked: true, sessionId: id });
  });

  // POST /auth/sessions/revoke-others — keep this device, sign out the rest.
  fastify.post('/sessions/revoke-others', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    const parsed = revokeOthersSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', message: 'refreshToken is required' });
    }
    const userId = (request.user as any).userId;
    const current = await prisma.refreshToken.findUnique({
      where: { token: parsed.data.refreshToken },
      select: { userId: true, revoked: true, expiresAt: true },
    });
    if (!current || current.userId !== userId || current.revoked || current.expiresAt < new Date()) {
      return reply.status(401).send({
        error: 'INVALID_REFRESH_TOKEN',
        message: 'Refresh token is invalid or expired',
      });
    }

    const result = await prisma.refreshToken.updateMany({
      where: { userId, revoked: false, token: { not: parsed.data.refreshToken } },
      data: { revoked: true },
    });
    return reply.send({ revoked: true, revokedCount: result.count });
  });

  // POST /auth/sessions/revoke-all — emergency sign-out on every device.
  fastify.post('/sessions/revoke-all', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    const result = await prisma.refreshToken.updateMany({
      where: { userId: (request.user as any).userId, revoked: false },
      data: { revoked: true },
    });
    return reply.send({ revoked: true, revokedCount: result.count });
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

  // POST /auth/forgot-password — request a 6-digit reset code (10-min TTL, Redis-backed).
  // Anti-enumeration: always returns success whether or not the account exists.
  fastify.post('/forgot-password', async (request, reply) => {
    const schema = z.object({
      email: z.string().email().optional(),
      phone: z.string().min(8).max(20).optional(),
    }).refine((d) => d.email || d.phone, { message: 'Either email or phone is required' });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }
    const { email, phone } = parsed.data;

    const user = await prisma.user.findFirst({
      where: { OR: [...(email ? [{ email }] : []), ...(phone ? [{ phone }] : [])] },
      select: { id: true, fullName: true, email: true },
    });

    const genericMessage = 'If an account exists for that contact, a reset code has been sent.';
    if (!user) return reply.send({ message: genericMessage });

    const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
    const codeHash = crypto.createHash('sha256').update(code).digest('hex');
    const redis = (fastify as any).redis;
    await redis.set(`password_reset:${user.id}`, codeHash, 'EX', 600);

    // Best-effort delivery. The OTP email is transactional: it does not depend
    // on the email_notifications product flag. In local dev the code is also
    // logged for testing (never in production).
    if (process.env.NODE_ENV !== 'production') {
      logger.info({ userId: user.id, code }, 'Password reset code issued (dev only)');
    }
    if (user.email) {
      const { renderEmail, sendEmail } = await import('../services/email.service.js');
      const mail = renderEmail('otp', { code, expiresMinutes: 10 });
      void sendEmail({ to: user.email, ...mail }).catch((err: unknown) => {
        logger.warn(
          { userId: user.id, err: (err as Error).message },
          'Password reset email not delivered',
        );
      });
    }
    // In-app record (and push/SMS if enabled) — email is handled above.
    const { notifyUser } = await import('../services/notification.service.js');
    void notifyUser(
      prisma,
      user.id,
      {
        type: 'PASSWORD_RESET',
        title: 'Password reset code',
        body: `Your UberCole reset code is ${code}. It expires in 10 minutes.`,
      },
      { email: 'skip' },
    );

    return reply.send({ message: genericMessage });
  });

  // POST /auth/reset-password — verify the code and set a new password.
  fastify.post('/reset-password', async (request, reply) => {
    const schema = z.object({
      email: z.string().email().optional(),
      phone: z.string().min(8).max(20).optional(),
      code: z.string().length(6),
      newPassword: z.string().min(8).max(128),
    }).refine((d) => d.email || d.phone, { message: 'Either email or phone is required' });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }
    const { email, phone, code, newPassword } = parsed.data;

    const user = await prisma.user.findFirst({
      where: { OR: [...(email ? [{ email }] : []), ...(phone ? [{ phone }] : [])] },
      select: { id: true },
    });
    if (!user) {
      return reply.status(400).send({ error: 'INVALID_CODE', message: 'Reset code is invalid or expired.' });
    }

    const redis = (fastify as any).redis;
    const key = `password_reset:${user.id}`;
    const storedHash = await redis.get(key);
    const providedHash = crypto.createHash('sha256').update(code).digest('hex');
    if (!storedHash || storedHash !== providedHash) {
      return reply.status(400).send({ error: 'INVALID_CODE', message: 'Reset code is invalid or expired.' });
    }

    const passwordHash = await argon2.hash(newPassword, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 4,
    });
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
    // Security: consume the code and revoke all sessions.
    await redis.del(key);
    await prisma.refreshToken.updateMany({ where: { userId: user.id }, data: { revoked: true } });

    logger.info({ userId: user.id }, 'Password reset completed');
    return reply.send({ message: 'Password updated. Please sign in with your new password.' });
  });
};
