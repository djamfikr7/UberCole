#!/usr/bin/env node
/**
 * local-health.mjs — one-shot readiness report for the local deployment.
 *
 * Checks the ports and URLs of the local stack and prints a PASS/FAIL table.
 * Exits 1 when a REQUIRED service is down, so it can gate a demo or a script.
 *
 * Usage:
 *   node scripts/local-health.mjs            # everything
 *   node scripts/local-health.mjs --core     # database, cache, backend only
 *
 * Optional services (object storage, routing, geocoding) are reported but
 * never fail the run: the backend degrades gracefully without them.
 */

import net from 'node:net';

const CORE_ONLY = process.argv.includes('--core');

const CHECKS = [
  { name: 'PostgreSQL', kind: 'tcp', host: '127.0.0.1', port: 5432, required: true },
  { name: 'Redis', kind: 'tcp', host: '127.0.0.1', port: 6379, required: true },
  { name: 'Backend health', kind: 'http', url: 'http://localhost:3001/health/live', required: true, core: true },
  { name: 'Backend ready (DB)', kind: 'http', url: 'http://localhost:3001/health/ready', required: true, core: true },
  { name: 'Socket.IO', kind: 'tcp', host: '127.0.0.1', port: 3002, required: true, core: true },
  { name: 'Admin web', kind: 'http', url: 'http://localhost:3000/login', required: false },
  { name: 'Dispatcher web', kind: 'http', url: 'http://localhost:3010/login', required: false },
  { name: 'Rider web', kind: 'http', url: 'http://localhost:8081', required: false },
  { name: 'Driver web', kind: 'http', url: 'http://localhost:8082', required: false },
  { name: 'Merchant web', kind: 'http', url: 'http://localhost:8083', required: false },
  { name: 'MinIO (storage)', kind: 'tcp', host: '127.0.0.1', port: 9000, required: false },
  { name: 'Mailpit inbox', kind: 'http', url: 'http://localhost:8025', required: false },
  { name: 'OSRM (routing)', kind: 'tcp', host: '127.0.0.1', port: 5000, required: false },
  { name: 'Valhalla (routing)', kind: 'tcp', host: '127.0.0.1', port: 8002, required: false },
  { name: 'PgBouncer', kind: 'tcp', host: '127.0.0.1', port: 6432, required: false },
];

function checkTcp(host, port, timeoutMs = 1500) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    const done = (ok) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
    socket.connect(port, host);
  });
}

async function checkHttp(url, timeoutMs = 8000) {
  try {
    const res = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
    // Any HTTP answer means the server is up (even a 404 route).
    return { ok: true, detail: `HTTP ${res.status}` };
  } catch (error) {
    return { ok: false, detail: error instanceof Error ? error.name : 'error' };
  }
}

const rows = [];
for (const check of CHECKS) {
  if (CORE_ONLY && !check.core && !(check.kind === 'tcp' && check.required)) continue;

  let ok = false;
  let detail = '';
  if (check.kind === 'tcp') {
    ok = await checkTcp(check.host, check.port);
    detail = `${check.host}:${check.port}`;
  } else {
    const result = await checkHttp(check.url);
    ok = result.ok;
    detail = result.detail;
  }
  rows.push({ ...check, ok, detail });
}

const width = Math.max(...rows.map((r) => r.name.length)) + 2;
let requiredDown = 0;
console.log('');
console.log('UberCole local deployment');
console.log('─'.repeat(62));
for (const row of rows) {
  const state = row.ok ? 'PASS' : row.required ? 'FAIL' : 'SKIP';
  if (!row.ok && row.required) requiredDown += 1;
  console.log(`${state.padEnd(6)}${row.name.padEnd(width)}${row.kind === 'tcp' ? row.detail : row.ok ? row.detail : 'not reachable'}`);
}
console.log('─'.repeat(62));
if (requiredDown === 0) {
  console.log('Core stack is UP. Optional services marked SKIP degrade gracefully.');
  process.exit(0);
}
console.log(`${requiredDown} required service(s) down. Start them with: npm run local:db && npm run dev -w @ubercole/backend`);
process.exit(1);
