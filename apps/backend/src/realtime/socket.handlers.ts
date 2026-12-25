/**
 * UberCole Realtime — Socket.IO Handlers
 * 
 * Handles:
 * - Driver location updates (broadcast to nearby riders/dispatchers)
 * - Trip events (matched, driver-arriving, trip-started, trip-completed)
 * - Chat messages (rider-driver in-trip messaging)
 * - Connection management (join/leave rooms by role, zone, trip)
 */

import { Server as SocketIOServer, Socket } from 'socket.io';
import { PrismaClient } from '@prisma/client';
import Redis from 'ioredis';
import jwt from 'jsonwebtoken';
import { Queue } from 'bullmq';
import { logger } from '../utils/logger.js';

const JWT_SECRET = process.env.JWT_SECRET || 'ubercole-dev-jwt-secret-change-me';

/**
 * Trip-status transitions a socket client may request directly.
 * Security (audit 2026-09-16 A1): sockets carry no Zod/preHandler pipeline,
 * so this is the ONLY socket-driven transition. IN_PROGRESS must go through
 * POST /trips/:id/start (PIN verification); everything else is server-driven.
 */
export const SOCKET_ALLOWED_TRIP_STATUSES = ['ARRIVED'] as const;

/**
 * Whether a driver may switch to ONLINE. Suspended drivers may not, and an
 * active suspension wins over a stale, non-suspended profile status.
 */
export function canDriverGoOnline(profileStatus: string, hasActiveSuspension: boolean): boolean {
  if (hasActiveSuspension) return false;
  return profileStatus !== 'SUSPENDED_TEMPORARY' && profileStatus !== 'SUSPENDED_PERMANENT';
}

/**
 * Pending deferred-OFFLINE transitions keyed by userId (audit 2026-09-16 E1).
 * Module-level so it survives across socket objects: a reconnect deletes the
 * entry before the grace timer fires. Never keyed on socket.data.
 */
const pendingOffline = new Map<string, { timer: NodeJS.Timeout }>();
export function __pendingOfflineSizeForTests(): number {
  return pendingOffline.size;
}

// ─── Module-level Socket.IO holder (G6 bridge) ──────────────
// REST routes (messaging) emit realtime events through this without holding
// an io reference — same pattern as notification.service.ts.
let _io: SocketIOServer | null = null;

/** Emit an event to a trip room from outside the socket layer (G6). */
export function emitToTripRoom(tripId: string, event: string, payload: unknown): void {
  _io?.to(`trip:${tripId}`).emit(event, payload);
}

/** Emit an event to a user's personal room and to a trip room. */
export function emitToUserAndTripRoom(
  userId: string,
  tripId: string,
  event: string,
  payload: unknown,
): void {
  _io?.to(`user:${userId}`).to(`trip:${tripId}`).emit(event, payload);
}

/** Emit a live operational alert to all connected dispatcher consoles. */
export function emitDispatchAlert(alert: Record<string, unknown>): void {
  _io?.to('role:DISPATCHER').emit('dispatch:alert', alert);
}

// ─── Re-offer pending trips after a driver reconnects ─────────
// An offer is delivered once and expires after 30 s. If the driver app was
// frozen/disconnected when it was sent (common on aggressive Android battery
// managers), the driver never sees it. When a driver comes back online we
// re-enqueue matching for still-pending trips near them so the offer is
// re-sent to the connected socket.
let _matchingQueue: Queue | null = null;
function matchingQueue(): Queue {
  if (!_matchingQueue) {
    const redisUrl = new URL(process.env.REDIS_URL || 'redis://localhost:6379');
    _matchingQueue = new Queue('matching', {
      connection: {
        host: redisUrl.hostname || 'localhost',
        port: parseInt(redisUrl.port || '6379', 10),
        ...(redisUrl.password ? { password: redisUrl.password } : {}),
      } as any,
    });
  }
  return _matchingQueue;
}

