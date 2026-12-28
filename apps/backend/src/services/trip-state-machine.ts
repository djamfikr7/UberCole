/** Canonical trip transitions and atomic ride/driver assignment helpers. */

import type { Prisma, PrismaClient, Trip, TripStatus } from '@prisma/client';
import type Redis from 'ioredis';
import { logger } from '../utils/logger.js';

export const VALID_TRIP_TRANSITIONS: Readonly<Record<TripStatus, readonly TripStatus[]>> = {
  REQUESTED: ['MATCHING', 'CANCELLED_BY_RIDER', 'CANCELLED_BY_SYSTEM'],
  SCHEDULED: ['MATCHING', 'CANCELLED_BY_RIDER', 'CANCELLED_BY_SYSTEM'],
  MATCHING: ['MATCHED', 'NO_DRIVER_FOUND', 'CANCELLED_BY_RIDER', 'CANCELLED_BY_SYSTEM'],
  MATCHED: ['DRIVER_ARRIVING', 'ARRIVED', 'CANCELLED_BY_RIDER', 'CANCELLED_BY_DRIVER', 'CANCELLED_BY_SYSTEM'],
  DRIVER_ARRIVING: ['ARRIVED', 'CANCELLED_BY_RIDER', 'CANCELLED_BY_DRIVER', 'CANCELLED_BY_SYSTEM'],
  // ARRIVED always has a timed exit (audit 2026-12-26 T-01): rider may cancel
  // after the no-show grace window, driver may report a no-show, and the
  // stale reaper can still clean up abandoned rows.
  ARRIVED: ['IN_PROGRESS', 'CANCELLED_BY_RIDER', 'CANCELLED_BY_SYSTEM'],
  IN_PROGRESS: ['COMPLETED', 'CANCELLED_BY_SYSTEM'],
  NO_DRIVER_FOUND: [],
  COMPLETED: [],
  CANCELLED_BY_RIDER: [],
  CANCELLED_BY_DRIVER: [],
  CANCELLED_BY_SYSTEM: [],
};

export const TERMINAL_TRIP_STATUSES: readonly TripStatus[] = [
  'COMPLETED',
  'CANCELLED_BY_RIDER',
  'CANCELLED_BY_DRIVER',
  'CANCELLED_BY_SYSTEM',
  'NO_DRIVER_FOUND',
];

export const DRIVER_ASSIGNED_TRIP_STATUSES: readonly TripStatus[] = [
  'MATCHED',
  'DRIVER_ARRIVING',
  'ARRIVED',
  'IN_PROGRESS',
];

export const REASSIGNABLE_TRIP_STATUSES: readonly TripStatus[] = ['MATCHED', 'DRIVER_ARRIVING', 'ARRIVED'];

export function isValidTripTransition(from: string, to: string): boolean {
  return VALID_TRIP_TRANSITIONS[from as TripStatus]?.includes(to as TripStatus) ?? false;
}

export function isTerminalTripStatus(status: string): boolean {
  return TERMINAL_TRIP_STATUSES.includes(status as TripStatus);
}

export interface TransitionTripParams {
  prisma: PrismaClient | Prisma.TransactionClient;
  tripId: string;
  from: readonly string[];
  to: TripStatus;
  data?: Record<string, unknown>;
  actorRole?: string;
  actorId?: string;
  reason?: string;
}

export type TransitionTripResult =
  | { ok: true; trip: Trip }
  | { ok: false; reason: 'NOT_FOUND' | 'INVALID_STATE' };

/** CAS status change + immutable TripEvent row in the same transaction. */
export async function transitionTrip(params: TransitionTripParams): Promise<TransitionTripResult> {
  const { prisma, tripId, from, to, data, actorRole, actorId, reason } = params;
  const allowedFrom = from.filter((status) => !isTerminalTripStatus(status));
  if (allowedFrom.length === 0 || !allowedFrom.every((status) => isValidTripTransition(status, to))) {
    return { ok: false, reason: 'INVALID_STATE' };
  }

  const run = async (tx: Prisma.TransactionClient): Promise<TransitionTripResult> => {
    const existing = await tx.trip.findUnique({ where: { id: tripId }, select: { status: true } });
    if (!existing) return { ok: false, reason: 'NOT_FOUND' };
    if (!allowedFrom.includes(existing.status) || !isValidTripTransition(existing.status, to)) {
      return { ok: false, reason: 'INVALID_STATE' };
    }

    const updated = await tx.trip.updateMany({
      where: { id: tripId, status: existing.status },
      data: { status: to, ...(data ?? {}) } as Prisma.TripUpdateManyMutationInput,
    });
    if (updated.count !== 1) return { ok: false, reason: 'INVALID_STATE' };

    const trip = await tx.trip.findUnique({ where: { id: tripId } });
    if (!trip) return { ok: false, reason: 'NOT_FOUND' };
    await tx.tripEvent.create({
      data: {
        tripId,
        fromStatus: existing.status,
        toStatus: to,
        actorRole,
        actorId,
        reason,
        createdAt: new Date(),
      },
    });
    return { ok: true, trip };
  };

  // Route calls own a PrismaClient transaction; callers already inside a
  // transaction reuse that client so all writes stay in the outer transaction.
  if (typeof (prisma as PrismaClient).$transaction === 'function') {
    return (prisma as PrismaClient).$transaction((tx) => run(tx));
  }
  return run(prisma as Prisma.TransactionClient);
}

