# 2026-12-24 Comprehensive Parallel Audit

Scope: full UberCole platform — VPS runtime + Postgres/Redis, HTTP + Socket.IO contract, rider app, driver app, web apps + shared packages, and a live two-app ride-journey cycle on Android.

Method: 5 parallel read-only audit agents + live adb/SSH checks. No speculative findings; every item below has file:line or query evidence.

## 0. Live journey status (Android emulator + VPS)

| Check | Result |
|---|---|
| Driver `View navigation` → `ActiveTripScreen` | **FIXED & VERIFIED**. Previously crashed with `Rendered more hooks than during the previous render` (`useDriverStore((s) => s.riderLocation)` at `apps/driver-mobile/src/app/(tabs)/active-trip.tsx:487` after early returns). Moved hook above early returns at `:153`; rebuilt APK, installed on `emulator-5554`, tapped button: real Sétif map (`Boussekine`, `RN 75`, `R9`), green pickup→destination polyline, `+ / − / ◎` controls, tap-to-navigate card, no JS error. |
| Driver `◎` recenter | Re-centers to pickup on the current leg; tap-to-navigate pin cleared by `◎`. |
| Rider `◎` recenter | **BROKEN** — controlled `region={mapRegion}` overwrites `animateToRegion` (`trip-tracking.tsx:615-622` vs `:698`). Fix: `cameraOverride` as in `request-ride.tsx:695-708`. |
| Rider live position → driver every 2 s | **IMPLEMENTED** (`trip-tracking.tsx:559` emits `rider:location`, backend `socket.handlers.ts:242` relays, driver `driver-store.ts:246` stores, `active-trip.tsx:523` renders blue marker). Contract audit flagged the event as "dead" because its agent scanned rider code before the 2 s emit was added — confirmed present at `:559`. |
| Rider `Finding driver...` stale card | **OPEN** — while top banner says "Chauffeur en route", card still shows `Finding driver...`, `TEST-DRIVER-001`, `White Toyota Corolla`. |
| Cancel/rollback in `request-ride.tsx` | Implemented (`POST /trips/:id/cancel` before new request); must skip terminal previous statuses (`trip-store.ts` / `request-ride.tsx:641-657`). |
| Scooter settlement | **FIXED & VERIFIED** (`fleet.routes.ts` sets `paymentId`, live `5025 → 4950 DA`, `WalletTransaction -75.00`). |
| Phone `AMRF025926051905` | Reconnected then dropped again during test; phone driver APK reinstall still pending. |

## 1. Confirmed high-impact defects (top 20)

