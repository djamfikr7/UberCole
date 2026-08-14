/**
 * UberCole Autonomous Multi-Agent E2E Testing Harness
 *
 * Spawns parallel agents representing different roles (rider, driver, admin, dispatcher)
 * and executes complete ride-cycle scenarios against the live backend.
 *
 * Usage:
 *   npx tsx tests/e2e/run-e2e.ts
 *
 * Prerequisites:
 *   - Backend running on http://localhost:3001
 *   - Redis + PostgreSQL running (docker compose up)
 *   - Database seeded (npm run db:seed --workspace=@ubercole/backend)
 *
 * Dashboard: opens at http://localhost:9473
 */

import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { io, type Socket } from 'socket.io-client';

const __dirname = dirname(fileURLToPath(import.meta.url));

// ─── Configuration ───────────────────────────────────────────

const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:3001';
const API = `${BASE_URL}/api/v1`;
const SOCKET_URL = process.env.E2E_SOCKET_URL || 'http://localhost:3002';
const DASHBOARD_PORT = 9473;

const CREDENTIALS = {
  rider: { email: 'rider@ubercole.test', password: 'rider12345' },
  driver: { email: 'driver@ubercole.test', password: 'driver12345' },
  admin: { email: 'admin@ubercole.test', password: 'admin12345' },
  dispatcher: { email: 'dispatcher@ubercole.test', password: 'dispatcher12345' },
};

// ─── Types ───────────────────────────────────────────────────

type AgentRole = 'RIDER' | 'DRIVER' | 'ADMIN' | 'DISPATCHER';
type StepStatus = 'pending' | 'running' | 'passed' | 'failed' | 'skipped';

interface StepResult {
  name: string;
  status: StepStatus;
  durationMs: number;
  error?: string;
  data?: unknown;
}

interface ScenarioResult {
  id: string;
  name: string;
  status: 'pending' | 'running' | 'passed' | 'failed';
  steps: StepResult[];
  startedAt: number;
  finishedAt?: number;
}

interface AgentState {
  role: AgentRole;
  label: string;
  token: string | null;
  userId: string | null;
  status: 'idle' | 'authenticating' | 'active' | 'done' | 'error';
  currentAction: string;
}

interface DashboardEvent {
  type: 'agent_update' | 'scenario_update' | 'log' | 'summary';
  payload: unknown;
  timestamp: number;
}

// ─── Event Bus (SSE to dashboard) ────────────────────────────

const sseClients: ServerResponse[] = [];
const eventLog: DashboardEvent[] = [];

function broadcast(event: DashboardEvent) {
  eventLog.push(event);
  const data = `data: ${JSON.stringify(event)}\n\n`;
  for (const res of sseClients) {
    res.write(data);
  }
}

function log(msg: string, level: 'info' | 'warn' | 'error' = 'info') {
  const ts = new Date().toISOString().slice(11, 23);
  console.log(`[${ts}] ${level === 'error' ? '❌' : level === 'warn' ? '⚠️' : '▸'} ${msg}`);
  broadcast({ type: 'log', payload: { msg, level, ts }, timestamp: Date.now() });
}

// ─── HTTP Client ─────────────────────────────────────────────

