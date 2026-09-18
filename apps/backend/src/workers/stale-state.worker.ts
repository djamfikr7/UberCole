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
 * - Deliveries: unassigned REQUESTED older than 24h → CANCELLED.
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
  if (delivery.status !== 'REQUESTED') return false;
  return nowMs - delivery.createdAt.getTime() >= STALE_ACTIVE_AFTER_MS;
}

export async function reapStaleState(prisma: PrismaClient): Promise<{ trips: number; deliveries: number }> {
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
  const deliveries = await prisma.delivery.updateMany({
    where: { status: 'REQUESTED', createdAt: { lt: new Date(now.getTime() - STALE_ACTIVE_AFTER_MS) } },
    data: { status: 'CANCELLED' },
  });
  if (trips > 0 || deliveries.count > 0) {
    logger.info({ trips, deliveries: deliveries.count }, 'Stale-state reaper swept rows');
  }
  return { trips, deliveries: deliveries.count };
}

export function startStaleStateWorker(prisma: PrismaClient): NodeJS.Timeout {
  const run = () => {
    reapStaleState(prisma).catch((err) => logger.error({ err }, 'Stale-state reaper failed'));
  };
  void run();
  return setInterval(run, REAP_INTERVAL_MS);
}
