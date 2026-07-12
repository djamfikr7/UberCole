/**
 * UberCole Admin Routes
 * User management, driver approval, pricing config, audit log, KPIs
 */

import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';

const approveDriverSchema = z.object({
  approved: z.boolean(),
  rejectionReason: z.string().max(500).optional(),
});

const suspendUserSchema = z.object({
  suspended: z.boolean(),
  reason: z.string().max(500).optional(),
});

export const adminRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma } = fastify as any;

  // GET /admin/users — list all users
  fastify.get('/users', { preHandler: [(fastify as any).authorize(['ADMIN'])] }, async (request, reply) => {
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
};
