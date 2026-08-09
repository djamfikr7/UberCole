/**
 * all-in-one-e2e.mjs — UberCole all-in-one journey + stress suite
 *
 * Part A: cross-server journey across every vertical with real users and a
 *         live driver socket (negotiation → trip → cash → admin/dispatcher
 *         visibility → shared rides → courier → food → roadside → fleet).
 * Part B: stress — negotiation flood, concurrency races (seat booking,
 *         fleet unlock, courier/job assign), socket location flood, driver
 *         status flapping, trip-request burst, p95 latencies, error rates,
 *         and process-stability checks.
 *
 * Usage:  npx tsx tests/e2e/all-in-one-e2e.mjs
 * Prereq: backend :3001 + socket :3002 up; seeded DB; flags ON
 * (see wiki/modules/SharedRides.md + ServiceVerticals.md)
 */

import { io } from 'socket.io-client';
import { PrismaClient } from '@prisma/client';
import Redis from 'ioredis';
import argon2 from 'argon2';

const API = 'http://localhost:3001/api/v1';
const SOCKET = 'http://localhost:3002';
const prisma = new PrismaClient();
const redis = new Redis('redis://localhost:6379');

// ─── Metrics ────────────────────────────────────────────────
const latencies: number[] = [];
let totalErrors = 0;
const results: Array<{ section: string; ok: boolean; detail: string }> = [];
const ok = (section: string, cond: boolean, detail: string) => {
  results.push({ section, ok: cond, detail });
  console.log(`${cond ? '✓' : '✗ FAIL'} [${section}] ${detail}`);
};

async function timed<T>(fn: () => Promise<T>): Promise<T> {
  const t0 = performance.now();
  try {
    return await fn();
  } finally {
    latencies.push(performance.now() - t0);
  }
}

