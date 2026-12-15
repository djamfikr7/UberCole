/**
 * observability.test.ts — correlation + metrics contract tests.
 *
 * No database, Redis, or running server required: Fastify inject exercises the
 * same hooks and route registration used in production.
 */

import { afterEach, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { observabilityPlugin } from './observability.js';

let app: FastifyInstance | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function buildApp(metricsToken?: string): Promise<FastifyInstance> {
  app = Fastify();
  await app.register(observabilityPlugin, metricsToken === undefined ? {} : { metricsToken });
  app.get('/api/v1/widgets/:id', async (request) => ({
    id: (request.params as { id: string }).id,
  }));
  app.get('/api/v1/boom', async (_request, reply) => reply.status(503).send({ error: 'down' }));
  await app.ready();
  return app;
}

describe('request correlation', () => {
  it('echoes a safe client request id', async () => {
    const server = await buildApp();
    const response = await server.inject({
      method: 'GET',
      url: '/api/v1/widgets/42',
      headers: { 'x-request-id': 'mobile-7f3a-01' },
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers['x-request-id']).toBe('mobile-7f3a-01');
  });

  it('rejects an unsafe request id and falls back to a generated one', async () => {
    const server = await buildApp();
    const response = await server.inject({
      method: 'GET',
      url: '/api/v1/widgets/42',
      headers: { 'x-request-id': 'bad id with spaces' },
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers['x-request-id']).toBeTruthy();
    expect(response.headers['x-request-id']).not.toBe('bad id with spaces');
  });
});

describe('Prometheus metrics', () => {
  it('requires the configured bearer token', async () => {
    const server = await buildApp('metrics-secret');

    const unauthorized = await server.inject({ method: 'GET', url: '/metrics' });
    expect(unauthorized.statusCode).toBe(401);

    const authorized = await server.inject({
      method: 'GET',
      url: '/metrics',
      headers: { authorization: 'Bearer metrics-secret' },
    });
    expect(authorized.statusCode).toBe(200);
    expect(authorized.headers['content-type']).toContain('text/plain');
    expect(authorized.payload).toContain('ubercole_http_requests_total');
  });

  it('records route patterns, status codes, and latency buckets without query strings', async () => {
    const server = await buildApp();

    await server.inject({ method: 'GET', url: '/api/v1/widgets/42?secret=should-not-appear' });
    await server.inject({ method: 'GET', url: '/api/v1/boom' });

    const metrics = await server.inject({ method: 'GET', url: '/metrics' });
    expect(metrics.statusCode).toBe(200);
    expect(metrics.payload).toContain(
      'ubercole_http_requests_total{method="GET",route="/api/v1/widgets/:id",status="200"} 1',
    );
    expect(metrics.payload).toContain(
      'ubercole_http_requests_total{method="GET",route="/api/v1/boom",status="503"} 1',
    );
    expect(metrics.payload).toContain('ubercole_http_request_duration_seconds_bucket');
    expect(metrics.payload).toContain('le="+Inf"');
    expect(metrics.payload).not.toContain('should-not-appear');
  });

  it('excludes /metrics from its own request counters', async () => {
    const server = await buildApp();

    await server.inject({ method: 'GET', url: '/metrics' });
    const metrics = await server.inject({ method: 'GET', url: '/metrics' });

    expect(metrics.payload).not.toContain('route="/metrics"');
    expect(metrics.payload).toContain('ubercole_http_requests_in_flight 0');
  });

  it('labels unmatched routes without exposing their URLs', async () => {
    const server = await buildApp();

    await server.inject({ method: 'GET', url: '/definitely-not-a-route/abc' });
    const metrics = await server.inject({ method: 'GET', url: '/metrics' });

    expect(metrics.payload).toContain(
      'ubercole_http_requests_total{method="GET",route="unmatched",status="404"} 1',
    );
    expect(metrics.payload).not.toContain('/definitely-not-a-route/abc');
  });
});
