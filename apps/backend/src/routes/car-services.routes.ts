/**
 * car-services.routes.ts — ADR-0019 Roadside / towing / maintenance (Algeria)
 *
 * Rider requests a service job from a fixed DZD catalog; providers
 * (onboarded via document verification) browse open jobs, take one, and
 * complete it with cash settlement.
 *
 * Endpoints:
 *  GET  /services/catalog?cityId            pricing catalog (public, auth)
 *  POST /services/jobs                      rider requests a job
 *  GET  /services/jobs/mine                 rider's jobs
 *  GET  /services/jobs/available/list       provider: open jobs
 *  POST /services/jobs/:id/assign           provider takes it
 *  POST /services/jobs/:id/complete         provider completes (cash)
 *  POST /services/providers/register        user registers as provider
 *  GET  /services/providers/me              my provider profile
 */

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { FeatureFlagService } from '../services/feature-flags.service.js';

const jobSchema = z.object({
  serviceCode: z.enum(['TOW_PER_KM', 'TIRE_CHANGE', 'JUMP_START', 'FUEL_DELIVERY', 'LOCKOUT', 'MECHANIC_ON_SITE']),
  locationLat: z.number().min(-90).max(90),
  locationLng: z.number().min(-180).max(180),
  locationAddress: z.string().min(3).max(500),
  description: z.string().max(1000).optional(),
  paymentMethod: z.enum(['CASH', 'WALLET']).default('CASH'),
});

const providerSchema = z.object({
  type: z.enum(['TOWING', 'ROADSIDE', 'GARAGE', 'MECHANIC']),
});

// Provider type implied by service code
const SERVICE_TO_PROVIDER: Record<string, 'TOWING' | 'ROADSIDE' | 'GARAGE' | 'MECHANIC'> = {
  TOW_PER_KM: 'TOWING',
  TIRE_CHANGE: 'ROADSIDE',
  JUMP_START: 'ROADSIDE',
  FUEL_DELIVERY: 'ROADSIDE',
  LOCKOUT: 'ROADSIDE',
  MECHANIC_ON_SITE: 'MECHANIC',
};

