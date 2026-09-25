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
const API = process.env.API_BASE || 'http://localhost:3005';
const SOCKET = process.env.SOCKET_BASE || 'http://localhost:3006';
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

// Walk trip phases: DRIVER_ARRIVING -> ARRIVED -> IN_PROGRESS -> complete
// We use direct DB updates for the middle phases because the deployed stg
// backend image doesn't expose /trips/{id}/sim-advance. The rider app polls
// the trip endpoint every 2-3s, so status changes show up there. We use
// the psql CLI since the `pg` npm module isn't installed in this workspace.
const { execFile } = require('child_process');

function psqlQuery(sql) {
  return new Promise((resolve, reject) => {
    execFile('psql', [
      '-h', 'localhost', '-p', '5433', '-U', 'ubercole', '-d', 'ubercole_staging',
      '-tAc', sql,
    ], { env: { ...process.env, PGPASSWORD: 'ubercole_stg_pw' } }, (err, stdout) => {
      if (err) reject(err); else resolve(stdout.trim());
    });
  });
}

async function advanceViaDb(tripId, status) {
  try {
    // Status is a known-safe enum string from our own code
    const safe = String(status).replace(/[^A-Z_]/g, '');
    const safeId = String(tripId).replace(/[^a-zA-Z0-9_-]/g, '');
    await psqlQuery(`UPDATE "Trip" SET status = '${safe}' WHERE id = '${safeId}'`);
    return true;
  } catch (e) {
    log('DRV', `psql update failed: ${e.message}`);
    return false;
  }
}

setInterval(async () => {
  if (!drvState.tripId || drvState.phase === 'IDLE') return;
  drvState.step++;
  // Step 1 (3s): DRIVER_ARRIVING
  // Step 3 (10s): ARRIVED
  // Step 5 (18s): IN_PROGRESS
  // Step 7 (28s): COMPLETE (via HTTP)
  const phases = [
    { t: 1, name: 'DRIVER_ARRIVING' },
    { t: 3, name: 'ARRIVED' },
    { t: 5, name: 'IN_PROGRESS' },
    { t: 7, name: 'COMPLETE' },
  ];
  const ph = phases.find(p => p.t === drvState.step);
  if (!ph) return;
  if (ph.name === 'COMPLETE') {
    const r = await api('POST', `/api/v1/trips/${drvState.tripId}/complete`, DRV, {});
    log('DRV', `phase -> ${ph.name}: HTTP ${r.status} ${r.ok ? 'OK' : (r.data?.error || '')}`);
    log('DRV', `trip ${drvState.tripId} sequence complete`);
    drvState.tripId = null;
    drvState.phase = 'IDLE';
    drvState.step = 0;
  } else {
    const ok = await advanceViaDb(drvState.tripId, ph.name);
    log('DRV', `phase -> ${ph.name}: DB ${ok ? 'OK' : 'FAILED'}`);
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
