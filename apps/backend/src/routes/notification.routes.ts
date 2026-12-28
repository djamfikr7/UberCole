/**
 * UberCole Notification Routes
 * List, mark-read, unread count + G2 push infrastructure:
 * device-token registration (rider/driver/merchant apps) and channel preferences.
 */

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';

export const notificationRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma } = fastify as any;

  const auth = { preHandler: [(fastify as any).authenticate] };
  const userIdOf = (request: any) => (request.user as any).userId as string;

  // GET /notifications
  fastify.get('/', auth, async (request, reply) => {
    const { page = '1', limit = '20' } = request.query as any;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [notifications, total] = await Promise.all([
      prisma.notification.findMany({ where: { userId: userIdOf(request) }, skip, take: parseInt(limit), orderBy: { createdAt: 'desc' } }),
      prisma.notification.count({ where: { userId: userIdOf(request) } }),
    ]);
    return reply.send({ notifications, pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / parseInt(limit)) } });
  });

  // GET /notifications/unread-count
  fastify.get('/unread-count', auth, async (request, reply) => {
    const count = await prisma.notification.count({ where: { userId: userIdOf(request), readAt: null } });
    return reply.send({ unreadCount: count });
  });

  // POST /notifications/:id/read
  fastify.post('/:id/read', auth, async (request, reply) => {
    const { id } = request.params as { id: string };
    await prisma.notification.updateMany({ where: { id, userId: userIdOf(request), readAt: null }, data: { readAt: new Date() } });
    return reply.send({ message: 'Marked as read' });
  });

  // POST /notifications/mark-all-read
  fastify.post('/mark-all-read', auth, async (request, reply) => {
    await prisma.notification.updateMany({ where: { userId: userIdOf(request), readAt: null }, data: { readAt: new Date() } });
    return reply.send({ message: 'All notifications marked as read' });
  });

  // ── G2: device-token registration (push channel) ───────────────────
  // POST /notifications/device-token — register/refresh a real Expo push token.
  // M-05: reject locally generated `dev-...` IDs; only genuine Expo push tokens
  // from expo-notifications can be delivered by the Expo Push API.
  const EXPO_TOKEN_RE = /^Expo(?:nent)?PushToken\[.+\]$/;
  fastify.post('/device-token', auth, async (request, reply) => {
    const parse = z.object({
      token: z.string().min(8).max(500),
      platform: z.enum(['ANDROID', 'IOS', 'WEB']).default('ANDROID'),
    }).safeParse(request.body);
    if (!parse.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', message: 'token (min 8 chars) and platform required' });
    }
    const { token, platform } = parse.data;
    if (!EXPO_TOKEN_RE.test(token)) {
      // Purge any legacy fake token stored for this user so it is never retried.
      await prisma.deviceToken.deleteMany({ where: { userId: userIdOf(request), token: { not: { startsWith: 'Expo' } } } });
      return reply.status(400).send({ error: 'INVALID_PUSH_TOKEN', message: 'A real Expo push token is required (M-05)' });
    }
    // Same token may move between users (device handover) — re-point it.
    await prisma.deviceToken.upsert({
      where: { token },
      update: { userId: userIdOf(request), platform, lastUsedAt: new Date() },
      create: { userId: userIdOf(request), token, platform, lastUsedAt: new Date() },
    });
    return reply.send({ registered: true, token, platform });
  });

  // DELETE /notifications/device-token — logout cleanup.
  fastify.delete('/device-token', auth, async (request, reply) => {
    const parse = z.object({ token: z.string().min(8).max(500) }).safeParse(request.body);
    if (!parse.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', message: 'token required' });
    }
    const { count } = await prisma.deviceToken.deleteMany({ where: { token: parse.data.token, userId: userIdOf(request) } });
    return reply.send({ removed: count > 0 });
  });

  // ── G2: channel preferences ─────────────────────────────────────────
  const PREFS_DEFAULTS = { pushEnabled: true, smsEnabled: true, emailEnabled: true };

  // GET /notifications/preferences — current channel prefs (defaults if never saved).
  fastify.get('/preferences', auth, async (request, reply) => {
    const prefs = await prisma.notificationPreference.findUnique({ where: { userId: userIdOf(request) } });
    return reply.send({ preferences: prefs ? {
      pushEnabled: prefs.pushEnabled,
      smsEnabled: prefs.smsEnabled,
      emailEnabled: prefs.emailEnabled,
      mutedTypes: prefs.mutedTypes,
    } : { ...PREFS_DEFAULTS, mutedTypes: [] } });
  });

  // PUT /notifications/preferences — update channel toggles + muted types.
  fastify.put('/preferences', auth, async (request, reply) => {
    const parse = z.object({
      pushEnabled: z.boolean().optional(),
      smsEnabled: z.boolean().optional(),
      emailEnabled: z.boolean().optional(),
      mutedTypes: z.array(z.string()).max(50).optional(),
    }).safeParse(request.body);
    if (!parse.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parse.error.flatten() });
    }
    const prefs = await prisma.notificationPreference.upsert({
      where: { userId: userIdOf(request) },
      update: parse.data,
      create: { userId: userIdOf(request), ...PREFS_DEFAULTS, ...parse.data },
    });
    return reply.send({ preferences: {
      pushEnabled: prefs.pushEnabled,
      smsEnabled: prefs.smsEnabled,
      emailEnabled: prefs.emailEnabled,
      mutedTypes: prefs.mutedTypes,
    } });
  });
};
