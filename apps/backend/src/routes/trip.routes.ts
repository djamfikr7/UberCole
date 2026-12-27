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
import { chargeTrip, tipTrip, createPendingWalletCharge } from '../services/payments.service.js';
import { canAttemptPin, generateStartPin, isPinFormat, redactStartPin } from '../services/trip-pin.js';
import { validateScheduledFor, computeMatchDelayMs } from '../services/scheduled-ride.js';
import { evaluateCancellation, applyCancellationFinancials } from '../services/cancellation.service.js';
import { FeatureFlagService } from '../services/feature-flags.service.js';
import { ACTIVE_TRIP_STATUSES, IN_FLIGHT_TRIP_STATUSES } from '../services/trip-status.js';
import { checkAndApplyAutoSuspension } from '../services/driver-suspension.service.js';
import { summarizeRatings } from '../services/rating.service.js';
import { trackEvent } from '../services/analytics.service.js';
import { advanceQuestProgress } from '../services/quest.service.js';
import { notifyUser } from '../services/notification.service.js';
import { emitDispatchAlert, emitTripStatus, emitMatchFound, emitDriverStatus } from '../realtime/socket.handlers.js';
import {
  transitionTrip,
  isValidTripTransition,
  claimTripDriver,
  releaseDriverIfIdle,
} from '../services/trip-state-machine.js';
import { registerDemand, removeDemand } from '../services/surge.service.js';
import { computeUserTier } from './loyalty.routes.js';
import { getRoute, getRouteViaLatLngs } from '../services/maps.service.js';
import { logger } from '../utils/logger.js';
import type { TripStatus, VehicleType } from '@prisma/client';
import { Prisma } from '@prisma/client';
import { acceptTripOffer } from '../services/offer.service.js';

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

const TRIP_STATUS_VALUES = [
  'REQUESTED', 'MATCHING', 'MATCHED', 'DRIVER_ARRIVING', 'ARRIVED', 'IN_PROGRESS',
  'COMPLETED', 'CANCELLED_BY_RIDER', 'CANCELLED_BY_DRIVER', 'CANCELLED_BY_SYSTEM',
  'NO_DRIVER_FOUND', 'SCHEDULED',
] as const;

