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
import { logger } from '../utils/logger.js';

const JWT_SECRET = process.env.JWT_SECRET || 'ubercole-dev-jwt-secret-change-me';

export function setupSocketHandlers(io: SocketIOServer, prisma: PrismaClient, redis: Redis) {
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

    // --- Join role-based room ---
    socket.join(`role:${role}`);
    // --- Join personal room (required for targeted emits: trip:offer, match:found, match:failed) ---
    socket.join(`user:${userId}`);

    // --- Driver: location updates ---
    socket.on('driver:location', async (data: { lat: number; lng: number; heading?: number }) => {
      try {
        // Validate
        if (typeof data.lat !== 'number' || typeof data.lng !== 'number') return;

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

      // Broadcast to active trip room (if driver is on a trip)
      const activeTrip = await prisma.trip.findFirst({
        where: { driverId: socket.data.driverProfileId, status: 'IN_PROGRESS' },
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

    // --- Driver: go online / offline ---
    // Accepts either the raw string ('ONLINE' | 'OFFLINE') or the app's
    // object form ({ status }). Invalid payloads are ignored — a payload
    // bug must never crash the process (unhandled rejection in a socket
    // handler exits Node).
    socket.on('driver:status', async (payload: unknown) => {
      try {
        const status =
          typeof payload === 'string'
            ? payload
            : (payload as { status?: string } | null)?.status;
        if (status !== 'ONLINE' && status !== 'OFFLINE') return;

        await prisma.driverProfile.updateMany({
          where: { userId },
          data: { status },
        });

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
      const tripId = data?.tripId;
      if (!tripId || typeof tripId !== 'string') return;
      const channel = `trip:offer:${tripId}:${userId}`;
      await redis.publish(channel, 'accept');
      logger.info({ tripId, userId }, 'Driver accepted trip offer');
    });

    // --- Driver: decline a trip offer ---
    // Publishing 'decline' lets the worker move to the next driver immediately
    // instead of waiting out the 30s offer timeout.
    socket.on('trip:decline', async (data: { tripId?: string }) => {
      const tripId = data?.tripId;
      if (!tripId || typeof tripId !== 'string') return;
      const channel = `trip:offer:${tripId}:${userId}`;
      await redis.publish(channel, 'decline');
      logger.info({ tripId, userId }, 'Driver declined trip offer');
    });

    // --- Join trip room ---
    socket.on('trip:join', (tripId: string) => {
      socket.join(`trip:${tripId}`);
      logger.info({ userId, tripId }, 'Joined trip room');
    });

    // --- Leave trip room ---
    socket.on('trip:leave', (tripId: string) => {
      socket.leave(`trip:${tripId}`);
    });

    // --- Trip events ---
    socket.on('trip:status', async (data: { tripId: string; status: string }) => {
      const { tripId, status } = data;
      
      // Update trip
      await prisma.trip.update({
        where: { id: tripId },
        data: { status: status as any },
      });

      // Notify all trip participants
      io.to(`trip:${tripId}`).emit('trip:status', {
        tripId,
        status,
        timestamp: new Date().toISOString(),
      });

      logger.info({ tripId, status, userId }, 'Trip status updated');
    });

    // --- Chat messages ---
    socket.on('message:send', async (data: { tripId: string; content: string }) => {
      const { tripId, content } = data;
      if (!content || content.length > 500) return;

      // Store message
      const conversation = await prisma.conversation.findUnique({
        where: { tripId },
      });

      if (!conversation) return;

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
    });

    // --- Disconnect ---
    socket.on('disconnect', async () => {
      logger.info({ userId, socketId: socket.id }, 'Client disconnected');
      
      // If driver, remove from Redis geo set
      if (role === 'DRIVER') {
        await redis.zrem('drivers:locations', userId);
        await prisma.driverProfile.updateMany({
          where: { userId },
          data: { status: 'OFFLINE' },
        });
        socket.to('role:DISPATCHER').emit('driver:status', {
          driverId: userId,
          status: 'OFFLINE',
        });
      }
    });
  });

  logger.info('Socket.IO handlers registered');
}
