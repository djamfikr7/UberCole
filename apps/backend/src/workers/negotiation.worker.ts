/**
 * negotiation.worker.ts — BullMQ fan-out + expiry for fare-bargaining offers
 * (ADR-0017 / CompetitiveFeatures §3) plus the realtime bridge that translates
 * `negotiation:events` Redis pub/sub payloads into Socket.IO emits.
 *
 * Jobs on the `negotiation` queue:
 *  - `fanout`  : find eligible drivers near the pickup (multi-radius GEO) and
 *                push the offer to their `user:{id}` rooms (via the bridge).
 *  - `expire`  : delayed job that closes the offer when the window lapses.
 *
 * REST handlers publish `negotiation:events` (responses, acceptance, withdraw)
 * and the bridge here forwards them to the right Socket.IO rooms, so the
 * HTTP layer never touches Socket.IO directly.
 */

import { Worker, Queue, Job } from 'bullmq';
import Redis from 'ioredis';
import { PrismaClient } from '@prisma/client';
import { Server as SocketIOServer } from 'socket.io';
import { logger } from '../utils/logger.js';
import {
  NEGOTIATION_OFFER_TTL_MS,
  NEGOTIATION_MAX_DRIVERS_FANOUT,
  NEGOTIATION_SEARCH_RADII_KM,
  NEGOTIATION_EVENTS_CHANNEL,
  expireOffer,
  offerTargetsKey,
} from '../services/negotiation.service.js';

// Parse Redis URL for BullMQ connection
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
const redisUrl = new URL(REDIS_URL);
const BULLMQ_CONNECTION = {
  host: redisUrl.hostname || 'localhost',
  port: parseInt(redisUrl.port || '6379', 10),
  ...(redisUrl.password ? { password: redisUrl.password } : {}),
} as any;

/**
 * Starts only the BullMQ side of negotiation (fan-out + expiry).
 * Runs in the worker process when the API and the workers are split.
 */
export function startNegotiationJobs(prisma: PrismaClient, redis: Redis) {
  const queue = new Queue('negotiation', { connection: BULLMQ_CONNECTION });

  // Single worker for both job types. IMPORTANT: two Workers on the same
  // queue would race for jobs and the wrong worker would no-op the other
  // type's jobs (e.g. expiry worker "completing" a fanout job) — the
  // fan-out would silently never happen. One worker, switch on job.name.
  const worker = new Worker(
    'negotiation',
    async (job: Job) => {
      switch (job.name) {
        case 'fanout':
          await handleFanout(job, prisma, redis, queue);
          break;
        case 'expire': {
          const { offerId } = job.data as { offerId: string };
          const expired = await expireOffer(prisma, redis, offerId);
          if (expired) {
            logger.info({ offerId }, 'Negotiation: offer expired');
          }
          break;
        }
        default:
          break;
      }
    },
    { connection: BULLMQ_CONNECTION, concurrency: 8 },
  );

  worker.on('failed', (job, err) =>
    logger.error({ jobId: job?.id, jobName: job?.name, err: (err as Error).message }, 'Negotiation job failed'));

  logger.info('✓ Negotiation workers started');
  return { worker, queue };
}

/**
 * Translates `negotiation:events` Redis pub/sub payloads into Socket.IO
 * emits. Runs in the process that owns the Socket.IO server.
 */
export function startNegotiationBridge(io: SocketIOServer, redis: Redis) {
  const subscriber = redis.duplicate();
  subscriber.on('message', (_channel: string, message: string) => {
    try {
      const event = JSON.parse(message) as Record<string, unknown>;
      switch (event.type) {
        case 'offer':
          io.to(`user:${event.driverUserId}`).emit('negotiation:offer', {
            offerId: event.offerId,
            ...(event.offer as object),
          });
          break;
        case 'response':
          io.to(`user:${event.riderId}`).emit('negotiation:response', {
            offerId: event.offerId,
            response: event.response,
          });
          break;
        case 'accepted':
          io.to(`user:${event.riderId}`).emit('negotiation:accepted', {
            offerId: event.offerId,
            tripId: event.tripId,
            driverUserId: event.driverUserId,
            agreedAmount: event.agreedAmount,
          });
          io.to(`user:${event.driverUserId}`).emit('negotiation:chosen', {
            offerId: event.offerId,
            tripId: event.tripId,
            riderId: event.riderId,
            agreedAmount: event.agreedAmount,
          });
          break;
        case 'expired': {
          // RT-01: notify the drivers who were actually offered this fare (they
          // hold an open offer card) and the rider. The fan-out job records the
          // recipients in Redis; only { offerId } is sent to drivers.
          const driverUserIds = Array.isArray(event.driverUserIds)
            ? (event.driverUserIds as string[])
            : [];
          const rooms = [
            `user:${event.riderId}`,
            ...driverUserIds.map((id) => `user:${id}`),
          ];
          io.to(rooms).emit('negotiation:expired', { offerId: event.offerId });
          break;
        }
        case 'withdrawn': {
          const driverUserIds = Array.isArray(event.driverUserIds)
            ? (event.driverUserIds as string[])
            : [];
          const rooms = [
            `user:${event.riderId}`,
            ...driverUserIds.map((id) => `user:${id}`),
          ];
          io.to(rooms).emit('negotiation:withdrawn', { offerId: event.offerId });
          break;
        }
        default:
          break;
      }
    } catch {
      // Ignore malformed messages
    }
  });
  void subscriber.subscribe(NEGOTIATION_EVENTS_CHANNEL);
  logger.info('✓ Negotiation realtime bridge started');
  return { subscriber };
}