export type ClaimTripDriverResult =
  | { ok: true; trip: Trip }
  | { ok: false; reason: 'DRIVER_BUSY' | 'INVALID_STATE' };

/** Atomically claim ON_TRIP and MATCHING→MATCHED so a driver gets one ride. */
export async function claimTripDriver(params: {
  prisma: PrismaClient;
  redis: Redis;
  tripId: string;
  driverProfileId: string;
  actorRole?: string;
  actorId?: string;
  reason?: string;
}): Promise<ClaimTripDriverResult> {
  try {
    const result = await params.prisma.$transaction(async (tx) => {
      const trip = await tx.trip.findUnique({ where: { id: params.tripId }, select: { status: true, driverId: true } });
      if (!trip || trip.status !== 'MATCHING' || trip.driverId != null || !isValidTripTransition('MATCHING', 'MATCHED')) {
        return { ok: false as const, reason: 'INVALID_STATE' as const };
      }
      const driver = await tx.driverProfile.findUnique({ where: { id: params.driverProfileId }, select: { userId: true } });
      if (!driver) return { ok: false as const, reason: 'DRIVER_BUSY' as const };

      const claimed = await tx.driverProfile.updateMany({
        where: {
          id: params.driverProfileId,
          status: 'ONLINE',
          suspensions: { none: { liftedAt: null } },
          driverTrips: { none: { status: { in: [...DRIVER_ASSIGNED_TRIP_STATUSES] } } },
        },
        data: { status: 'ON_TRIP' },
      });
      if (claimed.count !== 1) return { ok: false as const, reason: 'DRIVER_BUSY' as const };

      const transition = await transitionTrip({
        prisma: tx,
        tripId: params.tripId,
        from: ['MATCHING'],
        to: 'MATCHED',
        data: { driverId: params.driverProfileId, matchedAt: new Date() },
        actorRole: params.actorRole ?? 'SYSTEM',
        actorId: params.actorId,
        reason: params.reason ?? 'DRIVER_ACCEPTED_OFFER',
      });
      if (!transition.ok) throw new Error('TRIP_CLAIM_LOST');
      return { ok: true as const, trip: transition.trip, driverUserId: driver.userId };
    });

    if (!result.ok) return result;
    try {
      await params.redis.zrem('drivers:locations', result.driverUserId);
    } catch (err) {
      logger.warn({ err: (err as Error).message, driverId: params.driverProfileId }, 'Driver GEO removal after trip claim failed');
    }
    return { ok: true, trip: result.trip };
  } catch (err) {
    if ((err as Error).message === 'TRIP_CLAIM_LOST') return { ok: false, reason: 'INVALID_STATE' };
    throw err;
  }
}

export type ReassignTripDriverResult =
  | { ok: true; trip: Trip; previousDriverId: string | null; previousDriverUserId: string | null; previousDriverReleased: boolean }
  | { ok: false; reason: 'DRIVER_BUSY' | 'INVALID_STATE' };