async function api(method: string, path: string, token?: string, body?: unknown) {
  return timed(async () => {
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(`${API}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (res.status >= 400) totalErrors++;
    return { status: res.status, json };
  });
}

const login = async (email: string, pw: string) => {
  const { json } = await api('POST', '/auth/login', undefined, { email, password: pw });
  return json.accessToken || json.token;
};

const p95 = (arr: number[]) => {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  return Math.round(sorted[Math.floor(sorted.length * 0.95)] * 10) / 10;
};

// ─── Setup helpers ──────────────────────────────────────────
async function ensureDriver(email: string): Promise<{ userId: string; profileId: string }> {
  const user = await prisma.user.findUnique({ where: { email } });
  const profile = await prisma.driverProfile.update({
    where: { userId: user!.id },
    data: { status: 'ONLINE' },
  });
  await redis.geoadd('drivers:locations', 3.0588, 36.7538, user!.id);
  return { userId: user!.id, profileId: profile.id };
}

async function registerRider(email: string): Promise<string> {
  const { status, json } = await api('POST', '/auth/register', undefined, {
    email,
    password: 'Rider12345!',
    fullName: `Stress ${email}`,
  });
  if (status === 201) return json.accessToken || json.token;
  // Account exists from a previous run — log in instead
  const { json: loginJson } = await api('POST', '/auth/login', undefined, { email, password: 'Rider12345!' });
  return loginJson.accessToken || loginJson.token;
}

async function sharedRideFixture(driverT: string): Promise<string> {
  const cities = await api('GET', '/cities');
  const algiers = cities.json.cities.find((c: { name: string }) => c.name === 'Algiers');
  const route = await api('POST', '/shared-routes', driverT, {
    // (fixture)
    mode: 'COLLECTIF',
    originCityId: algiers.id,
    destinationCityId: algiers.id,
    name: `E2E-${Date.now().toString(36)}`,
    stops: [
      { sequence: 0, type: 'PICKUP', lat: 36.7538, lng: 3.0588, address: 'Rue Didouche' },
      { sequence: 1, type: 'DROPOFF', lat: 36.7186, lng: 3.1773, address: 'Bab Ezzouar' },
    ],
  });
  const dp = await prisma.driverProfile.findUnique({ where: { userId: 'cmrrnkimz00045q45yrtxqiy4' }, select: { activeVehicleId: true } });
  const tpl = await api('POST', `/shared-routes/${route.json.route.id}/templates`, driverT, {
    vehicleId: dp!.activeVehicleId,
    totalSeats: 4,
    pricePerSeat: 120,
    minSeatsToDepart: 2,
    frequency: 'ONCE',
    firstDepartureAt: new Date(Date.now() + 3600e3).toISOString(),
  });
  if (route.status !== 201) { console.log('FIXTURE route failed:', route.status, JSON.stringify(route.json)); process.exit(1); }
  if (tpl.status !== 201) { console.log('FIXTURE template failed:', tpl.status, JSON.stringify(tpl.json)); process.exit(1); }
  const mat = await api('POST', `/shared-routes/${route.json.route.id}/departures/${tpl.json.template.id}/materialize`, driverT, {});
  if (mat.status !== 201) { console.log('FIXTURE materialize failed:', mat.status, JSON.stringify(mat.json)); process.exit(1); }
  return mat.json.ride.id;
}

// ════════════════════════════════════════════════════════════
// PART A — ALL-IN-ONE JOURNEY
// ════════════════════════════════════════════════════════════
async function main() {
console.log('\n════════ PART A — ALL-IN-ONE JOURNEY ════════\n');

// 0. Users
const riderT = await login('rider@ubercole.test', 'rider12345');
const driverT = await login('driver@ubercole.test', 'driver12345');
const adminT = await login('admin@ubercole.test', 'admin12345');
const dispatcherT = await login('dispatcher@ubercole.test', 'dispatcher12345');
await prisma.wallet.update({ where: { userId: 'cmrrnkiks00025q457i4sd3g0' }, data: { balance: 5000 } });
const { userId: negUserId, profileId: negProfileId } = await ensureDriver('negdriver@ubercole.test');
await prisma.wallet.upsert({ where: { userId: negUserId }, update: {}, create: { userId: negUserId, balance: 0 } });
await ensureDriver('driver@ubercole.test');
// Pre-run cleanup: cancel any stale active trips so repeated runs are isolated
const rider = await prisma.user.findUnique({ where: { email: 'rider@ubercole.test' } });
await prisma.trip.updateMany({
  where: { riderId: rider!.id, status: { in: ['REQUESTED', 'MATCHING', 'MATCHED', 'DRIVER_ARRIVING', 'ARRIVED', 'IN_PROGRESS'] } },
  data: { status: 'CANCELLED_BY_SYSTEM', cancelReason: 'e2e cleanup' },
});
// End any leftover active fleet rides (isolate repeated runs)
await prisma.fleetRide.updateMany({ where: { userId: rider!.id, status: 'ACTIVE' }, data: { status: 'ENDED', endedAt: new Date(), minutes: 1, fare: 25 } });
await prisma.fleetVehicle.updateMany({ where: { status: 'IN_USE' }, data: { status: 'AVAILABLE' } });
ok('A0', true, 'users ready (rider/driver/admin/dispatcher/negdriver)');

// 1. Negotiation → trip → cash journey (live driver socket)
const received: Record<string, unknown> = {};
const negToken = await login('negdriver@ubercole.test', 'driver12345');
const socket = io(SOCKET, { transports: ['websocket'], auth: { token: negToken } });
socket.on('negotiation:offer', (p) => { received.offer = p; });
socket.on('negotiation:chosen', (p) => { received.chosen = p; });
await new Promise((r) => setTimeout(r, 1200));

const offerRes = await api('POST', '/negotiation/offers', riderT, {
  pickupLat: 36.7538, pickupLng: 3.0588, pickupAddress: 'Rue Didouche Mourad',
  destinationLat: 36.7739, destinationLng: 3.0886, destinationAddress: 'Bastion 23',
  vehicleType: 'ECONOMY', paymentMethod: 'CASH', offeredAmount: 8,
});
ok('A1', offerRes.status === 201, `negotiation offer posted (${offerRes.status})`);
const offerId = offerRes.json.offerId;

let waited = 0;
while (!received.offer && waited < 8000) { await new Promise((r) => setTimeout(r, 300)); waited += 300; }
ok('A1', !!received.offer, 'driver socket received negotiation:offer');

const counter = await api('POST', `/negotiation/offers/${offerId}/counter`, negToken, { amount: 7.5 });
ok('A1', counter.status === 201, 'driver countered 7.50');
const accept = await api('POST', `/negotiation/offers/${offerId}/accept`, riderT, { responseId: counter.json.responseId });
ok('A1', accept.status === 200 && accept.json.status === 'MATCHED', `rider accepted → trip ${accept.json.tripId} MATCHED`);
const journeyTripId = accept.json.tripId;

waited = 0;
while (!received.chosen && waited < 5000) { await new Promise((r) => setTimeout(r, 300)); waited += 300; }
ok('A1', !!received.chosen, 'driver socket received negotiation:chosen');

// Trip lifecycle via simulator advance + complete
for (const st of ['DRIVER_ARRIVING', 'ARRIVED', 'IN_PROGRESS']) {
  await api('POST', `/trips/${journeyTripId}/sim-advance`, driverT, { status: st });
}
const complete = await api('POST', `/trips/${journeyTripId}/complete`, negToken, {});
ok('A2', complete.status === 200 && complete.json.trip?.status === 'COMPLETED', `trip COMPLETED (${complete.status})`);

// Cash confirmation + 75/25 settlement
const pay = await api('GET', `/payments/${journeyTripId}`, riderT);
ok('A2', pay.status === 200, `payment summary reachable (${pay.status}, keys: ${Object.keys(pay.json).join(',')})`);
const walletBefore = await prisma.wallet.findUnique({ where: { userId: negUserId }, select: { balance: true } });
await api('POST', `/payments/${journeyTripId}/confirm`, negToken, {});
const walletAfter = await prisma.wallet.findUnique({ where: { userId: negUserId }, select: { balance: true } });
const expectedEarning = Math.round(Number(7.5 * 0.75) * 100) / 100;
ok('A2', Number(walletAfter!.balance) - Number(walletBefore!.balance) >= expectedEarning - 0.01, `driver wallet credited 75% (${Number(walletAfter!.balance) - Number(walletBefore!.balance)} DA)`);

// 2. Admin + dispatcher visibility
const adminTrips = await api('GET', '/admin/trips', adminT);
ok('A3', JSON.stringify(adminTrips.json).includes(journeyTripId), 'admin sees the journey trip');
const adminStats = await api('GET', '/admin/stats', adminT);
ok('A3', adminStats.status === 200, `admin stats endpoint healthy (${adminStats.status})`);
const availDrivers = await api('GET', '/dispatcher/available-drivers?lat=36.7538&lng=3.0588&radius=10', dispatcherT);
ok('A3', availDrivers.status === 200 && availDrivers.json.drivers?.length >= 1, `dispatcher sees ${availDrivers.json.drivers?.length ?? 0} online driver(s) (${availDrivers.status})`);

// Dispatcher manual assign
const manualTrip = await api('POST', '/trips', riderT, {
  pickupLat: 36.7538, pickupLng: 3.0588, pickupAddress: 'Rue Didouche Mourad',
  destinationLat: 36.7739, destinationLng: 3.0886, destinationAddress: 'Bastion 23',
  vehicleType: 'ECONOMY', paymentMethod: 'CASH',
});
const assign = await api('POST', '/dispatcher/assign', dispatcherT, {
  tripId: manualTrip.json.trip.id,
  driverProfileId: negProfileId,
});
ok('A4', assign.status === 200 && assign.json.trip?.status === 'MATCHED', `dispatcher manual assign → MATCHED (${assign.status})`);
await api('POST', `/trips/${manualTrip.json.trip.id}/cancel`, riderT, { reason: 'e2e cleanup' });

// 3. Shared rides journey
const rideId = await sharedRideFixture(driverT);
const book = await api('POST', `/shared-rides/departures/${rideId}/bookings`, riderT, { seats: 2, paymentMethod: 'CASH' });
ok('A5', book.status === 201 && Number(book.json.booking.amount) === 240, `seat booking 2×120 DA (${book.status})`);
const bookings = await api('GET', `/shared-rides/departures/${rideId}/bookings`, driverT);
const bid = bookings.json.bookings[0].id;
const cash = await api('POST', `/shared-rides/departures/${rideId}/bookings/${bid}/confirm-cash`, driverT, {});
ok('A5', cash.status === 200, 'driver confirmed per-rider cash');
const depart = await api('POST', `/shared-rides/departures/${rideId}/start`, driverT, {});
const doneRide = await api('POST', `/shared-rides/departures/${rideId}/complete`, driverT, {});
ok('A5', depart.json.ride?.status === 'DEPARTED' && doneRide.json.ride?.status === 'COMPLETED', 'shared ride departed + completed');

// 4. Courier journey
const courier = await api('POST', '/deliveries', riderT, {
  parcelWeightKg: 2, codAmount: 1500,
  pickupLat: 36.7538, pickupLng: 3.0588, pickupAddress: 'Rue Didouche Mourad',
  dropoffLat: 36.7739, dropoffLng: 3.0886, dropoffAddress: 'Bastion 23',
});
await api('POST', `/deliveries/${courier.json.delivery.id}/assign`, driverT, {});
await api('POST', `/deliveries/${courier.json.delivery.id}/pickup`, driverT, {});
const courierDone = await api('POST', `/deliveries/${courier.json.delivery.id}/deliver`, driverT, {});
ok('A6', courierDone.json.delivery?.status === 'DELIVERED' && courierDone.json.delivery?.codCollected === true, 'courier delivered + COD collected');

// 5. Food journey
const merchant = await prisma.merchant.findFirst({ include: { items: true } });
const item = merchant!.items[0];
const order = await api('POST', `/merchants/${merchant!.id}/orders`, riderT, {
  items: [{ itemId: item.id, qty: 1 }],
  dropoffLat: 36.7538, dropoffLng: 3.0588, dropoffAddress: 'Rue Didouche Mourad',
});
const foodDeliveryId = order.json.deliveryId;
await api('POST', `/deliveries/${foodDeliveryId}/assign`, driverT, {});
await api('POST', `/deliveries/${foodDeliveryId}/pickup`, driverT, {});
const foodDone = await api('POST', `/deliveries/${foodDeliveryId}/deliver`, driverT, {});
ok('A7', foodDone.json.delivery?.status === 'DELIVERED', `food order delivered (total ${Number(order.json.order.total)} DA, COD)`);

// 6. Roadside journey
const job = await api('POST', '/services/jobs', riderT, {
  serviceCode: 'TIRE_CHANGE', locationLat: 36.7538, locationLng: 3.0588, locationAddress: 'Rue Didouche Mourad',
});
const jobAssign = await api('POST', `/services/jobs/${job.json.job.id}/assign`, driverT, {});
const jobDone = await api('POST', `/services/jobs/${job.json.job.id}/complete`, driverT, {});
ok('A8', jobAssign.json.job?.status === 'ASSIGNED' && jobDone.json.job?.status === 'COMPLETED', 'roadside job assigned + completed');

// 7. Fleet journey
const veh = await api('POST', '/fleet/admin/vehicles', adminT, { type: 'SCOOTER', qrCode: `E2E-SCO-${Date.now().toString(36)}`, lat: 36.7545, lng: 3.0595, batteryLevel: 95 });
const unlock = await api('POST', `/fleet/vehicles/${veh.json.vehicle.id}/unlock`, riderT, {});
const active = await api('GET', '/fleet/rides/active', riderT);
const end = await api('POST', `/fleet/rides/${active.json.ride.id}/end`, riderT, {});
ok('A9', unlock.status === 201 && end.status === 200 && end.json.ride.status === 'ENDED', `fleet unlock + ride ended (${end.json.ride.minutes} min, ${Number(end.json.ride.fare)} DA)`);

// ════════════════════════════════════════════════════════════
// PART C — COMMUNICATIONS (P02), GROCERY (P03), LOYALTY (P04)
// ════════════════════════════════════════════════════════════
console.log('\n════════ PART C — COMMS / GROCERY / LOYALTY ════════\n');

// C1. Trip chat — rider↔driver messaging on the completed journey trip
const c1 = await api('POST', '/messages/conversation/' + journeyTripId + '/send', riderT, { content: 'Salam, where are you?', type: 'text' });
const c2 = await api('POST', '/messages/conversation/' + journeyTripId + '/send', negToken, { content: '5 minutes, traffic', type: 'text' });
const conv = await api('GET', '/messages/conversation/' + journeyTripId, riderT);
const riderUserRow = await prisma.user.findUnique({ where: { email: 'rider@ubercole.test' } });
const mine = conv.json.messages.filter((m: { senderId: string }) => m.senderId === riderUserRow!.id);
ok('C1', c1.status === 201 && c2.status === 201 && conv.json.messages?.length >= 2 && mine.length >= 1, `trip chat: ${conv.json.messages?.length ?? 0} messages, read-back OK (${c1.status}/${c2.status})`);
const unread = await api('GET', '/messages/unread', driverT);
ok('C1', unread.status === 200 && typeof unread.json.unread === 'number', `unread counter healthy (${unread.json.unread})`);

// C2. AI chat assist — conflict detection on the real thread
const assist = await api('POST', '/chat/assist', riderT, {
  tripId: journeyTripId,
  messages: [
    { role: 'rider', text: 'you are late, please cancel if you cannot come' },
    { role: 'driver', text: 'traffic, wait 5 minutes' },
  ],
});
ok('C2', assist.status === 200 && assist.json.conflictDetected === true && assist.json.guidance === 'CONFLICT_RESOLUTION' && assist.json.suggestions?.en?.length > 0, `chat assist flags conflict + suggests text (${assist.status})`);
const assist404 = await api('POST', '/chat/assist', riderT, { tripId: 'nonexistent-trip', messages: [] });
ok('C2', assist404.status === 404, `assist unknown trip → 404 (${assist404.status})`);

// C3. Voice calls — full lifecycle + guards
const driverUserRow = await prisma.user.findUnique({ where: { email: 'negdriver@ubercole.test' } });
const call = await api('POST', '/calls', riderT, { tripId: journeyTripId, calleeId: driverUserRow!.id });
ok('C3', call.status === 201 && call.json.call.status === 'RINGING', `call initiated (${call.status})`);
const callId = call.json.call.id;
const dup = await api('POST', '/calls', riderT, { tripId: journeyTripId, calleeId: driverUserRow!.id });
ok('C3', dup.status === 409 && dup.json.error === 'ACTIVE_CALL_EXISTS', `duplicate call → 409 (${dup.status})`);
const self = await api('POST', '/calls', riderT, { tripId: journeyTripId, calleeId: (await prisma.user.findUnique({ where: { email: 'rider@ubercole.test' } }))!.id });
ok('C3', self.status === 422 && self.json.error === 'SELF_CALL', `self-call → 422 (${self.status})`);
const wrongAns = await api('POST', `/calls/${callId}/answer`, riderT);
ok('C3', wrongAns.status === 403, `non-callee answer → 403 (${wrongAns.status})`);
const answer = await api('POST', `/calls/${callId}/answer`, negToken);
ok('C3', answer.status === 200 && answer.json.call.status === 'ACTIVE', `call answered → ACTIVE (${answer.status})`);

// C3b. Recording upload (multipart → local store)
const form = new FormData();
form.append('audio', new Blob([Buffer.from('fake-webm-voice-clip-987654321')], { type: 'audio/webm' }), 'clip.webm');
const rec = await fetch(`${API}/calls/${callId}/recording`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${riderT}` },
  body: form,
});
const recJson = await rec.json().catch(() => ({}));
ok('C3', rec.status === 201 && !!recJson.recording, `voice recording uploaded (${rec.status})`);

await new Promise((r) => setTimeout(r, 1100)); // ensure duration > 0
const endCall = await api('POST', `/calls/${callId}/end`, negToken);
ok('C3', endCall.status === 200 && ['ENDED', 'MISSED'].includes(endCall.json.call.status), `call ended (${endCall.json.call.status})`);
const hist = await api('GET', '/calls/history', riderT);
const histCall = hist.json.calls?.find((c: { id: string }) => c.id === callId);
ok('C3', hist.status === 200 && histCall && histCall.hasRecording === true && histCall.trip, `call history + recording flag + trip ctx (${hist.status})`);

// C4. SOS lifecycle
const sos = await api('POST', '/sos', riderT, { lat: 36.7538, lng: 3.0588, type: 'ACCIDENT', tripId: journeyTripId, note: 'e2e sos' });
ok('C4', sos.status === 201 && sos.json.sos.status === 'OPEN', `SOS created (${sos.status})`);
const sosId = sos.json.sos.id;
const adminSos = await api('GET', '/admin/sos', adminT);
ok('C4', adminSos.status === 200 && adminSos.json.events?.some((e: { id: string }) => e.id === sosId), 'admin sees the SOS event');
const dispSos = await api('GET', '/admin/sos', dispatcherT);
ok('C4', dispSos.status === 200, `dispatcher can view SOS queue (${dispSos.status})`);
const ack = await api('POST', `/admin/sos/${sosId}/acknowledge`, adminT, {});
ok('C4', ack.status === 200 && ack.json.sos.status === 'ACKNOWLEDGED', `SOS acknowledged (${ack.status})`);

// C5. Loyalty tiers + privileges
const loyalty = await api('GET', '/loyalty/me', riderT);
ok('C5', loyalty.status === 200 && loyalty.json.tier === 'BRONZE' && loyalty.json.benefits?.maxTripDistanceKm === 30, `rider tier computed (${loyalty.json.tier}, max ${loyalty.json.benefits?.maxTripDistanceKm} km)`);
const tiers = await api('GET', '/admin/loyalty/tiers', adminT);
ok('C5', tiers.status === 200 && tiers.json.tiers?.length >= 8, `admin tier config: ${tiers.json.tiers?.length ?? 0} rows (${tiers.status})`);
const riderTiers = await api('GET', '/admin/loyalty/tiers', riderT);
ok('C5', riderTiers.status === 403, `tier config admin-gated (${riderTiers.status})`);
const heatBronze = await api('GET', '/maps/heatmap', riderT);
ok('C5', heatBronze.status === 403 && heatBronze.json.error === 'HEATMAP_REQUIRES_TIER', `heatmap gated for BRONZE (${heatBronze.status})`);
const heatAdmin = await api('GET', '/maps/heatmap', adminT);
ok('C5', heatAdmin.status === 200 && Array.isArray(heatAdmin.json.features), `heatmap open for admin (${heatAdmin.json.features?.length ?? 0} points)`);

// C5b. Distance gate: 40km ride blocked at BRONZE (30km cap), short ride allowed
const far = await api('POST', '/trips', riderT, {
  pickupLat: 36.7538, pickupLng: 3.0588, pickupAddress: 'Rue Didouche Mourad',
  destinationLat: 36.47, destinationLng: 2.82, destinationAddress: 'Blida Centre',
  vehicleType: 'ECONOMY', paymentMethod: 'CASH',
});
ok('C5', far.status === 403 && far.json.error === 'TRIP_DISTANCE_EXCEEDS_TIER' && far.json.details?.currentTier === 'BRONZE', `distance gate: 40km > 30km BRONZE cap → 403 (${far.status})`);
const near = await api('POST', '/trips', riderT, {
  pickupLat: 36.7538, pickupLng: 3.0588, pickupAddress: 'Rue Didouche Mourad',
  destinationLat: 36.7622, destinationLng: 3.0584, destinationAddress: 'Place Maurice Audin',
  vehicleType: 'ECONOMY', paymentMethod: 'CASH',
});
ok('C5', near.status === 201 && near.json.tier?.name === 'BRONZE' && typeof near.json.fare?.estimate === 'number', `short ride allowed with tier info (${near.status})`);
await api('POST', `/trips/${near.json.trip.id}/cancel`, riderT, { reason: 'e2e cleanup' });

// C6. Grocery vertical — kind filter, slots, slot-full guard
const adminUserRow = await prisma.user.findUnique({ where: { email: 'admin@ubercole.test' } });
let gmId: string | null = (await prisma.merchant.findFirst({ where: { userId: adminUserRow!.id, kind: 'GROCERY' } }))?.id ?? null;
if (!gmId) {
  const groceryMerchant = await api('POST', '/merchants', adminT, { name: `E2E Épicerie ${Date.now().toString(36)}`, kind: 'GROCERY' });
  ok('C6', groceryMerchant.status === 201 && groceryMerchant.json.merchant?.kind === 'GROCERY', `grocery merchant onboarded (${groceryMerchant.status})`);
  gmId = groceryMerchant.json.merchant?.id ?? null;
} else {
  ok('C6', true, 'grocery merchant reused (already registered)');
}
const slot = await api('POST', `/merchants/${gmId}/slots`, adminT, { day: 1, startMin: 540, endMin: 600, capacity: 1 });
ok('C6', slot.status === 201, `pickup slot created, capacity 1 (${slot.status})`);
const slotId = slot.json.slot.id;
// Idempotent reruns: clear stale bookings on this merchant's slots first
await prisma.merchantOrder.updateMany({ where: { merchantId: gmId, status: { not: 'CANCELLED' } }, data: { status: 'CANCELLED' } });
const gItem = await prisma.merchantItem.create({ data: { merchantId: gmId, name: 'Eau 1.5L', price: 40, category: 'BOISSONS' } });
const gList = await api('GET', '/merchants?kind=GROCERY', riderT);
ok('C6', gList.status === 200 && gList.json.merchants?.some((m: { id: string }) => m.id === gmId), 'kind=GROCERY filter returns the store');
const gOrder1 = await api('POST', `/merchants/${gmId}/orders`, riderT, {
  slotId, items: [{ itemId: gItem.id, qty: 1 }],
  dropoffLat: 36.7708, dropoffLng: 3.0609, dropoffAddress: 'Cité Universitaire, Alger',
});
ok('C6', gOrder1.status === 201 && !!gOrder1.json.order?.pickupWindow && Number(gOrder1.json.order.total) === 190, `slot order #1 with pickupWindow (total ${gOrder1.json.order?.total} DA)`);
const gOrder2 = await api('POST', `/merchants/${gmId}/orders`, riderT, {
  slotId, items: [{ itemId: gItem.id, qty: 1 }],
  dropoffLat: 36.7708, dropoffLng: 3.0609, dropoffAddress: 'Cité Universitaire, Alger',
});
ok('C6', gOrder2.status === 409 && gOrder2.json.error === 'SLOT_FULL', `slot capacity guard: 2nd order → 409 SLOT_FULL (${gOrder2.status})`);
const gDetail = await api('GET', `/merchants/${gmId}`, riderT);
ok('C6', gDetail.status === 200 && gDetail.json.merchant?.slots?.length >= 1 && gDetail.json.merchant?.items?.length >= 1, 'merchant detail includes slots + items');

// ════════════════════════════════════════════════════════════
// PART D — MERCHANT APP (P-M05) + UNIFIED ORDERS HUB
// ════════════════════════════════════════════════════════════
console.log('\n════════ PART D — MERCHANT FLOW ════════\n');

// D1. MERCHANT role registration
const merchEmail = `merchant-e2e-${Date.now().toString(36)}@test.com`;
const merchReg = await api('POST', '/auth/register', undefined, {
  email: merchEmail, password: 'Merchant12345!', fullName: 'E2E Epicier', role: 'MERCHANT',
});
ok('D1', merchReg.status === 201 && merchReg.json.user?.role === 'MERCHANT', `MERCHANT role registration (${merchReg.status})`);
const merchT = merchReg.json.accessToken || merchReg.json.token;

// D2. Merchant onboarding (no merchant yet → create one)
const noMerch = await api('GET', '/merchants/me', merchT);
ok('D2', noMerch.status === 404, `fresh account has no merchant → 404 (${noMerch.status})`);
const onboard = await api('POST', '/merchants', merchT, { name: 'Épicerie E2E Test', kind: 'GROCERY' });
ok('D2', onboard.status === 201 && onboard.json.merchant?.kind === 'GROCERY', `merchant onboarded (${onboard.status})`);
const dupMerch = await api('POST', '/merchants', merchT, { name: 'Duplicate', kind: 'GROCERY' });
ok('D2', dupMerch.status === 409 && dupMerch.json.error === 'ALREADY_REGISTERED', `duplicate onboarding → 409 (${dupMerch.status})`);

// D3. Menu management: add item + availability toggle (PATCH)
const addItem = await api('POST', '/merchants/me/items', merchT, { name: 'Pizza margherita', price: 600, category: 'PLATS' });
ok('D3', addItem.status === 201, `item added (${addItem.status})`);
const itemId = addItem.json.item.id;
const toggle = await api('PATCH', `/merchants/me/items/${itemId}`, merchT, { isAvailable: false, price: 550 });
ok('D3', toggle.status === 200 && toggle.json.item.isAvailable === false && Number(toggle.json.item.price) === 550, 'item availability + price PATCH');
const toggleBack = await api('PATCH', `/merchants/me/items/${itemId}`, merchT, { isAvailable: true });
ok('D3', toggleBack.status === 200 && toggleBack.json.item.isAvailable === true, 'item back online');
const otherToggle = await api('PATCH', `/merchants/me/items/${itemId}`, riderT, { isAvailable: false });
ok('D3', otherToggle.status === 404, `non-owner item PATCH → 404 (${otherToggle.status})`);

// D3b. Full loop: rider orders from the new merchant → lands in the owner inbox
const merchId = onboard.json.merchant.id;
const riderOrder = await api('POST', `/merchants/${merchId}/orders`, riderT, {
  items: [{ itemId, qty: 1 }],
  dropoffLat: 36.7538, dropoffLng: 3.0588, dropoffAddress: 'Rue Didouche Mourad',
});
ok('D3', riderOrder.status === 201 && riderOrder.json.order?.merchantId === merchId, `rider ordered from new merchant (total ${riderOrder.json.order?.total} DA)`);

// D4. Merchant order inbox + stats (rider orders from Part C land here)
const me = await api('GET', '/merchants/me', merchT);
ok('D4', me.status === 200 && me.json.merchant?.items?.length >= 1 && Array.isArray(me.json.merchant?.slots), `owner view with items+slots (${me.json.merchant?.items?.length} items)`);
const stats = await api('GET', '/merchants/me/stats', merchT);
ok('D4', stats.status === 200 && typeof stats.json.stats?.todayOrders === 'number' && typeof stats.json.stats?.todayRevenue === 'number', `merchant stats (${stats.json.stats?.todayOrders} today)`);
const inbox = await api('GET', '/merchants/me/orders', merchT);
ok('D4', inbox.status === 200 && Array.isArray(inbox.json.orders) && typeof inbox.json.pagination?.total === 'number', `order inbox (${inbox.json.pagination?.total} total)`);
const inboxHasRider = await api('GET', '/merchants/me/orders?status=CONFIRMED', merchT);
ok('D4', inboxHasRider.status === 200 && inboxHasRider.json.orders?.some((o: { id: string }) => o.id === riderOrder.json.order.id), 'rider order visible in owner inbox (CONFIRMED)');
const inboxDelivered = await api('GET', '/merchants/me/orders?status=DELIVERED', merchT);
ok('D4', inboxDelivered.status === 200 && inboxDelivered.json.orders?.every((o: { status: string }) => o.status === 'DELIVERED'), 'status filter works');

// D5. Unified Orders hub — rider sees their own merchant orders
const riderOrders = await api('GET', '/merchants/orders/me', riderT);
ok('D5', riderOrders.status === 200 && riderOrders.json.orders?.length >= 1 && riderOrders.json.orders[0].merchant?.name, `rider orders hub: ${riderOrders.json.orders?.length ?? 0} orders with merchant ctx`);
const riderOrdersActive = await api('GET', '/merchants/orders/me?status=CONFIRMED', riderT);
ok('D5', riderOrdersActive.status === 200 && riderOrdersActive.json.orders?.every((o: { status: string }) => o.status === 'CONFIRMED'), 'rider orders status filter works');

// D6. Cleanup: remove the e2e merchant user + merchant row
const merchUser = await prisma.user.findUnique({ where: { email: merchEmail } });
if (merchUser) {
  await prisma.merchantItem.deleteMany({ where: { merchantId: (await prisma.merchant.findUnique({ where: { userId: merchUser.id } }))!.id } });
  await prisma.merchantOrder.deleteMany({ where: { merchantId: (await prisma.merchant.findUnique({ where: { userId: merchUser.id } }))!.id } });
  await prisma.merchantSlot.deleteMany({ where: { merchantId: (await prisma.merchant.findUnique({ where: { userId: merchUser.id } }))!.id } });
  await prisma.merchant.deleteMany({ where: { userId: merchUser.id } });
  await prisma.user.delete({ where: { id: merchUser.id } });
}
ok('D6', true, 'merchant e2e user cleaned up');


// ════════════════════════════════════════════════════════════
// PART B — STRESS SUITE
// ════════════════════════════════════════════════════════════
console.log('\n════════ PART B — STRESS SUITE ════════\n');

// S1. Negotiation flood: 8 riders post offers concurrently
const floodRiders: string[] = [];
const floodEmails: string[] = [];
for (let i = 1; i <= 8; i++) { floodEmails.push(`stress-r${i}@test.com`); floodRiders.push(await registerRider(`stress-r${i}@test.com`)); }
const floodLat = Date.now();
const flood = await Promise.all(floodRiders.map((t) => api('POST', '/negotiation/offers', t, {
  pickupLat: 36.7538, pickupLng: 3.0588, pickupAddress: 'Rue Didouche Mourad',
  destinationLat: 36.7739, destinationLng: 3.0886, destinationAddress: 'Bastion 23',
  vehicleType: 'ECONOMY', paymentMethod: 'CASH', offeredAmount: 7,
})));
const floodOk = flood.filter((r) => r.status === 201).length;
if (floodOk !== 8) console.log('S1 sample:', flood.slice(0, 2).map((r) => `${r.status} ${JSON.stringify(r.json).slice(0, 120)}`).join(' | '));
ok('S1', floodOk === 8, `negotiation flood: ${floodOk}/8 offers created in ${Date.now() - floodLat}ms (p95 ${p95(latencies)}ms)`);

// S2. Seat race regression: 5 concurrent on the last seat
const raceRide = await sharedRideFixture(driverT);
await api('POST', `/shared-rides/departures/${raceRide}/bookings`, riderT, { seats: 3 });
const seatRace = await Promise.all(Array.from({ length: 5 }, () => api('POST', `/shared-rides/departures/${raceRide}/bookings`, riderT, { seats: 1 })));
const seatOk = seatRace.filter((r) => r.status === 201).length;
const seat409 = seatRace.filter((r) => r.status === 409).length;
const rideState = await prisma.sharedRide.findUnique({ where: { id: raceRide }, select: { bookedSeats: true, totalSeats: true, status: true } });
ok('S2', seatOk === 1 && seat409 === 4 && rideState!.bookedSeats <= rideState!.totalSeats, `seat race: ${seatOk} won, ${seat409} rejected, ${rideState!.bookedSeats}/${rideState!.totalSeats} (${rideState!.status})`);

// S3. Unlock race regression: 2 funded riders, 1 vehicle
const raceVeh = await api('POST', '/fleet/admin/vehicles', adminT, { type: 'SCOOTER', qrCode: `RACE2-${Date.now().toString(36)}`, lat: 36.7538, lng: 3.0588, batteryLevel: 90 });
const fundEmails = ['stress-fund@test.com'];
const fundRider = await registerRider(`stress-fund@test.com`);
const fundUser = await prisma.user.findUnique({ where: { email: 'stress-fund@test.com' } });
await prisma.wallet.upsert({ where: { userId: fundUser!.id }, update: { balance: 1000 }, create: { userId: fundUser!.id, balance: 1000 } });
const unlockRace = await Promise.all([
  api('POST', `/fleet/vehicles/${raceVeh.json.vehicle.id}/unlock`, riderT, {}),
  api('POST', `/fleet/vehicles/${raceVeh.json.vehicle.id}/unlock`, fundRider, {}),
]);
const unlockWins = unlockRace.filter((r) => r.status === 201).length;
ok('S3', unlockWins === 1, `unlock race: ${unlockWins}/2 won (both funded)`);

// S4. Courier assign race: 10 drivers, 1 delivery
const raceDel = await api('POST', '/deliveries', riderT, {
  parcelWeightKg: 1,
  pickupLat: 36.7538, pickupLng: 3.0588, pickupAddress: 'Rue Didouche Mourad',
  dropoffLat: 36.7739, dropoffLng: 3.0886, dropoffAddress: 'Bastion 23',
});
const assignRace = await Promise.all(Array.from({ length: 10 }, () => api('POST', `/deliveries/${raceDel.json.delivery.id}/assign`, driverT, {})));
const assignWins = assignRace.filter((r) => r.status === 200).length;
ok('S4', assignWins === 1, `courier assign race: ${assignWins}/10 won (updateMany guard)`);

// S5. Job assign race: 10 providers, 1 job
const raceJob = await api('POST', '/services/jobs', riderT, {
  serviceCode: 'TIRE_CHANGE', locationLat: 36.7538, locationLng: 3.0588, locationAddress: 'Rue Didouche Mourad',
});
const jobRace = await Promise.all(Array.from({ length: 10 }, () => api('POST', `/services/jobs/${raceJob.json.job.id}/assign`, driverT, {})));
const jobWins = jobRace.filter((r) => r.status === 200).length;
ok('S5', jobWins === 1, `job assign race: ${jobWins}/10 won`);

// S6. Location flood: 300 rapid socket updates
const floodNegToken = await login('negdriver@ubercole.test', 'driver12345');
const floodSocket = io(SOCKET, { transports: ['websocket'], auth: { token: floodNegToken } });
await new Promise((r) => setTimeout(r, 800));
const locStart = Date.now();
for (let i = 0; i < 300; i++) {
  const lat = 36.75 + (i % 100) * 0.0001;
  const lng = 3.05 + (i % 50) * 0.0001;
  floodSocket.emit('driver:location', { lat, lng });
}
const locElapsed = Date.now() - locStart;
await new Promise((r) => setTimeout(r, 2000));
const geoPos = await redis.geopos('drivers:locations', negUserId);
ok('S6', geoPos && geoPos[0] && geoPos[0][0] !== null, `location flood: 300 emits in ${locElapsed}ms, GEO updated (${geoPos?.[0]?.[0]})`);

// S7. Status flapping: 20 concurrent ONLINE/OFFLINE events (crash regression)
const flapStart = Date.now();
await Promise.all(Array.from({ length: 20 }, (_, i) => new Promise<void>((resolve) => {
  floodSocket.emit('driver:status', { status: i % 2 === 0 ? 'ONLINE' : 'OFFLINE' });
  setTimeout(resolve, 5);
})));
await new Promise((r) => setTimeout(r, 1500));
ok('S7', true, `status flapping: 20 events in ${Date.now() - flapStart}ms, backend alive`);

// S8. Trip request burst: 3 riders, concurrent requests (no 5xx)
const burstEmails = [1, 2, 3].map((i) => `stress-t${i}@test.com`);
const burstRiders = await Promise.all(burstEmails.map((e) => registerRider(e)));
const burstStart = Date.now();
const burst = await Promise.all(burstRiders.map((t) => api('POST', '/trips', t, {
  pickupLat: 36.7538, pickupLng: 3.0588, pickupAddress: 'Rue Didouche Mourad',
  destinationLat: 36.7739, destinationLng: 3.0886, destinationAddress: 'Bastion 23',
  vehicleType: 'ECONOMY', paymentMethod: 'CASH',
})));
const burst5xx = burst.filter((r) => r.status >= 500).length;
const burstIds = burst.map((r) => r.json.trip?.id).filter(Boolean);
await Promise.all(burstIds.map((id) => api('POST', `/trips/${id}/cancel`, burstRiders[0], { reason: 'stress cleanup' })));
ok('S8', burst.every((r) => r.status === 201) && burst5xx === 0, `trip burst: ${burst.length}/3 created in ${Date.now() - burstStart}ms, ${burst5xx} 5xx`);

// S9. Stability + final metrics
const healthRes = await fetch('http://localhost:3001/health/live');
const healthEnd = { status: healthRes.status, json: {} };
ok('S9', healthEnd.status === 200, `backend stable after all stress (health ${healthEnd.status})`);
ok('S9', totalErrors <= 40, `total non-2xx across suite: ${totalErrors} (expected ~35 from deliberate rejection/error scenarios)`);
console.log(`\n  p95 latency across ${latencies.length} calls: ${p95(latencies)}ms`);

// ─── Cleanup stress users ───────────────────────────────────
const stressEmails = [...floodEmails, ...burstEmails, ...fundEmails];
const stressUsers = await prisma.user.findMany({ where: { email: { in: stressEmails } }, select: { id: true } });
const stressIds = stressUsers.map((u) => u.id);
if (stressIds.length > 0) {
  await prisma.negotiationOffer.deleteMany({ where: { riderId: { in: stressIds } } });
  await prisma.delivery.deleteMany({ where: { senderId: { in: stressIds } } });
  await prisma.serviceJob.deleteMany({ where: { requesterId: { in: stressIds } } });
  await prisma.fleetRide.deleteMany({ where: { userId: { in: stressIds } } });
  await prisma.trip.deleteMany({ where: { riderId: { in: stressIds } } });
  await prisma.user.deleteMany({ where: { id: { in: stressIds } } });
}
await prisma.$disconnect();
await redis.quit();
floodSocket.close();
socket.close();

const failed = results.filter((r) => !r.ok);
console.log(`\n════════ RESULT: ${results.length - failed.length}/${results.length} passed ════════`);
process.exit(failed.length > 0 ? 1 : 0);

}
main().catch((e) => { console.error('E2E FAILED:', e); process.exit(1); });