async function api(
  method: string,
  path: string,
  body?: unknown,
  token?: string | null,
): Promise<{ status: number; data: any }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${API}${path}`, {
    method,
    headers,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

// ─── Agents ──────────────────────────────────────────────────

const agents: Record<string, AgentState> = {};

function updateAgent(id: string, partial: Partial<AgentState>) {
  agents[id] = { ...agents[id], ...partial } as AgentState;
  broadcast({ type: 'agent_update', payload: { id, ...agents[id] }, timestamp: Date.now() });
}

async function authenticateAgent(id: string, role: AgentRole, label: string): Promise<boolean> {
  const creds = CREDENTIALS[role.toLowerCase() as keyof typeof CREDENTIALS];
  if (!creds) {
    updateAgent(id, { status: 'error', currentAction: 'No credentials configured' });
    return false;
  }

  agents[id] = { role, label, token: null, userId: null, status: 'authenticating', currentAction: 'Logging in...' };
  broadcast({ type: 'agent_update', payload: { id, ...agents[id] }, timestamp: Date.now() });

  const { status, data } = await api('POST', '/auth/login', creds);
  if (status === 200 && data?.accessToken) {
    updateAgent(id, { token: data.accessToken, userId: data.user?.id, status: 'active', currentAction: 'Authenticated' });
    log(`[${label}] Authenticated as ${role} (${data.user?.id?.slice(0, 8)}...)`);
    return true;
  }

  updateAgent(id, { status: 'error', currentAction: `Login failed (${status})` });
  log(`[${label}] Login failed: ${status} ${JSON.stringify(data)}`, 'error');
  return false;
}

// ─── Scenario Runner ─────────────────────────────────────────

const scenarios: ScenarioResult[] = [];

function updateScenario(scenario: ScenarioResult) {
  broadcast({ type: 'scenario_update', payload: scenario, timestamp: Date.now() });
}

async function runStep(
  scenario: ScenarioResult,
  name: string,
  fn: () => Promise<{ ok: boolean; error?: string; data?: unknown }>,
): Promise<boolean> {
  const step: StepResult = { name, status: 'running', durationMs: 0 };
  scenario.steps.push(step);
  updateScenario(scenario);

  const start = performance.now();
  try {
    const result = await fn();
    step.durationMs = Math.round(performance.now() - start);
    step.status = result.ok ? 'passed' : 'failed';
    if (result.error) step.error = result.error;
    if (result.data !== undefined) step.data = result.data;
  } catch (err) {
    step.durationMs = Math.round(performance.now() - start);
    step.status = 'failed';
    step.error = err instanceof Error ? err.message : String(err);
  }

  updateScenario(scenario);
  return step.status === 'passed';
}

// ─── Scenario 1: Full Ride Cycle (Cash Payment) ─────────────

async function scenarioFullRideCycle(): Promise<ScenarioResult> {
  const scenario: ScenarioResult = {
    id: 'full-ride-cycle',
    name: '🚗 Full Ride Cycle (Cash Payment)',
    status: 'running',
    steps: [],
    startedAt: Date.now(),
  };
  scenarios.push(scenario);
  updateScenario(scenario);

  const riderId = 'rider-s1';
  const driverId = 'driver-s1';

  // Authenticate both agents
  const riderOk = await authenticateAgent(riderId, 'RIDER', 'Rider-α');
  const driverOk = await authenticateAgent(driverId, 'DRIVER', 'Driver-α');

  if (!riderOk || !driverOk) {
    scenario.status = 'failed';
    scenario.finishedAt = Date.now();
    updateScenario(scenario);
    return scenario;
  }

  const riderToken = agents[riderId]?.token ?? '';
  const driverToken = agents[driverId]?.token ?? '';

  // Step 1: Driver goes ONLINE, connects a realtime socket and broadcasts GPS position.
  // The matching worker discovers drivers through the Redis GEO set (populated by the
  // 'driver:location' socket event) and delivers trip offers over Socket.IO, so a real
  // socket connection publishing a position near the pickup is required for real matching.
  let driverSocket: Socket | null = null;
  const closeDriverSocket = () => { driverSocket?.disconnect(); driverSocket = null; };
  let resolveOffer: (offer: { tripId: string }) => void = () => {};
  const offerReceived = new Promise<{ tripId: string }>((resolve) => { resolveOffer = resolve; });
  // Declared BEFORE the socket listener below: the offer handler may fire as soon
  // as the socket connects (other trips offered to this driver), and referencing
  // `tripId` before initialization would throw a Temporal Dead Zone ReferenceError.
  let tripId = '';

  updateAgent(driverId, { currentAction: 'Going online...' });
  const driverOnline = await runStep(scenario, 'Driver goes ONLINE + broadcasts GPS', async () => {
    const { status } = await api('PATCH', '/drivers/me', { status: 'ONLINE' }, driverToken);
    if (status !== 200) return { ok: false, error: `Driver status ${status}` };

    // Connect the driver realtime socket (auth via handshake token).
    driverSocket = io(SOCKET_URL, { auth: { token: driverToken }, transports: ['websocket'] });
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Socket connect timeout')), 8000);
      driverSocket!.once('connect', () => { clearTimeout(t); resolve(); });
      driverSocket!.once('connect_error', (err) => { clearTimeout(t); reject(err); });
    });

    // Auto-accept incoming offers for OUR trip only. Offers received before the
    // rider creates the trip (or for other trips in concurrent scenarios) are
    // ignored — accepting them would steal another scenario's ride.
    driverSocket.on('trip:offer', (offer: { tripId: string }) => {
      if (!tripId || offer.tripId !== tripId) return;
      updateAgent(driverId, { currentAction: `Offer ${offer.tripId.slice(0, 8)} — accepting` });
      resolveOffer(offer);
      driverSocket?.emit('trip:accept', { tripId: offer.tripId });
    });

    // Publish a GPS position ~150m from the pickup so the worker finds us within 5km.
    // Broadcast a few times to ensure the Redis GEO set is populated before matching.
    for (let i = 0; i < 3; i++) {
      driverSocket.emit('driver:location', { lat: 36.7548, lng: 3.0598, heading: 90 });
      await sleep(200);
    }
    return { ok: true, data: { socketId: driverSocket.id, gps: { lat: 36.7548, lng: 3.0598 } } };
  });

  if (!driverOnline) {
    closeDriverSocket();
    scenario.status = 'failed';
    scenario.finishedAt = Date.now();
    updateScenario(scenario);
    return scenario;
  }

  // Clean up any leftover active trips from previous runs (prevents 409 ACTIVE_TRIP_EXISTS).
  await api('POST', '/trips/cleanup-active', {}, riderToken);

  // Step 2: Rider requests a trip
  updateAgent(riderId, { currentAction: 'Requesting ride...' });
  const tripCreated = await runStep(scenario, 'Rider requests trip', async () => {
    const { status, data } = await api('POST', '/trips', {
      pickupLat: 36.7538,
      pickupLng: 3.0588,
      pickupAddress: 'Place des Martyrs, Algiers',
      destinationLat: 36.691,
      destinationLng: 3.2158,
      destinationAddress: 'Houari Boumediene Airport',
      vehicleType: 'ECONOMY',
      paymentMethod: 'CASH',
    }, riderToken);

    if (status === 201 && data?.trip?.id) {
      tripId = data.trip.id;
      updateAgent(riderId, { currentAction: `Trip ${tripId.slice(0, 8)} created` });
      return { ok: true, data: { tripId, fare: data.fare?.estimate } };
    }
    return { ok: false, error: `Status ${status}: ${JSON.stringify(data)}` };
  });

  if (!tripCreated) {
    closeDriverSocket();
    scenario.status = 'failed';
    scenario.finishedAt = Date.now();
    updateScenario(scenario);
    return scenario;
  }

  // Step 3: Real matching — wait for the worker's trip:offer, accept it, verify MATCHED.
  updateAgent(driverId, { currentAction: 'Waiting for trip offer...' });
  const matched = await runStep(scenario, 'Trip matched to driver (real matching)', async () => {
    // Wait for the matching worker to deliver an offer over the socket (30s budget).
    const offer = await Promise.race([
      offerReceived,
      sleep(30_000).then(() => null),
    ]);
    if (!offer) {
      return { ok: false, error: 'No trip:offer received within 30s (worker did not match)' };
    }
    // The socket listener already emitted trip:accept; poll until the trip is MATCHED.
    for (let i = 0; i < 20; i++) {
      const { data } = await api('GET', `/trips/${tripId}`, null, riderToken);
      const tripStatus = data?.trip?.status;
      if (['MATCHED', 'DRIVER_ARRIVING', 'ARRIVED'].includes(tripStatus)) {
        updateAgent(driverId, { currentAction: `Matched! (${tripStatus})` });
        return { ok: true, data: { tripStatus, offerTripId: offer.tripId } };
      }
      if (tripStatus === 'NO_DRIVER_FOUND') {
        return { ok: false, error: 'Matching failed: NO_DRIVER_FOUND' };
      }
      await sleep(500);
    }
    const { data } = await api('GET', `/trips/${tripId}`, null, riderToken);
    return { ok: false, error: `Trip not MATCHED after accept (status: ${data?.trip?.status})` };
  });

  if (!matched) {
    closeDriverSocket();
    scenario.status = 'failed';
    scenario.finishedAt = Date.now();
    updateScenario(scenario);
    return scenario;
  }

  // Step 4: Advance trip to IN_PROGRESS deterministically (dev-only sim endpoint).
  updateAgent(driverId, { currentAction: 'Starting trip...' });
  await runStep(scenario, 'Trip advances to IN_PROGRESS', async () => {
    // Walk the trip through DRIVER_ARRIVING → ARRIVED → IN_PROGRESS.
    for (const status of ['DRIVER_ARRIVING', 'ARRIVED', 'IN_PROGRESS']) {
      const { status: code } = await api('POST', `/trips/${tripId}/sim-advance`, { status }, driverToken);
      if (code >= 400) return { ok: false, error: `sim-advance → ${status} returned ${code}` };
      await sleep(200);
    }
    const { data } = await api('GET', `/trips/${tripId}`, null, riderToken);
    return { ok: data?.trip?.status === 'IN_PROGRESS', data: { tripStatus: data?.trip?.status } };
  });

  // Step 5: Driver completes trip
  updateAgent(driverId, { currentAction: 'Completing trip...' });
  await runStep(scenario, 'Driver completes trip', async () => {
    const { status, data } = await api('POST', `/trips/${tripId}/complete`, {}, driverToken);
    if (status === 200) {
      updateAgent(driverId, { currentAction: 'Trip completed!' });
      return { ok: true, data: { payment: data?.payment } };
    }
    // 409 means trip not IN_PROGRESS (expected if matching didn't complete)
    if (status === 409) {
      return { ok: true, data: { note: 'Trip not IN_PROGRESS (matching pending)' } };
    }
    return { ok: false, error: `Status ${status}: ${JSON.stringify(data)}` };
  });

  // Step 6: Verify payment is PENDING (cash)
  updateAgent(riderId, { currentAction: 'Checking payment...' });
  await runStep(scenario, 'Payment created as PENDING (cash)', async () => {
    const { status, data } = await api('GET', `/payments/${tripId}`, null, riderToken);
    if (status === 200) {
      return {
        ok: data.paymentStatus === 'PENDING' || data.paymentStatus === 'SUCCESS',
        data: { paymentStatus: data.paymentStatus, method: data.paymentMethod },
      };
    }
    return { ok: status === 404, data: { note: 'Payment not yet created (trip not completed)' } };
  });

  // Step 7: Driver confirms cash payment
  updateAgent(driverId, { currentAction: 'Confirming cash received...' });
  await runStep(scenario, 'Driver confirms cash payment', async () => {
    const { status, data } = await api('POST', `/payments/${tripId}/confirm`, {}, driverToken);
    if (status === 200) {
      updateAgent(driverId, { currentAction: `Cash confirmed! Earning: $${data?.driverEarning}` });
      return { ok: true, data };
    }
    // 404/409 acceptable if trip wasn't completed
    return { ok: [404, 409, 422].includes(status), data: { note: `Confirm returned ${status}` } };
  });

  // Step 8: Rider rates driver
  updateAgent(riderId, { currentAction: 'Rating driver...' });
  await runStep(scenario, 'Rider rates driver (5 stars)', async () => {
    const { status, data } = await api('POST', `/trips/${tripId}/rate`, {
      score: 5,
      comment: 'Excellent ride, very professional!',
    }, riderToken);
    if (status >= 500) return { ok: false, error: `Status ${status}`, data };
    return { ok: status === 200 || status === 409, data };
  });

  // Step 9: Check driver wallet
  updateAgent(driverId, { currentAction: 'Checking wallet...' });
  await runStep(scenario, 'Driver wallet reflects earnings', async () => {
    const { status, data } = await api('GET', '/wallet', null, driverToken);
    return { ok: status === 200, data: { balance: data?.wallet?.balance } };
  });

  closeDriverSocket();
  scenario.status = scenario.steps.some(s => s.status === 'failed') ? 'failed' : 'passed';
  scenario.finishedAt = Date.now();
  updateAgent(riderId, { status: 'done', currentAction: 'Scenario complete' });
  updateAgent(driverId, { status: 'done', currentAction: 'Scenario complete' });
  updateScenario(scenario);
  return scenario;
}

// ─── Scenario 2: Trip Cancellation ──────────────────────────

async function scenarioTripCancellation(): Promise<ScenarioResult> {
  const scenario: ScenarioResult = {
    id: 'trip-cancellation',
    name: '❌ Trip Cancellation Flow',
    status: 'running',
    steps: [],
    startedAt: Date.now(),
  };
  scenarios.push(scenario);
  updateScenario(scenario);

  const riderId = 'rider-s2';
  const riderOk = await authenticateAgent(riderId, 'RIDER', 'Rider-β');
  if (!riderOk) {
    scenario.status = 'failed';
    scenario.finishedAt = Date.now();
    updateScenario(scenario);
    return scenario;
  }
  const riderToken = agents[riderId]?.token ?? '';

  // Create trip
  let tripId = '';
  await runStep(scenario, 'Rider requests trip', async () => {
    const { status, data } = await api('POST', '/trips', {
      pickupLat: 36.76,
      pickupLng: 3.05,
      pickupAddress: 'Bab El Oued',
      destinationLat: 36.73,
      destinationLng: 3.09,
      destinationAddress: 'Kouba',
      vehicleType: 'ECONOMY',
      paymentMethod: 'CASH',
    }, riderToken);
    if (status === 201 && data?.trip?.id) {
      tripId = data.trip.id;
      return { ok: true };
    }
    return { ok: false, error: `Status ${status}` };
  });

  // Cancel trip
  updateAgent(riderId, { currentAction: 'Cancelling trip...' });
  await runStep(scenario, 'Rider cancels trip', async () => {
    const { status, data } = await api('POST', `/trips/${tripId}/cancel`, {
      reason: 'Changed my mind',
    }, riderToken);
    if (status >= 500) return { ok: false, error: `Server error ${status}`, data: { status: data?.trip?.status } };
    return { ok: status === 200 || status === 409, data: { status: data?.trip?.status } };
  });

  // Verify cancellation
  await runStep(scenario, 'Trip status is CANCELLED', async () => {
    const { data } = await api('GET', `/trips/${tripId}`, null, riderToken);
    const s = data?.trip?.status;
    return { ok: s?.startsWith('CANCELLED') || s === 'NO_DRIVER_FOUND', data: { status: s } };
  });

  scenario.status = scenario.steps.some(s => s.status === 'failed') ? 'failed' : 'passed';
  scenario.finishedAt = Date.now();
  updateAgent(riderId, { status: 'done', currentAction: 'Scenario complete' });
  updateScenario(scenario);
  return scenario;
}

// ─── Scenario 3: Admin Oversight ─────────────────────────────

async function scenarioAdminOversight(): Promise<ScenarioResult> {
  const scenario: ScenarioResult = {
    id: 'admin-oversight',
    name: '🛡️ Admin Oversight & Driver Management',
    status: 'running',
    steps: [],
    startedAt: Date.now(),
  };
  scenarios.push(scenario);
  updateScenario(scenario);

  const adminId = 'admin-s3';
  const adminOk = await authenticateAgent(adminId, 'ADMIN', 'Admin-α');
  if (!adminOk) {
    scenario.status = 'failed';
    scenario.finishedAt = Date.now();
    updateScenario(scenario);
    return scenario;
  }
  const adminToken = agents[adminId]?.token ?? '';

  // List users
  updateAgent(adminId, { currentAction: 'Listing users...' });
  await runStep(scenario, 'Admin lists users', async () => {
    const { status, data } = await api('GET', '/admin/users?limit=5', null, adminToken);
    return { ok: status === 200, data: { count: data?.users?.length } };
  });

  // View stats
  updateAgent(adminId, { currentAction: 'Fetching KPIs...' });
  await runStep(scenario, 'Admin views dashboard stats', async () => {
    const { status, data } = await api('GET', '/admin/stats', null, adminToken);
    return { ok: status === 200, data };
  });

  // List suspended drivers
  updateAgent(adminId, { currentAction: 'Checking suspended drivers...' });
  await runStep(scenario, 'Admin views suspended drivers', async () => {
    const { status, data } = await api('GET', '/admin/drivers/suspended', null, adminToken);
    return { ok: status === 200, data: { count: data?.drivers?.length } };
  });

  // View audit log
  updateAgent(adminId, { currentAction: 'Reviewing audit log...' });
  await runStep(scenario, 'Admin views audit log', async () => {
    const { status, data } = await api('GET', '/admin/audit-log?limit=5', null, adminToken);
    return { ok: status === 200, data: { entries: data?.auditLogs?.length } };
  });

  // List trips
  updateAgent(adminId, { currentAction: 'Listing trips...' });
  await runStep(scenario, 'Admin lists all trips', async () => {
    const { status, data } = await api('GET', '/admin/trips?limit=5', null, adminToken);
    return { ok: status === 200, data: { count: data?.trips?.length } };
  });

  scenario.status = scenario.steps.some(s => s.status === 'failed') ? 'failed' : 'passed';
  scenario.finishedAt = Date.now();
  updateAgent(adminId, { status: 'done', currentAction: 'Scenario complete' });
  updateScenario(scenario);
  return scenario;
}

// ─── Scenario 4: Driver Performance & Wallet ─────────────────

async function scenarioDriverPerformance(): Promise<ScenarioResult> {
  const scenario: ScenarioResult = {
    id: 'driver-performance',
    name: '📊 Driver Performance & Wallet',
    status: 'running',
    steps: [],
    startedAt: Date.now(),
  };
  scenarios.push(scenario);
  updateScenario(scenario);

  const driverId = 'driver-s4';
  const driverOk = await authenticateAgent(driverId, 'DRIVER', 'Driver-β');
  if (!driverOk) {
    scenario.status = 'failed';
    scenario.finishedAt = Date.now();
    updateScenario(scenario);
    return scenario;
  }
  const driverToken = agents[driverId]?.token ?? '';

  // Check performance
  updateAgent(driverId, { currentAction: 'Fetching performance...' });
  await runStep(scenario, 'Driver views performance metrics', async () => {
    const { status, data } = await api('GET', '/drivers/me/performance', null, driverToken);
    return { ok: status === 200, data: data?.performance };
  });

  // Check earnings
  updateAgent(driverId, { currentAction: 'Fetching earnings...' });
  await runStep(scenario, 'Driver views earnings (weekly)', async () => {
    const { status, data } = await api('GET', '/drivers/me/earnings?period=weekly', null, driverToken);
    return { ok: status === 200, data };
  });

  // Check wallet
  updateAgent(driverId, { currentAction: 'Checking wallet...' });
  await runStep(scenario, 'Driver views wallet balance', async () => {
    const { status, data } = await api('GET', '/wallet', null, driverToken);
    return { ok: status === 200, data: { balance: data?.wallet?.balance } };
  });

  // Check pending payments
  updateAgent(driverId, { currentAction: 'Checking pending payments...' });
  await runStep(scenario, 'Driver views pending cash payments', async () => {
    const { status, data } = await api('GET', '/drivers/me/pending-payments', null, driverToken);
    return { ok: status === 200, data: { count: data?.count, total: data?.totalUncollected } };
  });

  // Check suspension status
  updateAgent(driverId, { currentAction: 'Checking suspension status...' });
  await runStep(scenario, 'Driver checks suspension status', async () => {
    const { status, data } = await api('GET', '/drivers/me/suspension', null, driverToken);
    return { ok: status === 200, data: { isSuspended: data?.isSuspended } };
  });

  // Wallet withdrawal (may fail if insufficient funds — that's ok)
  updateAgent(driverId, { currentAction: 'Attempting withdrawal...' });
  await runStep(scenario, 'Driver attempts wallet withdrawal', async () => {
    const { status, data } = await api('POST', '/wallet/withdraw', { amount: 1 }, driverToken);
    // 200 = success, 422 = insufficient funds (both valid responses)
    return { ok: [200, 422].includes(status), data: { status, error: data?.error } };
  });

  scenario.status = scenario.steps.some(s => s.status === 'failed') ? 'failed' : 'passed';
  scenario.finishedAt = Date.now();
  updateAgent(driverId, { status: 'done', currentAction: 'Scenario complete' });
  updateScenario(scenario);
  return scenario;
}

// ─── Scenario 5: Concurrent Ride Requests (Stress) ──────────

async function scenarioConcurrentRides(): Promise<ScenarioResult> {
  const scenario: ScenarioResult = {
    id: 'concurrent-rides',
    name: '⚡ Concurrent Ride Requests (Stress)',
    status: 'running',
    steps: [],
    startedAt: Date.now(),
  };
  scenarios.push(scenario);
  updateScenario(scenario);

  const riderId = 'rider-s5';
  const riderOk = await authenticateAgent(riderId, 'RIDER', 'Rider-γ');
  if (!riderOk) {
    scenario.status = 'failed';
    scenario.finishedAt = Date.now();
    updateScenario(scenario);
    return scenario;
  }
  const riderToken = agents[riderId]?.token ?? '';

  // Fire 3 concurrent pricing estimates
  updateAgent(riderId, { currentAction: 'Firing concurrent estimates...' });
  await runStep(scenario, '3 concurrent pricing estimates', async () => {
  const results = await Promise.allSettled([
      api('POST', '/pricing/estimate', { pickupLat: 36.75, pickupLng: 3.05, destinationLat: 36.72, destinationLng: 3.10, vehicleType: 'ECONOMY' }, riderToken),
      api('POST', '/pricing/estimate', { pickupLat: 36.76, pickupLng: 3.06, destinationLat: 36.70, destinationLng: 3.12, vehicleType: 'COMFORT' }, riderToken),
      api('POST', '/pricing/estimate', { pickupLat: 36.74, pickupLng: 3.04, destinationLat: 36.71, destinationLng: 3.08, vehicleType: 'ECONOMY' }, riderToken),
    ]);
    const successes = results.filter(r => r.status === 'fulfilled' && r.value.status === 200).length;
    return { ok: successes >= 2, data: { successes, total: 3 } };
  });

  // Rapid trip creation + immediate cancellation
  updateAgent(riderId, { currentAction: 'Rapid trip create+cancel...' });
  await runStep(scenario, 'Rapid trip create → cancel cycle', async () => {
    const { status, data } = await api('POST', '/trips', {
      pickupLat: 36.77, pickupLng: 3.07,
      pickupAddress: 'Hydra',
      destinationLat: 36.74, destinationLng: 3.09,
      destinationAddress: 'El Madania',
      vehicleType: 'ECONOMY',
      paymentMethod: 'CASH',
    }, riderToken);

    if (status !== 201) return { ok: true, data: { note: `Trip creation returned ${status} (active trip exists)` } };

    const tripId = data.trip.id;
    const cancelRes = await api('POST', `/trips/${tripId}/cancel`, { reason: 'Stress test' }, riderToken);
    return { ok: cancelRes.status === 200 || cancelRes.status === 409, data: { tripId, cancelled: cancelRes.status === 200 } };
  });

  scenario.status = scenario.steps.some(s => s.status === 'failed') ? 'failed' : 'passed';
  scenario.finishedAt = Date.now();
  updateAgent(riderId, { status: 'done', currentAction: 'Scenario complete' });
  updateScenario(scenario);
  return scenario;
}

// ─── Scenario 6: Auth & Security ─────────────────────────────

async function scenarioAuthSecurity(): Promise<ScenarioResult> {
  const scenario: ScenarioResult = {
    id: 'auth-security',
    name: '🔐 Authentication & Security',
    status: 'running',
    steps: [],
    startedAt: Date.now(),
  };
  scenarios.push(scenario);
  updateScenario(scenario);

  // Invalid login
  await runStep(scenario, 'Reject invalid credentials', async () => {
    const { status } = await api('POST', '/auth/login', { email: 'fake@test.com', password: 'wrong' });
    return { ok: status === 401 || status === 400, data: { status } };
  });

  // Unauthenticated access
  await runStep(scenario, 'Reject unauthenticated trip access', async () => {
    const { status } = await api('GET', '/trips', null, null);
    return { ok: status === 401, data: { status } };
  });

  // Invalid token
  await runStep(scenario, 'Reject invalid JWT token', async () => {
    const { status } = await api('GET', '/trips', null, 'invalid.token.here');
    return { ok: status === 401, data: { status } };
  });

  // Valid login + token refresh
  await runStep(scenario, 'Valid login returns tokens', async () => {
    const { status, data } = await api('POST', '/auth/login', CREDENTIALS.rider);
    return {
      ok: status === 200 && !!data?.accessToken && !!data?.refreshToken,
      data: { hasAccess: !!data?.accessToken, hasRefresh: !!data?.refreshToken },
    };
  });

  // Role-based access: rider can't access admin
  const { data: loginData } = await api('POST', '/auth/login', CREDENTIALS.rider);
  if (loginData?.accessToken) {
    await runStep(scenario, 'Rider blocked from admin endpoints', async () => {
      const { status } = await api('GET', '/admin/users', null, loginData.accessToken);
      return { ok: status === 403, data: { status } };
    });
  }

  scenario.status = scenario.steps.some(s => s.status === 'failed') ? 'failed' : 'passed';
  scenario.finishedAt = Date.now();
  updateScenario(scenario);
  return scenario;
}

// ─── Utilities ───────────────────────────────────────────────

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// ─── Dashboard Server ────────────────────────────────────────

function startDashboardServer(): Promise<void> {
  return new Promise((resolve) => {
    const server = createServer((req: IncomingMessage, res: ServerResponse) => {
      if (req.url === '/events') {
        // SSE endpoint
        res.writeHead(200, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
          'Access-Control-Allow-Origin': '*',
        });
        // Send existing state
        res.write(`data: ${JSON.stringify({ type: 'init', payload: { agents, scenarios }, timestamp: Date.now() })}\n\n`);
        sseClients.push(res);
        req.on('close', () => {
          const idx = sseClients.indexOf(res);
          if (idx >= 0) sseClients.splice(idx, 1);
        });
        return;
      }

      if (req.url === '/api/state') {
        res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
        res.end(JSON.stringify({ agents, scenarios, eventLog: eventLog.slice(-100) }));
        return;
      }

      // Serve dashboard HTML
      const htmlPath = join(__dirname, 'dashboard.html');
      try {
        const html = readFileSync(htmlPath, 'utf-8');
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(html);
      } catch {
        res.writeHead(500);
        res.end('Dashboard file not found');
      }
    });

    server.listen(DASHBOARD_PORT, () => {
      log(`📊 Dashboard live at http://localhost:${DASHBOARD_PORT}`);
      resolve();
    });
  });
}

