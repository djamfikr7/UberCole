/**
 * platform-sim.js — Single-device platform simulator for UberCole.
 *
 * Background simulator that makes a single Android device running the rider
 * app see a fully alive platform. Runs the DRIVER and MERCHANT personas
 * server-side via the real protocol so the rider UI reflects real platform
 * behavior.
 *
 * DRIVER:
 *   - Connects via Socket.IO with DRIVER_TOKEN
 *   - Emits 'driver:status' = 'ONLINE' + 'driver:location' to register in Redis GEO
 *   - Listens for 'trip:offer' events to the driver room
 *   - Auto-accepts via 'trip:accept' Socket.IO event
 *   - Walks trip phases: sim-advance DRIVER_ARRIVING -> ARRIVED -> IN_PROGRESS
 *   - Calls /trips/{id}/complete to finish
 *
 * MERCHANT:
 *   - Connects via Socket.IO with MERCHANT_TOKEN
 *   - Listens for 'merchant:order:new' events
 *   - Auto-accepts via /deliveries/{id}/assign
 *   - Walks pickup -> deliver
 *
 * Usage:
 *   node scripts/platform-sim.js
 *
 * Tokens are loaded from /tmp/ubercole/tokens.env (already populated by the
 * login step in the relaunch script).
 *
 * OFFLINE STAGING ONLY: this script drives the real HTTP transition endpoints
 * and never writes directly to Postgres. Raw `UPDATE "Trip" SET status` is
 * forbidden because it bypasses CAS guards, TripEvent logging, and realtime.
 */
const fs = require('fs');
const { io } = require('socket.io-client');

// --- load env ---
const envFile = '/tmp/ubercole/tokens.env';
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^export\s+(\w+)=(.*)$/);
    if (m) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}
const API = process.env.API_BASE || 'http://localhost:3001';
const SOCKET = process.env.SOCKET_BASE || 'http://localhost:3002';
const DRV = process.env.DRIVER_TOKEN;
const MCH = process.env.MERCHANT_TOKEN;
if (!DRV || !MCH) {
  console.error('Missing DRIVER_TOKEN or MERCHANT_TOKEN — populate /tmp/ubercole/tokens.env first');
  process.exit(1);
}

const ts = () => new Date().toISOString().slice(11, 19);
const log = (who, ...a) => console.log(`[${ts()}][${who}]`, ...a);

