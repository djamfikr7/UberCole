/**
 * UberCole Rating Routes
 *
 * Aggregate endpoints expose both the legacy arithmetic average and a
 * recency-weighted average (exponential 90-day half-life). Trip-level rating
 * writes remain in trip.routes.ts.
 */

import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { summarizeRatings } from '../services/rating.service.js';

const AGGREGATE_SAMPLE_LIMIT = 500;

export const ratingRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma } = fastify as any;

  // GET /ratings/user/:userId — get aggregate ratings for a user
  fastify.get('/user/:userId', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    const { userId } = request.params as { userId: string };
    const [ratings, totalRatings] = await Promise.all([
      prisma.rating.findMany({
        where: { toUserId: userId },
        select: { score: true, comment: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: AGGREGATE_SAMPLE_LIMIT,
      }),
      prisma.rating.count({ where: { toUserId: userId } }),
    ]);

    const summary = summarizeRatings(ratings);
    return reply.send({
      ...summary,
      totalRatings,
      recent: ratings.slice(0, 10),
    });
  });

  // GET /ratings/me — get ratings about me
  fastify.get('/me', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    const userId = (request.user as any).userId;
    const [ratings, totalRatings] = await Promise.all([
      prisma.rating.findMany({
        where: { toUserId: userId },
        orderBy: { createdAt: 'desc' },
        take: AGGREGATE_SAMPLE_LIMIT,
        include: { trip: { select: { id: true, pickupAddress: true, destinationAddress: true, completedAt: true } } },
      }),
      prisma.rating.count({ where: { toUserId: userId } }),
    ]);

    const summary = summarizeRatings(ratings);
    return reply.send({
      ...summary,
      totalRatings,
      ratings,
    });
  });
};
