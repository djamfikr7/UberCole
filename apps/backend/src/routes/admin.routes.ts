/**
 * UberCole Admin Routes
 * User management, driver approval, pricing config, audit log, KPIs
 */

import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { applySuspension, liftSuspension, getDriverPerformance } from '../services/driver-suspension.service.js';
import { notifyUser } from '../services/notification.service.js';

const approveDriverSchema = z.object({
  approved: z.boolean(),
  rejectionReason: z.string().max(500).optional(),
});

const suspendUserSchema = z.object({
  suspended: z.boolean(),
  reason: z.string().max(500).optional(),
});

export const adminRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma } = fastify as unknown as {
    prisma: import('@prisma/client').PrismaClient;
    authorize: (roles: string[]) => (req: unknown) => void;
  };
  const authorize = (fastify as unknown as { authorize: (roles: string[]) => (req: unknown) => void }).authorize;

  // GET /admin/users — list all users
  fastify.get('/users', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const { page = '1', limit = '50', role, status, q } = request.query as any;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const where: any = {};
    if (role) where.role = role;
    if (status) where.status = status;
    if (q) where.fullName = { contains: q, mode: 'insensitive' };

    const [users, total] = await Promise.all([
      prisma.user.findMany({ where, skip, take: parseInt(limit), select: { id: true, email: true, phone: true, fullName: true, role: true, status: true, createdAt: true }, orderBy: { createdAt: 'desc' } }),
      prisma.user.count({ where }),
    ]);
    return reply.send({ users, pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / parseInt(limit)) } });
  });

  // GET /admin/users/:id — user detail with latest trips
  fastify.get('/users/:id', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const user = await prisma.user.findUnique({
      where: { id },
      include: {
        riderProfile: true,
        driverProfile: { include: { activeVehicle: true } },
      },
    });
    if (!user) return reply.status(404).send({ error: 'NOT_FOUND' });

    const recentTrips = await prisma.trip.findMany({
      where: { OR: [{ riderId: id }, { driverId: id }] },
      take: 10,
      orderBy: { requestedAt: 'desc' },
    });

    return reply.send({ user, recentTrips });
  });

  // GET /admin/trips — all trips (unfiltered admin view)
  fastify.get('/trips', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const { page = '1', limit = '50', status } = request.query as { page?: string; limit?: string; status?: string };
    const skip = (parseInt(page ?? '1') - 1) * parseInt(limit ?? '50');
    const take = parseInt(limit ?? '50');

    const where: Record<string, unknown> = {};
    if (status) where.status = status;

    const [trips, total] = await Promise.all([
      prisma.trip.findMany({
        where,
        skip,
        take,
        orderBy: { requestedAt: 'desc' },
        include: {
          rider: { select: { fullName: true, phone: true } },
          payment: { select: { amount: true, status: true, method: true } },
        },
      }),
      prisma.trip.count({ where }),
    ]);

    return reply.send({ trips, pagination: { page: parseInt(page ?? '1'), limit: take, total, pages: Math.ceil(total / take) } });
  });

  // POST /admin/users/:id/suspend
  fastify.post('/users/:id/suspend', { preHandler: [(fastify as any).authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parseResult = suspendUserSchema.safeParse(request.body);
    if (!parseResult.success) return reply.status(400).send({ error: 'VALIDATION_ERROR' });

    const user = await prisma.user.update({
      where: { id },
      data: { status: parseResult.data.suspended ? 'SUSPENDED' : 'ACTIVE' },
    });

    await prisma.auditLog.create({ data: { adminId: (request.user as any).userId, action: parseResult.data.suspended ? 'SUSPEND_USER' : 'UNSUSPEND_USER', resource: 'User', resourceId: id, changes: { reason: parseResult.data.reason } } });
    return reply.send({ user: { id: user.id, status: user.status } });
  });

  // GET /admin/drivers/pending — drivers awaiting approval
  fastify.get('/drivers/pending', { preHandler: [(fastify as any).authorize(['ADMIN'])] }, async (_request, reply) => {
    const drivers = await prisma.driverProfile.findMany({
      where: { documents: { some: { status: 'PENDING' } } },
      include: { user: { select: { fullName: true, phone: true, email: true, avatarUrl: true } }, documents: true, vehicles: true },
    });
    return reply.send({ drivers });
  });

  // POST /admin/drivers/:id/approve — approve or reject driver
  fastify.post('/drivers/:id/approve', { preHandler: [(fastify as any).authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parseResult = approveDriverSchema.safeParse(request.body);
    if (!parseResult.success) return reply.status(400).send({ error: 'VALIDATION_ERROR' });

    const driver = await prisma.driverProfile.update({ where: { id }, data: { vehicles: { updateMany: { where: { status: 'PENDING' }, data: { status: parseResult.data.approved ? 'ACTIVE' : 'REJECTED' } } } } });

    // Update all pending documents
    await prisma.driverDocument.updateMany({
      where: { driverId: id, status: 'PENDING' },
      data: { status: parseResult.data.approved ? 'APPROVED' : 'REJECTED', reviewedBy: (request.user as any).userId, reviewedAt: new Date(), rejectionReason: parseResult.data.rejectionReason },
    });

    await prisma.auditLog.create({ data: { adminId: (request.user as any).userId, action: parseResult.data.approved ? 'APPROVE_DRIVER' : 'REJECT_DRIVER', resource: 'DriverProfile', resourceId: id, changes: { rejectionReason: parseResult.data.rejectionReason } } });
    return reply.send({ driver });
  });

  // GET /admin/stats — dashboard KPIs
  fastify.get('/stats', { preHandler: [(fastify as any).authorize(['ADMIN'])] }, async (_request, reply) => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const [totalUsers, totalDrivers, activeTrips, tripsToday, revenueToday] = await Promise.all([
      prisma.user.count({ where: { role: 'RIDER', status: 'ACTIVE' } }),
      prisma.driverProfile.count({ where: { status: 'ONLINE' } }),
      prisma.trip.count({ where: { status: { in: ['IN_PROGRESS', 'MATCHED', 'DRIVER_ARRIVING'] } } }),
      prisma.trip.count({ where: { status: 'COMPLETED', completedAt: { gte: today } } }),
      prisma.payment.aggregate({ where: { status: 'SUCCESS', createdAt: { gte: today } }, _sum: { amount: true } }),
    ]);

    return reply.send({ totalUsers, totalDrivers, activeTrips, tripsToday, revenueToday: Number(revenueToday._sum.amount || 0) });
  });

  // GET /admin/audit-log
  fastify.get('/audit-log', { preHandler: [(fastify as any).authorize(['ADMIN'])] }, async (request, reply) => {
    const { page = '1', limit = '50' } = request.query as any;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({ skip, take: parseInt(limit), orderBy: { createdAt: 'desc' } }),
      prisma.auditLog.count(),
    ]);
    return reply.send({ auditLogs: logs, pagination: { page: parseInt(page), total, pages: Math.ceil(total / parseInt(limit)) } });
  });

  // ─── Driver Suspension Management ───────────────────────────

  // POST /admin/drivers/:id/suspend — manually suspend a driver
  fastify.post('/drivers/:id/suspend', { preHandler: [(fastify as any).authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const schema = z.object({
      type: z.enum(['TEMPORARY', 'PERMANENT']).default('TEMPORARY'),
      reason: z.string().min(5).max(500),
      durationDays: z.number().int().min(1).max(365).optional(),
    });
    const parseResult = schema.safeParse(request.body);
    if (!parseResult.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });

    const driver = await prisma.driverProfile.findUnique({ where: { id } });
    if (!driver) return reply.status(404).send({ error: 'DRIVER_NOT_FOUND' });

    const { suspensionId } = await applySuspension(
      prisma,
      id,
      parseResult.data.type,
      parseResult.data.reason,
      (request.user as any).userId,
    );

    await prisma.auditLog.create({
      data: {
        adminId: (request.user as any).userId,
        action: `SUSPEND_DRIVER_${parseResult.data.type}`,
        resource: 'DriverProfile',
        resourceId: id,
        changes: { reason: parseResult.data.reason, type: parseResult.data.type, suspensionId },
      },
    });

    return reply.send({ suspended: true, suspensionId, type: parseResult.data.type });
  });

  // POST /admin/drivers/:id/lift-suspension — lift an active suspension
  fastify.post('/drivers/:id/lift-suspension', { preHandler: [(fastify as any).authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };

    const activeSuspension = await prisma.driverSuspension.findFirst({
      where: { driverId: id, liftedAt: null },
      orderBy: { startedAt: 'desc' },
    });

    if (!activeSuspension) {
      return reply.status(404).send({ error: 'NO_ACTIVE_SUSPENSION', message: 'Driver has no active suspension' });
    }

    const result = await liftSuspension(prisma, activeSuspension.id, (request.user as any).userId);
    if (!result.lifted) {
      return reply.status(422).send({ error: 'LIFT_FAILED', message: result.error });
    }

    await prisma.auditLog.create({
      data: {
        adminId: (request.user as any).userId,
        action: 'LIFT_DRIVER_SUSPENSION',
        resource: 'DriverSuspension',
        resourceId: activeSuspension.id,
        changes: { driverId: id },
      },
    });

    return reply.send({ lifted: true });
  });

  // GET /admin/drivers/suspended — list all currently suspended drivers
  fastify.get('/drivers/suspended', { preHandler: [(fastify as any).authorize(['ADMIN'])] }, async (request, reply) => {
    const { page = '1', limit = '50' } = request.query as any;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const where = {
      status: { in: ['SUSPENDED_TEMPORARY', 'SUSPENDED_PERMANENT'] as any[] },
    };

    const [drivers, total] = await Promise.all([
      prisma.driverProfile.findMany({
        where,
        skip,
        take: parseInt(limit),
        include: {
          user: { select: { fullName: true, phone: true, email: true } },
          suspensions: { where: { liftedAt: null }, take: 1 },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.driverProfile.count({ where }),
    ]);

    return reply.send({ drivers, pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / parseInt(limit)) } });
  });

  // GET /admin/drivers/:id/performance — view driver performance metrics
  fastify.get('/drivers/:id/performance', { preHandler: [(fastify as any).authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };

    const metrics = await getDriverPerformance(prisma, id);
    if (!metrics) return reply.status(404).send({ error: 'DRIVER_NOT_FOUND' });

    return reply.send({ performance: metrics });
  });

  // ─── Wallet Top-Up Reconciliation (cash economy) ────────────
  // Riders request a top-up and pay an agent in cash; an admin confirms receipt,
  // which credits the wallet. Balance is never minted without confirmation.

  // GET /admin/wallet-topups — list top-up requests (default: PENDING)
  fastify.get('/wallet-topups', { preHandler: [(fastify as any).authorize(['ADMIN'])] }, async (request, reply) => {
    const { status = 'PENDING', page = '1', limit = '50' } = request.query as any;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const where: any = {};
    if (status !== 'ALL') where.status = status;

    const [topUps, total] = await Promise.all([
      prisma.walletTopUp.findMany({
        where,
        skip,
        take: parseInt(limit),
        orderBy: { createdAt: 'asc' },
        include: { user: { select: { fullName: true, phone: true, email: true } } },
      }),
      prisma.walletTopUp.count({ where }),
    ]);

    return reply.send({ topUps, pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / parseInt(limit)) } });
  });

  // POST /admin/wallet-topups/:id/confirm — confirm cash received → credit wallet
  fastify.post('/wallet-topups/:id/confirm', { preHandler: [(fastify as any).authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const topUp = await prisma.walletTopUp.findUnique({ where: { id } });
    if (!topUp) return reply.status(404).send({ error: 'TOPUP_NOT_FOUND' });
    if (topUp.status !== 'PENDING') {
      return reply.status(409).send({ error: 'TOPUP_ALREADY_PROCESSED', message: `Top-up is ${topUp.status}` });
    }

    const adminId = (request.user as any).userId;
    const amount = Number(topUp.amount);

    // Atomic: credit wallet + ledger transaction + mark top-up confirmed
    const confirmed = await prisma.$transaction(async (tx: any) => {
      let wallet = await tx.wallet.findUnique({ where: { userId: topUp.userId } });
      if (!wallet) wallet = await tx.wallet.create({ data: { userId: topUp.userId } });

      const newBalance = Number(wallet.balance) + amount;
      await tx.wallet.update({ where: { id: wallet.id }, data: { balance: newBalance } });
      await tx.walletTransaction.create({
        data: {
          walletId: wallet.id,
          type: 'TOP_UP',
          amount,
          balanceAfter: newBalance,
          description: `Cash top-up confirmed (ref ${topUp.reference ?? topUp.id})`,
          reference: topUp.reference ?? topUp.id,
        },
      });
      return tx.walletTopUp.update({
        where: { id },
        data: { status: 'CONFIRMED', confirmedBy: adminId, confirmedAt: new Date() },
      });
    });

    await prisma.auditLog.create({
      data: { adminId, action: 'CONFIRM_WALLET_TOPUP', resource: 'WalletTopUp', resourceId: id, changes: { amount, userId: topUp.userId } },
    });

    // Notify user their top-up was confirmed
    void notifyUser(prisma, topUp.userId, {
      type: 'TOPUP_CONFIRMED',
      title: 'Wallet top-up confirmed',
      body: `Your cash top-up of $${amount.toFixed(2)} has been confirmed. Your wallet balance has been updated.`,
      data: { topUpId: id, amount },
    });

    return reply.send({ topUp: confirmed });
  });

  // POST /admin/wallet-topups/:id/reject — reject a top-up request (no balance change)
  fastify.post('/wallet-topups/:id/reject', { preHandler: [(fastify as any).authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const schema = z.object({ reason: z.string().max(500).optional() });
    const parseResult = schema.safeParse(request.body ?? {});
    const reason = parseResult.success ? parseResult.data.reason : undefined;

    const topUp = await prisma.walletTopUp.findUnique({ where: { id } });
    if (!topUp) return reply.status(404).send({ error: 'TOPUP_NOT_FOUND' });
    if (topUp.status !== 'PENDING') {
      return reply.status(409).send({ error: 'TOPUP_ALREADY_PROCESSED', message: `Top-up is ${topUp.status}` });
    }

    const updated = await prisma.walletTopUp.update({
      where: { id },
      data: { status: 'REJECTED', rejectionReason: reason, confirmedBy: (request.user as any).userId, confirmedAt: new Date() },
    });

    await prisma.auditLog.create({
      data: { adminId: (request.user as any).userId, action: 'REJECT_WALLET_TOPUP', resource: 'WalletTopUp', resourceId: id, changes: { reason, userId: topUp.userId } },
    });

    // Notify user their top-up was rejected
    void notifyUser(prisma, topUp.userId, {
      type: 'TOPUP_REJECTED',
      title: 'Wallet top-up rejected',
      body: reason
        ? `Your top-up request was rejected. Reason: ${reason}`
        : 'Your top-up request was rejected. Please contact support for details.',
      data: { topUpId: id },
    });

    return reply.send({ topUp: updated });
  });
};
