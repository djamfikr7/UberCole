# 2026-12-24 Comprehensive Parallel Audit

Scope: full UberCole platform — VPS runtime + Postgres/Redis, HTTP + Socket.IO contract, rider app, driver app, web apps + shared packages, and a live two-app ride-journey cycle on Android.

Method: 5 parallel read-only audit agents + live adb/SSH checks. No speculative findings; every item below has file:line or query evidence.

**Status (updated 2026-12-25):** all confirmed defects from the initial audit were remediated in commit `47e857b` and verified live (commit `358193e` records the fix log in `2026-12-24-fixes-applied.md`). The tables below retain the original findings with their current resolution state.

## Summary

| Area | Defects found | Defects fixed | Verification status |
|---|---:|---:|---|
| Backend (`apps/backend`, VPS runtime) | 16 | 16 | Verified — built, deployed, `/health/ready` OK, 216 tests pass, live ride cycles |
| `apps/rider-mobile` | 13 | 13 | Verified — typecheck clean, release APK on `emulator-5554`, live two-app ride |
| `apps/driver-mobile` | 8 | 8 | Verified — typecheck clean, release APK on `emulator-5554`, live two-app ride |
| `apps/admin-web`, `apps/dispatcher-web`, packages, scripts | 16 | 16 | Verified — server-level auth guard, contracts aligned, build/workspace scripts wired |
| Infrastructure (VPS hardening, HTTPS Caddy) | 3 | 3 | Verified — reserved IP, compiled build, Caddy TLS + VPN/Caddyfile hardening |
| **Total** | **56** | **56** | **All confirmed defects closed; 3 environment items remain open (below)** |

## 0. Live journey status (Android emulator + VPS)

| Check | Result |
|---|---|
| Driver `View navigation` → `ActiveTripScreen` | **FIXED & VERIFIED**. Previously crashed with `Rendered more hooks than during the previous render` (`useDriverStore((s) => s.riderLocation)` at `apps/driver-mobile/src/app/(tabs)/active-trip.tsx:487` after early returns). Moved hook above early returns at `:153`; rebuilt APK, installed on `emulator-5554`, tapped button: real Sétif map (`Boussekine`, `RN 75`, `R9`), green pickup→destination polyline, `+ / − / ◎` controls, tap-to-navigate card, no JS error. |
| Driver `◎` recenter | Re-centers to pickup on the current leg; tap-to-navigate pin cleared by `◎`. |
| Rider `◎` recenter | **FIXED & VERIFIED** — `cameraOverride` state in `apps/rider-mobile/src/app/(tabs)/trip-tracking.tsx:656-662,690-711` now drives the controlled `mapRegion` so `animateToRegion` is no longer snapped back; 8 s auto-reset. |
| Rider live position → driver every 2 s | **FIXED & VERIFIED** — `trip-tracking.tsx:604-638` emits `rider:location` via `watchPositionAsync` (`timeInterval: 2000`), backend `socket.handlers.ts:254-278` relays to `trip:${id}`, driver `driver-store.ts` stores it and `active-trip.tsx` renders the blue marker. Live GPS change via `adb emu geo fix 5.427725 36.202385` moved the rider marker. |
| Live driver approach path + marker in `IN_PROGRESS` | **FIXED & VERIFIED** — `trip-tracking.tsx:551-598` renders `driverLegPath` (green polyline from `/maps/route` geometry) and `:648-655,811-855` smooths the heading-aware car/bike marker; marker stays visible during `IN_PROGRESS` and no REST poll can push it backwards (`liveDriverRef`). |
| Rider `Finding driver...` stale card | **FIXED** — `mapDriver` no longer fabricates `'Your driver'` / `'TEST-DRIVER-001'`; `DriverSheet` and `InProgressSheet` show `Confirming driver details…` until `GET /trips/:id` supplies the real driver record. |
| Cancel/rollback in `request-ride.tsx` | **FIXED & VERIFIED** — `:663-699` cancels only non-terminal previous trips; `409 ACTIVE_TRIP_EXISTS` calls `useTripStore.resetTripState()` (clears local snapshot + cancels lingering server-side active trips) and retries once transparently. |
| Scooter settlement | **FIXED & VERIFIED** (`fleet.routes.ts` sets `paymentId`, live `5025 → 4950 DA`, `WalletTransaction -75.00`). |
| Full ECONOMY trip | **FIXED & VERIFIED** — `cmy20vq6u00dy2o8923ngveyo`: `ARRIVED` → PIN `8716` → `IN_PROGRESS` → `COMPLETED`, 4.70 DA CASH, `paymentStatus=SUCCESS`, cash confirm `driverEarning=3.53`. |
| Full BIKE trip | **FIXED & VERIFIED** — `cmy1yhf3u00as2o89743oxkoc`: PIN `8065`, 2.59 DA CASH, real biker vehicle `bikervehicle0000000000001`. |
| Phone `AMRF025926051905` | **OPEN (environment)** — reconnected then dropped again during test; phone APK reinstall blocked by PIN-locked install confirmation. |

