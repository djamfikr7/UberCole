/**
 * trust.routes.ts — admin surface for the gradual driver-trust ladder.
 *
 *   GET  /admin/trust/drivers            scan a page of drivers (read-only)
 *   GET  /admin/trust/drivers/:id        one driver's score + flags + stage
 *   POST /admin/trust/drivers/:id/scan   evaluate and optionally enforce
 *   POST /admin/trust/scan              fleet scan, optionally enforce
 *
 * Enforcement only ever suspends at SUSPENSION_REVIEW; WATCH/WARNING/PROBATION
 * are recorded in the audit trail for humans to act on.
 */

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { evaluateDriverTrust, scanDriverTrust } from '../services/driver-trust.service.js';

const scanQuery = z.object({
  limit: z.coerce.number().int().min(1).max(500).default(100),
  apply: z.coerce.boolean().default(false),
});

const scanBody = z.object({
  limit: z.number().int().min(1).max(500).default(100),
  apply: z.boolean().default(false),
});

const driverScanBody = z.object({
  apply: z.boolean().default(false),
});

export const trustRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma } = fastify as any;
  const adminOnly = [(fastify as any).authorize(['ADMIN'])];

  fastify.get('/trust/drivers', { preHandler: adminOnly }, async (request: any, reply) => {
    const parsed = scanQuery.safeParse(request.query);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }
    const rows = await scanDriverTrust(prisma, { limit: parsed.data.limit, apply: false });
    return reply.send({
      drivers: rows,
      summary: {
        scanned: rows.length,
        normal: rows.filter((r) => r.stage === 'NORMAL').length,
        watch: rows.filter((r) => r.stage === 'WATCH').length,
        warning: rows.filter((r) => r.stage === 'WARNING').length,
        probation: rows.filter((r) => r.stage === 'PROBATION').length,
        review: rows.filter((r) => r.stage === 'SUSPENSION_REVIEW').length,
        suspended: rows.filter((r) => r.stage === 'SUSPENDED').length,
      },
    });
  });

  fastify.get('/trust/drivers/:id', { preHandler: adminOnly }, async (request: any, reply) => {
    const { id } = request.params as { id: string };
    const row = await evaluateDriverTrust(prisma, id);
    if (!row) return reply.status(404).send({ error: 'DRIVER_NOT_FOUND' });
    return reply.send({ driver: row });
  });

  fastify.post('/trust/drivers/:id/scan', { preHandler: adminOnly }, async (request: any, reply) => {
    const { id } = request.params as { id: string };
    const parsed = driverScanBody.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }

    if (!parsed.data.apply) {
      const row = await evaluateDriverTrust(prisma, id);
      if (!row) return reply.status(404).send({ error: 'DRIVER_NOT_FOUND' });
      return reply.send({ driver: row });
    }

    // Enforce for this one driver only (never the whole fleet here).
    const rows = await scanDriverTrust(prisma, {
      driverIds: [id],
      apply: true,
      actorId: request.user.userId,
    });
    const row = rows.find((r) => r.driverProfileId === id);
    if (!row) return reply.status(404).send({ error: 'DRIVER_NOT_FOUND' });
    return reply.send({ driver: row });
  });

  fastify.post('/trust/scan', { preHandler: adminOnly }, async (request: any, reply) => {
    const parsed = scanBody.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }
    const rows = await scanDriverTrust(prisma, {
      limit: parsed.data.limit,
      apply: parsed.data.apply,
      actorId: request.user.userId,
    });
    return reply.send({
      applied: rows.filter((r) => r.applied).length,
      drivers: rows,
    });
  });
};
