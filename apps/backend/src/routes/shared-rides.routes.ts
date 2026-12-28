/**
 * shared-rides.routes.ts — ADR-0018 Shared Rides (Algeria)
 *
 * Taxi-collectif lines + inter-wilaya shared rides + gathering bookings.
 * Seats are the unit of trade; departures are materialized from RideTemplates
 * by the shared-rides worker (manual materialization also exposed for drivers).
 *
 * Endpoints:
 *  POST   /shared-routes                       driver/admin: publish route (+stops)
 *  GET    /shared-routes/search                rider: corridor + date search
 *  POST   /shared-routes/:id/templates         driver: create template
 *  GET    /shared-routes/:id/departures        list departures
 *  POST   /shared-routes/:id/departures/:templateId/materialize  driver: create departure now
 *  POST   /shared-rides/gathering              rider: whole-vehicle private booking
 *  GET    /shared-rides/bookings/mine          rider: my bookings
 *  GET    /shared-rides/departures/mine        driver: my departures
 *  POST   /shared-rides/departures/:id/bookings          rider: book seats
 *  DELETE /shared-rides/departures/:id/bookings/:bid     rider: cancel booking
 *  GET    /shared-rides/departures/:id/bookings          driver: bookings for a departure
 *  POST   /shared-rides/departures/:id/bookings/:bid/confirm-cash  driver
 *  POST   /shared-rides/departures/:id/start | /complete           driver
 */

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { FeatureFlagService } from '../services/feature-flags.service.js';
import { ConflictError } from '../utils/app-error.js';

const stopSchema = z.object({
  sequence: z.number().int().min(0),
  type: z.enum(['PICKUP', 'DROPOFF']),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  address: z.string().min(2).max(500),
});

const createRouteSchema = z.object({
  mode: z.enum(['COLLECTIF', 'INTERCITY', 'GATHERING']).default('INTERCITY'),
  originCityId: z.string().min(1),
  destinationCityId: z.string().min(1),
  lineId: z.string().max(50).optional(),
  name: z.string().min(2).max(200),
  permitDocUrl: z.string().max(500).optional(),
  stops: z.array(stopSchema).default([]),
});

const createTemplateSchema = z.object({
  vehicleId: z.string().min(1),
  totalSeats: z.number().int().min(1).max(16),
  pricePerSeat: z.number().positive(),
  minSeatsToDepart: z.number().int().min(1).optional(),
  frequency: z.enum(['ONCE', 'DAILY', 'WEEKLY']).default('ONCE'),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).optional(),
  departureTime: z.string().regex(/^\d{2}:\d{2}$/).default('08:00'),
  firstDepartureAt: z.coerce.date().optional(),
  validFrom: z.coerce.date().optional(),
  validTo: z.coerce.date().optional(),
});

const bookSchema = z.object({
  seats: z.number().int().min(1).max(8).default(1),
  // WALLET is rejected until seat bookings actually debit the wallet
  // (audit 2026-12-26 M-01).
  paymentMethod: z.literal('CASH').default('CASH'),
  pickupStopSeq: z.number().int().optional(),
  dropoffStopSeq: z.number().int().optional(),
});

const gatheringSchema = z.object({
  routeId: z.string().min(1),
  vehicleId: z.string().min(1),
  departureAt: z.coerce.date(),
  stops: z.array(stopSchema).min(2),
  pricePerSeat: z.number().positive(),
});

