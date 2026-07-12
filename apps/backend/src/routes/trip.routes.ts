/**
 * UberCole Trip Routes
 * 
 * Core ride-hailing flow:
 * - POST   /trips         — rider requests a trip
 * - GET    /trips         — list trips (rider: own trips, driver: assigned trips, admin: all)
 * - GET    /trips/:id     — get trip details
 * - POST   /trips/:id/cancel — cancel trip
 * - POST   /trips/:id/rate — rate the other party
 */

import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';

const createTripSchema = z.object({
  pickupLat: z.number().min(-90).max(90),
  pickupLng: z.number().min(-180).max(180),
  pickupAddress: z.string().min(3).max(500),
  destinationLat: z.number().min(-90).max(90),
  destinationLng: z.number().min(-180).max(180),
  destinationAddress: z.string().min(3).max(500),
  vehicleType: z.enum(['ECONOMY', 'COMFORT', 'PREMIUM', 'XL', 'LUX', 'BIKE']).default('ECONOMY'),
  paymentMethod: z.enum(['CASH', 'WALLET', 'CARD']).default('CASH'),
  promoCode: z.string().optional(),
});

const cancelTripSchema = z.object({
  reason: z.string().max(500).optional(),
});

const rateTripSchema = z.object({
  score: z.number().int().min(1).max(5),
  comment: z.string().max(500).optional(),
});

export const tripRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma, redis, queues } = fastify as any;

  // POST /trips — Request a new trip (rider only)
  fastify.post('/', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    if ((request.user as any).role !== 'RIDER') {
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
    const riderId = (request.user as any).userId;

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

    // Calculate fare estimate (simplified — real logic in pricing service)
    const { distanceMeters, estimatedDurationSec, fareEstimate } = await calculateFare(
      prisma,
      data.pickupLat, data.pickupLng,
      data.destinationLat, data.destinationLng,
      data.vehicleType
    );

    // Apply promo code if provided
    let promoDiscount = null;
    if (data.promoCode) {
      const promo = await prisma.promotion.findFirst({
        where: {
          code: data.promoCode,
          isActive: true,
          validFrom: { lte: new Date() },
          validTo: { gte: new Date() },
          usesCount: { lt: prisma.promotion.fields.maxUses },
        },
      });

      if (promo) {
        if (promo.type === 'PERCENTAGE') {
          promoDiscount = fareEstimate.mul(promo.value / 100);
          if (promo.maxDiscount && promoDiscount > promo.maxDiscount) {
            promoDiscount = promo.maxDiscount;
          }
        } else if (promo.type === 'FIXED') {
          promoDiscount = promo.value;
        }
      }
    }

    // Create trip
    const trip = await prisma.trip.create({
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
        distanceMeters,
        estimatedDurationSec,
        fareEstimate,
        baseFare: fareEstimate, // Simplified
        distanceFare: 0,
        timeFare: 0,
        surgeFare: 0,
        surgeMultiplier: 1.0,
        promoCode: data.promoCode || null,
        promoDiscount,
        status: 'MATCHING',
      },
    });

    // Enqueue matching job
    await queues.matching.add('find-driver', {
      tripId: trip.id,
      pickupLat: data.pickupLat,
      pickupLng: data.pickupLng,
      vehicleType: data.vehicleType,
    }, {
      removeOnComplete: true,
      removeOnFail: 60000,
    });

    return reply.status(201).send({
      trip,
      message: 'Searching for available drivers...',
    });
  });

  // GET /trips — List trips
  fastify.get('/', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    const { role, userId } = (request as any).user as { role: string; userId: string };
    const { status, page = '1', limit = '20' } = request.query as any;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const take = parseInt(limit);

    const where: any = {};
    if (role === 'RIDER') where.riderId = userId;
    else if (role === 'DRIVER') {
      const driverProfile = await prisma.driverProfile.findUnique({ where: { userId } });
      where.driverId = driverProfile?.id;
    }
    if (status) where.status = status;

    const [trips, total] = await Promise.all([
      prisma.trip.findMany({ where, skip, take, orderBy: { requestedAt: 'desc' }, include: { rider: { select: { fullName: true, phone: true } } } }),
      prisma.trip.count({ where }),
    ]);

    return reply.send({ trips, pagination: { page: parseInt(page), limit: take, total, pages: Math.ceil(total / take) } });
  });

  // GET /trips/:id — Trip details
  fastify.get('/:id', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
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

    // Authorization check
    const { role, userId } = (request as any).user as { role: string; userId: string };
    if (role === 'RIDER' && trip.riderId !== userId) {
      return reply.status(403).send({ error: 'FORBIDDEN' });
    }

    return reply.send({ trip });
  });

  // POST /trips/:id/cancel — Cancel trip
  fastify.post('/:id/cancel', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parseResult = cancelTripSchema.safeParse(request.body || {});
    const { reason } = parseResult.success ? parseResult.data : { reason: undefined };

    const trip = await prisma.trip.findUnique({ where: { id } });
    if (!trip) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Trip not found' });

    const cancellableStatuses = ['REQUESTED', 'MATCHING', 'MATCHED', 'DRIVER_ARRIVING'];
    if (!cancellableStatuses.includes(trip.status)) {
      return reply.status(409).send({ error: 'CANNOT_CANCEL', message: 'Trip cannot be cancelled at this stage' });
    }

    const { role, userId } = (request as any).user as { role: string; userId: string };
    const cancelStatus = role === 'DRIVER' ? 'CANCELLED_BY_DRIVER' : 'CANCELLED_BY_RIDER';

    const updated = await prisma.trip.update({
      where: { id },
      data: { status: cancelStatus, cancelledAt: new Date(), cancelReason: reason },
    });

    // Notify via realtime + push notification
    await queues.notifications.add('trip-cancelled', {
      tripId: id,
      cancelledBy: role,
      riderId: trip.riderId,
      driverId: trip.driverId,
    });

    return reply.send({ trip: updated });
  });

  // POST /trips/:id/rate — Rate trip
  fastify.post('/:id/rate', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parseResult = rateTripSchema.safeParse(request.body);
    if (!parseResult.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });

    const { score, comment } = parseResult.data;
    const trip = await prisma.trip.findUnique({ where: { id } });
    if (!trip) return reply.status(404).send({ error: 'NOT_FOUND' });
    if (trip.status !== 'COMPLETED') return reply.status(409).send({ error: 'TRIP_NOT_COMPLETED' });

    const { userId, role } = (request as any).user as { userId: string; role: string };
    const toUserId = role === 'RIDER' ? trip.driverId : trip.riderId;
    if (!toUserId) return reply.status(400).send({ error: 'NO_TARGET' });

    // Check if already rated
    const existing = await prisma.rating.findFirst({ where: { tripId: id, fromUserId: userId } });
    if (existing) return reply.status(409).send({ error: 'ALREADY_RATED' });

    // Create rating
    const rating = await prisma.rating.create({
      data: { tripId: id, fromUserId: userId, toUserId, score, comment },
    });

    // Update trip
    if (role === 'RIDER') {
      await prisma.trip.update({ where: { id }, data: { riderRating: score } });
    } else {
      await prisma.trip.update({ where: { id }, data: { driverRating: score } });
    }

    // Update average rating on target user's profile
    const ratings = await prisma.rating.findMany({ where: { toUserId } });
    const avg = ratings.reduce((sum: number, r: any) => sum + r.score, 0) / ratings.length;
    if (role === 'RIDER') {
      await prisma.driverProfile.updateMany({ where: { userId: toUserId }, data: { ratingAvg: avg } });
    } else {
      await prisma.riderProfile.updateMany({ where: { userId: toUserId }, data: { ratingAvg: avg } });
    }

    return reply.send({ rating });
  });
};