/**
 * Backwards-compatible entry point: jobs + bridge in the same process.
 */
export function startNegotiationWorkers(io: SocketIOServer, prisma: PrismaClient, redis: Redis) {
  const jobs = startNegotiationJobs(prisma, redis);
  const bridge = startNegotiationBridge(io, redis);
  return { ...jobs, ...bridge };
}

// ─── Fan-out job handler ────────────────────────────────────

async function handleFanout(
  job: Job,
  prisma: PrismaClient,
  redis: Redis,
  queue: Queue,
): Promise<void> {
  const { offerId } = job.data as { offerId: string };

  const offer = await prisma.negotiationOffer.findUnique({
    where: { id: offerId },
    select: {
      id: true,
      status: true,
      pickupLat: true,
      pickupLng: true,
      pickupAddress: true,
      destinationAddress: true,
      vehicleType: true,
      paymentMethod: true,
      offeredAmount: true,
      expiresAt: true,
    },
  });
  if (!offer || offer.status !== 'OPEN') return;

  // Multi-radius GEO fan-out (mirrors matching worker eligibility).
  // NOTE: WITHCOORD makes georadius return string[][] (member + coords);
  // without it ioredis returns a flat string[] and r[0] would slice the
  // first character of each driver id — matching zero drivers.
  let eligibleDrivers: { id: string; userId: string }[] = [];
  for (const radiusKm of NEGOTIATION_SEARCH_RADII_KM) {
    const nearby = (await redis.georadius(
      'drivers:locations',
      offer.pickupLng,
      offer.pickupLat,
      radiusKm,
      'km',
      'WITHCOORD',
      'ASC',
    )) as string[][];
    const candidateIds = nearby.map((r) => r[0]).filter((x): x is string => x != null);

    eligibleDrivers = await prisma.driverProfile.findMany({
      where: {
        userId: { in: candidateIds },
        status: 'ONLINE',
        activeVehicle: { type: offer.vehicleType, status: 'ACTIVE' },
      },
      select: { id: true, userId: true },
      take: NEGOTIATION_MAX_DRIVERS_FANOUT,
    });
    if (eligibleDrivers.length > 0) break;
  }

  logger.info(
    { offerId, drivers: eligibleDrivers.length },
    'Negotiation: offer fan-out',
  );

  // RT-01: remember who received the offer so expiry/withdrawal can be pushed
  // to exactly those drivers' rooms.
  if (eligibleDrivers.length > 0) {
    const targetsKey = offerTargetsKey(offer.id);
    await redis.sadd(targetsKey, ...eligibleDrivers.map((d) => d.userId));
    await redis.expire(targetsKey, Math.ceil(NEGOTIATION_OFFER_TTL_MS / 1000) + 300);
  }

  for (const driver of eligibleDrivers) {
    await redis.publish(
      NEGOTIATION_EVENTS_CHANNEL,
      JSON.stringify({
        type: 'offer',
        offerId: offer.id,
        driverUserId: driver.userId,
        offer: {
          pickupAddress: offer.pickupAddress,
          destinationAddress: offer.destinationAddress,
          vehicleType: offer.vehicleType,
          paymentMethod: offer.paymentMethod,
          offeredAmount: Number(offer.offeredAmount),
          // floorAmount is deliberately NOT sent to drivers (A-02 / RT-01):
          // the platform floor is internal pricing data; drivers only see the
          // rider's offered amount. A counter below the floor is rejected by
          // respondToOffer with OFFER_BELOW_FLOOR.
          expiresAt: offer.expiresAt,
        },
      }),
    );
  }

  // Schedule the expiry job (delayed) — one per offer (unique jobId;
  // BullMQ rejects custom jobIds containing ':' — use '-' separator)
  await queue.add('expire', { offerId }, {
    delay: NEGOTIATION_OFFER_TTL_MS,
    jobId: `expire-${offer.id}`,
    removeOnComplete: true,
  });
}