// --- HTTP helper ---
async function api(method, url, token, body) {
  const r = await fetch(`${API}${url}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  try { return { ok: r.ok, status: r.status, data: JSON.parse(text) }; }
  catch { return { ok: r.ok, status: r.status, data: text }; }
}

// --- Algiers center for roaming ---
const CENTER = { lat: 36.7538, lng: 3.0588 };
const jitter = (deg = 0.01) => (Math.random() - 0.5) * 2 * deg;
let driverPos = { lat: CENTER.lat + jitter(0.005), lng: CENTER.lng + jitter(0.005) };
let driverHeading = Math.random() * 360;

// ============================================================
//  DRIVER
// ============================================================
const drvSocket = io(SOCKET, {
  transports: ['websocket'],
  auth: { token: DRV },
  reconnection: true,
  reconnectionDelay: 1000,
});

drvSocket.on('connect', () => {
  log('DRV', `socket connected ${drvSocket.id}`);
  // Set ONLINE + initial location
  drvSocket.emit('driver:status', 'ONLINE');
  drvSocket.emit('driver:location', { lat: driverPos.lat, lng: driverPos.lng, heading: driverHeading });
  log('DRV', `status=ONLINE at ${driverPos.lat.toFixed(4)}, ${driverPos.lng.toFixed(4)}`);
});
drvSocket.on('connect_error', (e) => log('DRV', `socket error: ${e.message}`));
drvSocket.on('disconnect', (r) => log('DRV', `disconnected: ${r}`));

// Periodically broadcast location
function roamDriver() {
  driverHeading += jitter(20);
  driverPos = {
    lat: Math.max(36.70, Math.min(36.82, driverPos.lat + Math.sin(driverHeading) * 0.0006)),
    lng: Math.max(2.95, Math.min(3.15, driverPos.lng + Math.cos(driverHeading) * 0.0006)),
  };
  drvSocket.emit('driver:location', { lat: driverPos.lat, lng: driverPos.lng, heading: driverHeading });
}
setInterval(() => { if (drvSocket.connected) roamDriver(); }, 3000);

// Trip state machine
const drvState = { tripId: null, phase: 'IDLE', step: 0 };

drvSocket.on('trip:offer', async (offer) => {
  log('DRV', `OFFER trip=${offer.tripId} fare=${offer.fare} vehicleType=${offer.vehicleType}`);
  drvState.tripId = offer.tripId;
  drvState.phase = 'OFFERED';
  drvState.step = 0;
  // Accept via Socket.IO (per the matching worker, this is the canonical path)
  drvSocket.emit('trip:accept', { tripId: offer.tripId });
  log('DRV', `emit trip:accept ${offer.tripId}`);
});

// Walk trip phases: ARRIVED -> IN_PROGRESS -> complete via the real HTTP
// transition endpoints so every server CAS, event log, and realtime emit runs.
// No direct DB writes are permitted: raw `UPDATE "Trip" SET status` bypasses
// the canonical state machine and corrupts invariants (audit D07).
async function advanceTripViaHttp(tripId, step) {
  const views = [
    { t: 1, name: 'ARRIVED', method: 'POST', path: `/api/v1/trips/${tripId}/arrive`, body: {} },
    { t: 3, name: 'IN_PROGRESS', method: 'POST', path: `/api/v1/trips/${tripId}/start`, body: {} },
    { t: 5, name: 'COMPLETE', method: 'POST', path: `/api/v1/trips/${tripId}/complete`, body: {} },
  ];
  const ph = views.find((p) => p.t === step);
  if (!ph) return false;
  if (ph.name === 'IN_PROGRESS') {
    // PIN flow: read the start PIN via the rider token (sim plays both roles).
    const view = await api('GET', `/api/v1/trips/${tripId}`, RIDER_TOKEN || DRV);
    const pin = view.data?.trip?.startPin;
    if (pin) ph.body = { pin };
  }
  const r = await api(ph.method, ph.path, DRV, ph.body);
  log('DRV', `phase -> ${ph.name}: HTTP ${r.status} ${r.ok ? 'OK' : (r.data?.error || JSON.stringify(r.data))}`);
  return r.ok;
}

setInterval(async () => {
  if (!drvState.tripId || drvState.phase === 'IDLE') return;
  drvState.step++;
  const ok = await advanceTripViaHttp(drvState.tripId, drvState.step);
  if (drvState.step >= 5) {
    log('DRV', `trip ${drvState.tripId} sequence ${ok ? 'complete' : 'stopped (HTTP transition failed)'}`);
    drvState.tripId = null;
    drvState.phase = 'IDLE';
    drvState.step = 0;
  }
}, 4000);

// ============================================================
//  MERCHANT
// ============================================================
const mchSocket = io(SOCKET, {
  transports: ['websocket'],
  auth: { token: MCH },
  reconnection: true,
  reconnectionDelay: 1000,
});
mchSocket.on('connect', () => log('MCH', `socket connected ${mchSocket.id}`));
mchSocket.on('connect_error', (e) => log('MCH', `socket error: ${e.message}`));

mchSocket.on('merchant:order:new', async (order) => {
  log('MCH', `NEW ORDER id=${order.id} total=${order.total}`);
  const r = await api('POST', `/api/v1/deliveries/${order.id}/assign`, MCH, {});
  log('MCH', `assign -> ${r.status} ${r.ok ? 'OK' : (r.data?.error || '')}`);
  setTimeout(async () => {
    const r1 = await api('POST', `/api/v1/deliveries/${order.id}/pickup`, MCH, {});
    log('MCH', `pickup -> ${r1.status} ${r1.ok ? 'OK' : (r1.data?.error || '')}`);
  }, 8000);
  setTimeout(async () => {
    const r2 = await api('POST', `/api/v1/deliveries/${order.id}/deliver`, MCH, {});
    log('MCH', `deliver -> ${r2.status} ${r2.ok ? 'OK' : (r2.data?.error || '')}`);
  }, 22000);
});

// Fallback: poll for available orders every 20s
setInterval(async () => {
  const r = await api('GET', '/api/v1/deliveries/available/list', MCH);
  if (r.ok && Array.isArray(r.data) && r.data.length > 0) {
    log('MCH', `poll: ${r.data.length} available orders`);
  }
}, 20000);

// ============================================================
//  Boot
// ============================================================
log('BOOT', 'platform simulator started');
log('BOOT', `API=${API}  SOCKET=${SOCKET}`);

process.on('SIGINT', async () => {
  log('BOOT', 'shutting down (driver -> OFFLINE)');
  drvSocket.emit('driver:status', 'OFFLINE');
  drvSocket.disconnect();
  mchSocket.disconnect();
  setTimeout(() => process.exit(0), 500);
});
process.on('SIGTERM', () => process.emit('SIGINT'));
