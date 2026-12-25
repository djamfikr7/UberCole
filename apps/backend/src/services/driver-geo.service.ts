/**
 * Reconcile DriverProfile.status with the Redis GEO matching index.
 * On boot (and periodically), any ONLINE driver with a known last position
 * is seeded into `drivers:locations`; OFFLINE or busy drivers are removed.
 *
 * Root cause: after an API restart or a cold-start driver whose GEO entry was
 * cleared by a 10s deferred-OFFLINE, DriverProfile.status can stay ONLINE with
 * ZCARD drivers:locations = 0. Matching then rejects every ride with
 * NO_DRIVER_FOUND even though a driver is online and near the pickup.
 *
 * Audit 2026-12-25 S08: a driver with an active trip must never be in the
 * matching GEO index, even if their DB status is still ONLINE (e.g. legacy
 * dispatcher/direct assignment path).
 */
import type { PrismaClient } from '@prisma/client';
import type Redis from 'ioredis';
import { logger } from '../utils/logger.js';
import { ACTIVE_TRIP_STATUSES } from './offer.service.js';

export async function reconcileDriverGeo(
  prisma: PrismaClient,
  redis: Redis,
): Promise<{ seeded: number; removed: number }> {
  const drivers = await prisma.driverProfile.findMany({
    select: {
      id: true,
      userId: true,
      status: true,
      currentLat: true,
      currentLng: true,
      driverTrips: {
        where: { status: { in: [...ACTIVE_TRIP_STATUSES] as any } },
        select: { id: true },
        take: 1,
      },
    },
  });
  let seeded = 0;
  let removed = 0;
  for (const d of drivers) {
    const hasActiveTrip = d.driverTrips.length > 0;
    if (
      d.status === 'ONLINE' &&
      !hasActiveTrip &&
      d.currentLat != null &&
      d.currentLng != null
    ) {
      await redis.geoadd('drivers:locations', d.currentLng, d.currentLat, d.userId);
      seeded++;
    } else if (d.status !== 'ONLINE' || hasActiveTrip) {
      const n = await redis.zrem('drivers:locations', d.userId);
      if (n > 0) removed++;
    }
  }
  if (seeded > 0 || removed > 0) {
    logger.info({ seeded, removed }, 'Driver GEO reconciled with DB status');
  }
  return { seeded, removed };
}

export function startDriverGeoReconciler(prisma: PrismaClient, redis: Redis): NodeJS.Timeout {
  const tick = () => {
    void reconcileDriverGeo(prisma, redis).catch((err) => {
      logger.warn({ err: (err as Error).message }, 'Driver GEO reconciliation failed');
    });
  };
  tick();
  return setInterval(tick, 30_000);
}
