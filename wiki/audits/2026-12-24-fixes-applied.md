# 2026-12-24 Fixes Applied

All confirmed findings in `2026-12-24-comprehensive-audit.md` were remediated in commit `47e857b` (`fix: complete UberCole audit remediation across backend, mobile, web and scripts`, 139 files, +5413/−1392), pushed to `origin`, and verified live. Live verification results were recorded in commit `358193e` (`docs: record applied fixes and live verification`). No source code was changed by this documentation pass.

## Backend (`apps/backend`, deployed to VPS `/opt/ubercole`)

**HTTP / auth / runtime**
- `src/index.ts`: `authorize` double-reply guard (`if (reply.sent) return;`), `/api/v1/health` alias, `RATE_LIMIT_MAX` env override, `startDriverGeoReconciler` wired into inline workers with a non-shadowed `geoReconcilerTimer` cleared on shutdown.
- `src/routes/health.routes.ts`: versioned health probe support.
- `src/routes/auth.routes.ts`, `src/services/email.service.ts`, `src/services/notification.service.ts`, `apps/backend/tsconfig.build.json`: production email service, OTP hardening, compiled CommonJS build (VPS runs `/usr/bin/node dist/index.js`), non-leaking auth defaults.

**Socket.IO contract (`src/realtime/socket.handlers.ts`)**
- Role checks on `driver:location` and `driver:status`; `emitToUserAndTripRoom()` and `emitDispatchAlert()` (`role:DISPATCHER` room); `dispatch:alert` emitted on immediate trip requests (`trip.routes.ts:307`).
- `rider:location` relay to `trip:${id}` for the driver's live rider marker (2 s stream from rider app).
- GEO re-seed on `driver:status=ONLINE` + `requeuePendingTripsForDriver()` (45 s debounce, 10 min window) when a driver reconnects; `driver:status` used `socket.to('role:DISPATCHER')` → `io.to('role:DISPATCHER')`.
- Multi-device OFFLINE guard: deferred OFFLINE timer arms only when `io.in('user:'+userId).fetchSockets()` is empty, re-checked inside the timer; suppresses cold-start OFFLINE emissions.

