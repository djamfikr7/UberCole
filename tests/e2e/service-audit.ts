/**
 * UberCole — Service Audit Engine
 * ================================
 * Probes every service in the registry (horizontal + vertical) and records
 * operational status, health, and latency metrics. The audit is:
 *  - data-driven (driven entirely by tests/e2e/service-registry.ts)
 *  - contract-aware (authenticated routes are probed WITHOUT a token: a 401
 *    proves the route is registered AND the auth guard is enforced)
 *  - fail-open for optional infra (MinIO/OSRM/Valhalla/Photon are optional:
 *    unreachable ⇒ `optional-down`, never blocks the overall verdict)
 */

import { createConnection } from 'node:net';
import type { HealthProbe, Service } from './service-registry.js';

export type ServiceStatus = 'up' | 'down' | 'optional-down' | 'error';

export interface AuditEntry {
  serviceId: string;
  name: string;
  dimension: string;
  layer: string;
  status: ServiceStatus;
  latencyMs: number;
  probeDetail: string;
  probes: { kind: string; ok: boolean; detail: string; latencyMs: number }[];
  coverage: string[];
}

export type AuditListener = (entry: AuditEntry) => void;

/** Optional infrastructure — absence is tolerated (fail-open design). */
const OPTIONAL = new Set(['minio', 'osrm', 'valhalla', 'photon']);
const API = 'http://localhost:3001';

function probeHttp(probe: HealthProbe, timeoutMs: number, attempts = 2): Promise<{ ok: boolean; detail: string; latencyMs: number }> {
  const url = probe.url ?? `${API}${probe.urlPath ?? ''}`;
  const method = probe.method ?? 'GET';
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (probe.expectUnauthorized) headers['Authorization'] = 'Bearer invalid.token.for.audit';

  const attempt = (): Promise<{ ok: boolean; detail: string; latencyMs: number }> =>
    new Promise((resolve) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const started = performance.now();
      fetch(url, { method, headers, signal: controller.signal, body: method === 'POST' ? '{}' : undefined })
        .then(async (res) => {
          const latency = Math.round(performance.now() - started);
          if (probe.expectUnauthorized) {
            // Auth-guarded route without a valid token must be rejected.
            const ok = res.status === 401 || res.status === 403;
            return resolve({ ok, detail: `HTTP ${res.status} in ${latency}ms (auth-guard ${ok ? 'verified' : 'MISSING'})`, latencyMs: latency });
          }
          const okPrefixes = probe.okPrefix ?? ['2', '3'];
          const ok = okPrefixes.some((p) => String(res.status).startsWith(p));
          return resolve({ ok, detail: `HTTP ${res.status} in ${latency}ms`, latencyMs: latency });
        })
        .catch((err) => {
          const latency = Math.round(performance.now() - started);
          const aborted = err?.name === 'AbortError';
          resolve({ ok: false, detail: aborted ? `timeout >${timeoutMs}ms` : 'connection refused/unreachable', latencyMs: latency });
        })
        .finally(() => clearTimeout(timer));
    });

  // Retry once — tolerates dev-server cold compiles (transient 5xx) and
  // connection races without masking genuinely down services.
  return attempt().then(async (first) => {
    if (first.ok || attempts <= 1) return first;
    await new Promise((r) => setTimeout(r, 800));
    const retried = await attempt();
    retried.detail = `${first.detail} → retry: ${retried.detail}`;
    return retried;
  });
}

function probeTcp(port: number, timeoutMs: number): Promise<{ ok: boolean; detail: string; latencyMs: number }> {
  return new Promise((resolve) => {
    const started = performance.now();
    const sock = createConnection({ port, host: '127.0.0.1' });
    const timer = setTimeout(() => { sock.destroy(); resolve({ ok: false, detail: `tcp timeout >${timeoutMs}ms`, latencyMs: timeoutMs }); }, timeoutMs);
    sock.once('connect', () => {
      clearTimeout(timer);
      sock.destroy();
      resolve({ ok: true, detail: `tcp :${port} open`, latencyMs: Math.round(performance.now() - started) });
    });
    sock.once('error', () => {
      clearTimeout(timer);
      sock.destroy();
      resolve({ ok: false, detail: `tcp :${port} closed`, latencyMs: Math.round(performance.now() - started) });
    });
  });
}

