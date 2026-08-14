/**
 * quest.routes.ts — G5 Driver Quests / Gamification endpoints
 *
 *  GET   /quests/me                 driver: active quests + my progress
 *  POST  /quests/:id/claim          driver: claim completed quest bonus → wallet
 *  GET   /admin/quests              admin: all quests
 *  POST  /admin/quests              admin: create quest
 *  PATCH /admin/quests/:id          admin: update quest
 *  DELETE /admin/quests/:id         admin: remove quest
 */

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { VehicleType } from '@prisma/client';
import { claimQuestBonus } from '../services/quest.service.js';

const questSchema = z.object({
  title: z.string().min(2).max(120),
  description: z.string().max(500).optional(),
  targetTrips: z.number().int().min(1).max(10_000),
  bonusAmount: z.number().min(0.01).max(10_000_000),
  validFrom: z.coerce.date(),
  validTo: z.coerce.date(),
  isActive: z.boolean().optional(),
  minRating: z.number().min(0).max(5).optional(),
  applicableVehicleTypes: z.array(z.nativeEnum(VehicleType)).optional(),
});

export const questRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma, authenticate, authorize } = fastify as unknown as {
    prisma: import('@prisma/client').PrismaClient;
    authenticate: (req: unknown) => void;
    authorize: (roles: string[]) => (req: unknown) => void;
  };

  // ── Driver: my quests (lazy progress enrollment) ────────────────────
  fastify.get('/quests/me', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId, role } = request.user as { userId: string; role: string };
    if (role !== 'DRIVER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Drivers only' });
    }
    const profile = await prisma.driverProfile.findUnique({ where: { userId } });
    if (!profile) return reply.send({ quests: [] });

    const now = new Date();
    const quests = await prisma.driverQuest.findMany({
      where: { isActive: true, validFrom: { lte: now }, validTo: { gte: now } },
      orderBy: { validTo: 'asc' },
      take: 50,
    });
    // Lazy enrollment: every active quest gets a progress row on first view
    const enrolled = await Promise.all(quests.map((q) =>
      prisma.driverQuestProgress.upsert({
        where: { questId_driverId: { questId: q.id, driverId: profile.id } },
        update: {},
        create: { questId: q.id, driverId: profile.id },
        include: { quest: true },
      }),
    ));
    return reply.send({
      quests: enrolled.map((p) => ({
        id: p.quest.id,
        title: p.quest.title,
        description: p.quest.description,
        targetTrips: p.quest.targetTrips,
        bonusAmount: Number(p.quest.bonusAmount),
        validTo: p.quest.validTo,
        completedTrips: p.completedTrips,
        isCompleted: p.isCompleted,
        bonusPaid: p.bonusPaid,
      })),
    });
  });

  // ── Driver: claim a completed quest bonus ────────────────────────────
  fastify.post('/quests/:id/claim', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId, role } = request.user as { userId: string; role: string };
    if (role !== 'DRIVER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Drivers only' });
    }
    const { id } = request.params as { id: string };
    const profile = await prisma.driverProfile.findUnique({ where: { userId } });
    if (!profile) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Driver profile not found' });

    const result = await claimQuestBonus(prisma, profile.id, id, userId);
    if (!result.claimed) {
      const status = result.reason === 'ALREADY_CLAIMED' ? 409 : 422;
      return reply.status(status).send({ error: result.reason, message: `Cannot claim: ${result.reason}` });
    }
    return reply.send({ claimed: true, bonusAmount: result.bonusAmount });
  });

  // ── Admin: quest CRUD ────────────────────────────────────────────────
  fastify.get('/admin/quests', { preHandler: [authorize(['ADMIN'])] }, async (_request, reply) => {
    const quests = await prisma.driverQuest.findMany({
      orderBy: { validTo: 'desc' },
      take: 100,
      include: { _count: { select: { progress: true } } },
    });
    return reply.send({
      quests: quests.map((q) => ({ ...q, bonusAmount: Number(q.bonusAmount), enrolled: q._count.progress })),
    });
  });

  fastify.post('/admin/quests', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const parse = questSchema.safeParse(request.body);
    if (!parse.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parse.error.flatten() });
    }
    const { validFrom, validTo, ...rest } = parse.data;
    if (validTo <= validFrom) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', message: 'validTo must be after validFrom' });
    }
    const quest = await prisma.driverQuest.create({
      data: { ...rest, validFrom, validTo, bonusAmount: rest.bonusAmount },
    });
    return reply.status(201).send({ quest: { ...quest, bonusAmount: Number(quest.bonusAmount) } });
  });

  fastify.patch('/admin/quests/:id', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parse = questSchema.partial().safeParse(request.body);
    if (!parse.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parse.error.flatten() });
    }
    const quest = await prisma.driverQuest.update({ where: { id }, data: parse.data });
    return reply.send({ quest: { ...quest, bonusAmount: Number(quest.bonusAmount) } });
  });

  fastify.delete('/admin/quests/:id', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    await prisma.driverQuest.delete({ where: { id } });
    return reply.send({ deleted: true });
  });
};
