/**
 * UberCole Matching Worker — BullMQ worker that finds drivers for trips
 * 
 * Algorithm (simplified MVP):
 * 1. Get trip from queue
 * 2. Query Redis GEO set for drivers within 5km of pickup
 * 3. Filter by vehicle class + driver status = ONLINE
 * 4. Offer to closest driver via Socket.IO
 * 5. Wait 30s for accept
 * 6. If no accept, try next closest driver
 * 7. After 5 attempts → NO_DRIVER_FOUND
 */

import { Worker, Job } from 'bullmq';
import Redis from 'ioredis';
import { PrismaClient } from '@prisma/client';
import { Server as SocketIOServer } from 'socket.io';
import { logger } from '../utils/logger.js';
import { notifyUser } from '../services/notification.service.js';
import { removeDemand, registerDemand } from '../services/surge.service.js';

const MAX_DRIVER_ATTEMPTS = 5;
const OFFER_TIMEOUT_MS = 30_000;
// Multi-zone radius fallback: expand search progressively before giving up.
const SEARCH_RADII_KM = [5, 10, 20];

// Parse Redis URL for BullMQ connection
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
const redisUrl = new URL(REDIS_URL);
const BULLMQ_CONNECTION = {
  host: redisUrl.hostname || 'localhost',
  port: parseInt(redisUrl.port || '6379', 10),
  ...(redisUrl.password ? { password: redisUrl.password } : {}),
} as any;

