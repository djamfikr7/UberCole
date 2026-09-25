#!/usr/bin/env node
/**
 * demo-trip.js — Full trip lifecycle demo for physical Android device.
 *
 * Creates a trip, assigns driver, simulates real-time location updates,
 * and advances through each phase with pauses so the user can observe
 * each state on the device.
 *
 * Usage: node demo-trip.js
 *
 * Requires: backend on :3001/:3002, rider app open on device via Expo Go
 */

const RIDER_PHONE = '+15559000001';
const DRIVER_PHONE = '+15559000002';
const PASSWORD = 'test12345';
const API = 'http://localhost:3001';
const SOCKET_URL = 'http://localhost:3002';

// Pickup: Rue Didouche Mourad, Alger (city center)
const PICKUP = { lat: 36.7538, lng: 3.0588, address: 'Rue Didouche Mourad, Alger' };
// Dropoff: Place des Martyrs, Casbah
const DROPOFF = { lat: 36.7620, lng: 3.0550, address: 'Place des Martyrs, Casbah, Alger' };

// ── Helpers ──────────────────────────────────────────────────────────
async function login(phone, password) {
  const res = await fetch(`${API}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, password }),
  });
  const data = await res.json();
  return { token: data.accessToken, user: data.user };
}

async function api(method, path, token, body) {
  const opts = {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(`${API}${path}`, opts);
  return res.json();
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function log(msg) { console.log(`\n━━━ ${msg} ━━━`); }

// ── Driver Socket.IO location simulator ──────────────────────────────
async function startDriverSim(driverToken, tripId) {
  const { io } = await import('socket.io-client');
  const socket = io(SOCKET_URL, {
    auth: { token: driverToken },
    transports: ['websocket'],
  });

  return new Promise((resolve) => {
    socket.on('connect', () => {
      console.log('  [driver-sim] Socket connected');
      // Join the trip room
      socket.emit('trip:join', { tripId });

      // Start broadcasting location — simulate approach from 2km away
      const startLat = 36.7680;
      const startLng = 3.0650;
      const steps = 30;
      let step = 0;

      const interval = setInterval(() => {
        const progress = step / steps;
        const lat = startLat + (PICKUP.lat - startLat) * progress;
        const lng = startLng + (PICKUP.lng - startLng) * progress;

        socket.emit('driver:location', {
          tripId,
          lat,
          lng,
          heading: 180 + (step * 2),
          speed: 25 + Math.random() * 10,
        });

        if (step % 5 === 0) {
          console.log(`  [driver-sim] Broadcasting location: (${lat.toFixed(4)}, ${lng.toFixed(4)}) — step ${step}/${steps}`);
        }

        step++;
        if (step > steps) {
          clearInterval(interval);
          // Continue broadcasting at pickup location
          const holdInterval = setInterval(() => {
            socket.emit('driver:location', {
              tripId,
              lat: PICKUP.lat + (Math.random() - 0.5) * 0.001,
              lng: PICKUP.lng + (Math.random() - 0.5) * 0.001,
              heading: Math.random() * 360,
              speed: 0,
            });
          }, 3000);
          resolve({ socket, holdInterval });
        }
      }, 2000);
    });

    socket.on('connect_error', (err) => {
      console.error('  [driver-sim] Connection error:', err.message);
    });
  });
}

// ── Main demo flow ───────────────────────────────────────────────────
async function main() {
  console.log('\n╔══════════════════════════════════════════════════╗');
  console.log('║   UberCole — Live Trip Demo (Physical Device)   ║');
  console.log('╚══════════════════════════════════════════════════╝\n');

  // 1. Authenticate
  log('Step 1: Authenticating rider & driver');
  const rider = await login(RIDER_PHONE, PASSWORD);
  const driver = await login(DRIVER_PHONE, PASSWORD);
  console.log(`  Rider:  ${rider.user.fullName} (${rider.user.phone})`);
  console.log(`  Driver: ${driver.user.fullName} (${driver.user.phone})`);

  // Get driver profile ID
  const driverMe = await api('GET', '/api/v1/drivers/me', driver.token);
  const driverProfileId = driverMe.driver.id;
  console.log(`  Driver profile: ${driverProfileId}`);

  // Ensure driver is ONLINE
  await api('PATCH', '/api/v1/drivers/me', driver.token, { status: 'ONLINE' });
  console.log('  Driver set to ONLINE');

  // 2. Create trip
  log('Step 2: Creating trip (rider requests ride)');
  const tripRes = await api('POST', '/api/v1/trips', rider.token, {
    pickupLat: PICKUP.lat,
    pickupLng: PICKUP.lng,
    pickupAddress: PICKUP.address,
    destinationLat: DROPOFF.lat,
    destinationLng: DROPOFF.lng,
    destinationAddress: DROPOFF.address,
    vehicleType: 'ECONOMY',
  });
  const tripId = tripRes.trip?.id || tripRes.id;
  console.log(`  Trip created: ${tripId}`);
  console.log(`  Status: ${tripRes.trip?.status || tripRes.status}`);
  console.log(`  Pickup: ${PICKUP.address}`);
  console.log(`  Dropoff: ${DROPOFF.address}`);
  console.log('\n  👀 Check device — rider should see "Searching for driver…"');

  // 3. Wait a moment, then sim-assign driver
  await sleep(5000);
  log('Step 3: Assigning driver (sim-assign)');
  const assignRes = await api('POST', `/api/v1/trips/${tripId}/sim-assign`, rider.token, {
    driverProfileId,
  });
  console.log(`  Result: ${assignRes.message || JSON.stringify(assignRes)}`);
  console.log('\n  👀 Check device — rider should see "Resume trip" card → tap to see driver matched');

  // 4. Start driver location simulation
  await sleep(3000);
  log('Step 4: Starting driver location broadcast (Socket.IO)');
  const sim = await startDriverSim(driver.token, tripId);
  console.log('  Driver location broadcasting every 2s');
  console.log('\n  👀 Check device — driver marker should appear on map, moving toward pickup');

  // 5. Advance to DRIVER_ARRIVING
  await sleep(10000);
  log('Step 5: Driver is en route (DRIVER_ARRIVING)');
  const arrivingRes = await api('POST', `/api/v1/trips/${tripId}/sim-advance`, driver.token, {
    status: 'DRIVER_ARRIVING',
  });
  console.log(`  Status: ${arrivingRes.trip?.status || arrivingRes.status}`);
  console.log('\n  👀 Check device — should show "Driver is on the way" with ETA');

  // 6. Advance to ARRIVED
  await sleep(15000);
  log('Step 6: Driver arrived at pickup (ARRIVED)');
  const arrivedRes = await api('POST', `/api/v1/trips/${tripId}/sim-advance`, driver.token, {
    status: 'ARRIVED',
  });
  console.log(`  Status: ${arrivedRes.trip?.status || arrivedRes.status}`);
  console.log('\n  👀 Check device — should show "Driver has arrived" — rider can confirm');

  // 7. Advance to IN_PROGRESS
  await sleep(15000);
  log('Step 7: Trip in progress (IN_PROGRESS)');
  const inProgressRes = await api('POST', `/api/v1/trips/${tripId}/sim-advance`, driver.token, {
    status: 'IN_PROGRESS',
  });
  console.log(`  Status: ${inProgressRes.trip?.status || inProgressRes.status}`);
  console.log('\n  👀 Check device — should show live trip with route progress');

  // 8. Complete trip (via driver confirm endpoint)
  await sleep(15000);
  log('Step 8: Completing trip');
  const completeRes = await api('POST', `/api/v1/trips/${tripId}/complete`, driver.token);
  console.log(`  Result: ${completeRes.trip?.status || completeRes.status || JSON.stringify(completeRes).slice(0, 100)}`);
  console.log('\n  👀 Check device — should show trip complete with fare summary');

  // Cleanup
  clearInterval(sim.holdInterval);
  sim.socket.disconnect();

  log('Demo complete!');
  console.log('\n  Trip ID: ' + tripId);
  console.log('  All phases demonstrated on physical device.\n');
}

main().catch(console.error);
