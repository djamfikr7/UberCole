/**
 * stale-state.worker.ts — stale-state reaper (audit 2026-09-16 F2, 2026-12-25 F09).
 *
 * No sweeper existed, so abandoned demos/E2E runs haunted the platform
 * forever (an 11-day-old MATCHED trip counted as "active" in 3 consoles).
 * Runs every 10 min: terminal-izes abandoned rows with an explicit reason.
 *
 * - Trips: non-terminal, non-SCHEDULED, `updatedAt` older than 24h →
 *   CANCELLED_BY_SYSTEM (`STALE_AUTO_CANCEL`) via atomic transitionTrip CAS,
 *   with TripEvent audit row + canonical emitTripStatus. SCHEDULED trips are
 *   only reaped once their pickup window has passed.
 * - Deliveries: unassigned REQUESTED older than 24h, or ASSIGNED older than
 *   24h → CANCELLED (abandoned 74h ASSIGNED deliveries must not linger).
 * - Fleet vehicles: IN_USE with no ACTIVE FleetRide → AVAILABLE (dangling
 *   lock left by a failed/402 unlock settlement).
 */
import type { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger.js';
import { STALE_ACTIVE_AFTER_MS, isTripActiveStatus } from '../services/trip-status.js';
import { releaseDriverIfIdle, transitionTrip } from '../services/trip-state-machine.js';
import { emitDriverStatus, emitTripStatus } from '../realtime/socket.handlers.js';
import { removeDemand } from '../services/surge.service.js';

export const STALE_CANCEL_REASON = 'STALE_AUTO_CANCEL';
export const REAP_INTERVAL_MS = 10 * 60 * 1000;

interface TripRow {
  status: string;
  updatedAt: Date;
  scheduledFor?: Date | null;
}

export function isStaleTrip(trip: TripRow, nowMs: number): boolean {
  if (!isTripActiveStatus(trip.status)) return false;
  if (trip.status === 'SCHEDULED') {
    // SCHEDULED is live until its pickup window passes.
    return trip.scheduledFor != null && trip.scheduledFor.getTime() <= nowMs;
  }
  return nowMs - trip.updatedAt.getTime() >= STALE_ACTIVE_AFTER_MS;
}

interface DeliveryRow {
  status: string;
  createdAt: Date;
}

export function isStaleDelivery(delivery: DeliveryRow, nowMs: number): boolean {
  if (delivery.status !== 'REQUESTED' && delivery.status !== 'ASSIGNED') return false;
  return nowMs - delivery.createdAt.getTime() >= STALE_ACTIVE_AFTER_MS;
}

export async function reapStaleState(
  prisma: PrismaClient,
  redis?: import('ioredis').default,
): Promise<{ trips: number; deliveries: number; fleet: number }> {
  const now = new Date();
  // Concrete trips: fetch candidates, predicate decides (keeps the logic
  // identical to the unit-tested pure functions above).
  const candidates = await prisma.trip.findMany({
    where: { status: { in: ['REQUESTED', 'MATCHING', 'SCHEDULED', 'MATCHED', 'DRIVER_ARRIVING', 'ARRIVED', 'IN_PROGRESS'] } },
    select: { id: true, status: true, updatedAt: true, scheduledFor: true, driverId: true },
  });
  const staleTrips = candidates.filter((t) =>
    isStaleTrip({ status: t.status, updatedAt: t.updatedAt, scheduledFor: t.scheduledFor }, now.getTime()),
  );
  let trips = 0;
  for (const t of staleTrips) {
    // CAS on the exact current status: a trip that advanced between findMany
    // and transitionTrip is skipped rather than erroneously cancelled.
    const res = await transitionTrip({
      prisma,
      tripId: t.id,
      from: [t.status],
      to: 'CANCELLED_BY_SYSTEM',
      data: { cancelledAt: now, cancelReason: STALE_CANCEL_REASON },
      actorRole: 'SYSTEM',
      reason: STALE_CANCEL_REASON,
    });
    if (!res.ok) continue;
    trips++;
    emitTripStatus(t.id, 'CANCELLED_BY_SYSTEM', { cancelReason: STALE_CANCEL_REASON }, 'SYSTEM');
    if (t.driverId) {
      const released = await releaseDriverIfIdle({ prisma, driverProfileId: t.driverId, finishedTripId: t.id, ...(redis ? { redis } : {}) });
      if (released) {
        const driver = await prisma.driverProfile.findUnique({ where: { id: t.driverId }, select: { userId: true } });
        if (driver) emitDriverStatus(driver.userId, 'ONLINE');
      }
    }
    if (t.status === 'MATCHING' && redis) {
      void removeDemand(redis, t.id);
    }
  }
  const deliveryCandidates = await prisma.delivery.findMany({
    where: { status: { in: ['REQUESTED', 'ASSIGNED'] }, createdAt: { lt: new Date(now.getTime() - STALE_ACTIVE_AFTER_MS) } },
    select: { id: true, status: true, createdAt: true, merchantOrderId: true },
  });
  const staleDeliveries = deliveryCandidates.filter((d) => isStaleDelivery(d, now.getTime()));
  let deliveries = 0;
  if (staleDeliveries.length > 0) {
    const cancelled = await prisma.delivery.updateMany({
      where: { id: { in: staleDeliveries.map((d) => d.id) }, status: { in: ['REQUESTED', 'ASSIGNED'] } },
      data: { status: 'CANCELLED' },
    });
    deliveries = cancelled.count;
    // Keep merchant orders in sync with their cancelled delivery so they do
    // not linger open forever (audit 2026-12-26 V-04).
    const orderIds = staleDeliveries
      .map((d) => d.merchantOrderId)
      .filter((v): v is string => typeof v === 'string');
    if (orderIds.length > 0) {
      await prisma.merchantOrder.updateMany({
        where: { id: { in: orderIds }, status: { in: ['CREATED', 'CONFIRMED', 'READY'] } },
        data: { status: 'CANCELLED' },
      });
    }
  }
  // Free fleet vehicles stuck IN_USE without an active ride.
  const fleet = (await prisma.fleetVehicle.updateMany({
    where: { status: 'IN_USE', rides: { none: { status: 'ACTIVE' } } },
    data: { status: 'AVAILABLE' },
  })).count;
  if (trips > 0 || deliveries > 0 || fleet > 0) {
    logger.info({ trips, deliveries, fleet }, 'Stale-state reaper swept rows');
  }
  return { trips, deliveries, fleet };
}

export function startStaleStateWorker(prisma: PrismaClient, redis?: import('ioredis').default): NodeJS.Timeout {
  const run = () => {
    reapStaleState(prisma, redis).catch((err) => logger.error({ err }, 'Stale-state reaper failed'));
  };
  void run();
  return setInterval(run, REAP_INTERVAL_MS);
}