export const carServicesRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma, redis, authenticate } = fastify as unknown as {
    prisma: import('@prisma/client').PrismaClient;
    redis: import('ioredis').default;
    authenticate: (req: unknown) => void;
  };
  const flags = new FeatureFlagService(redis);
  const requireFlag = async (): Promise<boolean> => flags.isEnabled('vehicle_services');

  // GET /services/catalog — pricing catalog
  fastify.get('/catalog', { preHandler: [authenticate] }, async (request, reply) => {
    const query = request.query as { cityId?: string };
    const pricing = await prisma.servicePricing.findMany({
      where: { isActive: true, ...(query.cityId ? { OR: [{ cityId: query.cityId }, { cityId: null }] } : {}) },
    });
    return reply.send({ pricing });
  });

  // POST /services/jobs — rider requests
  fastify.post('/jobs', { preHandler: [authenticate] }, async (request, reply) => {
    const { role, userId } = request.user as { role: string; userId: string };
    if (role !== 'RIDER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only riders request services' });
    }
    if (!(await requireFlag())) {
      return reply.status(403).send({ error: 'FEATURE_DISABLED', message: 'Vehicle services are not enabled' });
    }
    const parseResult = jobSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
    }
    const data = parseResult.data;

    // Fare from catalog (base fee; towing per-km computed at completion in V3)
    const providerType = SERVICE_TO_PROVIDER[data.serviceCode];
    const priceRow = await prisma.servicePricing.findFirst({
      where: { serviceCode: data.serviceCode, providerType, isActive: true },
    });
    const fare = priceRow ? Number(priceRow.baseFee) : null;

    const job = await prisma.serviceJob.create({
      data: {
        serviceCode: data.serviceCode,
        requesterId: userId,
        locationLat: data.locationLat,
        locationLng: data.locationLng,
        locationAddress: data.locationAddress,
        paymentMethod: data.paymentMethod,
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(fare !== null ? { fare } : {}),
      },
    });
    return reply.status(201).send({ job });
  });

  // GET /services/jobs/mine — rider's jobs
  fastify.get('/jobs/mine', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId } = request.user as { userId: string };
    const jobs = await prisma.serviceJob.findMany({
      where: { requesterId: userId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    return reply.send({ jobs });
  });

  // GET /services/jobs/available/list — provider: open jobs
  fastify.get('/jobs/available/list', { preHandler: [authenticate] }, async (request, reply) => {
    const { role, userId } = request.user as { role: string; userId: string };
    if (role !== 'DRIVER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Providers are driver accounts' });
    }
    const provider = await prisma.serviceProvider.findUnique({ where: { userId } });
    if (!provider || provider.status !== 'ACTIVE') {
      return reply.status(403).send({ error: 'PROVIDER_INACTIVE', message: 'Register as a provider first' });
    }
    const jobs = await prisma.serviceJob.findMany({
      where: { status: 'REQUESTED', serviceCode: { in: serviceCodesFor(provider.type) } },
      orderBy: { createdAt: 'asc' },
      take: 30,
    });
    return reply.send({ jobs });
  });

  // POST /services/jobs/:id/assign — provider takes it
  fastify.post('/jobs/:id/assign', { preHandler: [authenticate] }, async (request, reply) => {
    const { role, userId } = request.user as { role: string; userId: string };
    const { id } = request.params as { id: string };
    if (role !== 'DRIVER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Providers only' });
    }
    const provider = await prisma.serviceProvider.findUnique({ where: { userId } });
    if (!provider || provider.status !== 'ACTIVE') {
      return reply.status(403).send({ error: 'PROVIDER_INACTIVE', message: 'Register as a provider first' });
    }
    const updated = await prisma.serviceJob.updateMany({
      where: { id, status: 'REQUESTED', serviceCode: { in: serviceCodesFor(provider.type) } },
      data: { providerId: provider.id, status: 'ASSIGNED' },
    });
    if (updated.count === 0) {
      return reply.status(409).send({ error: 'ALREADY_TAKEN', message: 'Job no longer available' });
    }
    const job = await prisma.serviceJob.findUnique({ where: { id } });
    return reply.send({ job });
  });

  // POST /services/jobs/:id/complete — provider completes (cash settled)
  fastify.post('/jobs/:id/complete', { preHandler: [authenticate] }, async (request, reply) => {
    const { role, userId } = request.user as { role: string; userId: string };
    const { id } = request.params as { id: string };
    if (role !== 'DRIVER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Providers only' });
    }
    const provider = await prisma.serviceProvider.findUnique({ where: { userId } });
    const job = await prisma.serviceJob.findUnique({ where: { id } });
    if (!provider || !job || job.providerId !== provider.id) {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Not your job' });
    }
    const updated = await prisma.$transaction(async (tx) => {
      const claimed = await tx.serviceJob.updateMany({
        where: { id, providerId: provider.id, status: 'ASSIGNED' },
        data: { status: 'COMPLETED', completedAt: new Date() },
      });
      if (claimed.count === 0) {
        return null;
      }
      await tx.serviceProvider.update({
        where: { id: provider.id },
        data: { totalJobs: { increment: 1 } },
      });
      return tx.serviceJob.findUnique({ where: { id } });
    });
    if (!updated) {
      return reply.status(409).send({ error: 'INVALID_STATE', message: 'Job is not assigned' });
    }
    return reply.send({ job: updated });
  });

  // POST /services/providers/register — user registers as provider
  fastify.post('/providers/register', { preHandler: [authenticate] }, async (request, reply) => {
    const { role, userId } = request.user as { role: string; userId: string };
    if (role !== 'DRIVER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Providers are driver accounts' });
    }
    if (!(await requireFlag())) {
      return reply.status(403).send({ error: 'FEATURE_DISABLED', message: 'Vehicle services are not enabled' });
    }
    const parseResult = providerSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
    }
    const existing = await prisma.serviceProvider.findUnique({ where: { userId } });
    if (existing) {
      return reply.status(409).send({ error: 'ALREADY_REGISTERED', message: 'Already a provider' });
    }
    const provider = await prisma.serviceProvider.create({
      data: { userId, type: parseResult.data.type, status: 'ACTIVE' },
    });
    return reply.status(201).send({ provider });
  });

  // GET /services/providers/me
  fastify.get('/providers/me', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId } = request.user as { userId: string };
    const provider = await prisma.serviceProvider.findUnique({ where: { userId } });
    return reply.send({ provider });
  });

  function serviceCodesFor(type: string): string[] {
    switch (type) {
      case 'TOWING':
        return ['TOW_PER_KM'];
      case 'ROADSIDE':
        return ['TIRE_CHANGE', 'JUMP_START', 'FUEL_DELIVERY', 'LOCKOUT'];
      case 'MECHANIC':
        return ['MECHANIC_ON_SITE'];
      default:
        return [];
    }
  }
};
