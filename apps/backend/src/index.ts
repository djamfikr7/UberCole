/**
 * UberCole Backend — Fastify Server Entry Point
 * 
 * Enterprise-grade ride-hailing backend:
 * - Fastify REST API (modular route structure)
 * - Socket.IO realtime (driver/rider location, trip events)
 * - BullMQ job queues (matching, notifications, billing)
 * - Prisma ORM (PostgreSQL)
 * - Zod validation on all inputs
 * - JWT auth with refresh tokens
 */

import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import jwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import multipart from '@fastify/multipart';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { PrismaClient } from '@prisma/client';
import Redis from 'ioredis';
import { Queue } from 'bullmq';
import { authRoutes } from './routes/auth.routes.js';
import { tripRoutes } from './routes/trip.routes.js';
import { userRoutes } from './routes/user.routes.js';
import { driverRoutes } from './routes/driver.routes.js';
import { pricingRoutes } from './routes/pricing.routes.js';
import { promotionRoutes } from './routes/promotion.routes.js';
import { mapsRoutes } from './routes/maps.routes.js';
import { googleMapsRoutes } from './routes/google-maps.routes.js';
import { paymentRoutes } from './routes/payment.routes.js';
import { walletRoutes } from './routes/wallet.routes.js';
import { ratingRoutes } from './routes/rating.routes.js';
import { adminRoutes } from './routes/admin.routes.js';
import { notificationRoutes } from './routes/notification.routes.js';
import { dispatcherRoutes } from './routes/dispatcher.routes.js';
import { dispatchRoutes } from './routes/dispatch.routes.js';
import { healthRoutes } from './routes/health.routes.js';
import { verificationRoutes } from './routes/verification.routes.js';
import { messagingRoutes } from './routes/messaging.routes.js';
import { supportRoutes } from './routes/support.routes.js';
import { savedPlacesRoutes } from './routes/saved-places.routes.js';
import { adminExtendedRoutes } from './routes/admin-extended.routes.js';
import { driverExtendedRoutes } from './routes/driver-extended.routes.js';
import { cityRoutes, adminCityRoutes } from './routes/city.routes.js';
import { negotiationRoutes } from './routes/negotiation.routes.js';
import { sharedRidesRoutes } from './routes/shared-rides.routes.js';
import { deliveryRoutes } from './routes/delivery.routes.js';
import { carServicesRoutes } from './routes/car-services.routes.js';
import { foodRoutes } from './routes/food.routes.js';
import { fleetRoutes } from './routes/fleet.routes.js';
import { communicationsRoutes } from './routes/communications.routes.js';
import { loyaltyRoutes } from './routes/loyalty.routes.js';
import { settlementRoutes } from './routes/settlement.routes.js';
import { analyticsRoutes } from './routes/analytics.routes.js';
import { questRoutes } from './routes/quest.routes.js';
import { trustRoutes } from './routes/trust.routes.js';
import { registerIdempotencyHook } from './utils/idempotency.js';
import { observabilityPlugin } from './plugins/observability.js';
import { AppError } from './utils/app-error.js';
import { setupSocketHandlers } from './realtime/socket.handlers.js';
import { attachRedisAdapter } from './realtime/socket-adapter.js';
import { startMatchingWorker } from './workers/matching.worker.js';
import { startNegotiationBridge, startNegotiationJobs } from './workers/negotiation.worker.js';
import { startSharedRidesWorker } from './workers/shared-rides.worker.js';
import { startStaleStateWorker } from './workers/stale-state.worker.js';
import { processExpiredSuspensions } from './services/driver-suspension.service.js';
import { startDriverGeoReconciler } from './services/driver-geo.service.js';
import { initNotificationService } from './services/notification.service.js';

// ─── Environment ──────────────────────────────────────────
const PORT = parseInt(process.env.PORT || '3001', 10);
const SOCKET_IO_PORT = parseInt(process.env.SOCKET_IO_PORT || '3002', 10);
const JWT_SECRET = process.env.JWT_SECRET || 'ubercole-dev-jwt-secret-change-me';
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'ubercole-dev-refresh-secret-change-me';

