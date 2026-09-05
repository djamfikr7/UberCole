# UberCole03 — Consolidated Knowledge Base (Single Source of Truth)

> **Last verified:** 2026-09-04 (deep audit + live rebuild).
> This file is the authoritative runtime truth. The `wiki/` folder holds design
> specs; where this file and an older wiki page disagree, **this file wins**
> until the wiki page is re-synced (see §12).

---

## 1. Platform snapshot

| Item | Value |
|---|---|
| Repo | `/media/fi/NewVolume10/project01/UberCole 03` (NTFS fuseblk — see §10) |
| Git | `djamfikr7/UberCole.git`, branch `master` |
| Backend | Node 22 + Fastify + Prisma + Socket.IO + BullMQ, `apps/backend/src/index.ts:1` |
| Mobile | Expo SDK 51, RN 0.74.5, expo-router, NativeWind, Zustand, `socket.io-client` |
| Web | Next.js + Tailwind, `apps/admin-web`, `apps/dispatcher-web` |
| DB | PostgreSQL (PostGIS), staging DB `ubercole_staging`, 17 migrations |
| Cache/queue | Redis + BullMQ (staging instance, password-protected) |
| Maps | OSRM `:5000`, Valhalla `:8002`, Photon `:2322` (public fallback for OSRM in local `.env`) |
| Storage | MinIO `:9000-9001` |
| Edge | Caddy `:80/:443`, `tls internal` (self-signed), hosts `*.ubercole.com` → 127.0.0.1 |

---

## 2. Runtime topology (what is actually running, 2026-09-04)

| Container | External → internal | Health |
|---|---|---|
| `ubercole-stg-backend` | `:3005`→3001 (REST), `:3006`→3002 (Socket.IO) | healthy (`/health/ready` = postgres ok, redis ok) |
| `ubercole-stg-postgres` | `:5433`→5432 | healthy |
| `ubercole-stg-redis` | internal only | healthy |
| `ubercole-stg-admin-web` | `:4001`→3000 | healthy, `NEXT_PUBLIC_API_URL=https://api.ubercole.com` |
| `ubercole-stg-dispatcher-web` | `:3011`→3010/3003 | healthy, same API URL |
| `ubercole-stg-caddy` | `:80`,`:443` | healthy |
| `ubercole-osrm` `:5000`, `ubercole-valhalla` `:8002`, `ubercole-minio` | direct | healthy |
| `ubercole-postgres` `:5432`, `ubercole-redis` | local-dev pair (NOT used by staging) | up |

Browser entry points (accept the self-signed cert once):
`https://admin.ubercole.com/login`, `https://dispatch.ubercole.com/login`,
API `https://api.ubercole.com/health/ready`.

Phone entry points (Wi-Fi LAN, current DHCP IP **192.168.100.16**):
`http://192.168.100.16:3005` (REST), `http://192.168.100.16:3006` (socket).
`apps/{rider,driver,merchant}-mobile/.env` carry these values; they are **baked
at JS-bundle time** — if the DHCP IP changes, update the 3 `.env` files and rebuild.

---

## 3. Backend inventory (`apps/backend/src`)

**Bootstrap** `index.ts`: 35 route modules (§4 table for prefixes), JWT 15 min
access + 7 day refresh (`authenticate`/`authorize` decorators, `:168-188`),
global rate limit 1000/min dev, multipart 25 MB, Swagger `/docs`, idempotency
hook, `AppError` handler. Workers started in-process: matching, negotiation,
shared-rides materializer, hourly suspension-expiry sweep. Crash guards for
unhandled rejections/exceptions.

**Socket** `realtime/socket.handlers.ts` (port 3002): JWT handshake
(`auth.token`), rooms `role:*`, `user:*`, `trip:*`. Events in:
`driver:location` (1 s throttle → Redis GEO + DB + trip-room + dispatcher-room),
`driver:status` (string OR `{status}` object form), `trip:accept`/`trip:decline`
(→ Redis pub/sub offer channel), `trip:join`/`trip:leave`, `trip:status`
(writes ANY status to DB + broadcasts), `message:send` (persists + emits
`message:new`). Disconnect: 10 s grace, active-trip protection.
Module export `emitToTripRoom()` lets REST routes push socket events (G6 chat bridge).

**Workers:** `matching.worker.ts` (GEO radii 5→10→20 km, ONLINE + ACTIVE-vehicle
filter, 5 attempts × 30 s, subscribe-before-emit, `match:found`/`match:failed` +
persistent notifications), `negotiation.worker.ts` (fan-out + 60 s expiry),
`shared-rides.worker.ts` (departure materialization tick).

