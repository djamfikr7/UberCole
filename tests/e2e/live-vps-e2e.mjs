/**
 * live-vps-e2e.mjs — real-world end-to-end ride test against a deployed UberCole API.
 *
 * Uses the same REST + Socket.IO contracts as the rider/driver mobile apps:
 * login -> driver ONLINE + GEO location -> rider requests ride -> driver receives
 * trip:offer and accepts -> en-route -> arrived -> cancel/no-show grace guard ->
 * PIN start -> cash completion -> assertion that NO_DRIVER_FOUND never occurs.
 *
 * Usage (on the VPS, where localhost:3001/3002 are the live API + socket):
 *   node tests/e2e/live-vps-e2e.mjs
 *
 * Env overrides:
 *   E2E_API (default http://127.0.0.1:3001)
 *   E2E_SOCKET (default http://127.0.0.1:3002)
 *   E2E_REPORT (optional JSON output path)
 *   E2E_RIDER_EMAIL / E2E_RIDER_PASSWORD
 *   E2E_DRIVER_EMAIL / E2E_DRIVER_PASSWORD
 *   E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD
 *   E2E_PICKUP_LAT / E2E_PICKUP_LNG (defaults to Algiers city centre)
 */

import { io } from 'socket.io-client';
import { writeFileSync } from 'node:fs';

const API = process.env.E2E_API || 'http://127.0.0.1:3001';
const SOCKET = process.env.E2E_SOCKET || 'http://127.0.0.1:3002';
const PICKUP_LAT = Number(process.env.E2E_PICKUP_LAT || 36.7538);
const PICKUP_LNG = Number(process.env.E2E_PICKUP_LNG || 3.0588);
const DEST_LAT = Number(process.env.E2E_DEST_LAT || 36.7620);
const DEST_LNG = Number(process.env.E2E_DEST_LNG || 3.0550);

const CREDENTIALS = {
  rider: { email: process.env.E2E_RIDER_EMAIL || 'rider@ubercole.test', password: process.env.E2E_RIDER_PASSWORD || 'rider12345' },
  driver: { email: process.env.E2E_DRIVER_EMAIL || 'biker@ubercole.test', password: process.env.E2E_DRIVER_PASSWORD || 'driver12345' },
  admin: { email: process.env.E2E_ADMIN_EMAIL || 'admin@ubercole.test', password: process.env.E2E_ADMIN_PASSWORD || 'admin12345' },
};

const results = [];
const events = { rider: [], driver: [] };
const startedAt = new Date().toISOString();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(method, path, token, body) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const t0 = Date.now();
  const res = await fetch(`${API}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json, ms: Date.now() - t0 };
}

function step(name, ok, detail, ms = 0) {
  results.push({ name, ok: Boolean(ok), detail, ms });
  console.log(`${ok ? 'PASS' : 'FAIL'} [${name}] ${detail} (${ms}ms)`);
}

function waitForEvent(socket, event, timeoutMs, label = event) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timed out waiting for ${label} after ${timeoutMs}ms`));
    }, timeoutMs);
    const handler = (payload) => {
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(payload);
    };
    socket.on(event, handler);
  });
}

function connectSocket(token, tag) {
  return new Promise((resolve, reject) => {
    const socket = io(SOCKET, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: false,
      timeout: 15000,
    });
    const timer = setTimeout(() => {
      socket.disconnect();
      reject(new Error(`${tag} socket connect timed out`));
    }, 15000);
    socket.on('connect', () => {
      clearTimeout(timer);
      console.log(`INFO [${tag} socket] connected as ${socket.id}`);
      resolve(socket);
    });
    socket.on('connect_error', (err) => {
      clearTimeout(timer);
      reject(new Error(`${tag} socket connect_error: ${err.message}`));
    });
  });
}

