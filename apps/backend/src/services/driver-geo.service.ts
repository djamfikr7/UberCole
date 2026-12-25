/**
 * Reconcile DriverProfile.status with the Redis GEO matching index.
 * On boot (and periodically), any ONLINE driver with a known last position
 * is seeded into `drivers:locations`; OFFLINE drivers are removed.
 *
 * Root cause: after an API restart or a cold-start driver whose GEO entry was
 * cleared by a 10s deferred-OFFLINE, DriverProfile.status can stay ONLINE with
 * ZCARD drivers:locations = 0. Matching then rejects every ride with
 * NO_DRIVER_FOUND even though a driver is online and near the pickup.
 */
import type { PrismaClient } from '@prisma/client';
import type Redis from 'ioredis';
import { logger } from '../utils/logger.js';

export async function reconcileDriverGeo(
  prisma: PrismaClient,
  redis: Redis,
): Promise<{ seeded: number; removed: number }> {
  const drivers = await prisma.driverProfile.findMany({
    select: { userId: true, status: true, currentLat: true, currentLng: true },
  });
  let seeded = 0;
  let removed = 0;
  for (const d of drivers) {
    if (d.status === 'ONLINE' && d.currentLat != null && d.currentLng != null) {
      await redis.geoadd('drivers:locations', d.currentLng, d.currentLat, d.userId);
      seeded++;
    } else if (d.status !== 'ONLINE') {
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
