/**
 * UberCole Saved Places Routes — Rider CRUD
 * 
 * Spec §21 R-027: Home, Work, custom saved locations.
 */

import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';

export const savedPlacesRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma } = fastify as any;

  // ─── GET /api/v1/places ────────────────────────────────────
  fastify.get('/', {
    preHandler: [(fastify as any).authenticate],
  }, async (request: any, reply) => {
    const userId = request.user.userId;
    const rider = await prisma.riderProfile.findUnique({ where: { userId } });
    if (!rider) return reply.status(404).send({ error: 'RIDER_NOT_FOUND', message: 'No rider profile' });
    const places = await prisma.savedPlace.findMany({ where: { riderId: rider.id }, orderBy: { createdAt: 'asc' } });
    return reply.send({ places });
  });

  // ─── POST /api/v1/places ───────────────────────────────────
  fastify.post('/', {
    preHandler: [(fastify as any).authenticate],
  }, async (request: any, reply) => {
    const userId = request.user.userId;
    const schema = z.object({
      label: z.string().min(1).max(50),
      address: z.string().min(3).max(300),
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', message: 'Invalid input', details: parsed.error.flatten() });

    const rider = await prisma.riderProfile.findUnique({ where: { userId } });
    if (!rider) return reply.status(404).send({ error: 'RIDER_NOT_FOUND', message: 'No rider profile' });

    const place = await prisma.savedPlace.create({
      data: { riderId: rider.id, label: parsed.data.label, address: parsed.data.address, lat: parsed.data.lat, lng: parsed.data.lng },
    });
    return reply.status(201).send({ place });
  });

  // ─── PATCH /api/v1/places/:id ──────────────────────────────
  fastify.patch('/:id', {
    preHandler: [(fastify as any).authenticate],
  }, async (request: any, reply) => {
    const { id } = request.params as { id: string };
    const userId = request.user.userId;
    const schema = z.object({
      label: z.string().min(1).max(50).optional(),
      address: z.string().min(3).max(300).optional(),
      lat: z.number().min(-90).max(90).optional(),
      lng: z.number().min(-180).max(180).optional(),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', message: 'Invalid input' });

    const rider = await prisma.riderProfile.findUnique({ where: { userId } });
    if (!rider) return reply.status(404).send({ error: 'RIDER_NOT_FOUND', message: 'No rider profile' });

    const place = await prisma.savedPlace.findFirst({ where: { id, riderId: rider.id } });
    if (!place) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Place not found' });

    const updated = await prisma.savedPlace.update({ where: { id }, data: parsed.data });
    return reply.send({ place: updated });
  });

  // ─── DELETE /api/v1/places/:id ─────────────────────────────
  fastify.delete('/:id', {
    preHandler: [(fastify as any).authenticate],
  }, async (request: any, reply) => {
    const { id } = request.params as { id: string };
    const userId = request.user.userId;
    const rider = await prisma.riderProfile.findUnique({ where: { userId } });
    if (!rider) return reply.status(404).send({ error: 'RIDER_NOT_FOUND', message: 'No rider profile' });

    const place = await prisma.savedPlace.findFirst({ where: { id, riderId: rider.id } });
    if (!place) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Place not found' });

    await prisma.savedPlace.delete({ where: { id } });
    return reply.status(204).send();
  });
};