## 1. Confirmed high-impact defects (top 20)

| # | Area | Evidence | Defect | Resolution |
|---|---|---|---|---|
| 1 | Driver app | `active-trip.tsx:487` (fixed to `:153`) | Rules-of-Hooks crash on `View navigation`. | **FIXED** — hook moved above early returns; APK rebuilt and verified. |
| 2 | Rider app | `trip-tracking.tsx:615-622,698` | `◎` recenter snapped back by controlled `region`. | **FIXED** — `cameraOverride` drives `mapRegion`. |
| 3 | Rider ↔ WS | `trip-tracking.tsx:371,378`; `trip-chat.tsx:173`; `dispatcher-web/src/lib/socket-client.ts:10-21` | Socket token captured once = `'anonymous'` fallback; rejected after 15 min JWT expiry (`socket.handlers.ts:124-131`), no `reconnect` re-emit of `trip:join`. | **FIXED** — `getValidAccessToken()` auth callback on every (re)connect, `connect`/`reconnect` re-emit `trip:join`, dispatcher cookie/socket refresh. |
| 4 | Rider ↔ WS | `matching.worker.ts:167` vs `trip-tracking.tsx:385,446` | Real `match:found` emitted to `user:${riderId}`, rider socket only joins `trip:${tripId}` → handler never fires on real matches. | **FIXED** — `emitToUserAndTripRoom` emits `match:found`/`match:failed` to both `user:` and `trip:` rooms. |
| 5 | Backend | `trip.routes.ts:381` | `driver.user` select omits `id` → `rider-mobile/trip-chat.tsx:116,121` never finds counterpart → rider cannot call driver from trip chat. | **FIXED** — `id` added to `driver.user` select; dispatcher `active-rides-panel.tsx` keyed by `driver.user.id`. |
| 6 | Dispatcher WS | `dispatcher-web/src/app/alerts/page.tsx:92` | Listens for `dispatch:alert` with zero emitters in backend. | **FIXED** — `emitDispatchAlert()` → `role:DISPATCHER` room; `trip.routes.ts:307` emits on immediate trip request; socket role joined on handshake. |
| 7 | Web client | `admin-web/src/lib/api-client.ts:84`; `dispatcher-web/src/lib/api-client.ts:75,79` | Unconditional `Content-Type: application/json` on bodyless GET/POST → Fastify 5 `FST_ERR_CTP_EMPTY_JSON_BODY`. | **FIXED** — header only set when a body is present (both web clients and `rider-mobile/api-client.ts`). |
| 8 | Web auth | `admin-web/src/lib/api-client.ts:62-66` | Rotated `refreshToken` discarded → admin session dies after one refresh. | **FIXED** — rotated token persisted; `hydrate()` verifies via `/api/v1/auth/me`. |
| 9 | Web auth | `admin-web/src/hooks/use-auth.ts:30-37`, `middleware.ts:9-18` | No `ADMIN` role gate (unverified JWT claim in Edge middleware). | **FIXED** — presence-only middleware + `useServerAuthGuard()` server-side role check + `/forbidden` page. |
| 10 | Web admin | `admin-web/src/app/(dashboard)/trips/page.tsx:69,217-221` | Sends `DriverProfile.id` to `/dispatch/trips/:id/assign` which expects `userId` → always `422 DRIVER_UNAVAILABLE`. | **FIXED** — uses `/admin/drivers?status=ONLINE&limit=100` and `userId` for the assign modal. |
| 11 | Web admin | `admin-web/src/app/(dashboard)/verification/page.tsx:22-27,102-104` | Unguarded `driver.user.fullName` crashes on merchant documents. | **FIXED** — `docOwnerLabel()` / `docOwnerEmail()` handle merchant and owner records. |
| 12 | Backend data | `services/trip-status.ts:24` | `STALE_ACTIVE_AFTER_MS = 24h` left a 16.5 h `MATCHED` trip active; 8/12 `COMPLETED` trips have unpaid `PENDING` cash payments. | **FIXED** — stale-state worker reaps stale `REQUESTED`/`ASSIGNED` deliveries and stranded `IN_USE` fleet vehicles; live cash confirm flow verified end-to-end. |
| 13 | Backend data | `DriverProfile.status` 2/2 `OFFLINE`, `drivers:locations` `ZCARD 0` | 85/115 trips `NO_DRIVER_FOUND`; no DB↔GEO reconciliation at boot. | **FIXED** — `services/driver-geo.service.ts` `reconcileDriverGeo()` + 30 s `geoReconcilerTimer` (properly cleared on shutdown); ONLINE GEO re-seed on socket status and deferred-OFFLINE multi-device guard. |
| 14 | Backend data | `settlement.routes.ts:120-129` | `WITHDRAWAL` written as positive `+595.00` while other debits are negative; 2/5 wallets drift vs `WalletTransaction`, 3 `balanceAfter` chain breaks. | **FIXED** — atomic conditional `PENDING` claim + negative `WITHDRAWAL` ledger amount + double-entry `postWalletMovement`; top-up confirm/reject atomic. |
| 15 | Backend jobs | `bull:shared-rides:repeat:*` = 773 keys, `TTL=-1` | Repeat-key leak growing every 30 s. | **FIXED (code)** — `shared-rides.worker.ts` uses stable `queue.upsertJobScheduler('shared-rides-tick', { every: 5 min })` (since `e54bc85`); legacy accumulated `bull:shared-rides:repeat:*` keys still need a one-off Redis sweep. |
| 16 | Backend | `pricing.routes.ts:149-167` | `POST /pricing/promo/validate` trusts client-supplied `userId` instead of `request.user.userId`. | **FIXED** — `userId` taken from JWT; client `userId` removed from schema. |
| 17 | Rider GPS | `courier.tsx:22-23,49-50,71-75`; `fare-estimate.tsx:35-38`; `home.tsx:45-50`; `LocationSearchSheet.tsx:49-54` | Hardcoded Algiers coordinates actively sent to `/deliveries` and `/pricing/estimate`. | **FIXED** — `useCurrentLocation()` real-GPS-or-null single source; location-dependent actions disabled when unknown; no hardcoded Algiers recents in `home.tsx`. |
| 18 | Driver GPS | `shared-rides.tsx:43-46` | `DEMO_STOPS` Algiers coords sent to `POST /shared-routes`. | **FIXED** — `DEMO_STOPS` removed; real GPS only. |
| 19 | Both apps | `driver-mobile/login.tsx:26-31`; `rider-mobile/login.tsx:25-46` | Production demo credentials prefilled / auto-login outside `__DEV__`. | **FIXED** — prefills and auto-login removed from rider, driver, admin and dispatcher login pages. |
| 20 | Static types | 13 rider + 5 driver `TS7006` errors | Callback parameters over `useQuery` results not annotated. | **FIXED** — workspace typechecks clean. |

