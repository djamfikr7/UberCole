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

const MAX_DRIVER_ATTEMPTS = 5;
const OFFER_TIMEOUT_MS = 30_000;
const SEARCH_RADIUS_KM = 5;

// BullMQ accepts a plain connection object (avoids ioredis version conflict)
const BULLMQ_CONNECTION = { host: 'localhost', port: 6379 } as any;

export function startMatchingWorker(io: SocketIOServer, prisma: PrismaClient, redis: Redis) {
  const worker = new Worker(
    'matching',
    async (job: Job) => {
      const data = job.data as { tripId: string; pickupLat: number; pickupLng: number; vehicleType: string };
      const { tripId, pickupLat, pickupLng, vehicleType } = data;
      logger.info({ tripId, pickupLat, pickupLng, vehicleType }, 'Matching: processing trip');

      // Find nearby drivers from Redis GEO set
      const nearbyDriverIds = await redis.georadius(
        'drivers:locations',
        pickupLng,
        pickupLat,
        SEARCH_RADIUS_KM,
        'km',
        'WITHCOORD',
        'ASC'
      ) as string[][];

      if (!nearbyDriverIds || nearbyDriverIds.length === 0) {
        logger.info({ tripId }, 'Matching: no drivers nearby');
        await markNoDriverFound(prisma, io, tripId);
        return;
      }

      // Filter by vehicle class and status in DB
      const candidateDriverIds = nearbyDriverIds
        .map(r => r[0])
        .filter((x): x is string => x != null);
      const eligibleDrivers = await prisma.driverProfile.findMany({
        where: {
          userId: { in: candidateDriverIds },
          status: 'ONLINE',
          activeVehicle: { type: vehicleType as any, status: 'ACTIVE' },
        },
        select: { userId: true, id: true },
        take: MAX_DRIVER_ATTEMPTS,
      });

      if (eligibleDrivers.length === 0) {
        logger.info({ tripId }, 'Matching: no eligible drivers');
        await markNoDriverFound(prisma, io, tripId);
        return;
      }

      // Try each driver sequentially
      for (const driver of eligibleDrivers) {
        const accepted = await offerTripToDriver(io, redis, tripId, driver.userId, OFFER_TIMEOUT_MS);
        if (accepted) {
          await prisma.trip.update({
            where: { id: tripId },
            data: { status: 'MATCHED', driverId: driver.id, matchedAt: new Date() },
          });

          const trip = await prisma.trip.findUnique({ where: { id: tripId }, select: { riderId: true } });
          if (trip) {
            io.to(`user:${trip.riderId}`).emit('match:found', { tripId, driverId: driver.userId });
          }

          logger.info({ tripId, driverId: driver.userId }, 'Matching: trip matched!');
          return;
        }
      }

      // All drivers declined or timed out
      logger.info({ tripId, attempts: eligibleDrivers.length }, 'Matching: no driver accepted');
      await markNoDriverFound(prisma, io, tripId);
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
): Promise<boolean> {
  return new Promise((resolve) => {
    const offerEvent = `trip:offer:${tripId}:${driverUserId}`;
    let settled = false;

    const timeout = setTimeout(() => {
      if (!settled) {
        settled = true;
        void redis.del(offerEvent);
        resolve(false);
      }
    }, timeoutMs);

    const subscriber = redis.duplicate();
    subscriber.subscribe(offerEvent);
    subscriber.on('message', (_channel: string, message: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      void subscriber.unsubscribe(offerEvent);
      void subscriber.quit();
      resolve(message === 'accept');
    });

    io.to(`user:${driverUserId}`).emit('trip:offer', { tripId, timeout: timeoutMs });
  });
}

async function markNoDriverFound(prisma: PrismaClient, io: SocketIOServer, tripId: string) {
  await prisma.trip.update({
    where: { id: tripId },
    data: { status: 'NO_DRIVER_FOUND' },
  });
  const trip = await prisma.trip.findUnique({ where: { id: tripId }, select: { riderId: true } });
  if (trip) {
    io.to(`user:${trip.riderId}`).emit('match:failed', { tripId, reason: 'No drivers available' });
  }
}
