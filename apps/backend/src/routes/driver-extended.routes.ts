/**
 * UberCole Driver Schedule + Emergency Routes
 * 
 * Spec §21 D-008: Driver availability schedule (V2 flag-gated)
 * Spec §24.7 / Safety: Emergency/SOS endpoint
 */

import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';

export const driverExtendedRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma, redis } = fastify as any;

  // ─── POST /api/v1/drivers-ext/schedule ─────────────────────
  // Driver sets weekly availability (V2 feature-flag gated)
  fastify.post('/schedule', {
    preHandler: [(fastify as any).authenticate],
  }, async (request: any, reply) => {
    const userId = request.user.userId;
    const schema = z.object({
      dayOfWeek: z.number().min(0).max(6), // 0=Sun, 6=Sat
      startTime: z.string().regex(/^\d{2}:\d{2}$/), // "08:00"
      endTime: z.string().regex(/^\d{2}:\d{2}$/),   // "18:00"
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', message: 'Invalid schedule entry' });

    const driver = await prisma.driverProfile.findUnique({ where: { userId } });
    if (!driver) return reply.status(404).send({ error: 'DRIVER_NOT_FOUND', message: 'No driver profile' });

    // Store schedule in Redis hash (lightweight, no schema migration needed for V2 preview)
    const key = `driver_schedule:${driver.id}`;
    const entry = JSON.stringify({ startTime: parsed.data.startTime, endTime: parsed.data.endTime });
    await redis.hset(key, String(parsed.data.dayOfWeek), entry);

    return reply.status(201).send({ schedule: await redis.hgetall(key) });
  });

  // ─── GET /api/v1/drivers-ext/schedule ──────────────────────
  fastify.get('/schedule', {
    preHandler: [(fastify as any).authenticate],
  }, async (request: any, reply) => {
    const userId = request.user.userId;
    const driver = await prisma.driverProfile.findUnique({ where: { userId } });
    if (!driver) return reply.status(404).send({ error: 'DRIVER_NOT_FOUND', message: 'No driver profile' });
    const schedule = await redis.hgetall(`driver_schedule:${driver.id}`);
    return reply.send({ schedule });
  });

  // ─── POST /api/v1/drivers-ext/emergency ────────────────────
  // Driver or Rider triggers emergency/SOS
  fastify.post('/emergency', {
    preHandler: [(fastify as any).authenticate],
  }, async (request: any, reply) => {
    const userId = request.user.userId;
    const schema = z.object({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
      tripId: z.string().optional(),
      note: z.string().max(500).optional(),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', message: 'Location required' });

    // Create high-priority support ticket
    const ticket = await prisma.supportTicket.create({
      data: {
        userId,
        subject: '🚨 EMERGENCY / SOS ALERT',
        description: `Emergency triggered at (${parsed.data.lat}, ${parsed.data.lng}). ${parsed.data.note || ''}`.trim(),
        category: 'OTHER',
        priority: 'urgent',
        status: 'open',
        tripId: parsed.data.tripId,
      },
    });

    // Notify all admins
    const admins = await prisma.user.findMany({ where: { role: 'ADMIN' }, select: { id: true } });
    if (admins.length > 0) {
      await prisma.notification.createMany({
        data: admins.map((a: { id: string }) => ({
          userId: a.id,
          type: 'SYSTEM',
          title: '🚨 EMERGENCY ALERT',
          body: `User ${userId} triggered SOS at (${parsed.data.lat}, ${parsed.data.lng}). Ticket: ${ticket.id}`,
        })),
      });
    }

    // Audit log
    await prisma.auditLog.create({
      data: { adminId: userId, action: 'EMERGENCY_TRIGGERED', resource: 'Safety', resourceId: ticket.id, changes: { lat: parsed.data.lat, lng: parsed.data.lng, tripId: parsed.data.tripId } },
    });

    return reply.status(201).send({ ticket: { id: ticket.id, status: 'open', priority: 'urgent' }, message: 'Emergency alert sent. Help is being notified.' });
  });
};
