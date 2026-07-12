/**
 * UberCole User Routes
 * Rider/Driver profile management, password change, saved places
 */

import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import argon2 from 'argon2';

const updateProfileSchema = z.object({
  fullName: z.string().min(2).max(100).optional(),
  avatarUrl: z.string().url().optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

const savedPlaceSchema = z.object({
  label: z.string().min(1).max(50),
  address: z.string().min(3).max(500),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const userRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma } = fastify as any;

  // GET /users/me
  fastify.get('/me', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    const user = await prisma.user.findUnique({
      where: { id: (request.user as any).userId },
      select: {
        id: true, email: true, phone: true, fullName: true, avatarUrl: true,
        role: true, status: true, isVerified: true,
        riderProfile: { include: { savedPlaces: true } },
        driverProfile: { include: { activeVehicle: true, vehicles: true } },
      },
    });
    if (!user) return reply.status(404).send({ error: 'NOT_FOUND' });
    return reply.send({ user });
  });

  // PATCH /users/me
  fastify.patch('/me', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    const parseResult = updateProfileSchema.safeParse(request.body);
    if (!parseResult.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });

    const user = await prisma.user.update({
      where: { id: (request.user as any).userId },
      data: parseResult.data,
      select: { id: true, fullName: true, avatarUrl: true, email: true, phone: true },
    });
    return reply.send({ user });
  });

  // POST /users/me/change-password
  fastify.post('/me/change-password', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    const parseResult = changePasswordSchema.safeParse(request.body);
    if (!parseResult.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });

    const { currentPassword, newPassword } = parseResult.data;
    const user = await prisma.user.findUnique({ where: { id: (request.user as any).userId } });
    if (!user) return reply.status(404).send({ error: 'NOT_FOUND' });

    const valid = await argon2.verify(user.passwordHash, currentPassword);
    if (!valid) return reply.status(401).send({ error: 'INVALID_CREDENTIALS', message: 'Current password is incorrect' });

    const newHash = await argon2.hash(newPassword, { type: argon2.argon2id, memoryCost: 65536, timeCost: 3, parallelism: 4 });
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash: newHash } });

    // Revoke all refresh tokens (force re-login everywhere)
    await prisma.refreshToken.updateMany({ where: { userId: user.id, revoked: false }, data: { revoked: true } });

    return reply.send({ message: 'Password changed successfully' });
  });

  // GET /users/me/saved-places
  fastify.get('/me/saved-places', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    const riderProfile = await prisma.riderProfile.findUnique({ where: { userId: (request.user as any).userId }, include: { savedPlaces: true } });
    if (!riderProfile) return reply.status(404).send({ error: 'RIDER_PROFILE_NOT_FOUND' });
    return reply.send({ savedPlaces: riderProfile.savedPlaces });
  });

  // POST /users/me/saved-places
  fastify.post('/me/saved-places', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    if ((request.user as any).role !== 'RIDER') return reply.status(403).send({ error: 'FORBIDDEN' });
    const parseResult = savedPlaceSchema.safeParse(request.body);
    if (!parseResult.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });

    const riderProfile = await prisma.riderProfile.findUnique({ where: { userId: (request.user as any).userId } });
    if (!riderProfile) return reply.status(404).send({ error: 'RIDER_PROFILE_NOT_FOUND' });

    const place = await prisma.savedPlace.create({ data: { ...parseResult.data, riderId: riderProfile.id } });
    return reply.status(201).send({ savedPlace: place });
  });

  // DELETE /users/me/saved-places/:id
  fastify.delete('/me/saved-places/:id', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    await prisma.savedPlace.deleteMany({ where: { id, rider: { userId: (request.user as any).userId } } });
    return reply.status(204).send();
  });
};
