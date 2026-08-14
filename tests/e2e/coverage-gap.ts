/**
 * UberCole — Coverage-Gap Completion E2E
 * =======================================
 * Fills the documented test-coverage gaps that the legacy all-in-one suite
 * never exercised. Covers the features shipped after the original script:
 *   auth-password  : forgot/reset round-trip via Redis+notification
 *   users          : change-password, saved places CRUD
 *   drivers        : availability schedule, vehicle add, documents upload
 *   promotions     : admin CRUD + validate + public lookup
 *   payments       : wallet top-up request → admin confirm
 *   notifications  : list / unread / mark-read / preferences
 *   dispatcher     : metrics, alerts, reports, zones, broadcast
 *   verification   : upload → my-documents → admin queue → reject
 *   support        : ticket lifecycle
 *   admin          : settings, feature flags, ban/lift, surge zones, pricing rules
 *   maps           : geocode + route (fallback behavior)
 *   cities         : admin CRUD
 *
 * Usage: npx tsx tests/e2e/coverage-gap.ts
 * Prereq: backend :3001 up, seeded DB (rider/driver/admin/dispatcher@ubercole.test)
 */

import { PrismaClient } from '@prisma/client';
import Redis from 'ioredis';

const API = 'http://localhost:3001/api/v1';
const prisma = new PrismaClient();
const redis = new Redis('redis://localhost:6379');

const results: Array<{ section: string; ok: boolean; detail: string }> = [];
const ok = (section: string, cond: boolean, detail: string) => {
  results.push({ section, ok: cond, detail });
  console.log(`${cond ? '✓' : '✗ FAIL'} [${section}] ${detail}`);
};