export const sharedRidesRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma, redis, authenticate } = fastify as unknown as {
    prisma: import('@prisma/client').PrismaClient;
    redis: import('ioredis').default;
    authenticate: (req: unknown) => void;
  };
  const flags = new FeatureFlagService(redis);

  const requireFlag = async (): Promise<boolean> => flags.isEnabled('shared_rides');

  const resolveDriverProfileId = async (userId: string): Promise<string | null> => {
    const profile = await prisma.driverProfile.findUnique({
      where: { userId },
      select: { id: true },
    });
    return profile?.id ?? null;
  };

  // POST /shared-routes — driver/admin publishes a route with stops
  fastify.post('/shared-routes', { preHandler: [authenticate] }, async (request, reply) => {
    const { role } = request.user as { role: string };
    if (role !== 'DRIVER' && role !== 'ADMIN') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only drivers/admins publish routes' });
    }
    if (!(await requireFlag())) {
      return reply.status(403).send({ error: 'FEATURE_DISABLED', message: 'Shared rides are not enabled' });
    }
    const parseResult = createRouteSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
    }
    const data = parseResult.data;

    // Intercity routes require a permit attestation (ADR-0018 regulation gate)
    if (data.mode === 'INTERCITY' && !data.permitDocUrl) {
      return reply.status(422).send({
        error: 'PERMIT_REQUIRED',
        message: 'Inter-wilaya routes require an intercity permit document',
      });
    }

    const route = await prisma.sharedRoute.create({
      data: {
        mode: data.mode,
        originCityId: data.originCityId,
        destinationCityId: data.destinationCityId,
        name: data.name,
        ...(data.lineId !== undefined ? { lineId: data.lineId } : {}),
        ...(data.permitDocUrl !== undefined ? { permitDocUrl: data.permitDocUrl } : {}),
        stops: { create: data.stops },
      },
      include: { stops: true },
    });
    return reply.status(201).send({ route });
  });

  // GET /shared-routes/search?fromCityId&toCityId&date&seats
  fastify.get('/shared-routes/search', { preHandler: [authenticate] }, async (request, reply) => {
    if (!(await requireFlag())) {
      return reply.status(403).send({ error: 'FEATURE_DISABLED', message: 'Shared rides are not enabled' });
    }
    const query = request.query as { fromCityId?: string; toCityId?: string; date?: string; seats?: string };
    const seats = Math.max(1, Number(query.seats) || 1);
    const dayStart = query.date ? new Date(query.date) : new Date();
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);

    const routes = await prisma.sharedRoute.findMany({
      where: {
        isActive: true,
        ...(query.fromCityId ? { originCityId: query.fromCityId } : {}),
        ...(query.toCityId ? { destinationCityId: query.toCityId } : {}),
      },
      include: { stops: { orderBy: { sequence: 'asc' } } },
    });
    const routeIds = routes.map((r) => r.id);

    const rides = routeIds.length > 0
      ? await prisma.sharedRide.findMany({
          where: {
            routeId: { in: routeIds },
            status: { in: ['PUBLISHED', 'FULL'] },
            departureAt: { gte: dayStart, lt: dayEnd },
          },
          orderBy: { departureAt: 'asc' },
        })
      : [];

    // Capacity filter client-side (simple and explicit)
    const routeMap = new Map(routes.map((r) => [r.id, r]));
    return reply.send({
      rides: rides
        .filter((ride) => ride.totalSeats - ride.bookedSeats >= seats)
        .map((ride) => ({
          id: ride.id,
          route: routeMap.get(ride.routeId),
          mode: ride.mode,
          departureAt: ride.departureAt,
          pricePerSeat: Number(ride.pricePerSeat),
          totalSeats: ride.totalSeats,
          bookedSeats: ride.bookedSeats,
          seatsLeft: ride.totalSeats - ride.bookedSeats,
          minSeatsToDepart: ride.minSeatsToDepart,
          status: ride.status,
        })),
    });
  });

  // POST /shared-routes/:id/templates — driver creates a template
  fastify.post('/shared-routes/:id/templates', { preHandler: [authenticate] }, async (request, reply) => {
    const { role, userId } = request.user as { role: string; userId: string };
    if (role !== 'DRIVER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only drivers create templates' });
    }
    if (!(await requireFlag())) {
      return reply.status(403).send({ error: 'FEATURE_DISABLED', message: 'Shared rides are not enabled' });
    }
    const { id } = request.params as { id: string };
    const parseResult = createTemplateSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
    }
    const data = parseResult.data;

    const route = await prisma.sharedRoute.findUnique({ where: { id } });
    if (!route || !route.isActive) {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'Route not found' });
    }
    const driverProfileId = await resolveDriverProfileId(userId);
    if (!driverProfileId) {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Driver profile not found' });
    }
    const vehicle = await prisma.vehicle.findUnique({ where: { id: data.vehicleId } });
    if (!vehicle || vehicle.driverId !== driverProfileId || vehicle.status !== 'ACTIVE') {
      return reply.status(422).send({ error: 'VEHICLE_INVALID', message: 'Vehicle not active or not owned' });
    }
    if (vehicle.seats < data.totalSeats) {
      return reply.status(422).send({ error: 'SEAT_CAPACITY', message: `Vehicle has ${vehicle.seats} seats max` });
    }

    const template = await prisma.rideTemplate.create({
      data: {
        driverId: driverProfileId,
        vehicleId: data.vehicleId,
        routeId: id,
        totalSeats: data.totalSeats,
        pricePerSeat: data.pricePerSeat,
        ...(data.minSeatsToDepart !== undefined ? { minSeatsToDepart: data.minSeatsToDepart } : {}),
        frequency: data.frequency,
        daysOfWeek: data.daysOfWeek ?? [],
        departureTime: data.departureTime,
        ...(data.firstDepartureAt !== undefined ? { firstDepartureAt: data.firstDepartureAt } : {}),
        ...(data.validFrom !== undefined ? { validFrom: data.validFrom } : {}),
        ...(data.validTo !== undefined ? { validTo: data.validTo } : {}),
      },
    });
    return reply.status(201).send({ template });
  });

  // GET /shared-routes/:id/departures — list departures for a route
  fastify.get('/shared-routes/:id/departures', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const rides = await prisma.sharedRide.findMany({
      where: { routeId: id, status: { not: 'CANCELLED' } },
      orderBy: { departureAt: 'asc' },
      take: 50,
      include: { stops: { orderBy: { sequence: 'asc' } } },
    });
    return reply.send({ rides });
  });

  // POST /shared-routes/:id/departures/:templateId/materialize — driver creates a departure now
  fastify.post(
    '/shared-routes/:id/departures/:templateId/materialize',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const { userId, role } = request.user as { userId: string; role: string };
      if (role !== 'DRIVER') {
        return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only drivers materialize departures' });
      }
      const { id, templateId } = request.params as { id: string; templateId: string };
      const driverProfileId = await resolveDriverProfileId(userId);

      const template = await prisma.rideTemplate.findUnique({
        where: { id: templateId },
        include: { route: { include: { stops: { orderBy: { sequence: 'asc' } } } } },
      });
      if (!template || template.routeId !== id || template.status !== 'ACTIVE') {
        return reply.status(404).send({ error: 'NOT_FOUND', message: 'Template not found or inactive' });
      }
      if (!driverProfileId || template.driverId !== driverProfileId) {
        return reply.status(403).send({ error: 'FORBIDDEN', message: 'Not your template' });
      }

      const departureAt = template.firstDepartureAt ?? new Date(Date.now() + 30 * 60 * 1000);
      const ride = await prisma.sharedRide.create({
        data: {
          templateId: template.id,
          driverId: template.driverId,
          vehicleId: template.vehicleId,
          routeId: template.routeId,
          mode: template.route.mode,
          departureAt,
          totalSeats: template.totalSeats,
          pricePerSeat: template.pricePerSeat,
          minSeatsToDepart: template.minSeatsToDepart,
          status: 'PUBLISHED',
          stops: {
            create: template.route.stops.map((s) => ({
              sequence: s.sequence,
              type: s.type,
              lat: s.lat,
              lng: s.lng,
              address: s.address,
            })),
          },
        },
        include: { stops: true },
      });
      return reply.status(201).send({ ride });
    },
  );

  // POST /shared-rides/gathering — rider books a whole vehicle (multi-stop)
  fastify.post('/shared-rides/gathering', { preHandler: [authenticate] }, async (request, reply) => {
    const { role, userId } = request.user as { role: string; userId: string };
    if (role !== 'RIDER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only riders book gatherings' });
    }
    if (!(await requireFlag())) {
      return reply.status(403).send({ error: 'FEATURE_DISABLED', message: 'Shared rides are not enabled' });
    }
    const parseResult = gatheringSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
    }
    const data = parseResult.data;

    const route = await prisma.sharedRoute.findUnique({ where: { id: data.routeId } });
    if (!route) {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'Route not found' });
    }
    const vehicle = await prisma.vehicle.findUnique({ where: { id: data.vehicleId } });
    if (!vehicle || vehicle.status !== 'ACTIVE') {
      return reply.status(422).send({ error: 'VEHICLE_INVALID', message: 'Vehicle not active' });
    }

    const ride = await prisma.sharedRide.create({
      data: {
        driverId: vehicle.driverId,
        vehicleId: vehicle.id,
        routeId: route.id,
        mode: 'GATHERING',
        departureAt: data.departureAt,
        totalSeats: vehicle.seats,
        bookedSeats: vehicle.seats,
        pricePerSeat: data.pricePerSeat,
        minSeatsToDepart: 1,
        thresholdMet: true, // gatherings bypass the threshold
        status: 'PUBLISHED',
        stops: { create: data.stops },
        bookings: {
          create: {
            riderId: userId,
            seats: vehicle.seats,
            amount: Number((Number(data.pricePerSeat) * vehicle.seats).toFixed(2)),
            paymentMethod: 'CASH',
            status: 'CONFIRMED',
          },
        },
      },
      include: { stops: true, bookings: true },
    });
    return reply.status(201).send({ ride });
  });

  // GET /shared-rides/bookings/mine — rider's bookings
  fastify.get('/shared-rides/bookings/mine', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId } = request.user as { userId: string };
    const bookings = await prisma.seatBooking.findMany({
      where: { riderId: userId },
      orderBy: { createdAt: 'desc' },
      take: 20,
      include: {
        ride: {
          include: {
            route: true,
            stops: { orderBy: { sequence: 'asc' } },
          },
        },
      },
    });
    return reply.send({ bookings });
  });

  // GET /shared-rides/departures/mine — driver's departures
  fastify.get('/shared-rides/departures/mine', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId, role } = request.user as { userId: string; role: string };
    if (role !== 'DRIVER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Drivers only' });
    }
    const driverProfileId = await resolveDriverProfileId(userId);
    if (!driverProfileId) {
      return reply.send({ rides: [] });
    }
    const rides = await prisma.sharedRide.findMany({
      where: { driverId: driverProfileId },
      orderBy: { departureAt: 'desc' },
      take: 20,
      include: { route: true, stops: { orderBy: { sequence: 'asc' } } },
    });
    return reply.send({ rides });
  });

  // POST /shared-rides/departures/:id/bookings — rider books seats
  fastify.post('/shared-rides/departures/:id/bookings', { preHandler: [authenticate] }, async (request, reply) => {
    const { role, userId } = request.user as { role: string; userId: string };
    if (role !== 'RIDER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only riders book seats' });
    }
    if (!(await requireFlag())) {
      return reply.status(403).send({ error: 'FEATURE_DISABLED', message: 'Shared rides are not enabled' });
    }
    const { id } = request.params as { id: string };
    const parseResult = bookSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
    }
    const data = parseResult.data;

    const ride = await prisma.sharedRide.findUnique({ where: { id } });
    if (!ride || !['PUBLISHED', 'FULL'].includes(ride.status)) {
      return reply.status(409).send({ error: 'RIDE_NOT_OPEN', message: 'This departure is not open for booking' });
    }

    const amount = Number(ride.pricePerSeat) * data.seats;
    try {
      const booking = await prisma.$transaction(async (tx) => {
        // Atomic capacity guard: only increments while seats remain. The
        // earlier read is advisory — concurrent bookings must be serialized
        // here or the ride oversells (stress-tested: 4/5 concurrent bookings
        // succeeded against 1 free seat before this guard).
        const guarded = await tx.sharedRide.updateMany({
          where: {
            id,
            status: { in: ['PUBLISHED', 'FULL'] },
            bookedSeats: { lte: ride.totalSeats - data.seats },
          },
          data: { bookedSeats: { increment: data.seats } },
        });
        if (guarded.count === 0) {
          throw new ConflictError('No seats left', 'NO_SEATS');
        }
        // Mark FULL atomically once capacity is reached
        await tx.sharedRide.updateMany({
          where: { id, bookedSeats: { gte: ride.totalSeats } },
          data: { status: 'FULL' },
        });
        return tx.seatBooking.create({
          data: {
            rideId: id,
            riderId: userId,
            seats: data.seats,
            amount: Number(amount.toFixed(2)),
            paymentMethod: data.paymentMethod,
            status: 'CONFIRMED',
            ...(data.pickupStopSeq !== undefined ? { pickupStopSeq: data.pickupStopSeq } : {}),
            ...(data.dropoffStopSeq !== undefined ? { dropoffStopSeq: data.dropoffStopSeq } : {}),
          },
        });
      });
      return reply.status(201).send({ booking, full: booking.seats >= ride.totalSeats });
    } catch (err) {
      if (err instanceof ConflictError) {
        return reply.status(err.statusCode).send({ error: err.code, message: err.message });
      }
      throw err;
    }
  });

  // DELETE /shared-rides/departures/:id/bookings/:bid — rider cancels
  // CAS on booking status, atomic seat decrement with non-negative guard, and
  // ride status recomputed only while the ride is still bookable (audit
  // 2026-12-26 V-06: the old update resurrected COMPLETED/CANCELLED rides).
  fastify.delete('/shared-rides/departures/:id/bookings/:bid', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId } = request.user as { userId: string };
    const { id, bid } = request.params as { id: string; bid: string };
    const booking = await prisma.seatBooking.findUnique({ where: { id: bid } });
    if (!booking || booking.rideId !== id || booking.riderId !== userId) {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'Booking not found' });
    }
    if (booking.status === 'CANCELLED') {
      return reply.status(409).send({ error: 'ALREADY_CANCELLED', message: 'Already cancelled' });
    }
    if (booking.status === 'COMPLETED') {
      return reply.status(409).send({ error: 'ALREADY_COMPLETED', message: 'Completed bookings cannot be cancelled' });
    }
    try {
      await prisma.$transaction(async (tx) => {
        const claimed = await tx.seatBooking.updateMany({
          where: { id: bid, rideId: id, riderId: userId, status: { in: ['CONFIRMED', 'PENDING_PAYMENT'] } },
          data: { status: 'CANCELLED' },
        });
        if (claimed.count !== 1) {
          throw new ConflictError('Booking cannot be cancelled', 'CANNOT_CANCEL');
        }
        // Release seats only while the departure is still open for booking;
        // never touch a DEPARTED/COMPLETED/CANCELLED ride.
        const decremented = await tx.sharedRide.updateMany({
          where: { id, status: { in: ['PUBLISHED', 'FULL'] }, bookedSeats: { gte: booking.seats } },
          data: { bookedSeats: { decrement: booking.seats } },
        });
        if (decremented.count === 1) {
          const fresh = await tx.sharedRide.findUniqueOrThrow({
            where: { id },
            select: { status: true, bookedSeats: true, totalSeats: true },
          });
          if (fresh.status === 'FULL' && fresh.bookedSeats < fresh.totalSeats) {
            await tx.sharedRide.update({ where: { id }, data: { status: 'PUBLISHED' } });
          }
        }
      });
    } catch (err) {
      if (err instanceof ConflictError) {
        return reply.status(err.statusCode).send({ error: err.code, message: err.message });
      }
      throw err;
    }
    return reply.send({ cancelled: true });
  });

  // GET /shared-rides/departures/:id/bookings — driver/staff view all bookings;
  // a rider may only read their own booking on the departure (audit 2026-12-26 V-06 IDOR).
  fastify.get('/shared-rides/departures/:id/bookings', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId, role } = request.user as { userId: string; role: string };
    const { id } = request.params as { id: string };
    const ride = await prisma.sharedRide.findUnique({ where: { id } });
    if (!ride) {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'Departure not found' });
    }
    const isStaff = role === 'ADMIN' || role === 'DISPATCHER';
    let isOwnerDriver = false;
    if (role === 'DRIVER') {
      const driverProfileId = await resolveDriverProfileId(userId);
      isOwnerDriver = ride.driverId === driverProfileId;
    }
    if (!isStaff && !isOwnerDriver && role !== 'RIDER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Not allowed to view these bookings' });
    }
    const bookings = await prisma.seatBooking.findMany({
      where: isStaff || isOwnerDriver
        ? { rideId: id, status: { not: 'CANCELLED' } }
        : { rideId: id, riderId: userId, status: { not: 'CANCELLED' } },
      include: { ride: { select: { pricePerSeat: true } } },
    });
    return reply.send({ bookings });
  });

  // POST .../bookings/:bid/confirm-cash — driver confirms per-rider collection
  fastify.post(
    '/shared-rides/departures/:id/bookings/:bid/confirm-cash',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const { userId, role } = request.user as { userId: string; role: string };
      const { id, bid } = request.params as { id: string; bid: string };
      if (role !== 'DRIVER') {
        return reply.status(403).send({ error: 'FORBIDDEN', message: 'Drivers confirm cash' });
      }
      const ride = await prisma.sharedRide.findUnique({ where: { id } });
      const driverProfileId = await resolveDriverProfileId(userId);
      if (!ride || ride.driverId !== driverProfileId) {
        return reply.status(403).send({ error: 'FORBIDDEN', message: 'Not your departure' });
      }
      const booking = await prisma.seatBooking.findUnique({ where: { id: bid } });
      if (!booking || booking.rideId !== id) {
        return reply.status(404).send({ error: 'NOT_FOUND', message: 'Booking not found' });
      }
      if (booking.paymentMethod !== 'CASH' || booking.status !== 'CONFIRMED' || booking.cashCollectedByDriver) {
        return reply.status(409).send({ error: 'INVALID_STATE', message: 'Cash is not awaiting collection for this booking' });
      }
      const updated = await prisma.seatBooking.updateMany({
        where: {
          id: bid,
          rideId: id,
          paymentMethod: 'CASH',
          status: 'CONFIRMED',
          cashCollectedByDriver: false,
        },
        data: { cashCollectedByDriver: true, status: 'COMPLETED' },
      });
      if (updated.count === 0) {
        return reply.status(409).send({ error: 'ALREADY_CONFIRMED', message: 'Cash already confirmed' });
      }
      return reply.send({ confirmed: true });
    },
  );

  // POST .../bookings/confirm-cash-all — driver confirms all cash bookings at once
  fastify.post(
    '/shared-rides/departures/:id/confirm-cash-all',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const { userId, role } = request.user as { userId: string; role: string };
      const { id } = request.params as { id: string };
      if (role !== 'DRIVER') {
        return reply.status(403).send({ error: 'FORBIDDEN', message: 'Drivers confirm cash' });
      }
      const ride = await prisma.sharedRide.findUnique({ where: { id } });
      const driverProfileId = await resolveDriverProfileId(userId);
      if (!ride || ride.driverId !== driverProfileId) {
        return reply.status(403).send({ error: 'FORBIDDEN', message: 'Not your departure' });
      }
      const updated = await prisma.seatBooking.updateMany({
        where: { rideId: id, paymentMethod: 'CASH', status: 'CONFIRMED', cashCollectedByDriver: false },
        data: { cashCollectedByDriver: true, status: 'COMPLETED' },
      });
      return reply.send({ confirmed: updated.count });
    },
  );

  // POST /shared-rides/departures/:id/start | /complete — driver lifecycle
  fastify.post('/shared-rides/departures/:id/start', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId, role } = request.user as { userId: string; role: string };
    const { id } = request.params as { id: string };
    if (role !== 'DRIVER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Drivers only' });
    }
    const driverProfileId = await resolveDriverProfileId(userId);
    const ride = await prisma.sharedRide.findUnique({ where: { id } });
    if (!ride || ride.driverId !== driverProfileId) {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Not your departure' });
    }
    if (!['PUBLISHED', 'FULL'].includes(ride.status)) {
      return reply.status(409).send({ error: 'CANNOT_START', message: `Ride is ${ride.status}` });
    }
    const claimed = await prisma.sharedRide.updateMany({
      where: { id, status: { in: ['PUBLISHED', 'FULL'] } },
      data: { status: 'DEPARTED', departedAt: new Date() },
    });
    if (claimed.count === 0) {
      return reply.status(409).send({ error: 'CANNOT_START', message: 'Ride state changed concurrently' });
    }
    const updated = await prisma.sharedRide.findUniqueOrThrow({ where: { id } });
    return reply.send({ ride: updated });
  });

  fastify.post('/shared-rides/departures/:id/complete', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId, role } = request.user as { userId: string; role: string };
    const { id } = request.params as { id: string };
    if (role !== 'DRIVER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Drivers only' });
    }
    const driverProfileId = await resolveDriverProfileId(userId);
    const ride = await prisma.sharedRide.findUnique({ where: { id } });
    if (!ride || ride.driverId !== driverProfileId) {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Not your departure' });
    }
    // Only a DEPARTED ride can be completed; already COMPLETED is idempotent.
    if (ride.status === 'COMPLETED') {
      return reply.send({ ride });
    }
    const claimed = await prisma.sharedRide.updateMany({
      where: { id, status: 'DEPARTED' },
      data: { status: 'COMPLETED', completedAt: new Date() },
    });
    if (claimed.count === 0) {
      return reply.status(409).send({ error: 'CANNOT_COMPLETE', message: `Ride is ${ride.status}; start the departure first` });
    }
    const updated = await prisma.sharedRide.findUniqueOrThrow({ where: { id } });
    return reply.send({ ride: updated });
  });
};
