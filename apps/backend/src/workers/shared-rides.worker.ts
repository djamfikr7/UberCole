/**
 * shared-rides.worker.ts — ADR-0018 scheduled-rides engine
 *
 * BullMQ repeatable job every 5 minutes:
 *  1. Materialization: ACTIVE RideTemplates whose next departure falls within
 *     the next 24 h get a concrete SharedRide (PUBLISHED) with the route's
 *     stops copied across. ONCE uses firstDepartureAt; DAILY/WEEKLY compute
 *     the next occurrence of departureTime. Idempotent per (template, time).
 *  2. Threshold: PUBLISHED rides departing within 2 h — below
 *     minSeatsToDepart → CANCELLED (THRESHOLD_NOT_MET) + notify; met →
 *     thresholdMet=true (confirmed departing).
 *  3. Cleanup: PUBLISHED rides past their departure → CANCELLED (STALE).
 */

import { Worker, Queue, Job } from 'bullmq';
import { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger.js';
import { notifyUser } from '../services/notification.service.js';

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
const redisUrl = new URL(REDIS_URL);
const BULLMQ_CONNECTION = {
  host: redisUrl.hostname || 'localhost',
  port: parseInt(redisUrl.port || '6379', 10),
  ...(redisUrl.password ? { password: redisUrl.password } : {}),
} as any;

const TICK_MS = 5 * 60 * 1000; // every 5 minutes
const MATERIALIZE_WINDOW_MS = 24 * 60 * 60 * 1000; // departures within 24 h
const THRESHOLD_WINDOW_MS = 2 * 60 * 60 * 1000; // T-2h

/** Next occurrence of "HH:MM" for ONCE/DAILY/WEEKLY templates. */
export function nextDeparture(
  frequency: string,
  departureTime: string,
  daysOfWeek: number[],
  firstDepartureAt: Date | null,
  from: Date,
): Date | null {
  if (frequency === 'ONCE') {
    return firstDepartureAt ?? from;
  }
  const [hh, mm] = departureTime.split(':').map((n) => parseInt(n, 10));
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;

  for (let dayOffset = 0; dayOffset < 8; dayOffset++) {
    const candidate = new Date(from);
    candidate.setDate(candidate.getDate() + dayOffset);
    candidate.setHours(hh, mm, 0, 0);
    if (candidate <= from) continue;
    if (frequency === 'DAILY') return candidate;
    // WEEKLY: match day-of-week list (0=Sunday)
    if (daysOfWeek.includes(candidate.getDay())) return candidate;
  }
  return null;
}

/**
 * Cancel a departure and cascade the cancellation to its live seat bookings,
 * notifying each affected rider (audit 2026-12-26 V-06: confirmed bookings
 * used to stay CONFIRMED on a cancelled departure).
 */
async function cancelDeparture(
  prisma: PrismaClient,
  rideId: string,
  reason: 'THRESHOLD_NOT_MET' | 'STALE',
): Promise<{ cancelled: boolean; bookings: number }> {
  const claimed = await prisma.sharedRide.updateMany({
    where: { id: rideId, status: { in: ['PUBLISHED', 'FULL', 'GATHERING'] } },
    data: { status: 'CANCELLED', cancellationReason: reason },
  });
  if (claimed.count !== 1) return { cancelled: false, bookings: 0 };
  const bookings = await prisma.seatBooking.findMany({
    where: { rideId, status: { in: ['CONFIRMED', 'PENDING_PAYMENT'] } },
    select: { id: true, riderId: true },
  });
  if (bookings.length > 0) {
    await prisma.seatBooking.updateMany({
      where: { id: { in: bookings.map((b) => b.id) }, status: { in: ['CONFIRMED', 'PENDING_PAYMENT'] } },
      data: { status: 'CANCELLED' },
    });
    for (const b of bookings) {
      void notifyUser(prisma, b.riderId, {
        type: 'TRIP_CANCELLED',
        title: 'Departure cancelled',
        body: reason === 'THRESHOLD_NOT_MET'
          ? 'Your shared ride was cancelled because the minimum number of seats was not reached.'
          : 'Your shared ride departure was cancelled.',
        data: { rideId, reason },
      });
    }
  }
  return { cancelled: true, bookings: bookings.length };
}

export function startSharedRidesWorker(prisma: PrismaClient) {
  const queue = new Queue('shared-rides', { connection: BULLMQ_CONNECTION });

  const worker = new Worker(
    'shared-rides',
    async (job: Job) => {
      if (job.name !== 'tick') return;
      const now = new Date();

      // ─── 1. Materialize upcoming departures ───
      const templates = await prisma.rideTemplate.findMany({
        where: { status: 'ACTIVE' },
        include: { route: { include: { stops: { orderBy: { sequence: 'asc' } } } } },
      });
      let created = 0;
      for (const t of templates) {
        if (t.validTo && t.validTo < now) continue;
        const departureAt = nextDeparture(
          t.frequency,
          t.departureTime,
          t.daysOfWeek,
          t.firstDepartureAt,
          now,
        );
        if (!departureAt) continue;
        if (departureAt.getTime() > now.getTime() + MATERIALIZE_WINDOW_MS) continue;

        // Idempotency: one ride per template per departure minute
        const minuteStart = new Date(departureAt);
        minuteStart.setSeconds(0, 0);
        const minuteEnd = new Date(minuteStart.getTime() + 60 * 1000);
        const existing = await prisma.sharedRide.findFirst({
          where: { templateId: t.id, departureAt: { gte: minuteStart, lt: minuteEnd } },
          select: { id: true },
        });
        if (existing) continue;

        await prisma.sharedRide.create({
          data: {
            templateId: t.id,
            driverId: t.driverId,
            vehicleId: t.vehicleId,
            routeId: t.routeId,
            mode: t.route.mode,
            departureAt,
            totalSeats: t.totalSeats,
            pricePerSeat: t.pricePerSeat,
            minSeatsToDepart: t.minSeatsToDepart,
            status: 'PUBLISHED',
            stops: {
              create: t.route.stops.map((s) => ({
                sequence: s.sequence,
                type: s.type,
                lat: s.lat,
                lng: s.lng,
                address: s.address,
              })),
            },
          },
        });
        created++;
      }

      // ─── 2. Threshold check for rides departing within 2 h ───
      const soonRides = await prisma.sharedRide.findMany({
        where: {
          status: 'PUBLISHED',
          departureAt: { lte: new Date(now.getTime() + THRESHOLD_WINDOW_MS) },
        },
      });
      let thresholdMet = 0;
      let cancelled = 0;
      let bookingsCancelled = 0;
      for (const ride of soonRides) {
        if (ride.bookedSeats >= ride.minSeatsToDepart) {
          if (!ride.thresholdMet) {
            await prisma.sharedRide.update({
              where: { id: ride.id },
              data: { thresholdMet: true },
            });
            thresholdMet++;
          }
        } else if (ride.mode !== 'GATHERING') {
          const outcome = await cancelDeparture(prisma, ride.id, 'THRESHOLD_NOT_MET');
          if (outcome.cancelled) cancelled++;
          bookingsCancelled += outcome.bookings;
        }
      }

      // ─── 3. Cleanup stale rides (departure passed, never departed) ───
      // FULL departures are included: they used to linger FULL forever.
      const staleRides = await prisma.sharedRide.findMany({
        where: { status: { in: ['PUBLISHED', 'FULL'] }, departureAt: { lt: now } },
        select: { id: true },
      });
      let staleCount = 0;
      for (const ride of staleRides) {
        const outcome = await cancelDeparture(prisma, ride.id, 'STALE');
        if (outcome.cancelled) staleCount++;
        bookingsCancelled += outcome.bookings;
      }

      if (created > 0 || thresholdMet > 0 || cancelled > 0 || staleCount > 0 || bookingsCancelled > 0) {
        logger.info(
          { created, thresholdMet, cancelled, stale: staleCount, bookingsCancelled },
          'SharedRides: tick processed',
        );
      }
    },
    { connection: BULLMQ_CONNECTION, concurrency: 1 },
  );

  worker.on('failed', (job, err) =>
    logger.error({ jobId: job?.id, err: (err as Error).message }, 'SharedRides tick failed'));

  // Repeatable tick every 5 minutes (unique key so restarts don't duplicate)
  void queue.upsertJobScheduler('shared-rides-tick', { every: TICK_MS }, { name: 'tick' });

  logger.info('✓ SharedRides materialization worker started (5-min tick)');
  return { worker, queue };
}
