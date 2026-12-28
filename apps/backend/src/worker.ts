/**
 * worker.ts — background worker process (optional).
 *
 * Usage (from apps/backend):
 *   npm run worker            # tsx --env-file=.env src/worker.ts
 *
 * Run it alongside the API with WORKERS_INLINE=false so heavy jobs (matching,
 * negotiation fan-out, shared rides, stale-state reaping, suspension expiry)
 * never compete with HTTP requests in the API process. The API keeps the
 * Socket.IO server and the realtime bridge.
 *
 * Realtime emits from this process reach connected clients only when
 * SOCKET_REDIS_ADAPTER=true is set for BOTH processes (the adapter forwards
 * events through Redis). Without it, this process logs a warning.
 */

import { PrismaClient } from '@prisma/client';
import Redis from 'ioredis';
import { Server as SocketIOServer } from 'socket.io';
import { startMatchingWorker } from './workers/matching.worker.js';
import { startNegotiationJobs } from './workers/negotiation.worker.js';
import { startSharedRidesWorker } from './workers/shared-rides.worker.js';
import { startStaleStateWorker } from './workers/stale-state.worker.js';
import { processExpiredSuspensions } from './services/driver-suspension.service.js';
import { startDriverGeoReconciler } from './services/driver-geo.service.js';
import { attachRedisAdapter } from './realtime/socket-adapter.js';
import { bindRealtimeServices } from './realtime/socket.handlers.js';
import { logger } from './utils/logger.js';

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

async function main() {
  const prisma = new PrismaClient();

  const redis = new Redis(REDIS_URL, {
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
    commandTimeout: 5000,
  });

  // Headless Socket.IO instance: never listens on a port, only emits. With the
  // Redis adapter those emits reach the clients connected to the API process.
  const io = new SocketIOServer();
  if (process.env.SOCKET_REDIS_ADAPTER === 'true') {
    attachRedisAdapter(io, redis);
    logger.info('🔗 Socket.IO Redis adapter enabled (worker)');
  } else {
    logger.warn(
      'SOCKET_REDIS_ADAPTER is not true: realtime emits from this worker will not reach clients. Set it on both processes, or keep WORKERS_INLINE=true.',
    );
  }

  // RT-02: bind the module-level handles used by every emit helper
  // (emitTripStatus / emitDriverStatus / emitMatchFound / emitTripReassigned).
  // Without this, all emits from this process were silent no-ops.
  bindRealtimeServices(io, prisma);

  startMatchingWorker(io, prisma, redis);
  logger.info('🧠 Matching worker started');

  startNegotiationJobs(prisma, redis);

  startSharedRidesWorker(prisma);
  startStaleStateWorker(prisma, redis);
  const geoReconcilerTimer = startDriverGeoReconciler(prisma, redis);

  const runSuspensionExpiry = async () => {
    try {
      const { lifted } = await processExpiredSuspensions(prisma);
      if (lifted > 0) logger.info(`🔓 Auto-lifted ${lifted} expired suspension(s)`);
    } catch (err) {
      logger.error({ err }, 'Failed to process expired suspensions');
    }
  };
  void runSuspensionExpiry();
  const suspensionExpiryTimer = setInterval(() => void runSuspensionExpiry(), 60 * 60 * 1000);

  const shutdown = async (signal: string) => {
    logger.info(`${signal} received, shutting down worker...`);
    clearInterval(suspensionExpiryTimer);
    clearInterval(geoReconcilerTimer);
    await prisma.$disconnect();
    await redis.quit();
    io.close();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  logger.info('⚙️ Worker process ready');
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('Failed to start worker:', err);
  process.exit(1);
});
