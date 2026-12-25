/**
 * UberCole Admin Extended Routes — Audit Log + Feature Flags
 * 
 * Spec §26.4: Audit trail viewer (admin-only)
 * Spec §29.3: Feature flag management
 */

import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { FeatureFlagService } from '../services/feature-flags.service.js';
import { verifyAuditChain } from '../services/audit-chain.service.js';

export const adminExtendedRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma, redis } = fastify as any;
  const featureFlags = new FeatureFlagService(redis);
  await featureFlags.init();

  // ─── GET /api/v1/admin-ext/audit-logs ──────────────────────
  // Paginated audit log with filters (adminId, resource, action, dateFrom/dateTo)
  fastify.get('/audit-logs', {
    preHandler: [(fastify as any).authorize(['ADMIN'])],
  }, async (request: any, reply) => {
    const { adminId, resource, action, dateFrom, dateTo, page = '1', limit = '50' } = request.query as Record<string, string>;
    const where: any = {};
    if (adminId) where.adminId = adminId;
    if (resource) where.resource = resource;
    if (action) where.action = action;
    if (dateFrom || dateTo) {
      where.createdAt = {};
      if (dateFrom) {
        const from = new Date(dateFrom);
        if (!isNaN(from.getTime())) where.createdAt.gte = from;
      }
      if (dateTo) {
        const to = new Date(dateTo);
        if (!isNaN(to.getTime())) where.createdAt.lte = to;
      }
    }

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (parseInt(page) - 1) * parseInt(limit),
        take: parseInt(limit),
      }),
      prisma.auditLog.count({ where }),
    ]);
    return reply.send({ logs, total, page: parseInt(page), limit: parseInt(limit) });
  });

  // ─── GET /api/v1/admin-ext/audit-logs/verify ───────────────
  // Recomputes the append-only hash chain over the audit trail.
  // 200 = chain intact, 409 = tampering detected (break points listed).
  fastify.get('/audit-logs/verify', {
    preHandler: [(fastify as any).authorize(['ADMIN'])],
  }, async (_request: any, reply) => {
    try {
      const result = await verifyAuditChain(prisma);
      return reply.status(result.ok ? 200 : 409).send(result);
    } catch (err: any) {
      if (String(err?.message ?? '').includes('AUDIT_CHAIN_NOT_INITIALISED')) {
        return reply.status(503).send({
          error: 'AUDIT_CHAIN_NOT_INITIALISED',
          message: 'Audit chain is not initialised — apply prisma migrations',
        });
      }
      throw err;
    }
  });

  // ─── GET /api/v1/admin-ext/feature-flags ───────────────────
  fastify.get('/feature-flags', {
    preHandler: [(fastify as any).authorize(['ADMIN'])],
  }, async (_request: any, reply) => {
    const flags = await featureFlags.getAllFlags();
    return reply.send({ flags });
  });

  // ─── PUT /api/v1/admin-ext/feature-flags/:flag ─────────────
  fastify.put('/feature-flags/:flag', {
    preHandler: [(fastify as any).authorize(['ADMIN'])],
  }, async (request: any, reply) => {
    const { flag } = request.params as { flag: string };
    const schema = z.object({ enabled: z.boolean() });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', message: 'enabled (boolean) required' });

    await featureFlags.setFlag(flag, parsed.data.enabled);

    // Audit log
    await prisma.auditLog.create({
      data: { adminId: request.user.userId, action: 'FEATURE_FLAG_TOGGLE', resource: 'FeatureFlag', resourceId: flag, changes: { enabled: parsed.data.enabled } },
    });

    return reply.send({ flag, enabled: parsed.data.enabled });
  });

  // ─── GET /api/v1/admin-ext/feature-flags/public ────────────
  // Public endpoint for clients to fetch active flags (no auth)
  fastify.get('/feature-flags/public', async (_request: any, reply) => {
    const flags = await featureFlags.getAllFlags();
    // Only expose client-relevant flags
    const publicFlags = Object.fromEntries(
      Object.entries(flags).filter(([k]) => !k.startsWith('admin_'))
    );
    return reply.send({ flags: publicFlags });
  });
};
