/**
 * driver-status.service.ts — Unified driver availability transitions (audit 2026-12-25 S08).
 *
 * Single source of truth for DriverProfile.status ↔ Redis GEO index:
 *   - OFFLINE → ONLINE  : no active suspension, no active trip, ACTIVE vehicle
 *   - ONLINE  → OFFLINE : only when no active trip (no going offline mid-trip)
 *   - ON_TRIP → OFFLINE / ONLINE : only after the trip reaches a terminal state
 *
 * Every transition is a single conditional `updateMany` (race-safe against a
 * concurrent suspension or assignment), followed by the matching GEO mutation
 * (GEOADD on ONLINE, ZREM otherwise). Callers emit `driver:status` to
 * `role:DISPATCHER` on success and `driver:status:rejected` to the driver on failure.
 */

import type { Server as SocketIOServer } from 'socket.io';
import type { PrismaClient, DriverStatus } from '@prisma/client';
import type Redis from 'ioredis';
import { logger } from '../utils/logger.js';
import { ACTIVE_TRIP_STATUSES } from './offer.service.js';

export type DriverStatusValue = 'ONLINE' | 'OFFLINE' | 'ON_TRIP';

export const SUSPENDED_STATUSES = ['SUSPENDED_TEMPORARY', 'SUSPENDED_PERMANENT'] as const;

/** Allowed `from` statuses for each requested target status. */
const ALLOWED_FROM: Record<DriverStatusValue, readonly string[]> = {
  ONLINE: ['OFFLINE', 'ON_TRIP'],
  OFFLINE: ['ONLINE', 'ON_TRIP'],
  ON_TRIP: ['ONLINE'],
};

export type SetDriverStatusResult =
  | { ok: true; status: DriverStatusValue }
  | { ok: false; reason: 'DRIVER_SUSPENDED' | 'ACTIVE_TRIP' | 'INVALID_STATE' };

export interface SetDriverStatusParams {
  prisma: PrismaClient;
  redis: Redis;
  userId: string;
  status: DriverStatusValue;
  reason?: string;
}

let _io: SocketIOServer | null = null;

/**
 * Optionally bind the Socket.IO server so `setDriverStatus` emits
 * `driver:status` / `driver:status:rejected` automatically. REST routes can
 * also emit directly via the returned `io` if they hold their own reference.
 */
export function bindDriverStatusEmitter(io: SocketIOServer): void {
  _io = io;
}

/** Emit driver status to dispatchers and/or a rejection to the driver's room. */
export function emitDriverStatusChange(
  userId: string,
  status: DriverStatusValue,
  ok: boolean,
  reason?: string,
): void {
  if (ok) {
    _io?.to('role:DISPATCHER').emit('driver:status', { driverId: userId, status });
  } else {
    _io?.to(`user:${userId}`).emit('driver:status:rejected', { status, reason });
  }
}

