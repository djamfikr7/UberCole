/**
 * UberCole Trip Routes
 *
 * Core ride-hailing flow:
 * - POST   /trips          — rider requests a trip
 * - GET    /trips          — list trips (rider: own, driver: assigned, admin: all)
 * - GET    /trips/:id      — trip details
 * - POST   /trips/:id/cancel — cancel
 * - POST   /trips/:id/rate — rate the other party
 * - POST   /trips/:id/tip — wallet-funded rider→driver tip (100% to driver)
 * - POST   /trips/:id/start — driver starts trip with pickup PIN
 * - POST   /trips/:id/arrive — driver marks arrival at pickup
 */

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { calculateFareEstimate, haversineDistance, sumLegDistanceMeters, estimateDurationSec, MAX_TRIP_STOPS } from '../services/pricing.service.js';
import { validatePromo, lockPromoForUser } from '../services/promotions.service.js';
import { chargeTrip, tipTrip } from '../services/payments.service.js';
import { canAttemptPin, generateStartPin, isPinFormat, redactStartPin } from '../services/trip-pin.js';
import { validateScheduledFor, computeMatchDelayMs } from '../services/scheduled-ride.js';
import { ACTIVE_TRIP_STATUSES } from '../services/trip-status.js';
import { checkAndApplyAutoSuspension } from '../services/driver-suspension.service.js';
import { summarizeRatings } from '../services/rating.service.js';
import { trackEvent } from '../services/analytics.service.js';
import { advanceQuestProgress } from '../services/quest.service.js';
import { notifyUser } from '../services/notification.service.js';
import { emitToTripRoom, emitDispatchAlert } from '../realtime/socket.handlers.js';
import { registerDemand, removeDemand } from '../services/surge.service.js';
import { computeUserTier } from './loyalty.routes.js';
import { getRoute, getRouteViaLatLngs } from '../services/maps.service.js';
import { logger } from '../utils/logger.js';
import type { VehicleType } from '@prisma/client';

// ─── Zod Schemas ────────────────────────────────────────────

const tripStopSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  address: z.string().min(3).max(500),
});

const createTripSchema = z.object({
  pickupLat: z.number().min(-90).max(90),
  pickupLng: z.number().min(-180).max(180),
  pickupAddress: z.string().min(3).max(500),
  destinationLat: z.number().min(-90).max(90),
  destinationLng: z.number().min(-180).max(180),
  destinationAddress: z.string().min(3).max(500),
  stops: z.array(tripStopSchema).optional(),
  vehicleType: z.enum(['ECONOMY', 'COMFORT', 'PREMIUM', 'XL', 'LUX', 'BIKE']).default('ECONOMY'),
  paymentMethod: z.enum(['CASH', 'WALLET']).default('CASH'),
  promoCode: z.string().max(50).optional(),
  scheduledFor: z.string().datetime().optional(),
});

const cancelTripSchema = z.object({
  reason: z.string().max(500).optional(),
});

const rateTripSchema = z.object({
  score: z.number().int().min(1).max(5),
  comment: z.string().max(500).optional(),
});

const tipTripSchema = z.object({
  amount: z.number().int().min(1).max(10_000),
});

const startTripSchema = z.object({
  pin: z.string().max(10).optional(),
});

// ─── Routes ────────────────────────────────────────────────