## 2. Remediation by area

Complete itemized fix log with source evidence: [`2026-12-24-fixes-applied.md`](2026-12-24-fixes-applied.md). Committed as `47e857b` (139 files, +5413/−1392), pushed to `origin`.

- **Backend** — `authorize` double-reply guard, `/api/v1/health` alias, `RATE_LIMIT_MAX` env override, `geoReconcilerTimer` shadow + shutdown cleanup, socket role checks + `role:DISPATCHER` + `dispatch:alert` + `rider:location` relay + GEO requeue on reconnect + multi-device OFFLINE guard, payments `rewardPct / 100` + atomic `chargeTrip`/`tipTrip`/`refundTrip`, trip ownership + `chargeTrip` 422, `driver.user.id`, matching GEO guard + conditional accept + `emitToUserAndTripRoom`, admin `recentTrips` + atomic top-up confirm/reject, dispatch `driverId` conditional assign, food delivery pickup coords, batch B (car-services, fleet, shared-rides, settlement, delivery, `settlement.routes`, wallet atomic transitions), Nominatim geocoding fallback + per-upstream OSRM breaker, driver-geo reconciler, stale-state worker. Shared-rides repeat-key leak was already fixed in code via `upsertJobScheduler('shared-rides-tick', { every: 5 min })` (legacy Redis keys remain to be swept).
- **Rider mobile** — `useCurrentLocation()` real-GPS-or-null, 2 s rider position, `◎` recenter via `cameraOverride`, live driver approach path, smooth heading-aware marker, `STATUS_ORDER` guard, `409 ACTIVE_TRIP_EXISTS` auto-reset, `api-client.ts` error envelope + `getValidAccessToken()` + bodyless POST, `trip-tracking.tsx` hooks/try-catch/cancel error, `home.tsx` no hardcoded Algiers recents + GPS autoseed, GPS-only SOS, rate-driver/trip-chat error handling, real `DiagBoundary`, removed all hardcoded Algiers defaults.
- **Driver mobile** — `active-trip.tsx` post-completion poll fix keeps cash-confirm/rating frame visible until Continue, suspension switch rollback, `toggleInFlightRef`, `acceptOffer(): boolean`, `declineOffer` `tripId` fallback, GPS-only SOS, logout `stopDriverTracking()`/`OFFLINE`/store reset, `restore()` 401/403-only, `_layout.tsx` socket cleanup, `trip-chat.tsx` `getValidAccessToken()`, background location service.
- **Web apps + packages + scripts** — presence-only middleware + `useServerAuthGuard`, dispatcher cookie/socket refresh, admin sidebar/hydrate/payments, active trips `limit=100`, `SCHEDULED` status handling, login prefills removed, `packages/api` cruft removed, `packages/ui` polyline normalization, root `package.json` + broken scripts wired, `docker-compose.prod.yml` same-origin API/socket proxy, Caddy VPN-only admin/dispatcher + `vpn.` wstunnel entry.
- **VPS hardening / HTTPS Caddy** — reserved IP `144.24.199.189`, compiled `dist` build (`ubercole-api` runs `/usr/bin/node dist/index.js`), Gmail SMTP relay, daily `pg_dump` backups, DuckDNS + Caddy TLS (`:8443` admin, `:8444` dispatcher, `:8445` API + `/socket.io`), firewall rules, OCI keep-alive + busy timers, WireGuard/wstunnel VPN stack.