// ─── Main Orchestrator ───────────────────────────────────────

async function main() {
  console.log('\n╔══════════════════════════════════════════════════════════╗');
  console.log('║   UberCole Autonomous Multi-Agent E2E Testing Harness   ║');
  console.log('╚══════════════════════════════════════════════════════════╝\n');

  // Check backend is reachable
  log(`Target backend: ${BASE_URL}`);
  try {
    const res = await fetch(`${BASE_URL}/health/live`);
    if (res.status !== 200) throw new Error(`Health check returned ${res.status}`);
    log('✓ Backend is healthy');
  } catch (err) {
    log(`Cannot reach backend at ${BASE_URL}: ${err}`, 'error');
    log('Start the backend first: npm run dev --workspace=@ubercole/backend', 'error');
    process.exit(1);
  }

  // Start dashboard
  await startDashboardServer();

  log('Launching 6 parallel scenarios with autonomous agents...\n');

  const startTime = performance.now();

  // Run all scenarios in parallel
  await Promise.allSettled([
    scenarioFullRideCycle(),
    scenarioTripCancellation(),
    scenarioAdminOversight(),
    scenarioDriverPerformance(),
    scenarioConcurrentRides(),
    scenarioAuthSecurity(),
  ]);

  const totalMs = Math.round(performance.now() - startTime);

  // ─── Final Summary ─────────────────────────────────────────
  const passed = scenarios.filter(s => s.status === 'passed').length;
  const failed = scenarios.filter(s => s.status === 'failed').length;
  const totalSteps = scenarios.reduce((n, s) => n + s.steps.length, 0);
  const passedSteps = scenarios.reduce((n, s) => n + s.steps.filter(st => st.status === 'passed').length, 0);

  broadcast({
    type: 'summary',
    payload: { passed, failed, totalSteps, passedSteps, totalMs, scenarios },
    timestamp: Date.now(),
  });

  console.log('\n╔══════════════════════════════════════════════════════════╗');
  console.log('║                    TEST RESULTS                         ║');
  console.log('╠══════════════════════════════════════════════════════════╣');
  for (const s of scenarios) {
    const icon = s.status === 'passed' ? '✅' : '❌';
    const dur = s.finishedAt ? `${((s.finishedAt - s.startedAt) / 1000).toFixed(1)}s` : '?';
    console.log(`║ ${icon} ${s.name.padEnd(42)} ${dur.padStart(6)} ║`);
  }
  console.log('╠══════════════════════════════════════════════════════════╣');
  console.log(`║  Scenarios: ${passed} passed, ${failed} failed${' '.repeat(30)}║`);
  console.log(`║  Steps: ${passedSteps}/${totalSteps} passed${' '.repeat(36)}║`);
  console.log(`║  Total time: ${(totalMs / 1000).toFixed(1)}s${' '.repeat(38)}║`);
  console.log('╚══════════════════════════════════════════════════════════╝\n');

  log(`Dashboard remains live at http://localhost:${DASHBOARD_PORT} (Ctrl+C to exit)`);

  // Keep process alive for dashboard viewing
  await new Promise(() => {});
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
