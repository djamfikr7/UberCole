/**
 * observability.ts — request correlation + dependency-free Prometheus metrics.
 *
 * Why this exists:
 * - `/health/*` proves the process is alive, but operations could not see request
 *   volume, latency, or error rates. The wiki listed this as a production gap.
 * - Every response now carries `x-request-id`, and logs already include the same
 *   Fastify request id, so a client report can be traced end-to-end.
 *
 * Design constraints:
 * - No new runtime dependency (the local-first deployment should stay lean).
 * - Low-cardinality labels only: method, Fastify route pattern, status. The raw
 *   URL (with ids/query strings) is never used as a label.
 * - Bounded series count so a hostile or buggy client cannot grow memory without
 *   limit.
 * - `/metrics` is excluded from its own measurements.
 */

import type { FastifyInstance, FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';

const DEFAULT_BUCKETS_SECONDS = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10];
const MAX_SERIES = 500;
const REQUEST_ID_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;

type Labels = { method: string; route: string; status: string };

type DurationSeries = {
  buckets: number[];
  sum: number;
  count: number;
};

export interface ObservabilityOptions {
  /** Optional bearer token required by GET /metrics. Empty = local open access. */
  metricsToken?: string;
  /** Prometheus histogram buckets in seconds. */
  buckets?: number[];
}

function escapeLabel(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
}

function labelKey(labels: Labels): string {
  return `${labels.method}\u0000${labels.route}\u0000${labels.status}`;
}

function renderLabels(labels: Labels): string {
  return `method="${escapeLabel(labels.method)}",route="${escapeLabel(labels.route)}",status="${escapeLabel(labels.status)}"`;
}

function routeLabel(request: FastifyRequest): string {
  // routeOptions.url is the registered pattern (e.g. /api/v1/trips/:id), not the
  // concrete URL. Unmatched requests are grouped to keep cardinality bounded.
  return request.routeOptions?.url || 'unmatched';
}

export class HttpMetrics {
  private readonly requestCounts = new Map<string, { labels: Labels; count: number }>();
  private readonly durations = new Map<string, { labels: Labels; series: DurationSeries }>();
  private readonly buckets: number[];
  private inFlight = 0;
  private overflowSeries = 0;

  constructor(buckets: number[] = DEFAULT_BUCKETS_SECONDS) {
    this.buckets = [...buckets].sort((a, b) => a - b);
  }

  start(): void {
    this.inFlight += 1;
  }

  finish(request: FastifyRequest, reply: FastifyReply, startedAt: bigint): void {
    this.inFlight = Math.max(0, this.inFlight - 1);

    const labels: Labels = {
      method: request.method,
      route: routeLabel(request),
      status: String(reply.statusCode),
    };
    const key = labelKey(labels);

    const existing = this.requestCounts.get(key);
    if (existing) {
      existing.count += 1;
    } else if (this.requestCounts.size < MAX_SERIES) {
      this.requestCounts.set(key, { labels, count: 1 });
    } else {
      this.overflowSeries += 1;
    }

    const elapsedSeconds = Number(process.hrtime.bigint() - startedAt) / 1e9;
    const duration = this.durations.get(key);
    if (duration) {
      this.observe(duration.series, elapsedSeconds);
    } else if (this.durations.size < MAX_SERIES) {
      const series: DurationSeries = {
        buckets: this.buckets.map(() => 0),
        sum: 0,
        count: 0,
      };
      this.observe(series, elapsedSeconds);
      this.durations.set(key, { labels, series });
    } else {
      this.overflowSeries += 1;
    }
  }

  private observe(series: DurationSeries, elapsedSeconds: number): void {
    series.sum += elapsedSeconds;
    series.count += 1;
    for (let i = 0; i < this.buckets.length; i += 1) {
      if (elapsedSeconds <= this.buckets[i]) {
        series.buckets[i] += 1;
      }
    }
  }