**Services (20):** analytics, cancellation, driver-suspension, feature-flags,
google-maps, maps, negotiation, notification (+FCM/Twilio/SES adapters),
payments (75/25 split, suspension threshold **15**), pricing, promotions, quest,
referral, settlement (G1 delivery engine, idempotent on `settledAt`), surge.
**Utils:** app-error, circuit-breaker, geo (parking-zone ray-cast), idempotency, logger.

**Prisma:** 65 models, 13 enums (`schema.prisma`, 1426 lines). Money types are
free-form `WalletTransaction.type` strings (`TRIP_EARNING`, `MERCHANT_EARNING`,
`COURIER_EARNING`, …), not a DB enum. No `middleware/` dir (auth is inline).

---

## 4. Route table (prefix → module, all verified in source)

`/health` · `/api/v1/auth` · `/users` · `/drivers` · `/drivers-ext` · `/trips`
· `/pricing` · `/payments` · `/promotions` · `/maps` · `/google` · `/wallet`
· `/ratings` · `/admin` · `/admin-ext` · `/notifications` · `/dispatcher`
· `/dispatch` · `/verification` · `/messages` · `/support` · `/places`
· `/cities` + `/admin/cities` · `/negotiation` · `/deliveries` · `/services`
(car services) · `/food` (**merchant vertical**, incl. all `/merchants*`)
· `/fleet` · `/` (communications: `/calls`, `/sos`, `/chat/assist`; loyalty
`/loyalty/me` + `/admin/loyalty`; settlement `/merchants/me/settlements`,
`/payouts*`, `/admin/*`; analytics `/analytics/events`; quests `/quests*`;
shared rides `/shared-routes*`, `/shared-rides/*`). ~190 endpoints total.

---

## 5. Mobile apps (verified 2026-09-04)

Shared client pattern (all 3): 10 s timeout, GET retry ×2 + backoff/jitter,
single-flight 401 refresh, fire-and-forget push-token registration (G2),
SecureStore (native) / localStorage (web).

- **rider-mobile** (`com.ubercole.rider`, 35 screens): trip flow
`request-ride` (POST `/pricing/estimate`, POST `/maps/route`, POST `/trips` —
body matches `createTripSchema` 1:1) → `trip-tracking` (polls `GET /trips/:id`
+ socket `trip:join`, `driver:location`, `trip:status`, `match:found`) →
auto-nav to `trip-summary` rating. `trip-store` (G7 snapshot + server
reconcile), `trip-chat` (room join + `message:new` + 4 s poll fallback).
Verticals: food/grocery/courier/shared-rides/negotiate/fleet/roadside/loyalty.
- **driver-mobile** (`com.ubercole.driver`, 17 screens): `driver-store`
(module socket, `autoConnect:false`, auth-first, 30×10 s reconnect,
dual accept: socket `trip:accept` + REST `POST /trips/:id/accept`),
`dashboard` (ONLINE toggle → `driver:status`), `incoming-request`,
`active-trip` (**arrive/start via dev-only `sim-advance`**, complete via real
endpoint), `trip-chat`, jobs (deliveries + car-service jobs), quests, wallet.
- **merchant-mobile** (`com.ubercole.merchant`, 6 screens): dashboard (register
→ POST, orders inbox, stats), menu (items CRUD), slots, wallet (balance,
settlements, payouts), settings.

---

## 6. Web apps

- **admin-web** `:4001` (26 pages): every called path verified present in §4
(users/trips/drivers/verification/cities/pricing/promos/payments/settlements/
payouts/merchants/ratings/settings/audit/analytics/notifications/loyalty/SOS/
surge-zones/wallet-topups/feature-flags/admins). Same resilient api-client
pattern (`NEXT_PUBLIC_API_URL`, localStorage tokens).
- **dispatcher-web** `:3011` (9 pages): live map (`dispatch-map`), driver
picker, trips, zones, alerts, broadcast, reports; socket `driver:location`,
`driver:status`, `trip:status`; manual assign/reassign verified present.

---

## 7. Auth & realtime wiring (the interaction chain)

Login `POST /api/v1/auth/login` → `{accessToken (15 m), refreshToken (7 d)}` →
SecureStore (`ubercole_access_token` rider/merchant, `driver_access_token`
driver) → `Authorization: Bearer` on REST; `{token}` in socket handshake
(`socket.auth` BEFORE connect). Rooms: backend joins `user:*` on connect;
clients join `trip:*` explicitly.

Ride chain: rider `POST /trips` → BullMQ `matching` → GEO lookup → socket
`trip:offer` → `user:{driver}` → driver app card → `trip:accept` (socket) +
`POST /trips/:id/accept` (REST fallback) → worker marks MATCHED →
`match:found` → `user:{rider}` → rider tracking. Driver GPS: app emits
`driver:location` → rider map marker. Chat: REST POST → `emitToTripRoom` →
`message:new`.