**Trips, matching, payments, ledger**
- `src/routes/trip.routes.ts`: full ownership check (ADMIN/DISPATCHER, owner rider, assigned driver) on trip GET/cancel, `driver.user.id` included in select, `chargeTrip` errors return 422 instead of silently returning `pending`, `CANCELLED_BY_SYSTEM` for admin/dispatcher cancels.
- `src/workers/matching.worker.ts`: guarded `georadius` reason lookup, atomic conditional `updateMany({ id, status: 'MATCHING' })` so concurrent accepts cannot overwrite a matched trip, `match:found` / `match:failed` emitted to both `user:` and `trip:` rooms.
- `src/services/payments.service.ts`: `rewardPct / 100` tier bonus from platform fee, single `$transaction` wrapping wallet debit, ledger movement, payment row and driver earning for `chargeTrip`, `tipTrip`, `refundTrip`, cash confirmation.
- `src/services/driver-geo.service.ts` (new): `reconcileDriverGeo()` + 30 s `startDriverGeoReconciler()` seeding ONLINE drivers from `DriverProfile.currentLat/Lng` into `drivers:locations` and removing non-ONLINE members.
- `src/workers/stale-state.worker.ts`: reaps stale `REQUESTED`/`ASSIGNED` deliveries and frees fleet vehicles stuck `IN_USE` with no `ACTIVE` ride.
- `src/routes/admin.routes.ts`: `recentTrips` fixed via `driver: { userId: id }`; atomic conditional `PENDING` claim for wallet top-up confirm/reject with audit log inside the transaction.
- `src/routes/dispatch.routes.ts`: conditional `updateMany` assign requiring `driverId` and assignable status, 409 on concurrent assignment.
- `src/routes/food.routes.ts`: merchant pickup coordinates resolved from `MERCHANT_PICKUP_LAT/LNG` or geocoded `MERCHANT_PICKUP_ADDRESS` (nulls, never the customer's dropoff coords).
- `src/routes/pricing.routes.ts`: `POST /pricing/promo/validate` takes `userId` from JWT, not client body.
- Batch B atomic transitions: `car-services.routes.ts`, `fleet.routes.ts`, `shared-rides.routes.ts`, `settlement.routes.ts` (negative `WITHDRAWAL` ledger amount + conditional `PENDING` claim), `delivery.routes.ts`, `payment.routes.ts`, `wallet.routes.ts`, `settlement.service.ts`, `utils/circuit-breaker.ts`.
- `src/services/maps.service.ts`: Nominatim (`countrycodes=dz`) geocoding fallback when both Photon instances fail; separate `osrmFallbackBreaker` so a down local OSRM container does not open the public fallback circuit.
- `src/routes/shared-rides.routes.ts`: conditional `updateMany` cash-collection confirmation (409 on invalid state or double confirm). Shared-rides repeat-key leak was already fixed in `src/workers/shared-rides.worker.ts` via `queue.upsertJobScheduler('shared-rides-tick', { every: 5 min })`; legacy `bull:shared-rides:repeat:*` keys on the VPS still need a one-off Redis sweep.
- `src/services/email.service.test.ts`, `src/services/payments.service.test.ts`, `src/workers/stale-state.worker.test.ts`: regression tests updated/added.

VPS checks: `npm run build` PASS, `ubercole-api active`, `/health/ready` OK (`2026-12-24T22:14:43Z`), GEO reconciler seeded 2, backend unit tests `216 passed | 25 skipped` (3 expected Postgres integration failures locally; VPS DB healthy).

## `apps/rider-mobile`

- `src/lib/use-current-location.ts` (new): single real-GPS-or-null source of truth (`useCurrentLocation()`); no fabricated Algiers coordinates anywhere.
- `src/lib/api-client.ts`: `{ ok, data, error, status }` error envelope, `getValidAccessToken()` (refresh 60 s before expiry), `Content-Type` only when a body exists.
- `src/store/trip-store.ts`: `ACTIVE_SERVER_STATUSES` / `isTerminalServerStatus`, terminal snapshots never persisted or rehydrated, `resetTripState()` clears local cache + cancels non-terminal server trips.
- `src/app/(tabs)/request-ride.tsx`: rollback cancels only non-terminal previous trips; `409 ACTIVE_TRIP_EXISTS` auto-resets via `resetTripState()` and retries once; no hardcoded Algiers pickup seed without GPS.
- `src/app/(tabs)/trip-tracking.tsx`: Socket.IO `auth` callback + `connect`/`reconnect` re-emit `trip:join`; `driver:location` with `heading` and `liveDriverRef` (REST polls cannot regress the marker); `match:found`/`match:failed` refresh with `STATUS_ORDER` guard; 2 s `rider:location` GPS stream; `driverLegPath` live approach polyline; `useSmoothPoint` heading-aware car/bike marker; `◎` recenter via `cameraOverride`; no `'Finding driver...'` / `'TEST-DRIVER-001'` placeholder; `Share` pickup PIN; cancel error handling; `NO_DRIVER_FOUND` reset-and-retry; debug `console.*` removed.
- `src/app/(tabs)/home.tsx`: no hardcoded Algiers recents, GPS autoseed with bounded last-known-first fix, real-time location state.
- `src/app/(tabs)/safety.tsx`: SOS uses real GPS only and disables send when unavailable.
- `src/app/(tabs)/rate-driver.tsx`, `src/app/(tabs)/trip-chat.tsx`, `src/app/(tabs)/courier.tsx`, `src/app/(tabs)/fare-estimate.tsx`, `src/app/(tabs)/food.tsx`, `src/app/(tabs)/grocery.tsx`, `src/app/(tabs)/roadside.tsx`, `src/app/(tabs)/fleet.tsx`, `src/components/booking/LocationSearchSheet.tsx`, `src/components/onboarding/OnboardingFlow.tsx`: error handling, real GPS coordinates, removed Algiers defaults and debug logs.
- `src/app/_layout.tsx`: real `DiagBoundary` class with `getDerivedStateFromError`/`componentDidCatch`; `src/app/(auth)/login.tsx`: prefilled/auto-login credentials removed; `src/app/(tabs)/negotiate.tsx`, `orders.tsx`, `saved-places.tsx`, `shared-rides.tsx`, `sessions.tsx`: `TS7006` fixes; `metro.config.js`, `package.json`: monorepo resolution.

## `apps/driver-mobile`

- `src/app/(tabs)/active-trip.tsx`: hooks above early returns (rules-of-Hooks crash fixed); post-completion `status=active` poll fix keeps the cash-confirm + rating frame visible until Continue; independent 3 s GPS stream during active trips; PIN 429/`PIN_MISMATCH` errors; rider-rating 409 handling.
- `src/app/(tabs)/dashboard.tsx`: suspension switch rollback, `toggleInFlightRef` re-entrancy guard, real GPS-only tracking, offer expiry, status rejection banner.
- `src/store/driver-store.ts`: `acceptOffer(): boolean` (expired offers rejected), `declineOffer` `tripId`/`id` fallback, `offerExpiresAt` from `offer.timeout`, `startOfferExpiryWatcher()`, `rider:location` state, `driver:status:rejected`, `initHeadlessDriverSocket()` + `getValidAccessToken()` auth callback, no cold-start OFFLINE emit, socket listener cleanup.
- `src/lib/auth.ts`: logout calls `stopDriverTracking()`, emits `OFFLINE`, disconnects socket and resets store; `restore()` only clears auth on 401/403 (not transient network errors).
- `src/lib/api-client.ts` (`getValidAccessToken()`), `src/lib/background-location.ts` (headless GPS task), `src/app/_layout.tsx` (socket cleanup), `src/app/(tabs)/trip-chat.tsx` (`getValidAccessToken()`), `src/app/(tabs)/shared-rides.tsx` (no `DEMO_STOPS` Algiers coords), `src/app/(tabs)/safety.tsx` (GPS-only SOS), `src/app/(tabs)/incoming-request.tsx`, `jobs.tsx`, `quests.tsx`, `support.tsx`, `vehicle.tsx`, `src/app/(auth)/login.tsx` (creds removed), `src/lib/voice-recorder.ts`, `app.json`, `metro.config.js`, `package.json`.

## `apps/admin-web`, `apps/dispatcher-web`, `packages`, `scripts`, infrastructure

- `apps/admin-web/src/middleware.ts` + `src/components/sidebar.tsx` (`useServerAuthGuard`) + `src/app/(dashboard)/layout.tsx` + `src/hooks/use-auth.ts` (`hydrate()` via `/api/v1/auth/me`, ADMIN role gate) + `src/app/forbidden/page.tsx`: presence-only middleware, no forged JWT role claim.
- `apps/admin-web/src/lib/api-client.ts`: rotated refresh token stored, body-less requests omit `Content-Type`.
- `apps/admin-web/src/app/(dashboard)/trips/page.tsx`: `/admin/drivers?status=ONLINE&limit=100` + `userId` for assignment; `payments/page.tsx` real `SUCCESS`/`PENDING` statuses and `trip.rider` fields; `verification/page.tsx` neutral owner label for merchant docs; `merchants/page.tsx` narrowed non-null assertions; `layout.tsx` guard; `login/page.tsx` password prefill removed.
- `apps/dispatcher-web/src/middleware.ts`, `src/lib/socket-client.ts` (cookie/localStorage token refresh on reconnect), `src/lib/api-client.ts`, `src/app/page.tsx` (`/trips?status=active&limit=100`), `src/app/login/page.tsx`, `src/components/active-rides-panel.tsx` (keyed by `driver.user.id`), `src/components/dispatch-map.tsx` (no hardcoded Algiers center).
- `packages/api/src/index.ts`: removed unused `createApiClient` cruft; `packages/types/src/index.ts`: type alignment; `packages/ui/src/react-native-maps-native-bridge.tsx`: Polyline point normalization (`{lat, lng}`).
- `package.json`: wired `dev`, `build`, `test`, `test:all`, `db:migrate`, `db:seed`, `docker:up`, `local:db`, `local:mail`, `local:health`; `scripts/start-demo.sh`, `start-expo.sh`, `test-trip-tracking.sh`, `smoke-test.sh`, `staging-hygiene.sh`, `platform-orchestrator.js`, `platform-sim.js`, `demo-control.html`, `copy-to-t.cmd`, `local-health.mjs`, `verify-t-copy.mjs`: relative repo root, live ports, fixed env defaults, no dead `socat :3005` proxy; `tests/e2e/all-in-one-e2e.ts`: production flow alignment.
- `infrastructure/Caddyfile`: admin/dispatcher private VPN-only (`@private remote_ip`), same-origin `/api/*` and `/socket.io/*` proxy, `vpn.ubercole.com` wstunnel entry; `infrastructure/docker-compose.prod.yml`: browser bundles no longer bake `http://localhost:3001`; `infrastructure/docker-compose.yml`, `docker-compose.oci.yml`, `docker-compose.vpn.yml`, `infrastructure/oracle/*`, `.env.example`, `.gitattributes`: HTTPS Caddy, OCI keep-alive, WireGuard/wstunnel VPN, deployment docs (`docs/integration/11,13,14,15`).

## Live verification (`emulator-5554` + VPS)

- Full ECONOMY trip `cmy20vq6u00dy2o8923ngveyo`: `ARRIVED` → PIN `8716` → `IN_PROGRESS` → `COMPLETED`, 4.70 DA CASH, `paymentStatus=SUCCESS`, cash confirm `driverEarning=3.53`.
- Full BIKE trip `cmy1yhf3u00as2o89743oxkoc`: PIN `8065`, 2.59 DA CASH, real biker vehicle `bikervehicle0000000000001`.
- Rider map driver marker moved live with `adb emu geo fix 5.427725 36.202385`, approach route updated, marker stayed visible in `IN_PROGRESS`; rider 2 s location reached the driver's map.
- Standalone release APKs built with debug keystore and installed on `emulator-5554`; Doze disabled and both apps whitelisted.
- VPS rebuilt + restarted with `/health/ready` OK at `2026-12-24T22:14:43Z`; HTTPS via DuckDNS + Caddy serving admin `:8443`, dispatcher `:8444`, API + `/socket.io` `:8445` (hardening respected: VPN-only console access and same-origin proxies).

## Open environment items

- Honor phone `AMRF025926051905`: ADB install blocked by PIN-locked install confirmation; user must unlock and accept prompt.
- `T:\Haing drive` (TeleDrive) disconnected; incremental robocopy pending reconnection.
- Legacy `bull:shared-rides:repeat:*` Redis keys (773) from the old 30 s scheduler: no longer growing, but need a one-off sweep on the VPS.
