/**
 * negotiation.service.ts — inDrive-style fare bargaining (ADR-0017, CompetitiveFeatures §3)
 *
 * Flow: rider posts an offer → drivers accept (offered amount) or counter (own
 * price) within a 60 s window → rider picks a response → a Trip is created in
 * MATCHED state with the agreed amount (surge bypassed).
 *
 * All realtime fan-out goes through the Redis channel `negotiation:events`;
 * the negotiation worker's realtime bridge (negotiation.worker.ts) translates
 * those events into Socket.IO emits. REST handlers never touch Socket.IO.
 */

import type { PrismaClient, VehicleType, PaymentMethod } from '@prisma/client';
import type Redis from 'ioredis';
import {
  BusinessRuleError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../utils/app-error.js';
import { calculateFareEstimate, NEGOTIATION_FLOOR_FACTOR } from './pricing.service.js';

// ─── Constants ──────────────────────────────────────────────

/** How long an offer stays open for driver responses. */
export const NEGOTIATION_OFFER_TTL_MS = 60_000;
/** Max drivers offered a single negotiation (fan-out cap, not sequential). */
export const NEGOTIATION_MAX_DRIVERS_FANOUT = 10;
/** Progressive radius expansion for driver fan-out (mirrors matching worker). */
export const NEGOTIATION_SEARCH_RADII_KM = [5, 10, 20];
/** Redis pub/sub channel carrying negotiation events → Socket.IO bridge. */
export const NEGOTIATION_EVENTS_CHANNEL = 'negotiation:events';

/**
 * Redis set of driver userIds that received the fan-out for an offer
 * (RT-01). The fan-out job records them so `expireOffer` / `withdrawOffer`
 * can notify exactly those drivers instead of broadcasting to every driver
 * or (as before) emitting `negotiation:expired` to the rider's room only.
 */
export function offerTargetsKey(offerId: string): string {
  return `negotiation:offer:targets:${offerId}`;
}

/** Best-effort list of driver userIds that were offered this fare. */
async function collectOfferTargets(redis: Redis, offerId: string): Promise<string[]> {
  try {
    const members = await redis.smembers(offerTargetsKey(offerId));
    return Array.isArray(members) ? members : [];
  } catch {
    return [];
  }
}

// ─── Types ──────────────────────────────────────────────────

export interface NegotiationOfferInput {
  riderId: string;
  pickupLat: number;
  pickupLng: number;
  pickupAddress: string;
  destinationLat: number;
  destinationLng: number;
  destinationAddress: string;
  vehicleType: VehicleType;
  paymentMethod: PaymentMethod;
  offeredAmount: number;
}

export type NegotiationResponseType = 'ACCEPT' | 'COUNTER';

// ─── Offer creation ─────────────────────────────────────────

/**
 * Creates a rider fare offer. Enforces:
 *  - one active offer per rider at a time
 *  - offered amount >= floor (70% of algorithmic fare)
 * Caller (route) enqueues the BullMQ fan-out job after this returns.
 */
export async function createNegotiationOffer(
  prisma: PrismaClient,
  input: NegotiationOfferInput,
): Promise<{ offerId: string; floorAmount: number; algorithmicFare: number; expiresAt: Date }> {
  // One active offer per rider (prevents offer flooding)
  const activeOffer = await prisma.negotiationOffer.findFirst({
    where: { riderId: input.riderId, status: 'OPEN' },
    select: { id: true },
  });
  if (activeOffer) {
    throw new ConflictError(
      'You already have an active fare offer',
      'ACTIVE_OFFER_EXISTS',
    );
  }

  // Floor = 70% of algorithmic fare (surge-aware; new riders get surge-free floor)
  const riderTripCount = await prisma.trip.count({
    where: { riderId: input.riderId, status: 'COMPLETED' },
  });
  const { floorAmount, algorithmicFare } = await computeFloor(prisma, {
    ...input,
    riderTripCount,
  });

  if (input.offeredAmount < floorAmount) {
    throw new BusinessRuleError(
      `Offer is below the minimum fare for this route`,
      'OFFER_BELOW_FLOOR',
    );
  }

  const offer = await prisma.negotiationOffer.create({
    data: {
      riderId: input.riderId,
      pickupLat: input.pickupLat,
      pickupLng: input.pickupLng,
      pickupAddress: input.pickupAddress,
      destinationLat: input.destinationLat,
      destinationLng: input.destinationLng,
      destinationAddress: input.destinationAddress,
      vehicleType: input.vehicleType,
      paymentMethod: input.paymentMethod,
      offeredAmount: input.offeredAmount,
      floorAmount,
      status: 'OPEN',
      expiresAt: new Date(Date.now() + NEGOTIATION_OFFER_TTL_MS),
    },
    select: { id: true, expiresAt: true },
  });

  return { offerId: offer.id, floorAmount, algorithmicFare, expiresAt: offer.expiresAt };
}

// ─── Driver responses ───────────────────────────────────────

/**
 * Driver accepts (type ACCEPT → offered amount) or counters (type COUNTER →
 * own amount) an open offer. `driverId` is the DriverProfile id (same shape
 * as Trip.driverId). Publishes a `negotiation:events` payload so the realtime
 * bridge can notify the rider.
 */
export async function respondToOffer(
  prisma: PrismaClient,
  redis: Redis,
  params: {
    offerId: string;
    driverId: string;
    type: NegotiationResponseType;
    amount?: number;
  },
): Promise<{ responseId: string; type: NegotiationResponseType; amount: number; offerStatus: string }> {
  const { offerId, driverId, type } = params;

  const offer = await prisma.negotiationOffer.findUnique({
    where: { id: offerId },
    include: { responses: { where: { driverId } } },
  });
  if (!offer) {
    throw new NotFoundError('Fare offer', 'OFFER_NOT_FOUND');
  }
  assertOfferOpen(offer.status, offer.expiresAt);

  if (offer.responses.length > 0) {
    throw new ConflictError('You have already responded to this offer', 'ALREADY_RESPONDED');
  }

  // Driver eligibility: ONLINE with an ACTIVE vehicle of the offered type
  const driver = await prisma.driverProfile.findUnique({
    where: { id: driverId },
    select: {
      status: true,
      userId: true,
      activeVehicle: { select: { type: true, status: true } },
    },
  });
  if (!driver || driver.status !== 'ONLINE') {
    throw new BusinessRuleError('You must be online to respond to offers', 'DRIVER_NOT_ELIGIBLE');
  }
  if (!driver.activeVehicle || driver.activeVehicle.type !== offer.vehicleType || driver.activeVehicle.status !== 'ACTIVE') {
    throw new BusinessRuleError(
      `An active ${offer.vehicleType} vehicle is required for this offer`,
      'DRIVER_NOT_ELIGIBLE',
    );
  }

  // Counter offers may not go below the floor either
  const amount = type === 'ACCEPT' ? Number(offer.offeredAmount) : params.amount;
  if (typeof amount !== 'number' || amount <= 0) {
    throw new BusinessRuleError('A counter amount is required', 'VALIDATION_ERROR');
  }
  if (type === 'COUNTER' && amount < Number(offer.floorAmount)) {
    throw new BusinessRuleError(
      'Counter offer is below the minimum fare for this route',
      'OFFER_BELOW_FLOOR',
    );
  }

  const response = await prisma.negotiationResponse.create({
    data: {
      offerId,
      driverId,
      type,
      amount,
      status: 'PENDING',
    },
    select: { id: true },
  });

  await publishEvent(redis, {
    type: 'response',
    offerId,
    riderId: offer.riderId,
    response: {
      id: response.id,
      driverId,
      type,
      amount,
    },
  });

  return { responseId: response.id, type, amount, offerStatus: offer.status };
}

// ─── Rider picks a response → Trip creation ─────────────────

/**
 * Rider accepts a driver response → creates a Trip in MATCHED state with the
 * agreed amount as fareEstimate/fareFinal and surge bypassed (surgeMultiplier
 * 1.0, no surgeFare). The offer is closed; the winning response is CHOSEN and
 * all other pending responses are DECLINED.
 */
export async function acceptOfferResponse(
  prisma: PrismaClient,
  redis: Redis,
  params: { offerId: string; riderId: string; responseId: string },
): Promise<{ tripId: string; agreedAmount: number; driverUserId: string }> {
  const { offerId, riderId, responseId } = params;

  const offer = await prisma.negotiationOffer.findUnique({
    where: { id: offerId },
    include: { responses: true },
  });
  if (!offer) {
    throw new NotFoundError('Fare offer', 'OFFER_NOT_FOUND');
  }
  if (offer.riderId !== riderId) {
    throw new ForbiddenError('This offer belongs to another rider');
  }
  assertOfferOpen(offer.status, offer.expiresAt);

  const response = offer.responses.find((r) => r.id === responseId);
  if (!response || response.status !== 'PENDING') {
    throw new ConflictError('This driver response is no longer available', 'RESPONSE_NOT_AVAILABLE');
  }

  // Driver must still be eligible (online with an active vehicle)
  const driver = await prisma.driverProfile.findUnique({
    where: { id: response.driverId },
    select: { userId: true, status: true, activeVehicle: { select: { status: true } } },
  });
  if (!driver || driver.status !== 'ONLINE' || !driver.activeVehicle || driver.activeVehicle.status !== 'ACTIVE') {
    throw new BusinessRuleError('The driver is no longer available', 'DRIVER_UNAVAILABLE');
  }

  // Algorithmic breakdown for the receipt — the agreed amount is authoritative
  const fare = await calculateFareEstimate(prisma, {
    pickupLat: offer.pickupLat,
    pickupLng: offer.pickupLng,
    destinationLat: offer.destinationLat,
    destinationLng: offer.destinationLng,
    vehicleType: offer.vehicleType,
    redis: null,
  });
  const agreedAmount = Number(response.amount);

  const tripId = await prisma.$transaction(async (tx) => {
    // Create trip directly in MATCHED state (negotiation replaces matching)
    const trip = await tx.trip.create({
      data: {
        riderId: offer.riderId,
        driverId: response.driverId,
        pickupLat: offer.pickupLat,
        pickupLng: offer.pickupLng,
        pickupAddress: offer.pickupAddress,
        destinationLat: offer.destinationLat,
        destinationLng: offer.destinationLng,
        destinationAddress: offer.destinationAddress,
        vehicleType: offer.vehicleType,
        paymentMethod: offer.paymentMethod,
        distanceMeters: fare.distanceMeters,
        estimatedDurationSec: fare.estimatedDurationSec,
        fareEstimate: agreedAmount,
        fareFinal: agreedAmount,
        baseFare: fare.baseFare,
        distanceFare: fare.distanceFare,
        timeFare: fare.timeFare,
        surgeFare: 0,
        surgeMultiplier: 1.0,
        negotiationOfferId: offer.id,
        status: 'MATCHED',
        matchedAt: new Date(),
      },
      select: { id: true },
    });

    // Close the offer and mark the winning response
    await tx.negotiationOffer.update({
      where: { id: offer.id },
      data: {
        status: 'ACCEPTED',
        acceptedResponseId: response.id,
        tripId: trip.id,
      },
    });
    await tx.negotiationResponse.update({
      where: { id: response.id },
      data: { status: 'CHOSEN' },
    });
    await tx.negotiationResponse.updateMany({
      where: { offerId: offer.id, id: { not: response.id }, status: 'PENDING' },
      data: { status: 'DECLINED' },
    });

    return trip.id;
  });

  await publishEvent(redis, {
    type: 'accepted',
    offerId,
    tripId,
    riderId: offer.riderId,
    driverUserId: driver.userId,
    agreedAmount,
  });

  return { tripId, agreedAmount, driverUserId: driver.userId };
}

// ─── Withdraw / expiry ──────────────────────────────────────

/** Rider withdraws an open offer; pending responses are declined. */
export async function withdrawOffer(
  prisma: PrismaClient,
  redis: Redis,
  params: { offerId: string; riderId: string },
): Promise<void> {
  const { offerId, riderId } = params;
  const offer = await prisma.negotiationOffer.findUnique({
    where: { id: offerId },
    select: { id: true, riderId: true, status: true },
  });
  if (!offer) {
    throw new NotFoundError('Fare offer', 'OFFER_NOT_FOUND');
  }
  if (offer.riderId !== riderId) {
    throw new ForbiddenError('This offer belongs to another rider');
  }
  if (offer.status !== 'OPEN') {
    throw new ConflictError('This offer is no longer open', 'OFFER_CLOSED');
  }

  await prisma.$transaction([
    prisma.negotiationOffer.update({
      where: { id: offerId },
      data: { status: 'WITHDRAWN' },
    }),
    prisma.negotiationResponse.updateMany({
      where: { offerId, status: 'PENDING' },
      data: { status: 'DECLINED' },
    }),
  ]);

  const driverUserIds = await collectOfferTargets(redis, offerId);
  await publishEvent(redis, { type: 'withdrawn', offerId, riderId, driverUserIds });
  try {
    await redis.del(offerTargetsKey(offerId));
  } catch {
    /* best-effort cleanup (key also carries a TTL) */
  }
}

/**
 * Expires an offer (called by the BullMQ delayed expiry job). Guarded with
 * updateMany on status OPEN so a concurrent accept can't be overwritten.
 */
export async function expireOffer(
  prisma: PrismaClient,
  redis: Redis,
  offerId: string,
): Promise<boolean> {
  const offer = await prisma.negotiationOffer.findUnique({
    where: { id: offerId },
    select: { id: true, riderId: true, status: true },
  });
  if (!offer || offer.status !== 'OPEN') return false;

  const result = await prisma.$transaction([
    prisma.negotiationOffer.updateMany({
      where: { id: offerId, status: 'OPEN' },
      data: { status: 'EXPIRED' },
    }),
    prisma.negotiationResponse.updateMany({
      where: { offerId, status: 'PENDING' },
      data: { status: 'EXPIRED' },
    }),
  ]);

  const expired = result[0].count > 0;
  if (expired) {
    const driverUserIds = await collectOfferTargets(redis, offerId);
    await publishEvent(redis, { type: 'expired', offerId, riderId: offer.riderId, driverUserIds });
    try {
      await redis.del(offerTargetsKey(offerId));
    } catch {
      /* best-effort cleanup (key also carries a TTL) */
    }
  }
  return expired;
}

// ─── Helpers ────────────────────────────────────────────────

/** Floor for a route = 70% of the algorithmic fare (surge-aware). */
export async function computeFloor(
  prisma: PrismaClient,
  input: {
    pickupLat: number;
    pickupLng: number;
    destinationLat: number;
    destinationLng: number;
    vehicleType: VehicleType;
    riderTripCount?: number;
  },
): Promise<{ floorAmount: number; algorithmicFare: number }> {
  const fare = await calculateFareEstimate(prisma, {
    pickupLat: input.pickupLat,
    pickupLng: input.pickupLng,
    destinationLat: input.destinationLat,
    destinationLng: input.destinationLng,
    vehicleType: input.vehicleType,
    riderTripCount: input.riderTripCount ?? 0,
  });
  return {
    floorAmount: round2(fare.fareEstimate * NEGOTIATION_FLOOR_FACTOR),
    algorithmicFare: fare.fareEstimate,
  };
}

function assertOfferOpen(status: string, expiresAt: Date): void {
  if (status !== 'OPEN') {
    throw new ConflictError('This offer is no longer open', 'OFFER_CLOSED');
  }
  if (Date.now() > expiresAt.getTime()) {
    throw new ConflictError('This offer has expired', 'OFFER_EXPIRED');
  }
}

type NegotiationEvent =
  | { type: 'response'; offerId: string; riderId: string; response: { id: string; driverId: string; type: string; amount: number } }
  | { type: 'accepted'; offerId: string; tripId: string; riderId: string; driverUserId: string; agreedAmount: number }
  | { type: 'expired'; offerId: string; riderId: string; driverUserIds?: string[] }
  | { type: 'withdrawn'; offerId: string; riderId: string; driverUserIds?: string[] };

async function publishEvent(redis: Redis, event: NegotiationEvent): Promise<void> {
  await redis.publish(NEGOTIATION_EVENTS_CHANNEL, JSON.stringify(event));
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
