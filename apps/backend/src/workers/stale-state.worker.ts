/**
 * stale-state.worker.ts — stale-state reaper (audit 2026-09-16 F2).
 *
 * No sweeper existed, so abandoned demos/E2E runs haunted the platform
 * forever (an 11-day-old MATCHED trip counted as "active" in 3 consoles).
 * Runs every 10 min: terminal-izes abandoned rows with an explicit reason.
 *
 * - Trips: non-terminal, non-SCHEDULED, `requestedAt` older than 24h →
 *   CANCELLED_BY_SYSTEM (`STALE_AUTO_CANCEL`). SCHEDULED trips are only
 *   reaped once their pickup window has passed.
 * - Deliveries: unassigned REQUESTED older than 24h, or ASSIGNED older than
 *   24h → CANCELLED (abandoned 74h ASSIGNED deliveries must not linger).
 * - Fleet vehicles: IN_USE with no ACTIVE FleetRide → AVAILABLE (dangling
 *   lock left by a failed/402 unlock settlement).
 */
import type { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger.js';
import { STALE_ACTIVE_AFTER_MS, isTripActiveStatus } from '../services/trip-status.js';

export const STALE_CANCEL_REASON = 'STALE_AUTO_CANCEL';
export const REAP_INTERVAL_MS = 10 * 60 * 1000;

interface TripRow {
  status: string;
  requestedAt: Date;
  scheduledFor?: Date | null;
}

export function isStaleTrip(trip: TripRow, nowMs: number): boolean {
  if (!isTripActiveStatus(trip.status)) return false;
  if (trip.status === 'SCHEDULED') {
    // SCHEDULED is live until its pickup window passes.
    return trip.scheduledFor != null && trip.scheduledFor.getTime() <= nowMs;
  }
  return nowMs - trip.requestedAt.getTime() >= STALE_ACTIVE_AFTER_MS;
}

interface DeliveryRow {
  status: string;
  createdAt: Date;
}

export function isStaleDelivery(delivery: DeliveryRow, nowMs: number): boolean {
  if (delivery.status !== 'REQUESTED' && delivery.status !== 'ASSIGNED') return false;
  return nowMs - delivery.createdAt.getTime() >= STALE_ACTIVE_AFTER_MS;
}

export async function reapStaleState(prisma: PrismaClient): Promise<{ trips: number; deliveries: number; fleet: number }> {
  const now = new Date();
  // Concrete trips: fetch candidates, predicate decides (keeps the logic
  // identical to the unit-tested pure functions above).
  const candidates = await prisma.trip.findMany({
    where: { status: { in: ['REQUESTED', 'MATCHING', 'SCHEDULED', 'MATCHED', 'DRIVER_ARRIVING', 'ARRIVED', 'IN_PROGRESS'] } },
    select: { id: true, status: true, requestedAt: true, scheduledFor: true },
  });
  const staleIds = candidates
    .filter((t) => isStaleTrip({ status: t.status, requestedAt: t.requestedAt, scheduledFor: t.scheduledFor }, now.getTime()))
    .map((t) => t.id);
  let trips = 0;
  if (staleIds.length > 0) {
    const r = await prisma.trip.updateMany({
      where: { id: { in: staleIds } },
      data: { status: 'CANCELLED_BY_SYSTEM', cancelledAt: now, cancelReason: STALE_CANCEL_REASON },
    });
    trips = r.count;
  }
  const deliveryCandidates = await prisma.delivery.findMany({
    where: { status: { in: ['REQUESTED', 'ASSIGNED'] }, createdAt: { lt: new Date(now.getTime() - STALE_ACTIVE_AFTER_MS) } },
    select: { id: true, status: true, createdAt: true },
  });
  const staleDeliveryIds = deliveryCandidates
    .filter((d) => isStaleDelivery(d, now.getTime()))
    .map((d) => d.id);
  const deliveries = staleDeliveryIds.length > 0
    ? (await prisma.delivery.updateMany({
        where: { id: { in: staleDeliveryIds } },
        data: { status: 'CANCELLED' },
      })).count
    : 0;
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

export function startStaleStateWorker(prisma: PrismaClient): NodeJS.Timeout {
  const run = () => {
    reapStaleState(prisma).catch((err) => logger.error({ err }, 'Stale-state reaper failed'));
  };
  void run();
  return setInterval(run, REAP_INTERVAL_MS);
}
