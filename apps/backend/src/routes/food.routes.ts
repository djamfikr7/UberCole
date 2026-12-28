/**
 * food.routes.ts — ADR-0019 Food Delivery (Algeria COD-first)
 *
 * Merchants onboard, publish a menu, receive orders. An order auto-creates a
 * Delivery (courier-collected COD): the courier picks up from the merchant and
 * collects cash from the customer; merchant payout is credited on confirmation.
 *
 * Endpoints:
 *  POST /merchants                     owner registers (PENDING → admin/flag ACTIVE)
 *  GET  /merchants                     rider: active merchants
 *  GET  /merchants/me                  owner: my merchant + orders
 *  POST /merchants/me/items            owner: add menu item
 *  POST /merchants/:id/orders          rider: place order (creates Delivery)
 *  GET  /merchants/:id                 menu
 *  POST /merchants/me/orders/:id/cancel owner cancels CREATED/CONFIRMED → CANCELLED
 *  POST /merchants/me/orders/:id/accept owner accepts CREATED → CONFIRMED
 *  POST /merchants/me/orders/:id/ready  owner marks CONFIRMED → READY (ready for courier pickup)
 *  POST /merchants/:id/activate        admin: approve merchant
 */

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { FeatureFlagService } from '../services/feature-flags.service.js';
import { notifyUser } from '../services/notification.service.js';
import { canMerchantCancel, shouldCascadeCancel } from './food-cancel.js';
import { computeMerchantNet } from '../services/settlement.service.js';
import { forwardGeocode } from '../services/maps.service.js';
import { randomUUID } from 'node:crypto';

const merchantSchema = z.object({
  name: z.string().min(2).max(200),
  kind: z.enum(['RESTAURANT', 'GROCERY']).default('RESTAURANT'),
  cityId: z.string().optional(),
  commissionRate: z.number().min(0).max(0.5).optional(),
});

const slotSchema = z.object({
  day: z.number().int().min(0).max(6),
  startMin: z.number().int().min(0).max(1439),
  endMin: z.number().int().min(1).max(1440),
  capacity: z.number().int().min(1).max(500).optional(),
});

const itemSchema = z.object({
  name: z.string().min(1).max(200),
  price: z.number().positive(),
  category: z.string().max(100).optional(),
});

const orderSchema = z.object({
  items: z.array(z.object({ itemId: z.string(), qty: z.number().int().min(1).max(10) })).min(1),
  dropoffLat: z.number().min(-90).max(90),
  dropoffLng: z.number().min(-180).max(180),
  dropoffAddress: z.string().min(3).max(500),
  slotId: z.string().optional(), // grocery pickup window
});

const DELIVERY_FEE_DZD = 150;

// Configured merchant pickup coordinates for the single-city pilot (lat, lng).
// When unset, no merchant pickup coords are known (sentinel nulls, never the
// customer's dropoff coords).
const NO_PICKUP_COORDS = { lat: null, lng: null } as unknown as { lat: number; lng: number };
function configuredMerchantPickup(): { lat: number; lng: number } | null {
  const lat = process.env.MERCHANT_PICKUP_LAT;
  const lng = process.env.MERCHANT_PICKUP_LNG;
  if (lat == null || lng == null || lat.trim() === '' || lng.trim() === '') return null;
  const parsedLat = Number(lat);
  const parsedLng = Number(lng);
  if (!Number.isFinite(parsedLat) || !Number.isFinite(parsedLng)) return null;
  if (parsedLat < -90 || parsedLat > 90 || parsedLng < -180 || parsedLng > 180) return null;
  return {
    lat: parsedLat,
    lng: parsedLng,
  };
}

async function resolveMerchantPickup(): Promise<{ lat: number; lng: number }> {
  const configured = configuredMerchantPickup();
  if (configured) return configured;
  // Fall back to geocoding the merchant's configured address, if available.
  const address = process.env.MERCHANT_PICKUP_ADDRESS?.trim();
  if (!address) return NO_PICKUP_COORDS;
  try {
    const result = await forwardGeocode(address, { limit: 1 });
    const hit = result.hits[0];
    if (!hit) return NO_PICKUP_COORDS;
    const [lng, lat] = hit.geometry.coordinates;
    if (typeof lat !== 'number' || typeof lng !== 'number') return NO_PICKUP_COORDS;
    return { lat, lng };
  } catch {
    return NO_PICKUP_COORDS;
  }
}

