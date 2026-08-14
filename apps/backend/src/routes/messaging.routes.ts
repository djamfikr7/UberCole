/**
 * UberCole Messaging Routes — In-app Rider↔Driver Chat
 * 
 * Spec §21 R-023, BL T23: Socket.IO-backed chat tied to a trip.
 * - Conversation auto-created per trip
 * - Messages: text, image, location, system
 * - Read receipts
 */

import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { emitToTripRoom } from '../realtime/socket.handlers.js';

export const messagingRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma } = fastify as any;

  // ─── GET /api/v1/messages/conversation/:tripId ─────────────
  // Get or create conversation for a trip
  fastify.get('/conversation/:tripId', {
    preHandler: [(fastify as any).authenticate],
  }, async (request: any, reply) => {
    const { tripId } = request.params as { tripId: string };
    const userId = request.user.userId;

    const trip = await prisma.trip.findUnique({
      where: { id: tripId },
      select: {
        id: true,
        riderId: true,
        driverId: true,
        // Trip.riderId IS the rider's User.id; the driver links via profile → user.
        rider: { select: { id: true } },
        driver: { select: { user: { select: { id: true } } } },
      },
    });
    if (!trip) return reply.status(404).send({ error: 'TRIP_NOT_FOUND', message: 'Trip not found' });

    // Verify user is participant
    const riderUserId = trip.rider?.id;
    const driverUserId = trip.driver?.user?.id;
    if (userId !== riderUserId && userId !== driverUserId) {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Not a participant in this trip' });
    }

    // Get or create conversation
    let conversation = await prisma.conversation.findUnique({ where: { tripId } });
    if (!conversation) {
      const participantIds = [riderUserId, driverUserId].filter(Boolean) as string[];
      conversation = await prisma.conversation.create({
        data: { tripId, participantIds },
      });
    }

    const messages = await prisma.message.findMany({
      where: { conversationId: conversation.id },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });

    // Mark messages as read
    await prisma.message.updateMany({
      where: { conversationId: conversation.id, senderId: { not: userId }, readAt: null },
      data: { readAt: new Date() },
    });

    return reply.send({ conversation: { id: conversation.id, tripId }, messages });
  });

  // ─── POST /api/v1/messages/conversation/:tripId/send ───────
  fastify.post('/conversation/:tripId/send', {
    preHandler: [(fastify as any).authenticate],
  }, async (request: any, reply) => {
    const { tripId } = request.params as { tripId: string };
    const userId = request.user.userId;
    const schema = z.object({
      content: z.string().min(1).max(2000),
      type: z.enum(['text', 'image', 'location']).default('text'),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', message: 'Invalid message' });

    const trip = await prisma.trip.findUnique({
      where: { id: tripId },
      select: {
        rider: { select: { id: true } },
        driver: { select: { user: { select: { id: true } } } },
      },
    });
    if (!trip) return reply.status(404).send({ error: 'TRIP_NOT_FOUND', message: 'Trip not found' });

    const riderUserId = trip.rider?.id;
    const driverUserId = trip.driver?.user?.id;
    if (userId !== riderUserId && userId !== driverUserId) {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Not a participant' });
    }

    // Get or create conversation
    let conversation = await prisma.conversation.findUnique({ where: { tripId } });
    if (!conversation) {
      const participantIds = [riderUserId, driverUserId].filter(Boolean) as string[];
      conversation = await prisma.conversation.create({ data: { tripId, participantIds } });
    }

    const message = await prisma.message.create({
      data: { conversationId: conversation.id, senderId: userId, content: parsed.data.content, type: parsed.data.type },
    });

    // G6: realtime bridge — REST-sent messages reach socket clients in the trip room
    emitToTripRoom(tripId, 'message:new', {
      id: message.id,
      senderId: userId,
      content: parsed.data.content,
      type: parsed.data.type,
      createdAt: message.createdAt,
    });

    return reply.status(201).send({ message });
  });

  // ─── GET /api/v1/messages/unread ───────────────────────────
  // Count unread messages for current user
  fastify.get('/unread', {
    preHandler: [(fastify as any).authenticate],
  }, async (request: any, reply) => {
    const userId = request.user.userId;
    const unread = await prisma.message.count({
      where: { senderId: { not: userId }, readAt: null, conversation: { participantIds: { has: userId } } },
    });
    return reply.send({ unread });
  });
};
