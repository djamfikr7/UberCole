/**
 * UberCole Rating Routes (excerpt — main rating logic is in trip.routes.ts)
 * Also provides aggregated rating endpoints
 */

import { FastifyInstance, FastifyPluginAsync } from 'fastify';

export const ratingRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma } = fastify as any;

  // GET /ratings/user/:userId — get aggregate ratings for a user
  fastify.get('/user/:userId', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    const { userId } = request.params as { userId: string };
    const ratings = await prisma.rating.findMany({
      where: { toUserId: userId },
      select: { score: true, comment: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    if (ratings.length === 0) return reply.send({ avgRating: 0, totalRatings: 0, recent: [] });

    const avg = ratings.reduce((sum: number, r: any) => sum + r.score, 0) / ratings.length;
    return reply.send({ avgRating: Math.round(avg * 10) / 10, totalRatings: ratings.length, recent: ratings.slice(0, 10) });
  });

  // GET /ratings/me — get ratings about me
  fastify.get('/me', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    const ratings = await prisma.rating.findMany({
      where: { toUserId: (request.user as any).userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { trip: { select: { id: true, pickupAddress: true, destinationAddress: true, completedAt: true } } },
    });

    if (ratings.length === 0) return reply.send({ avgRating: 0, totalRatings: 0, ratings: [] });

    const avg = ratings.reduce((sum: number, r: any) => sum + r.score, 0) / ratings.length;
    return reply.send({ avgRating: Math.round(avg * 10) / 10, totalRatings: ratings.length, ratings });
  });
};
