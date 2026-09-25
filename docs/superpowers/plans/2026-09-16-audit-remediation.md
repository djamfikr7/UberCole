# Platform Remediation Plan — Audit 2026-09-16

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Steps use checkbox syntax. Source: docs/superpowers/audits/AUDIT_2026-09-16.md (read finding evidence lines before editing each file).

**Goal:** Close the 6 root-cause clusters in order A → B → E1 → C → D → F.

**Architecture:** Guard-first: authorization on the socket write paths (A), then web transport honesty (B), then the reconnect-grace state bug (E1), then one shared status-definitions module driving every KPI (C), then client status-map completeness + enforcement (D), then reaper + hygiene (F). New endpoint `POST /trips/:id/arrive` gives drivers a production arrive path so the socket `trip:status` hole can be closed to ARRIVED-only.

---

### Task 1 (A) — Socket authorization + production arrive path
**Files:** `apps/backend/src/realtime/socket.handlers.ts`, `apps/backend/src/routes/trip.routes.ts`, `apps/driver-mobile/src/app/(tabs)/active-trip.tsx`
1. Backend: `POST /trips/:id/arrive` — driver-owned (like /start), guard `status ∈ {MATCHED, DRIVER_ARRIVING}` → ARRIVED + `driverArrivedAt` + `emitToTripRoom trip:status`; 404/403/409 (`TRIP_NOT_ARRIVABLE`) envelope; response trip redacted.
2. socket.handlers.ts `trip:status`: require role DRIVER → load DriverProfile by socket userId → trip must exist and `trip.driverId === profile.id`; allowed socket-driven status set = `['ARRIVED']` only (PIN start stays REST-only); all else `trip:error` + warn log, no write.
3. socket.handlers.ts `trip:join`: fetch trip; allow rider-owner, assigned driver, DISPATCHER, ADMIN; else refuse + warn (no room join).
4. socket.handlers.ts `message:send`: participant check mirroring messaging.routes.ts:93-95 before store+broadcast.
5. Driver app active-trip.tsx: ARRIVED action → try `POST /arrive` first, keep sim-advance then socket-emit fallback (legacy images); IN_PROGRESS action → `POST /start` only (delete socket-emit fallback for start — it bypasses PIN); 404 on /arrive falls back like /start does.
**Verify:** typecheck backend+driver, backend suite green, unit test for arrive guard logic if pure-extractable (else route probe grep). Commit `feat(security): authorize trip:status/join/message:send + production arrive endpoint`.

### Task 2 (B) — Web dashboard transports
**Files:** `apps/admin-web/src/lib/api-client.ts`, `apps/dispatcher-web/src/lib/api-client.ts`, admin pages `(dashboard)/payouts|merchants|payments|ratings|support/page.tsx`
1. Both web api-clients: parse flat envelope — `code = typeof json?.error === 'string' ? json.error : json?.error?.code ?? 'UNKNOWN'`; `message = json?.message ?? json?.error?.message ?? res.statusText`; keep details passthrough.
2. Migrate the 5 raw-fetch admin pages to the shared `api.*` client (fixes token key `access_token` + absolute URL). No behavior changes beyond working transport.
**Verify:** `npx tsc --noEmit -p apps/admin-web` + `-p apps/dispatcher-web` clean; grep zero raw `fetch('/api` in admin pages. Commit `fix(web): flat error envelope + migrate 5 admin pages to api client`.

### Task 3 (E1) — Reconnect grace fix
**Files:** `apps/backend/src/realtime/socket.handlers.ts`
1. Module-level `const pendingOffline = new Map<string, { timer: NodeJS.Timeout; disconnectTime: number }>()()` keyed by userId. On disconnect of a driver socket: if a pending entry exists for userId, keep the earliest; schedule/carry timer. On new connection with same userId: `clearTimeout` + delete entry before processing `driver:status`. Guard in timer callback: only flip OFFLINE if entry still current AND user has no live socket (check `io.sockets.adapter.sids` or track a userId→socketIds Set maintained on connect/disconnect).
**Verify:** backend suite green + typecheck. Commit `fix(realtime): cancel offline grace on reconnect per-user`.