const REQUEUE_WINDOW_MS = 10 * 60_000;
const REQUEUE_DEBOUNCE_MS = 45_000;
// ~0.25° lat / 0.3° lng is a coarse box around the driver; the matching
// worker re-checks the exact 5/10/20 km radius afterwards, so this only
// narrows the candidate query.
async function requeuePendingTripsForDriver(prisma: PrismaClient, redis: Redis, userId: string): Promise<void> {
  const driver = await prisma.driverProfile.findUnique({
    where: { userId },
    select: { currentLat: true, currentLng: true, activeVehicle: { select: { type: true } } },
  });
  if (!driver?.activeVehicle || driver.currentLat == null || driver.currentLng == null) return;
  const { currentLat: lat, currentLng: lng } = driver;

  const trips = await prisma.trip.findMany({
    where: {
      status: 'MATCHING',
      driverId: null,
      vehicleType: driver.activeVehicle.type,
      createdAt: { gte: new Date(Date.now() - REQUEUE_WINDOW_MS) },
      pickupLat: { gte: lat - 0.25, lte: lat + 0.25 },
      pickupLng: { gte: lng - 0.3, lte: lng + 0.3 },
    },
    select: { id: true, pickupLat: true, pickupLng: true, vehicleType: true },
    orderBy: { createdAt: 'asc' },
    take: 5,
  });

  for (const trip of trips) {
    // One requeue per trip per window: repeated online/offline toggles must
    // not multiply offers for the same trip.
    const claimed = await redis.set(`matching:requeue:${trip.id}`, '1', 'PX', REQUEUE_DEBOUNCE_MS, 'NX');
    if (!claimed) continue;
    await matchingQueue().add('find-driver', {
      tripId: trip.id,
      pickupLat: trip.pickupLat,
      pickupLng: trip.pickupLng,
      vehicleType: trip.vehicleType,
    });
    logger.info({ tripId: trip.id, userId }, 'Matching: re-queued pending trip after driver came online');
  }
}