---

## 8. Feature flags (staging Redis, `feature_flag:*`)

ON (`1`): `food_delivery`, `surge_pricing`, `wallet_payments`, `promo_codes`,
`in_app_messaging`, `driver_kyc`, `cancellation_fees`, `referral_program`.
OFF (`0`): `negotiable_pricing`, `courier_delivery`, `vehicle_services`,
`fleet_sharing`, `shared_rides`, `scheduled_rides`, `multi_vehicle`,
push/sms/email. **Note:** rider/driver negotiation + courier + fleet screens
exist but their backend gates are OFF — those flows 403 until enabled.

## 9. Test accounts (staging DB `ubercole_staging`)

`rider@ubercole.test` / `rider12345` (RIDER),
`driver@ubercole.test` / `driver12345` (DRIVER, profile OFFLINE idle, vehicle
ECONOMY/ACTIVE — matching-eligible once ONLINE + in GEO),
`merchant@ubercole.test` / `merchant12345` (MERCHANT role; demo business
`Chez Karim` RESTAURANT/ACTIVE registered 2026-09-04 with item
`Couscous Royal` 450 DA — visible live in rider Restauration),
`admin@ubercole.test`, `dispatcher@ubercole.test` (passwords follow the same
`{role}12345` pattern; see `apps/backend/prisma/seed.ts`).

---

## 10. Platform constraints (must-know)

- **NTFS repo**: recursive delete of `android/build` / `android/app/build`
hangs the fuse kernel. NEVER `rm -rf` build outputs on NTFS. All APK builds
run on ext4 scratch `/home/fi/ubc-build` (monorepo mirror: `apps/*`,
`packages/*`, root `package.json`/`tsconfig.json`, `node_modules` symlink to
the NTFS root — reads are fine).
- **Env is baked at bundle time**: `EXPO_PUBLIC_*` inlines from `.env` during
the gradle bundle step. Rebuild after any URL change. Plain
`process.env.EXPO_PUBLIC_X` inlines; `(process.env as …).X` does NOT (fixed
everywhere 2026-09-04).
- **DHCP**: the LAN IP changes (was `.36`, now `.16`). If the phone cannot
reach the backend, check `ip route get 1.1.1.1` first.
- **Screenshot vs tap coords**: device is 1280×2800; `screencap` returns
924×2016 AND the y-mapping is non-linear — NEVER scale screenshot pixels.
Use `uiautomator dump` bounds (device pixels) for `input tap`.
- **30 s offer window**: matching offers expire 30 s after emission; the app
keeps showing the stale card. Verify `currentOffer.tripId` is still MATCHING
before trusting a tap.
- **Someone may be holding the phone**: a camera app (`Dar`) and WhatsApp
notifications appeared mid-test — taps/accepts may come from the human, and
foreground apps may change under automation. Re-verify focus
(`dumpsys window`) before blind taps.

---

## 11. Findings & fix log

### 2026-09-04 audit — FIXED (in this tree + fresh APKs)

- **F0** Mobile `.env` pointed at `localhost` (unreachable from a physical
phone) and the prior IP (`.36`) went stale. → All 3 `.env` set to
`http://192.168.100.16:3005`/`:3006`; APKs rebuilt.
- **F-driver-env** `(process.env as Record<…>)` in
`driver-mobile/.../trip-chat.tsx:63`, `driver-mobile/.../voice-recorder.ts:14`
defeated babel inlining. → Plain `process.env.` form.
- **F-merchant-spec-divergence (resolved in favor of SPEC+DEPLOYED)**. The
working tree had moved merchant routes to `/api/v1/food/*` with matching app
changes, but the deployed backend + wiki FR-SV-003 both define
`/api/v1/merchants*`. An initial `/food` "fix" was proven wrong on-device
(`Route POST:/api/v1/food/merchants not found`) and fully reverted: all 13
app call sites, `tests/e2e/all-in-one-e2e.ts`, and the `foodRoutes` prefix
(`index.ts:219` → `/api/v1`, matching HEAD). NEVER use `/food/merchants`
against staging.
- **Cleanup**: removed empty `apps/driver-mobile/android_stale_bak/`, stale
`apps/driver-mobile/cookies.txt`.

### 2026-09-04 audit — OPEN (ranked)