export function startMatchingWorker(io: SocketIOServer, prisma: PrismaClient, redis: Redis) {
  const worker = new Worker(
    'matching',
    async (job: Job) => {
      const data = job.data as { tripId: string; pickupLat: number; pickupLng: number; vehicleType: string };
      const { tripId, pickupLat, pickupLng, vehicleType } = data;
      logger.info({ tripId, pickupLat, pickupLng, vehicleType }, 'Matching: processing trip');

      // Scheduled-ride due gate: delayed jobs fire at pickup−15min.
      const dueTrip = await prisma.trip.findUnique({ where: { id: tripId }, select: { status: true, riderId: true, pickupLat: true, pickupLng: true } });
      if (!dueTrip || (dueTrip.status !== 'SCHEDULED' && dueTrip.status !== 'MATCHING')) {
        logger.info({ tripId, status: dueTrip?.status ?? 'MISSING' }, 'Matching: trip no longer matchable, skipping');
        return;
      }
      if (dueTrip.status === 'SCHEDULED') {
        const flipped = await prisma.trip.updateMany({ where: { id: tripId, status: 'SCHEDULED' }, data: { status: 'MATCHING' } });
        if (flipped.count === 0) {
          logger.info({ tripId }, 'Matching: trip flip race lost, skipping');
          return;
        }
        void registerDemand(redis, tripId, dueTrip.pickupLat, dueTrip.pickupLng);
        io.to(`user:${dueTrip.riderId}`).emit('trip:status', { tripId, status: 'MATCHING' });
        void notifyUser(prisma, dueTrip.riderId, {
          type: 'RIDE_MATCHING_STARTED',
          title: 'Finding your driver',
          body: 'Your scheduled ride is now being matched',
          data: { tripId },
        }).catch((err) => {
          logger.warn({ err, tripId }, 'RIDE_MATCHING_STARTED notification failed');
        });
      }

      // Multi-zone radius fallback: try progressively larger radii (5 → 10 → 20 km)
      let eligibleDrivers: { userId: string; id: string }[] = [];

      for (const radiusKm of SEARCH_RADII_KM) {
        try {
          const nearbyDriverIds = await redis.georadius(
            'drivers:locations',
            pickupLng,
            pickupLat,
            radiusKm,
            'km',
            'WITHCOORD',
            'ASC'
          ) as string[][];

          logger.info({ tripId, radiusKm, raw: nearbyDriverIds?.length ?? 'null' }, 'Matching: GEO query result');

          if (!nearbyDriverIds || nearbyDriverIds.length === 0) {
            logger.info({ tripId, radiusKm }, 'Matching: no drivers in radius');
            continue;
          }

          const candidateDriverIds = nearbyDriverIds
            .map(r => r[0])
            .filter((x): x is string => x != null);

          logger.info({ tripId, radiusKm, candidates: candidateDriverIds }, 'Matching: candidate driver IDs');

          eligibleDrivers = await prisma.driverProfile.findMany({
            where: {
              userId: { in: candidateDriverIds },
              status: 'ONLINE',
              activeVehicle: { type: vehicleType as any, status: 'ACTIVE' },
            },
            select: { userId: true, id: true },
            take: MAX_DRIVER_ATTEMPTS,
          });

          logger.info({ tripId, radiusKm, eligible: eligibleDrivers.length, details: eligibleDrivers }, 'Matching: Prisma eligible drivers');

          if (eligibleDrivers.length > 0) {
            logger.info({ tripId, radiusKm, count: eligibleDrivers.length }, 'Matching: found eligible drivers');
            break;
          }
          logger.info({ tripId, radiusKm }, 'Matching: drivers in radius but none eligible, expanding');
        } catch (err) {
          logger.error({ tripId, radiusKm, err: (err as Error).message }, 'Matching: error in radius loop');
        }
      }

      if (eligibleDrivers.length === 0) {
        // Determine the specific reason: were there drivers nearby but with wrong vehicle?
        let reason = 'No drivers available';
        for (const radiusKm of SEARCH_RADII_KM) {
          let nearbyDriverIds: string[] = [];
          try {
            nearbyDriverIds = await redis.georadius(
              'drivers:locations', pickupLng, pickupLat, radiusKm, 'km', 'ASC'
            ) as string[];
          } catch (err) {
            logger.error({ tripId, radiusKm, err: (err as Error).message }, 'Matching: GEO reason query failed');
            continue;
          }
          if (nearbyDriverIds && nearbyDriverIds.length > 0) {
            // Drivers exist nearby but none matched the vehicle filter
            reason = `No drivers with ${vehicleType} vehicle nearby (${nearbyDriverIds.length} drivers in ${radiusKm}km, wrong vehicle type)`;
            break;
          }
        }
        logger.info({ tripId, reason }, 'Matching: no eligible drivers after all radii');
        await markNoDriverFound(prisma, io, redis, tripId, reason);
        return;
      }

      // Fetch trip details once so the offer payload can show the driver real info
      const tripDetails = await prisma.trip.findUnique({
        where: { id: tripId },
        select: {
          fareEstimate: true,
          distanceMeters: true,
          pickupAddress: true,
          pickupLat: true,
          pickupLng: true,
          destinationAddress: true,
          destinationLat: true,
          destinationLng: true,
          vehicleType: true,
          paymentMethod: true,
        },
      });

      // Try each driver sequentially
      for (const driver of eligibleDrivers) {
        const accepted = await offerTripToDriver(io, redis, tripId, driver.userId, OFFER_TIMEOUT_MS, tripDetails);
        if (accepted) {
          // Atomic conditional update: only the first accept can claim a
          // still-MATCHING trip, so a second concurrent accept cannot overwrite
          // an already matched trip.
          const assignment = await prisma.trip.updateMany({
            where: { id: tripId, status: 'MATCHING' },
            data: { status: 'MATCHED', driverId: driver.id, matchedAt: new Date() },
          });
          if (assignment.count !== 1) {
            logger.info({ tripId, driverId: driver.userId }, 'Matching: assignment lost race, skipping emit');
            return;
          }

          // Remove from surge demand set
          void removeDemand(redis, tripId);

          const trip = await prisma.trip.findUnique({ where: { id: tripId }, select: { riderId: true, pickupAddress: true } });
          if (trip) {
            io.to(`user:${trip.riderId}`).to(`trip:${tripId}`).emit('match:found', { tripId, driverId: driver.userId });
            // Persistent notification to rider
            void notifyUser(prisma, trip.riderId, {
              type: 'RIDE_MATCHED',
              title: 'Driver found!',
              body: `A driver is on the way to ${trip.pickupAddress}`,
              data: { tripId, driverId: driver.userId },
            }).catch((err) => {
              logger.warn({ err, userId: trip.riderId, tripId }, 'RIDE_MATCHED notification failed');
            });
            // Persistent notification to driver
            void notifyUser(prisma, driver.userId, {
              type: 'TRIP_ASSIGNED',
              title: 'New trip assigned',
              body: `Pickup: ${trip.pickupAddress}`,
              data: { tripId },
            }).catch((err) => {
              logger.warn({ err, userId: driver.userId, tripId }, 'TRIP_ASSIGNED notification failed');
            });
          }

          logger.info({ tripId, driverId: driver.userId }, 'Matching: trip matched!');
          return;
        }
      }

      // All drivers declined or timed out
      logger.info({ tripId, attempts: eligibleDrivers.length }, 'Matching: no driver accepted');
      await markNoDriverFound(prisma, io, redis, tripId, 'All drivers declined or timed out');
    },
    { connection: BULLMQ_CONNECTION, concurrency: 8 }
  );

  worker.on('completed', (job) => logger.info({ jobId: job?.id }, 'Matching job completed'));
  worker.on('failed', (job, err) => logger.error({ jobId: job?.id, err: (err as Error).message }, 'Matching job failed'));

  logger.info('✓ Matching worker started');
  return worker;
}

