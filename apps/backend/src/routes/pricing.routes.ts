/**
 * UberCole Pricing Routes
 * Fare estimate, pricing rules CRUD (admin), surge zones
 */

import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';

const fareEstimateSchema = z.object({
  pickupLat: z.number().min(-90).max(90),
  pickupLng: z.number().min(-180).max(180),
  destinationLat: z.number().min(-90).max(90),
  destinationLng: z.number().min(-180).max(180),
  vehicleType: z.enum(['ECONOMY', 'COMFORT', 'PREMIUM', 'XL', 'LUX', 'BIKE']).default('ECONOMY'),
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
  const { prisma } = fastify as any;

  // GET /pricing/estimate — public fare calculator
  fastify.post('/estimate', async (request, reply) => {
    const parseResult = fareEstimateSchema.safeParse(request.body);
    if (!parseResult.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });

    const { pickupLat, pickupLng, destinationLat, destinationLng, vehicleType } = parseResult.data;

    // Haversine distance
    const R = 6371e3;
    const toRad = (d: number) => d * Math.PI / 180;
    const dLat = toRad(destinationLat - pickupLat);
    const dLng = toRad(destinationLng - pickupLng);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(pickupLat)) * Math.cos(toRad(destinationLat)) * Math.sin(dLng / 2) ** 2;
    const distanceMeters = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const estimatedDurationSec = Math.round((distanceMeters / 30000) * 3600);

    const pricing = await prisma.pricingRule.findFirst({ where: { vehicleType, isActive: true } });
    const baseFare = pricing?.baseFare ?? 1.5;
    const perKm = pricing?.perKmRate ?? 0.85;
    const perMin = pricing?.perMinRate ?? 0.18;
    const minFare = pricing?.minFare ?? 3.0;

    let fare = baseFare + (distanceMeters / 1000) * perKm + (estimatedDurationSec / 60) * perMin;
    fare = Math.max(fare, minFare);

    return reply.send({
      distanceMeters: Math.round(distanceMeters),
      estimatedDurationSec,
      vehicleType,
      fareEstimate: Math.round(fare * 100) / 100,
      currency: 'USD',
    });
  });

  // GET /pricing/rules — list all pricing rules
  fastify.get('/rules', { preHandler: [(fastify as any).authenticate] }, async (_request, reply) => {
    const rules = await prisma.pricingRule.findMany({ where: { isActive: true }, orderBy: { vehicleType: 'asc' } });
    return reply.send({ rules });
  });

  // POST /pricing/rules — admin create
  fastify.post('/rules', { preHandler: [(fastify as any).authorize(['ADMIN'])] }, async (request, reply) => {
    const parseResult = pricingRuleSchema.safeParse(request.body);
    if (!parseResult.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });

    const rule = await prisma.pricingRule.create({ data: { ...parseResult.data, effectiveFrom: new Date() } });
    return reply.status(201).send({ rule });
  });

  // GET /pricing/surge-zones
  fastify.get('/surge-zones', async (_request, reply) => {
    const zones = await prisma.surgeZone.findMany({ where: { isActive: true } });
    return reply.send({ surgeZones: zones });
  });
};
