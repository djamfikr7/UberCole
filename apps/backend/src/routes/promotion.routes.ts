/**
 * promotions.routes.ts — Promo code CRUD (admin) + public validation
 *
 * Endpoints:
 *  POST /promotions/validate  — rider pre-trip validation (before lock)
 *  GET  /promotions/lookup/:code — public code lookup (for promo input field)
 *  GET  /promotions           — admin: list all promos
 *  POST /promotions           — admin: create promo
 *  PATCH /promotions/:id      — admin: update
 *  DELETE /promotions/:id     — admin: soft-delete (isActive=false)
 */

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import {
  createPromotion,
  listPromotions,
  validatePromo,
} from '../services/promotions.service.js';

const vehicleTypeSchema = z.enum(['ECONOMY', 'COMFORT', 'PREMIUM', 'XL', 'LUX', 'BIKE']);
const createPromoSchema = z.object({
  code: z.string().min(2).max(50),
  type: z.enum(['PERCENTAGE', 'FIXED', 'FREE_RIDE']),
  value: z.number().positive(),
  maxDiscount: z.number().nonnegative().optional(),
  maxUses: z.number().int().positive().optional(),
  perUserLimit: z.number().int().min(1).optional(),
  validFrom: z.coerce.date(),
  validTo: z.coerce.date(),
  applicableVehicleTypes: z.array(vehicleTypeSchema).optional(),
  minTripFare: z.number().nonnegative().optional(),
  cityId: z.string().optional(),
  isActive: z.boolean().optional(),
});

const validateSchema = z.object({
  code: z.string().min(1).max(50),
  tripFare: z.number().positive(),
  vehicleType: vehicleTypeSchema,
  isFirstTrip: z.boolean().optional().default(false),
});

export const promotionRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma, authenticate, authorize } = fastify as unknown as {
    prisma: import('@prisma/client').PrismaClient;
    authenticate: (req: unknown) => void;
    authorize: (roles: string[]) => (req: unknown) => void;
  };

  // POST /promotions/validate — rider validates a promo before committing to a trip
  fastify.post('/validate', { preHandler: [authenticate] }, async (request, reply) => {
    const parseResult = validateSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: 'VALIDATION_ERROR',
        details: parseResult.error.flatten(),
      });
    }

    const { code, tripFare, vehicleType, isFirstTrip } = parseResult.data;
    const userId = (request as { user: { userId: string } }).user.userId;

    const result = await validatePromo(prisma, code, userId, {
      tripFare,
      vehicleType,
      isFirstTrip,
    });

    if (!result.valid) {
      return reply.status(422).send({
        valid: false,
        error: result.error,
        message: result.message,
      });
    }

    return reply.send({
      valid: true,
      code: result.promotion.code,
      type: result.promotion.type,
      discountApplied: Math.round(result.discountApplied * 100) / 100,
      capped: result.capped,
      maxDiscount: result.promotion.maxDiscount
        ? Number(result.promotion.maxDiscount)
        : null,
    });
  });

  // GET /promotions/lookup/:code — public code existence check
  fastify.get('/lookup/:code', async (request, reply) => {
    const { code } = request.params as { code: string };
    const normalized = code.trim().toUpperCase();

    const promo = await prisma.promotion.findUnique({
      where: { code: normalized },
      select: {
        code: true,
        type: true,
        value: true,
        maxDiscount: true,
        minTripFare: true,
        validFrom: true,
        validTo: true,
        isActive: true,
        applicableVehicleTypes: true,
      },
    });

    if (!promo || !promo.isActive) {
      return reply.status(404).send({ found: false });
    }

    const now = new Date();
    if (now < promo.validFrom || now > promo.validTo) {
      return reply.status(404).send({ found: false });
    }

    return reply.send({
      found: true,
      code: promo.code,
      type: promo.type,
      value: promo.value,
      maxDiscount: promo.maxDiscount ? Number(promo.maxDiscount) : null,
      minTripFare: promo.minTripFare ? Number(promo.minTripFare) : null,
      applicableVehicleTypes: promo.applicableVehicleTypes,
      expiresAt: promo.validTo.toISOString(),
    });
  });

  // GET /promotions — admin list
  fastify.get('/', { preHandler: [authenticate] }, async (request, reply) => {
    const { isActive, search } = request.query as { isActive?: string; search?: string };
    const promos = await listPromotions(prisma, {
      isActive: isActive === 'false' ? false : isActive === 'true' ? true : undefined,
      codeContains: search,
    });
    return reply.send({ promotions: promos });
  });

  // POST /promotions — admin create
  fastify.post('/', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const parseResult = createPromoSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: 'VALIDATION_ERROR',
        details: parseResult.error.flatten(),
      });
    }

    const promo = await createPromotion(prisma, parseResult.data);
    return reply.status(201).send({ promotion: promo });
  });

  // PATCH /promotions/:id — admin update
  fastify.patch('/:id', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const patchSchema = createPromoSchema.partial();
    const parseResult = patchSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
    }

    const existing = await prisma.promotion.findUnique({ where: { id } });
    if (!existing) return reply.status(404).send({ error: 'NOT_FOUND' });

    const updated = await prisma.promotion.update({
      where: { id },
      data: {
        ...(parseResult.data.code !== undefined && { code: parseResult.data.code.trim().toUpperCase() }),
        ...(parseResult.data.validFrom !== undefined && { validFrom: parseResult.data.validFrom }),
        ...(parseResult.data.validTo !== undefined && { validTo: parseResult.data.validTo }),
        ...(parseResult.data.type !== undefined && { type: parseResult.data.type }),
        ...(parseResult.data.value !== undefined && { value: parseResult.data.value }),
        ...(parseResult.data.maxDiscount !== undefined && { maxDiscount: parseResult.data.maxDiscount }),
        ...(parseResult.data.maxUses !== undefined && { maxUses: parseResult.data.maxUses }),
        ...(parseResult.data.perUserLimit !== undefined && { perUserLimit: parseResult.data.perUserLimit }),
        ...(parseResult.data.applicableVehicleTypes !== undefined && { applicableVehicleTypes: parseResult.data.applicableVehicleTypes }),
        ...(parseResult.data.minTripFare !== undefined && { minTripFare: parseResult.data.minTripFare }),
        ...(parseResult.data.cityId !== undefined && { cityId: parseResult.data.cityId }),
        ...(parseResult.data.isActive !== undefined && { isActive: parseResult.data.isActive }),
      },
    });

    return reply.send({ promotion: updated });
  });

  // DELETE /promotions/:id — soft delete
  fastify.delete('/:id', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const existing = await prisma.promotion.findUnique({ where: { id } });
    if (!existing) return reply.status(404).send({ error: 'NOT_FOUND' });

    const updated = await prisma.promotion.update({
      where: { id },
      data: { isActive: false },
    });
    return reply.send({ promotion: updated });
  });
};