async function pollTrip(tripId, token, wanted, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  let last;
  while (Date.now() < deadline) {
    const r = await api('GET', `/api/v1/trips/${tripId}`, token);
    last = r.json?.trip ?? r.json;
    const status = last?.status ?? r.json?.status;
    if (Array.isArray(wanted) ? wanted.includes(status) : status === wanted) return last;
    if (status === 'NO_DRIVER_FOUND') return last;
    await sleep(400);
  }
  throw new Error(`Trip did not reach ${wanted}; last status=${last?.status ?? 'unknown'}`);
}

async function main() {
  let driverSocket, riderSocket, tripId;
  let originalDriverStatus = null;
  let originalDriverPos = null;

  try {
    // 1. Deployment health + gates
    {
      const t0 = Date.now();
      const live = await api('GET', '/health/live');
      const ready = await api('GET', '/health/ready');
      step('health', live.status === 200 && ready.json?.checks?.postgres === 'ok' && ready.json?.checks?.redis === 'ok',
        `live=${live.status} ready=${JSON.stringify(ready.json?.checks)}`, Date.now() - t0);
    }
    {
      const r = await api('GET', '/docs');
      step('docs_prod_gate', r.status === 404, `GET /docs -> ${r.status} (expected 404)`, r.ms);
    }
    {
      const r = await api('GET', '/api/v1/admin-ext/feature-flags/public');
      step('flags_public', r.status === 200, `flags=${Object.keys(r.json?.flags ?? r.json ?? {}).length}`, r.ms);
    }
    {
      const r = await api('GET', '/api/v1/trips');
      step('trips_default_deny', r.status === 401, `unauthenticated GET /trips -> ${r.status}`, r.ms);
    }

    // 2. Logins
    const tokens = {};
    for (const role of ['rider', 'driver', 'admin']) {
      const r = await api('POST', '/api/v1/auth/login', undefined, CREDENTIALS[role]);
      tokens[role] = r.json?.accessToken;
      step(`login_${role}`, r.status === 200 && Boolean(tokens[role]), `${CREDENTIALS[role].email} -> ${r.status}`, r.ms);
      if (!tokens[role]) throw new Error(`Login failed for ${role}`);
    }

    // 3. Driver socket: ONLINE + GEO near the rider's pickup
    // Remember the real driver's status/position so the harness can restore it.
    const before = await api('GET', '/api/v1/admin/drivers?limit=100', tokens.admin);
    const driverRow = (before.json?.drivers ?? []).find((d) =>
      d.user?.email === CREDENTIALS.driver.email || d.userId === 'bikeruser0000000000000001');
    originalDriverStatus = driverRow?.status ?? null;
    originalDriverPos = driverRow?.currentLat != null && driverRow?.currentLng != null
      ? { lat: Number(driverRow.currentLat), lng: Number(driverRow.currentLng) }
      : null;

    driverSocket = await connectSocket(tokens.driver, 'driver');
    driverSocket.on('trip:offer', (p) => events.driver.push({ event: 'trip:offer', payload: p }));
    driverSocket.on('driver:status', (p) => events.driver.push({ event: 'driver:status', payload: p }));
    driverSocket.emit('driver:status', { status: 'ONLINE' });
    await sleep(600);
    driverSocket.emit('driver:location', { lat: PICKUP_LAT, lng: PICKUP_LNG, heading: 45 });
    await sleep(1400);
    step('driver_geo_publish', true, `driver ${CREDENTIALS.driver.email} ONLINE and GEO at ${PICKUP_LAT},${PICKUP_LNG}`);

    // 4. Rider socket: watch for match failure / status updates / notifications
    riderSocket = await connectSocket(tokens.rider, 'rider');
    for (const ev of ['match:failed', 'match:found', 'trip:status', 'notification:new', 'trip:error']) {
      riderSocket.on(ev, (p) => events.rider.push({ event: ev, payload: p }));
    }

    // 5. Rider requests a real BIKE trip (matching the online driver's vehicle)
    const create = await api('POST', '/api/v1/trips', tokens.rider, {
      pickupLat: PICKUP_LAT,
      pickupLng: PICKUP_LNG,
      pickupAddress: 'Rue Didouche Mourad, Alger (E2E)',
      destinationLat: DEST_LAT,
      destinationLng: DEST_LNG,
      destinationAddress: 'Place des Martyrs, Casbah, Alger (E2E)',
      vehicleType: 'BIKE',
      paymentMethod: 'CASH',
    });
    const trip = create.json?.trip ?? create.json;
    tripId = trip?.id;
    step('create_trip', create.status === 201 && Boolean(tripId) && trip?.status !== 'NO_DRIVER_FOUND',
      `status=${create.status} tripId=${tripId} state=${trip?.status ?? 'n/a'} vehicle=${trip?.vehicleType ?? 'n/a'}`, create.ms);
    if (!tripId) throw new Error(`Trip create failed: ${JSON.stringify(create.json)}`);
    if (trip?.status === 'NO_DRIVER_FOUND') throw new Error('Trip immediately marked NO_DRIVER_FOUND');

    // 6. Driver receives offer and accepts
    let offer;
    try {
      const offerEvent = events.driver.find((e) => e.event === 'trip:offer' && e.payload?.tripId === tripId)
        || { event: 'trip:offer', payload: await waitForEvent(driverSocket, 'trip:offer', 25000) };
      offer = offerEvent.payload;
      if (offer?.tripId !== tripId) throw new Error(`Offer for different trip: ${offer?.tripId}`);
    } catch (err) {
      // Collect any event that would explain the failure
      const statuses = events.rider.filter((e) => e.event === 'match:failed' || e.event === 'notification:new').map((e) => e.event);
      throw new Error(`${err.message}; rider events=${JSON.stringify(statuses)}`);
    }
    step('driver_received_offer', true, `trip:offer for ${tripId}`);

    driverSocket.emit('trip:accept', { tripId });
    const matched = await pollTrip(tripId, tokens.rider, ['MATCHED', 'NO_DRIVER_FOUND', 'CANCELLED_BY_SYSTEM'], 20000);
    step('matched_not_no_driver_found', matched?.status === 'MATCHED',
      `trip state=${matched?.status} driverId=${matched?.driverId ?? 'none'}`, 0);
    if (matched?.status !== 'MATCHED') throw new Error(`Matching did not produce MATCHED: ${matched?.status}`);

    // 7. En route -> arrived
    const enRoute = await api('POST', `/api/v1/trips/${tripId}/en-route`, tokens.driver);
    step('en_route', enRoute.status === 200 && (enRoute.json?.trip?.status ?? enRoute.json?.status) === 'DRIVER_ARRIVING',
      `${enRoute.status} state=${enRoute.json?.trip?.status ?? enRoute.json?.status}`, enRoute.ms);

    const arrived = await api('POST', `/api/v1/trips/${tripId}/arrive`, tokens.driver);
    step('arrived', arrived.status === 200 && (arrived.json?.trip?.status ?? arrived.json?.status) === 'ARRIVED',
      `${arrived.status} state=${arrived.json?.trip?.status ?? arrived.json?.status}`, arrived.ms);

    // 8. T-01: rider cancel during grace -> 409 CANCEL_GRACE_ACTIVE; driver no-show during grace -> 409
    const cancel = await api('POST', `/api/v1/trips/${tripId}/cancel`, tokens.rider, { reason: 'E2E grace check' });
    step('cancel_grace_guard', cancel.status === 409 && cancel.json?.error === 'CANCEL_GRACE_ACTIVE',
      `${cancel.status} ${cancel.json?.error ?? ''} retryAfterSeconds=${cancel.json?.details?.retryAfterSeconds ?? 'n/a'}`, cancel.ms);

    const noShow = await api('POST', `/api/v1/trips/${tripId}/no-show`, tokens.driver);
    step('no_show_grace_guard', noShow.status === 409 && noShow.json?.error === 'NO_SHOW_GRACE_ACTIVE',
      `${noShow.status} ${noShow.json?.error ?? ''} retryAfterSeconds=${noShow.json?.details?.retryAfterSeconds ?? 'n/a'}`, noShow.ms);

    // 9. PIN start + cash completion
    const riderView = await api('GET', `/api/v1/trips/${tripId}`, tokens.rider);
    const pin = riderView.json?.trip?.startPin ?? riderView.json?.startPin;
    const start = await api('POST', `/api/v1/trips/${tripId}/start`, tokens.driver, { pin });
    step('pin_start', start.status === 200 && (start.json?.trip?.status ?? start.json?.status) === 'IN_PROGRESS',
      `${start.status} state=${start.json?.trip?.status ?? start.json?.status}`, start.ms);

    const complete = await api('POST', `/api/v1/trips/${tripId}/complete`, tokens.driver);
    step('complete_cash', complete.status === 200 && (complete.json?.trip?.status ?? complete.json?.status) === 'COMPLETED',
      `${complete.status} state=${complete.json?.trip?.status ?? complete.json?.status} payment=${complete.json?.payment?.status ?? 'n/a'}`, complete.ms);

    const confirm = await api('POST', `/api/v1/payments/${tripId}/confirm`, tokens.driver);
    step('confirm_cash', confirm.status === 200 && confirm.json?.confirmed === true,
      `${confirm.status} confirmed=${confirm.json?.confirmed} earning=${confirm.json?.driverEarning ?? 'n/a'}`, confirm.ms);

    // 10. Admin active trips list (A-01 / T-05)
    const active = await api('GET', '/api/v1/trips?status=active&limit=5', tokens.admin);
    step('admin_active_trips', active.status === 200 && Array.isArray(active.json?.trips ?? active.json?.data),
      `${active.status} count=${(active.json?.trips ?? active.json?.data ?? []).length}`, active.ms);

    // 11. The core user question: no NO_DRIVER_FOUND / match:failed / "No driver found. Try again later."
    const matchFailed = events.rider.filter((e) => e.event === 'match:failed');
    const noDriverNotifications = events.rider.filter((e) =>
      e.event === 'notification:new' && JSON.stringify(e.payload).includes('NO_DRIVER_FOUND'));
    const finalTrip = await api('GET', `/api/v1/trips/${tripId}`, tokens.rider);
    const finalStatus = finalTrip.json?.trip?.status ?? finalTrip.json?.status;
    step('no_driver_not_found', finalStatus === 'COMPLETED' && matchFailed.length === 0 && noDriverNotifications.length === 0,
      `final=${finalStatus} match:failed=${matchFailed.length} NO_DRIVER_FOUND notifications=${noDriverNotifications.length}`, finalTrip.ms);
  } catch (err) {
    step('fatal', false, err.message);
  } finally {
    if (driverSocket) {
      try {
        if (originalDriverStatus) {
          driverSocket.emit('driver:status', { status: originalDriverStatus });
          await sleep(500);
        }
        if (originalDriverPos) driverSocket.emit('driver:location', { lat: originalDriverPos.lat, lng: originalDriverPos.lng });
      } catch {}
      driverSocket.disconnect();
    }
    if (riderSocket) riderSocket.disconnect();
    const passed = results.filter((r) => r.ok).length;
    const failed = results.filter((r) => !r.ok).length;
    const report = {
      startedAt,
      finishedAt: new Date().toISOString(),
      api: API,
      socket: SOCKET,
      tripId,
      passed,
      failed,
      results,
      riderEvents: events.rider,
      driverEvents: events.driver,
    };
    console.log(`\nSUMMARY: ${passed} passed, ${failed} failed, tripId=${tripId}`);
    if (process.env.E2E_REPORT) {
      writeFileSync(process.env.E2E_REPORT, JSON.stringify(report, null, 2));
      console.log(`Report written to ${process.env.E2E_REPORT}`);
    }
    process.exit(failed > 0 ? 1 : 0);
  }
}

main();