export async function setDriverStatus({
  prisma,
  redis,
  userId,
  status,
  reason,
}: SetDriverStatusParams): Promise<SetDriverStatusResult> {
  const allowedFrom = ALLOWED_FROM[status];
  if (!allowedFrom) return { ok: false, reason: 'INVALID_STATE' };

  const profile = await prisma.driverProfile.findUnique({
    where: { userId },
    select: {
      id: true,
      status: true,
      currentLat: true,
      currentLng: true,
      suspensions: { where: { liftedAt: null }, take: 1, select: { id: true } },
    },
  });
  if (!profile) return { ok: false, reason: 'INVALID_STATE' };

  // Idempotent status sync: reconnect / foreground resume may re-emit the
  // status the DB already holds. That is a no-op, not INVALID_STATE (which
  // triggered a false "Account suspended" alert in the driver app).
  if (profile.status === status) {
    try {
      if (status === 'ONLINE' && profile.currentLat != null && profile.currentLng != null) {
        await redis.geoadd('drivers:locations', profile.currentLng, profile.currentLat, userId);
      } else {
        await redis.zrem('drivers:locations', userId);
      }
    } catch (err) {
      logger.warn({ err: (err as Error).message, userId, status }, 'Driver status GEO sync failed');
    }
    return { ok: true, status };
  }

  const suspended =
    profile.suspensions.length > 0 ||
    (SUSPENDED_STATUSES as readonly string[]).includes(profile.status);
  if (suspended) return { ok: false, reason: 'DRIVER_SUSPENDED' };

  // No driver may leave ONLINE/ON_TRIP while an active trip exists.
  if (status !== 'ON_TRIP') {
    const activeTrip = await prisma.trip.findFirst({
      where: { driverId: profile.id, status: { in: [...ACTIVE_TRIP_STATUSES] as any } },
      select: { id: true },
    });
    if (activeTrip) return { ok: false, reason: 'ACTIVE_TRIP' };
  }

  // Going ONLINE requires a verified ACTIVE vehicle and a known position.
  if (status === 'ONLINE') {
    const activeVehicle = await prisma.vehicle.findFirst({
      where: { driverId: profile.id, status: 'ACTIVE' },
      select: { id: true },
    });
    if (!activeVehicle) return { ok: false, reason: 'INVALID_STATE' };
    if (profile.currentLat == null || profile.currentLng == null) {
      return { ok: false, reason: 'INVALID_STATE' };
    }
  }

  // Race-safe conditional update: allowedFrom + not suspended (even if a
  // suspension landed between the pre-check and this write).
  const updated = await prisma.driverProfile.updateMany({
    where: {
      userId,
      status: { in: [...allowedFrom] as any },
      NOT: { status: { in: [...SUSPENDED_STATUSES] as any } },
    },
    data: { status: status as DriverStatus },
  });

  if (updated.count !== 1) {
    // Distinguish a race with a suspension vs. an invalid state transition.
    const latest = await prisma.driverProfile.findUnique({
      where: { userId },
      select: { status: true, suspensions: { where: { liftedAt: null }, take: 1, select: { id: true } } },
    });
    if (latest && (latest.suspensions.length > 0 || (SUSPENDED_STATUSES as readonly string[]).includes(latest.status))) {
      return { ok: false, reason: 'DRIVER_SUSPENDED' };
    }
    return { ok: false, reason: 'INVALID_STATE' };
  }

  // Atomic GEO sync: only ONLINE drivers with coordinates are matchable.
  try {
    if (status === 'ONLINE' && profile.currentLat != null && profile.currentLng != null) {
      await redis.geoadd('drivers:locations', profile.currentLng, profile.currentLat, userId);
    } else {
      await redis.zrem('drivers:locations', userId);
    }
  } catch (err) {
    logger.warn({ err: (err as Error).message, userId, status }, 'Driver status GEO sync failed');
  }

  logger.info({ userId, status, reason }, 'Driver status changed (unified service)');
  return { ok: true, status };
}

/**
 * Mark a driver ON_TRIP on assignment: remove from matching GEO immediately.
 * Defensive: silently ignores missing profiles / Redis errors.
 */
export async function markDriverOnTrip(
  prisma: PrismaClient,
  redis: Redis,
  driverProfileId: string,
): Promise<void> {
  try {
    await prisma.driverProfile.updateMany({
      where: { id: driverProfileId, status: { notIn: [...SUSPENDED_STATUSES] as any } },
      data: { status: 'ON_TRIP' as DriverStatus },
    });
    const driver = await prisma.driverProfile.findUnique({
      where: { id: driverProfileId },
      select: { userId: true },
    });
    if (driver) await redis.zrem('drivers:locations', driver.userId);
  } catch (err) {
    logger.warn({ err: (err as Error).message, driverProfileId }, 'markDriverOnTrip failed');
  }
}

/**
 * Mark a driver available again after their trip ends (terminal state).
 * Only transitions from ON_TRIP (or OFFLINE) when no other active trip exists.
 */
export async function markDriverTripEnded(
  prisma: PrismaClient,
  redis: Redis,
  driverProfileId: string,
): Promise<void> {
  try {
    const driver = await prisma.driverProfile.findUnique({
      where: { id: driverProfileId },
      select: { userId: true, status: true, currentLat: true, currentLng: true },
    });
    if (!driver) return;

    const activeTrip = await prisma.trip.findFirst({
      where: { driverId: driverProfileId, status: { in: [...ACTIVE_TRIP_STATUSES] as any } },
      select: { id: true },
    });
    if (activeTrip) {
      await redis.zrem('drivers:locations', driver.userId);
      return;
    }

    if (driver.status === 'ON_TRIP') {
      await prisma.driverProfile.updateMany({
        where: { id: driverProfileId, status: 'ON_TRIP' },
        data: { status: 'OFFLINE' as DriverStatus },
      });
    }
    await redis.zrem('drivers:locations', driver.userId);
  } catch (err) {
    logger.warn({ err: (err as Error).message, driverProfileId }, 'markDriverTripEnded failed');
  }
}