// Fail closed in production: the development fallbacks above must never ship
// to a VPS (a known secret lets anyone mint valid access tokens).
if (process.env.NODE_ENV === 'production') {
  const MIN_SECRET_LENGTH = 32;
  const weakSecrets = [
    !process.env.JWT_SECRET || JWT_SECRET === 'ubercole-dev-jwt-secret-change-me',
    !process.env.JWT_REFRESH_SECRET || JWT_REFRESH_SECRET === 'ubercole-dev-refresh-secret-change-me',
    // S-05: reject short secrets too — a 12-char secret is brute-forceable.
    (process.env.JWT_SECRET ?? '').length < MIN_SECRET_LENGTH,
    (process.env.JWT_REFRESH_SECRET ?? '').length < MIN_SECRET_LENGTH,
  ];
  if (weakSecrets.some(Boolean)) {
    throw new Error(
      `JWT_SECRET and JWT_REFRESH_SECRET must be set to strong, non-default values of at least ${MIN_SECRET_LENGTH} characters in production`,
    );
  }
}

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

// ─── Shared Services ──────────────────────────────────────
export const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['query', 'info', 'warn', 'error'] : ['error'],
});

export const redis = new Redis(REDIS_URL, {
  // Keep maxRetriesPerRequest: null here — this shared client's duplicate()
  // subscriptions back the BullMQ-style matching worker pub/sub, which needs
  // unbounded retry. API-facing Redis calls are instead guarded with
  // commandTimeout + try/catch fail-open fallbacks (idempotency, feature
  // flags) so a Redis outage can never hang an HTTP request (ResilienceAudit #3).
  maxRetriesPerRequest: null,
  enableReadyCheck: true,
  commandTimeout: 5000,
});

// Parse Redis connection for BullMQ (accepts redis://host:port or redis://user:pass@host:port)
const redisUrl = new URL(REDIS_URL);
const BULLMQ_CONNECTION = {
  host: redisUrl.hostname || 'localhost',
  port: parseInt(redisUrl.port || '6379', 10),
  ...(redisUrl.password ? { password: redisUrl.password } : {}),
};

// Shared BullMQ queues
export const queues = {
  matching: new Queue('matching', { connection: BULLMQ_CONNECTION }),
  notifications: new Queue('notifications', { connection: BULLMQ_CONNECTION }),
  billing: new Queue('billing', { connection: BULLMQ_CONNECTION }),
  negotiation: new Queue('negotiation', { connection: BULLMQ_CONNECTION }),
};