async function api(method: string, path: string, token?: string, body?: unknown) {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${API}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

const login = async (email: string, pw: string) => {
  const { json } = await api('POST', '/auth/login', undefined, { email, password: pw });
  return json.accessToken || json.token;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// Tail-based suffix: keeps the *least* significant base36 digits so codes are
// unique across runs (truncating the head would collide within the same hour).
const uniq = (p: string) => `${p}-${Date.now().toString(36).slice(-6)}`;

async function main() {
  const riderT = await login('rider@ubercole.test', 'rider12345');
  const driverT = await login('driver@ubercole.test', 'driver12345');
  const adminT = await login('admin@ubercole.test', 'admin12345');
  const dispatcherT = await login('dispatcher@ubercole.test', 'dispatcher12345');
  if (!riderT || !driverT || !adminT || !dispatcherT) {
    console.error('FATAL: seeded user login failed — run db:seed first');
    process.exit(1);
  }
  const riderUser = await prisma.user.findUnique({ where: { email: 'rider@ubercole.test' } });

  // ─── AUTH PASSWORD (forgot → code → reset → relogin → restore) ───
  const fp = await api('POST', '/auth/forgot-password', undefined, { email: 'rider@ubercole.test' });
  ok('auth-password', fp.status === 200, `forgot-password issued code (${fp.status})`);
  await sleep(600); // let the async notifyUser persist the Notification row
  const notif = await prisma.notification.findFirst({
    where: { userId: riderUser!.id, type: 'PASSWORD_RESET' }, orderBy: { createdAt: 'desc' },
  });
  const codeMatch = notif?.body?.match(/\d{6}/);
  if (codeMatch) {
    const newPw = 'GapTest12345!';
    const rp = await api('POST', '/auth/reset-password', undefined, { email: 'rider@ubercole.test', code: codeMatch[0], newPassword: newPw });
    const relogin = await api('POST', '/auth/login', undefined, { email: 'rider@ubercole.test', password: newPw });
    ok('auth-password', rp.status === 200 && relogin.status === 200, `reset round-trip succeeded (reset ${rp.status}, relogin ${relogin.status})`);
    // restore original password via change-password
    const restore = await api('POST', '/users/me/change-password', relogin.json.accessToken, { currentPassword: newPw, newPassword: 'rider12345' });
    ok('auth-password', restore.status === 200, `original password restored (${restore.status})`);
  } else {
    ok('auth-password', false, 'no PASSWORD_RESET notification code found in DB');
  }
  const badReset = await api('POST', '/auth/reset-password', undefined, { email: 'rider@ubercole.test', code: '000000', newPassword: 'Whatever123!' });
  ok('auth-password', badReset.status === 400, `invalid code rejected (${badReset.status})`);

  // ─── USERS: change-password + saved places ───
  const cp = await api('POST', '/users/me/change-password', riderT, { currentPassword: 'rider12345', newPassword: 'Temp12345!' });
  const cpLogin = await api('POST', '/auth/login', undefined, { email: 'rider@ubercole.test', password: 'Temp12345!' });
  ok('users', cp.status === 200 && cpLogin.status === 200, `change-password → relogin (${cp.status}/${cpLogin.status})`);
  if (cpLogin.status === 200) {
    await api('POST', '/users/me/change-password', cpLogin.json.accessToken, { currentPassword: 'Temp12345!', newPassword: 'rider12345' });
  }
  const spName = uniq('Home');
  const sp = await api('POST', '/users/me/saved-places', riderT, { label: spName, address: 'Rue Didouche', lat: 36.7538, lng: 3.0588 });
  const spList = await api('GET', '/users/me/saved-places', riderT);
  const found = (spList.json.places ?? spList.json.savedPlaces ?? []).find((p: { label?: string; name?: string }) => (p.label ?? p.name) === spName);
  ok('users', sp.status === 201 && !!found, `saved place created + listed (${sp.status})`);
  if (sp.json.savedPlace?.id) {
    const del = await api('DELETE', `/users/me/saved-places/${sp.json.savedPlace.id}`, riderT);
    ok('users', del.status === 204 || del.status === 200, `saved place deleted (${del.status})`);
  }

  // ─── DRIVERS: schedule, vehicle add, document upload ───
  const sched = await api('POST', '/drivers-ext/schedule', driverT, { dayOfWeek: 1, startTime: '08:00', endTime: '10:00' });
  const schedGet = await api('GET', '/drivers-ext/schedule', driverT);
  ok('drivers', sched.status === 201 && schedGet.status === 200, `availability schedule set+get (${sched.status}/${schedGet.status})`);
  const plate = uniq('GAP').toUpperCase().slice(0, 10);
  const veh = await api('POST', '/drivers/me/vehicles', driverT, { make: 'Gap', model: 'Gap Test', year: 2023, color: 'White', plateNumber: plate, type: 'ECONOMY' });
  ok('drivers', veh.status === 201, `vehicle added (${veh.status})`);
  const up = await api('POST', '/verification/upload', driverT, { type: 'VEHICLE_PHOTO', fileUrl: 'https://example.com/gap-id.png' });
  ok('drivers', up.status === 200 || up.status === 201, `document uploaded (${up.status})`);

  // ─── PROMOTIONS: admin CRUD + validate + public lookup ───
  const promoCode = uniq('GAP').toUpperCase().slice(0, 10);
  const promo = await api('POST', '/promotions', adminT, { code: promoCode, type: 'FIXED', value: 50, usageLimit: 10, validFrom: new Date(Date.now() - 3600e3).toISOString(), validTo: new Date(Date.now() + 7 * 86400e3).toISOString() });
  ok('promotions', promo.status === 201, `promo created by admin (${promo.status})`);
  const lookup = await api('GET', `/promotions/lookup/${promoCode}`);
  ok('promotions', lookup.status === 200, `public promo lookup (${lookup.status})`);
  const pv = await api('POST', '/promotions/validate', riderT, { code: promoCode, tripFare: 300, vehicleType: 'ECONOMY' });
  ok('promotions', pv.status === 200, `promo validated against fare (${pv.status})`);
  await api('DELETE', `/promotions/${promo.json.promo?.id ?? promo.json.promotion?.id}`, adminT);

  // ─── PAYMENTS: wallet top-up request → admin confirm ───
  const balBefore = Number((await prisma.wallet.findUnique({ where: { userId: riderUser!.id } }))?.balance ?? 0);
  const tu = await api('POST', '/wallet/topup', riderT, { amount: 25, paymentMethod: 'CASH', reference: 'GAP-SUITE' });
  const tuId = tu.json.topUp?.id ?? tu.json.topup?.id;
  ok('payments', tu.status === 201 && !!tuId, `top-up requested PENDING (${tu.status})`);
  if (tuId) {
    const confirm = await api('POST', `/admin/wallet-topups/${tuId}/confirm`, adminT, {});
    const balAfter = Number((await prisma.wallet.findUnique({ where: { userId: riderUser!.id } }))?.balance ?? 0);
    ok('payments', confirm.status === 200 && balAfter === balBefore + 25, `admin confirmed → +25 credited (${balBefore} → ${balAfter})`);
  }

  // ─── NOTIFICATIONS: list / unread / mark-read / prefs ───
  const nList = await api('GET', '/notifications?limit=5', riderT);
  const nUnread = await api('GET', '/notifications/unread-count', riderT);
  ok('notifications', nList.status === 200 && nUnread.status === 200, `list + unread-count (${nList.status}/${nUnread.status}, unread ${nUnread.json.count ?? nUnread.json.unread ?? '?'})`);
  const nFirst = nList.json.notifications?.[0] ?? nList.json.items?.[0];
  if (nFirst?.id) {
    const mr = await api('POST', `/notifications/${nFirst.id}/read`, riderT, {});
    ok('notifications', mr.status === 200, `mark-read (${mr.status})`);
  } else {
    const mrAll = await api('POST', '/notifications/mark-all-read', riderT, {});
    ok('notifications', mrAll.status === 200, `mark-all-read fallback (${mrAll.status})`);
  }
  const prefOff = await api('PUT', '/notifications/preferences', riderT, { emailEnabled: false });
  const prefOn = await api('PUT', '/notifications/preferences', riderT, { emailEnabled: true });
  ok('notifications', prefOff.status === 200 && prefOn.status === 200, `preferences toggle round-trip (${prefOff.status}/${prefOn.status})`);

  // ─── DISPATCHER: metrics / alerts / reports / zones / broadcast ───
  const dMetrics = await api('GET', '/dispatch/metrics', dispatcherT);
  ok('dispatcher', dMetrics.status === 200, `dispatch metrics (${dMetrics.status})`);
  const dAlerts = await api('GET', '/dispatch/alerts', dispatcherT);
  const dAlertId = (dAlerts.json.alerts ?? dAlerts.json.items ?? [])[0]?.id;
  ok('dispatcher', dAlerts.status === 200, `dispatch alerts (${dAlerts.status}, ${dAlerts.json.alerts?.length ?? 0} alerts)`);
  if (dAlertId) {
    const ack = await api('POST', `/dispatch/alerts/${dAlertId}/acknowledge`, dispatcherT, {});
    ok('dispatcher', ack.status === 200, `alert acknowledged (${ack.status})`);
  }
  const dRep = await api('GET', '/dispatch/reports', dispatcherT);
  ok('dispatcher', dRep.status === 200, `dispatch reports (${dRep.status})`);
  const zoneName = uniq('GAP-ZONE');
  const zoneGeo = JSON.stringify({ type: 'Polygon', coordinates: [[[3.04, 36.74], [3.08, 36.74], [3.08, 36.78], [3.04, 36.78], [3.04, 36.74]]] });
  const dZone = await api('POST', '/dispatch/zones', dispatcherT, { name: zoneName, zoneGeo, multiplier: 1.5 });
  const zoneId = dZone.json.zone?.id ?? dZone.json.surgeZone?.id;
  ok('dispatcher', dZone.status === 201 && !!zoneId, `dispatch zone created (${dZone.status})`);
  // Dispatch has NO DELETE route — hard-delete via the admin endpoint (same table).
  if (zoneId) {
    const cleaned = await api('DELETE', `/admin/surge-zones/${zoneId}`, adminT);
    ok('dispatcher', cleaned.status === 200, `dispatch zone cleaned up (${cleaned.status})`);
  }
  const dBroad = await api('POST', '/dispatch/broadcast', dispatcherT, { title: 'Gap test', body: 'Dispatcher broadcast', targetRole: 'RIDER' });
  ok('dispatcher', dBroad.status === 200, `dispatcher broadcast (${dBroad.status})`);

  // ─── VERIFICATION: queue + reject the just-uploaded doc ───
  const vq = await api('GET', '/verification/queue?role=DRIVER&status=PENDING', adminT);
  const docs = vq.json.items ?? vq.json.documents ?? [];
  ok('verification', vq.status === 200 && docs.length >= 1, `verification queue has PENDING docs (${vq.status}, ${docs.length})`);
  const myDocs = await api('GET', '/verification/my-documents', driverT);
  ok('verification', myDocs.status === 200, `driver my-documents (${myDocs.status})`);
  const newest = docs[0];
  if (newest?.id) {
    const rej = await api('POST', `/verification/${newest.id}/reject`, adminT, { reason: 'Gap suite rejection' });
    ok('verification', rej.status === 200, `doc rejected by admin (${rej.status})`);
  }

  // ─── SUPPORT: ticket lifecycle ───
  const tkt = await api('POST', '/support/tickets', riderT, { subject: 'Gap suite ticket', description: 'Testing the support ticket flow end-to-end', category: 'OTHER', priority: 'low' });
  const tktId = tkt.json.ticket?.id ?? tkt.json.id;
  ok('support', tkt.status === 201 && !!tktId, `ticket created (${tkt.status})`);
  if (tktId) {
    const reply = await api('POST', `/support/tickets/${tktId}/reply`, adminT, { content: 'Auto-reply from gap suite' });
    const resolve = await api('POST', `/support/tickets/${tktId}/resolve`, adminT, {});
    ok('support', reply.status === 201 && resolve.status === 200, `admin reply + resolve (${reply.status}/${resolve.status})`);
  }

  // ─── ADMIN: settings / feature flags / ban-lift / surge zones / pricing rules ───
  const settings = await api('PUT', '/admin/settings', adminT, { key: 'test.minFare', value: '100' });
  const settingsGet = await api('GET', '/admin/settings', adminT);
  ok('admin', settings.status === 200 && settingsGet.status === 200, `settings put+get (${settings.status}/${settingsGet.status})`);
  const ff = await api('GET', '/admin-ext/feature-flags', adminT);
  const flags = (ff.json.flags ?? {}) as Record<string, boolean>;
  ok('admin', ff.status === 200 && typeof flags === 'object', `feature flags list (${ff.status})`);
  const flagBefore = flags['surge_pricing'];
  const ffSet = await api('PUT', '/admin-ext/feature-flags/surge_pricing', adminT, { enabled: !flagBefore });
  await api('PUT', '/admin-ext/feature-flags/surge_pricing', adminT, { enabled: flagBefore });
  ok('admin', ffSet.status === 200, `feature flag toggled + restored (${ffSet.status})`);
  const scratchEmail = uniq('banned') + '@test.com';
  const scratch = await api('POST', '/auth/register', undefined, { email: scratchEmail, password: 'Scratch12345!', fullName: 'Gap Ban' });
  const scratchToken = scratch.json.accessToken;
  const scratchUser = await prisma.user.findUnique({ where: { email: scratchEmail } });
  if (scratchUser) {
    const ban = await api('POST', `/admin/users/${scratchUser.id}/ban`, adminT, { reason: 'Gap suite ban test' });
    const lift = await api('POST', `/admin/users/${scratchUser.id}/unban`, adminT, {});
    ok('admin', ban.status === 200 && lift.status === 200, `user ban→unban (${ban.status}/${lift.status})`);
    await prisma.user.delete({ where: { id: scratchUser.id } });
  } else {
    ok('admin', false, 'scratch user not created for ban test');
  }
  void scratchToken;
  const szName = uniq('SURGE');
  const szGeo = JSON.stringify({ type: 'Polygon', coordinates: [[[3.04, 36.74], [3.08, 36.74], [3.08, 36.78], [3.04, 36.78], [3.04, 36.74]]] });
  const sz = await api('POST', '/admin/surge-zones', adminT, { name: szName, zoneGeo: szGeo, multiplier: 2.0 });
  const szId = sz.json.surgeZone?.id ?? sz.json.zone?.id;
  ok('admin', sz.status === 201 && !!szId, `admin surge zone created (${sz.status})`);
  if (szId) await api('DELETE', `/admin/surge-zones/${szId}`, adminT);
  const prRule = await api('POST', '/pricing/rules', adminT, { vehicleType: 'ECONOMY', baseFare: 100, perKmRate: 25, perMinRate: 5, minFare: 150, bookingFee: 10 });
  const prRuleId = prRule.json.rule?.id ?? prRule.json.pricingRule?.id;
  ok('admin', prRule.status === 201, `pricing rule created (${prRule.status})`);
  if (prRuleId) await api('DELETE', `/pricing/rules/${prRuleId}`, adminT);

  // ─── MAPS: geocode + route (fallback-tolerant) ───
  const geo = await api('GET', '/maps/geocode?q=Algiers');
  ok('maps', geo.status === 200 || geo.status === 503, `geocode endpoint (${geo.status})`);
  const route = await api('POST', '/maps/route', undefined, { fromLat: 36.7538, fromLon: 3.0588, toLat: 36.691, toLon: 3.2158 });
  ok('maps', route.status === 200 || route.status === 503, `route endpoint (${route.status})`);

  // ─── CITIES: admin CRUD ───
  const cityName = uniq('CITY');
  const city = await api('POST', '/admin/cities', adminT, { name: cityName, countryCode: 'DZ', timezone: 'Africa/Algiers', currency: 'DZD' });
  const cityId = city.json.city?.id ?? city.json.id;
  ok('cities', city.status === 201 && !!cityId, `city created (${city.status})`);
  if (cityId) {
    const patch = await api('PATCH', `/admin/cities/${cityId}`, adminT, { isActive: false });
    const del = await api('DELETE', `/admin/cities/${cityId}`, adminT);
    ok('cities', patch.status === 200 && (del.status === 200 || del.status === 404), `city deactivate + delete (${patch.status}/${del.status})`);
  }

  await prisma.$disconnect();
  await redis.quit();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n════════ RESULT: ${results.length - failed.length}/${results.length} passed ════════`);
  process.exit(failed.length > 0 ? 1 : 0);
}

main().catch((e) => { console.error('GAP SUITE FAILED:', e); process.exit(1); });
