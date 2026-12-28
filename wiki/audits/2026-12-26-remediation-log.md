# UberCole — Audit Remediation Log (2026-12-26 audit)

Working tree: `consolidation/2026-12-15` (PR #8 line). Baseline HEAD `02c11fd`.
This file records what was changed in code in response to
[`2026-12-26-platform-audit.md`](./2026-12-26-platform-audit.md), what is
verified, and what is still open. Finding IDs match the audit.

## Verification status at time of writing

| Check | Result |
|---|---|
| `npm run typecheck` (root tsconfig + backend + admin-web + dispatcher-web + rider/driver/merchant-mobile) | **clean (exit 0)** |
| `npx eslint . --ext .ts,.tsx --quiet` (root) | **clean (0 errors)** — was 14 errors |
| `npm run test -w @ubercole/backend` | **216 passed, 25 skipped**; 3 DB-backed files fail only because Postgres is not running locally (`Can't reach database server at localhost:5432`) |
| `npx expo export --platform web` (rider-mobile, clean cache dirs) | **succeeds** (2m35s, output written) |
| Docker image builds / compose up | not run here (Docker Desktop not running) |
| `predeploy:reconcile` against a real DB | not run (no Postgres) — dry-run by default, must be run before `migrate deploy` |

## P0 fixes

| ID | Change | Files |
|---|---|---|
| **A-01** | `GET /trips` is default-deny and paginated: ADMIN/DISPATCHER unscoped, RIDER forced to `riderId`, DRIVER without a profile → empty page, other roles → 403. `page`/`limit` validated with Zod (1..100). | `apps/backend/src/routes/trip.routes.ts` |
| **T-01** | `ARRIVED` is no longer a dead end. FSM allows `ARRIVED → IN_PROGRESS / CANCELLED_BY_RIDER / CANCELLED_BY_SYSTEM` (backend + shared mirror). Rider cancel at `ARRIVED` requires the no-show grace window (`NO_SHOW_GRACE_MINUTES`, default 5) else `409 CANCEL_GRACE_ACTIVE` with retry hint. New driver endpoint `POST /trips/:id/no-show` closes the trip as `CANCELLED_BY_SYSTEM` + `cancelReason: RIDER_NO_SHOW`, releases the driver, notifies the rider. New `POST /trips/:id/en-route` moves `MATCHED → DRIVER_ARRIVING`. | `services/trip-state-machine.ts`, `packages/shared/src/trip-state-machine.ts`, `routes/trip.routes.ts` |
| **T-02** | Trip completion is never rolled back by a payment failure. `POST /trips/:id/complete` transitions inside the tx, then charges; on `INSUFFICIENT_WALLET_BALANCE` the trip stays `COMPLETED` and a **PENDING WALLET payment** is recorded (`createPendingWalletCharge`), response carries `payment.requiresPayment`. New `POST /payments/:tripId/retry` (rider pays later) and `POST /payments/:tripId/method` (switch PENDING CASH ↔ WALLET). | `routes/trip.routes.ts`, `services/payments.service.ts`, `routes/payment.routes.ts` |
| **T-04** | `prisma migrate deploy` removed from the backend Dockerfile `CMD` (it turned a data problem into a crash loop). Added one-shot compose `migrate` service and `npm run predeploy:reconcile[:apply]` — a dry-run-by-default reconciliation script for the 5 checks the state-flow migration raises on (duplicate live/scheduled rider trips, duplicate driver trips, duplicate ratings, duplicate OPEN SOS). | `apps/backend/Dockerfile`, `infrastructure/docker-compose.prod.yml`, `apps/backend/src/scripts/pre-deploy-reconcile.ts`, `apps/backend/package.json`, root `package.json` |
| **T-05** | `SCHEDULED` split from live trips: migration pre-check + `Trip_one_active_rider_idx` exclude `SCHEDULED`, new `Trip_one_scheduled_rider_idx`. `POST /trips` blocks immediate requests only by in-flight statuses. New `IN_FLIGHT_TRIP_STATUSES`; `?status=active` now excludes `SCHEDULED`. Rider `SERVER_TO_STORE` and `mapServerTripStatus` no longer map `SCHEDULED → 'searching'`. | `prisma/migrations/20261225000000_state_flow_invariants/migration.sql`, `services/trip-status.ts`, `routes/trip.routes.ts`, `apps/rider-mobile/src/store/trip-store.ts`, `apps/rider-mobile/src/lib/trip-status.ts` |

## Verticals & money

| ID | Change | Files |
|---|---|---|
| **M-01** | Delivery creation accepts `CASH` only (was advertising `WALLET` that was never debited). Shared-ride booking same. | `routes/delivery.routes.ts`, `routes/shared-rides.routes.ts` |
| **M-02** | COD settlement posts against `COD` vs `CASH_CLEARING` counter accounts; `creditWalletTx` takes a `counterKind` and updates the wallet atomically (`increment`, then re-read). | `services/settlement.service.ts` |
| **M-03** | Cancellation policy engine is now wired: `POST /trips/:id/cancel` (rider) evaluates + applies the fee inside the `cancellation_fees` flag (free inside the grace window, wallet debit only when the balance covers it, driver compensation, response `cancellation`). Fixed `WalletTransaction.amount` to be a signed delta (`-fee` for the rider debit, `+comp` for the driver credit) and made both balance writes atomic; driver is compensated only when the rider cancelled. | `services/cancellation.service.ts`, `routes/trip.routes.ts` |
| **M-04** | Rider loyalty cashback is actually paid: `creditRiderCashbackTx` credits `rewardPct %` of the fare on every successful payment path (wallet charge, cash confirm, retry, method switch), idempotent per trip via a `CASHBACK` wallet transaction. | `services/payments.service.ts` |
| **V-01** | Merchants register as `PENDING` (no auto-activation). Merchant-order deliveries are hidden from `/deliveries/available/list` until the order is `READY`, and `/assign` / `/pickup` refuse non-READY orders. `GET /merchants` is gated by the `food_delivery` flag. Food orders are created as `CREATED` and are not auto-`CONFIRMED`. | `routes/food.routes.ts`, `routes/delivery.routes.ts` |
| **V-02** | Grocery pickup slots roll to the next week when the window has passed; capacity is counted for the exact window. | `routes/food.routes.ts` |
| **V-03** | Couriers can release an assignment (`POST /deliveries/:id/release`), `/deliver` is a CAS with idempotent settlement, dispatcher can retry settlement (`POST /deliveries/:id/settle`), `/cancel` covers REQUESTED + ASSIGNED. | `routes/delivery.routes.ts` |
| **V-04** | Stale-delivery reaping also cancels the linked `MerchantOrder`. | `workers/stale-state.worker.ts` |
| **V-06** | Shared rides: cancel is a guarded CAS that recomputes `FULL → PUBLISHED`, `GET /:id/bookings` is role-scoped (was an IDOR), driver bulk `confirm-cash-all`, `/start` is a CAS, `/complete` requires `DEPARTED` (idempotent when already `COMPLETED`), worker cancels seat bookings and notifies riders on threshold/stale cancellation. | `routes/shared-rides.routes.ts`, `workers/shared-rides.worker.ts` |
| **V-07** | Scooter end-of-ride never blocks on wallet balance: debt is allowed (negative balance recorded), optional end GPS, parking-zone check (`PARKING_REVIEW`), atomic wallet + ledger write. | `routes/fleet.routes.ts` |

## Realtime & API

| ID | Change | Files |
|---|---|---|
| **RT-01** | `negotiation:expired` / `negotiation:withdrawn` now go to the drivers who actually received the offer (fan-out records recipients in Redis `negotiation:offer:targets:{offerId}`) plus the rider — previously the event went to the rider's room only, where nothing listened. | `services/negotiation.service.ts`, `workers/negotiation.worker.ts` |
| **RT-02** | `bindRealtimeServices(io, prisma)` exported and called from `worker.ts`, so emits from the separate worker process are no longer silent no-ops (`_io` was null there). New `emitTripReassigned` sends `trip:reassigned` to the old driver and force-leaves their sockets from `trip:{id}`; dispatcher reassign calls it. | `realtime/socket.handlers.ts`, `worker.ts`, `routes/dispatcher.routes.ts` |
| **A-02** | `GET /negotiation/offers/:id` is default-deny (only rider/admin/dispatcher/DRIVER), and the internal `floorAmount` is no longer returned to drivers (fan-out payload and detail endpoint). | `routes/negotiation.routes.ts`, `workers/negotiation.worker.ts` |
| **A-04** | Swagger UI (`/docs`) is only mounted outside production or with `ENABLE_API_DOCS=true`. | `apps/backend/src/index.ts` |
| **A-05 / T-07** | Rate limiting is keyed by `userId` for authenticated requests (900/min in prod), by IP for anonymous (120/min), and strictly per-IP on credential routes (20/min). CGNAT-shared riders/drivers no longer share a single 100/min IP bucket. | `apps/backend/src/index.ts` |
| **S-05** | Production JWT guard additionally requires ≥32-character `JWT_SECRET` / `JWT_REFRESH_SECRET`. | `apps/backend/src/index.ts` |

## Infra / CI / tooling

| ID | Change | Files |
|---|---|---|
| **S-01** | Caddy: `handle_path /api/*` → `handle /api/*` (and `/socket.io/*`). `handle_path` stripped the prefix, so the same-origin proxy rewrote `/api/v1/trips` to `/v1/trips` (404) and broke the socket handshake. | `infrastructure/Caddyfile` |
| **S-02** | Dispatcher port unified on **3010** (Caddy, compose, `PORT` env). Added multi-stage `apps/admin-web/Dockerfile` and `apps/dispatcher-web/Dockerfile` using Next `output: 'standalone'` (gated by `NEXT_OUTPUT=standalone` so local dev is unchanged) with `ARG NEXT_PUBLIC_*` baked at build time. Added a root `.dockerignore`. | `infrastructure/Caddyfile`, `infrastructure/docker-compose.prod.yml`, `apps/*/Dockerfile`, `apps/*/next.config.js`, `.dockerignore` |
| **S-03** | Compose publishes backend/admin/dispatcher ports on `127.0.0.1` only (Caddy reaches them over the compose network); added optional `worker` service under the `workers` profile. | `infrastructure/docker-compose.prod.yml` |
| **S-04** | Documented the backend-only build constraint in the Dockerfile and added a CI guard that fails if `apps/backend/src` ever imports `@ubercole/*`. Dev-dependency pruning in the runner stage is **not** done (prisma CLI is needed by the `migrate` service). | `apps/backend/Dockerfile`, `.github/workflows/ci.yml` |
| **S-06** | Root `engines.node` aligned to `>=22.0.0`. | `package.json` |
| **S-07** | All three mobile `metro.config.js` create `.metro-cache` and `.metro-file-map` with `fs.mkdirSync(..., { recursive: true })` before Metro boots (clean-checkout `ENOENT`). | `apps/{rider,driver,merchant}-mobile/metro.config.js` |
| **CI** | Lint is blocking; typecheck runs for root + all 6 workspaces; backend + both Next apps are built; new `mobile-web` job runs `expo export --platform web` for the 3 mobile apps; npm audit stays advisory. | `.github/workflows/ci.yml` |
| **Lint** | All 14 pre-existing errors fixed (unused imports/vars, two non-null assertions replaced with real narrowing, `require()` → `await import()`, dead `cancelled` flag removed). `docs/` excluded from ESLint (vendored specs). | multiple mobile files, `.eslintrc.cjs` |
| **tsconfig** | Locally generated `packages/ui/src/*.bundle.js` added to the root and web `tsconfig.json` `include` lists (TS6307 under `composite`); absent on a clean checkout, where the ambient `*.bundle.js` module declaration still applies. | `tsconfig.json`, `apps/{admin,dispatcher}-web/tsconfig.json` |

## Frontend

| ID | Change | Files |
|---|---|---|
| **F-01** | Rider home tiles are gated by real feature flags from `GET /admin-ext/feature-flags/public` (`flagKey` per tile); unflagged tiles (`ride`, `loyalty`) always render. No more dead-end verticals that reject the submit with 403. | `apps/rider-mobile/src/app/(tabs)/home.tsx` |
| **F-02** | Removed the orchestrator poll that drew a fake `demo-driver` marker from `http://localhost:8787` in production builds. | `apps/rider-mobile/src/app/(tabs)/home.tsx` |
| **F-03** | Wallet transaction rows derive direction from the signed amount (fallback to a type set incl. `TIP_SENT`, `FLEET_*`, `CANCELLATION_FEE`, `CASHBACK`) and print the absolute value — no more `+DZD -150` or green `TIP_SENT`. | `apps/rider-mobile/src/app/(tabs)/wallet.tsx` |
| **F-05** | Admin `hydrate()` only clears the session on 401/403 — a network blip no longer bounces the admin to `/forbidden`. The middleware cookie now lives as long as the access token (15 min) and is rotated with the token. | `apps/admin-web/src/hooks/use-auth.ts`, `apps/admin-web/src/lib/api-client.ts` |

## Still open (not done in this pass)

- **M-05** push notifications: mobile still registers `dev-…` IDs instead of Expo/FCM tokens; backend still uses the legacy FCM HTTP API with no invalid-token pruning. Needs an end-to-end push architecture decision (Expo Push is the smallest change).
- **F-04** KYC document upload is still JSON `fileUrl` (no multipart upload / authenticated download, `INTERCITY_PERMIT` still missing from the type enum).
- **V-05** car services: `ServiceJob` still lacks the `EN_ROUTE` / `ON_SITE` / `CANCELLED` state machine, geo-filtered pools and real settlement.
- **A-03** the three overlapping assignment endpoints (`/dispatch`, `/dispatcher`, simulator) are not consolidated.
- **A-04** OpenAPI schemas are still empty (route surface is now protected in production, but the spec is not Zod-driven).
- **RT-01 (client side)**: no app registers `socket.on('notification:new')`; rider negotiation screens still poll instead of listening to `negotiation:*`.
- **T-06** post-completion side effects (cash metrics / `unconfirmedPayments`) are still partly outside the completion transaction.
- **S-04** runner image still ships devDependencies.
- **B-01 / B-02** release split and repo-vs-VPS deployment topology are process items (need a merge to `master` + a single documented source of truth).
- **T-04 runbook**: `npm run predeploy:reconcile` must be run against a staging copy of production and its findings reviewed before `prisma migrate deploy` is executed via the new `migrate` service.

## Follow-up pass (2026-12-28, pushed to PR #9)

| ID | Change | Files |
|---|---|---|
| **M-05** | Replaced fake `dev-...` device IDs with real Expo push tokens (`expo-notifications.getExpoPushTokenAsync`) in all three mobile apps, with permission handling and a foreground notification handler. Backend push sender switched from deprecated legacy FCM `/fcm/send` to the Expo Push API with batched sends, optional `EXPO_ACCESS_TOKEN`, ticket-level and receipt-level `DeviceNotRegistered` pruning, and automatic deletion of invalid/legacy tokens. `POST /notifications/device-token` rejects non-Expo tokens with `400 INVALID_PUSH_TOKEN`. | `apps/backend/src/services/notification.service.ts`, `apps/backend/src/routes/notification.routes.ts`, `apps/{rider,driver,merchant}-mobile/src/lib/api-client.ts` |
| **RT-01 (client)** | Added `socket.on('notification:new')` listeners: driver store shows a toast + refreshes pending cash payments; rider/merchant root layouts start a notification socket that invalidates notification/unread query caches and shows a toast. | `apps/driver-mobile/src/store/driver-store.ts`, `apps/{rider,merchant}-mobile/src/lib/notification-socket.ts`, `apps/{rider,merchant}-mobile/src/app/_layout.tsx` |
| **F-04** | Real multipart KYC upload (`POST /verification/upload` with `file`, `type`, `expiryDate`), magic-byte validation (JPEG/PNG/PDF, ≤10 MB), stored under `KYC_UPLOAD_DIR` as `kyc/<uuid>.<ext>`. Authenticated `GET /verification/files/:key` (owner or ADMIN, JWT via header or `?token=` for `<img>`/`<a>`). `INTERCITY_PERMIT` added to backend and driver upload enums; phone-local `file://` JSON URIs rejected with `400 INVALID_FILE_URL`. Driver documents screen uploads bytes via FormData; admin console resolves private docs through `kycDocumentUrl()`. | `apps/backend/src/routes/verification.routes.ts`, `apps/driver-mobile/src/app/(tabs)/documents.tsx`, `apps/driver-mobile/src/lib/api-client.ts`, `apps/admin-web/src/lib/api-client.ts`, `apps/admin-web/src/app/(dashboard)/{verification,drivers}/page.tsx`, `apps/admin-web/src/components/driver-detail-drawer.tsx` |

Verified: root typecheck clean across all 6 workspaces, eslint 0 errors, backend 216 passed / 25 skipped (3 local-Postgres files only). Deployed to the VPS: admin-web and dispatcher-web rebuilt and restarted (F-05 live), 4 legacy `dev-...` tokens pruned, `/notifications/device-token` accepts Expo tokens and rejects fake IDs, multipart `INTERCITY_PERMIT` upload → 201, admin download → 200 image/png, rider download → 403, no token → 401, `file://` JSON → 400.