  render(): string {
    const lines: string[] = [];

    lines.push('# HELP ubercole_http_requests_total Total HTTP requests by route and status.');
    lines.push('# TYPE ubercole_http_requests_total counter');
    for (const { labels, count } of this.requestCounts.values()) {
      lines.push(`ubercole_http_requests_total{${renderLabels(labels)}} ${count}`);
    }

    lines.push('# HELP ubercole_http_request_duration_seconds HTTP request duration.');
    lines.push('# TYPE ubercole_http_request_duration_seconds histogram');
    for (const { labels, series } of this.durations.values()) {
      let cumulative = 0;
      for (let i = 0; i < this.buckets.length; i += 1) {
        cumulative += series.buckets[i];
        lines.push(
          `ubercole_http_request_duration_seconds_bucket{${renderLabels(labels)},le="${this.buckets[i]}"} ${cumulative}`,
        );
      }
      lines.push(
        `ubercole_http_request_duration_seconds_bucket{${renderLabels(labels)},le="+Inf"} ${series.count}`,
      );
      lines.push(`ubercole_http_request_duration_seconds_sum{${renderLabels(labels)}} ${series.sum}`);
      lines.push(`ubercole_http_request_duration_seconds_count{${renderLabels(labels)}} ${series.count}`);
    }

    lines.push('# HELP ubercole_http_requests_in_flight Requests currently being handled.');
    lines.push('# TYPE ubercole_http_requests_in_flight gauge');
    lines.push(`ubercole_http_requests_in_flight ${this.inFlight}`);

    lines.push('# HELP ubercole_http_series_overflow_total Series rejected after the cardinality cap.');
    lines.push('# TYPE ubercole_http_series_overflow_total counter');
    lines.push(`ubercole_http_series_overflow_total ${this.overflowSeries}`);

    lines.push('# HELP ubercole_process_uptime_seconds Process uptime.');
    lines.push('# TYPE ubercole_process_uptime_seconds gauge');
    lines.push(`ubercole_process_uptime_seconds ${process.uptime()}`);

    const memory = process.memoryUsage();
    lines.push('# HELP ubercole_process_memory_bytes Process memory by area.');
    lines.push('# TYPE ubercole_process_memory_bytes gauge');
    lines.push(`ubercole_process_memory_bytes{area="rss"} ${memory.rss}`);
    lines.push(`ubercole_process_memory_bytes{area="heap_used"} ${memory.heapUsed}`);
    lines.push(`ubercole_process_memory_bytes{area="external"} ${memory.external}`);

    return `${lines.join('\n')}\n`;
  }
}

/**
 * Register correlation headers, request metrics, and GET /metrics.
 * Call this before application routes so every route is measured.
 */
const observabilityPluginImpl: FastifyPluginAsync<ObservabilityOptions> = async (
  fastify: FastifyInstance,
  options,
) => {
  const metrics = new HttpMetrics(options.buckets);
  const metricsToken = options.metricsToken ?? process.env.METRICS_TOKEN ?? '';

  const onRequest = async (request: FastifyRequest, reply: FastifyReply) => {
    // Do not trust arbitrary client input as a log correlation id. Accept only
    // a bounded, log-safe token; otherwise Fastify's generated id is used.
    const incoming = request.headers['x-request-id'];
    const requestId = typeof incoming === 'string' && REQUEST_ID_PATTERN.test(incoming)
      ? incoming
      : request.id;
    reply.header('x-request-id', requestId);

    if (request.url.split('?')[0] !== '/metrics') {
      (request as FastifyRequest & { _metricsStartedAt?: bigint })._metricsStartedAt = process.hrtime.bigint();
      metrics.start();
    }
  };

  fastify.addHook('onRequest', onRequest);

  fastify.addHook('onResponse', async (request, reply) => {
    if (request.url.split('?')[0] === '/metrics') return;
    const startedAt = (request as FastifyRequest & { _metricsStartedAt?: bigint })._metricsStartedAt;
    if (startedAt !== undefined) metrics.finish(request, reply, startedAt);
  });

  fastify.get('/metrics', async (request, reply) => {
    if (metricsToken) {
      const authorization = request.headers.authorization ?? '';
      if (authorization !== `Bearer ${metricsToken}`) {
        return reply.status(401).send({ error: 'UNAUTHORIZED', message: 'Metrics token required' });
      }
    }
    return reply
      .type('text/plain; version=0.0.4; charset=utf-8')
      .send(metrics.render());
  });
};

/**
 * Non-encapsulated: the hooks and `/metrics` must cover application routes
 * registered as siblings, not only routes inside this plugin.
 * This is exactly the metadata fastify-plugin applies.
 */
export const observabilityPlugin = Object.assign(observabilityPluginImpl, {
  [Symbol.for('skip-override')]: true,
  [Symbol.for('fastify.display-name')]: 'observability',
});
