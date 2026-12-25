/**
 * platform-orchestrator.js — Unified single-device platform simulator for UberCole.
 *
 * Simulates driver + merchant + admin + dispatcher personas on a single Android
 * device. The rider app runs natively on the device. This script:
 *
 *   1. Authenticates as Driver, Merchant, Admin, Dispatcher (all from .env creds).
 *   2. Connects all 4 personas via Socket.IO.
 *   3. Exposes a local HTTP control server (port 8787) with "on press" buttons
 *      that trigger real-world use cases the rider app can observe in real time.
 *   4. Listens for new trips and auto-orchestrates the full driver-side flow.
 *
 * Control endpoints (POST /control/<action>):
 *   trigger-ride          -> rider requests an economy ride (simulated as rider)
 *   trigger-ride-premium  -> rider requests a premium ride
 *   trigger-ride-cancel   -> rider cancels an active ride
 *   trigger-order         -> creates a delivery order, merchant auto-fulfills
 *   trigger-admin-stats   -> admin fetches live platform stats
 *   trigger-dispatch      -> dispatcher manually reassigns a driver
 *   run-all               -> triggers everything in sequence
 *   reset                 -> cancel all active trips/orders
 *
 * OFFLINE STAGING ONLY: never writes directly to Postgres; all trip state
 * changes go through the server-authoritative HTTP transition endpoints.
 *
 * GET /status -> JSON snapshot of all personas + active trips/orders
 *
 * Usage:
 *   node scripts/platform-orchestrator.js
 *
 * Tokens loaded from /tmp/ubercole/tokens.env (populated by the login step).
 */
const fs = require('fs');
const http = require('http');
const { io } = require('socket.io-client');

// ─── Load tokens ─────────────────────────────────────────────────────────────
const envFile = '/tmp/ubercole/tokens.env';
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^export\s+(\w+)=(.*)$/);
    if (m) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}
const API = process.env.API_BASE || 'http://localhost:3001';
const SOCKET = process.env.SOCKET_BASE || 'http://localhost:3002';
const CTRL_PORT = parseInt(process.env.CTRL_PORT || '8787', 10);
let RIDER = process.env.RIDER_TOKEN;
let DRV = process.env.DRIVER_TOKEN;
let MCH = process.env.MERCHANT_TOKEN;
let ADM = process.env.ADMIN_TOKEN;
let DISP = process.env.DISPATCHER_TOKEN;

if (!RIDER || !DRV || !MCH || !ADM || !DISP) {
  console.error('Missing tokens in', envFile, '— run the login step first');
  process.exit(1);
}

const ts = () => new Date().toISOString().slice(11, 19);
const log = (who, ...a) => console.log(`[${ts()}][${who}]`, ...a);