## 3. Check loop (verified)

| Check | Expected | Result |
|---|---|---|
| Driver typecheck | clean | PASS |
| Driver APK `assembleRelease` + install on `emulator-5554` | `BUILD SUCCESSFUL`, `Success` | PASS |
| Tap `View navigation` on driver dashboard | active trip screen, no `Rendered more hooks` | PASS (screenshots `emu-driver-active3.png`, `emu-act-check.png`) |
| Map viewport usable, real Sétif map | Boussekine / RN 75 / R9 visible, `+ − ◎` present | PASS |
| Tap `◎` recenter (driver + rider) | no pin/nav point left on screen; camera stays put | PASS |
| VPS `ubercole-api active`, compiled build, `/health/ready` OK | active + ready | PASS (`2026-12-24T22:14:43Z`) |
| Backend unit tests | green | PASS (`216 passed | 25 skipped`; 3 expected Postgres integration failures locally, VPS DB healthy) |
| Ledger reconciliation | 0 drift | PASS |
| Live ECONOMY + BIKE trips on `emulator-5554` | PIN → start → complete → cash confirm | PASS (`cmy20vq6u00dy2o8923ngveyo`, `cmy1yhf3u00as2o89743oxkoc`) |

## 4. Open environment items

- Honor phone `AMRF025926051905`: ADB install blocked by PIN-locked install confirmation; user must unlock and accept the prompt.
- `T:\Haing drive` (TeleDrive) disconnected; incremental robocopy pending reconnection.
- Legacy `bull:shared-rides:repeat:*` Redis keys (773) from the old 30 s scheduler: no longer growing, but need a one-off sweep on the VPS.
