/**
 * analytics.routes.ts — G3 Analytics Ingestion endpoints
 *
 *  POST /api/v1/analytics/events        client batch ingest (authenticated)
 *  GET  /api/v1/admin/analytics/events  admin event list + type counts (filters)
 */

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { recordAnalytics } from '../services/analytics.service.js';

const clientEventSchema = z.object({
  name: z.string().min(1).max(120),
  category: z.string().max(40).optional(),
  properties: z.record(z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
  timestamp: z.number().optional(),
  platform: z.string().max(40).optional(),
});

const ingestSchema = z.object({
  events: z.array(clientEventSchema).min(1).max(50),
});

export const analyticsRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma } = fastify as unknown as { prisma: import('@prisma/client').PrismaClient };

  // ── Client ingestion ─────────────────────────────────────────
  fastify.post('/analytics/events', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    const parse = ingestSchema.safeParse(request.body);
    if (!parse.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', message: 'events[] required (max 50, name required)' });
    }
    const { userId } = request.user as { userId: string };
    const platform = parse.data.events[0]?.platform ?? 'WEB';
    // Fire-and-forget persistence; telemetry never blocks the caller.
    await Promise.all(parse.data.events.map((e) =>
      recordAnalytics(prisma, {
        userId,
        eventType: e.name,
        eventData: { ...(e.category ? { category: e.category } : {}), ...(e.properties ?? {}) },
        platform: platform || 'WEB',
        userAgent: request.headers['user-agent'] ?? null,
        ipAddress: request.ip ?? null,
      }),
    ));
    return reply.status(202).send({ accepted: parse.data.events.length });
  });

  // ── Admin: event list + counts ───────────────────────────────
  fastify.get('/admin/analytics/events', { preHandler: [(fastify as any).authorize(['ADMIN'])] }, async (request, reply) => {
    const query = request.query as {
      type?: string;
      from?: string;
      to?: string;
      limit?: string;
      page?: string;
    };
    const where: Record<string, unknown> = {};
    if (query.type) where.eventType = query.type;
    if (query.from || query.to) {
      where.createdAt = {
        ...(query.from ? { gte: new Date(query.from) } : {}),
        ...(query.to ? { lte: new Date(query.to) } : {}),
      };
    }
    const limit = Math.min(parseInt(query.limit ?? '20', 10) || 20, 100);
    const page = Math.max(parseInt(query.page ?? '1', 10) || 1, 1);
    const [events, total, byType] = await Promise.all([
      prisma.analyticsEvent.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.analyticsEvent.count({ where }),
      prisma.analyticsEvent.groupBy({ by: ['eventType'], where, _count: { _all: true }, orderBy: { _count: { eventType: 'desc' } }, take: 20 }),
    ]);
    return reply.send({
      events,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      counts: byType.map((t) => ({ eventType: t.eventType, count: t._count._all })),
    });
  });
};