// ─── Auto token refresh (fresh login every 5 min to avoid 401s mid-demo) ────
const CREDS = {
  RIDER: ['rider@ubercole.test', 'rider12345'],
  DRIVER: ['driver@ubercole.test', 'driver12345'],
  MERCHANT: ['merchant@ubercole.test', 'merchant12345'],
  ADMIN: ['admin@ubercole.test', 'admin12345'],
  DISPATCHER: ['dispatcher@ubercole.test', 'dispatcher12345'],
};
async function refreshTokens() {
  for (const [key, [email, pw]] of Object.entries(CREDS)) {
    try {
      const r = await fetch(`${API}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: pw }),
      });
      const d = await r.json();
      const tok = d.accessToken || d.token;
      if (tok) {
        process.env[`${key}_TOKEN`] = tok;
        if (key === 'RIDER') { RIDER = tok; }
        if (key === 'DRIVER') { DRV = tok; }
        if (key === 'MERCHANT') { MCH = tok; }
        if (key === 'ADMIN') { ADM = tok; }
        if (key === 'DISPATCHER') { DISP = tok; }
      }
    } catch (e) { log('AUTH', `refresh failed for ${key}: ${e.message}`); }
  }
  log('AUTH', 'tokens refreshed for all 5 personas');
}
// Refresh immediately at boot, then every 5 minutes; reconnect sockets after
// each refresh so they always authenticate with the newest token.
async function refreshAndReconnect() {
  await refreshTokens();
  if (typeof drvSocket !== 'undefined' && !drvSocket.connected) drvSocket.connect();
  if (typeof mchSocket !== 'undefined' && !mchSocket.connected) mchSocket.connect();
  if (typeof dispSocket !== 'undefined' && !dispSocket.connected) dispSocket.connect();
}
refreshAndReconnect().catch(() => {});
setInterval(() => refreshAndReconnect().catch(() => {}), 5 * 60 * 1000);

// ─── HTTP helper ─────────────────────────────────────────────────────────────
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

// ─── Trip transitions ────────────────────────────────────────────────────────
// OFFLINE STAGING ONLY: never write raw `UPDATE "Trip" SET status` — all
// transitions go through the HTTP endpoints so server CAS guards, TripEvent
// logging, demand cleanup, and realtime fan-out always run.
const TERMINAL_TRIP_STATUSES = new Set([
  'COMPLETED', 'CANCELLED_BY_RIDER', 'CANCELLED_BY_DRIVER', 'CANCELLED_BY_SYSTEM', 'NO_DRIVER_FOUND',
]);

async function cancelActiveRiderTrips(reason = 'orchestrator-reset') {
  const res = await api('GET', '/api/v1/trips?status=active&limit=100', RIDER);
  const trips = Array.isArray(res.data?.trips) ? res.data.trips : [];
  let cancelled = 0;
  for (const trip of trips) {
    if (TERMINAL_TRIP_STATUSES.has(trip.status)) continue;
    // /cancel is role-aware; ARRIVED/IN_PROGRESS are cancellable by system/dispatcher.
    const r = await api('POST', `/api/v1/trips/${trip.id}/cancel`, RIDER, { reason });
    if (r.ok) cancelled++;
  }
  return cancelled;
}

// ─── Driver roaming ──────────────────────────────────────────────────────────
const CENTER = { lat: 36.7538, lng: 3.0588 };
const jitter = (deg = 0.01) => (Math.random() - 0.5) * 2 * deg;
let driverPos = { lat: CENTER.lat + jitter(0.005), lng: CENTER.lng + jitter(0.005) };
let driverHeading = Math.random() * 360;

// ═══════════════════════════════════════════════════════════════════════════
//  DRIVER PERSONA
// ═══════════════════════════════════════════════════════════════════════════
const drvSocket = io(SOCKET, { transports: ['websocket'], auth: (cb) => cb({ token: DRV }), reconnection: true });
const drvState = { tripId: null, phase: 'IDLE', step: 0 };

drvSocket.on('connect', () => {
  log('DRV', `socket ${drvSocket.id}`);
  drvSocket.emit('driver:status', 'ONLINE');
  drvSocket.emit('driver:location', { lat: driverPos.lat, lng: driverPos.lng, heading: driverHeading });
});
drvSocket.on('connect_error', (e) => log('DRV', `socket error: ${e.message}`));

function roamDriver() {
  driverHeading += jitter(20);
  driverPos = {
    lat: Math.max(36.70, Math.min(36.82, driverPos.lat + Math.sin(driverHeading) * 0.0006)),
    lng: Math.max(2.95, Math.min(3.15, driverPos.lng + Math.cos(driverHeading) * 0.0006)),
  };
  if (drvSocket.connected) {
    drvSocket.emit('driver:location', { lat: driverPos.lat, lng: driverPos.lng, heading: driverHeading });
  }
}
setInterval(() => roamDriver(), 3000);

drvSocket.on('trip:offer', async (offer) => {
  log('DRV', `OFFER trip=${offer.tripId} fare=${offer.fare} vtype=${offer.vehicleType}`);
  drvState.tripId = offer.tripId;
  drvState.phase = 'OFFERED';
  drvState.step = 0;
  drvSocket.emit('trip:accept', { tripId: offer.tripId });
  log('DRV', `emit trip:accept ${offer.tripId}`);
});

setInterval(async () => {
  if (!drvState.tripId || drvState.phase === 'IDLE') return;
  drvState.step++;
  // Real production lifecycle (2026-09-25): no psql shortcuts. Mirrors the
  // driver app exactly: MATCHED →(en route, driver:location streams)→ ARRIVED
  // → PIN start → COMPLETE. Exercising the same endpoints the app uses is the
  // point of the live-device audit.
  if (drvState.step === 1) {
    // En route: roamDriver() keeps streaming driver:location to the rider.
    return;
  }
  if (drvState.step === 3) {
    const r = await api('POST', `/api/v1/trips/${drvState.tripId}/arrive`, DRV, {});
    log('DRV', `phase -> ARRIVED: HTTP ${r.status} ${r.ok ? 'OK' : (r.data?.error || JSON.stringify(r.data))}`);
    return;
  }
  if (drvState.step === 5) {
    // PIN flow: the rider sees the PIN on their phone; the sim plays both
    // personas and reads it via the rider token (as the rider would relay it).
    const view = await api('GET', `/api/v1/trips/${drvState.tripId}`, RIDER);
    const pin = view.data?.trip?.startPin;
    const r = await api('POST', `/api/v1/trips/${drvState.tripId}/start`, DRV, pin ? { pin } : {});
    log('DRV', `phase -> IN_PROGRESS: HTTP ${r.status} ${r.ok ? 'OK' : (r.data?.error || JSON.stringify(r.data))}${pin ? ` (PIN ${pin})` : ' (legacy)'}`);
    return;
  }
  if (drvState.step >= 7) {
    const r = await api('POST', `/api/v1/trips/${drvState.tripId}/complete`, DRV, {});
    log('DRV', `phase -> COMPLETE: HTTP ${r.status} ${r.ok ? 'OK' : (r.data?.error || JSON.stringify(r.data))}`);
    log('DRV', `trip ${drvState.tripId} complete`);
    drvState.tripId = null;
    drvState.phase = 'IDLE';
    drvState.step = 0;
  }
}, 4000);

// ═══════════════════════════════════════════════════════════════════════════
//  MERCHANT PERSONA
// ═══════════════════════════════════════════════════════════════════════════
const mchSocket = io(SOCKET, { transports: ['websocket'], auth: (cb) => cb({ token: MCH }), reconnection: true });
mchSocket.on('connect', () => log('MCH', `socket ${mchSocket.id}`));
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

// ═══════════════════════════════════════════════════════════════════════════
//  DISPATCHER PERSONA (passive — list-only)
// ═══════════════════════════════════════════════════════════════════════════
const dispSocket = io(SOCKET, { transports: ['websocket'], auth: (cb) => cb({ token: DISP }), reconnection: true });
dispSocket.on('connect', () => log('DISP', `socket ${dispSocket.id}`));

// ═══════════════════════════════════════════════════════════════════════════
//  ADMIN PERSONA (HTTP-only)
// ═══════════════════════════════════════════════════════════════════════════
async function adminStats() {
  const [stats, trips, drivers, payments] = await Promise.all([
    api('GET', '/api/v1/admin/stats', ADM),
    api('GET', '/api/v1/admin/trips?limit=5', ADM),
    api('GET', '/api/v1/admin/drivers?limit=5', ADM),
    api('GET', '/api/v1/admin/payments?limit=5', ADM),
  ]);
  return {
    stats: stats.data,
    trips: trips.data,
    drivers: drivers.data,
    payments: payments.data,
  };
}

// ═══════════════════════════════════════════════════════════════════════════
//  STATE
// ═══════════════════════════════════════════════════════════════════════════
const platformState = {
  activeTripId: null,
  activeOrderId: null,
  ridesRequested: 0,
  ordersCreated: 0,
  startTime: Date.now(),
};

// ═══════════════════════════════════════════════════════════════════════════
//  USE-CASE ACTIONS  ("on press button" handlers)
// ═══════════════════════════════════════════════════════════════════════════
async function actionTriggerRide(opts = {}) {
  const vtype = opts.vehicleType || 'ECONOMY';
  const payment = opts.paymentMethod || 'CASH';
  // Cancel any active rider trip first via the server-authoritative endpoint.
  try {
    await cancelActiveRiderTrips('orchestrator-new-ride');
  } catch {}
  const body = {
    pickupAddress: opts.pickupAddress || 'Didouche Mourad, Algiers',
    pickupLat: opts.pickupLat || 36.765,
    pickupLng: opts.pickupLng || 3.058,
    destinationAddress: opts.destinationAddress || 'Place des Martyrs, Algiers',
    destinationLat: opts.destinationLat || 36.7863,
    destinationLng: opts.destinationLng || 3.0607,
    vehicleType: vtype,
    paymentMethod: payment,
  };
  const r = await api('POST', '/api/v1/trips/', RIDER, body);
  if (r.ok) {
    platformState.activeTripId = r.data.trip.id;
    platformState.ridesRequested++;
    log('RIDER', `requested ${vtype}/${payment} trip=${r.data.trip.id} fare=${r.data.trip.fareEstimate}`);
    return { ok: true, tripId: r.data.trip.id, fare: r.data.trip.fareEstimate };
  }
  return { ok: false, error: r.data?.error || 'unknown', status: r.status };
}

async function actionTriggerRidePremium() {
  return actionTriggerRide({ vehicleType: 'PREMIUM', paymentMethod: 'WALLET' });
}

async function actionTriggerRideCancel() {
  if (!platformState.activeTripId) return { ok: false, error: 'no active trip' };
  const r = await api('POST', `/api/v1/trips/${platformState.activeTripId}/cancel`, RIDER, { reason: 'rider-cancel-demo' });
  if (r.ok) {
    log('RIDER', `cancelled trip ${platformState.activeTripId}`);
    platformState.activeTripId = null;
    return { ok: true };
  }
  return { ok: false, error: r.data?.error || 'unknown' };
}

async function actionTriggerOrder() {
  // Create a delivery order as a rider
  const r = await api('POST', '/api/v1/deliveries/', RIDER, {
    pickupAddress: 'Restaurant Le Tantonville, Algiers',
    pickupLat: 36.772, pickupLng: 3.060,
    dropoffAddress: 'Hydra, Algiers',
    dropoffLat: 36.745, dropoffLng: 3.040,
    itemDescription: 'Food delivery demo order',
    itemValue: 1200,
  });
  if (r.ok) {
    platformState.activeOrderId = r.data.id || r.data.delivery?.id;
    platformState.ordersCreated++;
    log('RIDER', `created delivery order ${platformState.activeOrderId}`);
    return { ok: true, orderId: platformState.activeOrderId };
  }
  return { ok: false, error: r.data?.error || 'unknown', status: r.status };
}

async function actionAdminStats() {
  const stats = await adminStats();
  log('ADMIN', `stats fetched: ${JSON.stringify(stats.stats).slice(0, 200)}`);
  return { ok: true, stats };
}

async function actionDispatchReassign() {
  // For demo, just list available drivers (the real reassign needs an active trip)
  const r = await api('GET', '/api/v1/dispatch/drivers', DISP);
  const drivers = r.data?.drivers || r.data || [];
  log('DISP', `available drivers: ${drivers.length}`);
  return { ok: true, driverCount: drivers.length };
}

async function actionRunAll() {
  log('ORCHESTRATOR', '=== running all use cases ===');
  const r1 = await actionTriggerRide();
  await new Promise(r => setTimeout(r, 6000));
  const r2 = await actionTriggerOrder();
  await new Promise(r => setTimeout(r, 4000));
  const r3 = await actionAdminStats();
  await new Promise(r => setTimeout(r, 2000));
  const r4 = await actionDispatchReassign();
  log('ORCHESTRATOR', '=== done ===');
  return { ride: r1, order: r2, admin: r3, dispatch: r4 };
}

// Real-world "platform day" simulation — narrated end-to-end scenario that
// exercises every persona the way a real operating day would unfold.
async function actionSimulateDay() {
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  const narrate = (msg) => log('DAY', `── ${msg}`);
  const result = { steps: [] };
  const step = (name, data) => { result.steps.push({ name, ...data }); narrate(name); };

  narrate('08:00 — Morning rush hour begins. Driver goes ONLINE in Algiers centre.');
  drvSocket.emit('driver:status', 'ONLINE');
  await wait(1500);

  narrate('08:05 — Rider #1 hails an ECONOMY ride (Didouche Mourad → Place des Martyrs).');
  const ride1 = await actionTriggerRide();
  step('ride-economy', ride1);
  await wait(12000); // offer → accept → arriving

  narrate('08:07 — Rider #2 (simulated) orders a food delivery. Merchant will auto-fulfil.');
  const order = await actionTriggerOrder();
  step('delivery-order', order);

  narrate('08:10 — Dispatcher checks fleet coverage for the zone.');
  const disp = await actionDispatchReassign();
  step('dispatch-check', disp);
  await wait(10000);

  narrate('08:15 — Admin opens the live ops dashboard (platform snapshot #1).');
  const snap1 = await adminStats();
  step('admin-snapshot-1', { ok: true, stats: snap1.stats?.stats || snap1.stats });
  await wait(15000); // let ride #1 and delivery progress

  narrate('08:20 — Rider #3 hails a PREMIUM ride paying with WALLET.');
  const ride2 = await actionTriggerRidePremium();
  step('ride-premium', ride2);
  await wait(10000);

  narrate('08:22 — Rider #3 changes their mind and cancels while en route.');
  const cancel = await actionTriggerRideCancel();
  step('ride-cancel', cancel);

  narrate('08:25 — Admin reviews payments + trips after the morning wave (snapshot #2).');
  const snap2 = await adminStats();
  step('admin-snapshot-2', { ok: true, stats: snap2.stats?.stats || snap2.stats });

  narrate('09:00 — Morning shift complete. Driver stays ONLINE; platform idle & healthy.');
  const done = await adminStats();
  return { ok: true, summary: { rides: [ride1, ride2], order, cancel, dispatch: disp, finalStats: done.stats?.stats } , ...result };
}

async function actionReset() {
  try {
    await cancelActiveRiderTrips('orchestrator-reset');
    log('RESET', 'cancelled all active rider trips');
  } catch (e) { log('RESET', e.message); }
  platformState.activeTripId = null;
  platformState.activeOrderId = null;
  return { ok: true };
}

const ACTIONS = {
  'trigger-ride': actionTriggerRide,
  'trigger-ride-premium': actionTriggerRidePremium,
  'trigger-ride-cancel': actionTriggerRideCancel,
  'trigger-order': actionTriggerOrder,
  'trigger-admin-stats': actionAdminStats,
  'trigger-dispatch': actionDispatchReassign,
  'run-all': actionRunAll,
  'simulate-day': actionSimulateDay,
  'reset': actionReset,
};

// ═══════════════════════════════════════════════════════════════════════════
//  CONTROL HTTP SERVER (on-press button API)
// ═══════════════════════════════════════════════════════════════════════════
const server = http.createServer(async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  const url = new URL(req.url, `http://localhost:${CTRL_PORT}`);

  if (url.pathname === '/status' && req.method === 'GET') {
    res.writeHead(200);
    return res.end(JSON.stringify({
      uptime: Math.floor((Date.now() - platformState.startTime) / 1000),
      ridesRequested: platformState.ridesRequested,
      ordersCreated: platformState.ordersCreated,
      activeTripId: platformState.activeTripId,
      activeOrderId: platformState.activeOrderId,
      driver: {
        socketConnected: drvSocket.connected,
        pos: driverPos,
        state: drvState,
      },
      merchant: { socketConnected: mchSocket.connected },
      dispatcher: { socketConnected: dispSocket.connected },
    }, null, 2));
  }

  if (url.pathname === '/control' && req.method === 'POST') {
    let body = '';
    req.on('data', (c) => body += c);
    req.on('end', async () => {
      try {
        const { action, params } = JSON.parse(body || '{}');
        const handler = ACTIONS[action];
        if (!handler) {
          res.writeHead(404);
          return res.end(JSON.stringify({ error: `unknown action '${action}'`, actions: Object.keys(ACTIONS) }));
        }
        const result = await handler(params || {});
        res.writeHead(200);
        res.end(JSON.stringify({ action, result }));
      } catch (e) {
        res.writeHead(500);
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  if (url.pathname === '/control' && req.method === 'GET') {
    res.writeHead(200);
    return res.end(JSON.stringify({
      actions: Object.keys(ACTIONS),
      usage: {
        method: 'POST /control',
        body: { action: 'trigger-ride' /* or run-all, reset, ... */, params: {} },
        example: `curl -X POST http://localhost:${CTRL_PORT}/control -H 'Content-Type: application/json' -d '{"action":"trigger-ride"}'`,
      },
    }, null, 2));
  }

  res.writeHead(404);
  res.end(JSON.stringify({ error: 'not found', path: url.pathname }));
});

server.listen(CTRL_PORT, '0.0.0.0', () => {
  log('ORCHESTRATOR', `control server listening on :${CTRL_PORT}`);
  log('ORCHESTRATOR', `endpoints: GET /status, GET /control, POST /control {"action":"..."}`);
  log('ORCHESTRATOR', `actions: ${Object.keys(ACTIONS).join(', ')}`);
});

// ═══════════════════════════════════════════════════════════════════════════
//  BOOT
// ═══════════════════════════════════════════════════════════════════════════
log('BOOT', 'platform orchestrator started');
log('BOOT', `API=${API}  SOCKET=${SOCKET}`);

process.on('SIGINT', async () => {
  log('BOOT', 'shutting down');
  drvSocket.emit('driver:status', 'OFFLINE');
  drvSocket.disconnect();
  mchSocket.disconnect();
  dispSocket.disconnect();
  server.close();
  setTimeout(() => process.exit(0), 500);
});
process.on('SIGTERM', () => process.emit('SIGINT'));