// ─── Fastify App ──────────────────────────────────────────
async function startServer() {
  const fastify = Fastify({
    logger: {
      level: process.env.LOG_LEVEL || 'info',
    },
  });

  // --- Plugins ---
  await fastify.register(helmet);
  await fastify.register(cors, {
    origin: process.env.CORS_ORIGIN?.split(',') || [
      'http://localhost:3000',  // admin-web (default dev port)
      'http://localhost:3010',  // dispatcher-web (default dev port)
      'http://localhost:4000',  // admin-web (current session port)
      'http://localhost:4001',  // dispatcher-web (current session port)
      'http://localhost:4002',  // dispatcher-web (design-session port)
      'http://localhost:3030',  // rider-mobile (expo web)
      'http://localhost:3031',  // driver-mobile (expo web)
      'http://localhost:8081',  // rider-mobile (expo go)
      'http://localhost:8082',  // driver-mobile (expo go)
      'http://localhost:8083',  // merchant-mobile (expo go)
    ],
    credentials: true,
  });
  await fastify.register(jwt, {
    secret: JWT_SECRET,
    sign: { expiresIn: '15m' },
  });
  // Global API rate limit (T-07 / A-05, audit 2026-12-26).
  //
  // The old limiter was 100 req/min keyed on request.ip only. Algerian mobile
  // carriers use CGNAT, so 20–40 riders/drivers behind one public IP shared a
  // single 100/min bucket and got random 429s on /accept, /arrive, /start,
  // /complete (non-GET requests are not retried by the client). Now:
  //   - authenticated requests are keyed by userId with a generous budget,
  //   - anonymous requests are keyed by IP with a modest budget,
  //   - credential endpoints (/auth/login|register|forgot-password|…) keep a
  //     strict per-IP limit (brute-force protection is exactly where you DO
  //     want IP keying).
  // Development stays relaxed so simulator polling and E2E reruns don't trip.
  const IS_PRODUCTION = process.env.NODE_ENV === 'production';
  const AUTH_ROUTE_RE = /^\/api\/v1\/auth\/(login|register|forgot-password|reset-password|verify|refresh|resend)/;
  const AUTH_LIMIT = Number(process.env.RATE_LIMIT_AUTH_MAX) || (IS_PRODUCTION ? 20 : 500);
  const ANON_LIMIT = Number(process.env.RATE_LIMIT_ANON_MAX) || (IS_PRODUCTION ? 120 : 2000);
  const USER_LIMIT = Number(process.env.RATE_LIMIT_USER_MAX) || (IS_PRODUCTION ? 900 : 6000);

  await fastify.register(rateLimit, {
    timeWindow: '1 minute',
    keyGenerator: (request) => {
      const url = request.raw.url ?? request.url ?? '';
      if (AUTH_ROUTE_RE.test(url)) return `auth:${request.ip}`;
      const auth = request.headers.authorization;
      const token = auth?.startsWith('Bearer ') ? auth.slice(7) : null;
      if (token) {
        try {
          const payload = fastify.jwt.verify(token) as { userId?: string };
          if (payload.userId) return `user:${payload.userId}`;
        } catch {
          // invalid/expired token → fall through to the IP bucket
        }
      }
      return `ip:${request.ip}`;
    },
    max: (request) => {
      const url = request.raw.url ?? request.url ?? '';
      if (AUTH_ROUTE_RE.test(url)) return AUTH_LIMIT;
      return request.headers.authorization ? USER_LIMIT : ANON_LIMIT;
    },
  });
  // Multipart uploads (voice recordings, documents) — 25MB cap
  await fastify.register(multipart, { limits: { fileSize: 25 * 1024 * 1024 } });
  await fastify.register(swagger, {
    openapi: {
      info: {
        title: 'UberCole API',
        description: 'Enterprise ride-hailing platform API',
        version: '0.1.0',
      },
      servers: [{ url: `http://localhost:${PORT}`, description: 'Local dev' }],
    },
  });
  // A-04: the Swagger UI route was mounted unconditionally, so the full API
  // surface (route list, payload shapes) was public in production. Only mount
  // it outside production or when ENABLE_API_DOCS=true is set explicitly.
  const exposeDocs = process.env.ENABLE_API_DOCS === 'true' || !IS_PRODUCTION;
  if (exposeDocs) {
    await fastify.register(swaggerUi, {
      routePrefix: '/docs',
    });
  } else {
    fastify.log.info('API docs (/docs) disabled in production (set ENABLE_API_DOCS=true to enable)');
  }

  // --- Decorate with shared services ---
  fastify.decorate('prisma', prisma);
  fastify.decorate('redis', redis);
  fastify.decorate('queues', queues);
  fastify.decorate('jwtRefreshSecret', JWT_REFRESH_SECRET);

  // --- Auth decorator (JWT verification) ---
  fastify.decorate('authenticate', async (request: any, reply: any) => {
    try {
      const token = request.headers.authorization?.replace('Bearer ', '');
      if (!token) {
        return reply.status(401).send({ error: 'UNAUTHORIZED', message: 'Missing token' });
      }
      const payload = fastify.jwt.verify(token) as { userId: string; role: string };
      request.user = payload;
    } catch (err) {
      return reply.status(401).send({ error: 'UNAUTHORIZED', message: 'Invalid or expired token' });
    }
  });

  fastify.decorate('authorize', (roles: string[]) => {
    return async (request: any, reply: any) => {
      await (fastify as any).authenticate(request, reply);
      if (reply.sent) return;
      if (!roles.includes(request.user?.role)) {
        return reply.status(403).send({ error: 'FORBIDDEN', message: 'Insufficient permissions' });
      }
    };
  });

  // --- Observability (correlation id + /metrics), before all app routes ---
  await fastify.register(observabilityPlugin);

  // --- Routes ---
  await fastify.register(healthRoutes, { prefix: '/health' });
  // Alias for probes/clients that expect the versioned path.
  await fastify.register(healthRoutes, { prefix: '/api/v1/health' });
  await fastify.register(authRoutes, { prefix: '/api/v1/auth' });
  await fastify.register(userRoutes, { prefix: '/api/v1/users' });
  await fastify.register(driverRoutes, { prefix: '/api/v1/drivers' });
  await fastify.register(tripRoutes, { prefix: '/api/v1/trips' });
  await fastify.register(pricingRoutes, { prefix: '/api/v1/pricing' });
  await fastify.register(paymentRoutes, { prefix: '/api/v1/payments' });
  await fastify.register(promotionRoutes, { prefix: '/api/v1/promotions' });
  await fastify.register(mapsRoutes, { prefix: '/api/v1/maps' });
  await fastify.register(googleMapsRoutes, { prefix: '/api/v1/google' });
  await fastify.register(walletRoutes, { prefix: '/api/v1/wallet' });
  await fastify.register(ratingRoutes, { prefix: '/api/v1/ratings' });
  await fastify.register(adminRoutes, { prefix: '/api/v1/admin' });
  await fastify.register(notificationRoutes, { prefix: '/api/v1/notifications' });
  await fastify.register(dispatcherRoutes, { prefix: '/api/v1/dispatcher' });
  await fastify.register(dispatchRoutes, { prefix: '/api/v1/dispatch' });
  await fastify.register(verificationRoutes, { prefix: '/api/v1/verification' });
  await fastify.register(messagingRoutes, { prefix: '/api/v1/messages' });
  await fastify.register(supportRoutes, { prefix: '/api/v1/support' });
  await fastify.register(savedPlacesRoutes, { prefix: '/api/v1/places' });
  await fastify.register(adminExtendedRoutes, { prefix: '/api/v1/admin-ext' });
  await fastify.register(driverExtendedRoutes, { prefix: '/api/v1/drivers-ext' });
  await fastify.register(cityRoutes, { prefix: '/api/v1/cities' });
  await fastify.register(adminCityRoutes, { prefix: '/api/v1/admin/cities' });
  await fastify.register(negotiationRoutes, { prefix: '/api/v1/negotiation' });
  await fastify.register(sharedRidesRoutes, { prefix: '/api/v1' });
  await fastify.register(deliveryRoutes, { prefix: '/api/v1/deliveries' });
  await fastify.register(carServicesRoutes, { prefix: '/api/v1/services' });
  await fastify.register(foodRoutes, { prefix: '/api/v1' });
  await fastify.register(fleetRoutes, { prefix: '/api/v1' });
  await fastify.register(communicationsRoutes, { prefix: '/api/v1' });
  await fastify.register(loyaltyRoutes, { prefix: '/api/v1' });
  await fastify.register(settlementRoutes, { prefix: '/api/v1' });
  await fastify.register(analyticsRoutes, { prefix: '/api/v1' });
  await fastify.register(questRoutes, { prefix: '/api/v1' });
  await fastify.register(trustRoutes, { prefix: '/api/v1/admin' });

  // --- Idempotency hook (Redis-backed, spec §26.3) ---
  registerIdempotencyHook(fastify, redis);

  // --- Global Error Handler (spec §26 / wiki/ErrorHandling.md) ---
  fastify.setErrorHandler((error: any, request: any, reply: any) => {
    if (error instanceof AppError) {
      const level = error.statusCode >= 500 ? 'error' : 'warn';
      fastify.log[level]({ err: error, code: error.code, requestId: request.id }, error.message);
      return reply.status(error.statusCode).send(error.toJSON());
    }
    // Zod validation errors from Fastify schema validation
    if (error.validation) {
      return reply.status(400).send({ error: { code: 'VALIDATION_ERROR', message: 'Input validation failed', details: error.validation } });
    }
    // Rate limit errors from @fastify/rate-limit
    if (error.statusCode === 429) {
      return reply.status(429).send({ error: { code: 'RATE_LIMITED', message: 'Too many requests. Please retry later.' } });
    }
    // Unexpected errors
    fastify.log.error({ err: error, requestId: request.id }, 'Unhandled error');
    return reply.status(500).send({ error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' } });
  });

  // --- Start HTTP ---
  await fastify.listen({ port: PORT, host: '0.0.0.0' });
  fastify.log.info(`🚀 UberCole API running on http://localhost:${PORT}`);
  fastify.log.info(`📚 API docs at http://localhost:${PORT}/docs`);

  // --- Socket.IO (separate port) ---
  const httpServer = createServer();
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
    // Cap inbound socket payloads (chat messages, location batches) so a
    // single client cannot flood memory (ResilienceAudit #14).
    maxHttpBufferSize: 1e6,
  });
  setupSocketHandlers(io, prisma, redis);
  initNotificationService(io, redis);
  httpServer.listen(SOCKET_IO_PORT, () => {
    fastify.log.info(`🔌 Socket.IO realtime server on http://localhost:${SOCKET_IO_PORT}`);
  });

  // --- Optional Redis adapter (required as soon as there is more than one
  // API/worker process: rooms must be shared across processes) ---
  if (process.env.SOCKET_REDIS_ADAPTER === 'true') {
    attachRedisAdapter(io, redis);
    fastify.log.info('🔗 Socket.IO Redis adapter enabled');
  }

  // --- Workers: inline by default; set WORKERS_INLINE=false and run
  // `npm run worker` to keep heavy jobs out of the API process. ---
  const workersInline = process.env.WORKERS_INLINE !== 'false';
  let suspensionExpiryTimer: NodeJS.Timeout | undefined;
  let geoReconcilerTimer: NodeJS.Timeout | undefined;

  if (workersInline) {
    // --- BullMQ Matching Worker ---
    startMatchingWorker(io, prisma, redis);
    fastify.log.info('🧠 Matching worker started');

    // --- BullMQ Negotiation Workers (fan-out + expiry) ---
    startNegotiationJobs(prisma, redis);

    // --- SharedRides materialization worker (5-min tick) ---
    startSharedRidesWorker(prisma);

    // --- Stale-state reaper (10-min tick): auto-cancel abandoned trips/deliveries ---
    startStaleStateWorker(prisma, redis);

    // --- Scheduled maintenance: auto-lift expired temporary suspensions ---
    // BusinessRules: "expired temporary suspensions are lifted automatically (cron)".
    // Run once at startup, then hourly. This is a single-instance local deployment, so
    // a simple interval is sufficient (no distributed lock required).
    const runSuspensionExpiry = async () => {
      try {
        const { lifted } = await processExpiredSuspensions(prisma);
        if (lifted > 0) fastify.log.info(`🔓 Auto-lifted ${lifted} expired suspension(s)`);
      } catch (err) {
        fastify.log.error({ err }, 'Failed to process expired suspensions');
      }
    };
    void runSuspensionExpiry();
    suspensionExpiryTimer = setInterval(() => void runSuspensionExpiry(), 60 * 60 * 1000);

    // --- Driver GEO ↔ DB status reconciliation (30s tick) ---
    // Ensures ONLINE drivers with a known last position are always in the
    // matching GEO index, even after a restart or a missed socket transition.
    geoReconcilerTimer = startDriverGeoReconciler(prisma, redis);
  } else {
    fastify.log.info('⚙️ Workers run in a separate process (WORKERS_INLINE=false)');
  }

  // Realtime bridge: always in the process that owns Socket.IO.
  startNegotiationBridge(io, redis);

  // --- Socket.IO HTTP server error guard (ResilienceAudit #14) ---
  // Without this, an EADDRINUSE (or any listen error) surfaces as an unhandled
  // 'error' event and kills the process with no logging or cleanup.
  httpServer.on('error', (err: Error) => {
    fastify.log.error({ err }, 'Socket.IO HTTP server error');
    if ((err as NodeJS.ErrnoException).code === 'EADDRINUSE') {
      fastify.log.error(
        { port: SOCKET_IO_PORT },
        `Socket.IO port ${SOCKET_IO_PORT} already in use — shutting down cleanly`,
      );
      void shutdown('SOCKET_EADDRINUSE', 1);
    }
  });

  // --- Graceful Shutdown ---
  const shutdown = async (signal: string, exitCode = 0) => {
    // eslint-disable-next-line no-console
    console.log(`${signal} received, shutting down gracefully...`);
    if (suspensionExpiryTimer) clearInterval(suspensionExpiryTimer);
    if (geoReconcilerTimer) clearInterval(geoReconcilerTimer);
    await fastify.close();
    await prisma.$disconnect();
    await redis.quit();
    io.close();
    process.exit(exitCode);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  // --- Process-level crash guards (ResilienceAudit #1) ---
  // Unhandled rejections (socket handlers, fire-and-forget promises) used to
  // crash the whole Node process. Log and keep serving — the rejection is
  // contained and cannot corrupt shared state.
  process.on('unhandledRejection', (reason: unknown) => {
    fastify.log.error({ err: reason }, 'Unhandled promise rejection');
  });

  // An uncaught exception leaves the process in an undefined state: log it and
  // shut down gracefully instead of crashing mid-request or hanging forever.
  process.on('uncaughtException', (err: Error) => {
    fastify.log.error({ err }, 'Uncaught exception — shutting down');
    // Safety net: force-exit if graceful shutdown stalls (corrupted state).
    // Note: no .unref() — this project's DOM lib types setTimeout as number.
    setTimeout(() => process.exit(1), 5000);
    void shutdown('UNCAUGHT_EXCEPTION', 1);
  });
}

startServer().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('Failed to start server:', err);
  process.exit(1);
});