| # | Area | Evidence | Defect |
|---|---|---|---|
| 1 | Driver app | `active-trip.tsx:487` (fixed to `:153`) | Rules-of-Hooks crash on `View navigation`. |
| 2 | Rider app | `trip-tracking.tsx:615-622,698` | `◎` recenter snapped back by controlled `region`. |
| 3 | Rider ↔ WS | `trip-tracking.tsx:371,378`; `trip-chat.tsx:173`; `dispatcher-web/src/lib/socket-client.ts:10-21` | Socket token captured once = `'anonymous'` fallback; rejected after 15 min JWT expiry (`socket.handlers.ts:124-131`), no `reconnect` re-emit of `trip:join`. |
| 4 | Rider ↔ WS | `matching.worker.ts:167` vs `trip-tracking.tsx:385,446` | Real `match:found` emitted to `user:${riderId}`, rider socket only joins `trip:${tripId}` → handler never fires on real matches. |
| 5 | Backend | `trip.routes.ts:381` | `driver.user` select omits `id` → `rider-mobile/trip-chat.tsx:116,121` never finds counterpart → rider cannot call driver from trip chat. |
| 6 | Dispatcher WS | `dispatcher-web/src/app/alerts/page.tsx:92` | Listens for `dispatch:alert` with zero emitters in backend. |
| 7 | Web client | `admin-web/src/lib/api-client.ts:84`; `dispatcher-web/src/lib/api-client.ts:75,79` | Unconditional `Content-Type: application/json` on bodyless GET/POST → Fastify 5 `FST_ERR_CTP_EMPTY_JSON_BODY`. |
| 8 | Web auth | `admin-web/src/lib/api-client.ts:62-66` | Rotated `refreshToken` discarded → admin session dies after one refresh. |
| 9 | Web auth | `admin-web/src/hooks/use-auth.ts:30-37`, `middleware.ts:9-18` | No `ADMIN` role gate. |
| 10 | Web admin | `admin-web/src/app/(dashboard)/trips/page.tsx:69,217-221` | Sends `DriverProfile.id` to `/dispatch/trips/:id/assign` which expects `userId` → always `422 DRIVER_UNAVAILABLE`. |
| 11 | Web admin | `admin-web/src/app/(dashboard)/verification/page.tsx:22-27,102-104` | Unguarded `driver.user.fullName` crashes on merchant documents. |
| 12 | Backend data | `services/trip-status.ts:24` | `STALE_ACTIVE_AFTER_MS = 24h` left a 16.5 h `MATCHED` trip active; 8/12 `COMPLETED` trips have unpaid `PENDING` cash payments. |
| 13 | Backend data | `DriverProfile.status` 2/2 `OFFLINE`, `drivers:locations` `ZCARD 0` | 85/115 trips `NO_DRIVER_FOUND`; no DB↔GEO reconciliation at boot. |
| 14 | Backend data | `settlement.routes.ts:120-129` | `WITHDRAWAL` written as positive `+595.00` while other debits are negative; 2/5 wallets drift vs `WalletTransaction`, 3 `balanceAfter` chain breaks. |
| 15 | Backend jobs | `bull:shared-rides:repeat:*` = 773 keys, `TTL=-1` | Repeat-key leak growing every 30 s. |
| 16 | Backend | `pricing.routes.ts:149-167` | `POST /pricing/promo/validate` trusts client-supplied `userId` instead of `request.user.userId`. |
| 17 | Rider GPS | `courier.tsx:22-23,49-50,71-75`; `fare-estimate.tsx:35-38`; `home.tsx:45-50`; `LocationSearchSheet.tsx:49-54` | Hardcoded Algiers coordinates actively sent to `/deliveries` and `/pricing/estimate`. |
| 18 | Driver GPS | `shared-rides.tsx:43-46` | `DEMO_STOPS` Algiers coords sent to `POST /shared-routes`. |
| 19 | Both apps | `driver-mobile/login.tsx:26-31`; `rider-mobile/login.tsx:25-46` | Production demo credentials prefilled / auto-login outside `__DEV__`. |
| 20 | Static types | 13 rider + 5 driver `TS7006` errors | Callback parameters over `useQuery` results not annotated. |

## 2. Agent-by-agent detail

Full evidence tables are preserved in the subagent reports captured in this session:

- **Backend runtime + DB** — 74/74 `dist/*.js` files MD5-identical to local; `/health/live` and `/health/ready` OK, `/api/v1/health` 404; ledger reconciles 0 drift across 5 wallets; 15 anomaly classes catalogued (stale trips, unpaid cash, empty GEO, stranded vehicle, food/merchant divergence, dangling refs, repeat-key leak).
- **API + WS contract** — 265 HTTP routes, 11 inbound WS handlers, ~298 frontend call sites; 6 hard defects (B1–B5, B8), 12 suspect calls, 8 WS event matrix gaps, 14 intentionally unauthenticated routes.
- **Rider static** — 51 `src/` files, 13 `TS7006`, 27 debug log lines including token prefix and decoded JWT claims, 17 literal coordinate lines, 26 functional bugs, real background location missing (`ACCESS_BACKGROUND_LOCATION` absent).
- **Driver static** — 5 pre-existing `TS7006`, `console.*` = 0, `TODO/FIXME/HACK` = 0; `DEMO_STOPS`, production demo creds, headless GPS never reconnects socket after process death, `getToken()` instead of `getValidAccessToken()` in `trip-chat.tsx:149`, 30 s offer countdown ignores `offer.timeout`, SOS uses hardcoded/pickup coords.
- **Web apps + packages** — 81 admin + 23 dispatcher URLs all map to registered routes; 10 confirmed broken configs/calls, browser-side localhost fallbacks in `docker-compose.prod.yml:92,105`, `@ubercole/api`/`types`/`utils` unused, placeholder root scripts, generated test reports checked in.

## 3. Check loop (verified)

| Check | Expected | Result |
|---|---|---|
| Driver typecheck | only 5 pre-existing `TS7006` | PASS |
| Driver APK `assembleRelease` + install on `emulator-5554` | `BUILD SUCCESSFUL`, `Success` | PASS |
| Tap `View navigation` on driver dashboard | active trip screen, no `Rendered more hooks` | PASS (screenshots `emu-driver-active3.png`, `emu-act-check.png`) |
| Map viewport usable, real Sétif map | Boussekine / RN 75 / R9 visible, `+ − ◎` present | PASS |
| Tap `◎` recenter | no pin/nav point left on screen | PASS |
| VPS `ubercole-api active`, 74/74 dist parity | active + identical | PASS |
| Ledger reconciliation | 0 drift | PASS |