export function setupSocketHandlers(io: SocketIOServer, prisma: PrismaClient, redis: Redis) {
  _io = io;
  // --- Authentication middleware ---
  io.use(async (socket: Socket, next) => {
    const token = socket.handshake.auth?.token as string;
    if (!token) {
      return next(new Error('Authentication required'));
    }
    
    try {
      // Verify JWT signature properly
      const decoded = jwt.verify(token, JWT_SECRET) as { userId: string; role: string };
      socket.data.userId = decoded.userId;
      socket.data.role = decoded.role;

      // For drivers, look up and cache their driverProfileId
      if (decoded.role === 'DRIVER') {
        const driverProfile = await prisma.driverProfile.findUnique({
          where: { userId: decoded.userId },
          select: { id: true },
        });
        socket.data.driverProfileId = driverProfile?.id ?? null;
      }

      next();
    } catch (_e) {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const userId = socket.data.userId;
    const role = socket.data.role;
    logger.info({ userId, role, socketId: socket.id }, 'Client connected');

    // Reconnect (audit 2026-09-16 E1): a new socket from the same user
    // cancels any pending deferred-OFFLINE from a previous socket. The old
    // guard (`socket.data.disconnectTime`) lived on the dead socket object
    // and could never be mutated by the reconnect — so drivers were flipped
    // OFFLINE right after re-emitting ONLINE.
    const pending = pendingOffline.get(userId);
    if (pending) {
      clearTimeout(pending.timer);
      pendingOffline.delete(userId);
      logger.info({ userId, socketId: socket.id }, 'Reconnect cancelled deferred OFFLINE');
    }

    // --- Join role-based room ---
    socket.join(`role:${role}`);
    // --- Join personal room (required for targeted emits: trip:offer, match:found, match:failed) ---
    socket.join(`user:${userId}`);

    // Guard for async handlers: a rejection escaping a socket handler exits
    // the Node process (ResilienceAudit #2). Log and notify the client instead.
    const handleSocketError = (event: string, err: unknown) => {
      logger.error({ userId, socketId: socket.id, event, err: (err as Error).message }, 'Socket handler failed');
      socket.emit(`${event}:error`, { message: 'Request failed, please retry' });
    };

    // --- Driver: location updates ---
    // Throttled: at most one write burst per second per socket. Every emit
    // previously triggered geoadd + hset + updateMany + trip.findFirst — a
    // Redis/DB write storm at high emit rates (ResilienceAudit #24). Drivers
    // emit every 4-5s in practice, so the 1s floor only trims bursts.
    let lastLocationWrite = 0;
    socket.on('driver:location', async (data: { lat: number; lng: number; heading?: number }) => {
      try {
        if ((socket.data.role ?? role) !== 'DRIVER') return;
        // Validate
        if (typeof data.lat !== 'number' || typeof data.lng !== 'number') return;

        // Coalesce: ignore emits arriving <1s after the previous one.
        const now = Date.now();
        if (now - lastLocationWrite < 1000) return;
        lastLocationWrite = now;

        // Cache in Redis for nearby queries
        await redis.geoadd('drivers:locations', data.lng, data.lat, userId);
        if (data.heading !== undefined) {
          await redis.hset(`driver:${userId}`, 'heading', String(data.heading));
        }
        // Persist position so dispatcher/analytics have coordinates even when
        // no live socket is streaming (the map and driver detail render from DB).
        await prisma.driverProfile.updateMany({
          where: { userId },
          data: { currentLat: data.lat, currentLng: data.lng },
        });

        // Broadcast to dispatchers and active trip riders
        socket.to('role:DISPATCHER').emit('driver:location', {
          driverId: userId,
          lat: data.lat,
          lng: data.lng,
          heading: data.heading,
        });

        // Broadcast to active trip room (if driver is on a trip).
        // Include all active statuses so the rider sees the driver approaching
        // during pickup (MATCHED/DRIVER_ARRIVING/ARRIVED) as well as the ride itself.
        const activeTrip = await prisma.trip.findFirst({
          where: {
            driverId: socket.data.driverProfileId,
            status: { in: ['MATCHED', 'DRIVER_ARRIVING', 'ARRIVED', 'IN_PROGRESS'] },
          },
          select: { id: true, riderId: true },
        });
        if (activeTrip) {
          io.to(`trip:${activeTrip.id}`).emit('driver:location', {
            driverId: userId,
            lat: data.lat,
            lng: data.lng,
            heading: data.heading,
          });
        }
      } catch (err) {
        logger.error({ userId, err: (err as Error).message }, 'driver:location failed');
      }
    });

    // --- Rider: live location (2 s while a trip is active) ---
    // The driver dashboard shows the rider's exact position on the map, and
    // it must track while the rider moves. Forwarded to the trip room; no
    // persistence needed (the driver only consumes it live).
    socket.on('rider:location', async (data: { lat: number; lng: number; heading?: number }) => {
      try {
        if (typeof data?.lat !== 'number' || typeof data?.lng !== 'number') return;
        const activeTrip = await prisma.trip.findFirst({
          where: {
            riderId: userId,
            status: { in: ['MATCHED', 'DRIVER_ARRIVING', 'ARRIVED', 'IN_PROGRESS'] },
          },
          select: { id: true },
        });
        if (!activeTrip) return;
        io.to(`trip:${activeTrip.id}`).emit('rider:location', {
          riderId: userId,
          lat: data.lat,
          lng: data.lng,
          heading: data.heading,
        });
      } catch (err) {
        logger.error({ userId, err: (err as Error).message }, 'rider:location failed');
      }
    });

    // --- Driver: go online / offline ---
    // Accepts either the raw string ('ONLINE' | 'OFFLINE') or the app's
    // object form ({ status }). Invalid payloads are ignored — a payload
    // bug must never crash the process (unhandled rejection in a socket
    // handler exits Node).
    socket.on('driver:status', async (payload: unknown) => {
      try {
        if ((socket.data.role ?? role) !== 'DRIVER') return;
        const status =
          typeof payload === 'string'
            ? payload
            : (payload as { status?: string } | null)?.status;
        if (status !== 'ONLINE' && status !== 'OFFLINE') return;

        // Holds the driver's profile when going ONLINE so the GEO index can be
        // re-seeded after the suspension guard has passed.
        let onlineProfile: { currentLat: number | null; currentLng: number | null } | null = null;

        if (status === 'ONLINE') {
          // Same rule as the REST route: a suspended driver cannot go online.
          const profile = await prisma.driverProfile.findUnique({
            where: { userId },
            select: {
              status: true,
              currentLat: true,
              currentLng: true,
              suspensions: { where: { liftedAt: null }, take: 1, select: { id: true } },
            },
          });
          if (profile && !canDriverGoOnline(profile.status, profile.suspensions.length > 0)) {
            socket.emit('driver:status:rejected', { status, reason: 'DRIVER_SUSPENDED' });
            logger.warn({ userId }, 'Driver tried to go online while suspended');
            return;
          }
          onlineProfile = profile;
        }

        const updated = await prisma.driverProfile.updateMany({
          // Race-safe guard: the suspension may have been applied between
          // the check above and this write.
          where: {
            userId,
            ...(status === 'ONLINE'
              ? { status: { notIn: ['SUSPENDED_TEMPORARY', 'SUSPENDED_PERMANENT'] as any } }
              : {}),
          },
          data: { status },
        });

        if (status === 'ONLINE' && updated.count === 0) {
          socket.emit('driver:status:rejected', { status, reason: 'DRIVER_SUSPENDED' });
          return;
        }

        if (status === 'ONLINE' && onlineProfile?.currentLat != null && onlineProfile.currentLng != null) {
          // Re-seed the GEO index from the last known position so matching
          // sees the driver immediately, before the first fresh location
          // emit (and even if the app was restarted in the background).
          await redis.geoadd(
            'drivers:locations',
            onlineProfile.currentLng,
            onlineProfile.currentLat,
            userId,
          );
        }

        if (status === 'ONLINE') {
          // The driver may have missed an offer while the app was frozen or
          // disconnected: re-offer still-pending trips now that the socket is
          // back. Fire-and-forget so a matching hiccup never blocks the
          // status transition.
          void requeuePendingTripsForDriver(prisma, redis, userId).catch((err) => {
            logger.warn({ userId, err: (err as Error).message }, 'Matching: requeue after reconnect failed');
          });
        }

        if (status === 'OFFLINE') {
          await redis.zrem('drivers:locations', userId);
        }

        socket.to('role:DISPATCHER').emit('driver:status', {
          driverId: userId,
          status,
        });

        logger.info({ userId, status }, 'Driver status changed');
      } catch (err) {
        logger.error({ userId, err: (err as Error).message }, 'driver:status failed');
      }
    });

    // --- Driver: accept a trip offer ---
    // The matching worker is subscribed to trip:offer:{tripId}:{driverUserId} and
    // resolves its offer promise when it receives 'accept' on that channel.
    socket.on('trip:accept', async (data: { tripId?: string }) => {
      try {
        const tripId = data?.tripId;
        if (!tripId || typeof tripId !== 'string') return;
        const channel = `trip:offer:${tripId}:${userId}`;
        await redis.publish(channel, 'accept');
        logger.info({ tripId, userId }, 'Driver accepted trip offer');
      } catch (err) {
        handleSocketError('trip:accept', err);
      }
    });

    // --- Driver: decline a trip offer ---
    // Publishing 'decline' lets the worker move to the next driver immediately
    // instead of waiting out the 30s offer timeout.
    socket.on('trip:decline', async (data: { tripId?: string }) => {
      try {
        const tripId = data?.tripId;
        if (!tripId || typeof tripId !== 'string') return;
        const channel = `trip:offer:${tripId}:${userId}`;
        await redis.publish(channel, 'decline');
        logger.info({ tripId, userId }, 'Driver declined trip offer');
      } catch (err) {
        handleSocketError('trip:decline', err);
      }
    });

    // --- Join trip room ---
    socket.on('trip:join', async (tripId: string) => {
      try {
        // Security (audit 2026-09-16 A2): room names are not capability
        // tokens — verify the caller is a trip participant (or ops) before
        // granting access to chat + live GPS.
        const trip = await prisma.trip.findUnique({
          where: { id: tripId },
          select: { riderId: true, driverId: true },
        });
        const driverProfileId = socket.data.driverProfileId as string | null;
        const allowed =
          !!trip &&
          (trip.riderId === userId ||
            (trip.driverId != null && driverProfileId === trip.driverId) ||
            role === 'DISPATCHER' ||
            role === 'ADMIN');
        if (!allowed) {
          logger.warn({ userId, role, tripId }, 'trip:join refused — not a participant');
          socket.emit('trip:error', { event: 'trip:join', error: 'FORBIDDEN' });
          return;
        }
        socket.join(`trip:${tripId}`);
        logger.info({ userId, tripId }, 'Joined trip room');
      } catch (err) {
        handleSocketError('trip:join', err);
      }
    });

    // --- Leave trip room ---
    socket.on('trip:leave', (tripId: string) => {
      socket.leave(`trip:${tripId}`);
    });

    // --- Trip events ---
    socket.on('trip:status', async (data: { tripId: string; status: string }) => {
      try {
        const { tripId, status } = data;

        // Security (audit 2026-09-16 A1): previously ANY authenticated
        // socket could set ANY trip to ANY status (bypassing PIN-start and
        // payment). Now: driver-owned trips only, ARRIVED-only transitions.
        if (role !== 'DRIVER' || !(SOCKET_ALLOWED_TRIP_STATUSES as readonly string[]).includes(status)) {
          logger.warn({ userId, role, tripId, status }, 'trip:status refused — role/status not permitted');
          socket.emit('trip:error', { event: 'trip:status', error: 'FORBIDDEN' });
          return;
        }
        const driverProfileId = socket.data.driverProfileId as string | null;
        const trip = await prisma.trip.findUnique({
          where: { id: tripId },
          select: { driverId: true, status: true },
        });
        if (!trip || driverProfileId == null || trip.driverId !== driverProfileId) {
          logger.warn({ userId, tripId }, 'trip:status refused — not the trip driver');
          socket.emit('trip:error', { event: 'trip:status', error: 'FORBIDDEN' });
          return;
        }
        if (status === 'ARRIVED' && trip.status !== 'MATCHED' && trip.status !== 'DRIVER_ARRIVING') {
          logger.warn({ userId, tripId, current: trip.status }, 'trip:status refused — illegal ARRIVED transition');
          socket.emit('trip:error', { event: 'trip:status', error: 'INVALID_STATE' });
          return;
        }

        // Update trip
        await prisma.trip.update({
          where: { id: tripId },
          data: { status: status as 'ARRIVED', driverArrivedAt: new Date() },
        });

        // Notify all trip participants
        io.to(`trip:${tripId}`).emit('trip:status', {
          tripId,
          status,
          timestamp: new Date().toISOString(),
        });

        logger.info({ tripId, status, userId }, 'Trip status updated');
      } catch (err) {
        handleSocketError('trip:status', err);
      }
    });

    // --- Chat messages ---
    socket.on('message:send', async (data: { tripId: string; content: string }) => {
      try {
        const { tripId, content } = data;
        if (!content || content.length > 500) return;

        // Store message
        const conversation = await prisma.conversation.findUnique({
          where: { tripId },
        });

        if (!conversation) return;

        // Security (audit 2026-09-16 A3): mirror the REST participant guard
        // (messaging.routes.ts) — only the rider or the assigned driver may
        // post into the trip's conversation.
        const trip = await prisma.trip.findUnique({
          where: { id: tripId },
          select: { riderId: true, driverId: true },
        });
        const driverProfileId = socket.data.driverProfileId as string | null;
        const isParticipant =
          !!trip &&
          (trip.riderId === userId ||
            (trip.driverId != null && driverProfileId === trip.driverId));
        if (!isParticipant) {
          logger.warn({ userId, role, tripId }, 'message:send refused — not a participant');
          socket.emit('trip:error', { event: 'message:send', error: 'FORBIDDEN' });
          return;
        }

        const message = await prisma.message.create({
          data: {
            conversationId: conversation.id,
            senderId: userId,
            content,
            type: 'text',
          },
        });

        // Broadcast to trip room
        io.to(`trip:${tripId}`).emit('message:new', {
          id: message.id,
          senderId: userId,
          content,
          createdAt: message.createdAt,
        });
      } catch (err) {
        handleSocketError('message:send', err);
      }
    });

    // --- Disconnect ---
    // Grace period: don't immediately mark driver OFFLINE on socket disconnect.
    // Mobile networks drop sockets frequently (backgrounding, tunnel switch).
    // Only mark OFFLINE if no reconnect within 10s AND no active trip.
    socket.on('disconnect', async () => {
      try {
        logger.info({ userId, socketId: socket.id }, 'Client disconnected');

        // If driver, schedule deferred OFFLINE transition (cancelled if they reconnect)
        if (role === 'DRIVER') {
          // Multi-device guard: the same driver may be connected from several
          // devices at once (phone + emulator). Only the LAST socket may arm
          // the deferred OFFLINE transition; otherwise a flaky device wipes
          // the shared GEO position while another device is still online.
          const remaining = await io.in(`user:${userId}`).fetchSockets();
          if (remaining.length > 0) {
            logger.info(
              { userId, socketId: socket.id, remaining: remaining.length },
              'Driver socket closed but other sessions remain',
            );
            return;
          }

          const GRACE_MS = 10_000;
          // Supersede any older pending transition for this user (e.g. a
          // previous disconnect whose timer is still armed).
          const stale = pendingOffline.get(userId);
          if (stale) clearTimeout(stale.timer);

          const timer = setTimeout(async () => {
            try {
              // Only proceed if this entry is still current (a reconnect
              // deletes it — see the connection handler above).
              const current = pendingOffline.get(userId);
              if (current?.timer !== timer) return;
              pendingOffline.delete(userId);

              // Check if driver has an active trip — don't offline mid-trip
              const activeTrip = await prisma.trip.findFirst({
                where: {
                  driverId: socket.data.driverProfileId,
                  status: { in: ['MATCHED', 'DRIVER_ARRIVING', 'ARRIVED', 'IN_PROGRESS'] },
                },
              });

              if (activeTrip) {
                logger.info({ userId, tripId: activeTrip.id }, 'Driver disconnected but has active trip — keeping ONLINE');
                return;
              }

              // Re-check connectivity: a device may have reconnected without
              // this timer being superseded (belt and braces with the guard
              // in the disconnect handler).
              const stillConnected = await io.in(`user:${userId}`).fetchSockets();
              if (stillConnected.length > 0) {
                logger.info({ userId }, 'Deferred OFFLINE skipped: driver still connected');
                return;
              }

              // No active trip and grace period elapsed — mark OFFLINE
              await redis.zrem('drivers:locations', userId);
              await prisma.driverProfile.updateMany({
                where: { userId },
                data: { status: 'OFFLINE' },
              });
              io.to('role:DISPATCHER').emit('driver:status', {
                driverId: userId,
                status: 'OFFLINE',
              });
              logger.info({ userId }, 'Driver marked OFFLINE after disconnect grace period');
            } catch (err) {
              logger.error({ userId, err: (err as Error).message }, 'Deferred OFFLINE failed');
            }
          }, GRACE_MS);
          pendingOffline.set(userId, { timer });
        }
      } catch (err) {
        logger.error({ userId, err: (err as Error).message }, 'disconnect cleanup failed');
      }
    });
  });

  logger.info('Socket.IO handlers registered');
}
