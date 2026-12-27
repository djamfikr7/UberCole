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
import type { PrismaClient } from '@prisma/client';
import Redis from 'ioredis';
import jwt from 'jsonwebtoken';
import { Queue } from 'bullmq';
import { logger } from '../utils/logger.js';
import { transitionTrip } from '../services/trip-state-machine.js';
import { acceptTripOffer, claimOfferToken, offerActiveKey } from '../services/offer.service.js';
import { setDriverStatus } from '../services/driver-status.service.js';
import { removeDemand } from '../services/surge.service.js';
import { notifyUser } from '../services/notification.service.js';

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

/** Publish lifecycle changes to trip participants and both operations roles. */
export function emitTripLifecycleEvent(
  tripId: string,
  event: string,
  payload: unknown,
  participantUserIds: readonly string[] = [],
): void {
  const rooms = [
    `trip:${tripId}`,
    'role:DISPATCHER',
    'role:ADMIN',
    ...participantUserIds.map((userId) => `user:${userId}`),
  ];
  _io?.to(rooms).emit(event, payload);
}

/**
 * Canonical trip-status fan-out (audit 2026-12-25 F02 / invariant §1).
 * Looks up the trip's riderId and driverProfile.userId, then emits `trip:status`
 * to user:{riderId}, user:{driverUserId}, trip:{tripId} and role:DISPATCHER.
 * PIN/OTP fields are never included in the payload.
 */
export function emitTripStatus(
  tripId: string,
  status: string,
  extra?: Record<string, unknown>,
  actorRole?: string,
): void {
  if (!_io || !_prisma) return;
  void (async () => {
    try {
      const trip = await _prisma!.trip.findUnique({
        where: { id: tripId },
        select: { riderId: true, driver: { select: { userId: true } } },
      });
      if (!trip) return;
      const safeExtra: Record<string, unknown> = { ...(extra ?? {}) };
      delete safeExtra.pin;
      delete safeExtra.startPin;
      delete safeExtra.otp;
      const payload: Record<string, unknown> = {
        tripId,
        status,
        timestamp: new Date().toISOString(),
        ...(actorRole ? { actorRole } : {}),
        ...safeExtra,
      };
      let emitter = _io!.to(`user:${trip.riderId}`).to(`trip:${tripId}`).to('role:DISPATCHER');
      if (trip.driver?.userId) emitter = emitter.to(`user:${trip.driver.userId}`);
      emitter.emit('trip:status', payload);
    } catch (err) {
      logger.warn({ err: (err as Error).message, tripId, status }, 'emitTripStatus lookup failed');
    }
  })();
}

/** Emit a driver status change to the dispatcher console (F11). */
export function emitDriverStatus(driverId: string, status: string): void {
  _io?.to('role:DISPATCHER').emit('driver:status', { driverId, status });
}

/** Notify the driver's socket that a requested status change was refused. */
export function emitDriverStatusRejected(userId: string, status: string, reason: string): void {
  _io?.to(`user:${userId}`).emit('driver:status:rejected', { status, reason });
}

/** Emit match:found to the rider's personal room and the trip room. */
export function emitMatchFound(tripId: string, riderId: string, driverUserId: string): void {
  _io?.to(`user:${riderId}`).to(`trip:${tripId}`).emit('match:found', {
    tripId,
    driverId: driverUserId,
  });
}

/** Emit a live operational alert to all connected dispatcher consoles. */
export function emitDispatchAlert(alert: Record<string, unknown>): void {
  _io?.to('role:DISPATCHER').emit('dispatch:alert', alert);
}

/** Emit a critical operational alert to both dispatcher and admin consoles (F10). */
export function emitDispatchAlertToOps(alert: Record<string, unknown>): void {
  _io?.to('role:DISPATCHER').to('role:ADMIN').emit('dispatch:alert', alert);
}

let _prisma: PrismaClient | null = null;

/**
 * Bind the module-level Socket.IO + Prisma handles used by every emit helper
 * above (`emitTripStatus`, `emitDriverStatus`, `emitMatchFound`, …).
 *
 * RT-02: `setupSocketHandlers` used to be the only place assigning these
 * globals, so the separate worker process (`worker.ts`, WORKERS_INLINE=false)
 * created a headless `SocketIOServer` and passed it to the matching worker
 * while every `emit*` helper silently no-op'd because `_io` was still null.
 * The worker now calls this directly.
 */
export function bindRealtimeServices(io: SocketIOServer, prisma: PrismaClient): void {
  _io = io;
  _prisma = prisma;
}

/** True once bindRealtimeServices/setupSocketHandlers has run (tests/diagnostics). */
export function realtimeServicesBound(): boolean {
  return _io !== null;
}