### Task 4 (C) — Dashboard definitions
**Files:** new `apps/backend/src/services/trip-status.ts`; `admin.routes.ts`, `dispatch.routes.ts`, `food.routes.ts`; admin-web `(dashboard)/page.tsx`, `trips/page.tsx`, analytics page; dispatcher-web `page.tsx`, `drivers/page.tsx`, `reports/page.tsx`, `lib/types.ts`
1. `trip-status.ts`: export `ACTIVE_TRIP_STATUSES` (7 incl SCHEDULED), `isTripActiveStatus`, `staleCutoff` helper (`non-terminal && !SCHEDULED && requestedAt < now-24h` = stale).
2. `/admin/stats`: totalDrivers = all profiles; +`driversOnline`; activeTrips = active minus stale; keep shape additive. `/admin/analytics` + `/dispatch/metrics` + `/trips?status=active` consume the shared constant (analytics/metrics activeTrips likewise minus stale).
3. `/dispatch/metrics`: waitingRequests → REQUESTED|MATCHING within last 15 min; supply/demand windowed (same 15 min); alerts LONG_WAIT: requestedAt within last 60 min; `peakHour` computed from real completed-trip hour buckets (or '—' when none).
4. Admin trips page: real filter options (all 12 statuses incl NO_DRIVER_FOUND, CANCELLED_BY_RIDER/DRIVER/SYSTEM, SCHEDULED); badge red when `status.startsWith('CANCELLED')` or NO_DRIVER_FOUND; fares DZD; dispatcher `$`→DZD (types.ts:54, reports).
5. Admin dashboard page: render activeTrips card; label totalUsers→"Active Riders", totalDrivers→"Total Drivers" (new driversOnline card).
6. Merchant stats: `todayNet = sum computeMerchantNet(subtotal, rate)` additive (reuse settlement helper); dispatcher drivers page label `completedTrips30d` → "Trips (30d)".
**Verify:** backend suite + typechecks (admin/dispatcher web) + grep no `status: 'CANCELLED'` phantom in admin. Commit `fix(dash): shared status definitions, windows, honest KPIs, DZD`.

### Task 5 (D) — Status maps & enforcement
**Files:** `packages/shared/src/i18n.ts` (READY fr/ar/en + order.status keys), rider `trip-tracking.tsx`/`trip-store.ts`/`trip-summary.tsx`/`home.tsx`, merchant `dashboard.tsx` labels (per Task 4 stats), `food.routes.ts:161` pending += READY, driver `driver.routes.ts` + dashboard suspension banner, dispatcher drivers page union/styles + `dispatch.routes.ts` drivers honor `?status` + assign-list ONLINE, `dispatch.routes.ts` cancel guard, admin `trips/page.tsx` CANCELLABLE += SCHEDULED, dispatcher trips assign gate on ASSIGNABLE set.
1. i18n: add `order.status.READY` (fr "Prête", ar "جاهزة", en "Ready") at each locale block.
2. Rider mapStatus: `CANCELLED_BY_SYSTEM` → same handling as BY_RIDER; trip-store map too. SCHEDULED: StatusHeader shows "Scheduled" state (no spinner) when scheduledFor future; spinner condition excludes scheduled.
3. trip-summary: banner text/badge conditional on `status === 'COMPLETED'`; cancelled → neutral/cancel banner.
4. home.tsx resume card: include READY; food.routes pending count includes READY (keep 'open' as is).
5. driver.routes.ts status update: reject ONLINE when DriverProfile.status ∈ SUSPENDED_* or active DriverSuspension exists (409 SUSPENDED); driver dashboard: banner when `driver.isSuspended` or status suspended (field exists at driver.routes.ts:191).
6. dispatch.routes.ts: `GET /drivers` honor `?status=` filter; override-cancel guard: only `ACTIVE_TRIP_STATUSES` cancellable (409 otherwise); dispatcher-web trips assign panel gated on backend ASSIGNABLE set {REQUESTED, MATCHING, NO_DRIVER_FOUND}; drivers page union + styles for BUSY/ON_TRIP/SUSPENDED_TEMPORARY/SUSPENDED_PERMANENT.
**Verify:** backend suite, rider/driver/merchant tsc, web tsc; grep READY keys ×3 locales. Commit `fix(states): complete status maps, suspension enforcement, dispatch guards`.

### Task 6 (F) — Reaper + hygiene + ops
**Files:** new `apps/backend/src/workers/stale-state.worker.ts` (started in index.ts), `scripts/staging-hygiene.sh` (one-shot, read DSN from env), ADB ops.
1. Reaper (every 10 min): non-terminal non-SCHEDULED trips with `requestedAt < now-24h` → CANCELLED_BY_SYSTEM reason 'STALE_AUTO_CANCEL' (+ best-effort delayed-job remove, demand remove); unassigned REQUESTED deliveries older 24h → CANCELLED. Unit-test pure predicate (`isStaleTrip`, `isStaleDelivery`).
2. `scripts/staging-hygiene.sh` (explicit, run once by us): pg_dump backup table of affected rows → cancel Sep-5 MATCHED trip + Sep-3 delivery → DELETE Aug-4 NO_DRIVER_FOUND trips + their Notifications → `UPDATE "_prisma_migrations" SET finished_at=now(), applied_steps_count=1 WHERE migration_name='20260905122151_merchant_role' AND finished_at IS NULL` (verify name first!). Print before/after counts.
3. ADB: re-add tunnels on USB serial `AN6B025808000324`: `adb -s … reverse tcp:3001 tcp:3005` + `tcp:3005 tcp:3005` + `tcp:3006 tcp:3006`; verify `adb -s … reverse --list`; curl health via device `adb shell "curl -s http://localhost:3005/api/v1/health"` or equivalent.
4. wiki/log.md entry + push.
**Verify:** staging counts post-hygiene (active=0 sane, trips≈330), migration record resolved, reaper unit tests green, tunnels listed. Commit `feat(ops): stale-state reaper + staging hygiene + tunnels`.