async function offerTripToDriver(
  io: SocketIOServer,
  redis: Redis,
  tripId: string,
  driverUserId: string,
  timeoutMs: number,
  tripDetails?: {
    fareEstimate: unknown;
    distanceMeters: number | null;
    pickupAddress: string;
    pickupLat: number;
    pickupLng: number;
    destinationAddress: string;
    destinationLat: number;
    destinationLng: number;
    vehicleType: string;
    paymentMethod: string;
  } | null,
): Promise<boolean> {
  return new Promise((resolve) => {
    const offerEvent = `trip:offer:${tripId}:${driverUserId}`;
    let settled = false;

    const subscriber = redis.duplicate();

    const cleanup = () => {
      void subscriber.unsubscribe(offerEvent);
      void subscriber.quit();
    };

    const timeout = setTimeout(() => {
      if (!settled) {
        settled = true;
        cleanup();
        resolve(false);
      }
    }, timeoutMs);

    subscriber.on('message', (_channel: string, message: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      cleanup();
      resolve(message === 'accept');
    });

    // CRITICAL: emit the offer only AFTER Redis confirms the subscription.
    // Redis pub/sub drops messages published to a channel with no active
    // subscriber, so emitting first would let a fast driver 'accept' be lost
    // (the worker would then wait the full timeout and report no accept).
    subscriber.subscribe(offerEvent).then(() => {
      if (settled) return;
      io.to(`user:${driverUserId}`).emit('trip:offer', {
        tripId,
        timeout: timeoutMs,
        fare: tripDetails?.fareEstimate,
        distanceMeters: tripDetails?.distanceMeters,
        pickupAddress: tripDetails?.pickupAddress,
        pickupLat: tripDetails?.pickupLat,
        pickupLng: tripDetails?.pickupLng,
        destinationAddress: tripDetails?.destinationAddress,
        destinationLat: tripDetails?.destinationLat,
        destinationLng: tripDetails?.destinationLng,
        vehicleType: tripDetails?.vehicleType,
        paymentMethod: tripDetails?.paymentMethod,
      });
    }).catch(() => {
      if (!settled) {
        settled = true;
        clearTimeout(timeout);
        cleanup();
        resolve(false);
      }
    });
  });
}

async function markNoDriverFound(prisma: PrismaClient, io: SocketIOServer, redis: Redis, tripId: string, reason = 'No drivers available') {
  // Remove from surge demand set
  void removeDemand(redis, tripId);

  // Only update if trip is still in MATCHING state (prevents overwriting simulator/manual assignments)
  const updated = await prisma.trip.updateMany({
    where: { id: tripId, status: 'MATCHING' },
    data: { status: 'NO_DRIVER_FOUND' },
  });
  if (updated.count > 0) {
    const trip = await prisma.trip.findUnique({ where: { id: tripId }, select: { riderId: true } });
    if (trip) {
      io.to(`user:${trip.riderId}`).to(`trip:${tripId}`).emit('match:failed', { tripId, reason });
      void notifyUser(prisma, trip.riderId, {
        type: 'NO_DRIVER_FOUND',
        title: 'No drivers available',
        body: reason.includes('wrong vehicle')
          ? 'Drivers are nearby but none have the requested vehicle type. Please try a different category.'
          : 'We couldn\u2019t find a driver nearby. Please try again in a few minutes.',
        data: { tripId },
      }).catch((err) => {
        logger.warn({ err, userId: trip.riderId, tripId }, 'NO_DRIVER_FOUND notification failed');
      });
    }
  }
}
