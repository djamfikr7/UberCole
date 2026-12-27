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
  // WALLET is rejected until a real wallet debit/hold path exists for
  // deliveries (audit 2026-12-26 M-01): accepting it silently never charged.
  paymentMethod: z.literal('CASH').default('CASH'),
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
  // Merchant orders only become visible once the merchant marks them READY
  // (audit 2026-12-26 V-01: couriers must not see orders the merchant has not accepted/prepared).
  fastify.get('/available/list', { preHandler: [authenticate] }, async (request, reply) => {
    const { role } = request.user as { role: string };
    if (role !== 'DRIVER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Drivers only' });
    }
    const candidates = await prisma.delivery.findMany({
      where: { status: 'REQUESTED' },
      orderBy: { createdAt: 'asc' },
      take: 200,
    });
    const orderIds = candidates
      .map((d) => d.merchantOrderId)
      .filter((v): v is string => typeof v === 'string');
    const orders = orderIds.length > 0
      ? await prisma.merchantOrder.findMany({ where: { id: { in: orderIds } }, select: { id: true, status: true } })
      : [];
    const orderStatus = new Map(orders.map((o) => [o.id, o.status]));
    const deliveries = candidates
      .filter((d) => !d.merchantOrderId || orderStatus.get(d.merchantOrderId) === 'READY')
      .slice(0, 30);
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
    // Assignment must respect availability: ONLINE, not suspended, not already
    // carrying a trip (audit 2026-12-26 V-04).
    const driver = await prisma.driverProfile.findFirst({
      where: {
        id: driverProfileId,
        status: 'ONLINE',
        suspensions: { none: { liftedAt: null } },
        driverTrips: { none: { status: { in: ['MATCHED', 'DRIVER_ARRIVING', 'ARRIVED', 'IN_PROGRESS'] } } },
      },
      select: { id: true },
    });
    if (!driver) {
      return reply.status(409).send({ error: 'DRIVER_UNAVAILABLE', message: 'Driver must be ONLINE, not suspended and free of active trips' });
    }
    const delivery = await prisma.delivery.findUnique({ where: { id } });
    if (!delivery || delivery.status !== 'REQUESTED') {
      return reply.status(409).send({ error: 'ALREADY_TAKEN', message: 'Delivery no longer available' });
    }
    if (delivery.merchantOrderId) {
      const order = await prisma.merchantOrder.findUnique({ where: { id: delivery.merchantOrderId }, select: { status: true } });
      if (!order || order.status !== 'READY') {
        return reply.status(409).send({ error: 'ORDER_NOT_READY', message: 'Merchant has not marked this order ready for pickup' });
      }
    }
    const updated = await prisma.delivery.updateMany({
      where: { id, status: 'REQUESTED' },
      data: { courierId: driverProfileId, status: 'ASSIGNED' },
    });
    if (updated.count === 0) {
      return reply.status(409).send({ error: 'ALREADY_TAKEN', message: 'Delivery no longer available' });
    }
    const assigned = await prisma.delivery.findUnique({ where: { id } });
    return reply.send({ delivery: assigned });
  });

  // POST /deliveries/:id/release — courier releases an assigned delivery
  // (audit 2026-12-26 V-03: previously a courier had no way to unclaim).
  fastify.post('/:id/release', { preHandler: [authenticate] }, async (request, reply) => {
    const { role, userId } = request.user as { role: string; userId: string };
    const { id } = request.params as { id: string };
    if (role !== 'DRIVER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Drivers only' });
    }
    const driverProfileId = await resolveDriverProfileId(userId);
    const released = await prisma.delivery.updateMany({
      where: { id, courierId: driverProfileId, status: 'ASSIGNED' },
      data: { courierId: null, status: 'REQUESTED' },
    });
    if (released.count === 0) {
      return reply.status(409).send({ error: 'CANNOT_RELEASE', message: 'Only an assigned, not-yet-picked-up delivery can be released' });
    }
    return reply.send({ released: true });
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
    if (delivery.merchantOrderId) {
      const order = await prisma.merchantOrder.findUnique({ where: { id: delivery.merchantOrderId }, select: { status: true } });
      if (!order || order.status !== 'READY') {
        return reply.status(409).send({ error: 'ORDER_NOT_READY', message: 'Merchant order is not ready for pickup' });
      }
    }
    const claimed = await prisma.delivery.updateMany({
      where: { id, courierId: driverProfileId, status: 'ASSIGNED' },
      data: { status: 'PICKED_UP' },
    });
    if (claimed.count === 0) {
      return reply.status(409).send({ error: 'INVALID_STATE', message: 'Delivery state changed concurrently' });
    }
    const updated = await prisma.delivery.findUnique({ where: { id } });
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
      if (delivery.status === 'DELIVERED') {
        // Idempotent retry: delivery already delivered; re-run settlement (safe)
        // and report the real settlement outcome instead of a hardcoded reply.
        const { settleDelivery } = await import('../services/settlement.service.js');
        const settlement = await settleDelivery(prisma, id);
        const settledOk = settlement.settled || settlement.reason === 'ALREADY_SETTLED';
        return reply.send({
          delivery,
          settlement: { status: settledOk ? 'SETTLED' : 'PENDING', ...settlement },
        });
      }
      return reply.status(409).send({ error: 'INVALID_STATE', message: `Delivery is ${delivery.status}` });
    }
    const claimed = await prisma.delivery.updateMany({
      where: { id, courierId: driverProfileId, status: 'PICKED_UP' },
      data: { status: 'DELIVERED', deliveredAt: new Date(), codCollected: delivery.codAmount != null },
    });
    if (claimed.count === 0) {
      return reply.status(409).send({ error: 'INVALID_STATE', message: 'Delivery state changed concurrently' });
    }
    const updated = await prisma.delivery.findUniqueOrThrow({ where: { id } });
    // G1 settlement: credit merchant (commission split) + courier (fee),
    // sync MerchantOrder → DELIVERED, record COD obligation. Idempotent.
    // The delivery stays DELIVERED even if settlement throws; the real status
    // is reported and an admin can retry via POST /deliveries/:id/settle (M-02).
    const { settleDelivery } = await import('../services/settlement.service.js');
    let settlementStatus: 'SETTLED' | 'PENDING' = 'PENDING';
    let settlement: Record<string, unknown> = {};
    try {
      const result = await settleDelivery(prisma, id);
      const settledOk = result.settled || result.reason === 'ALREADY_SETTLED';
      settlementStatus = settledOk ? 'SETTLED' : 'PENDING';
      settlement = { ...result };
    } catch (err) {
      settlement = { settled: false, reason: 'SETTLEMENT_ERROR', message: (err as Error).message };
    }
    return reply.send({ delivery: updated, settlement: { status: settlementStatus, ...settlement } });
  });

  // POST /deliveries/:id/settle — admin retries settlement for a delivered
  // delivery whose settlement did not complete (audit 2026-12-26 M-02).
  fastify.post('/:id/settle', { preHandler: [authenticate] }, async (request, reply) => {
    const { role } = request.user as { role: string };
    if (role !== 'ADMIN' && role !== 'DISPATCHER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Staff only' });
    }
    const { id } = request.params as { id: string };
    const { settleDelivery } = await import('../services/settlement.service.js');
    const result = await settleDelivery(prisma, id);
    const settledOk = result.settled || result.reason === 'ALREADY_SETTLED';
    return reply.status(settledOk ? 200 : 409).send({ settlement: { status: settledOk ? 'SETTLED' : 'PENDING', ...result } });
  });

  // POST /deliveries/:id/cancel — sender cancels before pickup
  // Allowed while REQUESTED or ASSIGNED (releases the courier); PICKED_UP and
  // beyond cannot be cancelled by the sender (audit 2026-12-26 V-03).
  fastify.post('/:id/cancel', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId } = request.user as { userId: string };
    const { id } = request.params as { id: string };
    const delivery = await prisma.delivery.findUnique({ where: { id } });
    if (!delivery || delivery.senderId !== userId) {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'Delivery not found' });
    }
    const cancelled = await prisma.delivery.updateMany({
      where: { id, senderId: userId, status: { in: ['REQUESTED', 'ASSIGNED'] } },
      data: { status: 'CANCELLED' },
    });
    if (cancelled.count === 0) {
      return reply.status(409).send({ error: 'CANNOT_CANCEL', message: `Delivery is ${delivery.status}` });
    }
    return reply.send({ cancelled: true });
  });
};
