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
import { logger } from '../utils/logger.js';

export function setupSocketHandlers(io: SocketIOServer, prisma: PrismaClient, redis: Redis) {
  // --- Authentication middleware ---
  io.use(async (socket: Socket, next) => {
    const token = socket.handshake.auth?.token as string;
    if (!token) {
      return next(new Error('Authentication required'));
    }
    
    try {
      // Verify JWT (simplified — in production use fastify.jwt)
      const decoded = JSON.parse(Buffer.from(token.split('.')[1], 'base64').toString());
      socket.data.userId = decoded.userId;
      socket.data.role = decoded.role;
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

    // --- Driver: location updates ---
    socket.on('driver:location', async (data: { lat: number; lng: number; heading?: number }) => {
      // Validate
      if (typeof data.lat !== 'number' || typeof data.lng !== 'number') return;

      // Cache in Redis for nearby queries
      await redis.geoadd('drivers:locations', data.lng, data.lat, userId);
      if (data.heading !== undefined) {
        await redis.hset(`driver:${userId}`, 'heading', String(data.heading));
      }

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
    });

    // --- Driver: go online / offline ---
    socket.on('driver:status', async (status: 'ONLINE' | 'OFFLINE') => {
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
      const trip = await prisma.trip.update({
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
