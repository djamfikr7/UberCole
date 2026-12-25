/**
 * UberCole Pricing Routes
 * Fare estimate, pricing rules CRUD (admin), surge zones
 *
 * Fare calculation is delegated to services/pricing.service.ts
 * (per wiki/modules/Pricing.md hexagonal architecture).
 */

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { calculateFareEstimate, sumLegDistanceMeters, estimateDurationSec, MAX_TRIP_STOPS } from '../services/pricing.service.js';
import { validatePromo } from '../services/promotions.service.js';

const tripStopSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

const fareEstimateSchema = z.object({
  pickupLat: z.number().min(-90).max(90),
  pickupLng: z.number().min(-180).max(180),
  destinationLat: z.number().min(-90).max(90),
  destinationLng: z.number().min(-180).max(180),
  stops: z.array(tripStopSchema).optional(),
  vehicleType: z.enum(['ECONOMY', 'COMFORT', 'PREMIUM', 'XL', 'LUX', 'BIKE']).default('ECONOMY'),
  riderTripCount: z.number().int().min(0).optional(),
  promoCode: z.string().optional(),
  userId: z.string().optional(),
});

const pricingRuleSchema = z.object({
  vehicleType: z.enum(['ECONOMY', 'COMFORT', 'PREMIUM', 'XL', 'LUX', 'BIKE']),
  baseFare: z.number().nonnegative(),
  perKmRate: z.number().nonnegative(),
  perMinRate: z.number().nonnegative(),
  minFare: z.number().nonnegative(),
  bookingFee: z.number().nonnegative().default(0),
  cancellationFee: z.number().nonnegative().default(0),
  surgeEnabled: z.boolean().default(true),
  maxSurgeMultiplier: z.number().min(1).max(5).default(3),
  cityId: z.string().optional(),
});

export const pricingRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma, authenticate, authorize, redis } = fastify as unknown as {
    prisma: import('@prisma/client').PrismaClient;
    redis: import('ioredis').default;
    authenticate: (req: unknown) => void;
    authorize: (roles: string[]) => (req: unknown) => void;
  };

  // POST /pricing/estimate — fare calculator (requires auth to prevent abuse)
  fastify.post('/estimate', { preHandler: [authenticate] }, async (request, reply) => {
    const parseResult = fareEstimateSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
    }

    const stops = parseResult.data.stops ?? [];
    if (stops.length > MAX_TRIP_STOPS) {
      return reply.status(422).send({ error: 'TOO_MANY_STOPS', message: `At most ${MAX_TRIP_STOPS} intermediate stops allowed` });
    }
    const legDistanceMeters = stops.length > 0
      ? sumLegDistanceMeters([
        { lat: parseResult.data.pickupLat, lng: parseResult.data.pickupLng },
        ...stops.map((s) => ({ lat: s.lat, lng: s.lng })),
        { lat: parseResult.data.destinationLat, lng: parseResult.data.destinationLng },
      ])
      : undefined;

    const result = await calculateFareEstimate(prisma, {
      ...parseResult.data,
      redis,
      ...(legDistanceMeters !== undefined
        ? {
          distanceMetersOverride: Math.round(legDistanceMeters),
          estimatedDurationSecOverride: estimateDurationSec(legDistanceMeters),
        }
        : {}),
    });
    return reply.send(result);
  });

  // GET /pricing/rules — list all pricing rules
  fastify.get('/rules', { preHandler: [authenticate] }, async (_request, reply) => {
    const rules = await prisma.pricingRule.findMany({
      where: { isActive: true },
      orderBy: { vehicleType: 'asc' },
    });
    return reply.send({ rules });
  });

  // POST /pricing/rules — admin create
  fastify.post('/rules', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const parseResult = pricingRuleSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
    }

    const rule = await prisma.pricingRule.create({
      data: { ...parseResult.data, effectiveFrom: new Date() },
    });
    return reply.status(201).send({ rule });
  });

  // PUT /pricing/rules/:id — admin update
  fastify.put('/rules/:id', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parseResult = pricingRuleSchema.partial().safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
    }

    const existing = await prisma.pricingRule.findUnique({ where: { id } });
    if (!existing) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Pricing rule not found' });

    const rule = await prisma.pricingRule.update({ where: { id }, data: parseResult.data });
    return reply.send({ rule });
  });

  // DELETE /pricing/rules/:id — admin delete (matrix gap: no delete endpoint)
  fastify.delete('/rules/:id', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const existing = await prisma.pricingRule.findUnique({ where: { id } });
    if (!existing) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Pricing rule not found' });

    await prisma.pricingRule.delete({ where: { id } });

    await prisma.auditLog.create({
      data: {
        adminId: (request.user as { userId: string }).userId,
        action: 'DELETE_PRICING_RULE',
        resource: 'PricingRule',
        resourceId: id,
        changes: { vehicleType: existing.vehicleType, cityId: existing.cityId ?? null },
      },
    });

    return reply.send({ deleted: true, id });
  });

  // GET /pricing/surge-zones — list active surge zones
  fastify.get('/surge-zones', async (_request, reply) => {
    const zones = await prisma.surgeZone.findMany({ where: { isActive: true } });
    return reply.send({ surgeZones: zones });
  });

  // POST /pricing/promo/validate — validate a promo code for a given fare (requires auth)
  fastify.post('/promo/validate', { preHandler: [authenticate] }, async (request, reply) => {
    const schema = z.object({
      code: z.string().min(1),
      tripFare: z.number().positive(),
      vehicleType: z.enum(['ECONOMY', 'COMFORT', 'PREMIUM', 'XL', 'LUX', 'BIKE']),
      isFirstTrip: z.boolean().optional().default(false),
    });
    const parseResult = schema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
    }

    // Never trust a client-supplied userId: promo eligibility belongs to the JWT user.
    const { code, tripFare, vehicleType, isFirstTrip } = parseResult.data;
    const userId = (request.user as { userId: string }).userId;
    const result = await validatePromo(prisma, code, userId, {
      tripFare,
      vehicleType,
      isFirstTrip,
    });

    if (!result.valid) {
      return reply.status(422).send({ valid: false, error: result.error, message: result.message });
    }
    return reply.send({
      valid: true,
      code: result.promotion.code,
      type: result.promotion.type,
      discountApplied: Math.round(result.discountApplied * 100) / 100,
      capped: result.capped,
    });
  });
};
