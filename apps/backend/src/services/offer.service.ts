/**
 * offer.service.ts — Atomic single-winner trip offer acceptance (audit 2026-12-25 S05).
 *
 * An offer is a short-lived Redis token (`trip:offer:active:{tripId}:{driverUserId}`,
 * 30s TTL) issued by the matching worker BEFORE emitting `trip:offer`. Accepting
 * requires both a live token and a single conditional DB CAS on the trip row;
 * the token is then consumed atomically via Redis DEL so a duplicate/late accept
 * (socket + REST, or two concurrent workers) can never claim the trip twice.
 */

import type { PrismaClient, Trip } from '@prisma/client';
import type Redis from 'ioredis';
import { logger } from '../utils/logger.js';
import { claimTripDriver } from './trip-state-machine.js';

export const ACTIVE_TRIP_STATUSES = [
  'MATCHED',
  'DRIVER_ARRIVING',
  'ARRIVED',
  'IN_PROGRESS',
] as const;

export const OFFER_TTL_MS = 30_000;
export const offerActiveKey = (tripId: string, driverUserId: string): string =>
  `trip:offer:active:${tripId}:${driverUserId}`;

/** Issue a 30s ACTIVE offer token. Returns false if Redis refused. */
export async function issueOfferToken(
  redis: Redis,
  tripId: string,
  driverUserId: string,
): Promise<boolean> {
  try {
    const res = await redis.set(offerActiveKey(tripId, driverUserId), 'ACTIVE', 'PX', OFFER_TTL_MS);
    return res === 'OK';
  } catch (err) {
    logger.warn({ err: (err as Error).message, tripId, driverUserId }, 'Offer token issue failed');
    return false;
  }
}

/** Atomically verify and consume only the currently active candidate token. */
export async function claimOfferToken(
  redis: Redis,
  tripId: string,
  driverUserId: string,
): Promise<boolean> {
  try {
    const result = await redis.eval(
      "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) else return 0 end",
      1,
      offerActiveKey(tripId, driverUserId),
      'ACTIVE',
    );
    return Number(result) === 1;
  } catch (err) {
    logger.warn({ err: (err as Error).message, tripId, driverUserId }, 'Offer token claim failed');
    return false;
  }
}

/** Consume an offer token atomically (single winner). */
export async function consumeOfferToken(
  redis: Redis,
  tripId: string,
  driverUserId: string,
): Promise<boolean> {
  try {
    return (await redis.del(offerActiveKey(tripId, driverUserId))) > 0;
  } catch (err) {
    logger.warn({ err: (err as Error).message, tripId, driverUserId }, 'Offer token consume failed');
    return false;
  }
}

export interface AcceptTripOfferParams {
  prisma: PrismaClient;
  redis: Redis;
  tripId: string;
  driverUserId: string;
  driverProfileId: string;
}

export type AcceptTripOfferResult =
  | { ok: true; trip: Trip; alreadyAssigned: boolean }
  | { ok: false; reason: 'NO_ACTIVE_OFFER' | 'INVALID_STATE' | 'DRIVER_BUSY' };

/**
 * Accept a trip offer as a single winner.
 *
 * Checks: live ACTIVE offer token in Redis, driver free of other active trips,
 * profile ONLINE and not suspended, then ONE atomic conditional `updateMany`
 * on the trip (status MATCHING, driverId null). Consumes the token and removes
 * surge demand on success. Caller is responsible for realtime emits/notifications
 * and emitting lifecycle events for the committed assignment.
 */
export async function acceptTripOffer({
  prisma,
  redis,
  tripId,
  driverUserId,
  driverProfileId,
}: AcceptTripOfferParams): Promise<AcceptTripOfferResult> {
  // Socket, REST, and the matching worker may all observe the same accept.
  // Return the committed assignment idempotently before checking the one-shot
  // offer token so only the first caller needs to consume it.
  const alreadyAssignedTrip = await prisma.trip.findUnique({ where: { id: tripId } });
  if (alreadyAssignedTrip?.status === 'MATCHED' && alreadyAssignedTrip.driverId === driverProfileId) {
    return { ok: true, trip: alreadyAssignedTrip, alreadyAssigned: true };
  }

  // 1. Claim the exact live offer atomically. Decline and acceptance both use
  // this compare-and-delete, so one stale client cannot accept after decline.
  const tokenClaimed = await claimOfferToken(redis, tripId, driverUserId);
  if (!tokenClaimed) {
    const winner = await prisma.trip.findUnique({ where: { id: tripId } });
    if (winner?.status === 'MATCHED' && winner.driverId === driverProfileId) {
      return { ok: true, trip: winner, alreadyAssigned: true };
    }
    return { ok: false, reason: 'NO_ACTIVE_OFFER' };
  }

  // 2. Driver availability: no other active trip, ONLINE, not suspended.
  const profile = await prisma.driverProfile.findUnique({
    where: { id: driverProfileId },
    select: {
      id: true,
      userId: true,
      status: true,
      suspensions: { where: { liftedAt: null }, take: 1, select: { id: true } },
    },
  });
  if (
    !profile ||
    profile.userId !== driverUserId ||
    profile.status !== 'ONLINE' ||
    profile.suspensions.length > 0
  ) {
    return { ok: false, reason: 'DRIVER_BUSY' };
  }

  const busyTrip = await prisma.trip.findFirst({
    where: { driverId: driverProfileId, status: { in: [...ACTIVE_TRIP_STATUSES] as any } },
    select: { id: true },
  });
  if (busyTrip) return { ok: false, reason: 'DRIVER_BUSY' };

  // 3. Atomically claim the driver's availability and the trip transition.
  // The driver row prevents two separate matching jobs from assigning two
  // different trips to the same ONLINE profile at the same time.
  const assignment = await claimTripDriver({
    prisma,
    redis,
    tripId,
    driverProfileId,
    actorRole: 'DRIVER',
    actorId: driverUserId,
    reason: 'DRIVER_ACCEPTED_OFFER',
  });
  if (!assignment.ok) {
    const winner = await prisma.trip.findUnique({ where: { id: tripId } });
    if (winner?.status === 'MATCHED' && winner.driverId === driverProfileId) {
      return { ok: true, trip: winner, alreadyAssigned: true };
    }
    return { ok: false, reason: assignment.reason === 'DRIVER_BUSY' ? 'DRIVER_BUSY' : 'INVALID_STATE' };
  }

  // 4. Clean up surge demand; the offer token was claimed before the DB CAS.
  try {
    await redis.zrem('surge:demand', tripId);
  } catch (err) {
    logger.warn({ err: (err as Error).message, tripId }, 'Offer acceptance demand cleanup failed');
  }

  return { ok: true, trip: assignment.trip, alreadyAssigned: false };
}
