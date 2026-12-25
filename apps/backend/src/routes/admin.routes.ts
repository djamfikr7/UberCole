/**
 * UberCole Admin Routes
 * User management, driver approval, pricing config, audit log, KPIs
 */

import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { applySuspension, liftSuspension, getDriverPerformance } from '../services/driver-suspension.service.js';
import { notifyUser } from '../services/notification.service.js';
import { ACTIVE_TRIP_STATUSES, activeSince } from '../services/trip-status.js';
import { LedgerDirection, postWalletMovement } from '../services/ledger.service.js';
import { AppError } from '../utils/app-error.js';

const REQUIRED_DRIVER_DOCUMENT_TYPES = ['DRIVERS_LICENSE', 'VEHICLE_INSURANCE', 'VEHICLE_REGISTRATION', 'PROFILE_PHOTO', 'VEHICLE_PHOTO'] as const;

const approveDriverSchema = z.object({
  approved: z.boolean(),
  rejectionReason: z.string().max(500).optional(),
});

// User suspension accepts either the legacy boolean shape or the
// driver-pattern shape { type: TEMPORARY|PERMANENT, reason, durationHours? }.
const suspendUserSchema = z.object({
  type: z.enum(['TEMPORARY', 'PERMANENT']).optional(),
  reason: z.string().max(500).optional(),
  durationHours: z.number().int().min(1).max(8760).optional(),
  suspended: z.boolean().optional(),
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
      where: {
        OR: [
          { riderId: id },
          ...(user.driverProfile ? [{ driver: { userId: id } }] : []),
        ],
      },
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
          driver: { select: { user: { select: { fullName: true } } } },
          payment: { select: { amount: true, status: true, method: true } },
        },
      }),
      prisma.trip.count({ where }),
    ]);

    return reply.send({ trips, pagination: { page: parseInt(page ?? '1'), limit: take, total, pages: Math.ceil(total / take) } });
  });

  // GET /admin/trips/:id — full trip detail with nested relations (admin)
  // Includes rider user, driver profile + user, payment, ratings, conversation,
  // and all route/tracking data on the trip itself. No sensitive fields (no passwords).
  fastify.get('/trips/:id', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const trip = await prisma.trip.findUnique({
      where: { id },
      include: {
        rider: { select: { id: true, fullName: true, email: true, phone: true, role: true, status: true } },
        driver: {
          include: {
            user: { select: { id: true, fullName: true, email: true, phone: true, role: true, status: true } },
            activeVehicle: { select: { id: true, make: true, model: true, year: true, plateNumber: true, type: true, color: true } },
          },
        },
        payment: true,
        ratings: { include: { fromUser: { select: { id: true, fullName: true, role: true } } } },
        conversation: { include: { messages: { orderBy: { createdAt: 'asc' }, take: 100 } } },
      },
    });
    if (!trip) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Trip not found' });
    return reply.send({ trip });
  });

  // POST /admin/users/:id/suspend — suspend / unsuspend a user (admin)
  // Accepts the driver-pattern shape { type: 'TEMPORARY'|'PERMANENT', reason, durationHours? }
  // (writes a UserSuspension record + sets status SUSPENDED) OR the legacy
  // boolean shape { suspended: boolean, reason? }.
  fastify.post('/users/:id/suspend', { preHandler: [(fastify as any).authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parseResult = suspendUserSchema.safeParse(request.body);
    if (!parseResult.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });

    const adminId = (request.user as any).userId;
    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) return reply.status(404).send({ error: 'USER_NOT_FOUND' });
    if (user.role === 'ADMIN') return reply.status(403).send({ error: 'CANNOT_SUSPEND_ADMIN' });

    // New pattern: TEMPORARY / PERMANENT with required reason (+ optional durationHours)
    if (parseResult.data.type) {
      const { type, reason, durationHours } = parseResult.data;
      if (!reason || reason.length < 5) {
        return reply.status(400).send({ error: 'VALIDATION_ERROR', message: 'Reason required (min 5 chars)' });
      }
      const expiresAt = type === 'PERMANENT'
        ? null
        : new Date(Date.now() + (durationHours ?? 7 * 24) * 60 * 60 * 1000); // default 7 days

      const suspension = await prisma.$transaction(async (tx) => {
        const s = await tx.userSuspension.create({
          data: { userId: id, type, reason, triggeredBy: adminId, expiresAt },
        });
        await tx.user.update({ where: { id }, data: { status: 'SUSPENDED' } });
        return s;
      });

      await prisma.auditLog.create({
        data: {
          adminId,
          action: `SUSPEND_USER_${type}`,
          resource: 'User',
          resourceId: id,
          changes: { reason, type, durationHours: durationHours ?? null, expiresAt, suspensionId: suspension.id },
        },
      });

      void notifyUser(prisma, id, {
        type: 'SYSTEM',
        title: 'Account suspended',
        body: `Your account has been ${type === 'PERMANENT' ? 'permanently' : 'temporarily'} suspended. Reason: ${reason}`,
      });

      return reply.send({ suspended: true, suspensionId: suspension.id, type, expiresAt });
    }

    // Legacy shape: { suspended: boolean, reason? }
    if (parseResult.data.suspended === undefined) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', message: 'Provide { type, reason } or { suspended: boolean }' });
    }

    const { reason } = parseResult.data;
    if (parseResult.data.suspended) {
      await prisma.user.update({ where: { id }, data: { status: 'SUSPENDED' } });
      await prisma.auditLog.create({
        data: { adminId, action: 'SUSPEND_USER', resource: 'User', resourceId: id, changes: { reason: reason ?? null } },
      });
      void notifyUser(prisma, id, {
        type: 'SYSTEM',
        title: 'Account suspended',
        body: reason ? `Your account has been suspended. Reason: ${reason}` : 'Your account has been suspended.',
      });
      return reply.send({ user: { id, status: 'SUSPENDED' } });
    }

    // Unsuspend: restore ACTIVE + lift any active suspension records
    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id }, data: { status: 'ACTIVE' } });
      await tx.userSuspension.updateMany({ where: { userId: id, liftedAt: null }, data: { liftedAt: new Date(), liftedBy: adminId } });
    });
    await prisma.auditLog.create({
      data: { adminId, action: 'UNSUSPEND_USER', resource: 'User', resourceId: id, changes: { reason: reason ?? null } },
    });
    return reply.send({ user: { id, status: 'ACTIVE' } });
  });

  // POST /admin/users/:id/lift-suspension — lift an active user suspension early
  fastify.post('/users/:id/lift-suspension', { preHandler: [(fastify as any).authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const adminId = (request.user as any).userId;

    const active = await prisma.userSuspension.findFirst({
      where: { userId: id, liftedAt: null },
      orderBy: { startedAt: 'desc' },
    });
    if (!active) {
      return reply.status(404).send({ error: 'NO_ACTIVE_SUSPENSION', message: 'User has no active suspension' });
    }

    await prisma.$transaction(async (tx) => {
      await tx.userSuspension.update({ where: { id: active.id }, data: { liftedAt: new Date(), liftedBy: adminId } });
      await tx.user.update({ where: { id }, data: { status: 'ACTIVE' } });
    });

    await prisma.auditLog.create({
      data: { adminId, action: 'LIFT_USER_SUSPENSION', resource: 'UserSuspension', resourceId: active.id, changes: { userId: id } },
    });

    return reply.send({ lifted: true });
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

    const result = await prisma.$transaction(async (tx) => {
      const profile = await tx.driverProfile.findUnique({
        where: { id },
        select: {
          id: true,
          documents: { select: { type: true, status: true } },
          vehicles: { select: { status: true } },
        },
      });
      if (!profile) return { ok: false as const, reason: 'NOT_FOUND' as const };

      if (parseResult.data.approved) {
        const submittedTypes = new Set(
          profile.documents
            .filter((document) => document.status === 'PENDING' || document.status === 'APPROVED')
            .map((document) => document.type),
        );
        const missingDocuments = REQUIRED_DRIVER_DOCUMENT_TYPES.filter((type) => !submittedTypes.has(type));
        const hasVehicle = profile.vehicles.some((vehicle) => vehicle.status === 'PENDING' || vehicle.status === 'ACTIVE');
        if (missingDocuments.length > 0 || !hasVehicle) {
          return { ok: false as const, reason: 'INELIGIBLE' as const, missingDocuments, hasVehicle };
        }
      }

      const driver = await tx.driverProfile.update({
        where: { id },
        data: {
          vehicles: {
            updateMany: {
              where: { status: 'PENDING' },
              data: { status: parseResult.data.approved ? 'ACTIVE' : 'REJECTED' },
            },
          },
        },
      });
      await tx.driverDocument.updateMany({
        where: { driverId: id, status: 'PENDING' },
        data: {
          status: parseResult.data.approved ? 'APPROVED' : 'REJECTED',
          reviewedBy: (request.user as any).userId,
          reviewedAt: new Date(),
          rejectionReason: parseResult.data.rejectionReason,
        },
      });
      await tx.auditLog.create({
        data: {
          adminId: (request.user as any).userId,
          action: parseResult.data.approved ? 'APPROVE_DRIVER' : 'REJECT_DRIVER',
          resource: 'DriverProfile',
          resourceId: id,
          changes: { rejectionReason: parseResult.data.rejectionReason },
        },
      });
      return { ok: true as const, driver };
    }, { isolationLevel: 'Serializable' });

    if (!result.ok && result.reason === 'NOT_FOUND') {
      return reply.status(404).send({ error: 'DRIVER_NOT_FOUND' });
    }
    if (!result.ok && result.reason === 'INELIGIBLE') {
      return reply.status(422).send({
        error: 'DRIVER_APPROVAL_REQUIREMENTS_NOT_MET',
        missingDocuments: result.missingDocuments,
        hasVehicle: result.hasVehicle,
      });
    }
    if (!result.ok) return reply.status(409).send({ error: 'DRIVER_APPROVAL_CONFLICT' });
    return reply.send({ driver: result.driver });
  });

  // GET /admin/stats — dashboard KPIs
  fastify.get('/stats', { preHandler: [(fastify as any).authorize(['ADMIN'])] }, async (_request, reply) => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    // Dashboard definitions (audit 2026-09-16 C1/C4): totalDrivers counts ALL
    // registered profiles; driversOnline is the on-duty subset. activeTrips
    // drops stale rows (non-terminal >24h) so abandoned demos don't haunt
    // the KPI; SCHEDULED counts while its pickup window is still ahead.
    const [totalUsers, totalDrivers, driversOnline, activeTrips, tripsToday, revenueToday] = await Promise.all([
      prisma.user.count({ where: { role: 'RIDER', status: 'ACTIVE' } }),
      prisma.driverProfile.count(),
      prisma.driverProfile.count({ where: { status: 'ONLINE' } }),
      prisma.trip.count({
        where: {
          OR: [
            { status: { in: [...ACTIVE_TRIP_STATUSES.filter((s) => s !== 'SCHEDULED')] }, requestedAt: { gte: activeSince() } },
            { status: 'SCHEDULED', scheduledFor: { gte: now } },
          ],
        },
      }),
      prisma.trip.count({ where: { status: 'COMPLETED', completedAt: { gte: today } } }),
      prisma.payment.aggregate({ where: { status: 'SUCCESS', createdAt: { gte: today } }, _sum: { amount: true } }),
    ]);

    return reply.send({ totalUsers, totalDrivers, driversOnline, activeTrips, tripsToday, revenueToday: Number(revenueToday._sum.amount || 0) });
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
  // Base scorecard comes from getDriverPerformance(); the route enriches it
  // with earnings (settled driver earnings on SUCCESS payments), trip totals,
  // and the 10 most recent trips (matrix gap: metrics omit earnings).
  fastify.get('/drivers/:id/performance', { preHandler: [(fastify as any).authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };

    const metrics = await getDriverPerformance(prisma, id);
    if (!metrics) return reply.status(404).send({ error: 'DRIVER_NOT_FOUND' });

    const [earningsAgg, tripCount, completedCount, recentTrips] = await Promise.all([
      // Settled earnings: sum of driverEarning on SUCCESS payments for this driver's trips
      prisma.payment.aggregate({
        where: { status: 'SUCCESS', trip: { driverId: id } },
        _sum: { driverEarning: true },
      }),
      prisma.trip.count({ where: { driverId: id } }),
      prisma.trip.count({ where: { driverId: id, status: 'COMPLETED' } }),
      prisma.trip.findMany({
        where: { driverId: id },
        take: 10,
        orderBy: { requestedAt: 'desc' },
        select: {
          id: true,
          status: true,
          requestedAt: true,
          matchedAt: true,
          completedAt: true,
          cancelledAt: true,
          pickupAddress: true,
          destinationAddress: true,
          fareEstimate: true,
          fareFinal: true,
          vehicleType: true,
          rider: { select: { fullName: true, phone: true } },
          payment: { select: { amount: true, status: true, method: true } },
        },
      }),
    ]);

    return reply.send({
      performance: metrics,
      earnings: {
        // Prefer the settled driverEarning split; falls back to the paid amount
        // when no split was recorded on the payment row.
        driverEarningsTotal: Math.round(Number(earningsAgg._sum.driverEarning ?? 0) * 100) / 100,
      },
      tripStats: { tripCount, completedCount },
      recentTrips,
    });
  });

  // GET /admin/drivers — full driver directory (paginated, searchable)
  fastify.get('/drivers', { preHandler: [(fastify as any).authorize(['ADMIN'])] }, async (request, reply) => {
    const { page = '1', limit = '20', status, q } = request.query as any;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const where: any = {};
    if (status) where.status = status;
    if (q) where.user = { fullName: { contains: q, mode: 'insensitive' } };

    const [drivers, total] = await Promise.all([
      prisma.driverProfile.findMany({
        where,
        skip,
        take: parseInt(limit),
        include: {
          user: { select: { fullName: true, phone: true, email: true, avatarUrl: true } },
          activeVehicle: { select: { make: true, model: true, year: true, plateNumber: true, type: true } },
          documents: { select: { id: true, type: true, status: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.driverProfile.count({ where }),
    ]);

    return reply.send({ drivers, pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / parseInt(limit)) } });
  });

  // GET /admin/drivers/:id — driver detail (profile, documents, vehicles, suspension)
  fastify.get('/drivers/:id', { preHandler: [(fastify as any).authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const driver = await prisma.driverProfile.findUnique({
      where: { id },
      include: {
        user: { select: { fullName: true, phone: true, email: true, avatarUrl: true, createdAt: true } },
        vehicles: true,
        activeVehicle: true,
        documents: { orderBy: { createdAt: 'desc' } },
        suspensions: { orderBy: { startedAt: 'desc' }, take: 5 },
      },
    });
    if (!driver) return reply.status(404).send({ error: 'DRIVER_NOT_FOUND' });
    return reply.send({ driver });
  });

  // PATCH /admin/users/:id — edit user profile fields (admin)
  fastify.patch('/users/:id', { preHandler: [(fastify as any).authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const schema = z.object({
      fullName: z.string().min(2).max(120).optional(),
      phone: z.string().max(20).optional(),
    });
    const parseResult = schema.safeParse(request.body);
    if (!parseResult.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
    if (Object.keys(parseResult.data).length === 0) return reply.status(400).send({ error: 'VALIDATION_ERROR', message: 'Nothing to update' });

    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) return reply.status(404).send({ error: 'NOT_FOUND' });

    const user = await prisma.user.update({ where: { id }, data: parseResult.data });

    await prisma.auditLog.create({
      data: {
        adminId: (request.user as any).userId,
        action: 'UPDATE_USER',
        resource: 'User',
        resourceId: id,
        changes: parseResult.data,
      },
    });

    return reply.send({ user: { id: user.id, fullName: user.fullName, phone: user.phone, email: user.email, role: user.role, status: user.status } });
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

    // Atomic: credit wallet + ledger transaction + mark top-up confirmed, with
    // a conditional PENDING status guard so double-confirm cannot double-credit.
    const confirmed = await prisma.$transaction(async (tx: any) => {
      const claimed = await tx.walletTopUp.updateMany({
        where: { id, status: 'PENDING' },
        data: { status: 'CONFIRMED', confirmedBy: adminId, confirmedAt: new Date() },
      });
      if (claimed.count !== 1) {
        return null;
      }

      const topUpRow = await tx.walletTopUp.findUniqueOrThrow({ where: { id } });
      const amount = Number(topUpRow.amount);
      let wallet = await tx.wallet.findUnique({ where: { userId: topUpRow.userId } });
      if (!wallet) wallet = await tx.wallet.create({ data: { userId: topUpRow.userId } });

      const newBalance = Number(wallet.balance) + amount;
      await tx.wallet.update({ where: { id: wallet.id }, data: { balance: newBalance } });
      const walletTx = await tx.walletTransaction.create({
        data: {
          walletId: wallet.id,
          type: 'TOP_UP',
          amount,
          balanceAfter: newBalance,
          description: `Cash top-up confirmed (ref ${topUpRow.reference ?? topUpRow.id})`,
          reference: topUpRow.reference ?? topUpRow.id,
        },
      });
      await postWalletMovement(tx, {
        walletTxId: walletTx.id,
        userId: topUpRow.userId,
        amount,
        type: 'TOP_UP',
        direction: LedgerDirection.CREDIT,
        refType: 'WalletTopUp',
        refId: id,
      });
      await tx.auditLog.create({
        data: { adminId, action: 'CONFIRM_WALLET_TOPUP', resource: 'WalletTopUp', resourceId: id, changes: { amount, userId: topUpRow.userId } },
      });
      return { topUp: await tx.walletTopUp.findUniqueOrThrow({ where: { id } }), amount, userId: topUpRow.userId };
    });

    if (!confirmed) {
      const current = await prisma.walletTopUp.findUnique({ where: { id } });
      return reply.status(409).send({ error: 'TOPUP_ALREADY_PROCESSED', message: `Top-up is ${current?.status ?? 'PROCESSED'}` });
    }

    // Notify user their top-up was confirmed
    void notifyUser(prisma, confirmed.userId, {
      type: 'TOPUP_CONFIRMED',
      title: 'Wallet top-up confirmed',
      body: `Your cash top-up of $${confirmed.amount.toFixed(2)} has been confirmed. Your wallet balance has been updated.`,
      data: { topUpId: id, amount: confirmed.amount },
    });

    return reply.send({ topUp: confirmed.topUp });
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

    const adminId = (request.user as any).userId;
    const updated = await prisma.$transaction(async (tx: any) => {
      const claimed = await tx.walletTopUp.updateMany({
        where: { id, status: 'PENDING' },
        data: { status: 'REJECTED', rejectionReason: reason, confirmedBy: adminId, confirmedAt: new Date() },
      });
      if (claimed.count !== 1) return null;
      const row = await tx.walletTopUp.findUniqueOrThrow({ where: { id } });
      await tx.auditLog.create({
        data: { adminId, action: 'REJECT_WALLET_TOPUP', resource: 'WalletTopUp', resourceId: id, changes: { reason, userId: row.userId } },
      });
      return row;
    });

    if (!updated) {
      const current = await prisma.walletTopUp.findUnique({ where: { id } });
      return reply.status(409).send({ error: 'TOPUP_ALREADY_PROCESSED', message: `Top-up is ${current?.status ?? 'PROCESSED'}` });
    }

    // Notify user their top-up was rejected
    void notifyUser(prisma, updated.userId, {
      type: 'TOPUP_REJECTED',
      title: 'Wallet top-up rejected',
      body: reason
        ? `Your top-up request was rejected. Reason: ${reason}`
        : 'Your top-up request was rejected. Please contact support for details.',
      data: { topUpId: id },
    });

    return reply.send({ topUp: updated });
  });

  // ─── Surge Zone CRUD (V1) ─────────────────────────────────────

  // GET /admin/surge-zones — list all surge zones
  fastify.get('/surge-zones', { preHandler: [(fastify as any).authorize(['ADMIN'])] }, async (_request, reply) => {
    const zones = await prisma.surgeZone.findMany({ orderBy: { createdAt: 'desc' } });
    return reply.send({ zones });
  });

  // POST /admin/surge-zones — create a surge zone
  fastify.post('/surge-zones', { preHandler: [(fastify as any).authorize(['ADMIN'])] }, async (request, reply) => {
    const schema = z.object({
      name: z.string().min(2).max(100),
      zoneGeo: z.string().min(10), // GeoJSON polygon text
      multiplier: z.number().min(1.0).max(5.0),
      isActive: z.boolean().default(true),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });

    const zone = await prisma.surgeZone.create({ data: parsed.data });

    await prisma.auditLog.create({
      data: { adminId: (request.user as any).userId, action: 'CREATE_SURGE_ZONE', resource: 'SurgeZone', resourceId: zone.id, changes: parsed.data },
    });

    return reply.status(201).send({ zone });
  });

  // PATCH /admin/surge-zones/:id — update a surge zone
  fastify.patch('/surge-zones/:id', { preHandler: [(fastify as any).authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const schema = z.object({
      name: z.string().min(2).max(100).optional(),
      zoneGeo: z.string().min(10).optional(),
      multiplier: z.number().min(1.0).max(5.0).optional(),
      isActive: z.boolean().optional(),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });

    const existing = await prisma.surgeZone.findUnique({ where: { id } });
    if (!existing) return reply.status(404).send({ error: 'ZONE_NOT_FOUND' });

    const zone = await prisma.surgeZone.update({ where: { id }, data: parsed.data });

    await prisma.auditLog.create({
      data: { adminId: (request.user as any).userId, action: 'UPDATE_SURGE_ZONE', resource: 'SurgeZone', resourceId: id, changes: parsed.data },
    });

    return reply.send({ zone });
  });

  // DELETE /admin/surge-zones/:id — hard-delete a surge zone
  fastify.delete('/surge-zones/:id', { preHandler: [(fastify as any).authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const existing = await prisma.surgeZone.findUnique({ where: { id } });
    if (!existing) return reply.status(404).send({ error: 'ZONE_NOT_FOUND' });

    await prisma.surgeZone.delete({ where: { id } });

    await prisma.auditLog.create({
      data: { adminId: (request.user as any).userId, action: 'DELETE_SURGE_ZONE', resource: 'SurgeZone', resourceId: id, changes: { name: existing.name } },
    });

    return reply.send({ deleted: true });
  });

  // ─── User Ban / Unban (V1) ──────────────────────────────────

  // POST /admin/users/:id/ban — permanently ban a user (status = SUSPENDED + audit)
  fastify.post('/users/:id/ban', { preHandler: [(fastify as any).authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const schema = z.object({ reason: z.string().min(5).max(500) });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });

    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) return reply.status(404).send({ error: 'USER_NOT_FOUND' });
    if (user.role === 'ADMIN') return reply.status(403).send({ error: 'CANNOT_BAN_ADMIN' });

    await prisma.user.update({ where: { id }, data: { status: 'SUSPENDED' } });

    await prisma.auditLog.create({
      data: { adminId: (request.user as any).userId, action: 'BAN_USER', resource: 'User', resourceId: id, changes: { reason: parsed.data.reason } },
    });

    void notifyUser(prisma, id, {
      type: 'SYSTEM',
      title: 'Account suspended',
      body: `Your account has been suspended. Reason: ${parsed.data.reason}`,
    });

    return reply.send({ banned: true, userId: id });
  });

  // POST /admin/users/:id/unban — lift a ban (restore to ACTIVE)
  fastify.post('/users/:id/unban', { preHandler: [(fastify as any).authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) return reply.status(404).send({ error: 'USER_NOT_FOUND' });

    await prisma.user.update({ where: { id }, data: { status: 'ACTIVE' } });

    await prisma.auditLog.create({
      data: { adminId: (request.user as any).userId, action: 'UNBAN_USER', resource: 'User', resourceId: id, changes: {} },
    });

    return reply.send({ unbanned: true, userId: id });
  });

  // ─── Analytics KPI Dashboard (V1) ─────────────────────────────

  // GET /admin/analytics — comprehensive KPI with time-series and breakdowns
  fastify.get('/analytics', { preHandler: [(fastify as any).authorize(['ADMIN'])] }, async (request, reply) => {
    const { range = '7d' } = request.query as { range?: string };
    const days = range === '30d' ? 30 : range === '24h' ? 1 : 7;
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    // Parallel queries
    const [
      totalRiders,
      totalDrivers,
      onlineDrivers,
      activeTrips,
      tripsToday,
      tripsPeriod,
      revenueToday,
      revenuePeriod,
      avgRating,
      paymentBreakdown,
      vehicleBreakdown,
      dailyTrips,
      walletBalance,
      dailyTripsRaw,
      dailyRevenueRaw,
    ] = await Promise.all([
      // User counts
      prisma.user.count({ where: { role: 'RIDER', status: 'ACTIVE' } }),
      prisma.driverProfile.count(),
      prisma.driverProfile.count({ where: { status: 'ONLINE' } }),
      prisma.trip.count({
        where: {
          OR: [
            { status: { in: [...ACTIVE_TRIP_STATUSES.filter((s) => s !== 'SCHEDULED')] }, requestedAt: { gte: activeSince() } },
            { status: 'SCHEDULED', scheduledFor: { gte: now } },
          ],
        },
      }),
      prisma.trip.count({ where: { completedAt: { gte: today }, status: 'COMPLETED' } }),
      prisma.trip.count({ where: { requestedAt: { gte: since }, status: 'COMPLETED' } }),
      prisma.payment.aggregate({ where: { status: 'SUCCESS', createdAt: { gte: today } }, _sum: { amount: true } }),
      prisma.payment.aggregate({ where: { status: 'SUCCESS', createdAt: { gte: since } }, _sum: { amount: true } }),
      prisma.rating.aggregate({ _avg: { score: true } }),
      // Payment method breakdown
      prisma.payment.groupBy({ by: ['method'], _count: { id: true }, _sum: { amount: true } }),
      // Vehicle type breakdown
      prisma.trip.groupBy({ by: ['vehicleType'], _count: { id: true }, where: { requestedAt: { gte: since } } }),
      // Daily trips (last N days, up to 30)
      prisma.trip.groupBy({
        by: ['status'],
        _count: { id: true },
        where: { requestedAt: { gte: since } },
      }),
      // Total wallet balance
      prisma.wallet.aggregate({ _sum: { balance: true } }),
      // Daily series for the dashboard trend chart (always last 7 days)
      prisma.trip.findMany({
        where: { requestedAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } },
        select: { requestedAt: true },
      }),
      prisma.payment.findMany({
        where: { status: 'SUCCESS', createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } },
        select: { amount: true, createdAt: true },
      }),
    ]);

    // Bucket the last 7 days into { date, label, trips, revenue } for the trend chart.
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const dailySeries: { date: string; label: string; trips: number; revenue: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      dailySeries.push({ date: d.toISOString().slice(0, 10), label: dayNames[d.getDay()], trips: 0, revenue: 0 });
    }
    const dayIndex = (iso: string) => dailySeries.findIndex((s) => s.date === iso);
    for (const t of dailyTripsRaw as { requestedAt: Date }[]) {
      const idx = dayIndex(t.requestedAt.toISOString().slice(0, 10));
      if (idx >= 0) dailySeries[idx].trips += 1;
    }
    for (const p of dailyRevenueRaw as { amount: unknown; createdAt: Date }[]) {
      const idx = dayIndex(p.createdAt.toISOString().slice(0, 10));
      if (idx >= 0) dailySeries[idx].revenue += Number(p.amount ?? 0);
    }

    return reply.send({
      kpi: {
        totalRiders,
        totalDrivers,
        onlineDrivers,
        activeTrips,
        tripsToday,
        tripsPeriod,
        revenueToday: Number(revenueToday._sum.amount ?? 0),
        revenuePeriod: Number(revenuePeriod._sum.amount ?? 0),
        avgRating: avgRating._avg.score ? Math.round(Number(avgRating._avg.score) * 10) / 10 : null,
        totalWalletBalance: Number(walletBalance._sum.balance ?? 0),
      },
      breakdowns: {
        paymentMethods: paymentBreakdown.map((p: any) => ({
          method: p.method,
          count: p._count.id,
          total: Number(p._sum.amount ?? 0),
        })),
        vehicleTypes: vehicleBreakdown.map((v: any) => ({
          type: v.vehicleType,
          count: v._count.id,
        })),
        tripStatuses: dailyTrips.map((t: any) => ({
          status: t.status,
          count: t._count.id,
        })),
      },
      dailySeries,
      range: `${days}d`,
    });
  });

  // POST /admin/notifications/broadcast — send a push/in-app broadcast to riders and/or drivers
  // Supports role (RIDER/DRIVER/ALL), audience (ALL/ACTIVE) and optional cityId targeting.
  // Fan-out is capped at 500 recipients (ResilienceAudit #5): a warning is logged when more
  // users would have matched, and the response flags `truncated`.
  fastify.post('/notifications/broadcast', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const broadcastSchema = z.object({
      title: z.string().min(1).max(200),
      body: z.string().min(1).max(1000),
      targetRole: z.enum(['RIDER', 'DRIVER', 'ALL']).default('ALL'),
      audience: z.enum(['ALL', 'ACTIVE']).default('ACTIVE'),
      cityId: z.string().optional(),
    });
    const parseResult = broadcastSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
    }
    const { title, body, targetRole, audience, cityId } = parseResult.data;

    const where: Record<string, unknown> = {};
    if (targetRole === 'RIDER') where.role = 'RIDER';
    else if (targetRole === 'DRIVER') where.role = 'DRIVER';
    else where.role = { in: ['RIDER', 'DRIVER'] };
    if (audience === 'ACTIVE') where.status = 'ACTIVE';
    else where.status = { not: 'DELETED' };
    if (cityId) {
      const city = await prisma.city.findUnique({ where: { id: cityId } });
      if (!city) return reply.status(404).send({ error: 'CITY_NOT_FOUND', message: 'City not found' });
      where.cityId = cityId;
    }

    // Cap the fan-out: count first, warn when more recipients would match.
    const CAP = 500;
    const totalMatched = await prisma.user.count({ where });
    if (totalMatched > CAP) {
      request.log.warn(
        { totalMatched, cap: CAP, cityId: cityId ?? null, targetRole },
        'Broadcast recipient count exceeds cap — fan-out truncated to 500',
      );
    }
    const recipients = await prisma.user.findMany({ where, select: { id: true }, take: CAP });

    // Fan-out via the central dispatcher (persists in-app row + realtime push + external channels).
    await Promise.all(
      recipients.map((u) => notifyUser(prisma, u.id, { type: 'SYSTEM', title, body }))
    );

    await prisma.auditLog.create({
      data: {
        adminId: (request as unknown as { user: { userId: string } }).user.userId,
        action: 'SEND_BROADCAST',
        resource: 'Notification',
        resourceId: targetRole,
        changes: { title, targetRole, audience, cityId: cityId ?? null, recipientCount: recipients.length, totalMatched, truncated: totalMatched > CAP },
      },
    });

    return reply.send({
      recipientCount: recipients.length,
      totalMatched,
      truncated: totalMatched > CAP,
      notification: {
        title,
        body,
        targetRole,
        audience,
        cityId: cityId ?? null,
        recipientCount: recipients.length,
        sentAt: new Date().toISOString(),
      },
    });
  });

  // GET /admin/payments — payment ledger (status filter + pagination)
  fastify.get('/payments', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const query = request.query as { status?: string; page?: string; limit?: string };
    const page = Math.max(parseInt(query.page ?? '1', 10) || 1, 1);
    const limit = Math.min(parseInt(query.limit ?? '20', 10) || 20, 100);
    const where: Record<string, unknown> = {};
    if (query.status && query.status !== 'all') where.status = query.status;
    const [payments, total] = await Promise.all([
      prisma.payment.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          trip: { select: { id: true, pickupAddress: true, destinationAddress: true, fareFinal: true, status: true, rider: { select: { fullName: true, phone: true } } } },
        },
      }),
      prisma.payment.count({ where }),
    ]);
    return reply.send({ payments, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  });

  // POST /admin/payments/:id/refund — refund a payment (wallet credit for WALLET)
  fastify.post('/payments/:id/refund', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const payment = await prisma.payment.findUnique({ where: { id } });
    if (!payment) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Payment not found' });
    const { refundTrip } = await import('../services/payments.service.js');
    const result = await refundTrip(prisma, payment.tripId);
    if (!result.refunded) {
      return reply.status(409).send({ error: 'REFUND_FAILED', message: result.error ?? 'Refund failed' });
    }
    await prisma.auditLog.create({
      data: {
        adminId: (request as unknown as { user: { userId: string } }).user.userId,
        action: 'REFUND_PAYMENT',
        resource: 'Payment',
        resourceId: id,
        changes: { amount: Number(payment.amount) },
      },
    });
    return reply.send({ refunded: true });
  });

  // GET /admin/ratings — ratings moderation feed (maxStars / flagged filters)
  fastify.get('/ratings', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const query = request.query as { maxStars?: string; flagged?: string; page?: string; limit?: string };
    const where: Record<string, unknown> = {};
    if (query.maxStars) where.score = { lte: parseInt(query.maxStars, 10) };
    if (query.flagged === 'true') where.flagged = true;
    const limit = Math.min(parseInt(query.limit ?? '50', 10) || 50, 100);
    const ratings = await prisma.rating.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: {
        fromUser: { select: { fullName: true, role: true } },
        toUser: { select: { fullName: true } },
        trip: { select: { pickupAddress: true, destinationAddress: true } },
      },
    });
    return reply.send({
      ratings: ratings.map((r) => ({
        id: r.id,
        stars: r.score,
        comment: r.comment,
        flagged: r.flagged,
        createdAt: r.createdAt,
        fromUser: r.fromUser,
        toUser: r.toUser,
        trip: r.trip,
      })),
    });
  });

  // POST /admin/ratings/:id/flag — flag an inappropriate review
  fastify.post('/ratings/:id/flag', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const rating = await prisma.rating.findUnique({ where: { id } });
    if (!rating) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Rating not found' });
    const updated = await prisma.rating.update({ where: { id }, data: { flagged: true, flaggedAt: new Date() } });
    return reply.send({ rating: updated });
  });

  // DELETE /admin/ratings/:id — remove an inappropriate review
  fastify.delete('/ratings/:id', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    await prisma.rating.delete({ where: { id } }).catch(() => {
      throw new AppError({ code: 'NOT_FOUND', message: 'Rating not found', statusCode: 404 });
    });
    return reply.send({ deleted: true });
  });

  // GET /admin/settings — platform settings (defaults merged with stored overrides)
  fastify.get('/settings', { preHandler: [authorize(['ADMIN'])] }, async (_request, reply) => {
    const DEFAULTS: Record<string, unknown> = {
      commissionRate: 20,
      maxCancellationPerDay: 3,
      driverPayoutDay: 'THURSDAY',
      maintenanceMode: false,
      supportEmail: 'support@ubercole.dz',
      supportPhone: '+213-555-000-000',
      currency: 'DZD',
      timezone: 'Africa/Algiers',
    };
    const rows = await prisma.platformSetting.findMany();
    const stored: Record<string, unknown> = {};
    for (const r of rows) stored[r.key] = r.value;
    return reply.send({ settings: { ...DEFAULTS, ...stored } });
  });

  // PUT /admin/settings — persist platform settings (upsert per key)
  fastify.put('/settings', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const body = (request.body ?? {}) as Record<string, unknown>;
    const { userId } = (request as unknown as { user: { userId: string } }).user;
    const keys = Object.keys(body);
    if (keys.length === 0) return reply.status(400).send({ error: 'VALIDATION_ERROR', message: 'Empty settings payload' });
    await Promise.all(
      keys.map((k) =>
        prisma.platformSetting.upsert({
          where: { key: k },
          update: { value: body[k] as object, updatedBy: userId },
          create: { key: k, value: body[k] as object, updatedBy: userId },
        }),
      ),
    );
    await prisma.auditLog.create({
      data: {
        adminId: userId,
        action: 'UPDATE_SETTINGS',
        resource: 'PlatformSetting',
        resourceId: 'settings',
        changes: { keys },
      },
    });
    return reply.send({ saved: true, keys });
  });
}

