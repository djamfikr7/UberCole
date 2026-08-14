/**
 * delivery.routes.ts — ADR-0019 Courier / Goods (Algeria cash-first)
 *
 * Intra-city parcel courier with recipient COD. Food orders auto-create a
 * Delivery (see food.routes.ts). Drivers browse available deliveries, take
 * one, pick up, then deliver + confirm COD collection.
 *
 * Endpoints:
 *  POST /deliveries                     sender creates a courier delivery
 *  GET  /deliveries                     sender's own deliveries
 *  GET  /deliveries/:id                 detail (sender/courier scoped)
 *  GET  /deliveries/available/list      driver: open deliveries
 *  POST /deliveries/:id/assign          driver takes it
 *  POST /deliveries/:id/pickup          driver picked up
 *  POST /deliveries/:id/deliver         driver delivered (+COD confirm)
 *  POST /deliveries/:id/cancel          sender cancels before assign
 */

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { FeatureFlagService } from '../services/feature-flags.service.js';
import { randomUUID } from 'node:crypto';

const createSchema = z.object({
  parcelWeightKg: z.number().positive().max(20).optional(),
  declaredValue: z.number().positive().optional(),
  codAmount: z.number().positive().optional(),
  pickupLat: z.number().min(-90).max(90),
  pickupLng: z.number().min(-180).max(180),
  pickupAddress: z.string().min(3).max(500),
  dropoffLat: z.number().min(-90).max(90),
  dropoffLng: z.number().min(-180).max(180),
  dropoffAddress: z.string().min(3).max(500),
  paymentMethod: z.enum(['CASH', 'WALLET']).default('CASH'),
});