- **O-map (PARTLY FIXED 2026-09-04)** Map showed Monaco + no route traces.
Root cause PROVEN: local OSRM holds Monaco data and returns HTTP-200
degenerate Monaco geometry (`cuziGilfl@??` = 43.72322,7.41077, dist=0)
for Algerian coords; deployed `getRoute` (image, no zero-guard) passed it
through → app cameras flew to Monaco. FIXED at the source: staging
`OSRM_URL` → `https://router.project-osrm.org` (`.env.staging:64`,
container recreated, no rebuild) — live `/maps/route` now returns real
Algiers geometry (verified 3570 m/500 s). All three map surfaces draw
traces from LIVE `/maps/route` (+ straight-line fallback), so no client
rebuild was needed for traces. REMAINS: `routeEncoded` persistence is
source-only (absent from the image's `trip.routes.js` — needs a future
image rebuild to take effect); proper fix is reloading local OSRM with an
Algeria extract instead of the public demo (rate-limited).
- **O-gps (FIXED in tree; driver APK rebuilt 18:09 + installed, rider ETA
APK rebuilt — both staged in `.tmp/apks/`)** Driver used dead
`navigator.geolocation` (always Algiers fallback, never real GPS). →
Real `expo-location` GPS (permission once, 5 s cadence) with documented
Algiers fallback when denied. Rider driver-ETA upgraded from simulated
countdown to haversine-from-live-driver-position (falls back when
unknown). Driver active-trip gained an external **Navigate** button
(`geo:` intent → pickup/destination). Backend `GET /trips/:id` already
returns `driver.currentLat/currentLng` (verified live) — no change needed.
Rider-to-driver visibility (rider streaming its own GPS) is NOT
implemented anywhere (no backend support) — recorded follow-up, rider
position is never collected by design today.

- **O1 HIGH** Deployed image lacks driver arrive/start: source-only
`sim-advance` was never deployed. Add real `POST /trips/:id/arrive`,
`POST /trips/:id/start` (driver-guarded), point the app at them, redeploy.
- **O2 HIGH** Driver socket uses the raw stored access token with no
refresh-and-retry on `connect_error` (15 min expiry → silent offer loss).
Add refresh-on-`connect_error` in `driver-store` (+ rider `trip-tracking`).
- **O3 MEDIUM** Socket disconnect grace timer cannot be cancelled on
reconnect (compares `socket.data` on the dead socket). Use a
`Map<userId, timeout>` keyed by user, cleared on new connect.
- **O4 MEDIUM** Stale offer cards never clear client-side; Accept on an
expired offer 409s silently. Clear `currentOffer` on `match:failed`-style
timeout or make accept surface the error.
- **O5 LOW** `$` rendered instead of DA/DZD on driver offer/trip/history
screens.
- **O6 LOW** `atob` in rider `rehydrateTrip` (no Hermes global; swallowed by
try/catch — remove).
- **O7 INFO** Root `node_modules/@ubercole/*` IntxLNK links re-corrupted for
api, backend, admin-web, dispatcher-web, merchant-mobile, shared, types, ui,
utils (rider-mobile + driver-mobile intact). Re-run the symlink repair before
any root `npm run typecheck/lint`.
- **O8 INFO** `splashes tempaltes/` (35 MB, untracked, unreferenced) and
`.tmp/apks/*expoav*.apk` + `rider-debug-expoav.apk` (~380 MB superseded)
are reclaimable.

### Deployed-image vs source route gaps (staging image = truth)

Image has 217 paths. Missing vs source: `sim-advance`, `sim-assign`,
`cleanup-active` (trips), `drivers-ext/emergency`, `shared-routes
materialize`, `google/*` (4), `fleet/rides/active+end` (partial). All
P0 rider/driver/merchant/settlement/wallet/chat/negotiation paths EXCEPT O1
are present in the image.

---

## 12. Spec-vs-code matrix (wiki modules → delivery)

- 🟢 DELIVERED: Auth, Users, Drivers, Vehicles, Trips, Pricing, Matching,
Payments, Wallet, CashPayments, Promotions, Messaging (+G6 bridge),
Ratings, Reviews, Support, Dispatcher, Admin, Analytics, Maps, OfflineSync,
Cities, SharedRides, ServiceVerticals (moto/courier/food/roadside/fleet),
SettlementEngine, Notifications (+G2), LoyaltyTiers, Communications (calls,
SOS, assist), Realtime, Negotiation (code complete; flag OFF), Quests.
- 🟡 PARTIAL: Merchant onboarding (works E2E; seed lacks a demo Merchant —
register in-app), fleet parking enforcement (no QR hardware), saved-places.
- 🔴 ABSENT vs spec: driver arrive/start on the DEPLOYED backend (O1);
`DriverSubscription` (V2, acknowledged); ADR-0020 phases B–D.
- ⚠️ STALE WIKI: `Architecture.md` monorepo/services diagrams predate the
`apps/backend` monolith; several module pages still carry 2026-07-29 stamps
that predate the G1–G6/G wrench work (behavior verified in code 2026-09-04).

> Rule (unchanged): code change → wiki update; wiki change → code validation.
`wiki/index.md` remains the doc map; this file is the runtime truth.