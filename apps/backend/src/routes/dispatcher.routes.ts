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
 * All status mutations use the canonical `transitionTrip` CAS (audit 2026-12-25 S09).
 */

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { notifyUser } from '../services/notification.service.js';
import { claimTripDriver, reassignTripDriver, transitionTrip, REASSIGNABLE_TRIP_STATUSES } from '../services/trip-state-machine.js';
import { removeDemand } from '../services/surge.service.js';
import { emitDriverStatus, emitMatchFound, emitTripReassigned, emitTripStatus } from '../realtime/socket.handlers.js';

const ACTIVE_TRIP_STATUSES = ['MATCHED', 'DRIVER_ARRIVING', 'ARRIVED', 'IN_PROGRESS'] as const;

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

  /** Verify target driver is ONLINE, not suspended and has no active trip. */
  const checkDriverEligible = async (driverProfileId: string) => {
    const driver = await prisma.driverProfile.findUnique({
      where: { id: driverProfileId },
      include: {
        user: { select: { id: true, fullName: true, status: true } },
        suspensions: { where: { liftedAt: null }, take: 1, select: { id: true } },
      },
    });
    if (!driver) return { driver: null, error: 'DRIVER_NOT_FOUND' as const };
    if (driver.status !== 'ONLINE' || driver.suspensions.length > 0 || driver.user?.status !== 'ACTIVE') {
      return { driver, error: 'DRIVER_NOT_ONLINE' as const };
    }
    const busyTrip = await prisma.trip.findFirst({
      where: { driverId: driverProfileId, status: { in: [...ACTIVE_TRIP_STATUSES] as any } },
      select: { id: true },
    });
    if (busyTrip) return { driver, error: 'DRIVER_BUSY' as const };
    return { driver, error: null };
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
    const dispatcherId = (request as { user: { userId: string } }).user.userId;

    const trip = await prisma.trip.findUnique({ where: { id: tripId } });
    if (!trip) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Trip not found' });

    const { driver, error } = await checkDriverEligible(driverProfileId);
    if (error === 'DRIVER_NOT_FOUND') {
      return reply.status(404).send({ error, message: 'Driver profile not found' });
    }
    if (error === 'DRIVER_BUSY') {
      return reply.status(409).send({ error, message: 'Driver already has an active trip' });
    }
    if (error) {
      return reply.status(422).send({ error, message: `Driver is ${driver?.status ?? 'unavailable'}` });
    }

    if (trip.status === 'REQUESTED') {
      const matching = await transitionTrip({
        prisma,
        tripId,
        from: ['REQUESTED'],
        to: 'MATCHING',
        actorRole: 'DISPATCHER',
        actorId: dispatcherId,
        reason: 'DISPATCH_MATCHING_STARTED',
      });
      if (!matching.ok) return reply.status(409).send({ error: 'CANNOT_ASSIGN', message: 'Trip state changed concurrently' });
      emitTripStatus(tripId, 'MATCHING', undefined, 'DISPATCHER');
    } else if (trip.status !== 'MATCHING') {
      return reply.status(409).send({ error: 'CANNOT_ASSIGN', message: `Trip is ${trip.status}; terminal rides need a new request` });
    }

    const transition = await claimTripDriver({
      prisma,
      redis,
      tripId,
      driverProfileId,
      actorRole: 'DISPATCHER',
      actorId: dispatcherId,
      reason: 'DISPATCH_ASSIGN',
    });
    if (!transition.ok) {
      return reply.status(409).send({
        error: transition.reason === 'DRIVER_BUSY' ? 'DRIVER_BUSY' : 'CANNOT_ASSIGN',
        message: transition.reason === 'DRIVER_BUSY' ? 'Driver has another active trip or is no longer online' : 'Trip state changed concurrently',
      });
    }

    void removeDemand(redis, tripId);

    await prisma.auditLog.create({
      data: {
        adminId: dispatcherId,
        action: 'DISPATCH_ASSIGN',
        resource: 'Trip',
        resourceId: tripId,
        changes: { driverProfileId, previousStatus: trip.status },
      },
    });

    emitDriverStatus(driver!.userId, 'ON_TRIP');
    emitTripStatus(tripId, 'MATCHED', undefined, 'DISPATCHER');
    emitMatchFound(tripId, trip.riderId, driver!.userId);

    void notifyUser(prisma, trip.riderId, {
      type: 'RIDE_MATCHED',
      title: 'Driver assigned',
      body: `A dispatcher has assigned ${driver!.user?.fullName ?? 'a driver'} to your trip.`,
      data: { tripId, driverProfileId, source: 'DISPATCHER' },
    });
    void notifyUser(prisma, driver!.userId, {
      type: 'TRIP_ASSIGNED',
      title: 'Dispatch assignment',
      body: `You have been manually assigned a trip. Pickup: ${trip.pickupAddress}`,
      data: { tripId, source: 'DISPATCHER' },
    });

    return reply.send({ trip: transition.trip, message: 'Driver assigned by dispatcher' });
  });

  // POST /dispatcher/reassign — reassign a trip from its current driver to another
  fastify.post('/reassign', { preHandler: [authorize(['DISPATCHER', 'ADMIN'])] }, async (request, reply) => {
    const parseResult = reassignSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
    }
    const { tripId, newDriverProfileId } = parseResult.data;
    const { userId: dispatcherId, role } = (request as { user: { userId: string; role: string } }).user;

    const trip = await prisma.trip.findUnique({ where: { id: tripId } });
    if (!trip) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Trip not found' });

    const { driver: newDriver, error } = await checkDriverEligible(newDriverProfileId);
    if (error === 'DRIVER_NOT_FOUND') {
      return reply.status(404).send({ error, message: 'New driver profile not found' });
    }
    if (error === 'DRIVER_BUSY') {
      return reply.status(409).send({ error, message: 'New driver already has an active trip' });
    }
    if (error) {
      return reply.status(422).send({ error, message: `New driver is ${newDriver?.status ?? 'unavailable'}` });
    }

    const transition = await reassignTripDriver({
      prisma,
      redis,
      tripId,
      driverProfileId: newDriverProfileId,
      actorRole: role,
      actorId: dispatcherId,
    });
    if (!transition.ok) {
      return reply.status(409).send({
        error: 'CANNOT_REASSIGN',
        message: transition.reason === 'DRIVER_BUSY'
          ? 'New driver has another active trip or is no longer online'
          : `Trip is ${trip.status} — can only reassign trips in: ${REASSIGNABLE_TRIP_STATUSES.join(', ')}`,
      });
    }

    const previousDriverId = transition.previousDriverId;
    emitDriverStatus(newDriver!.userId, 'ON_TRIP');
    if (transition.previousDriverReleased && transition.previousDriverUserId) {
      emitDriverStatus(transition.previousDriverUserId, 'ONLINE');
    }
    if (transition.previousDriverUserId) {
        // RT-02: the old driver's socket must drop the trip immediately — a
        // dedicated event + removal from the trip room (chat + live GPS).
        emitTripReassigned(tripId, transition.previousDriverUserId, newDriver!.userId);
        void notifyUser(prisma, transition.previousDriverUserId, {
          type: 'TRIP_CANCELLED',
          title: 'Trip reassigned',
          body: 'A dispatcher has reassigned this trip to another driver.',
          data: { tripId, reason: 'DISPATCH_REASSIGN' },
        });
    }

    await prisma.auditLog.create({
      data: {
        adminId: dispatcherId,
        action: 'DISPATCH_REASSIGN',
        resource: 'Trip',
        resourceId: tripId,
        changes: { previousDriverId, newDriverProfileId, previousStatus: trip.status },
      },
    });

    emitTripStatus(tripId, 'MATCHED', undefined, role);
    emitMatchFound(tripId, trip.riderId, newDriver!.userId);

    void notifyUser(prisma, newDriver!.userId, {
      type: 'TRIP_ASSIGNED',
      title: 'Dispatch reassignment',
      body: `You have been reassigned a trip. Pickup: ${trip.pickupAddress}`,
      data: { tripId, source: 'DISPATCHER_REASSIGN' },
    });
    void notifyUser(prisma, trip.riderId, {
      type: 'RIDE_MATCHED',
      title: 'Driver changed',
      body: `Your driver has been changed to ${newDriver!.user?.fullName ?? 'a new driver'}.`,
      data: { tripId, newDriverProfileId, source: 'DISPATCHER_REASSIGN' },
    });

    return reply.send({ trip: transition.trip, message: 'Trip reassigned by dispatcher' });
  });
};