export const tripRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma, redis } = fastify as unknown as {
    prisma: import('@prisma/client').PrismaClient;
    redis: import('ioredis').default;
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

    // Multi-stop cap (0–2 intermediate stops)
    const stops = data.stops ?? [];
    if (stops.length > MAX_TRIP_STOPS) {
      return reply.status(422).send({
        error: 'TOO_MANY_STOPS',
        message: `A trip can have at most ${MAX_TRIP_STOPS} intermediate stops`,
      });
    }
    // Leg chain: pickup → stop₁ (→ stop₂) → destination
    const legPoints = [
      { lat: data.pickupLat, lng: data.pickupLng },
      ...stops.map((s) => ({ lat: s.lat, lng: s.lng })),
      { lat: data.destinationLat, lng: data.destinationLng },
    ];
    const legDistanceMeters = stops.length > 0 ? sumLegDistanceMeters(legPoints) : undefined;

    // Check for active trip
    const activeTrip = await prisma.trip.findFirst({
      where: {
        riderId,
        status: { in: [...ACTIVE_TRIP_STATUSES] },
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

    // Tier privileges (P04): max trip distance gate + booking-fee reduction
    const tierInfo = await computeUserTier(prisma, riderId, 'RIDER');
    const tierBenefits = tierInfo.benefits as {
      feeReductionPct: number;
      maxTripDistanceKm: number;
      rewardPct: number;
      heatmapAccess: boolean;
    };
    const distanceKm =
      (legDistanceMeters
        ?? haversineDistance(data.pickupLat, data.pickupLng, data.destinationLat, data.destinationLng)) / 1000;
    if (distanceKm > Number(tierBenefits.maxTripDistanceKm)) {
      return reply.status(403).send({
        error: 'TRIP_DISTANCE_EXCEEDS_TIER',
        message: `Trips longer than ${tierBenefits.maxTripDistanceKm} km require a higher tier`,
        details: {
          allowedKm: Number(tierBenefits.maxTripDistanceKm),
          requestedKm: Math.round(distanceKm * 100) / 100,
          currentTier: tierInfo.tier,
        },
      });
    }

    // Compute fare using pricing service (includes surge, booking fee, night surcharge).
    // Multi-stop trips run the same formula over summed leg-chain totals.
    const fareResult = await calculateFareEstimate(prisma, {
      pickupLat: data.pickupLat,
      pickupLng: data.pickupLng,
      destinationLat: data.destinationLat,
      destinationLng: data.destinationLng,
      vehicleType: data.vehicleType as VehicleType,
      riderTripCount,
      bookingFeeDiscountPct: Number(tierBenefits.feeReductionPct),
      redis,
      ...(legDistanceMeters !== undefined
        ? {
          distanceMetersOverride: Math.round(legDistanceMeters),
          estimatedDurationSecOverride: estimateDurationSec(legDistanceMeters),
        }
        : {}),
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

    let scheduledFor: Date | null = null;
    if (data.scheduledFor !== undefined) {
      const at = new Date(data.scheduledFor);
      const err = validateScheduledFor(at, Date.now());
      if (err) {
        return reply.status(422).send({ error: err, message: 'Pickup must be 1 hour to 7 days ahead' });
      }
      scheduledFor = at;
    }
    // validateScheduledFor rejects anything <60min ahead, so every validated
    // scheduledFor is always beyond the 15min match-lead window — the
    // isWithinMatchLead branch was dead. Immediate == no schedule requested.
    const immediate = scheduledFor === null;

    // Fetch OSRM route geometry for map display (non-blocking, best-effort).
    // Multi-stop trips route through all waypoints; the full geometry is stored.
    let routeEncoded: string | null = null;
    try {
      const routeResult = stops.length > 0
        ? await getRouteViaLatLngs(legPoints)
        : await getRoute(
          data.pickupLat,
          data.pickupLng,
          data.destinationLat,
          data.destinationLng,
        );
      routeEncoded = routeResult.geometry ?? null;
    } catch (err) {
      // Routing is best-effort — trip creation should not fail if OSRM is down
      logger.warn({ err }, 'Failed to fetch route geometry for trip');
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
          routeEncoded,
          startPin: generateStartPin(),
          ...(scheduledFor !== null ? { scheduledFor } : {}),
          status: immediate ? 'MATCHING' : 'SCHEDULED',
          ...(stops.length > 0
            ? {
              stops: {
                create: stops.map((s, i) => ({
                  sequence: i + 1,
                  lat: s.lat,
                  lng: s.lng,
                  address: s.address,
                })),
              },
            }
            : {}),
        },
        include: { stops: { orderBy: { sequence: 'asc' } } },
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

    // Enqueue matching job (delayed for scheduled rides)
    const queues = (fastify as unknown as { queues: { matching: { add: (name: string, data: unknown, opts?: unknown) => Promise<void> } } }).queues;
    if (immediate) {
      await queues.matching.add('find-driver', {
        tripId: trip.id,
        pickupLat: data.pickupLat,
        pickupLng: data.pickupLng,
        vehicleType: data.vehicleType,
      });
      void registerDemand(redis, trip.id, data.pickupLat, data.pickupLng);
    } else {
      const delay = computeMatchDelayMs(scheduledFor as Date, Date.now());
      await queues.matching.add(
        'find-driver',
        { tripId: trip.id, pickupLat: data.pickupLat, pickupLng: data.pickupLng, vehicleType: data.vehicleType },
        { delay, jobId: `match-${trip.id}` },
      );
    }

    // G3: server-side analytics
    trackEvent(prisma, { userId: riderId, eventType: 'trip_requested', eventData: { vehicleType: data.vehicleType, fareEstimate: fareResult.fareEstimate }, platform: 'SERVER' });

    if (immediate) {
      emitDispatchAlert({
        id: `long-wait-${trip.id}`,
        type: 'LONG_WAIT',
        severity: 'info',
        title: `New ${data.vehicleType} request`,
        message: `Rider ${riderId} requested ${data.pickupAddress} → ${data.destinationAddress}`,
        tripId: trip.id,
        acknowledged: false,
        createdAt: trip.createdAt.toISOString(),
      });
    }

    return reply.status(201).send({
      trip: redactStartPin(trip, { role: 'RIDER', userId: riderId }),
      fare: {
        estimate: fareResult.fareEstimate,
        breakdown: fareResult.breakdown,
        surge: fareResult.surgeMultiplier,
        promoDiscount,
      },
      tier: {
        name: tierInfo.tier,
        benefits: tierBenefits,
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
    // `status=active` is a dispatcher/panel shorthand for "any non-terminal trip".
    const ACTIVE_STATUSES = [...ACTIVE_TRIP_STATUSES];
    if (status === 'active') {
      where.status = { in: ACTIVE_STATUSES };
    } else if (status) {
      where.status = status;
    }

    const [trips, total] = await Promise.all([
      prisma.trip.findMany({
        where,
        skip,
        take,
        orderBy: { requestedAt: 'desc' },
        include: {
          rider: { select: { fullName: true, phone: true } },
          driver: { include: { user: { select: { id: true, fullName: true, phone: true } }, activeVehicle: true } },
          stops: { orderBy: { sequence: 'asc' } },
        },
      }),
      prisma.trip.count({ where }),
    ]);

    const viewer = { role, userId } as { role: string; userId: string };
    const visibleTrips = trips.map((t) => redactStartPin(t, viewer));

    return reply.send({
      trips: visibleTrips,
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
        driver: { include: { user: { select: { id: true, fullName: true, phone: true, avatarUrl: true } }, activeVehicle: true } },
        payment: true,
        ratings: true,
        stops: { orderBy: { sequence: 'asc' } },
      },
    });

    if (!trip) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Trip not found' });

    const { role, userId } = request.user as { role: string; userId: string };
    const isAdminOrDispatcher = role === 'ADMIN' || role === 'DISPATCHER';
    let isAssignedDriver = false;
    if (role === 'DRIVER') {
      const driverProfile = await prisma.driverProfile.findUnique({ where: { userId } });
      isAssignedDriver = !!driverProfile && trip.driverId === driverProfile.id;
    }
    const isOwnerRider = role === 'RIDER' && trip.riderId === userId;
    if (!isAdminOrDispatcher && !isOwnerRider && !isAssignedDriver) {
      return reply.status(403).send({ error: 'FORBIDDEN' });
    }

    return reply.send({ trip: redactStartPin(trip, { role, userId }) });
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

    // Atomic conditional update: only completes if still IN_PROGRESS (prevents race conditions)
    const updated = await prisma.trip.updateMany({
      where: { id, status: 'IN_PROGRESS' },
      data: { status: 'COMPLETED', completedAt: new Date() },
    });
    if (updated.count === 0) {
      return reply.status(409).send({ error: 'CANNOT_COMPLETE', message: 'Trip state changed concurrently' });
    }

    const completedTrip = await prisma.trip.findUnique({ where: { id } });
    if (!completedTrip) return reply.status(404).send({ error: 'NOT_FOUND' });

    // G5: gamification — advance active quest progress (fire-and-forget)
    if (driverProfile) {
      void advanceQuestProgress(prisma, driverProfile.id).catch(() => {});
    }

    // Auto-charge: trigger payment (cash marked PENDING until driver confirms, wallet charged immediately)
    const chargeResult = await chargeTrip(prisma, {
      tripId: id,
      amount: Number(completedTrip.fareEstimate),
      paymentMethod: completedTrip.paymentMethod,
    });
    if ('error' in chargeResult) {
      return reply.status(422).send({ error: chargeResult.error, message: chargeResult.message });
    }

    // Update driver performance metrics
    if (driverProfile) {
      await prisma.driverProfile.update({
        where: { id: driverProfile.id },
        data: {
          totalTrips: { increment: 1 },
          completedTrips30d: { increment: 1 },
          ...(completedTrip.paymentMethod === 'CASH' ? { unconfirmedPayments: { increment: 1 } } : {}),
        },
      });

      // Check if driver should be auto-suspended based on behavior thresholds
      await checkAndApplyAutoSuspension(prisma, driverProfile.id);
    }

    // Notify rider that trip is completed (push notification)
    void notifyUser(prisma, completedTrip.riderId, {
      type: 'TRIP_COMPLETED',
      title: 'Trip completed',
      body: `Your trip to ${completedTrip.destinationAddress} is complete. Fare: $${Number(completedTrip.fareEstimate).toFixed(2)}`,
      data: { tripId: id },
    });

    // Notify trip room so rider gets instant status update via Socket.IO
    emitToTripRoom(id, 'trip:status', { tripId: id, status: 'COMPLETED' });

    return reply.send({
      trip: redactStartPin(completedTrip, { role, userId }),
      payment: {
        status: chargeResult.status,
        driverEarning: chargeResult.driverEarning,
        requiresConfirmation: completedTrip.paymentMethod === 'CASH',
      },
    });
  });

  // POST /trips/:id/stops/:stopId/arrive — Driver marks arrival at an intermediate stop
  fastify.post('/:id/stops/:stopId/arrive', { preHandler: [authenticate] }, async (request, reply) => {
    const { id, stopId } = request.params as { id: string; stopId: string };
    const { role, userId } = request.user as { role: string; userId: string };
    if (role !== 'DRIVER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only drivers can mark stop arrival' });
    }

    const trip = await prisma.trip.findUnique({ where: { id } });
    if (!trip) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Trip not found' });

    const driverProfile = await prisma.driverProfile.findUnique({ where: { userId } });
    if (!driverProfile || driverProfile.id !== trip.driverId) {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Not your trip' });
    }

    if (trip.status !== 'IN_PROGRESS') {
      return reply.status(409).send({ error: 'CANNOT_ARRIVE_STOP', message: 'Trip must be IN_PROGRESS to arrive at a stop' });
    }

    const stop = await prisma.tripStop.findUnique({ where: { id: stopId } });
    if (!stop || stop.tripId !== id) {
      return reply.status(404).send({ error: 'STOP_NOT_FOUND', message: 'Stop not found on this trip' });
    }
    if (stop.arrivedAt) {
      return reply.status(409).send({ error: 'STOP_ALREADY_ARRIVED', message: 'Stop already marked as arrived' });
    }

    // Enforce in-order arrival: all earlier stops must be arrived first
    const pendingEarlier = await prisma.tripStop.count({
      where: { tripId: id, sequence: { lt: stop.sequence }, arrivedAt: null },
    });
    if (pendingEarlier > 0) {
      return reply.status(409).send({ error: 'STOP_OUT_OF_ORDER', message: 'Arrive at earlier stops first' });
    }

    const updated = await prisma.tripStop.update({
      where: { id: stopId },
      data: { arrivedAt: new Date() },
    });

    emitToTripRoom(id, 'trip:status', { tripId: id, status: 'IN_PROGRESS', stopArrived: updated.id });

    return reply.send({ stop: updated });
  });

  // POST /trips/:id/accept — Accept a pending trip offer (driver only)
  // Publishes 'accept' to the matching worker's offer channel (trip:offer:{tripId}:{driverUserId}).
  // The worker, which is subscribed while the offer is outstanding, completes the MATCHED
  // transition asynchronously. Clients should poll the trip or listen for match:found.
  fastify.post('/:id/accept', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { role, userId } = request.user as { role: string; userId: string };
    if (role !== 'DRIVER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only drivers can accept trips' });
    }

    const trip = await prisma.trip.findUnique({ where: { id } });
    if (!trip) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Trip not found' });
    if (trip.status !== 'MATCHING') {
      return reply.status(409).send({ error: 'CANNOT_ACCEPT', message: `Trip is ${trip.status}, not MATCHING` });
    }

    const { redis } = fastify as unknown as { redis: { publish: (channel: string, message: string) => Promise<number> } };
    await redis.publish(`trip:offer:${id}:${userId}`, 'accept');

    return reply.send({
      message: 'Accept signal sent; the matching worker will finalize the assignment',
      tripId: id,
    });
  });

  // POST /trips/:id/cancel — Cancel trip
  fastify.post('/:id/cancel', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parseResult = cancelTripSchema.safeParse(request.body ?? {});
    const { reason } = parseResult.success ? parseResult.data : { reason: undefined };

    const trip = await prisma.trip.findUnique({ where: { id } });
    if (!trip) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Trip not found' });

    const cancellableStatuses = ['REQUESTED', 'MATCHING', 'SCHEDULED', 'MATCHED', 'DRIVER_ARRIVING'];
    if (!cancellableStatuses.includes(trip.status)) {
      return reply.status(409).send({ error: 'CANNOT_CANCEL', message: 'Trip cannot be cancelled at this stage' });
    }

    const { role, userId } = request.user as { role: string; userId: string };
    const isAdminOrDispatcher = role === 'ADMIN' || role === 'DISPATCHER';
    if (!isAdminOrDispatcher && role !== 'RIDER' && role !== 'DRIVER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Not authorized to cancel trips' });
    }

    // Verify ownership: riders can only cancel their own trips, drivers only assigned trips
    if (!isAdminOrDispatcher && role === 'RIDER' && trip.riderId !== userId) {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Not your trip' });
    }
    if (!isAdminOrDispatcher && role === 'DRIVER') {
      const driverProfile = await prisma.driverProfile.findUnique({ where: { userId } });
      if (!driverProfile || driverProfile.id !== trip.driverId) {
        return reply.status(403).send({ error: 'FORBIDDEN', message: 'Not your trip' });
      }
    }

    const cancelStatus = role === 'DRIVER' ? 'CANCELLED_BY_DRIVER'
      : role === 'RIDER' ? 'CANCELLED_BY_RIDER'
      : 'CANCELLED_BY_SYSTEM';

    const updated = await prisma.trip.update({
      where: { id },
      data: { status: cancelStatus, cancelledAt: new Date(), cancelReason: reason },
    });

    if (trip.status === 'SCHEDULED') {
      try {
        const q = (fastify as unknown as { queues: { matching: { getJob: (id: string) => Promise<{ remove: () => Promise<void> } | undefined> } } }).queues.matching;
        const job = await q.getJob(`match-${id}`);
        if (job) await job.remove();
      } catch (err) {
        logger.warn({ err, tripId: id }, 'Scheduled match job removal failed (worker guards stale jobs)');
      }
    }

    // Remove from surge demand if trip was still in matching phase
    if (trip.status === 'MATCHING') {
      void removeDemand(redis, id);
    }

    // Notify the other party about the cancellation
    if (role === 'RIDER' && trip.driverId) {
      const driverProfile = await prisma.driverProfile.findUnique({ where: { id: trip.driverId }, select: { userId: true } });
      if (driverProfile) {
        void notifyUser(prisma, driverProfile.userId, {
          type: 'TRIP_CANCELLED',
          title: 'Trip cancelled',
          body: 'The rider has cancelled this trip.',
          data: { tripId: id },
        });
      }
    } else if (role === 'DRIVER') {
      void notifyUser(prisma, trip.riderId, {
        type: 'TRIP_CANCELLED',
        title: 'Trip cancelled',
        body: 'The driver has cancelled this trip. We\u2019ll find you a new driver.',
        data: { tripId: id },
      });
    }

    // Notify trip room so both rider/driver get instant status update via Socket.IO
    emitToTripRoom(id, 'trip:status', { tripId: id, status: cancelStatus });

    return reply.send({ trip: redactStartPin(updated, { role, userId }) });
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
      if (trip.riderId !== userId) {
        return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only the trip rider can rate this trip' });
      }
      // driverId on Trip is a DriverProfile.id; Rating.toUserId must be a User.id
      const driverProfile = trip.driverId
        ? await prisma.driverProfile.findUnique({ where: { id: trip.driverId }, select: { userId: true } })
        : null;
      toUserId = driverProfile?.userId ?? null;
    } else if (role === 'DRIVER') {
      // Mirror guard: only the owning driver can rate the rider.
      const owningDriver = trip.driverId
        ? await prisma.driverProfile.findUnique({ where: { id: trip.driverId }, select: { userId: true } })
        : null;
      if (!owningDriver || owningDriver.userId !== userId) {
        return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only the trip driver can rate this trip' });
      }
      toUserId = trip.riderId;
    } else {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only the trip rider or driver can rate' });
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

    // Recency-weighted average (90-day half-life): recent safety/quality signals
    // carry more weight than stale history. The stored profile field remains
    // `ratingAvg`, now carrying the stronger signal, while the API also returns
    // the raw arithmetic average for transparency.
    const recentRatings = await prisma.rating.findMany({
      where: { toUserId },
      select: { score: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: 500,
    });
    const summary = summarizeRatings(recentRatings);
    const avg = summary.totalRatings > 0 ? summary.weightedRating : 5.0;
    if (role === 'RIDER') {
      await prisma.driverProfile.updateMany({ where: { userId: toUserId }, data: { ratingAvg: avg } });
      // A new rating can drop a driver below the suspension threshold. Re-evaluate
      // suspension here (BusinessRules: "Rating submission triggers driver suspension
      // evaluation") instead of waiting for the driver's next trip completion.
      const ratedDriver = await prisma.driverProfile.findUnique({ where: { userId: toUserId }, select: { id: true } });
      if (ratedDriver) {
        await checkAndApplyAutoSuspension(prisma, ratedDriver.id);
      }
    } else {
      await prisma.riderProfile.updateMany({ where: { userId: toUserId }, data: { ratingAvg: avg } });
    }

    return reply.send({ rating, newAverage: avg, ratingSummary: summary });
  });

  // POST /trips/:id/tip — wallet-funded rider→driver tip (100% to driver)
  fastify.post('/:id/tip', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parseResult = tipTripSchema.safeParse(request.body);
    if (!parseResult.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });

    const { userId } = request.user as { userId: string };
    const result = await tipTrip(prisma, { tripId: id, riderId: userId, amount: parseResult.data.amount });
    if ('error' in result) {
      const status =
        result.error === 'TRIP_NOT_FOUND'
          ? 404
          : result.error === 'FORBIDDEN'
            ? 403
            : result.error === 'TRIP_NOT_COMPLETED' || result.error === 'TIP_ALREADY_GIVEN'
              ? 409
              : 422;
      return reply.status(status).send({ error: result.error, message: result.message });
    }
    // Best-effort driver notification (notifyUser never throws by design).
    await notifyUser(prisma, result.tip.driverUserId, {
      type: 'TIP_RECEIVED',
      title: 'Tip received',
      body: `You received a ${result.tip.amount} DZD tip`,
      data: { tripId: id, amount: result.tip.amount },
    });
    return reply.send({ tip: { amount: result.tip.amount, riderBalanceAfter: result.tip.riderBalanceAfter, driverBalanceAfter: result.tip.driverBalanceAfter } });
  });

  // POST /trips/:id/start — driver starts trip with pickup PIN (also the
  // production start transition; sim-advance remains as legacy fallback)
  fastify.post('/:id/start', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parseResult = startTripSchema.safeParse(request.body ?? {});
    if (!parseResult.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });

    const { userId } = request.user as { userId: string };
    const trip = await prisma.trip.findUnique({ where: { id } });
    if (!trip) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Trip not found' });

    const driverProfile = trip.driverId
      ? await prisma.driverProfile.findUnique({ where: { id: trip.driverId }, select: { userId: true } })
      : null;
    if (!driverProfile || driverProfile.userId !== userId) {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only the trip driver can start the trip' });
    }
    if (trip.status !== 'ARRIVED') {
      return reply.status(409).send({ error: 'TRIP_NOT_ARRIVED', message: 'Trip must be ARRIVED to start' });
    }

    // Legacy trips predate PINs — start without a check.
    if (trip.startPin == null) {
      const started = await prisma.trip.update({
        where: { id },
        data: { status: 'IN_PROGRESS', startedAt: new Date() },
      });
      emitToTripRoom(id, 'trip:status', { tripId: id, status: 'IN_PROGRESS' });
      return reply.send({ trip: redactStartPin(started, { role: 'DRIVER', userId }) });
    }

    if (!canAttemptPin(trip.pinAttempts)) {
      return reply.status(429).send({ error: 'PIN_ATTEMPTS_EXCEEDED', message: 'Too many wrong PIN attempts' });
    }
    if (!isPinFormat(parseResult.data.pin) || parseResult.data.pin !== trip.startPin) {
      await prisma.trip.update({ where: { id }, data: { pinAttempts: { increment: 1 } } });
      return reply.status(422).send({ error: 'PIN_MISMATCH', message: 'Wrong pickup PIN' });
    }
    const started = await prisma.trip.update({
      where: { id },
      data: { status: 'IN_PROGRESS', startedAt: new Date(), pinAttempts: 0 },
    });
    emitToTripRoom(id, 'trip:status', { tripId: id, status: 'IN_PROGRESS' });
    return reply.send({ trip: redactStartPin(started, { role: 'DRIVER', userId }) });
  });

  // POST /trips/:id/arrive — driver marks arrival at pickup (production
  // counterpart of /start; closes the socket trip:status hole, audit A1)
  fastify.post('/:id/arrive', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { userId } = request.user as { userId: string };
    const trip = await prisma.trip.findUnique({ where: { id } });
    if (!trip) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Trip not found' });

    const driverProfile = trip.driverId
      ? await prisma.driverProfile.findUnique({ where: { id: trip.driverId }, select: { userId: true } })
      : null;
    if (!driverProfile || driverProfile.userId !== userId) {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only the trip driver can mark arrival' });
    }
    if (trip.status !== 'MATCHED' && trip.status !== 'DRIVER_ARRIVING') {
      return reply.status(409).send({ error: 'TRIP_NOT_ARRIVABLE', message: `Trip is ${trip.status}, cannot mark arrival` });
    }
    const arrived = await prisma.trip.update({
      where: { id },
      data: { status: 'ARRIVED', driverArrivedAt: new Date() },
    });
    emitToTripRoom(id, 'trip:status', { tripId: id, status: 'ARRIVED' });
    return reply.send({ trip: redactStartPin(arrived, { role: 'DRIVER', userId }) });
  });

  // POST /trips/:id/sim-assign — Simulator-only: manually assign driver to trip
  // This bridges the gap when the BullMQ matching worker can't complete (no Redis GEO data)
  if (process.env.NODE_ENV !== 'production') {
    // POST /trips/cleanup-active — Simulator-only: force-cancel ALL active trips for the
    // calling rider (any active status, incl. ARRIVED/IN_PROGRESS which the normal cancel
    // endpoint rejects). Gives the E2E auto-test a guaranteed clean slate so a trip left
    // over from a crashed/aborted run can't block a new request with 409 ACTIVE_TRIP_EXISTS.
    fastify.post('/cleanup-active', { preHandler: [authenticate] }, async (request, reply) => {
      const { role, userId } = request.user as { role: string; userId: string };
      if (role !== 'RIDER') {
        return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only riders can clean up their trips' });
      }
      const activeStatuses = [...ACTIVE_TRIP_STATUSES] as const;
      const updated = await prisma.trip.updateMany({
        where: { riderId: userId, status: { in: [...activeStatuses] } },
        data: { status: 'CANCELLED_BY_RIDER' },
      });
      return reply.send({ cancelled: updated.count });
    });

    fastify.post('/:id/sim-assign', { preHandler: [authenticate] }, async (request, reply) => {
      const { id } = request.params as { id: string };
      const trip = await prisma.trip.findUnique({ where: { id } });
      if (!trip) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Trip not found' });

      const assignableStatuses = ['MATCHING', 'REQUESTED', 'NO_DRIVER_FOUND'];
      if (!assignableStatuses.includes(trip.status)) {
        return reply.status(409).send({ error: 'CANNOT_ASSIGN', message: `Trip is ${trip.status}, cannot assign` });
      }

      // Find the driver profile of the requesting driver
      const { role, userId } = request.user as { role: string; userId: string };
      let driverProfileId: string;

      if (role === 'DRIVER') {
        const driverProfile = await prisma.driverProfile.findUnique({ where: { userId } });
        if (!driverProfile) return reply.status(404).send({ error: 'DRIVER_NOT_FOUND' });
        driverProfileId = driverProfile.id;
      } else {
        // Admin or rider can pass driverId in body
        const body = (request.body || {}) as { driverProfileId?: string };
        if (!body.driverProfileId) return reply.status(400).send({ error: 'VALIDATION_ERROR', message: 'driverProfileId required' });
        driverProfileId = body.driverProfileId;
      }

      const updated = await prisma.trip.update({
        where: { id },
        data: { status: 'MATCHED', driverId: driverProfileId, matchedAt: new Date() },
        include: {
          rider: { select: { fullName: true, phone: true } },
          driver: { include: { user: { select: { id: true, fullName: true, phone: true } } } },
        },
      });

      // Notify trip room so rider gets instant status update via Socket.IO
      emitToTripRoom(id, 'trip:status', { tripId: id, status: 'MATCHED' });
      emitToTripRoom(id, 'match:found', { tripId: id, driverId: updated.driver?.userId ?? '' });
      return reply.send({ trip: redactStartPin(updated, { role, userId }), message: 'Driver assigned (simulator)' });
    });

    // POST /trips/:id/sim-advance — Simulator-only: advance trip status
    fastify.post('/:id/sim-advance', { preHandler: [authenticate] }, async (request, reply) => {
      const { id } = request.params as { id: string };
      const { role, userId } = request.user as { role: string; userId: string };
      const { status } = (request.body || {}) as { status?: string };
      const validStatuses = ['DRIVER_ARRIVING', 'ARRIVED', 'IN_PROGRESS'];
      if (!status || !validStatuses.includes(status)) {
        return reply.status(400).send({ error: 'VALIDATION_ERROR', message: `Status must be one of: ${validStatuses.join(', ')}` });
      }

      const trip = await prisma.trip.findUnique({ where: { id } });
      if (!trip) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Trip not found' });

      const updated = await prisma.trip.update({
        where: { id },
        data: { status: status as any },
        include: {
          rider: { select: { fullName: true, phone: true } },
          driver: { include: { user: { select: { id: true, fullName: true, phone: true } } } },
        },
      });

      // Notify trip room so rider gets instant status update via Socket.IO
      emitToTripRoom(id, 'trip:status', { tripId: id, status });
      return reply.send({ trip: redactStartPin(updated, { role, userId }) });
    });
  }
};