/** Explicit dispatcher override that reassigns an approaching trip. */
export async function reassignTripDriver(params: {
  prisma: PrismaClient;
  redis: Redis;
  tripId: string;
  driverProfileId: string;
  actorRole: string;
  actorId: string;
}): Promise<ReassignTripDriverResult> {
  if (params.actorRole !== 'ADMIN' && params.actorRole !== 'DISPATCHER') {
    return { ok: false, reason: 'INVALID_STATE' };
  }
  try {
    const result = await params.prisma.$transaction(async (tx) => {
      const trip = await tx.trip.findUnique({ where: { id: params.tripId }, select: { status: true, driverId: true } });
      if (!trip || !REASSIGNABLE_TRIP_STATUSES.includes(trip.status)) return { ok: false as const, reason: 'INVALID_STATE' as const };
      if (trip.driverId === params.driverProfileId) {
        const current = await tx.trip.findUnique({ where: { id: params.tripId } });
        return current
          ? { ok: true as const, trip: current, previousDriverId: trip.driverId, previousDriverUserId: null, previousDriverReleased: false }
          : { ok: false as const, reason: 'INVALID_STATE' as const };
      }

      const newDriver = await tx.driverProfile.findUnique({ where: { id: params.driverProfileId }, select: { userId: true } });
      if (!newDriver) return { ok: false as const, reason: 'DRIVER_BUSY' as const };
      const claimed = await tx.driverProfile.updateMany({
        where: {
          id: params.driverProfileId,
          status: 'ONLINE',
          suspensions: { none: { liftedAt: null } },
          driverTrips: { none: { id: { not: params.tripId }, status: { in: [...DRIVER_ASSIGNED_TRIP_STATUSES] } } },
        },
        data: { status: 'ON_TRIP' },
      });
      if (claimed.count !== 1) return { ok: false as const, reason: 'DRIVER_BUSY' as const };

      // Reassignment is a dispatcher-only exception: reset approach to MATCHED,
      // guarded by both the state and current owner so stale dispatch actions lose.
      const changed = await tx.trip.updateMany({
        where: { id: params.tripId, status: trip.status, driverId: trip.driverId },
        data: { status: 'MATCHED', driverId: params.driverProfileId, matchedAt: new Date() },
      });
      if (changed.count !== 1) throw new Error('TRIP_CLAIM_LOST');
      const updated = await tx.trip.findUnique({ where: { id: params.tripId } });
      if (!updated) throw new Error('TRIP_CLAIM_LOST');
      await tx.tripEvent.create({
        data: {
          tripId: params.tripId,
          fromStatus: trip.status,
          toStatus: 'MATCHED',
          actorRole: params.actorRole,
          actorId: params.actorId,
          reason: 'DISPATCH_REASSIGN',
          createdAt: new Date(),
        },
      });
      const previousDriver = trip.driverId
        ? await tx.driverProfile.findUnique({ where: { id: trip.driverId }, select: { userId: true } })
        : null;
      return {
        ok: true as const,
        trip: updated,
        previousDriverId: trip.driverId,
        previousDriverUserId: previousDriver?.userId ?? null,
        previousDriverReleased: false,
      };
    });

    if (result.ok) {
      try {
        await params.redis.zrem('drivers:locations', result.trip.driverId ?? '');
      } catch { /* DB status excludes matching even if GEO cleanup fails */ }
      let previousDriverReleased = false;
      if (result.previousDriverId) {
        previousDriverReleased = await releaseDriverIfIdle({ prisma: params.prisma, redis: params.redis, driverProfileId: result.previousDriverId, finishedTripId: params.tripId });
      }
      return { ...result, previousDriverReleased };
    }
    return result;
  } catch (err) {
    if ((err as Error).message === 'TRIP_CLAIM_LOST') return { ok: false, reason: 'INVALID_STATE' };
    throw err;
  }
}

/** Release ON_TRIP→ONLINE after terminal trip state, if no other ride remains. */
export async function releaseDriverIfIdle(params: {
  prisma: PrismaClient;
  redis?: Redis;
  driverProfileId: string;
  finishedTripId: string;
}): Promise<boolean> {
  const outcome = await params.prisma.$transaction(async (tx) => {
    const active = await tx.trip.findFirst({
      where: {
        driverId: params.driverProfileId,
        id: { not: params.finishedTripId },
        status: { in: [...DRIVER_ASSIGNED_TRIP_STATUSES] },
      },
      select: { id: true },
    });
    if (active) return null;
    const driver = await tx.driverProfile.findUnique({
      where: { id: params.driverProfileId },
      select: { userId: true, currentLat: true, currentLng: true },
    });
    if (!driver) return null;
    const changed = await tx.driverProfile.updateMany({
      where: { id: params.driverProfileId, status: 'ON_TRIP' },
      data: { status: 'ONLINE' },
    });
    return changed.count === 1 ? driver : null;
  });

  if (!outcome) return false;
  try {
    if (params.redis && outcome.currentLat != null && outcome.currentLng != null) {
      await params.redis.geoadd('drivers:locations', outcome.currentLng, outcome.currentLat, outcome.userId);
    }
  } catch (err) {
    logger.warn({ err: (err as Error).message, userId: outcome.userId }, 'Driver GEO add after trip release failed');
  }
  return true;
}
