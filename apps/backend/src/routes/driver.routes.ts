/**
 * UberCole Driver Routes
 * Driver profile, vehicles, documents, earnings, online status,
 * performance metrics, and suspension management.
 */

import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import type { Server as SocketIOServer } from 'socket.io';
import { getDriverPerformance } from '../services/driver-suspension.service.js';
import { emitDriverStatusChange, setDriverStatus, type DriverStatusValue } from '../services/driver-status.service.js';
import { getDriverPendingPayments } from '../services/payments.service.js';

const vehicleSchema = z.object({
  make: z.string().min(2).max(50),
  model: z.string().min(1).max(50),
  year: z.number().int().min(1990).max(new Date().getFullYear() + 1),
  color: z.string().min(2).max(30),
  plateNumber: z.string().min(3).max(20),
  type: z.enum(['ECONOMY', 'COMFORT', 'PREMIUM', 'XL', 'LUX', 'BIKE']),
  seats: z.number().int().min(1).max(8).default(4),
  hasAC: z.boolean().default(true),
  allowsPets: z.boolean().default(false),
});

const documentSchema = z.object({
  type: z.enum(['DRIVERS_LICENSE', 'VEHICLE_INSURANCE', 'VEHICLE_REGISTRATION', 'PROFILE_PHOTO', 'VEHICLE_PHOTO']),
  fileUrl: z.string().url(),
  expiryDate: z.string().datetime().optional(),
});