// --- Fare calculation helper (simplified MVP) ---

async function calculateFare(
  prisma: any,
  pickupLat: number, pickupLng: number,
  destLat: number, destLng: number,
  vehicleType: string
): Promise<{ distanceMeters: number; estimatedDurationSec: number; fareEstimate: any }> {
  // Haversine distance
  const R = 6371e3;
  const toRad = (deg: number) => deg * Math.PI / 180;
  const dLat = toRad(destLat - pickupLat);
  const dLng = toRad(destLng - pickupLng);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(pickupLat)) * Math.cos(toRad(destLat)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distanceMeters = R * c;

  // Estimated duration (assume 30 km/h average speed)
  const estimatedDurationSec = Math.round((distanceMeters / 30000) * 3600);

  // Get pricing rule
  const pricing = await prisma.pricingRule.findFirst({
    where: { vehicleType, isActive: true },
  });

  if (!pricing) {
    // Default fallback
    const fareEstimate = (3.0 + (distanceMeters / 1000) * 0.8 + (estimatedDurationSec / 60) * 0.2);
    return { distanceMeters: Math.round(distanceMeters), estimatedDurationSec, fareEstimate: Math.round(fareEstimate * 100) / 100 };
  }

  const baseFare = pricing.baseFaire || 3.0;
  const perKm = pricing.perKmRate || 0.8;
  const perMin = pricing.perMinRate || 0.2;
  const minFare = pricing.minFare || 3.0;

  const distanceKm = distanceMeters / 1000;
  const durationMin = estimatedDurationSec / 60;

  let fare = baseFare + (distanceKm * perKm) + (durationMin * perMin);
  fare = Math.max(fare, minFare);

  return {
    distanceMeters: Math.round(distanceMeters),
    estimatedDurationSec,
    fareEstimate: Math.round(fare * 100) / 100,
  };
}