export const foodRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma, redis } = fastify as unknown as {
    prisma: import('@prisma/client').PrismaClient;
    redis: import('ioredis').default;
  };
  // Pull decorators that were attached on the parent instance via fastify.decorate().
  // tsx strips the named binding when we destructure directly, so we read them off
  // the instance with a `any` cast (same pattern used by wallet.routes).
  const authenticate = (fastify as any).authenticate as (req: unknown) => void;
  const authorize = (fastify as any).authorize as (roles: string[]) => (req: unknown) => void;
  const flags = new FeatureFlagService(redis);
  const requireFlag = async (): Promise<boolean> => flags.isEnabled('food_delivery');

  // POST /merchants — owner registers
  fastify.post('/merchants', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId } = request.user as { userId: string };
    if (!(await requireFlag())) {
      return reply.status(403).send({ error: 'FEATURE_DISABLED', message: 'Food delivery is not enabled' });
    }
    const parseResult = merchantSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
    }
    const existing = await prisma.merchant.findUnique({ where: { userId } });
    if (existing) {
      return reply.status(409).send({ error: 'ALREADY_REGISTERED', message: 'Merchant already exists' });
    }
    const merchant = await prisma.merchant.create({
      data: {
        userId,
        name: parseResult.data.name,
        kind: parseResult.data.kind,
        ...(parseResult.data.cityId !== undefined ? { cityId: parseResult.data.cityId } : {}),
        ...(parseResult.data.commissionRate !== undefined ? { commissionRate: parseResult.data.commissionRate } : {}),
        // Merchants start PENDING until an admin approves them (audit
        // 2026-12-26 V-01: auto-ACTIVE bypassed KYC and exposed unvetted stores).
        status: 'PENDING',
      },
    });
    return reply.status(201).send({ merchant });
  });

  // GET /merchants — active list (optional kind filter: RESTAURANT | GROCERY)
  fastify.get('/merchants', { preHandler: [authenticate] }, async (request, reply) => {
    if (!(await requireFlag())) {
      return reply.status(403).send({ error: 'FEATURE_DISABLED', message: 'Food delivery is not enabled' });
    }
    const query = request.query as { kind?: string };
    const merchants = await prisma.merchant.findMany({
      where: {
        status: 'ACTIVE',
        ...(query.kind ? { kind: query.kind } : {}),
      },
      orderBy: { ratingAvg: 'desc' },
      take: 50,
      include: { items: { where: { isAvailable: true } } },
    });
    return reply.send({ merchants });
  });

  // GET /merchants/me — owner view (items + slots + recent orders)
  fastify.get('/merchants/me', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId } = request.user as { userId: string };
    const merchant = await prisma.merchant.findUnique({
      where: { userId },
      include: { items: true, slots: true, orders: { orderBy: { createdAt: 'desc' }, take: 20 } },
    });
    if (!merchant) {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'No merchant account' });
    }
    return reply.send({ merchant });
  });

  // GET /merchants/me/orders — owner order inbox (status filter + pagination)
  fastify.get('/merchants/me/orders', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId } = request.user as { userId: string };
    const merchant = await prisma.merchant.findUnique({ where: { userId }, select: { id: true } });
    if (!merchant) {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'No merchant account' });
    }
    const query = request.query as { status?: string; limit?: string; offset?: string };
    const statuses = ['CREATED', 'CONFIRMED', 'READY', 'DELIVERED', 'CANCELLED'];
    const where: Record<string, unknown> = { merchantId: merchant.id };
    if (query.status && statuses.includes(query.status)) where.status = query.status;
    const limit = Math.min(parseInt(query.limit ?? '50', 10) || 50, 200);
    const offset = Math.max(parseInt(query.offset ?? '0', 10) || 0, 0);
    const [orders, total] = await Promise.all([
      prisma.merchantOrder.findMany({ where, orderBy: { createdAt: 'desc' }, skip: offset, take: limit }),
      prisma.merchantOrder.count({ where }),
    ]);
    return reply.send({ orders, pagination: { limit, offset, total } });
  });

  // GET /merchants/me/stats — owner dashboard: today's orders/revenue, pending, top items
  fastify.get('/merchants/me/stats', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId } = request.user as { userId: string };
    const merchant = await prisma.merchant.findUnique({ where: { userId }, select: { id: true, commissionRate: true } });
    if (!merchant) {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'No merchant account' });
    }
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const [todayOrders, todayAgg, pending, open, todayOrdersForNet] = await Promise.all([
      prisma.merchantOrder.count({ where: { merchantId: merchant.id, createdAt: { gte: startOfDay } } }),
      prisma.merchantOrder.aggregate({
        where: { merchantId: merchant.id, createdAt: { gte: startOfDay }, status: { notIn: ['CANCELLED'] } },
        _sum: { total: true },
      }),
      // READY orders are awaiting courier pickup — still the merchant's work
      // in progress (audit 2026-09-16 D7: they dropped out of this KPI).
      prisma.merchantOrder.count({ where: { merchantId: merchant.id, status: { in: ['CREATED', 'CONFIRMED', 'READY'] } } }),
      prisma.merchantOrder.count({ where: { merchantId: merchant.id, status: { notIn: ['CANCELLED', 'DELIVERED'] } } }),
      prisma.merchantOrder.findMany({
        where: { merchantId: merchant.id, createdAt: { gte: startOfDay }, status: { notIn: ['CANCELLED'] } },
        select: { subtotal: true },
      }),
    ]);
    // Net-of-commission take-home (audit 2026-09-16 C9): todayRevenue stays
    // the gross order total for compat; todayNet is the actual payout basis
    // (sum of per-order nets, same math as the settlement engine).
    const rate = Number(merchant.commissionRate ?? 0.15);
    const todayNet = Math.round(todayOrdersForNet.reduce((s, o) => s + computeMerchantNet(Number(o.subtotal), rate), 0) * 100) / 100;
    return reply.send({ stats: { todayOrders, todayRevenue: Number(todayAgg._sum.total ?? 0), todayNet, pending, open } });
  });

  // PATCH /merchants/me/items/:id — owner updates item (name/price/category/availability)
  fastify.patch('/merchants/me/items/:id', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId } = request.user as { userId: string };
    const { id } = request.params as { id: string };
    const merchant = await prisma.merchant.findUnique({ where: { userId }, select: { id: true } });
    if (!merchant) {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'No merchant account' });
    }
    const item = await prisma.merchantItem.findFirst({ where: { id, merchantId: merchant.id } });
    if (!item) {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'Item not found' });
    }
    const parseResult = z.object({
      name: z.string().min(2).max(200).optional(),
      price: z.number().min(0).max(100000).optional(),
      category: z.string().max(100).optional(),
      isAvailable: z.boolean().optional(),
    }).safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
    }
    const updated = await prisma.merchantItem.update({
      where: { id },
      data: {
        ...(parseResult.data.name !== undefined ? { name: parseResult.data.name } : {}),
        ...(parseResult.data.price !== undefined ? { price: parseResult.data.price } : {}),
        ...(parseResult.data.category !== undefined ? { category: parseResult.data.category } : {}),
        ...(parseResult.data.isAvailable !== undefined ? { isAvailable: parseResult.data.isAvailable } : {}),
      },
    });
    return reply.send({ item: updated });
  });

  // GET /merchants/orders/me — the RIDER's own merchant orders (unified Orders hub)
  fastify.get('/merchants/orders/me', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId } = request.user as { userId: string };
    const query = request.query as { status?: string; limit?: string };
    const where: Record<string, unknown> = { userId };
    if (query.status) where.status = query.status;
    const orders = await prisma.merchantOrder.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: Math.min(parseInt(query.limit ?? '30', 10) || 30, 100),
      include: { merchant: { select: { id: true, name: true, kind: true } } },
    });
    return reply.send({ orders });
  });

  // POST /merchants/me/items — owner adds menu item
  fastify.post('/merchants/me/items', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId } = request.user as { userId: string };
    const merchant = await prisma.merchant.findUnique({ where: { userId } });
    if (!merchant) {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'No merchant account' });
    }
    const parseResult = itemSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
    }
    const item = await prisma.merchantItem.create({
      data: {
        merchantId: merchant.id,
        name: parseResult.data.name,
        price: parseResult.data.price,
        ...(parseResult.data.category !== undefined ? { category: parseResult.data.category } : {}),
      },
    });
    return reply.status(201).send({ item });
  });

  // GET /merchants/:id — menu
  fastify.get('/merchants/:id', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const merchant = await prisma.merchant.findUnique({
      where: { id },
      include: { items: { where: { isAvailable: true } }, slots: true },
    });
    if (!merchant || merchant.status !== 'ACTIVE') {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'Merchant not found' });
    }
    return reply.send({ merchant });
  });

  // POST /merchants/:id/slots — owner adds a delivery slot (grocery)
  fastify.post('/merchants/:id/slots', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId } = request.user as { userId: string };
    const { id } = request.params as { id: string };
    const merchant = await prisma.merchant.findUnique({ where: { id } });
    if (!merchant || merchant.userId !== userId) {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'Merchant not found' });
    }
    const parseResult = slotSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
    }
    if (parseResult.data.endMin <= parseResult.data.startMin) {
      return reply.status(422).send({ error: 'SLOT_INVALID', message: 'endMin must be after startMin' });
    }
    const slot = await prisma.merchantSlot.create({
      data: {
        merchantId: merchant.id,
        day: parseResult.data.day,
        startMin: parseResult.data.startMin,
        endMin: parseResult.data.endMin,
        ...(parseResult.data.capacity !== undefined ? { capacity: parseResult.data.capacity } : {}),
      },
    });
    return reply.status(201).send({ slot });
  });

  // POST /merchants/:id/orders — rider places order → auto Delivery
  fastify.post('/merchants/:id/orders', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId } = request.user as { userId: string };
    if (!(await requireFlag())) {
      return reply.status(403).send({ error: 'FEATURE_DISABLED', message: 'Food delivery is not enabled' });
    }
    const { id } = request.params as { id: string };
    const parseResult = orderSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
    }
    const data = parseResult.data;

    const merchant = await prisma.merchant.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!merchant || merchant.status !== 'ACTIVE') {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'Merchant not found' });
    }

    // Resolve items + totals
    const lines: Array<{ itemId: string; name: string; qty: number; price: number }> = [];
    let subtotal = 0;
    for (const req of data.items) {
      const item = merchant.items.find((i) => i.id === req.itemId && i.isAvailable);
      if (!item) {
        return reply.status(422).send({ error: 'ITEM_UNAVAILABLE', message: `Item ${req.itemId} unavailable` });
      }
      const price = Number(item.price);
      lines.push({ itemId: item.id, name: item.name, qty: req.qty, price });
      subtotal += price * req.qty;
    }
    const total = subtotal + DELIVERY_FEE_DZD;

    // Grocery slot: resolve pickup window + capacity check
    let pickupWindow: { start: string; end: string } | null = null;
    if (data.slotId) {
      const slot = await prisma.merchantSlot.findUnique({ where: { id: data.slotId } });
      if (!slot || slot.merchantId !== merchant.id || !slot.isActive) {
        return reply.status(422).send({ error: 'SLOT_UNAVAILABLE', message: 'Pickup slot not available' });
      }
      const today = new Date();
      const slotDate = new Date(today);
      slotDate.setDate(today.getDate() + ((slot.day - today.getDay() + 7) % 7));
      slotDate.setHours(0, 0, 0, 0);
      const start = new Date(slotDate);
      start.setMinutes(slot.startMin, 0, 0);
      const end = new Date(slotDate);
      end.setMinutes(slot.endMin, 0, 0);
      // A window that already ended today rolls to next week's occurrence
      // instead of returning a past pickup window (audit 2026-12-26 V-02).
      if (end.getTime() <= today.getTime()) {
        start.setDate(start.getDate() + 7);
        end.setDate(end.getDate() + 7);
      }
      pickupWindow = { start: start.toISOString(), end: end.toISOString() };
      // Capacity is scoped to this exact pickup window (date + slot), not the
      // lifetime order count of the slot (audit 2026-12-26 V-02).
      const booked = await prisma.merchantOrder.count({
        where: {
          merchantId: merchant.id,
          slotId: slot.id,
          status: { not: 'CANCELLED' },
          pickupWindow: { equals: { start: pickupWindow.start, end: pickupWindow.end } },
        },
      });
      if (booked >= slot.capacity) {
        return reply.status(409).send({ error: 'SLOT_FULL', message: 'This pickup slot is full' });
      }
    }

    // Order + COD delivery (customer pays the courier on delivery)
    const merchantPickup = await resolveMerchantPickup();
    const { order, delivery } = await prisma.$transaction(async (tx) => {
      // The order starts CREATED and waits for the merchant to accept it
      // (audit 2026-12-26 V-01: auto-CONFIRMED bypassed merchant acceptance).
      const createdOrder = await tx.merchantOrder.create({
        data: {
          merchantId: merchant.id,
          userId,
          items: lines,
          subtotal,
          deliveryFee: DELIVERY_FEE_DZD,
          total,
          status: 'CREATED',
          ...(data.slotId !== undefined ? { slotId: data.slotId } : {}),
          ...(pickupWindow !== null ? { pickupWindow: pickupWindow as unknown as object } : {}),
        },
      });
      const createdDelivery = await tx.delivery.create({
        data: {
          senderId: merchant.userId, // merchant is the sender; courier collects COD from customer
          serviceType: 'FOOD',
          pickupLat: merchantPickup.lat,
          pickupLng: merchantPickup.lng,
          pickupAddress: merchant.name,
          dropoffLat: data.dropoffLat,
          dropoffLng: data.dropoffLng,
          dropoffAddress: data.dropoffAddress,
          fare: DELIVERY_FEE_DZD,
          codAmount: total, // courier collects order total + fee from customer
          paymentMethod: 'CASH',
          merchantOrderId: createdOrder.id,
          trackingToken: randomUUID(),
        },
      });
      const linkedOrder = await tx.merchantOrder.update({
        where: { id: createdOrder.id },
        data: { deliveryId: createdDelivery.id },
      });
      return { order: linkedOrder, delivery: createdDelivery };
    });
    return reply.status(201).send({ order, deliveryId: delivery.id, trackingToken: delivery.trackingToken });
  });

  // POST /merchants/me/orders/:id/cancel — owner cancels an open order
  fastify.post('/merchants/me/orders/:id/cancel', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId } = request.user as { userId: string };
    const { id } = request.params as { id: string };
    const merchant = await prisma.merchant.findUnique({ where: { userId }, select: { id: true } });
    if (!merchant) {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'No merchant account' });
    }
    const order = await prisma.merchantOrder.findFirst({ where: { id, merchantId: merchant.id } });
    if (!order) {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'Order not found' });
    }
    if (!canMerchantCancel(order.status)) {
      return reply.status(409).send({ error: 'INVALID_STATE', message: `Cannot cancel order in ${order.status}` });
    }
    const result = await prisma.$transaction(async (tx) => {
      const fresh = await tx.merchantOrder.findFirst({ where: { id, merchantId: merchant.id } });
      if (!fresh) {
        return { kind: 'NOT_FOUND' as const };
      }
      if (!canMerchantCancel(fresh.status)) {
        return { kind: 'INVALID_STATE' as const, status: fresh.status };
      }
      let deliveryCancelled = false;
      if (fresh.deliveryId) {
        const delivery = await tx.delivery.findUnique({ where: { id: fresh.deliveryId } });
        if (delivery && (delivery.status === 'PICKED_UP' || delivery.status === 'DELIVERED')) {
          return { kind: 'DELIVERY_IN_PROGRESS' as const };
        }
        if (delivery && shouldCascadeCancel(delivery.status)) {
          await tx.delivery.update({ where: { id: delivery.id }, data: { status: 'CANCELLED' } });
          deliveryCancelled = true;
        }
      }
      const updated = await tx.merchantOrder.update({ where: { id }, data: { status: 'CANCELLED' } });
      return { kind: 'OK' as const, order: updated, deliveryCancelled };
    });
    if (result.kind === 'NOT_FOUND') {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'Order not found' });
    }
    if (result.kind === 'INVALID_STATE') {
      return reply.status(409).send({ error: 'INVALID_STATE', message: `Cannot cancel order in ${result.status}` });
    }
    if (result.kind === 'DELIVERY_IN_PROGRESS') {
      return reply
        .status(409)
        .send({ error: 'DELIVERY_IN_PROGRESS', message: 'Courier already picked up; contact dispatcher to cancel' });
    }
    return reply.send({ order: result.order, deliveryCancelled: result.deliveryCancelled });
  });

  // POST /merchants/me/orders/:id/accept — owner accepts a CREATED order → CONFIRMED.
  // Orders now always start CREATED (audit 2026-12-26 V-01); the courier only
  // sees the delivery after the owner marks it READY. Strict transition: else → 409.
  fastify.post('/merchants/me/orders/:id/accept', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId } = request.user as { userId: string };
    const { id } = request.params as { id: string };
    const merchant = await prisma.merchant.findUnique({ where: { userId }, select: { id: true, name: true } });
    if (!merchant) {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'No merchant account' });
    }
    const order = await prisma.merchantOrder.findUnique({ where: { id } });
    if (!order) {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'Order not found' });
    }
    if (order.merchantId !== merchant.id) {
      return reply.status(403).send({ error: 'NOT_OWNER', message: 'Order belongs to another merchant' });
    }
    if (order.status !== 'CREATED') {
      return reply.status(409).send({ error: 'INVALID_STATE', message: `Cannot accept order in ${order.status}` });
    }
    // Re-check status inside the transaction so concurrent accepts stay strict.
    const updated = await prisma.$transaction(async (tx) => {
      const fresh = await tx.merchantOrder.findUnique({ where: { id } });
      if (!fresh || fresh.status !== 'CREATED') return null;
      return tx.merchantOrder.update({ where: { id }, data: { status: 'CONFIRMED' } });
    });
    if (!updated) {
      return reply.status(409).send({ error: 'INVALID_STATE', message: 'Order is no longer CREATED' });
    }
    void notifyUser(prisma, updated.userId, {
      type: 'ORDER_CONFIRMED',
      title: 'Order confirmed',
      body: `${merchant.name} confirmed your order.`,
      data: { orderId: updated.id, merchantId: merchant.id, status: 'CONFIRMED' },
    });
    return reply.send({ order: updated });
  });

  // POST /merchants/me/orders/:id/ready — owner marks a CONFIRMED order → READY
  // (prepared/packed, awaiting courier pickup). Strict transition: else → 409.
  fastify.post('/merchants/me/orders/:id/ready', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId } = request.user as { userId: string };
    const { id } = request.params as { id: string };
    const merchant = await prisma.merchant.findUnique({ where: { userId }, select: { id: true, name: true } });
    if (!merchant) {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'No merchant account' });
    }
    const order = await prisma.merchantOrder.findUnique({ where: { id } });
    if (!order) {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'Order not found' });
    }
    if (order.merchantId !== merchant.id) {
      return reply.status(403).send({ error: 'NOT_OWNER', message: 'Order belongs to another merchant' });
    }
    if (order.status !== 'CONFIRMED') {
      return reply.status(409).send({ error: 'INVALID_STATE', message: `Cannot mark order ready in ${order.status}` });
    }
    // Re-check status inside the transaction so concurrent transitions stay strict.
    const updated = await prisma.$transaction(async (tx) => {
      const fresh = await tx.merchantOrder.findUnique({ where: { id } });
      if (!fresh || fresh.status !== 'CONFIRMED') return null;
      return tx.merchantOrder.update({ where: { id }, data: { status: 'READY' } });
    });
    if (!updated) {
      return reply.status(409).send({ error: 'INVALID_STATE', message: 'Order is no longer CONFIRMED' });
    }
    void notifyUser(prisma, updated.userId, {
      type: 'ORDER_READY',
      title: 'Order ready',
      body: `${merchant.name} has your order ready. The courier is on the way.`,
      data: { orderId: updated.id, merchantId: merchant.id, status: 'READY' },
    });
    return reply.send({ order: updated });
  });

  // POST /merchants/:id/activate — admin approval
  fastify.post('/merchants/:id/activate', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const merchant = await prisma.merchant.findUnique({ where: { id } });
    if (!merchant) {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'Merchant not found' });
    }
    const updated = await prisma.merchant.update({ where: { id }, data: { status: 'ACTIVE' } });
    return reply.send({ merchant: updated });
  });
};