// Simple per-km DZD tariff for courier (pricing rules live in ServicePricing
// per city in V3; flat tariff keeps the V2-c MVP shippable).
const COURIER_BASE_DZD = 200;
const COURIER_PER_KM_DZD = 40;

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export const deliveryRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma, redis, authenticate } = fastify as unknown as {
    prisma: import('@prisma/client').PrismaClient;
    redis: import('ioredis').default;
    authenticate: (req: unknown) => void;
  };
  const flags = new FeatureFlagService(redis);
  const requireFlag = async (): Promise<boolean> => flags.isEnabled('courier_delivery');

  const resolveDriverProfileId = async (userId: string): Promise<string | null> => {
    const profile = await prisma.driverProfile.findUnique({ where: { userId }, select: { id: true } });
    return profile?.id ?? null;
  };

  // POST /deliveries — sender creates
  fastify.post('/', { preHandler: [authenticate] }, async (request, reply) => {
    const { role, userId } = request.user as { role: string; userId: string };
    if (role !== 'RIDER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only riders send parcels' });
    }
    if (!(await requireFlag())) {
      return reply.status(403).send({ error: 'FEATURE_DISABLED', message: 'Courier is not enabled' });
    }
    const parseResult = createSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
    }
    const data = parseResult.data;

    const km = haversineKm(data.pickupLat, data.pickupLng, data.dropoffLat, data.dropoffLng);
    const fare = Math.round(COURIER_BASE_DZD + km * COURIER_PER_KM_DZD);

    const delivery = await prisma.delivery.create({
      data: {
        senderId: userId,
        serviceType: 'COURIER',
        pickupLat: data.pickupLat,
        pickupLng: data.pickupLng,
        pickupAddress: data.pickupAddress,
        dropoffLat: data.dropoffLat,
        dropoffLng: data.dropoffLng,
        dropoffAddress: data.dropoffAddress,
        fare,
        paymentMethod: data.paymentMethod,
        trackingToken: randomUUID(),
        ...(data.parcelWeightKg !== undefined ? { parcelWeightKg: data.parcelWeightKg } : {}),
        ...(data.declaredValue !== undefined ? { declaredValue: data.declaredValue } : {}),
        ...(data.codAmount !== undefined ? { codAmount: data.codAmount } : {}),
      },
    });
    return reply.status(201).send({ delivery });
  });

  // GET /deliveries — sender's own
  fastify.get('/', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId } = request.user as { userId: string };
    const deliveries = await prisma.delivery.findMany({
      where: { senderId: userId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    return reply.send({ deliveries });
  });

  // GET /deliveries/available/list — driver: open deliveries
  fastify.get('/available/list', { preHandler: [authenticate] }, async (request, reply) => {
    const { role } = request.user as { role: string };
    if (role !== 'DRIVER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Drivers only' });
    }
    const deliveries = await prisma.delivery.findMany({
      where: { status: 'REQUESTED' },
      orderBy: { createdAt: 'asc' },
      take: 30,
    });
    return reply.send({ deliveries });
  });

  // GET /deliveries/:id — detail
  fastify.get('/:id', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId } = request.user as { userId: string };
    const { id } = request.params as { id: string };
    const delivery = await prisma.delivery.findUnique({ where: { id } });
    if (!delivery) {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'Delivery not found' });
    }
    const driverProfileId = delivery.courierId
      ? (await prisma.driverProfile.findUnique({ where: { id: delivery.courierId }, select: { userId: true } }))?.userId
      : null;
    if (delivery.senderId !== userId && driverProfileId !== userId) {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Not your delivery' });
    }
    return reply.send({ delivery });
  });

  // POST /deliveries/:id/assign — driver takes it
  fastify.post('/:id/assign', { preHandler: [authenticate] }, async (request, reply) => {
    const { role, userId } = request.user as { role: string; userId: string };
    const { id } = request.params as { id: string };
    if (role !== 'DRIVER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Drivers only' });
    }
    const driverProfileId = await resolveDriverProfileId(userId);
    if (!driverProfileId) {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Driver profile not found' });
    }
    const updated = await prisma.delivery.updateMany({
      where: { id, status: 'REQUESTED' },
      data: { courierId: driverProfileId, status: 'ASSIGNED' },
    });
    if (updated.count === 0) {
      return reply.status(409).send({ error: 'ALREADY_TAKEN', message: 'Delivery no longer available' });
    }
    const delivery = await prisma.delivery.findUnique({ where: { id } });
    return reply.send({ delivery });
  });

  // POST /deliveries/:id/pickup — driver picked up
  fastify.post('/:id/pickup', { preHandler: [authenticate] }, async (request, reply) => {
    const { role, userId } = request.user as { role: string; userId: string };
    const { id } = request.params as { id: string };
    if (role !== 'DRIVER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Drivers only' });
    }
    const driverProfileId = await resolveDriverProfileId(userId);
    const delivery = await prisma.delivery.findUnique({ where: { id } });
    if (!delivery || delivery.courierId !== driverProfileId) {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Not your delivery' });
    }
    if (delivery.status !== 'ASSIGNED') {
      return reply.status(409).send({ error: 'INVALID_STATE', message: `Delivery is ${delivery.status}` });
    }
    const updated = await prisma.delivery.update({ where: { id }, data: { status: 'PICKED_UP' } });
    return reply.send({ delivery: updated });
  });

  // POST /deliveries/:id/deliver — delivered (+COD collected)
  fastify.post('/:id/deliver', { preHandler: [authenticate] }, async (request, reply) => {
    const { role, userId } = request.user as { role: string; userId: string };
    const { id } = request.params as { id: string };
    if (role !== 'DRIVER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Drivers only' });
    }
    const driverProfileId = await resolveDriverProfileId(userId);
    const delivery = await prisma.delivery.findUnique({ where: { id } });
    if (!delivery || delivery.courierId !== driverProfileId) {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Not your delivery' });
    }
    if (delivery.status !== 'PICKED_UP') {
      return reply.status(409).send({ error: 'INVALID_STATE', message: `Delivery is ${delivery.status}` });
    }
    const updated = await prisma.delivery.update({
      where: { id },
      data: { status: 'DELIVERED', deliveredAt: new Date(), codCollected: delivery.codAmount != null },
    });
    // G1 settlement: credit merchant (commission split) + courier (fee),
    // sync MerchantOrder → DELIVERED, record COD obligation. Idempotent.
    try {
      const { settleDelivery } = await import('../services/settlement.service.js');
      await settleDelivery(prisma, id);
    } catch (settleErr) {
      // Settlement failure must not break the delivery confirmation — surface
      // as a warning field; admin overview exposes unsettled deliveries.
      fastify.log.warn({ err: settleErr, deliveryId: id }, 'Settlement failed for delivery');
      return reply.send({ delivery: updated, settlement: { error: 'SETTLEMENT_PENDING' } });
    }
    return reply.send({ delivery: updated, settlement: { status: 'SETTLED' } });
  });

  // POST /deliveries/:id/cancel — sender cancels before assign
  fastify.post('/:id/cancel', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId } = request.user as { userId: string };
    const { id } = request.params as { id: string };
    const delivery = await prisma.delivery.findUnique({ where: { id } });
    if (!delivery || delivery.senderId !== userId) {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'Delivery not found' });
    }
    if (delivery.status !== 'REQUESTED') {
      return reply.status(409).send({ error: 'CANNOT_CANCEL', message: `Delivery is ${delivery.status}` });
    }
    await prisma.delivery.update({ where: { id }, data: { status: 'CANCELLED' } });
    return reply.send({ cancelled: true });
  });
};