const listTripsQuerySchema = z.object({
  status: z.enum([...TRIP_STATUS_VALUES, 'active']).optional(),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

/**
 * Grace period after driver arrival before either party can exit the ARRIVED
 * state (driver no-show / rider cancel). Audit 2026-12-26 T-01: ARRIVED must
 * always have a timed exit so neither rider nor driver is locked indefinitely.
 */
export const NO_SHOW_GRACE_MS =
  Math.max(1, Number(process.env.NO_SHOW_GRACE_MINUTES ?? 5)) * 60_000;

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

    // Validate schedule early so the active-trip guard knows whether this is an
    // immediate ride or a scheduled booking (audit 2026-12-26 T-05: a SCHEDULED
    // ride must never block an immediate request).
    let scheduledFor: Date | null = null;
    if (data.scheduledFor !== undefined) {
      const at = new Date(data.scheduledFor);
      const err = validateScheduledFor(at, Date.now());
      if (err) {
        return reply.status(422).send({ error: err, message: 'Pickup must be 1 hour to 7 days ahead' });
      }
      scheduledFor = at;
    }
    const immediate = scheduledFor === null;

    // Check for active trip. Immediate requests are blocked only by non-SCHEDULED
    // active trips; scheduled requests are blocked by any active trip.
    const blockingStatuses = immediate
      ? ACTIVE_TRIP_STATUSES.filter((s) => s !== 'SCHEDULED')
      : ACTIVE_TRIP_STATUSES;
    const activeTrip = await prisma.trip.findFirst({
      where: {
        riderId,
        status: { in: [...blockingStatuses] },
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

    // Persist trip atomically with promo lock + initial TripEvent audit row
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

      await tx.tripEvent.create({
        data: {
          tripId: newTrip.id,
          fromStatus: 'NEW',
          toStatus: newTrip.status,
          actorRole: 'RIDER',
          actorId: riderId,
          reason: immediate ? 'TRIP_REQUESTED' : 'SCHEDULED_TRIP_CREATED',
          createdAt: new Date(),
        },
      });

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
    const parsedQuery = listTripsQuerySchema.safeParse(request.query ?? {});
    if (!parsedQuery.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parsedQuery.error.flatten() });
    }
    const { status, page, limit } = parsedQuery.data;
    const skip = (page - 1) * limit;

    // Default-deny role scoping (audit 2026-12-26 A-01): only staff see every
    // trip; riders see their own; drivers see trips assigned to their profile.
    // MERCHANT and any other role is refused instead of leaking all trips.
    const where: Record<string, unknown> = {};
    if (role === 'ADMIN' || role === 'DISPATCHER') {
      // staff: unscoped
    } else if (role === 'RIDER') {
      where.riderId = userId;
    } else if (role === 'DRIVER') {
      const driverProfile = await prisma.driverProfile.findUnique({ where: { userId } });
      if (!driverProfile) {
        return reply.send({
          trips: [],
          pagination: { page, limit, total: 0, pages: 0 },
        });
      }
      where.driverId = driverProfile.id;
    } else {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Not authorized to list trips' });
    }

    // `status=active` is a dispatcher/panel shorthand for "any in-flight trip".
    // SCHEDULED is excluded (T-05): a future booking is not an active ride, and
    // including it made the rider app rehydrate a scheduled ride as "searching"
    // and the driver app poll the wrong trip. Query ?status=SCHEDULED for those.
    const ACTIVE_STATUSES = [...IN_FLIGHT_TRIP_STATUSES];
    if (status === 'active') {
      where.status = { in: ACTIVE_STATUSES };
    } else if (status) {
      where.status = status;
    }

    const [trips, total] = await Promise.all([
      prisma.trip.findMany({
        where,
        skip,
        take: limit,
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
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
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
    const { role, userId } = request.user as { role: string; userId: string };
    if (role !== 'DRIVER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only drivers can complete trips' });
    }
    const driverProfile = await prisma.driverProfile.findUnique({ where: { userId } });
    if (!driverProfile) {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Driver profile not found' });
    }

    // Completion is server-authoritative and must never roll back because of a
    // payment-method failure (audit 2026-12-26 T-02). The trip transitions to
    // COMPLETED first; charging then either succeeds, records a PENDING wallet
    // obligation, or returns the existing payment idempotently.
    const completion = await (async () => {
      try {
        return await prisma.$transaction(async (tx) => {
          const transition = await transitionTrip({
            prisma: tx,
            tripId: id,
            from: ['IN_PROGRESS'],
            to: 'COMPLETED',
            data: { completedAt: new Date() },
            actorRole: role,
            actorId: userId,
            reason: 'TRIP_COMPLETED',
          });
          if (!transition.ok) return { ok: false as const, reason: transition.reason };

          const amount = Number(transition.trip.fareEstimate);
          let charge = await chargeTrip(tx, {
            tripId: id,
            amount,
            paymentMethod: transition.trip.paymentMethod,
          });
          let walletObligation = false;
          if ('error' in charge) {
            if (charge.error === 'INSUFFICIENT_WALLET_BALANCE') {
              // Complete the ride and carry the unpaid fare as a PENDING wallet
              // obligation the rider can settle via /payments/:tripId/retry or
              // by switching to cash.
              charge = await createPendingWalletCharge(tx, { tripId: id, amount });
              walletObligation = true;
            } else if (charge.error === 'PAYMENT_ALREADY_PROCESSED') {
              const existingPayment = await tx.payment.findUnique({ where: { tripId: id } });
              if (existingPayment && (existingPayment.status === 'PENDING' || existingPayment.status === 'SUCCESS')) {
                charge = {
                  paymentId: existingPayment.id,
                  status: existingPayment.status,
                  driverEarning: Number(existingPayment.driverEarning ?? 0),
                  platformFee: Number(existingPayment.platformFee ?? 0),
                };
              } else {
                throw Object.assign(new Error(charge.message), { completionChargeError: charge });
              }
            } else {
              throw Object.assign(new Error(charge.message), { completionChargeError: charge });
            }
          }
          const completed = await tx.trip.findUniqueOrThrow({ where: { id } });
          return { ok: true as const, trip: completed, charge, walletObligation };
        });
      } catch (err) {
        const chargeFailure = (err as { completionChargeError?: { error: string; message: string } }).completionChargeError;
        if (chargeFailure) {
          return { ok: false as const, reason: 'CHARGE_FAILED' as const, chargeFailure };
        }
        throw err;
      }
    })();

    if (!completion.ok) {
      if (completion.reason === 'CHARGE_FAILED') {
        return reply.status(422).send({ error: completion.chargeFailure.error, message: completion.chargeFailure.message });
      }
      if (completion.reason === 'NOT_FOUND') {
        return reply.status(404).send({ error: 'NOT_FOUND', message: 'Trip not found' });
      }
      const current = await prisma.trip.findUnique({ where: { id } });
      if (!current || current.driverId !== driverProfile.id) {
        return reply.status(403).send({ error: 'FORBIDDEN', message: 'Not your trip' });
      }
      if (current.status === 'COMPLETED') {
        const payment = await prisma.payment.findUnique({ where: { tripId: id } });
        if (payment && (payment.status === 'PENDING' || payment.status === 'SUCCESS')) {
          return reply.send({
            trip: redactStartPin(current, { role, userId }),
            payment: {
              status: payment.status,
              driverEarning: Number(payment.driverEarning ?? 0),
              requiresConfirmation: payment.method === 'CASH' && payment.status === 'PENDING',
              requiresPayment: payment.method === 'WALLET' && payment.status === 'PENDING',
            },
          });
        }
      }
      return reply.status(409).send({ error: 'CANNOT_COMPLETE', message: 'Trip must be IN_PROGRESS to complete' });
    }
    const completedTrip = completion.trip;
    const chargeResult = completion.charge;

    // Update driver performance metrics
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

    // The ride is terminal and payment is present (SUCCESS or cash PENDING),
    // so release ON_TRIP only after no other assigned ride remains.
    const releasedDriver = await releaseDriverIfIdle({ prisma, redis, driverProfileId: driverProfile.id, finishedTripId: id });
    if (releasedDriver) emitDriverStatus(userId, 'ONLINE');

    // Notify rider that trip is completed (push notification)
    void notifyUser(prisma, completedTrip.riderId, {
      type: 'TRIP_COMPLETED',
      title: 'Trip completed',
      body: `Your trip to ${completedTrip.destinationAddress} is complete. Fare: ${Number(completedTrip.fareEstimate).toFixed(2)} DA`,
      data: { tripId: id },
    });

    // Notify trip room so rider gets instant status update via Socket.IO
    emitTripStatus(id, 'COMPLETED', undefined, role);

    return reply.send({
      trip: redactStartPin(completedTrip, { role, userId }),
      payment: {
        status: chargeResult.status,
        driverEarning: chargeResult.driverEarning,
        requiresConfirmation: chargeResult.status === 'PENDING' && completedTrip.paymentMethod === 'CASH',
        requiresPayment: chargeResult.status === 'PENDING' && completedTrip.paymentMethod === 'WALLET',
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

    // Emit trip room status without changing state (in-sequence stop arrival)
    emitTripStatus(id, 'IN_PROGRESS', { stopArrived: updated.id }, role);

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
    const { redis } = fastify as unknown as { redis: import('ioredis').default };
    const driverProfile = await prisma.driverProfile.findUnique({ where: { userId } });
    if (!driverProfile) return reply.status(404).send({ error: 'DRIVER_PROFILE_NOT_FOUND' });
    if (trip.status !== 'MATCHING' && !(trip.status === 'MATCHED' && trip.driverId === driverProfile.id)) {
      return reply.status(409).send({ error: 'CANNOT_ACCEPT', message: `Trip is ${trip.status}, not MATCHING` });
    }
    const accepted = await acceptTripOffer({
      prisma,
      redis,
      tripId: id,
      driverUserId: userId,
      driverProfileId: driverProfile.id,
    });
    if (!accepted.ok) {
      return reply.status(409).send({ error: accepted.reason, message: 'The trip offer is no longer available' });
    }

    // Wake the matching worker so it leaves its offer wait. It reads the
    // committed assignment and suppresses duplicate lifecycle notifications.
    try {
      await redis.publish(`trip:offer:${id}:${userId}`, 'accept');
    } catch (err) {
      logger.warn({ err, tripId: id, userId }, 'Worker wake after direct trip acceptance failed');
    }
    if (!accepted.alreadyAssigned) {
      emitDriverStatus(userId, 'ON_TRIP');
      emitTripStatus(id, 'MATCHED', { driverId: userId }, role);
      emitMatchFound(id, accepted.trip.riderId, userId);
      void notifyUser(prisma, accepted.trip.riderId, {
        type: 'RIDE_MATCHED',
        title: 'Driver found!',
        body: `A driver is on the way to ${accepted.trip.pickupAddress}`,
        data: { tripId: id, driverId: userId },
      });
      void notifyUser(prisma, userId, {
        type: 'TRIP_ASSIGNED',
        title: 'New trip assigned',
        body: `Pickup: ${accepted.trip.pickupAddress}`,
        data: { tripId: id },
      });
    }

    return reply.send({
      accepted: true,
      status: 'MATCHED',
      trip: redactStartPin(accepted.trip, { role, userId }),
      message: 'Trip assigned',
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

    const cancelStatus: TripStatus = role === 'DRIVER' ? 'CANCELLED_BY_DRIVER'
      : role === 'RIDER' ? 'CANCELLED_BY_RIDER'
      : 'CANCELLED_BY_SYSTEM';
    const ALL_ACTIVE = [...ACTIVE_TRIP_STATUSES] as readonly string[];
    const arrivedWaitMs = trip.status === 'ARRIVED' && trip.driverArrivedAt
      ? Date.now() - new Date(trip.driverArrivedAt).getTime()
      : null;
    const arrivedGraceElapsed = arrivedWaitMs !== null && arrivedWaitMs >= NO_SHOW_GRACE_MS;
    // Audit 2026-12-26 T-01: ARRIVED has a timed exit. Riders may cancel once
    // the grace window has elapsed; drivers use POST /trips/:id/no-show.
    const riderCancelFrom: readonly string[] = [
      'REQUESTED', 'MATCHING', 'SCHEDULED', 'MATCHED', 'DRIVER_ARRIVING',
      ...(arrivedGraceElapsed ? ['ARRIVED'] : []),
    ];
    const driverCancelFrom: readonly string[] = ['MATCHED', 'DRIVER_ARRIVING'];
    const allowedFrom = role === 'RIDER' ? riderCancelFrom
      : role === 'DRIVER' ? driverCancelFrom
      : ALL_ACTIVE;

    if (role === 'RIDER' && trip.status === 'ARRIVED' && !arrivedGraceElapsed) {
      return reply.status(409).send({
        error: 'CANCEL_GRACE_ACTIVE',
        message: `You can cancel after the driver has waited ${Math.round(NO_SHOW_GRACE_MS / 60_000)} minutes`,
        details: {
          graceMinutes: Math.round(NO_SHOW_GRACE_MS / 60_000),
          retryAfterSeconds: Math.max(0, Math.ceil((NO_SHOW_GRACE_MS - (arrivedWaitMs ?? 0)) / 1000)),
        },
      });
    }

    const result = await transitionTrip({
      prisma,
      tripId: id,
      from: allowedFrom,
      to: cancelStatus,
      data: { cancelledAt: new Date(), cancelReason: reason ?? null },
      actorRole: role,
      actorId: userId,
      reason,
    });
    if (!result.ok) {
      return reply.status(409).send({ error: 'CANNOT_CANCEL', message: 'Trip cannot be cancelled at this stage' });
    }
    const updated = result.trip;
    const previousStatus = trip.status;

    if (previousStatus === 'SCHEDULED') {
      try {
        const q = (fastify as unknown as { queues: { matching: { getJob: (id: string) => Promise<{ remove: () => Promise<void> } | undefined> } } }).queues.matching;
        const job = await q.getJob(`match-${id}`);
        if (job) await job.remove();
      } catch (err) {
        logger.warn({ err, tripId: id }, 'Scheduled match job removal failed (worker guards stale jobs)');
      }
    }

    // Remove from surge demand on any matching-phase cancel
    if (previousStatus === 'MATCHING' || previousStatus === 'REQUESTED') {
      void removeDemand(redis, id);
    }

    // Increment driver cancellation counter for driver-initiated cancellations
    if (cancelStatus === 'CANCELLED_BY_DRIVER' && updated.driverId) {
      await prisma.driverProfile.updateMany({
        where: { id: updated.driverId },
        data: { cancelledTrips30d: { increment: 1 } },
      });
    }
    if (updated.driverId) {
      const released = await releaseDriverIfIdle({ prisma, redis, driverProfileId: updated.driverId, finishedTripId: id });
      if (released) {
        const releasedProfile = await prisma.driverProfile.findUnique({ where: { id: updated.driverId }, select: { userId: true } });
        if (releasedProfile) emitDriverStatus(releasedProfile.userId, 'ONLINE');
      }
    }

    // M-03 (audit 2026-12-26): the cancellation policy engine existed but was
    // never called — a rider could cancel for free after the driver had driven
    // to the pickup and the driver received nothing. Wire it here, gated by the
    // `cancellation_fees` flag, for rider-initiated cancellations only:
    //   - within the grace window (CANCEL_GRACE_PERIOD_MIN, default 3 min): free
    //   - after grace: fee debited from the rider's wallet (only if the balance
    //     covers it — never drives the wallet negative) + driver compensation
    // A failure here must never fail the cancellation itself.
    let cancellation: { feeApplied: boolean; feeAmount: number; driverCompensation: number } | null = null;
    if (cancelStatus === 'CANCELLED_BY_RIDER' && role === 'RIDER') {
      try {
        const flags = new FeatureFlagService(redis);
        if (await flags.isEnabled('cancellation_fees')) {
          const evaluated = await evaluateCancellation(prisma, id, 'RIDER', reason ?? '');
          if (evaluated.feeApplied) {
            await applyCancellationFinancials(prisma, id, evaluated, 'RIDER');
            cancellation = {
              feeApplied: true,
              feeAmount: evaluated.feeAmount,
              driverCompensation: evaluated.driverCompensation,
            };
            void notifyUser(prisma, updated.riderId, {
              type: 'TRIP_CANCELLED',
              title: 'Cancellation fee applied',
              body: `A cancellation fee of ${evaluated.feeAmount.toFixed(2)} DA was applied because the trip was cancelled after the free cancellation window.`,
              data: { tripId: id, feeAmount: evaluated.feeAmount },
            });
          }
        }
      } catch (err) {
        logger.warn({ err: (err as Error).message, tripId: id }, 'Cancellation financials failed — trip cancelled without fee');
      }
    }

    // Notify the other party about the cancellation
    if (role === 'RIDER' && updated.driverId) {
      const driverProfile = await prisma.driverProfile.findUnique({ where: { id: updated.driverId }, select: { userId: true } });
      if (driverProfile) {
        void notifyUser(prisma, driverProfile.userId, {
          type: 'TRIP_CANCELLED',
          title: 'Trip cancelled',
          body: 'The rider has cancelled this trip.',
          data: { tripId: id },
        });
      }
    } else if (role === 'DRIVER') {
      void notifyUser(prisma, updated.riderId, {
        type: 'TRIP_CANCELLED',
        title: 'Trip cancelled',
        body: 'The trip has ended. Please request another ride.',
        data: { tripId: id },
      });
    }

    // Notify rider, driver, trip room and dispatchers via canonical emit
    emitTripStatus(id, cancelStatus, { cancelReason: reason ?? null }, role);

    return reply.send({
      trip: redactStartPin(updated, { role, userId }),
      ...(cancellation ? { cancellation } : {}),
    });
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

    const { role, userId } = request.user as { role: string; userId: string };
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
      const result = await transitionTrip({
        prisma,
        tripId: id,
        from: ['ARRIVED'],
        to: 'IN_PROGRESS',
        data: { startedAt: new Date() },
        actorRole: role,
        actorId: userId,
        reason: 'TRIP_STARTED_LEGACY_NO_PIN',
      });
      if (!result.ok) return reply.status(409).send({ error: 'TRIP_NOT_ARRIVED', message: 'Trip state changed concurrently' });
      emitTripStatus(id, 'IN_PROGRESS', undefined, role);
      return reply.send({ trip: redactStartPin(result.trip, { role, userId }) });
    }

    if (!canAttemptPin(trip.pinAttempts)) {
      return reply.status(429).send({ error: 'PIN_ATTEMPTS_EXCEEDED', message: 'Too many wrong PIN attempts' });
    }
    if (!isPinFormat(parseResult.data.pin) || parseResult.data.pin !== trip.startPin) {
      await prisma.trip.update({ where: { id }, data: { pinAttempts: { increment: 1 } } });
      return reply.status(422).send({ error: 'PIN_MISMATCH', message: 'Wrong pickup PIN' });
    }
    const result = await transitionTrip({
      prisma,
      tripId: id,
      from: ['ARRIVED'],
      to: 'IN_PROGRESS',
      data: { startedAt: new Date(), pinAttempts: 0 },
      actorRole: role,
      actorId: userId,
      reason: 'PIN_VERIFIED',
    });
    if (!result.ok) return reply.status(409).send({ error: 'TRIP_NOT_ARRIVED', message: 'Trip state changed concurrently' });
    emitTripStatus(id, 'IN_PROGRESS', undefined, role);
    return reply.send({ trip: redactStartPin(result.trip, { role, userId }) });
  });

  // POST /trips/:id/arrive — driver marks arrival at pickup (production
  // counterpart of /start; closes the socket trip:status hole, audit A1)
  fastify.post('/:id/arrive', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { role, userId } = request.user as { role: string; userId: string };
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
    const result = await transitionTrip({
      prisma,
      tripId: id,
      from: ['MATCHED', 'DRIVER_ARRIVING'],
      to: 'ARRIVED',
      data: { driverArrivedAt: new Date() },
      actorRole: role,
      actorId: userId,
      reason: 'DRIVER_ARRIVED',
    });
    if (!result.ok) return reply.status(409).send({ error: 'TRIP_NOT_ARRIVABLE', message: 'Trip state changed concurrently' });
    emitTripStatus(id, 'ARRIVED', undefined, role);
    return reply.send({ trip: redactStartPin(result.trip, { role, userId }) });
  });

  // POST /trips/:id/en-route — driver starts approaching the pickup
  // (MATCHED → DRIVER_ARRIVING; idempotent when already en route).
  fastify.post('/:id/en-route', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { role, userId } = request.user as { role: string; userId: string };
    const trip = await prisma.trip.findUnique({ where: { id } });
    if (!trip) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Trip not found' });

    const driverProfile = trip.driverId
      ? await prisma.driverProfile.findUnique({ where: { id: trip.driverId }, select: { userId: true } })
      : null;
    if (!driverProfile || driverProfile.userId !== userId) {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only the trip driver can start navigation' });
    }
    if (trip.status === 'DRIVER_ARRIVING' || trip.status === 'ARRIVED') {
      return reply.send({ trip: redactStartPin(trip, { role, userId }) });
    }
    if (trip.status !== 'MATCHED') {
      return reply.status(409).send({ error: 'TRIP_NOT_MATCHED', message: `Trip is ${trip.status}, cannot start navigation` });
    }
    const result = await transitionTrip({
      prisma,
      tripId: id,
      from: ['MATCHED'],
      to: 'DRIVER_ARRIVING',
      actorRole: role,
      actorId: userId,
      reason: 'DRIVER_EN_ROUTE',
    });
    if (!result.ok) return reply.status(409).send({ error: 'TRIP_NOT_MATCHED', message: 'Trip state changed concurrently' });
    emitTripStatus(id, 'DRIVER_ARRIVING', undefined, role);
    return reply.send({ trip: redactStartPin(result.trip, { role, userId }) });
  });

  // POST /trips/:id/no-show — driver exits ARRIVED after the grace window when
  // the rider does not show. Releases the driver; audit 2026-12-26 T-01.
  fastify.post('/:id/no-show', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { role, userId } = request.user as { role: string; userId: string };
    if (role !== 'DRIVER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only drivers can report a rider no-show' });
    }
    const trip = await prisma.trip.findUnique({ where: { id } });
    if (!trip) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Trip not found' });

    const driverProfile = await prisma.driverProfile.findUnique({ where: { userId } });
    if (!driverProfile || driverProfile.id !== trip.driverId) {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Not your trip' });
    }
    if (trip.status !== 'ARRIVED') {
      return reply.status(409).send({ error: 'TRIP_NOT_ARRIVED', message: `Trip is ${trip.status}, no-show requires ARRIVED` });
    }
    const arrivedMs = trip.driverArrivedAt ? new Date(trip.driverArrivedAt).getTime() : null;
    const waitedMs = arrivedMs === null ? 0 : Date.now() - arrivedMs;
    if (arrivedMs === null || waitedMs < NO_SHOW_GRACE_MS) {
      return reply.status(409).send({
        error: 'NO_SHOW_GRACE_ACTIVE',
        message: `You can report a no-show after waiting ${Math.round(NO_SHOW_GRACE_MS / 60_000)} minutes`,
        details: {
          graceMinutes: Math.round(NO_SHOW_GRACE_MS / 60_000),
          retryAfterSeconds: Math.max(0, Math.ceil((NO_SHOW_GRACE_MS - waitedMs) / 1000)),
        },
      });
    }

    const result = await transitionTrip({
      prisma,
      tripId: id,
      from: ['ARRIVED'],
      to: 'CANCELLED_BY_SYSTEM',
      data: { cancelledAt: new Date(), cancelReason: 'RIDER_NO_SHOW' },
      actorRole: role,
      actorId: userId,
      reason: 'RIDER_NO_SHOW',
    });
    if (!result.ok) {
      return reply.status(409).send({ error: 'CANNOT_CANCEL', message: 'Trip state changed concurrently' });
    }

    const released = await releaseDriverIfIdle({ prisma, redis, driverProfileId: driverProfile.id, finishedTripId: id });
    if (released) emitDriverStatus(userId, 'ONLINE');
    emitTripStatus(id, 'CANCELLED_BY_SYSTEM', { cancelReason: 'RIDER_NO_SHOW' }, role);
    void notifyUser(prisma, result.trip.riderId, {
      type: 'TRIP_CANCELLED',
      title: 'Trip cancelled',
      body: 'Your driver reported that you did not show up. Please request another ride.',
      data: { tripId: id, cancelReason: 'RIDER_NO_SHOW' },
    });
    return reply.send({ trip: redactStartPin(result.trip, { role, userId }), cancelReason: 'RIDER_NO_SHOW' });
  });

  // Simulator endpoints — gated by SIMULATOR_ENABLED=true AND elevated role
  // (ADMIN/DISPATCHER; DRIVER may only self-assign their own profile via sim-assign).
  // S03: never let arbitrary authenticated users bypass PIN/payment/state guards.
  if (process.env.NODE_ENV !== 'production' && process.env.SIMULATOR_ENABLED === 'true') {
    const simulatorGuard: import('fastify').preHandlerHookHandler = async (request, reply) => {
      const { role } = (request.user ?? {}) as { role?: string };
      if (role !== 'ADMIN' && role !== 'DISPATCHER') {
        await reply.status(403).send({ error: 'FORBIDDEN', message: 'Simulator endpoints require ADMIN or DISPATCHER role' });
      }
    };

    // POST /trips/cleanup-active — Simulator-only: force-cancel ALL active trips for the
    // calling rider. Gives the E2E auto-test a guaranteed clean slate so a trip left
    // over from a crashed/aborted run can't block a new request with 409 ACTIVE_TRIP_EXISTS.
    fastify.post('/cleanup-active', { preHandler: [authenticate, simulatorGuard] }, async (request, reply) => {
      const { userId } = request.user as { role: string; userId: string };
      const activeStatuses = [...ACTIVE_TRIP_STATUSES] as const;
      const trips = await prisma.trip.findMany({
        where: { riderId: userId, status: { in: [...activeStatuses] } },
        select: { id: true, status: true, driverId: true },
      });
      let cancelled = 0;
      for (const t of trips) {
        const res = await transitionTrip({
          prisma,
          tripId: t.id,
          from: [t.status],
          to: 'CANCELLED_BY_SYSTEM',
          data: { cancelledAt: new Date(), cancelReason: 'SIMULATOR_CLEANUP' },
          actorRole: 'DISPATCHER',
          actorId: userId,
          reason: 'SIMULATOR_CLEANUP',
        });
        if (res.ok) {
          cancelled++;
          if (t.driverId) {
            const released = await releaseDriverIfIdle({ prisma, redis, driverProfileId: t.driverId, finishedTripId: t.id });
            if (released) {
              const driver = await prisma.driverProfile.findUnique({ where: { id: t.driverId }, select: { userId: true } });
              if (driver) emitDriverStatus(driver.userId, 'ONLINE');
            }
          }
          emitTripStatus(t.id, 'CANCELLED_BY_SYSTEM', undefined, 'DISPATCHER');
        }
      }
      return reply.send({ cancelled });
    });

    fastify.post('/:id/sim-assign', { preHandler: [authenticate] }, async (request, reply) => {
      const { id } = request.params as { id: string };
      const { role, userId } = request.user as { role: string; userId: string };
      if (role !== 'ADMIN' && role !== 'DISPATCHER' && role !== 'DRIVER') {
        return reply.status(403).send({ error: 'FORBIDDEN', message: 'Simulator endpoints require ADMIN, DISPATCHER or DRIVER role' });
      }
      const trip = await prisma.trip.findUnique({ where: { id } });
      if (!trip) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Trip not found' });

      if (trip.status === 'REQUESTED') {
        const matching = await transitionTrip({
          prisma,
          tripId: id,
          from: ['REQUESTED'],
          to: 'MATCHING',
          actorRole: role,
          actorId: userId,
          reason: 'SIMULATOR_MATCHING_STARTED',
        });
        if (!matching.ok) return reply.status(409).send({ error: 'CANNOT_ASSIGN', message: 'Trip state changed concurrently' });
        emitTripStatus(id, 'MATCHING', undefined, role);
      } else if (trip.status !== 'MATCHING') {
        return reply.status(409).send({ error: 'CANNOT_ASSIGN', message: `Trip is ${trip.status}; terminal rides need a new request` });
      }

      // Find the driver profile of the requesting driver
      let driverProfileId: string;
      if (role === 'DRIVER') {
        const driverProfile = await prisma.driverProfile.findUnique({ where: { userId } });
        if (!driverProfile) return reply.status(404).send({ error: 'DRIVER_NOT_FOUND' });
        driverProfileId = driverProfile.id;
      } else {
        const body = (request.body || {}) as { driverProfileId?: string };
        if (!body.driverProfileId) return reply.status(400).send({ error: 'VALIDATION_ERROR', message: 'driverProfileId required' });
        driverProfileId = body.driverProfileId;
      }

      const result = await claimTripDriver({
        prisma,
        redis,
        tripId: id,
        driverProfileId,
        actorRole: role,
        actorId: userId,
        reason: 'SIMULATOR_ASSIGN',
      });
      if (!result.ok) {
        return reply.status(result.reason === 'DRIVER_BUSY' ? 422 : 409).send({
          error: result.reason === 'DRIVER_BUSY' ? 'DRIVER_UNAVAILABLE' : 'CANNOT_ASSIGN',
          message: result.reason === 'DRIVER_BUSY' ? 'Driver is busy or unavailable' : 'Trip state changed concurrently',
        });
      }

      const updated = await prisma.trip.findUnique({
        where: { id },
        include: {
          rider: { select: { fullName: true, phone: true } },
          driver: { include: { user: { select: { id: true, fullName: true, phone: true } } } },
        },
      });
      if (!updated) return reply.status(404).send({ error: 'NOT_FOUND' });

      emitTripStatus(id, 'MATCHED', updated.driver?.userId ? { driverId: updated.driver.userId } : undefined, role);
      if (updated.driver?.userId) {
        emitDriverStatus(updated.driver.userId, 'ON_TRIP');
        emitMatchFound(id, updated.riderId, updated.driver.userId);
      }
      return reply.send({ trip: redactStartPin(updated, { role, userId }), message: 'Driver assigned (simulator)' });
    });

    // POST /trips/:id/sim-advance — Simulator-only: advance to DRIVER_ARRIVING or ARRIVED
    // (never jump into IN_PROGRESS — PIN verification belongs to /start only).
    fastify.post('/:id/sim-advance', { preHandler: [authenticate, simulatorGuard] }, async (request, reply) => {
      const { id } = request.params as { id: string };
      const { role, userId } = request.user as { role: string; userId: string };
      const { status } = (request.body || {}) as { status?: string };
      const allowedTargets: Record<string, readonly string[]> = {
        DRIVER_ARRIVING: ['MATCHED'],
        ARRIVED: ['MATCHED', 'DRIVER_ARRIVING'],
      };
      if (!status || !(status in allowedTargets)) {
        return reply.status(400).send({ error: 'VALIDATION_ERROR', message: `Status must be one of: ${Object.keys(allowedTargets).join(', ')}` });
      }
      const trip = await prisma.trip.findUnique({ where: { id } });
      if (!trip) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Trip not found' });

      const allowedFrom = allowedTargets[status]!;
      if (!isValidTripTransition(trip.status, status)) {
        return reply.status(409).send({ error: 'INVALID_STATE', message: `Trip is ${trip.status}, cannot advance to ${status}` });
      }
      const result = await transitionTrip({
        prisma,
        tripId: id,
        from: allowedFrom,
        to: status as TripStatus,
        data: status === 'ARRIVED' ? { driverArrivedAt: new Date() } : {},
        actorRole: role,
        actorId: userId,
        reason: 'SIMULATOR_ADVANCE',
      });
      if (!result.ok) return reply.status(409).send({ error: 'INVALID_STATE', message: 'Trip state changed concurrently' });

      const updated = await prisma.trip.findUnique({
        where: { id },
        include: {
          rider: { select: { fullName: true, phone: true } },
          driver: { include: { user: { select: { id: true, fullName: true, phone: true } } } },
        },
      });
      if (!updated) return reply.status(404).send({ error: 'NOT_FOUND' });

      emitTripStatus(id, status, undefined, role);
      return reply.send({ trip: redactStartPin(updated, { role, userId }) });
    });
  }
};
