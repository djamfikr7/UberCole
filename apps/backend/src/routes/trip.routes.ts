/**
 * UberCole Trip Routes
 *
 * Core ride-hailing flow:
 * - POST   /trips          — rider requests a trip
 * - GET    /trips          — list trips (rider: own, driver: assigned, admin: all)
 * - GET    /trips/:id      — trip details
 * - POST   /trips/:id/cancel — cancel
 * - POST   /trips/:id/rate — rate the other party
 */

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { calculateFareEstimate } from '../services/pricing.service.js';
import { validatePromo, lockPromoForUser } from '../services/promotions.service.js';
import type { VehicleType } from '@prisma/client';

// ─── Zod Schemas ────────────────────────────────────────────

const createTripSchema = z.object({
  pickupLat: z.number().min(-90).max(90),
  pickupLng: z.number().min(-180).max(180),
  pickupAddress: z.string().min(3).max(500),
  destinationLat: z.number().min(-90).max(90),
  destinationLng: z.number().min(-180).max(180),
  destinationAddress: z.string().min(3).max(500),
  vehicleType: z.enum(['ECONOMY', 'COMFORT', 'PREMIUM', 'XL', 'LUX', 'BIKE']).default('ECONOMY'),
  paymentMethod: z.enum(['CASH', 'WALLET', 'CARD']).default('CASH'),
  promoCode: z.string().max(50).optional(),
});

const cancelTripSchema = z.object({
  reason: z.string().max(500).optional(),
});

const rateTripSchema = z.object({
  score: z.number().int().min(1).max(5),
  comment: z.string().max(500).optional(),
});

// ─── Routes ────────────────────────────────────────────────