/**
 * Tell the previous driver they no longer own the trip (RT-02).
 *
 * `emitTripStatus` resolves the trip's *current* driver after reassignment has
 * committed, i.e. the new driver — the old driver's socket kept the trip on
 * screen and stayed in `trip:{id}` (chat + live GPS). This sends a dedicated
 * `trip:reassigned` to the old driver's personal room and force-leaves their
 * sockets from the trip room.
 */
export function emitTripReassigned(
  tripId: string,
  previousDriverUserId: string,
  newDriverUserId: string,
  reason: 'REASSIGNED' = 'REASSIGNED',
): void {
  if (!_io) return;
  _io.to(`user:${previousDriverUserId}`).emit('trip:reassigned', {
    tripId,
    reason,
    newDriverUserId,
  });
  try {
    _io.in(`user:${previousDriverUserId}`).socketsLeave(`trip:${tripId}`);
  } catch (err) {
    logger.warn(
      { err: (err as Error).message, tripId, previousDriverUserId },
      'emitTripReassigned: socketsLeave failed',
    );
  }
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
  bindRealtimeServices(io, prisma);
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

    // Cheap authorization re-check on every state-changing handler: JWT/role is
    // cached at handshake, so a suspended/deleted user must not keep mutating
    // state (audit 2026-12-25 S10).
    const isActiveUser = async (): Promise<boolean> => {
      const user = await prisma.user.findUnique({ where: { id: userId }, select: { status: true } });
      return user?.status === 'ACTIVE';
    };

    // --- Driver: location updates ---
    // Throttled: at most one write burst per second per socket. Every emit
    // previously triggered geoadd + hset + updateMany + trip.findFirst — a
    // Redis/DB write storm at high emit rates (ResilienceAudit #24). Drivers
    // emit every 4-5s in practice, so the 1s floor only trims bursts.
    let lastLocationWrite = 0;
    let lastRiderLocation = 0;
    socket.on('driver:location', async (data: { lat: number; lng: number; heading?: number }) => {
      try {
        if ((socket.data.role ?? role) !== 'DRIVER') return;
        // Validate
        if (typeof data.lat !== 'number' || typeof data.lng !== 'number') return;

        // Coalesce: ignore emits arriving <1s after the previous one.
        const now = Date.now();
        if (now - lastLocationWrite < 1000) return;
        lastLocationWrite = now;

        // Only ONLINE drivers with no active trip may publish to the GEO index
        // (audit 2026-12-25 S08). ON_TRIP / BUSY drivers must not receive offers.
        const profile = await prisma.driverProfile.findUnique({
          where: { userId },
          select: { status: true },
        });
        const activeTrip = await prisma.trip.findFirst({
          where: {
            driverId: socket.data.driverProfileId,
            status: { in: ['MATCHED', 'DRIVER_ARRIVING', 'ARRIVED', 'IN_PROGRESS'] },
          },
          select: { id: true, riderId: true },
        });
        const eligibleForGeo = profile?.status === 'ONLINE' && !activeTrip;

        if (eligibleForGeo) {
          // Cache in Redis for nearby queries
          await redis.geoadd('drivers:locations', data.lng, data.lat, userId);
          if (data.heading !== undefined) {
            await redis.hset(`driver:${userId}`, 'heading', String(data.heading));
          }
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
        if ((socket.data.role ?? role) !== 'RIDER') return;
        if (typeof data?.lat !== 'number' || typeof data?.lng !== 'number') return;
        const now = Date.now();
        if (now - lastRiderLocation < 1000) return;
        lastRiderLocation = now;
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
        if (!(await isActiveUser())) {
          emitDriverStatusRejected(userId, status, 'USER_INACTIVE');
          return;
        }

        const result = await setDriverStatus({ prisma, redis, userId, status });
        if (!result.ok) {
          emitDriverStatusRejected(userId, status, result.reason);
          logger.warn({ userId, status, reason: result.reason }, 'Driver status change rejected');
          return;
        }

        if (status === 'ONLINE') {
          // Re-offer still-pending trips now that the socket is back.
          void requeuePendingTripsForDriver(prisma, redis, userId).catch((err) => {
            logger.warn({ userId, err: (err as Error).message }, 'Matching: requeue after reconnect failed');
          });
        }

        emitDriverStatus(userId, status);
        logger.info({ userId, status }, 'Driver status changed');
      } catch (err) {
        logger.error({ userId, err: (err as Error).message }, 'driver:status failed');
      }
    });

    // --- Driver: accept a trip offer ---
    // Single-winner atomic accept (offer.service.ts): requires a live offer
    // token, a free ONLINE driver and a CAS MATCHING→MATCHED on the trip.
    socket.on('trip:accept', async (data: { tripId?: string }) => {
      try {
        const tripId = data?.tripId;
        if (!tripId || typeof tripId !== 'string') {
          socket.emit('trip:error', { event: 'trip:accept', error: 'INVALID_PAYLOAD' });
          return;
        }
        if ((socket.data.role ?? role) !== 'DRIVER' || !(await isActiveUser())) {
          socket.emit('trip:error', { event: 'trip:accept', error: 'FORBIDDEN' });
          return;
        }
        const driverProfileId = socket.data.driverProfileId as string | null;
        if (!driverProfileId) {
          socket.emit('trip:error', { event: 'trip:accept', error: 'FORBIDDEN' });
          return;
        }
        const result = await acceptTripOffer({
          prisma,
          redis,
          tripId,
          driverUserId: userId,
          driverProfileId,
        });
        if (!result.ok) {
          socket.emit('trip:error', { event: 'trip:accept', error: result.reason });
          return;
        }
        // Socket and REST share the same atomic claim. Wake the worker so it
        // exits the current offer wait; its idempotent read sees this winner.
        try {
          await redis.publish(`trip:offer:${tripId}:${userId}`, 'accept');
        } catch (err) {
          logger.warn({ err, tripId, userId }, 'Worker wake after socket acceptance failed');
        }
        if (!result.alreadyAssigned) {
          emitDriverStatus(userId, 'ON_TRIP');
          emitTripStatus(tripId, 'MATCHED', { driverId: userId }, 'DRIVER');
          emitMatchFound(tripId, result.trip.riderId, userId);
          void notifyUser(prisma, result.trip.riderId, {
            type: 'RIDE_MATCHED',
            title: 'Driver found!',
            body: `A driver is on the way to ${result.trip.pickupAddress}`,
            data: { tripId, driverId: userId },
          });
          void notifyUser(prisma, userId, {
            type: 'TRIP_ASSIGNED',
            title: 'New trip assigned',
            body: `Pickup: ${result.trip.pickupAddress}`,
            data: { tripId },
          });
        }
        socket.emit('trip:accept:ack', { tripId, status: 'MATCHED' });
        logger.info({ tripId, userId }, 'Driver accepted trip offer');
      } catch (err) {
        handleSocketError('trip:accept', err);
      }
    });

    // --- Driver: decline a trip offer ---
    // Publishing 'decline' lets the worker move to the next driver immediately
    // instead of waiting out the 30s offer timeout. Only valid while the trip is
    // MATCHING and the driver holds a live offer token.
    socket.on('trip:decline', async (data: { tripId?: string }) => {
      try {
        const tripId = data?.tripId;
        if (!tripId || typeof tripId !== 'string') return;
        if ((socket.data.role ?? role) !== 'DRIVER' || !(await isActiveUser())) return;
        const trip = await prisma.trip.findUnique({ where: { id: tripId }, select: { status: true } });
        if (trip?.status !== 'MATCHING') return;
        // Decline atomically revokes this candidate's token before waking the
        // worker. A concurrent accept must win the same compare-and-delete.
        const claimed = await claimOfferToken(redis, tripId, userId);
        if (!claimed) return;
        await redis.publish(`trip:offer:${tripId}:${userId}`, 'decline');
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

        // Guarded transition via the canonical state machine (no raw
        // prisma.trip.update). IN_PROGRESS still requires the PIN REST route.
        if (role !== 'DRIVER' || !(SOCKET_ALLOWED_TRIP_STATUSES as readonly string[]).includes(status)) {
          logger.warn({ userId, role, tripId, status }, 'trip:status refused — role/status not permitted');
          socket.emit('trip:error', { event: 'trip:status', error: 'FORBIDDEN' });
          return;
        }
        if (!(await isActiveUser())) {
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
        const result = await transitionTrip({
          prisma,
          tripId,
          from: [...SOCKET_ALLOWED_TRIP_STATUSES].flatMap((s) =>
            s === 'ARRIVED' ? ['MATCHED', 'DRIVER_ARRIVING'] : [],
          ),
          to: status as 'ARRIVED',
          data: { driverArrivedAt: new Date() },
          actorRole: 'DRIVER',
          actorId: userId,
        });
        if (!result.ok) {
          socket.emit('trip:error', { event: 'trip:status', error: result.reason });
          return;
        }

        emitTripStatus(tripId, status, undefined, 'DRIVER');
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
        if (!(await isActiveUser())) {
          socket.emit('trip:error', { event: 'message:send', error: 'FORBIDDEN' });
          return;
        }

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
              emitDriverStatus(userId, 'OFFLINE');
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
