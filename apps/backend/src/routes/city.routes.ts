/**
 * city.routes.ts — City CRUD (ADR-0016: First-Class City Model)
 *
 * Public (registered at /api/v1/cities):
 *  GET  /cities      — active cities list
 *  GET  /cities/:id  — city details
 *
 * Admin (registered at /api/v1/admin/cities):
 *  GET   /cities      — all cities (incl. inactive)
 *  POST  /cities      — create city
 *  PATCH /cities/:id  — update city
 */

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';

const citySchema = z.object({
  name: z.string().min(2).max(100),
  countryCode: z.string().length(2).toUpperCase(),
  timezone: z.string().min(1).max(100).default('UTC'),
  currency: z.string().length(3).toUpperCase().default('USD'),
  boundaryGeo: z.string().optional(),
  isActive: z.boolean().optional(),
});

export const cityRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma } = fastify as unknown as {
    prisma: import('@prisma/client').PrismaClient;
  };

  // GET /cities — active cities list
  fastify.get('/', async (_request, reply) => {
    const cities = await prisma.city.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, countryCode: true, timezone: true, currency: true },
    });
    return reply.send({ cities });
  });

  // GET /cities/:id — city details
  fastify.get('/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const city = await prisma.city.findUnique({ where: { id } });
    if (!city || !city.isActive) {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'City not found' });
    }
    return reply.send({ city });
  });
};

export const adminCityRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma, authorize } = fastify as unknown as {
    prisma: import('@prisma/client').PrismaClient;
    authorize: (roles: string[]) => (req: unknown) => void;
  };

  // GET /admin/cities — all cities incl. inactive
  fastify.get('/', { preHandler: [authorize(['ADMIN'])] }, async (_request, reply) => {
    const cities = await prisma.city.findMany({ orderBy: { name: 'asc' } });
    return reply.send({ cities });
  });

  // POST /admin/cities — create city
  fastify.post('/', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const parseResult = citySchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
    }
    const city = await prisma.city.create({ data: parseResult.data });
    return reply.status(201).send({ city });
  });

  // PATCH /admin/cities/:id — update city
  fastify.patch('/:id', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parseResult = citySchema.partial().safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
    }
    const existing = await prisma.city.findUnique({ where: { id } });
    if (!existing) {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'City not found' });
    }
    const city = await prisma.city.update({ where: { id }, data: parseResult.data });
    return reply.send({ city });
  });
};