export const driverRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma, redis } = fastify as any;

  // GET /drivers/me
  fastify.get('/me', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    if ((request.user as any).role !== 'DRIVER') return reply.status(403).send({ error: 'FORBIDDEN' });

    const driver = await prisma.driverProfile.findUnique({
      where: { userId: (request.user as any).userId },
      include: { user: { select: { fullName: true, phone: true, email: true, avatarUrl: true } }, vehicles: true, activeVehicle: true, documents: true },
    });
    if (!driver) return reply.status(404).send({ error: 'DRIVER_PROFILE_NOT_FOUND' });
    return reply.send({ driver });
  });

  // PATCH /drivers/me — update status via the unified driver-status service
  // (audit 2026-12-25 S08: no BUSY in GEO, no OFFLINE mid-trip, no unsynchronized
  // REST/socket status writes). Emits realtime status / rejection directly.
  fastify.patch('/me', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    if ((request.user as any).role !== 'DRIVER') return reply.status(403).send({ error: 'FORBIDDEN' });
    const { status } = request.body as { status?: string };
    const allowed = ['ONLINE', 'OFFLINE', 'BUSY'];
    if (status && !allowed.includes(status)) return reply.status(400).send({ error: 'VALIDATION_ERROR', message: 'Invalid status' });
    // BUSY is a legacy no-op status ignored by matching; never GEOADD it.
    if (status === 'BUSY') return reply.status(400).send({ error: 'INVALID_STATE', message: 'BUSY status is not available' });

    const userId = (request.user as any).userId as string;
    const io = (fastify as any).io as SocketIOServer | undefined;

    if (!status) {
      const driver = await prisma.driverProfile.findUnique({ where: { userId } });
      if (!driver) return reply.status(404).send({ error: 'DRIVER_PROFILE_NOT_FOUND' });
      return reply.send({ driver });
    }

    const result = await setDriverStatus({
      prisma,
      redis,
      userId,
      status: status as 'ONLINE' | 'OFFLINE',
    });

    if (!result.ok) {
      emitDriverStatusChange(userId, status as DriverStatusValue, false, result.reason);
      io?.to(`user:${userId}`).emit('driver:status:rejected', { status, reason: result.reason });
      const httpStatus = result.reason === 'DRIVER_SUSPENDED' ? 409 : result.reason === 'ACTIVE_TRIP' ? 409 : 400;
      return reply.status(httpStatus).send({ error: result.reason, message: `Cannot set status to ${status}` });
    }

    const driver = await prisma.driverProfile.findUnique({ where: { userId } });
    emitDriverStatusChange(userId, result.status, true);
    io?.to('role:DISPATCHER').emit('driver:status', { driverId: userId, status: result.status });
    return reply.send({ driver });
  });

  // POST /drivers/me/vehicles
  fastify.post('/me/vehicles', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    if ((request.user as any).role !== 'DRIVER') return reply.status(403).send({ error: 'FORBIDDEN' });
    const parseResult = vehicleSchema.safeParse(request.body);
    if (!parseResult.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });

    const driver = await prisma.driverProfile.findUnique({ where: { userId: (request.user as any).userId } });
    if (!driver) return reply.status(404).send({ error: 'DRIVER_PROFILE_NOT_FOUND' });

    const existingPlate = await prisma.vehicle.findUnique({ where: { plateNumber: parseResult.data.plateNumber } });
    if (existingPlate) return reply.status(409).send({ error: 'PLATE_EXISTS', message: 'Vehicle with this plate already exists' });

    const vehicle = await prisma.vehicle.create({ data: { ...parseResult.data, driverId: driver.id, isXL: parseResult.data.type === 'XL', isLuxury: parseResult.data.type === 'LUX' } });
    return reply.status(201).send({ vehicle });
  });

  // GET /drivers/me/vehicles
  fastify.get('/me/vehicles', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    if ((request.user as any).role !== 'DRIVER') return reply.status(403).send({ error: 'FORBIDDEN' });
    const driver = await prisma.driverProfile.findUnique({ where: { userId: (request.user as any).userId }, include: { vehicles: true } });
    return reply.send({ vehicles: driver?.vehicles || [] });
  });

  // PATCH /drivers/me/active-vehicle
  fastify.patch('/me/active-vehicle', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    if ((request.user as any).role !== 'DRIVER') return reply.status(403).send({ error: 'FORBIDDEN' });
    const { vehicleId } = request.body as { vehicleId: string };
    const driver = await prisma.driverProfile.findUnique({ where: { userId: (request.user as any).userId } });
    const vehicle = await prisma.vehicle.findFirst({ where: { id: vehicleId, driverId: driver?.id } });
    if (!vehicle) return reply.status(404).send({ error: 'VEHICLE_NOT_FOUND' });

    await prisma.driverProfile.update({ where: { id: driver!.id }, data: { activeVehicleId: vehicleId } });
    return reply.send({ message: 'Active vehicle updated' });
  });

  // POST /drivers/me/documents
  fastify.post('/me/documents', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    if ((request.user as any).role !== 'DRIVER') return reply.status(403).send({ error: 'FORBIDDEN' });
    const parseResult = documentSchema.safeParse(request.body);
    if (!parseResult.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });

    const driver = await prisma.driverProfile.findUnique({ where: { userId: (request.user as any).userId } });
    if (!driver) return reply.status(404).send({ error: 'DRIVER_PROFILE_NOT_FOUND' });

    const doc = await prisma.driverDocument.create({
      data: {
        driverId: driver.id,
        type: parseResult.data.type,
        fileUrl: parseResult.data.fileUrl,
        expiryDate: parseResult.data.expiryDate ? new Date(parseResult.data.expiryDate) : null,
      },
    });
    return reply.status(201).send({ document: doc });
  });

  // GET /drivers/me/earnings
  fastify.get('/me/earnings', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    if ((request.user as any).role !== 'DRIVER') return reply.status(403).send({ error: 'FORBIDDEN' });
    const { period = 'daily' } = request.query as { period?: string };

    const driver = await prisma.driverProfile.findUnique({ where: { userId: (request.user as any).userId } });
    if (!driver) return reply.status(404).send({ error: 'DRIVER_PROFILE_NOT_FOUND' });

    const now = new Date();
    const startDate = new Date();
    if (period === 'daily') startDate.setDate(now.getDate() - 1);
    else if (period === 'weekly') startDate.setDate(now.getDate() - 7);
    else if (period === 'monthly') startDate.setMonth(now.getMonth() - 1);

    const trips = await prisma.trip.findMany({
      where: { driverId: driver.id, status: 'COMPLETED', completedAt: { gte: startDate } },
      select: { fareFinal: true, completedAt: true, distanceMeters: true },
    });

    const totalEarnings = trips.reduce((sum: number, t: any) => sum + Number(t.fareFinal || 0), 0);
    const totalTrips = trips.length;
    const totalDistance = trips.reduce((sum: number, t: any) => sum + (t.distanceMeters || 0), 0);

    return reply.send({
      period, totalEarnings, totalTrips, totalDistanceMeters: totalDistance,
      avgEarningPerTrip: totalTrips > 0 ? totalEarnings / totalTrips : 0,
    });
  });

  // GET /drivers/me/performance — comprehensive performance metrics
  fastify.get('/me/performance', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    if ((request.user as any).role !== 'DRIVER') return reply.status(403).send({ error: 'FORBIDDEN' });

    const driver = await prisma.driverProfile.findUnique({ where: { userId: (request.user as any).userId } });
    if (!driver) return reply.status(404).send({ error: 'DRIVER_PROFILE_NOT_FOUND' });

    const metrics = await getDriverPerformance(prisma, driver.id);
    if (!metrics) return reply.status(404).send({ error: 'METRICS_NOT_FOUND' });

    return reply.send({ performance: metrics });
  });

  // GET /drivers/me/pending-payments — unconfirmed cash payments
  fastify.get('/me/pending-payments', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    if ((request.user as any).role !== 'DRIVER') return reply.status(403).send({ error: 'FORBIDDEN' });

    const driver = await prisma.driverProfile.findUnique({ where: { userId: (request.user as any).userId } });
    if (!driver) return reply.status(404).send({ error: 'DRIVER_PROFILE_NOT_FOUND' });

    const pendingPayments = await getDriverPendingPayments(prisma, driver.id);

    return reply.send({
      pendingPayments,
      count: pendingPayments.length,
      totalUncollected: pendingPayments.reduce(
        (sum: number, p: any) => sum + Number(p.trip.fareFinal ?? p.trip.fareEstimate ?? 0),
        0,
      ),
    });
  });

  // GET /drivers/me/suspension — current suspension status
  fastify.get('/me/suspension', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    if ((request.user as any).role !== 'DRIVER') return reply.status(403).send({ error: 'FORBIDDEN' });

    const driver = await prisma.driverProfile.findUnique({ where: { userId: (request.user as any).userId } });
    if (!driver) return reply.status(404).send({ error: 'DRIVER_PROFILE_NOT_FOUND' });

    const activeSuspension = await prisma.driverSuspension.findFirst({
      where: { driverId: driver.id, liftedAt: null },
      orderBy: { startedAt: 'desc' },
    });

    const suspensionHistory = await prisma.driverSuspension.findMany({
      where: { driverId: driver.id },
      orderBy: { startedAt: 'desc' },
      take: 10,
    });

    return reply.send({
      isSuspended: driver.status === 'SUSPENDED_TEMPORARY' || driver.status === 'SUSPENDED_PERMANENT',
      activeSuspension,
      history: suspensionHistory,
    });
  });
};
