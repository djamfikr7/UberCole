/**
 * UberCole Notification Routes
 * List, mark-read, unread count
 */

import { FastifyInstance, FastifyPluginAsync } from 'fastify';

export const notificationRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma } = fastify as any;

  // GET /notifications
  fastify.get('/', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    const { page = '1', limit = '20' } = request.query as any;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [notifications, total] = await Promise.all([
      prisma.notification.findMany({ where: { userId: (request.user as any).userId }, skip, take: parseInt(limit), orderBy: { createdAt: 'desc' } }),
      prisma.notification.count({ where: { userId: (request.user as any).userId } }),
    ]);
    return reply.send({ notifications, pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / parseInt(limit)) } });
  });

  // GET /notifications/unread-count
  fastify.get('/unread-count', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    const count = await prisma.notification.count({ where: { userId: (request.user as any).userId, readAt: null } });
    return reply.send({ unreadCount: count });
  });

  // POST /notifications/:id/read
  fastify.post('/:id/read', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    await prisma.notification.updateMany({ where: { id, userId: (request.user as any).userId, readAt: null }, data: { readAt: new Date() } });
    return reply.send({ message: 'Marked as read' });
  });

  // POST /notifications/mark-all-read
  fastify.post('/mark-all-read', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    await prisma.notification.updateMany({ where: { userId: (request.user as any).userId, readAt: null }, data: { readAt: new Date() } });
    return reply.send({ message: 'All notifications marked as read' });
  });
};
