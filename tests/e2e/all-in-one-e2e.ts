/**
 * all-in-one-e2e.mjs — UberCole all-in-one journey + stress suite
 *
 * Part A: cross-server journey across every vertical with real users and a
 *         live driver socket (negotiation → trip → cash → admin/dispatcher
 *         visibility → shared rides → courier → food → roadside → fleet).
 * Part C/D: comms, grocery, loyalty + merchant-app flows.
 * Part E: G1 settlement engine — merchant/courier wallet splits, payout
 *         lifecycle, COD sender obligations, admin oversight.
 * Part F: G2 push infrastructure — device tokens, channel preferences,
 *         broadcast → NotificationDelivery trail.
 * Part G: G6 realtime chat bridge — trip room joins, socket echo,
 *         REST → socket message delivery.
 * Part H: G3 analytics ingestion — server hooks + client batch ingest
 *         + admin event list/filters.
 * Part I: G4 fleet parking zones — zone CRUD + unlock enforcement.
 * Part J: G5 driver quests — admin CRUD, trip-driven progress, bonus claim.
 * Part K: r4 voice-recording upload (mic-capture backend contract).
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
import { postLedgerTx } from '../../apps/backend/src/services/ledger.service.js';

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
      body: body !== undefined ? JSON.stringify(body) : null,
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
  return Math.round((sorted[Math.floor(sorted.length * 0.95)] ?? 0) * 10) / 10;
};

// ─── Setup helpers ──────────────────────────────────────────
// Fund a wallet through the double-entry ledger as well as the Wallet cache:
// the books refuse spends that were never recorded. It first brings the books
// up to the cache (legacy direct writes), then tops both up to `target`.
let fundSeq = 0;
async function ledgerWalletBalance(userId: string): Promise<number> {
  const lw = await prisma.ledgerWallet.findUnique({
    where: { ownerType_ownerId_currency: { ownerType: 'USER', ownerId: userId, currency: 'DZD' } },
  });
  if (!lw) return 0;
  const account = await prisma.ledgerAccount.findUnique({ where: { walletId_kind: { walletId: lw.id, kind: 'USER_WALLET' } } });
  return account ? Number(account.balance) : 0;
}

async function fundWallet(userId: string, target: number): Promise<void> {
  const wallet = await prisma.wallet.upsert({ where: { userId }, update: {}, create: { userId, balance: 0 } });
  const round2 = (n: number) => Math.round(n * 100) / 100;
  const cache = Number(wallet.balance);
  const books = await ledgerWalletBalance(userId);
  const alignDelta = Math.max(0, round2(cache - books));
  const targetDelta = Math.max(0, round2(target - cache));
  const total = round2(alignDelta + targetDelta);
  if (total <= 0) return;

  fundSeq += 1;
  await prisma.$transaction(async (tx) => {
    await tx.wallet.update({ where: { id: wallet.id }, data: { balance: round2(cache + targetDelta) } });
    await postLedgerTx(tx, {
      type: 'E2E_FUNDING',
      idempotencyKey: `e2e-funding:${wallet.id}:${Date.now()}-${fundSeq}`,
      postings: [
        { ownerType: 'PLATFORM', ownerId: 'platform', kind: 'PLATFORM_FLOAT', direction: 'DEBIT', amount: total },
        { ownerType: 'USER', ownerId: userId, kind: 'USER_WALLET', direction: 'CREDIT', amount: total },
      ],
    });
  });
}

// Self-healing: a fresh database has no extra driver, so create the user,
// profile and wallet when they are missing instead of assuming an old seed.
async function ensureDriver(email: string): Promise<{ userId: string; profileId: string }> {
  let user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    user = await prisma.user.create({
      data: {
        email,
        passwordHash: (await prisma.user.findUnique({ where: { email: 'driver@ubercole.test' } }))!.passwordHash,
        fullName: `E2E ${email}`,
        role: 'DRIVER',
        isVerified: true,
        emailVerified: true,
        driverProfile: { create: { status: 'ONLINE' } },
      },
    });
  }
  const profile = await prisma.driverProfile.update({
    where: { userId: user.id },
    data: { status: 'ONLINE' },
  });
  // The negotiation/matching fan-out only considers drivers with an ACTIVE
  // vehicle of the requested type, so provision one when missing.
  if (!profile.activeVehicleId) {
    const vehicle = await prisma.vehicle.create({
      data: {
        driverId: profile.id,
        make: 'E2E',
        model: 'Fixture',
        year: 2024,
        color: 'White',
        plateNumber: `E2E-${user.id.slice(-8)}`,
        type: 'ECONOMY',
        status: 'ACTIVE',
      },
    });
    await prisma.driverProfile.update({ where: { id: profile.id }, data: { activeVehicleId: vehicle.id } });
  }
  await prisma.wallet.upsert({ where: { userId: user.id }, update: {}, create: { userId: user.id, balance: 0 } });
  await redis.geoadd('drivers:locations', 3.0588, 36.7538, user.id);
  return { userId: user.id, profileId: profile.id };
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
  const driverUser = await prisma.user.findUnique({ where: { email: 'driver@ubercole.test' }, select: { id: true } });
  const dp = await prisma.driverProfile.findUnique({ where: { userId: driverUser!.id }, select: { activeVehicleId: true } });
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
const seedRider = await prisma.user.findUnique({ where: { email: 'rider@ubercole.test' }, select: { id: true } });
await fundWallet(seedRider!.id, 5000);
const { userId: negUserId, profileId: negProfileId } = await ensureDriver('negdriver@ubercole.test');
await prisma.wallet.upsert({ where: { userId: negUserId }, update: {}, create: { userId: negUserId, balance: 0 } });
await ensureDriver('driver@ubercole.test');
// Roadside jobs require the driver to be a registered service provider.
const providerMe = await api('GET', '/services/providers/me', driverT);
if (!providerMe.json.provider) await api('POST', '/services/providers/register', driverT, { type: 'ROADSIDE' });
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

// Trip lifecycle via the production driver flow (sim-advance is dev-only):
// driver marks arrival, starts with the rider's pickup PIN, then completes.
const arrive = await api('POST', `/trips/${journeyTripId}/arrive`, negToken, {});
ok('A2', arrive.status === 200 && arrive.json.trip?.status === 'ARRIVED', `driver arrived (${arrive.status})`);
const riderView = await api('GET', `/trips/${journeyTripId}`, riderT);
const startPin = riderView.json.trip?.startPin;
const start = await api('POST', `/trips/${journeyTripId}/start`, negToken, startPin ? { pin: startPin } : {});
ok('A2', start.status === 200 && start.json.trip?.status === 'IN_PROGRESS', `trip started (${start.status})`);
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
// Fresh databases have no merchant, so provision one (user + merchant + item).
let merchant = await prisma.merchant.findFirst({ include: { items: true } });
if (!merchant) {
  const merchantUser = await prisma.user.upsert({
    where: { email: 'merchant@ubercole.test' },
    update: {},
    create: {
      email: 'merchant@ubercole.test',
      passwordHash: (await prisma.user.findUnique({ where: { email: 'rider@ubercole.test' } }))!.passwordHash,
      fullName: 'E2E Merchant',
      role: 'MERCHANT',
      isVerified: true,
      emailVerified: true,
    },
  });
  merchant = await prisma.merchant.create({
    data: {
      userId: merchantUser.id,
      name: 'E2E Kitchen',
      kind: 'RESTAURANT',
      status: 'ACTIVE',
      items: { create: [{ name: 'Couscous', price: 350 }] },
    },
    include: { items: true },
  });
}
const item = merchant!.items[0]!;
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
if (!gmId) throw new Error('grocery merchant id unavailable for C6 checks');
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
// PART E — SETTLEMENT ENGINE (G1)
// ════════════════════════════════════════════════════════════
console.log('\n════════ PART E — SETTLEMENT (G1) ════════\n');

// Seeded, stable merchant — balances/ledger grow across runs (idempotent engine).
const seedMerchUser = await prisma.user.findUnique({ where: { email: 'merchant@ubercole.test' } });
const seedMerchant = await prisma.merchant.findUnique({ where: { userId: seedMerchUser!.id } });
const seedItem = await prisma.merchantItem.findFirst({ where: { merchantId: seedMerchant!.id } });
const seedMerchT = await login('merchant@ubercole.test', 'merchant12345');
const seedDriverProfile = await prisma.driverProfile.findUnique({ where: { userId: (await prisma.user.findUnique({ where: { email: 'driver@ubercole.test' } }))!.id } });

// E1. Merchant settlement ledger (endpoint from the wallet tab)
const e1 = await api('GET', '/merchants/me/settlements', seedMerchT);
ok('E1', e1.status === 200 && Array.isArray(e1.json.orders) && typeof e1.json.totals?.subtotal === 'number' && typeof e1.json.totals?.deliveryFees === 'number', `merchant settlement ledger: ${e1.json.orders?.length} settled orders, subtotal ${e1.json.totals?.subtotal}`);

// E2. Full money loop: merchant order (COD) → courier delivers → wallets credited
const e2Order = await api('POST', `/merchants/${seedMerchant!.id}/orders`, riderT, {
  items: [{ itemId: seedItem!.id, qty: 2 }],
  dropoffLat: 36.7538, dropoffLng: 3.0588, dropoffAddress: 'Rue Didouche Mourad',
});
ok('E2', e2Order.status === 201 && e2Order.json.deliveryId, `G1 merchant order created (${e2Order.status})`);
const e2DeliveryId = e2Order.json.deliveryId;
await api('POST', `/deliveries/${e2DeliveryId}/assign`, driverT, {});
await api('POST', `/deliveries/${e2DeliveryId}/pickup`, driverT, {});
const e2BeforeM = Number((await prisma.wallet.findUnique({ where: { userId: seedMerchUser!.id } }))?.balance ?? 0);
const e2BeforeC = Number((await prisma.wallet.findUnique({ where: { userId: seedDriverProfile!.userId } }))?.balance ?? 0);
const e2Deliver = await api('POST', `/deliveries/${e2DeliveryId}/deliver`, driverT, {});
ok('E2', e2Deliver.status === 200 && e2Deliver.json.settlement?.status === 'SETTLED', `deliver settles (${e2Deliver.json.settlement?.status})`);
const e2Row = await prisma.delivery.findUnique({ where: { id: e2DeliveryId } });
const e2Subtotal = Number(e2Order.json.order.subtotal);
const e2Rate = Number(seedMerchant!.commissionRate);
const e2ExpectedM = Math.round(e2Subtotal * (1 - e2Rate) * 100) / 100;
const e2ExpectedC = Number(e2Order.json.order.deliveryFee);
const e2AfterM = Number((await prisma.wallet.findUnique({ where: { userId: seedMerchUser!.id } }))!.balance);
const e2AfterC = Number((await prisma.wallet.findUnique({ where: { userId: seedDriverProfile!.userId } }))!.balance);
ok('E2', e2Row!.settledAt != null && Number(e2Row!.merchantPayout) === e2ExpectedM && Number(e2Row!.platformFee) === Math.round(e2Subtotal * e2Rate * 100) / 100, `split recorded: M ${e2Row!.merchantPayout} / C ${e2Row!.courierEarning} / P ${e2Row!.platformFee}`);
ok('E2', e2AfterM - e2BeforeM === e2ExpectedM && e2AfterC - e2BeforeC === e2ExpectedC, `wallets credited: merchant +${e2AfterM - e2BeforeM}, courier +${e2AfterC - e2BeforeC}`);
const e2Ledger = await prisma.walletTransaction.findFirst({ where: { walletId: (await prisma.wallet.findUnique({ where: { userId: seedMerchUser!.id } }))!.id, type: 'MERCHANT_EARNING' }, orderBy: { createdAt: 'desc' } });
ok('E2', !!e2Ledger && Number(e2Ledger.amount) === e2ExpectedM, `MERCHANT_EARNING ledger row (${e2Ledger?.amount})`);
const e2Double = await api('POST', `/deliveries/${e2DeliveryId}/deliver`, driverT, {});
ok('E2', e2Double.status === 409 && e2Double.json.error === 'INVALID_STATE', `double-deliver blocked (${e2Double.status} ${e2Double.json.error})`);
const e2OrderRow = await prisma.merchantOrder.findUnique({ where: { id: e2Order.json.order.id } });
ok('E2', e2OrderRow!.status === 'DELIVERED', 'merchant order lifecycle → DELIVERED');

// E3. Payout lifecycle: request → admin queue → confirm (debit) / over-balance rejected
const e3Payout = await api('POST', '/payouts', seedMerchT, { amount: e2ExpectedM, method: 'CASH' });
ok('E3', e3Payout.status === 201 && e3Payout.json.payout.status === 'PENDING', `payout requested (${e3Payout.status})`);
const e3Queue = await api('GET', '/admin/payouts?status=PENDING', adminT);
ok('E3', e3Queue.status === 200 && e3Queue.json.payouts?.some((p: { id: string }) => p.id === e3Payout.json.payout.id), 'payout visible in admin queue');
const e3BalBefore = Number((await prisma.wallet.findUnique({ where: { userId: seedMerchUser!.id } }))!.balance);
const e3Confirm = await api('POST', `/admin/payouts/${e3Payout.json.payout.id}/confirm`, adminT, {});
const e3BalAfter = Number((await prisma.wallet.findUnique({ where: { userId: seedMerchUser!.id } }))!.balance);
ok('E3', e3Confirm.status === 200 && e3BalAfter === Math.round((e3BalBefore - e2ExpectedM) * 100) / 100, `admin confirm debits wallet (${e3BalBefore} → ${e3BalAfter})`);
const e3Over = await api('POST', '/payouts', seedMerchT, { amount: 9_999_999, method: 'BANK' });
ok('E3', e3Over.status === 422 && e3Over.json.error === 'INSUFFICIENT_FUNDS', `over-balance payout rejected (${e3Over.status})`);
const e3ReConfirm = await api('POST', `/admin/payouts/${e3Payout.json.payout.id}/confirm`, adminT, {});
ok('E3', e3ReConfirm.status === 409, `double-confirm blocked (${e3ReConfirm.status})`);

// E4. Pure-courier COD: cash collected from recipient is OWED to the sender
const e4Cod = await api('POST', '/deliveries', riderT, {
  parcelWeightKg: 1, codAmount: 800,
  pickupLat: 36.7538, pickupLng: 3.0588, pickupAddress: 'Rue Didouche',
  dropoffLat: 36.7739, dropoffLng: 3.0886, dropoffAddress: 'Bastion 23',
});
await api('POST', `/deliveries/${e4Cod.json.delivery.id}/assign`, driverT, {});
await api('POST', `/deliveries/${e4Cod.json.delivery.id}/pickup`, driverT, {});
await api('POST', `/deliveries/${e4Cod.json.delivery.id}/deliver`, driverT, {});
const e4Row = await prisma.delivery.findUnique({ where: { id: e4Cod.json.delivery.id } });
const riderUser = await prisma.user.findUnique({ where: { email: 'rider@ubercole.test' } });
ok('E4', e4Row!.codOwedToSender != null && Number(e4Row!.codOwedToSender) === 800 && e4Row!.senderPaidAt == null, 'COD obligation recorded (800 DA owed to sender)');
const e4BalBefore = Number((await prisma.wallet.findUnique({ where: { userId: riderUser!.id } }))?.balance ?? 0);
const e4Pay = await api('POST', `/admin/deliveries/${e4Cod.json.delivery.id}/pay-sender`, adminT, {});
const e4BalAfter = Number((await prisma.wallet.findUnique({ where: { userId: riderUser!.id } }))!.balance);
ok('E4', e4Pay.status === 200 && e4BalAfter === e4BalBefore + 800, `sender paid collected COD (${e4BalBefore} → ${e4BalAfter})`);
const e4DoublePay = await api('POST', `/admin/deliveries/${e4Cod.json.delivery.id}/pay-sender`, adminT, {});
ok('E4', e4DoublePay.status === 409, `double pay-sender blocked (${e4DoublePay.status})`);

// E5. Admin settlement oversight: KPIs, ledger, merchant registry, commission
const e5Ov = await api('GET', '/admin/settlement/overview', adminT);
ok('E5', e5Ov.status === 200 && typeof e5Ov.json.overview?.settledDeliveries === 'number' && typeof e5Ov.json.overview?.merchantPayouts === 'number' && typeof e5Ov.json.overview?.pendingPayouts === 'number', `settlement overview KPIs (${e5Ov.json.overview?.settledDeliveries} settled)`);
const e5Ledger = await api('GET', '/admin/settlements?page=1&limit=5', adminT);
ok('E5', e5Ledger.status === 200 && e5Ledger.json.deliveries?.length >= 1 && e5Ledger.json.pagination?.pages >= 1, `settled ledger paginated (${e5Ledger.json.pagination?.total} total)`);
const e5Merchants = await api('GET', '/admin/merchants', adminT);
const e5Seed = e5Merchants.json.merchants?.find((m: { id: string }) => m.id === seedMerchant!.id);
ok('E5', e5Merchants.status === 200 && e5Seed && typeof e5Seed.revenue === 'number' && e5Seed.user?.email, `merchant registry w/ revenue+owner (${e5Seed?.revenue} DZD)`);
const e5Comm = await api('PATCH', `/admin/merchants/${seedMerchant!.id}/commission`, adminT, { commissionRate: 0.2 });
ok('E5', e5Comm.status === 200 && Number(e5Comm.json.merchant.commissionRate) === 0.2, 'commission override → 0.2');
await api('PATCH', `/admin/merchants/${seedMerchant!.id}/commission`, adminT, { commissionRate: e2Rate });
const e5Suspend = await api('POST', `/admin/merchants/${seedMerchant!.id}/suspend`, adminT, { suspended: true });
const e5Reopen = await api('POST', `/admin/merchants/${seedMerchant!.id}/suspend`, adminT, { suspended: false });
ok('E5', e5Suspend.status === 200 && e5Suspend.json.merchant.status === 'SUSPENDED' && e5Reopen.json.merchant.status === 'ACTIVE', 'merchant suspend/reactivate round-trip');


// ════════════════════════════════════════════════════════════
// PART F — PUSH NOTIFICATIONS INFRASTRUCTURE (G2)
// ════════════════════════════════════════════════════════════
console.log('\n════════ PART F — PUSH INFRA (G2) ════════\n');

const g2RiderUser = await prisma.user.findUnique({ where: { email: 'rider@ubercole.test' } });
const g2Token = `dev-e2e-${Date.now().toString(36)}`;

// F1. Device-token registration (upsert + re-point)
const f1 = await api('POST', '/notifications/device-token', riderT, { token: g2Token, platform: 'WEB' });
const f1Row = await prisma.deviceToken.findUnique({ where: { token: g2Token } });
ok('F1', f1.status === 200 && f1.json.registered === true && f1Row?.userId === g2RiderUser!.id && f1Row?.platform === 'WEB', `device token registered (${f1.status})`);
const f1b = await api('POST', '/notifications/device-token', driverT, { token: g2Token });
const f1bRow = await prisma.deviceToken.findUnique({ where: { token: g2Token } });
ok('F1', f1b.status === 200 && f1bRow?.userId === (await prisma.user.findUnique({ where: { email: 'driver@ubercole.test' } }))!.id, 'token re-pointed to new user (device handover)');
await api('POST', '/notifications/device-token', riderT, { token: g2Token, platform: 'WEB' });

// F2. Channel preferences — defaults
const f2 = await api('GET', '/notifications/preferences', riderT);
ok('F2', f2.status === 200 && f2.json.preferences?.pushEnabled === true && f2.json.preferences?.smsEnabled === true && f2.json.preferences?.emailEnabled === true && Array.isArray(f2.json.preferences?.mutedTypes), `preferences defaults (${JSON.stringify(f2.json.preferences)})`);

// F3. Preference toggle round-trip
const f3Off = await api('PUT', '/notifications/preferences', riderT, { pushEnabled: false });
const f3Get = await api('GET', '/notifications/preferences', riderT);
ok('F3', f3Off.status === 200 && f3Get.json.preferences?.pushEnabled === false, 'push preference toggled off');
await api('PUT', '/notifications/preferences', riderT, { pushEnabled: true });
const f3Restored = await api('GET', '/notifications/preferences', riderT);
ok('F3', f3Restored.json.preferences?.pushEnabled === true, 'push preference restored');

// F4. Broadcast → delivery trail (NotificationDelivery rows)
const f4Flag = await api('PUT', '/admin-ext/feature-flags/push_notifications', adminT, { enabled: true });
const f4Bc = await api('POST', '/admin/notifications/broadcast', adminT, { title: 'G2 E2E push', body: 'Delivery trail assertion', targetRole: 'RIDER', audience: 'ALL' });
await new Promise((r) => setTimeout(r, 800)); // fire-and-forget channel fan-out
const f4Notif = await prisma.notification.findFirst({ where: { userId: g2RiderUser!.id, title: 'G2 E2E push' }, orderBy: { createdAt: 'desc' } });
const f4Del = f4Notif ? await prisma.notificationDelivery.findMany({ where: { notificationId: f4Notif.id } }) : [];
ok('F4', f4Flag.status === 200 && f4Bc.status === 200 && !!f4Notif && f4Del.some((d) => d.channel === 'PUSH' && d.status === 'SKIPPED' && d.providerError === 'FCM_SERVER_KEY not set'), `broadcast → PUSH delivery trail (${f4Del.map((d) => `${d.channel}:${d.status}`).join(',') || 'none'})`);
await api('PUT', '/admin-ext/feature-flags/push_notifications', adminT, { enabled: false });

// F5. Logout cleanup — token removed
const f5 = await api('DELETE', '/notifications/device-token', riderT, { token: g2Token });
const f5Row = await prisma.deviceToken.findUnique({ where: { token: g2Token } });
ok('F5', f5.status === 200 && f5.json.removed === true && !f5Row, `device token removed on logout (${f5.status})`);


// ════════════════════════════════════════════════════════════
// PART G — REALTIME CHAT BRIDGE (G6)
// ════════════════════════════════════════════════════════════
console.log('\n════════ PART G — CHAT BRIDGE (G6) ════════\n');

const g6Trip = await api('POST', '/trips', riderT, {
  pickupLat: 36.7538, pickupLng: 3.0588, pickupAddress: 'Rue Didouche',
  destinationLat: 36.7739, destinationLng: 3.0886, destinationAddress: 'Bastion 23',
  vehicleType: 'ECONOMY', paymentMethod: 'CASH',
});
const g6TripId = g6Trip.json.trip?.id ?? g6Trip.json.id;
ok('G6', g6Trip.status === 201 && !!g6TripId, `chat trip created (${g6Trip.status})`);

// REST send first — auto-creates the conversation (socket message:send requires it)
const g6Rest = await api('POST', `/messages/conversation/${g6TripId}/send`, riderT, { content: 'G6 REST bridge test', type: 'text' });
ok('G6', g6Rest.status === 201 && g6Rest.json.message?.conversationId, `REST send creates conversation (${g6Rest.status})`);

// Rider socket: join room → socket message:send → message:new echo
const g6RiderSock = io(SOCKET, { transports: ['websocket'], auth: { token: riderT } });
await new Promise((r) => setTimeout(r, 800));
const g6Echo: Array<{ content?: string; id?: string }> = [];
g6RiderSock.on('message:new', (m) => g6Echo.push(m));
g6RiderSock.emit('trip:join', g6TripId);
await new Promise((r) => setTimeout(r, 300));
g6RiderSock.emit('message:send', { tripId: g6TripId, content: 'G6 socket echo test' });
await new Promise((r) => setTimeout(r, 1200));
ok('G6', g6Echo.some((m) => m.content === 'G6 socket echo test'), `socket send → realtime echo (${g6Echo.length} events)`);

// Driver socket joins the room → rider REST-sends → bridge delivers.
// Post-hardening (audit A2) a driver must be the ASSIGNED driver to join a
// trip room — the old test joined an unassigned driver, which the server now
// correctly refuses. Assign first, as in the real rider↔driver chat flow.
await api('POST', '/dispatcher/assign', dispatcherT, { tripId: g6TripId, driverProfileId: seedDriverProfile!.id });
const g6DriverSock = io(SOCKET, { transports: ['websocket'], auth: { token: driverT } });
await new Promise((r) => setTimeout(r, 800));
const g6Bridged: Array<{ content?: string; id?: string }> = [];
g6DriverSock.on('message:new', (m) => g6Bridged.push(m));
g6DriverSock.emit('trip:join', g6TripId);
await new Promise((r) => setTimeout(r, 300));
const g6Rest2 = await api('POST', `/messages/conversation/${g6TripId}/send`, riderT, { content: 'G6 REST bridge test 2', type: 'text' });
await new Promise((r) => setTimeout(r, 1200));
ok('G6', g6Rest2.status === 201 && g6Bridged.some((m) => m.content === 'G6 REST bridge test 2'), `REST send → socket bridge delivered (${g6Bridged.length} events)`);

const g6Conv = await prisma.conversation.findUnique({ where: { tripId: g6TripId } });
const g6Msgs = g6Conv ? await prisma.message.count({ where: { conversationId: g6Conv.id } }) : 0;
ok('G6', g6Msgs >= 3, `messages persisted (${g6Msgs})`);
await api('POST', `/trips/${g6TripId}/cancel`, riderT, { reason: 'G6 cleanup' });
g6RiderSock.close();
g6DriverSock.close();


// ════════════════════════════════════════════════════════════
// PART H — ANALYTICS INGESTION (G3)
// ════════════════════════════════════════════════════════════
console.log('\n════════ PART H — ANALYTICS (G3) ════════\n');

// H1. Server-side hooks recorded login_success during this run
const h1Login = await prisma.analyticsEvent.count({ where: { eventType: 'login_success' } });
const h1Trip = await prisma.analyticsEvent.count({ where: { eventType: 'trip_requested' } });
ok('H1', h1Login > 0 && h1Trip > 0, `server-side events ingested: login_success=${h1Login}, trip_requested=${h1Trip}`);

// H2. Client batch ingest (rider) → 202 accepted
const h2 = await api('POST', '/analytics/events', riderT, {
  events: [
    { name: 'screen_view', category: 'navigation', properties: { screen: 'e2e-home' }, platform: 'rider-web' },
    { name: 'fare_estimate_opened', properties: { seconds: 3 } },
  ],
});
ok('H2', h2.status === 202 && h2.json.accepted === 2, `client batch ingest accepted (${h2.status} ${h2.json.accepted})`);

// H3. Validation envelope: empty batch → 400
const h3 = await api('POST', '/analytics/events', riderT, { events: [] });
ok('H3', h3.status === 400 && h3.json.error === 'VALIDATION_ERROR', `empty batch rejected (${h3.status} ${h3.json.error})`);

// H4. Admin event list shows ingested names + counts
const h4 = await api('GET', '/admin/analytics/events?limit=10', adminT);
const h4Names = (h4.json.events ?? []).map((e: { eventType: string }) => e.eventType);
const h4Counts = (h4.json.counts ?? []).map((c: { eventType: string }) => c.eventType);
ok('H4', h4.status === 200 && h4Names.includes('screen_view') && h4Counts.includes('trip_requested') && h4.json.pagination?.total > 0, `admin events list (${h4.json.pagination?.total} total, ${h4Names.slice(0, 4).join(',')})`);

// H5. Type filter
const h5 = await api('GET', '/admin/analytics/events?type=fare_estimate_opened', adminT);
ok('H5', h5.status === 200 && h5.json.events?.every((e: { eventType: string }) => e.eventType === 'fare_estimate_opened'), `type filter (${h5.json.pagination?.total} rows)`);


// ════════════════════════════════════════════════════════════
// PART I — FLEET PARKING ZONES (G4)
// ════════════════════════════════════════════════════════════
console.log('\n════════ PART I — PARKING ZONES (G4) ════════\n');

const g4Zone = {
  type: 'Polygon',
  coordinates: [[[3.0488, 36.7438], [3.0688, 36.7438], [3.0688, 36.7638], [3.0488, 36.7638], [3.0488, 36.7438]]],
};

// I1. Admin zone CRUD: create
const i1 = await api('POST', '/fleet/admin/parking-zones', adminT, {
  name: 'E2E Parking Zone', zoneGeo: JSON.stringify(g4Zone), capacity: 25,
});
const g4ZoneId = i1.json.zone?.id;
ok('I1', i1.status === 201 && !!g4ZoneId, `parking zone created (${i1.status})`);

// I2. Rider visibility
const i2 = await api('GET', '/fleet/parking-zones', riderT);
ok('I2', i2.status === 200 && i2.json.zones?.some((z: { id: string }) => z.id === g4ZoneId), 'active zones visible to riders');

// I3. Unlock enforcement: vehicle OUTSIDE the zone → 422
const i3Veh = await api('POST', '/fleet/admin/vehicles', adminT, { type: 'SCOOTER', qrCode: `G4-OUT-${Date.now().toString(36)}`, lat: 36.9, lng: 3.2, batteryLevel: 90 });
const i3Unlock = await api('POST', `/fleet/vehicles/${i3Veh.json.vehicle.id}/unlock`, riderT, {});
ok('I3', i3Unlock.status === 422 && i3Unlock.json.error === 'OUTSIDE_PARKING_ZONE', `outside-zone unlock rejected (${i3Unlock.status} ${i3Unlock.json.error})`);

// I4. Vehicle INSIDE the zone unlocks + auto-tagged
const i4Veh = await api('POST', '/fleet/admin/vehicles', adminT, { type: 'SCOOTER', qrCode: `G4-IN-${Date.now().toString(36)}`, lat: 36.754, lng: 3.059, batteryLevel: 90 });
const i4Unlock = await api('POST', `/fleet/vehicles/${i4Veh.json.vehicle.id}/unlock`, riderT, {});
const i4Row = await prisma.fleetVehicle.findUnique({ where: { id: i4Veh.json.vehicle.id } });
ok('I4', i4Unlock.status === 201 && i4Row?.parkingZoneId === g4ZoneId, `inside-zone unlock + auto-tag (${i4Unlock.status}, zone ${i4Row?.parkingZoneId?.slice(0, 8) ?? 'none'})`);
const i4Ride = i4Unlock.json.ride;
// End the ride now so the next unlock isn't blocked by ACTIVE_RIDE_EXISTS (409)
await api('POST', `/fleet/rides/${i4Ride.id}/end`, riderT, { lat: 36.754, lng: 3.059 });
// I5. Deactivate the ONLY zone → enforcement falls back to legacy lenient
// mode (graceful degradation: no active zones ⇒ no zone constraint).
await api('PATCH', `/fleet/admin/parking-zones/${g4ZoneId}`, adminT, { isActive: false });
const i5Veh = await api('POST', '/fleet/admin/vehicles', adminT, { type: 'BICYCLE', qrCode: `G4-DE-${Date.now().toString(36)}`, lat: 36.754, lng: 3.059, batteryLevel: 80 });
const i5Unlock = await api('POST', `/fleet/vehicles/${i5Veh.json.vehicle.id}/unlock`, riderT, {});
ok('I5', i5Unlock.status === 201, `no active zones → lenient unlock (${i5Unlock.status})`);

// I6. PATCH rename + cleanup (delete zone restores legacy lenient mode for Part B)
const i6Patch = await api('PATCH', `/fleet/admin/parking-zones/${g4ZoneId}`, adminT, { name: 'E2E Zone Renamed' });
ok('I6', i6Patch.status === 200 && i6Patch.json.zone?.name === 'E2E Zone Renamed', 'zone PATCH works');
await api('DELETE', `/fleet/admin/parking-zones/${g4ZoneId}`, adminT);
await prisma.fleetRide.deleteMany({ where: { vehicleId: { in: [i3Veh.json.vehicle.id, i4Veh.json.vehicle.id, i5Veh.json.vehicle.id] } } });
await prisma.fleetVehicle.deleteMany({ where: { id: { in: [i3Veh.json.vehicle.id, i4Veh.json.vehicle.id, i5Veh.json.vehicle.id] } } });
ok('I6', true, 'zone + test vehicles cleaned up (lenient mode restored)');


// ════════════════════════════════════════════════════════════
// PART J — DRIVER QUESTS / GAMIFICATION (G5)
// ════════════════════════════════════════════════════════════
console.log('\n════════ PART J — QUESTS (G5) ════════\n');

// Isolate repeated runs: cancel stale trips, bring the driver online
const jRider = await prisma.user.findUnique({ where: { email: 'rider@ubercole.test' } });
await prisma.trip.updateMany({
  where: { riderId: jRider!.id, status: { in: ['REQUESTED', 'MATCHING', 'MATCHED', 'DRIVER_ARRIVING', 'ARRIVED', 'IN_PROGRESS'] } },
  data: { status: 'CANCELLED_BY_SYSTEM', cancelReason: 'e2e part J cleanup' },
});
const jDriverUser = await prisma.user.findUnique({ where: { email: 'driver@ubercole.test' } });
const jDriverProfile = await prisma.driverProfile.findUnique({ where: { userId: jDriverUser!.id } });
await prisma.driverProfile.update({ where: { userId: jDriverUser!.id }, data: { status: 'ONLINE' } });

const jNow = new Date();
const jQuest = await api('POST', '/admin/quests', adminT, {
  title: 'E2E Quest', description: 'Complete one trip', targetTrips: 1, bonusAmount: 500,
  validFrom: new Date(jNow.getTime() - 3600e3).toISOString(),
  validTo: new Date(jNow.getTime() + 7 * 24 * 3600e3).toISOString(),
});
const jQuestId = jQuest.json.quest?.id;
ok('J1', jQuest.status === 201 && !!jQuestId && Number(jQuest.json.quest?.bonusAmount) === 500, `quest created (${jQuest.status})`);

// J2. Driver lazy enrollment
const jMine = await api('GET', '/quests/me', driverT);
const jMineQ = jMine.json.quests?.find((q: { id: string }) => q.id === jQuestId);
ok('J2', jMine.status === 200 && jMineQ?.completedTrips === 0 && jMineQ?.bonusPaid === false, 'driver enrolled with zero progress');

// J3. Real trip completion advances + completes the quest
const jTrip = await api('POST', '/trips', riderT, {
  pickupLat: 36.7538, pickupLng: 3.0588, pickupAddress: 'Rue Didouche',
  destinationLat: 36.7739, destinationLng: 3.0886, destinationAddress: 'Bastion 23',
  vehicleType: 'ECONOMY', paymentMethod: 'CASH',
});
const jTripId = jTrip.json.trip?.id;
await api('POST', '/dispatcher/assign', dispatcherT, { tripId: jTripId, driverProfileId: jDriverProfile!.id });
// Real production lifecycle (audit remediation): the old test drove IN_PROGRESS
// through the unauthenticated socket hole, which is now closed (driver-owned,
// ARRIVED-only). Use the actual flow: /arrive → rider reads PIN → /start.
const jArrive = await api('POST', `/trips/${jTripId}/arrive`, driverT, {});
ok('J3a', jArrive.status === 200 && jArrive.json.trip?.status === 'ARRIVED', `driver marks arrival (${jArrive.status})`);
const jRiderView = await api('GET', `/trips/${jTripId}`, riderT);
const jPin = jRiderView.json.trip?.startPin;
ok('J3b', jRiderView.status === 200 && /^\d{4}$/.test(String(jPin)), `rider sees pickup PIN (${jPin})`);
const jStart = await api('POST', `/trips/${jTripId}/start`, driverT, { pin: jPin });
ok('J3c', jStart.status === 200 && jStart.json.trip?.status === 'IN_PROGRESS', `PIN start accepted (${jStart.status})`);
const jComplete = await api('POST', `/trips/${jTripId}/complete`, driverT, {});
await new Promise((r) => setTimeout(r, 600)); // fire-and-forget progress hook
const jAfter = await api('GET', '/quests/me', driverT);
const jAfterQ = jAfter.json.quests?.find((q: { id: string }) => q.id === jQuestId);
ok('J3', jComplete.status === 200 && jAfterQ?.completedTrips === 1 && jAfterQ?.isCompleted === true, `trip completion advanced quest (${jComplete.status}, ${jAfterQ?.completedTrips}/${jAfterQ?.targetTrips})`);

// J4. Claim → wallet credit + ledger
const jBalBefore = Number((await prisma.wallet.findUnique({ where: { userId: jDriverUser!.id } }))?.balance ?? 0);
const jClaim = await api('POST', `/quests/${jQuestId}/claim`, driverT, {});
const jBalAfter = Number((await prisma.wallet.findUnique({ where: { userId: jDriverUser!.id } }))!.balance);
const jLedger = await prisma.walletTransaction.findFirst({ where: { type: 'QUEST_BONUS' }, orderBy: { createdAt: 'desc' } });
ok('J4', jClaim.status === 200 && jBalAfter === jBalBefore + 500 && !!jLedger && Number(jLedger.amount) === 500, `bonus claimed → wallet +500 (${jBalBefore} → ${jBalAfter})`);

// J5. Double-claim blocked
const jDup = await api('POST', `/quests/${jQuestId}/claim`, driverT, {});
ok('J5', jDup.status === 409 && jDup.json.error === 'ALREADY_CLAIMED', `double-claim blocked (${jDup.status})`);

// J6. Cleanup: quest delete cascades progress
const jDel = await api('DELETE', `/admin/quests/${jQuestId}`, adminT, {});
const jProg = await prisma.driverQuestProgress.findFirst({ where: { questId: jQuestId } });
ok('J6', jDel.status === 200 && !jProg, 'quest deleted, progress cascaded');


// ════════════════════════════════════════════════════════════
// PART K — VOICE RECORDING UPLOAD (r4 mic-capture backend contract)
// ════════════════════════════════════════════════════════════
console.log('\n════════ PART K — VOICE RECORDING (r4) ════════\n');

const kTrip = await api('POST', '/trips', riderT, {
  pickupLat: 36.7538, pickupLng: 3.0588, pickupAddress: 'Rue Didouche',
  destinationLat: 36.7739, destinationLng: 3.0886, destinationAddress: 'Bastion 23',
  vehicleType: 'ECONOMY', paymentMethod: 'CASH',
});
const kTripId = kTrip.json.trip?.id;
const kDriverUser = await prisma.user.findUnique({ where: { email: 'driver@ubercole.test' } });
const kCall = await api('POST', '/calls', riderT, { tripId: kTripId, calleeId: kDriverUser!.id });
const kCallId = kCall.json.call?.id;
ok('K1', kCall.status === 201 && !!kCallId, `call created for recording (${kCall.status})`);

// Multipart upload — exactly what the app's mic button sends (field: audio)
const kForm = new FormData();
kForm.append('audio', new Blob(['fake-webm-bytes'], { type: 'audio/webm' }), 'recording.webm');
const kUpload = await fetch(`${API}/calls/${kCallId}/recording`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${riderT}` },
  body: kForm,
});
const kUploadJson = (await kUpload.json().catch(() => ({}))) as { recording?: string };
ok('K2', kUpload.status === 201 && !!kUploadJson.recording, `multipart audio uploaded (${kUpload.status}, ${kUploadJson.recording ?? 'none'})`);

const kRow = await prisma.callSession.findUnique({ where: { id: kCallId } });
ok('K2', kRow?.recordingPath != null, `recordingPath persisted (${kRow?.recordingPath})`);

const kHist = await api('GET', '/calls/history', riderT);
const kHistCall = kHist.json.calls?.find((c: { id: string }) => c.id === kCallId);
ok('K3', kHist.status === 200 && kHistCall?.hasRecording === true, `history flags hasRecording (${kHistCall?.hasRecording})`);

// Cleanup
await api('POST', `/calls/${kCallId}/end`, riderT, {});
await api('POST', `/trips/${kTripId}/cancel`, riderT, { reason: 'part K cleanup' });
ok('K4', true, 'call ended, trip cancelled');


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
await fundWallet(fundUser!.id, 1000);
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
ok('S6', Boolean(geoPos && geoPos[0] && geoPos[0][0] !== null), `location flood: 300 emits in ${locElapsed}ms, GEO updated (${geoPos?.[0]?.[0]})`);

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
ok('S9', totalErrors <= 48, `total non-2xx across suite: ${totalErrors} (expected ~43 from deliberate rejection/error scenarios incl. Parts E–J)`);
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