export const tripRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma } = fastify as unknown as {
    prisma: import('@prisma/client').PrismaClient;
    authenticate: (req: unknown) => void;
  };
  const authenticate = (fastify as unknown as { authenticate: (req: unknown) => void }).authenticate;

  // POST /trips — Request a new trip (rider only)
  fastify.post('/', { preHandler: [authenticate] }, async (request, reply) => {
    if ((request.user as { role: string }).role !== 'RIDER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only riders can request trips' });
    }

    const parseResult = createTripSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: 'VALIDATION_ERROR',
        details: parseResult.error.flatten(),
      });
    }

    const data = parseResult.data;
    const riderId = (request.user as { userId: string }).userId;

    // Check for active trip
    const activeTrip = await prisma.trip.findFirst({
      where: {
        riderId,
        status: { in: ['REQUESTED', 'MATCHING', 'MATCHED', 'DRIVER_ARRIVING', 'ARRIVED', 'IN_PROGRESS'] },
      },
    });

    if (activeTrip) {
      return reply.status(409).send({
        error: 'ACTIVE_TRIP_EXISTS',
        message: 'You already have an active trip',
      });
    }

    // Check rider trip count (for new-user surge suppression)
    const riderTripCount = await prisma.trip.count({
      where: { riderId, status: 'COMPLETED' },
    });

    // Compute fare using pricing service (includes surge, booking fee, night surcharge)
    const fareResult = await calculateFareEstimate(prisma, {
      pickupLat: data.pickupLat,
      pickupLng: data.pickupLng,
      destinationLat: data.destinationLat,
      destinationLng: data.destinationLng,
      vehicleType: data.vehicleType as VehicleType,
      riderTripCount,
    });

    // Validate + optionally lock promo
    let promoDiscount = 0;
    let promoCode: string | null = null;
    if (data.promoCode) {
      const promoResult = await validatePromo(prisma, data.promoCode, riderId, {
        tripFare: fareResult.fareEstimate,
        vehicleType: data.vehicleType as VehicleType,
        isFirstTrip: riderTripCount < 3,
      });

      if (promoResult.valid) {
        promoDiscount = Math.round(promoResult.discountApplied * 100) / 100;
        promoCode = promoResult.promotion.code;
      }
    }

    // Persist trip atomically with promo lock
    const trip = await prisma.$transaction(async (tx) => {
      // Create trip
      const newTrip = await tx.trip.create({
        data: {
          riderId,
          pickupLat: data.pickupLat,
          pickupLng: data.pickupLng,
          pickupAddress: data.pickupAddress,
          destinationLat: data.destinationLat,
          destinationLng: data.destinationLng,
          destinationAddress: data.destinationAddress,
          vehicleType: data.vehicleType,
          paymentMethod: data.paymentMethod,
          distanceMeters: fareResult.distanceMeters,
          estimatedDurationSec: fareResult.estimatedDurationSec,
          fareEstimate: fareResult.fareEstimate,
          baseFare: fareResult.breakdown.find((b) => b.label.startsWith('Base'))?.amount ?? fareResult.baseFare,
          distanceFare:
            fareResult.breakdown.find((b) => b.label.startsWith('Distance'))?.amount ?? 0,
          timeFare: fareResult.breakdown.find((b) => b.label.startsWith('Time'))?.amount ?? 0,
          surgeFare: fareResult.surgeFareAdjustment,
          surgeMultiplier: fareResult.surgeMultiplier,
          promoCode,
          promoDiscount,
          status: 'MATCHING',
        },
      });

      // Lock promo for this rider if one was applied
      if (promoCode && promoDiscount > 0) {
        await lockPromoForUser(tx, {
          promoCode,
          userId: riderId,
          tripId: newTrip.id,
          discountApplied: promoDiscount,
        });
      }

      return newTrip;
    });

    // Enqueue matching job
    await (fastify as unknown as { queues: { matching: { add: (name: string, data: unknown) => Promise<void> } } }).queues.matching.add('find-driver', {
      tripId: trip.id,
      pickupLat: data.pickupLat,
      pickupLng: data.pickupLng,
      vehicleType: data.vehicleType,
    });

    return reply.status(201).send({
      trip,
      fare: {
        estimate: fareResult.fareEstimate,
        breakdown: fareResult.breakdown,
        surge: fareResult.surgeMultiplier,
        promoDiscount,
      },
      message: 'Searching for available drivers...',
    });
  });

  // GET /trips — List trips
  fastify.get('/', { preHandler: [authenticate] }, async (request, reply) => {
    const { role, userId } = request.user as { role: string; userId: string };
    const { status, page = '1', limit = '20' } = (request.query as { status?: string; page?: string; limit?: string }) ?? {};
    const skip = (parseInt(page ?? '1') - 1) * parseInt(limit ?? '20');
    const take = parseInt(limit ?? '20');

    const where: Record<string, unknown> = {};
    if (role === 'RIDER') {
      where.riderId = userId;
    } else if (role === 'DRIVER') {
      const driverProfile = await prisma.driverProfile.findUnique({ where: { userId } });
      if (driverProfile) where.driverId = driverProfile.id;
    }
    if (status) where.status = status;

    const [trips, total] = await Promise.all([
      prisma.trip.findMany({
        where,
        skip,
        take,
        orderBy: { requestedAt: 'desc' },
        include: {
          rider: { select: { fullName: true, phone: true } },
        },
      }),
      prisma.trip.count({ where }),
    ]);

    return reply.send({
      trips,
      pagination: {
        page: parseInt(page ?? '1'),
        limit: take,
        total,
        pages: Math.ceil(total / take),
      },
    });
  });

  // GET /trips/:id — Trip details
  fastify.get('/:id', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const trip = await prisma.trip.findUnique({
      where: { id },
      include: {
        rider: { select: { id: true, fullName: true, phone: true, avatarUrl: true } },
        driver: { include: { user: { select: { fullName: true, phone: true, avatarUrl: true } }, activeVehicle: true } },
        payment: true,
        ratings: true,
      },
    });

    if (!trip) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Trip not found' });

    const { role, userId } = request.user as { role: string; userId: string };
    if (role === 'RIDER' && trip.riderId !== userId) {
      return reply.status(403).send({ error: 'FORBIDDEN' });
    }

    return reply.send({ trip });
  });

  // POST /trips/:id/complete — Complete a trip (driver only)
  fastify.post('/:id/complete', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const trip = await prisma.trip.findUnique({ where: { id } });
    if (!trip) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Trip not found' });
    if (trip.status !== 'IN_PROGRESS') {
      return reply.status(409).send({ error: 'CANNOT_COMPLETE', message: 'Trip must be IN_PROGRESS to complete' });
    }

    const { role, userId } = request.user as { role: string; userId: string };
    if (role !== 'DRIVER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only drivers can complete trips' });
    }
    const driverProfile = await prisma.driverProfile.findUnique({ where: { userId } });
    if (!driverProfile || driverProfile.id !== trip.driverId) {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Not your trip' });
    }

    const completedTrip = await prisma.trip.update({
      where: { id },
      data: { status: 'COMPLETED', completedAt: new Date() },
    });

    // Auto-charge: trigger payment (card trips charge immediately, cash marked PENDING)
    const { chargeTrip } = await import('../services/payments.service.js');
    const chargeResult = await chargeTrip(prisma, {
      tripId: id,
      amount: Number(completedTrip.fareEstimate),
      paymentMethod: completedTrip.paymentMethod,
    });

    return reply.send({
      trip: completedTrip,
      payment: 'error' in chargeResult
        ? { status: 'pending', note: chargeResult.message }
        : { status: chargeResult.status, driverEarning: chargeResult.driverEarning },
    });
  });

  // POST /trips/:id/cancel — Cancel trip
  fastify.post('/:id/cancel', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parseResult = cancelTripSchema.safeParse(request.body ?? {});
    const { reason } = parseResult.success ? parseResult.data : { reason: undefined };

    const trip = await prisma.trip.findUnique({ where: { id } });
    if (!trip) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Trip not found' });

    const cancellableStatuses = ['REQUESTED', 'MATCHING', 'MATCHED', 'DRIVER_ARRIVING'];
    if (!cancellableStatuses.includes(trip.status)) {
      return reply.status(409).send({ error: 'CANNOT_CANCEL', message: 'Trip cannot be cancelled at this stage' });
    }

    const { role, userId } = request.user as { role: string; userId: string };
    const cancelStatus = role === 'DRIVER' ? 'CANCELLED_BY_DRIVER' : 'CANCELLED_BY_RIDER';

    const updated = await prisma.trip.update({
      where: { id },
      data: { status: cancelStatus, cancelledAt: new Date(), cancelReason: reason },
    });

    return reply.send({ trip: updated });
  });

  // POST /trips/:id/rate — Rate trip
  fastify.post('/:id/rate', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parseResult = rateTripSchema.safeParse(request.body);
    if (!parseResult.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });

    const { score, comment } = parseResult.data;
    const trip = await prisma.trip.findUnique({ where: { id } });
    if (!trip) return reply.status(404).send({ error: 'NOT_FOUND' });
    if (trip.status !== 'COMPLETED') return reply.status(409).send({ error: 'TRIP_NOT_COMPLETED' });

    const { userId, role } = request.user as { userId: string; role: string };
    let toUserId: string | null = null;
    if (role === 'RIDER') {
      // driverId on Trip is a DriverProfile.id; Rating.toUserId must be a User.id
      const driverProfile = trip.driverId
        ? await prisma.driverProfile.findUnique({ where: { id: trip.driverId }, select: { userId: true } })
        : null;
      toUserId = driverProfile?.userId ?? null;
    } else {
      toUserId = trip.riderId;
    }
    if (!toUserId) return reply.status(400).send({ error: 'NO_TARGET' });

    const existing = await prisma.rating.findFirst({ where: { tripId: id, fromUserId: userId } });
    if (existing) return reply.status(409).send({ error: 'ALREADY_RATED' });

    const rating = await prisma.rating.create({
      data: { tripId: id, fromUserId: userId, toUserId, score, comment },
    });

    if (role === 'RIDER') {
      await prisma.trip.update({ where: { id }, data: { riderRating: score } });
    } else {
      await prisma.trip.update({ where: { id }, data: { driverRating: score } });
    }

    const ratings = await prisma.rating.findMany({ where: { toUserId } });
    const avg = ratings.reduce((sum, r) => sum + r.score, 0) / ratings.length;
    if (role === 'RIDER') {
      await prisma.driverProfile.updateMany({ where: { userId: toUserId }, data: { ratingAvg: avg } });
    } else {
      await prisma.riderProfile.updateMany({ where: { userId: toUserId }, data: { ratingAvg: avg } });
    }

    return reply.send({ rating });
  });
};