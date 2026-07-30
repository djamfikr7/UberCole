/**
 * UberCole Support Routes — Ticket Lifecycle
 * 
 * Spec §21 R-022, A-013: Support ticket creation, assignment, reply, resolution.
 * - Users create tickets (category, priority, optional trip link)
 * - Admin assigns, replies, resolves, closes
 * - Internal notes for admin
 */

import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';

export const supportRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma } = fastify as any;

  // ─── POST /api/v1/support/tickets ──────────────────────────
  // User creates a support ticket
  fastify.post('/tickets', {
    preHandler: [(fastify as any).authenticate],
  }, async (request: any, reply) => {
    const userId = request.user.userId;
    const schema = z.object({
      subject: z.string().min(5).max(200),
      description: z.string().min(10).max(5000),
      category: z.enum(['TRIP_ISSUE', 'PAYMENT', 'ACCOUNT', 'VEHICLE', 'OTHER']),
      priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
      tripId: z.string().optional(),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', message: 'Invalid input', details: parsed.error.flatten() });

    const ticket = await prisma.supportTicket.create({
      data: { userId, subject: parsed.data.subject, description: parsed.data.description, category: parsed.data.category, priority: parsed.data.priority, tripId: parsed.data.tripId },
    });

    return reply.status(201).send({ ticket });
  });

  // ─── GET /api/v1/support/tickets ───────────────────────────
  // User lists their own tickets; Admin lists all
  fastify.get('/tickets', {
    preHandler: [(fastify as any).authenticate],
  }, async (request: any, reply) => {
    const { role, userId } = request.user;
    const { status, page = '1', limit = '20' } = request.query as Record<string, string>;
    const where: any = {};
    if (role !== 'ADMIN') where.userId = userId;
    if (status) where.status = status;

    const [tickets, total] = await Promise.all([
      prisma.supportTicket.findMany({
        where,
        include: { messages: { orderBy: { createdAt: 'desc' }, take: 1 } },
        orderBy: { createdAt: 'desc' },
        skip: (parseInt(page) - 1) * parseInt(limit),
        take: parseInt(limit),
      }),
      prisma.supportTicket.count({ where }),
    ]);
    return reply.send({ tickets, total, page: parseInt(page), limit: parseInt(limit) });
  });

  // ─── GET /api/v1/support/tickets/:id ───────────────────────
  fastify.get('/tickets/:id', {
    preHandler: [(fastify as any).authenticate],
  }, async (request: any, reply) => {
    const { id } = request.params as { id: string };
    const { role, userId } = request.user;
    const ticket = await prisma.supportTicket.findUnique({
      where: { id },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    });
    if (!ticket) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Ticket not found' });
    if (role !== 'ADMIN' && ticket.userId !== userId) return reply.status(403).send({ error: 'FORBIDDEN', message: 'Not your ticket' });
    return reply.send({ ticket });
  });

  // ─── POST /api/v1/support/tickets/:id/reply ────────────────
  // User or admin replies to a ticket
  fastify.post('/tickets/:id/reply', {
    preHandler: [(fastify as any).authenticate],
  }, async (request: any, reply) => {
    const { id } = request.params as { id: string };
    const { role, userId } = request.user;
    const schema = z.object({ content: z.string().min(1).max(5000), internal: z.boolean().default(false) });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', message: 'Content required' });

    const ticket = await prisma.supportTicket.findUnique({ where: { id } });
    if (!ticket) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Ticket not found' });
    if (role !== 'ADMIN' && ticket.userId !== userId) return reply.status(403).send({ error: 'FORBIDDEN', message: 'Not your ticket' });
    if (parsed.data.internal && role !== 'ADMIN') return reply.status(403).send({ error: 'FORBIDDEN', message: 'Internal notes are admin-only' });

    const message = await prisma.supportMessage.create({
      data: { ticketId: id, senderId: userId, senderRole: role === 'ADMIN' ? 'admin' : 'user', content: parsed.data.internal ? `[INTERNAL] ${parsed.data.content}` : parsed.data.content },
    });

    // Update ticket status on admin reply
    if (role === 'ADMIN' && ticket.status === 'open') {
      await prisma.supportTicket.update({ where: { id }, data: { status: 'in_progress', assignedTo: userId } });
    }

    return reply.status(201).send({ message });
  });

  // ─── POST /api/v1/support/tickets/:id/resolve (ADMIN) ──────
  fastify.post('/tickets/:id/resolve', {
    preHandler: [(fastify as any).authorize(['ADMIN'])],
  }, async (request: any, reply) => {
    const { id } = request.params as { id: string };
    const ticket = await prisma.supportTicket.findUnique({ where: { id } });
    if (!ticket) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Ticket not found' });
    const updated = await prisma.supportTicket.update({ where: { id }, data: { status: 'resolved' } });
    // Notify user
    await prisma.notification.create({
      data: { userId: ticket.userId, type: 'SYSTEM', title: 'Support Ticket Resolved', body: `Your ticket "${ticket.subject}" has been resolved.` },
    });
    return reply.send({ ticket: updated });
  });

  // ─── POST /api/v1/support/tickets/:id/close (ADMIN) ────────
  fastify.post('/tickets/:id/close', {
    preHandler: [(fastify as any).authorize(['ADMIN'])],
  }, async (request: any, reply) => {
    const { id } = request.params as { id: string };
    const updated = await prisma.supportTicket.update({ where: { id }, data: { status: 'closed' } });
    return reply.send({ ticket: updated });
  });
};
