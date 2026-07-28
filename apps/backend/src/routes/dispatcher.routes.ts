/**
 * UberCole Dispatcher Routes
 *
 * Manual dispatch override endpoints for the DISPATCHER / ADMIN roles:
 *  GET  /dispatcher/available-drivers  — nearby ONLINE drivers (Redis GEO + DB filter)
 *  POST /dispatcher/assign             — manually assign a driver to an unassigned trip
 *  POST /dispatcher/reassign           — reassign a trip from its current driver to another
 *
 * These complement the automated matching worker: when the algorithm fails or a
 * dispatcher wants to override, these endpoints provide full manual control.
 */

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { notifyUser } from '../services/notification.service.js';

const availableDriversSchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  radius: z.coerce.number().min(1).max(50).optional().default(10),
  vehicleType: z.string().optional(),
});

const assignSchema = z.object({
  tripId: z.string().min(1),
  driverProfileId: z.string().min(1),
});

const reassignSchema = z.object({
  tripId: z.string().min(1),
  newDriverProfileId: z.string().min(1),
});

export const dispatcherRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma, redis, authorize } = fastify as unknown as {
    prisma: import('@prisma/client').PrismaClient;
    redis: import('ioredis').default;
    authorize: (roles: string[]) => (req: unknown) => void;
  };

  // GET /dispatcher/available-drivers — nearby ONLINE drivers
  fastify.get('/available-drivers', { preHandler: [authorize(['DISPATCHER', 'ADMIN'])] }, async (request, reply) => {
    const parseResult = availableDriversSchema.safeParse(request.query);
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
    }
    const { lat, lng, radius, vehicleType } = parseResult.data;

    // Query Redis GEO for drivers within radius
    const nearbyRaw = await redis.georadius(
      'drivers:locations',
      lng,
      lat,
      radius,
      'km',
      'WITHCOORD',
      'WITHDIST',
      'ASC',
    ) as [string, string, [string, string]][];

    if (!nearbyRaw || nearbyRaw.length === 0) {
      return reply.send({ drivers: [], count: 0 });
    }

    const candidateUserIds = nearbyRaw.map((r) => r[0]).filter(Boolean);
    const distMap = new Map<string, number>();
    const coordMap = new Map<string, { lat: number; lng: number }>();
    for (const entry of nearbyRaw) {
      const userId = entry[0];
      distMap.set(userId, parseFloat(entry[1]));
      if (entry[2]) {
        coordMap.set(userId, { lng: parseFloat(entry[2][0]), lat: parseFloat(entry[2][1]) });
      }
    }

    // Filter by ONLINE status + optional vehicle type in DB
    const where: Record<string, unknown> = {
      userId: { in: candidateUserIds },
      status: 'ONLINE',
    };
    if (vehicleType) {
      where.activeVehicle = { type: vehicleType, status: 'ACTIVE' };
    }

    const profiles = await prisma.driverProfile.findMany({
      where,
      include: {
        user: { select: { id: true, fullName: true, phone: true } },
        activeVehicle: { select: { type: true, make: true, model: true, color: true, plateNumber: true } },
      },
      take: 20,
    });

    const drivers = profiles.map((p) => ({
      id: p.id,
      userId: p.userId,
      fullName: p.user?.fullName,
      phone: p.user?.phone,
      ratingAvg: Number(p.ratingAvg),
      totalTrips: p.totalTrips,
      status: p.status,
      vehicle: p.activeVehicle,
      distanceKm: distMap.get(p.userId) ?? null,
      location: coordMap.get(p.userId) ?? null,
    }));

    return reply.send({ drivers, count: drivers.length });
  });

  // POST /dispatcher/assign — manually assign a driver to an unassigned trip
  fastify.post('/assign', { preHandler: [authorize(['DISPATCHER', 'ADMIN'])] }, async (request, reply) => {
    const parseResult = assignSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
    }
    const { tripId, driverProfileId } = parseResult.data;

    const trip = await prisma.trip.findUnique({ where: { id: tripId } });
    if (!trip) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Trip not found' });

    const assignableStatuses = ['MATCHING', 'REQUESTED', 'NO_DRIVER_FOUND'];
    if (!assignableStatuses.includes(trip.status)) {
      return reply.status(409).send({
        error: 'CANNOT_ASSIGN',
        message: `Trip is ${trip.status} — can only assign trips in: ${assignableStatuses.join(', ')}`,
      });
    }

    // Validate driver profile exists and is ONLINE
    const driver = await prisma.driverProfile.findUnique({
      where: { id: driverProfileId },
      include: { user: { select: { id: true, fullName: true } } },
    });
    if (!driver) return reply.status(404).send({ error: 'DRIVER_NOT_FOUND', message: 'Driver profile not found' });
    if (driver.status !== 'ONLINE') {
      return reply.status(422).send({ error: 'DRIVER_NOT_ONLINE', message: `Driver is ${driver.status}` });
    }

    const updated = await prisma.trip.update({
      where: { id: tripId },
      data: { status: 'MATCHED', driverId: driverProfileId, matchedAt: new Date() },
      include: {
        rider: { select: { id: true, fullName: true, phone: true } },
        driver: { include: { user: { select: { id: true, fullName: true, phone: true } } } },
      },
    });

    // Audit log
    const dispatcherId = (request as { user: { userId: string } }).user.userId;
    await prisma.auditLog.create({
      data: {
        adminId: dispatcherId,
        action: 'DISPATCH_ASSIGN',
        resource: 'Trip',
        resourceId: tripId,
        changes: { driverProfileId, previousStatus: trip.status },
      },
    });

    // Notify rider + driver
    void notifyUser(prisma, trip.riderId, {
      type: 'RIDE_MATCHED',
      title: 'Driver assigned',
      body: `A dispatcher has assigned ${driver.user?.fullName ?? 'a driver'} to your trip.`,
      data: { tripId, driverProfileId, source: 'DISPATCHER' },
    });
    void notifyUser(prisma, driver.userId, {
      type: 'TRIP_ASSIGNED',
      title: 'Dispatch assignment',
      body: `You have been manually assigned a trip. Pickup: ${trip.pickupAddress}`,
      data: { tripId, source: 'DISPATCHER' },
    });

    return reply.send({ trip: updated, message: 'Driver assigned by dispatcher' });
  });

  // POST /dispatcher/reassign — reassign a trip from its current driver to another
  fastify.post('/reassign', { preHandler: [authorize(['DISPATCHER', 'ADMIN'])] }, async (request, reply) => {
    const parseResult = reassignSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
    }
    const { tripId, newDriverProfileId } = parseResult.data;

    const trip = await prisma.trip.findUnique({ where: { id: tripId } });
    if (!trip) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Trip not found' });

    const reassignableStatuses = ['MATCHED', 'DRIVER_ARRIVING', 'ARRIVED'];
    if (!reassignableStatuses.includes(trip.status)) {
      return reply.status(409).send({
        error: 'CANNOT_REASSIGN',
        message: `Trip is ${trip.status} — can only reassign trips in: ${reassignableStatuses.join(', ')}`,
      });
    }

    // Validate new driver
    const newDriver = await prisma.driverProfile.findUnique({
      where: { id: newDriverProfileId },
      include: { user: { select: { id: true, fullName: true } } },
    });
    if (!newDriver) return reply.status(404).send({ error: 'DRIVER_NOT_FOUND', message: 'New driver profile not found' });
    if (newDriver.status !== 'ONLINE') {
      return reply.status(422).send({ error: 'DRIVER_NOT_ONLINE', message: `New driver is ${newDriver.status}` });
    }

    const previousDriverId = trip.driverId;

    const updated = await prisma.trip.update({
      where: { id: tripId },
      data: { driverId: newDriverProfileId, matchedAt: new Date(), status: 'MATCHED' },
      include: {
        rider: { select: { id: true, fullName: true, phone: true } },
        driver: { include: { user: { select: { id: true, fullName: true, phone: true } } } },
      },
    });

    // Audit log
    const dispatcherId = (request as { user: { userId: string } }).user.userId;
    await prisma.auditLog.create({
      data: {
        adminId: dispatcherId,
        action: 'DISPATCH_REASSIGN',
        resource: 'Trip',
        resourceId: tripId,
        changes: { previousDriverId, newDriverProfileId },
      },
    });

    // Notify: old driver (released), new driver (assigned), rider (updated)
    if (previousDriverId) {
      const prevDriver = await prisma.driverProfile.findUnique({ where: { id: previousDriverId }, select: { userId: true } });
      if (prevDriver) {
        void notifyUser(prisma, prevDriver.userId, {
          type: 'TRIP_CANCELLED',
          title: 'Trip reassigned',
          body: 'A dispatcher has reassigned this trip to another driver.',
          data: { tripId, reason: 'DISPATCH_REASSIGN' },
        });
      }
    }
    void notifyUser(prisma, newDriver.userId, {
      type: 'TRIP_ASSIGNED',
      title: 'Dispatch reassignment',
      body: `You have been reassigned a trip. Pickup: ${trip.pickupAddress}`,
      data: { tripId, source: 'DISPATCHER_REASSIGN' },
    });
    void notifyUser(prisma, trip.riderId, {
      type: 'RIDE_MATCHED',
      title: 'Driver changed',
      body: `Your driver has been changed to ${newDriver.user?.fullName ?? 'a new driver'}.`,
      data: { tripId, newDriverProfileId, source: 'DISPATCHER_REASSIGN' },
    });

    return reply.send({ trip: updated, message: 'Trip reassigned by dispatcher' });
  });
};
