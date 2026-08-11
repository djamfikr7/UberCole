/**
 * UberCole Idempotency Middleware
 * 
 * Spec §26.3 (IDMP-1 through IDMP-4):
 * - All POST/PUT/PATCH endpoints accept Idempotency-Key header
 * - Keys stored in Redis with 24-hour TTL
 * - Duplicate requests return the original response
 * - Critical for: trip creation, payment processing, wallet top-up, promotion redemption
 */

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import Redis from 'ioredis';

const IDEMPOTENCY_TTL_SECONDS = 86400; // 24 hours
const KEY_PREFIX = 'idempotency:';

/**
 * Register idempotency hook on a Fastify instance.
 * Only applies to POST, PUT, PATCH methods with an Idempotency-Key header.
 */
export function registerIdempotencyHook(fastify: FastifyInstance, redis: Redis) {
  fastify.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    const method = request.method.toUpperCase();
    if (!['POST', 'PUT', 'PATCH'].includes(method)) return;

    const idempotencyKey = request.headers['idempotency-key'] as string | undefined;
    if (!idempotencyKey) return; // Optional — only enforced when header is present

    const redisKey = `${KEY_PREFIX}${idempotencyKey}`;

    // Fail-open on Redis outage (ResilienceAudit #3): an idempotency key is a
    // best-effort optimization, so a Redis failure must never hang or 500 a
    // POST/PUT/PATCH. Log the warning and let the request through undeduped.
    let cached: string | null = null;
    try {
      cached = await redis.get(redisKey);
    } catch (err) {
      fastify.log.warn({ err, idempotencyKey }, 'Idempotency: Redis read failed — proceeding without dedupe');
      return;
    }

    if (cached) {
      // Return cached response
      const { statusCode, body } = JSON.parse(cached);
      reply.status(statusCode).send(body);
      return;
    }

    // Store a pending marker to detect concurrent duplicates
    let setResult: string | null = null;
    try {
      setResult = await redis.set(redisKey, JSON.stringify({ pending: true }), 'EX', IDEMPOTENCY_TTL_SECONDS, 'NX');
    } catch (err) {
      fastify.log.warn({ err, idempotencyKey }, 'Idempotency: Redis write failed — proceeding without dedupe');
      return;
    }
    if (!setResult) {
      // Another request with same key is in-flight
      reply.status(409).send({ error: 'CONFLICT', message: 'Duplicate request in progress. Retry shortly.' });
      return;
    }

    // Attach key to request for the onSend hook
    (request as any).idempotencyKey = redisKey;
  });

  // Cache the response body after serialization
  fastify.addHook('onSend', async (request: FastifyRequest, reply: FastifyReply, payload: string) => {
    const redisKey = (request as any).idempotencyKey as string | undefined;
    if (!redisKey) return payload;

    const statusCode = reply.statusCode;
    if (statusCode >= 200 && statusCode < 500) {
      try {
        const body = JSON.parse(payload);
        await redis.set(redisKey, JSON.stringify({ statusCode, body }), 'EX', IDEMPOTENCY_TTL_SECONDS);
      } catch (err) {
        // Non-JSON payload or Redis outage — skip caching (fail-open)
        fastify.log.warn({ err }, 'Idempotency: failed to cache response');
      }
    } else {
      // Remove pending marker on server error so client can retry
      await redis.del(redisKey).catch(() => {});
    }
    return payload;
  });
}