function probeRedis(port: number, timeoutMs: number): Promise<{ ok: boolean; detail: string; latencyMs: number }> {
  return new Promise((resolve) => {
    const started = performance.now();
    const sock = createConnection({ port, host: '127.0.0.1' });
    let buf = '';
    const timer = setTimeout(() => { sock.destroy(); resolve({ ok: false, detail: 'redis ping timeout', latencyMs: timeoutMs }); }, timeoutMs);
    sock.once('connect', () => { sock.write('PING\r\n'); });
    sock.on('data', (d) => {
      buf += d.toString();
      if (buf.includes('PONG')) {
        clearTimeout(timer);
        sock.destroy();
        resolve({ ok: true, detail: 'redis PING → PONG', latencyMs: Math.round(performance.now() - started) });
      }
    });
    sock.once('error', () => {
      clearTimeout(timer);
      sock.destroy();
      resolve({ ok: false, detail: 'redis unreachable', latencyMs: Math.round(performance.now() - started) });
    });
  });
}

async function runProbe(probe: HealthProbe): Promise<{ kind: string; ok: boolean; detail: string; latencyMs: number }> {
  if (probe.kind === 'http') return { kind: 'http', ...(await probeHttp(probe, probe.timeoutMs ?? 4000)) };
  if (probe.kind === 'tcp') return { kind: 'tcp', ...(await probeTcp(probe.port!, 3000)) };
  if (probe.kind === 'redis-ping') return { kind: 'redis', ...(await probeRedis(probe.port!, 3000)) };
  return { kind: probe.kind, ok: false, detail: 'unknown probe kind', latencyMs: 0 };
}

export async function auditService(service: Service, listener?: AuditListener): Promise<AuditEntry> {
  const started = performance.now();
  const probeResults = await Promise.all(service.probes.map(runProbe));
  const totalMs = Math.round(performance.now() - started);
  const allOk = probeResults.every((p) => p.ok);
  const down = probeResults.some((p) => !p.ok);

  let status: ServiceStatus = allOk ? 'up' : down ? (OPTIONAL.has(service.id) ? 'optional-down' : 'down') : 'error';
  if (probeResults.some((p) => !p.ok)) {
    status = OPTIONAL.has(service.id) ? 'optional-down' : 'down';
  }

  const entry: AuditEntry = {
    serviceId: service.id,
    name: service.name,
    dimension: service.dimension,
    layer: service.layer,
    status,
    latencyMs: totalMs,
    probeDetail: probeResults.map((p) => p.detail).join(' | '),
    probes: probeResults,
    coverage: service.coverage,
  };
  listener?.(entry);
  return entry;
}

export async function auditAll(services: Service[], listener?: AuditListener): Promise<AuditEntry[]> {
  // Horizontal first (platform layer), then verticals — grouped for readability.
  const ordered = [...services].sort((a, b) => (a.dimension === b.dimension ? 0 : a.dimension === 'HORIZONTAL' ? -1 : 1));
  const entries: AuditEntry[] = [];
  for (const svc of ordered) {
    entries.push(await auditService(svc, listener));
  }
  return entries;
}

export function auditSummary(entries: AuditEntry[]) {
  const counts = { up: 0, down: 0, 'optional-down': 0, error: 0 };
  for (const e of entries) counts[e.status]++;
  const latencies = entries.filter((e) => e.status === 'up').map((e) => e.latencyMs);
  const p95 = latencies.length ? [...latencies].sort((a, b) => a - b)[Math.floor(latencies.length * 0.95)] : 0;
  return {
    total: entries.length,
    ...counts,
    downServices: entries.filter((e) => e.status === 'down').map((e) => e.serviceId),
    optionalDown: entries.filter((e) => e.status === 'optional-down').map((e) => e.serviceId),
    p95LatencyMs: p95,
  };
}
