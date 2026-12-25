/**
 * UberCole Health Routes
 * Simple liveness + readiness checks
 */

import { FastifyInstance, FastifyPluginAsync } from 'fastify';

export const healthRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  // GET /health (and /api/v1/health alias) — simple liveness root
  fastify.get('/', async (_request, reply) => {
    return reply.send({ status: 'alive', timestamp: new Date().toISOString() });
  });

  // GET /health/live — process is running
  fastify.get('/live', async (_request, reply) => {
    return reply.send({ status: 'alive', timestamp: new Date().toISOString() });
  });

  // GET /health/ready — dependencies are connected
  fastify.get('/ready', async (_request, reply) => {
    const { prisma, redis } = fastify as any;
    const checks: Record<string, string> = {};

    // Check PostgreSQL
    try {
      await prisma.$queryRaw`SELECT 1`;
      checks.postgres = 'ok';
    } catch (_e) {
      checks.postgres = 'error';
    }

    // Check Redis
    try {
      await redis.ping();
      checks.redis = 'ok';
    } catch (_e) {
      checks.redis = 'error';
    }

    const allOk = Object.values(checks).every(v => v === 'ok');
    return reply.status(allOk ? 200 : 503).send({
      status: allOk ? 'ready' : 'degraded',
      checks,
      timestamp: new Date().toISOString(),
    });
  });
};
