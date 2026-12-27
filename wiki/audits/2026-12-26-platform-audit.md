# UberCole — Platform-Wide Technical Audit & Remediation Report

**Date:** 2026-12-26
**Repository:** `https://github.com/djamfikr7/UberCole` (audited while temporarily public)
**Branches audited:**
- `origin/master` (`e7a69ab`, committed **2026-08-14**) — GitHub default branch
- `origin/consolidation/2026-12-15` (`02c11fd`, committed **2026-12-25 18:42**) — tip of **open PR #8**, most complete code in the repository
- Cross-checks of **open PR #6** (`fix/diagnostics-typecheck-lint`), **open PR #7** (`audit/mobile-live-audit-2026-12-23`, `511a5cd`), and **open PR #2** (`feat/comms-grocery-loyalty-i18n`)

**Scope:** Backend REST & domain logic, Prisma schema/migrations, money/ledger/settlement, trip and vertical state machines, Socket.IO realtime, push/SMS/email notifications, webhooks/callbacks, rider/driver/merchant mobile apps, admin/dispatcher web apps, navigation/deep links, feature flags, Docker/Caddy/Oracle deployment configs, CI, and tests.

> **Scope limitations (honest boundaries):** This audit sandbox had Node 20/npm 11 and internet access, but **no Docker daemon and no running PostgreSQL/Redis**. I ran dependency installation, Prisma generation, all six workspace typechecks, lint, unit/integration Vitest suites, backend and Next.js production builds, and Expo web production exports. Three backend integration test files require a live PostgreSQL server and failed on connection refused in the sandbox (not a code assertion failure). I did **not** execute live multi-device Android/iOS E2E or test against your live VPS database. Every code finding below was verified directly in source on the branch named.

---

## 1. Executive Summary — Why the Platform Feels Broken

The problems you described (*uncompleted rides, verticals not finished, missing features, inconsistent actions*) are **real and reproducible from code**, and they come from **five compounding root causes** rather than one bad screen:

1. **Your default branch `master` is four months behind your actual code — and your release fixes sit in unmerged open PRs.**
   - `master` is stuck at **August 14, 2026**. Open **PR #8** is **64 commits ahead and 0 commits behind** `master` and contains the September–December work: scheduled rides, multi-stop trips, pickup PIN, double-entry ledger, stale-state reaper, audit-chain ledger, atomic offer acceptance, CAS trip state machine, and the Dec 25 trip FSM rewrite.
   - If any environment builds `master` (the default branch), it runs code with **non-atomic trip completion**, **no production transition validator**, **no `TripEvent` log**, **no stale-trip reaper**, **unscoped simulator routes whenever `NODE_ENV !== 'production'`**, and raw bulk-cancel that strands drivers.
   - Even on PR #8's newest code, several **state, payment, and vertical defects remain unfixed** (detailed below), and PR #7 has an unmerged audit document plus conflicting edits.

2. **Trips can legally enter states from which no normal user action can exit — and completion has money-related deadlocks.**
   - **`ARRIVED` is a black hole:** on PR #8, neither the rider nor the driver can cancel once the driver arrives (`ARRIVED` only allows `IN_PROGRESS` via 4-digit PIN or `CANCELLED_BY_SYSTEM`). There is **no no-show endpoint**. If the rider isn't there or doesn't have the PIN ready, the trip locks the rider's one-active-trip slot **and** the driver's `ON_TRIP` status + unique driver index until an admin cancels it or a **24-hour** stale reaper eventually runs (and on `master` no reaper exists at all).
   - **Wallet-funded trips deadlock on completion when balance is insufficient:** `POST /trips/:id/complete` runs `IN_PROGRESS → COMPLETED` and `chargeTrip` in one transaction. If the rider's wallet lacks the fare, the transaction rolls back to `IN_PROGRESS` and returns `422 INSUFFICIENT_WALLET_BALANCE`. There is **no endpoint to switch payment method** (`paymentMethod` is never updated anywhere after creation) and `/payments/charge` also hardcodes `trip.paymentMethod`. Unlike CASH (which completes the trip and leaves a `PENDING` payment to confirm later), a failed WALLET charge **blocks completion entirely**. Only an unpaid admin system-cancel gets the ride out of `IN_PROGRESS`.
   - **A pre-existing `PENDING`/`SUCCESS` payment row also blocks `/complete`:** `chargeTrip` returns `{ error: 'PAYMENT_ALREADY_PROCESSED' }`, and `/complete` treats every charge error as a reason to roll back `COMPLETED → IN_PROGRESS`.

3. **Non-ride verticals are partial state machines with money and order-coordination holes.**
   - Food orders auto-create in `CONFIRMED` with a courier-visible `REQUESTED` delivery **before the merchant accepts** — the merchant's `accept` button then always gets `409` on real orders, and couriers can claim food before it is marked `READY`.
   - `WALLET` is accepted in the API schemas for courier deliveries and shared-ride seat bookings, **but neither vertical has wallet-debit code**. Shared-ride `confirm-cash` explicitly only matches `paymentMethod: 'CASH'`.
   - Delivery settlement runs **outside** the transaction that marks `DELIVERED`, ignores `settleDelivery`'s return value and hardcodes `{ status: 'SETTLED' }`, and has **no retry-settlement job or endpoint** if it fails.
   - Car-service jobs (`ServiceJob`) have **zero payment/charge/payout code** on completion, **no cancel endpoint**, and the schema advertises six statuses (`EN_ROUTE`, `ON_SITE`, etc.) of which only three transitions exist. The stale-state reaper never sweeps `ServiceJob`, so unclaimed jobs stay `REQUESTED` forever.
   - Shared rides have no `confirm-cash` button in the driver app, allow riders to cancel already-`COMPLETED` bookings (resurrecting cancelled/finished rides back to `PUBLISHED`), and cancel threshold-failed rides without cancelling riders' confirmed `SeatBooking`s.

4. **Realtime, push notifications, and feature-flag gating break cross-app coordination.**
   - **Push notifications cannot work by construction:** mobile `registerDeviceToken()` never asks Expo or Firebase for a push token. It invents a local random string `dev-<timestamp>-<random>` and registers *that* as the FCM token. The backend then sends to `https://fcm.googleapis.com/fcm/send` (the legacy FCM HTTP API, deprecated by Google) with `FCM_SERVER_KEY`, and never prunes rejected tokens.
   - Socket events are emitted that **no client listens to** (`notification:new`, `negotiation:response`, `negotiation:accepted`, `negotiation:withdrawn`), and `negotiation:expired` is emitted to the **rider's** room while the **driver** app listens for it — so drivers' expired offers never clear live.
   - **Rider home shows all 9 vertical tiles unconditionally**, while backend feature flags for food, grocery/courier, shared rides, negotiation, scooter fleet, and vehicle services **all default to `false`**. Users tap visible tiles and hit `403 FEATURE_DISABLED` or empty screens.
   - The rider home map also polls `http://localhost:8787/status` every 4 seconds in production builds and draws a hardcoded **`id: 'demo-driver'`** ghost marker from a local simulator orchestrator.

5. **Production proxy/container configs in the repo are broken and disagree with how the stack runs.**
   - Caddyfile uses `handle_path /api/*` and `handle_path /socket.io/*` — `handle_path` **strips the matched prefix**, forwarding `/v1/...` and `/` instead of `/api/v1/...` and `/socket.io/...`. Both same-origin REST and Socket.IO proxying fail.
   - Dispatcher web listens on container port **3010** (`next start -p 3010`), while Caddy and compose point to **3003**. No `Dockerfile` exists for `admin-web` or `dispatcher-web` (only `apps/backend/Dockerfile` exists), and `docker-compose.prod.yml` sets `NEXT_PUBLIC_*` vars as runtime env on prebuilt images, where Next.js ignores them.
   - Compose publishes host ports `3000`, `3001`, `3002`, and `3003` on all interfaces — bypassing Caddy TLS and bypassing the VPN IP allowlist protecting `admin.ubercole.com` and `dispatch.ubercole.com`.
   - PR #8's `Dockerfile` runs `npx prisma migrate deploy && node dist/index.js` as container start, and the Dec 25 migration **deliberately throws an exception and aborts** if duplicate active trips/riders exist in the database — the exact condition your production database is likely in. That puts the API container into a boot crash loop.

### Severity Overview (PR #8 latest code, plus branch-level issues)

| Severity | Count (findings below) | Meaning |
|---|---:|---|
| **P0 — Critical** | **12** | Money creation/loss, cross-role data leak, deploy/boot blocker, un-completable rides, non-functional core channel (push/KYC) |
| **P1 — High** | **25** | Dead-end flows, vertical features missing or inconsistent, broken production proxy/ports, realtime delivery failures, privilege/business-rule bypasses |
| **P2 — Medium** | **7** | UX/sign formatting bugs, dead code/spec drift, lint/CI blind spots, minor security/observability gaps |
| **Total core findings** | **44** | Numbered B / T / M / V / A / RT / F / S entries; additional CI/CD findings in §3 |

---

## 2. What Is Already Working (Verified Positives)

It is important not to throw away good work. On **PR #8 (`origin/consolidation/2026-12-15`)**:

- **REST endpoint coverage is strong:** 267 registered backend REST routes, **zero duplicate method+path pairs** (Fastify would crash on boot on duplicates). After resolving dynamic/template URLs, client HTTP calls across all 5 apps showed **0 HTTP-method mismatches and 0 confirmed nonexistent backend endpoints**. On `master` (249 routes), the same result holds.
- **Static navigation targets resolve:** No broken static literal links were found in Next.js pages/sidebars or Expo Router `router.push`/`href` calls (including `/forbidden`, which does exist in admin-web). App bugs are primarily **state/logic**, not wrong route strings.
- **Typechecks on PR #8 pass everywhere:** `typecheck` exits `0` for `backend`, `admin-web`, `dispatcher-web`, `rider-mobile`, `driver-mobile`, `merchant-mobile`, and root `tsc --noEmit`.
- **Production builds pass on PR #8:** backend `tsc -p tsconfig.build.json` exit `0`; `admin-web` `next build` exit `0`; `dispatcher-web` `next build` exit `0` (with warnings); all three Expo apps (`rider`, `driver`, `merchant`) successfully complete `expo export --platform web` **once `.metro-file-map` is pre-created** (see S-07).
- **Many Dec 24/25 audit fixes are genuinely present on PR #8:**
  - Production `transitionTrip` CAS + `TripEvent` audit rows (`services/trip-state-machine.ts`).
  - Atomic offer acceptance (`offer.service.ts` `acceptTripOffer` with offer token + DB CAS) shared by socket `trip:accept` and REST `/trips/:id/accept`, eliminating double-winner races.
  - `/complete` wraps transition + `chargeTrip` in one DB transaction, sets `fareFinal` inside `chargeTrip`, and has an idempotent recovery branch for already-`COMPLETED` trips.
  - Canonical `emitTripStatus` fan-out reaches rider user room, driver user room, trip room, and dispatcher room (and strips PIN fields).
  - Production JWT dev-secret refusal check is present (`index.ts:84–89`).
  - Rider bodyless POST `Content-Type` fix (PR #7 F1), driver session-restore only clearing tokens on 401/403 (PR #7 F4), and empty login prefill (PR #7 F17) **are already applied on PR #8**.
  - PIN-verified `/start`, `/arrive`, driver monotonic phase guard, and rider monotonic phase helper all exist.

**Conclusion from positives:** The codebase is not hopeless — the contract surface and compilation are largely healthy on PR #8. The remaining failures are concentrated in **unmerged branch topology, state-machine exit conditions, cross-vertical coordination, payment/fallback semantics, push/KYC infrastructure, and production proxy/container config**.

---

## 3. Build, Lint, and Test Verification Results

All commands were run on fresh clones/worktrees of the named commits.

| Check | `origin/master` (`e7a69ab`) | PR #8 tip (`02c11fd`) | Notes / Impact |
|---|---|---|---|
| `npm ci` | Exit `0` | Exit `0` | npm `11.19.0` printed `install-scripts` warnings; Prisma `postinstall` did not run automatically, leaving `@prisma/client` uninitialized until `npm run db:generate -w @ubercole/backend` was run. CI explicitly runs `db:generate`; local devs following only `npm ci` will hit Prisma initialization errors. `@mapbox/jsonlint-lines-primitives` warns Node `>=22` required while root `engines` says `>=20`. |
| Root `npm run typecheck` | **FAILS** (`exit 2`) | **PASS** (`exit 0`) | Master fails at root `tsc --noEmit` with 3 `TS7006` implicit `any` errors in `tests/e2e/all-in-one-e2e.ts:608` (×2) and `:960`. Because `package.json` chains with `&&`, **workspace typechecks never execute** on master. |
| Per-workspace typechecks (6 workspaces) | Not run by root script (run manually) | All 6 **PASS** | PR #8 typechecks cleanly across every app. |
| `npm run lint` | Pass (`0` errors, script uses `--quiet`) | **FAILS** (`130` errors) | On PR #8: **116** errors are inside vendored reference code `docs/integration/sources/motodelivery/genetic-simulation/**` (not excluded in `.eslintrc.cjs`), and **14** are in real app files (unused imports/variables, non-null assertions in `trip-tracking.tsx` and `use-current-location.ts`, `require()` in `voice-recorder.ts`). |
| Backend Vitest (`npx vitest run`) | **111 passed**, 1 suite fails to load (`@prisma/client` not generated at test time) | **216 passed / 25 skipped**; 3 integration files fail on `Can't reach database server at localhost:5432` | On PR #8 all unit tests pass; failures are confined to integration suites requiring live PostgreSQL (`auth.routes.test.ts`, `ledger.integration.test.ts`, `audit-chain.integration.test.ts`) unavailable in the sandbox. `notification.service.test.ts` logs expected fire-and-forget mock errors but passes. |
| Backend build | Not run | **PASS** | `apps/backend` `tsc -p tsconfig.build.json` exit `0`. |
| Web production builds | Not run | **PASS both** | `admin-web` and `dispatcher-web` `next build` succeed on PR #8. Neither `next.config.js` sets `output: 'standalone'`. |
| Expo web export (clean checkout) | Not run | **FAILS first; passes after `mkdir -p .metro-file-map`** | `fileMapCacheDirectory` points to a non-existent `.metro-file-map` directory that Metro's `DiskCacheManager` fails to create. Reproduced sequentially after deleting the dir. All 3 apps bundle cleanly after creating it. |
| Database migrations / E2E | Not run (no Docker/Postgres in sandbox) | Not run live | CI runs `prisma migrate deploy` against PostGIS 16 and runs backend Vitest. |

### CI Blind Spots (`.github/workflows/ci.yml`)

On both branches, CI does **not** gate what breaks your apps:

1. `npm run lint` has `continue-on-error: true` — so PR #8's 130 lint errors never fail CI.
2. `npm audit` has `continue-on-error: true` — `npm ci` reported **116 vulnerabilities (57 high, 12 critical, 39 moderate)** on `master`.
3. The quality job only typechecks and builds **`@ubercole/backend`**. It never typechecks or builds `admin-web`, `dispatcher-web`, or any of the 3 mobile apps. Frontend type errors, broken Expo bundles, and Next build failures can merge with a green check.
4. Only backend unit tests run in CI; `test:e2e` / `scripts/run-all-tests.sh` are not part of `.github/workflows/ci.yml` (and E2E scripts expect running servers/DB plus simulator flags).

**Fix:** Make CI run `prisma generate`, workspace typechecks (backend + 5 apps), `next build` for both web apps, and `tsc` for backend in blocking steps; exclude `docs/**` from ESLint and fix the remaining 14 app lint errors, then remove `continue-on-error` on lint.

---

## 4. Branch, PR, and Release Topology (Fix This First)

### 4.1 Exact branch relationships

| Ref / PR | Head commit / date | Relationship to `master` | Relationship to PR #8 (`consolidation/2026-12-15`) | Recommended action |
|---|---|---|---|---|
| `origin/master` (default) | `e7a69ab` · Aug 14 | — | PR #8 is **+64 / -0** ahead | Merge PR #8 after pre-deploy DB reconciliation, then switch default working base to updated `master` and cut a tagged release. |
| **PR #8** `consolidation/2026-12-15` | `02c11fd` · Dec 25 18:42 | +64 / 0 | Tip | **Primary merge candidate.** Mergeable per GitHub API (`mergeable: true`), but requires **DB duplicate-active-trip cleanup before `migrate deploy`** (see §5.4) and fix of remaining P0s below. |
| **PR #6** `fix/diagnostics-typecheck-lint` (open) | `d11d9ef` · Sep 25 | +58 / 0 | **100% contained in PR #8** (`consol...fix` = `6 0`; `fix` tip is an ancestor of PR #8) | **Do not merge separately.** Merge PR #8; GitHub will auto-close PR #6 (or close PR #6 manually as superseded by PR #8). |
| **PR #7** `audit/mobile-live-audit-2026-12-23` (open) | `511a5cd` · Dec 23 | +1 / 0 | 1 commit not in PR #8. `git merge-tree` produces **4 content conflicts** (`matching.worker.ts`, driver `auth.ts`, rider `login.tsx`, rider `api-client.ts`). | **Do not merge the branch.** Its 4 code fixes are already fixed or superseded on PR #8 (F1, F4, F17 present; RT-02 superseded by `acceptTripOffer` offer-token + CAS). Cherry-pick **only** `wiki/audits/2026-12-23-mobile-live-audit.md` into consolidation if you want the audit history, then close PR #7. |
| **PR #2** `feat/comms-grocery-loyalty-i18n` (open) | `9c8c76a` · Aug 9 | +5 commits vs master, but diverged (67 vs 5 vs PR #8) | Commits are **not patch-equivalent** (`git cherry` all `+`), yet comms, grocery slots, loyalty tiers, AR/EN/FR i18n, and ADR-0020 docs **already exist in PR #8** via consolidated commits. | **Close PR #2 as superseded — do not merge.** Merging it risks reverting newer August–December code or producing large semantic conflicts. |
| Other remote branches (`feat/matching-routes-e2e-dispatcher`, `feat/merchant-app-unified-home`, `fix/metro-per-app-caches`) | Jul–Aug commits | Diverged from master (squash/reused branch histories) | Partially superseded | Audit `git cherry` per branch before deleting; after consolidating on `master`, enforce one short-lived branch per PR and delete merged branches. |

### Findings on release discipline

- **B-01 (P0): Default-branch release split.** Your latest remediation and state-machine work is sitting on an open PR branch while `master` (and anyone cloning or deploying the default branch) gets August 14 code. PR #8's own body describes live VPS testing on emulators (`NODE_ENV`/DB state on VPS) that cannot be reproduced by anyone running `master`.
- **B-02 (P1): Unreconciled deployment topology vs repo docs.**
  - PR #8's body reports the live VPS runs a **`ubercole-api` systemd service** and Caddy HTTPS on ports **`:8443–8446`**.
  - Repo `infrastructure/oracle/ubercole.service` instead runs Docker Compose (`ubercole-stack`) with Caddy on ports **80/443** (`infrastructure/Caddyfile`).
  - This means **the repo's `infrastructure/` configs do not describe the running production stack**. Changes made to repo Caddy/compose/service files will not apply cleanly to the VPS (or vice versa), and docs such as `wiki/GapAnalysis.md` (Aug 11) and `CLAUDE.md` describe outdated counts (5 apps instead of 6, "166 routes" vs 267 now, `npm run build` placeholder text while root build script is still `echo "Run build from individual app/package workspaces"`).
- **B-03 (P1): Root scripts in `package.json` remain stubs.**
  - `dev`, `build`, `test`, `db:migrate`, and `db:seed` at repo root still just `echo "Run ... from individual app/package workspaces" && exit 0`.
  - Running `npm test` at repo root **exits 0 without running a single test**. Running `npm run db:migrate` at root **exits 0 without migrating anything**. This is dangerous during ops remediation — an operator or script thinks migrations ran when they didn't.

**Suggested root-script fixes:**
- `build`: build backend + `admin-web` + `dispatcher-web` via `npm run build -w ...`.
- `test`: run `npm run test -w @ubercole/backend` (or `vitest run` from `apps/backend`).
- `db:migrate`: `npm --prefix apps/backend exec prisma migrate deploy` (for deploy) and keep `db:migrate:dev` for `migrate dev`.
- Add `worker` script (`npm --prefix apps/backend exec node dist/worker.js`) once `dist/worker.js` is built.

---

## 5. Trip Lifecycle & "Uncompleted Rides" Deep Dive

### 5.1 Master vs PR #8 trip behavior side-by-side

| Area | `master` (Aug 14) | PR #8 (`02c11fd`, Dec 25) |
|---|---|---|
| Central production FSM | None (`VALID_TRANSITIONS` only in a test file). Routes hand-pick status strings. | `services/trip-state-machine.ts` `VALID_TRIP_TRANSITIONS` + `transitionTrip` CAS + `TripEvent` insert. |
| `/complete` atomicity | Sets `COMPLETED` via `updateMany` **first**, then calls `chargeTrip(prisma, ...)` outside that update. Wallet failure or charge error leaves trip `COMPLETED` with no `Payment` (or stale returned object). Returns `trip` snapshot fetched **before** `chargeTrip` (stale `paymentId`/`fareFinal`). Never releases driver back to `ONLINE` (`releaseDriverIfIdle` absent). | Runs transition + `chargeTrip` in one `prisma.$transaction`, returns 422 on charge failure (rolls back), and recovers cleanly if already `COMPLETED`. Still blocked by wallet/no-method-switch issues below. |
| Driver `ON_TRIP` release on complete/cancel | Not reliably released via central helper; `cancel` bulk paths can orphan driver state. | Uses `releaseDriverIfIdle` on complete/cancel/reaper/reassign. |
| Cancel policy | Read-then-update; no central FSM; rider/driver stage limits differ from PR #8. | `riderCancelFrom` / `driverCancelFrom` checked via `transitionTrip`; but `ARRIVED` excludes both (T-01). |
| Simulator endpoints | Registered whenever `NODE_ENV !== 'production'`. `sim-advance` allows any authenticated user to write `DRIVER_ARRIVING`, `ARRIVED`, or **`IN_PROGRESS` (no PIN)** directly via `prisma.trip.update` with no ownership check. `sim-assign` allows a **RIDER** to assign an arbitrary `driverProfileId` without driver status checks. | Wrapped in `if (process.env.NODE_ENV !== 'production' && process.env.SIMULATOR_ENABLED === 'true')`. `sim-advance` restricted to `DRIVER_ARRIVING`/`ARRIVED` with role guard. `sim-assign` inside block allows a `DRIVER` to force-claim any `MATCHING` trip (bypasses offer token/geo). |
| Stale-trip reaper | **Does not exist.** Stuck trips remain active forever until manual intervention. | `stale-state.worker.ts` runs every 10 min, cancels non-scheduled active trips with `updatedAt` older than **24h**, plus past-window `SCHEDULED` trips. |

### T-01 (P0, PR #8 + design gap): `ARRIVED` black hole and missing no-show flow

**Evidence:**
- `apps/backend/src/services/trip-state-machine.ts:13–15`:
  ```ts
  // No rider/driver exit from ARRIVED is defined yet; stale system cleanup is
  // the only conservative terminal path until no-show rules are specified.
  ARRIVED: ['IN_PROGRESS', 'CANCELLED_BY_SYSTEM'],
  ```
- `packages/shared/src/trip-state-machine.ts` (`VALID_TRIP_TRANSITIONS.ARRIVED`) duplicates the same rule for clients.
- `apps/backend/src/routes/trip.routes.ts:696–701`: `riderCancelFrom` stops at `DRIVER_ARRIVING`; `driverCancelFrom` is `['MATCHED', 'DRIVER_ARRIVING']`. Neither includes `ARRIVED`.

**Real-world sequence causing stuck rides:**
1. Driver taps Arrive (`POST /trips/:id/arrive` or socket `ARRIVED`). Status becomes `ARRIVED`; driver `DriverProfile.status` is `ON_TRIP` and partial unique index `Trip_one_active_driver_idx` locks the driver.
2. Rider is not at pickup / entered wrong pin location / doesn't answer phone — or driver arrived at wrong pin. Neither party has a cancel button that succeeds. Rider app comments explicitly note ARRIVED returns 409 (`trip-store.ts` `resetTripState` comment: *"ARRIVED / IN_PROGRESS must never be cancelled here (backend refuses with 409)"*).
3. Trip can only move forward if rider shares a 4-digit PIN (`/start`), or be force-cancelled by admin/dispatcher. The automatic sweeper only touches trips after **24 hours** (`STALE_ACTIVE_AFTER_MS`).
4. Result: rider is blocked from booking another ride (`ACTIVE_TRIP_EXISTS`), driver is locked `ON_TRIP` and cannot accept new offers, and the trip appears in active trip lists until manual cleanup.

**Related dead status — `DRIVER_ARRIVING`:** `MATCHED → DRIVER_ARRIVING` is legal in the FSM and appears in client mapping, KPI queries, and cancel lists, but **no production endpoint or worker ever sets `DRIVER_ARRIVING`** (only `sim-advance` in non-prod). Drivers jump straight from `MATCHED` to `ARRIVED`. `driver-mobile` `phaseForStatus` maps `DRIVER_ARRIVING` to the default `TO_PICKUP` bucket anyway.

**Suggested fix:**
- Implement a spec'd **no-show & arrival-timeout workflow**:
  - Driver "Report rider no-show" available after a grace timer (e.g. 3–5 min after `ARRIVED` + minimum wait) → calls `POST /trips/:id/no-show` which CAS-transitions `ARRIVED → CANCELLED_BY_SYSTEM` (or a dedicated `CANCELLED_NO_SHOW` status) with reason `RIDER_NO_SHOW`, releases driver via `releaseDriverIfIdle`, removes surge demand, and applies fee policy.
  - Allow rider cancellation in `ARRIVED` after a configurable timeout (or with a cancellation fee / driver compensation via the currently unwired `cancellation.service.ts`).
  - Add an automatic arrival timeout (e.g. 15–20 min in `ARRIVED` without PIN start → alert dispatcher; auto-release at threshold with fee rules).
  - Either wire `DRIVER_ARRIVING` (e.g. driver taps "On my way" or automatic when driver moves toward pickup) or remove it from active FSM/UI state maps to avoid a ghost state.

### T-02 (P0, PR #8): Wallet-funded trips cannot complete when balance is insufficient — and have no fallback payment method

**Evidence:**
- `apps/backend/src/routes/trip.routes.ts:455–493`: `/complete` calls `transitionTrip(IN_PROGRESS → COMPLETED)` and `chargeTrip(tx, { paymentMethod: transition.trip.paymentMethod, ... })` inside one `$transaction`; on charge error it throws `completionChargeError`, rolling back `COMPLETED` to `IN_PROGRESS`, and returns **422** (`INSUFFICIENT_WALLET_BALANCE` or `PAYMENT_ALREADY_PROCESSED`).
- `apps/backend/src/services/payments.service.ts:303–311`: `WALLET` charge throws `INSUFFICIENT_WALLET_BALANCE` when `wallet.balance < input.amount`.
- `apps/backend/src/routes/payment.routes.ts:68`: `POST /payments/charge` passes `paymentMethod: trip.paymentMethod` — it does **not** accept an override.
- Global search for `paymentMethod` writes: `paymentMethod` is only ever set on row creation (`trip.routes.ts:248`, `payment.routes`, etc.). **No route updates `Trip.paymentMethod`.**
- Compare `CASH`: `chargeTrip` creates `Payment(status: PENDING)` and completes the trip — driver confirms cash later via `/payments/:tripId/confirm`. So **WALLET and CASH follow opposite atomicity policies** at completion.

**Consequences:**
- A rider who chose `WALLET` and spent balance mid-trip (or never had enough; note rider booking does not pre-authorize/hold wallet funds at booking time) reaches drop-off → driver taps Complete → `422` → trip stays `IN_PROGRESS`.
- Driver `active-trip.tsx:509–511` catches all errors identically (`setError(e.message)`) and offers no "Switch to cash" action.
- Neither rider nor driver can convert the ride to cash payment; the ride locks both accounts indefinitely until an admin cancels it unpaid via `CANCELLED_BY_SYSTEM`.
- Also: if a `PENDING` Payment row already exists for the trip (e.g. from an earlier partial run, migration, or external charge attempt), `chargeTrip` returns `PAYMENT_ALREADY_PROCESSED` (`payments.service.ts:259–260`), and `/complete` **also rolls back and returns 422 forever**.

**Suggested fix:**
1. **Decouple ride completion from money collection failure (consistent policy for both CASH and WALLET):**
   - Commit `IN_PROGRESS → COMPLETED` and create/ensure a `Payment` record in one transaction:
     - `WALLET` with sufficient balance → `Payment.status = SUCCESS`, debit rider, credit driver.
     - `WALLET` with insufficient balance → still complete the ride (passenger is at destination), create `Payment` in `PENDING` (or `AWAITING_PAYMENT`), and notify rider "Insufficient wallet balance — pay by cash or top up".
   - Alternatively, pre-authorize/hold estimated fare on rider wallet at booking (`WALLET` hold in ledger) and capture on completion; release unused portion.
2. Add `POST /payments/:tripId/payment-method` (rider owner, only while payment `PENDING` and trip `COMPLETED` or pre-complete fallback) to switch `CASH ↔ WALLET` safely. Update `chargeTrip` to accept a validated `paymentMethod` override instead of only `trip.paymentMethod`.
3. Treat `PAYMENT_ALREADY_PROCESSED` as **idempotent success** in `/complete` when the existing payment row has status `PENDING` or `SUCCESS` matching the trip: return the existing payment info and ensure the trip status is `COMPLETED`, rather than throwing a rollback.
4. In driver `active-trip.tsx`, handle `INSUFFICIENT_WALLET_BALANCE` specifically with a guided action ("Request cash payment / switch payment method") rather than a generic error banner.

### T-03 (P0 on `master`, fixed structure on PR #8): Non-atomic completion and orphan-producing bulk updates on `master`

On `origin/master` (`apps/backend/src/routes/trip.routes.ts:308–363` and `:515–600`):
- `/complete` commits `COMPLETED` (`updateMany`) before `chargeTrip(prisma, ...)`. If wallet charge fails or server crashes mid-flight, trip is `COMPLETED` with missing/failed payment and driver metrics may diverge.
- `/complete` returns `trip: completedTrip` fetched **before** `chargeTrip` writes `paymentId`, `paymentStatus`, `fareFinal` — client immediately sees stale payment fields.
- `/cleanup-active` uses raw `prisma.trip.updateMany({ data: { status: 'CANCELLED_BY_RIDER' } })` without releasing drivers, clearing Redis demand, or emitting `trip:status`. Drivers stay attached to cancelled trips and never get notified.
- `sim-advance` is open to any authenticated user when `NODE_ENV !== 'production'` and writes `IN_PROGRESS` with no PIN and no ownership check — and staging servers run with `NODE_ENV` unset/development.

**Fix:** Do not run `master` in any staging/production environment. Merge PR #8 after fixing PR #8's remaining issues and reconciling the database.

### T-04 (P0 deploy blocker, PR #8): Dec 25 migration intentionally aborts on dirty data, and container boot runs it automatically

**Evidence:**
- `apps/backend/prisma/migrations/20261225000000_state_flow_invariants/migration.sql:1–38`: a `DO $$` block checks for:
  - more than 1 non-terminal trip per rider (including `SCHEDULED`),
  - more than 1 assigned active trip per driver (`MATCHED..IN_PROGRESS`),
  - duplicate `Rating` per `(tripId, fromUserId)`,
  - duplicate `OPEN` SOS per `(userId, COALESCE(tripId,''))`,
  and executes `RAISE EXCEPTION 'State-flow migration blocked: ...'` if found.
- The migration then creates partial unique indexes (`Trip_one_active_rider_idx`, `Trip_one_active_driver_idx`) and `CREATE TABLE "TripEvent"`.
- `apps/backend/Dockerfile` final line:
  `CMD ["sh", "-c", "npx prisma migrate deploy && node dist/index.js"]`
  (`infrastructure/docker-compose.prod.yml` sets `restart: unless-stopped` and Caddy `depends_on: backend: condition: service_healthy`.)

**Failure modes:**
1. Given your report of *"lots of uncompleted rides"* and `master` running for months without a reaper or active-unique indexes, production DB very likely contains riders/drivers with multiple non-terminal trips. `prisma migrate deploy` **aborts the migration**, so `TripEvent` table and the indexes are **never created**.
2. The backend container exits non-zero and **restarts in a crash loop**; healthcheck never passes; Caddy `depends_on: service_healthy` blocks proxy startup on fresh boot.
3. Even worse if someone tries to work around it by marking the migration "applied" manually or running `prisma db push` / skipping it: `transitionTrip` writes `tx.tripEvent.create(...)` on every transition (`trip-state-machine.ts:90`). Without the `TripEvent` table, **every trip status change fails with a 500** and rolls back — no trip can ever match, arrive, start, or complete.

**Fix (mandatory before deploying PR #8):**
- Add an idempotent, reviewed **pre-migration reconciliation script** (`scripts/reconcile-active-trips.ts` or SQL runbook) executed *before* `migrate deploy`, plus clear runbook steps.
- Reconcile duplicates deterministically (keep the most recently advanced real trip, cancel duplicates with `CANCELLED_BY_SYSTEM` and reason `PRE_MIGRATION_RECONCILE`, release `DriverProfile.status` back to `ONLINE` only when the driver has zero remaining active assigned trips, and clean Redis `drivers:locations` GEO + surge demand keys).
- Remove `prisma migrate deploy` from the per-replica app container `CMD`. Run migrations as a dedicated, single-instance deploy job/step that must succeed *before* starting new containers.
- Never bypass the migration manually without creating `TripEvent` and indexes.

### T-05 (P1, PR #8): Scheduled rides are treated as "active trips" and break normal booking + app rehydration

**Evidence:**
- `apps/backend/src/services/trip-status.ts:15–23`: `ACTIVE_TRIP_STATUSES` includes `'SCHEDULED'`. Its header comment explicitly states: *"SCHEDULED trips are active until their pickup window passes."*
- `migration.sql:41–43`: partial unique index `Trip_one_active_rider_idx` covers `('REQUESTED','MATCHING','SCHEDULED','MATCHED','DRIVER_ARRIVING','ARRIVED','IN_PROGRESS')` — **one per rider across all of those statuses combined**.
- `apps/backend/src/routes/trip.routes.ts:115–128`: `POST /trips` rejects creation with `409 ACTIVE_TRIP_EXISTS` if any `ACTIVE_TRIP_STATUSES` row exists — so a rider with a ride scheduled for tomorrow **cannot book an immediate ride today** and **cannot schedule two rides for next week**.
- `apps/backend/src/routes/trip.routes.ts:370–373`: `GET /trips?status=active` returns all `ACTIVE_TRIP_STATUSES` ordered by `requestedAt desc` (does not use `activeSince()` staleness filter despite `trip-status.ts` header claiming staleness drops out of "currently active" views).
- `apps/rider-mobile/src/store/trip-store.ts:250`: `rehydrateTrip` queries `/trips?status=active&limit=1` and maps `SERVER_TO_STORE` where `SCHEDULED: 'searching'` (`trip-store.ts:100`). So after killing/reopening the rider app with a future scheduled ride, **the home screen shows an active "searching for driver" card and resume button for a ride days away**.
- `apps/rider-mobile/src/lib/trip-status.ts:29`: `mapServerTripStatus('SCHEDULED')` also returns `'searching'`.
- `stale-state.worker.ts:35–38`: if a `SCHEDULED` trip's `scheduledFor` passes (`scheduledFor <= now`) and its BullMQ delayed match job failed, was removed, or Redis lost delayed jobs, the stale reaper **auto-cancels it as `STALE_AUTO_CANCEL`** rather than triggering fallback matching or alerting ops.

**Suggested fix:**
- Split status sets cleanly:
  - `IN_FLIGHT_TRIP_STATUSES = ['REQUESTED','MATCHING','MATCHED','DRIVER_ARRIVING','ARRIVED','IN_PROGRESS']` — one-per-rider active constraint and unique partial index should apply **only to these** (exclude `SCHEDULED` from `Trip_one_active_rider_idx`, with a separate reasonable limit like max N upcoming scheduled rides per rider).
  - `SCHEDULED` should have its own status/list query (`?status=SCHEDULED` or `upcoming=1`).
- In rider `rehydrateTrip`, query non-scheduled in-flight statuses for `currentTrip`; fetch upcoming scheduled rides separately and render a dedicated "Upcoming scheduled ride" card (never map `SCHEDULED` to `'searching'`).
- Update `?status=active` to exclude `SCHEDULED` for driver `active-trip.tsx` polling (`active-trip.tsx:227` uses `/trips?status=active` — if a driver ever has future scheduled assignments they would poll the wrong trip).
- Make scheduled matching resilient: persist due jobs in DB and reconcile BullMQ delayed jobs at startup (`scheduledFor` sweep every minute for `SCHEDULED` trips within lead window that lack an active matching job), rather than relying solely on Redis delayed jobs.

### T-06 (P2, PR #8): Post-completion side effects outside transaction; `DRIVER_ARRIVING` drift and active KPI mismatch

- On PR #8 `/complete` (`trip.routes.ts:504–528`), `driverProfile.update` (`totalTrips`, `completedTrips30d`, `unconfirmedPayments` increments), `checkAndApplyAutoSuspension`, `releaseDriverIfIdle`, and notifications run **after** the completion transaction commits. If `driverProfile.update` or `checkAndApplyAutoSuspension` throws (e.g. transient DB error), the client receives **500** even though the ride is `COMPLETED` and charged. A retry hits the idempotent recovery branch — which **skips the metrics increment entirely**, permanently undercounting driver `totalTrips` and `unconfirmedPayments` (and `unconfirmedPayments` is a cached counter; earlier commits mention moving suspension to live ledger count, but here it is still incremented).
  - **Fix:** compute cash metrics from ledger/`Payment` rows (or include metric increments inside the completion `$transaction` and recompute `unconfirmedPayments` via `Payment.count({ where: { tripId: ..., status: 'PENDING', method: 'CASH' } })`).

### T-07 (P1, PR #8): Rate limiter (100 req/min per IP) + aggressive polling → random 429s on shared mobile networks

- `apps/backend/src/index.ts:160–163`: global rate limit `max: 100` per minute in production (unless `RATE_LIMIT_MAX` set), default key generator is `request.ip`.
- Clients poll frequently:
  - rider negotiation offer poll every **3s** (`negotiate.tsx:100`),
  - rider trip tracking socket + 3s polling fallbacks,
  - driver `active-trip.tsx` active-trip polling,
  - merchant order inbox 5s, stats 10s, store 15s,
  - admin dashboard multiple concurrent queries on load.
- On mobile data (Algerian carriers Mobilis/Djezzy/Ooredoo use CGNAT), many users share a single public IPv4 address. 20–40 users on the same carrier gateway can collectively exceed 100 req/min and start receiving **429 RATE_LIMITED** on `POST /trips/:id/accept`, `/arrive`, `/start`, or `/complete`.
- Non-GET requests are **not retried** by client wrappers (`maxRetries = method === 'GET' ? 2 : 0`), so a rate-limited driver accept or arrive simply fails with an error banner.

**Fix:**
- Key rate limits by authenticated `userId` for authenticated routes (`keyGenerator: (req) => req.user?.userId ?? req.ip`, or route-group limits), exempt/relax authenticated lifecycle endpoints with per-trip rate guards, and apply strict low per-IP limits specifically on `/auth/login`, `/auth/register`, `/auth/forgot-password` (credential brute-force protection where you *want* IP limits).
- Back off polling intervals adaptively when sockets are connected (poll only as slow fallback every 15–30s; use exponential backoff on `trip:tracking` reconnects).

---

## 6. Money, Wallet, Ledger & Settlement Findings

### M-01 (P0): `WALLET` accepted by Delivery and Shared-Ride APIs, but never debited anywhere

**Evidence:**
- `apps/backend/src/routes/delivery.routes.ts:34`: `paymentMethod: z.enum(['CASH', 'WALLET']).default('CASH')` — stored on `Delivery.paymentMethod` (`:96`).
- `settlement.service.ts` `settleDelivery` **only credits** merchant and courier wallets (and sets `codOwedToSender` for non-merchant COD). It **never debits the sender's wallet** for a `WALLET` delivery, and sets `codCollected: delivery.codAmount != null` on deliver regardless of payment method.
- `apps/backend/src/routes/shared-rides.routes.ts:62`: booking schema also accepts `paymentMethod: 'WALLET'` (stored at `:439`), and booking is immediately created with `status: 'CONFIRMED'` with **no wallet charge**.
- Driver cash confirmation (`shared-rides.routes.ts:519–525`) runs `updateMany({ where: { id: bid, ..., paymentMethod: 'CASH', status: 'CONFIRMED' } })` — so a `WALLET` `SeatBooking` can **never** be confirmed via `confirm-cash` either, and `/complete` doesn't touch `SeatBooking` rows. It sits `CONFIRMED` forever and is never paid.

**Current exposure:** Rider UI on `courier.tsx` and `shared-rides.tsx` currently sends default `CASH` (no `WALLET` chip found in static grep), so this is a **latent API money hole** that becomes immediately exploitable/free-riding as soon as a `WALLET` chip is added to the UI or anyone calls the REST API directly with `paymentMethod: 'WALLET'`. Also `Delivery.paymentMethod === 'WALLET'` in UI/schema implies wallet payment to users of API consumers.

**Suggested fix:** Until wallet charging is implemented and tested per vertical, restrict vertical schemas to `z.literal('CASH')` (or reject `WALLET` with 422 `PAYMENT_METHOD_UNSUPPORTED`) and remove the misleading enum option. Then implement atomic wallet debit at order/booking time (hold/capture) with refund on cancellation and full settlement ledger postings.

### M-02 (P0): Delivery settlement is non-atomic with delivery status, misreports settlement result, and posts COD against the wrong ledger account

**Evidence:**
- `apps/backend/src/routes/delivery.routes.ts:204–213` (`POST /deliveries/:id/deliver`):
  1. Commits `prisma.delivery.update({ data: { status: 'DELIVERED', deliveredAt: ..., codCollected: delivery.codAmount != null } })` **outside** a transaction.
  2. Calls `await settleDelivery(prisma, id)` **afterward**, outside that write.
  3. Returns `{ delivery: updated, settlement: { status: 'SETTLED' } }` — **hardcoded**, ignoring `settleDelivery`'s return (`settleDelivery` can return `{ settled: false, reason: 'NOT_DELIVERED' }` or `{ settled: false, reason: 'ALREADY_SETTLED' }`).
  - Comment at `:210` says *"A settlement failure must not be reported as a successful delivery"* — the code does the exact opposite on partial failure: if `settleDelivery` throws, `DELIVERED` is **already committed**, client receives 500, and retrying `/deliver` returns **409 `INVALID_STATE`** because status is no longer `PICKED_UP`.
  - There is **no retry-settlement endpoint** and **no reconciliation worker** scanning for `status: 'DELIVERED'` with `settledAt: null`. Merchant `MerchantOrder.status` stays `CONFIRMED`/`READY` (merchant's delivered inbox stays empty) and merchant/courier wallets are never credited, even though delivery is marked delivered and `codCollected: true`.
- **COD double-entry accounting is broken in `settleDelivery` (`settlement.service.ts:112–165` + `ledger.service.ts:363–395`):**
  - For a merchant COD order, the customer physically pays **cash `total` (goods + fee)** to the **courier** (`Delivery.codAmount = total`, see `food.routes.ts:413–418`).
  - `settleDelivery` credits merchant wallet with `subtotal - commission` and courier wallet with `delivery.fare`, and `creditWalletTx` calls `postWalletMovement` with **default `counterKind = PLATFORM_FLOAT`** (`ledger.service.ts:368`).
  - `PLATFORM_FLOAT` is a **debit-normal asset account**. Crediting wallet liabilities while **debiting** `PLATFORM_FLOAT` increases an asset without recording that **the courier is holding the customer's cash and owes it to the platform**. `CASH_CLEARING` is never touched by `settleDelivery`.
  - Contrast with proper ride cash settlement in `payments.service.ts:495–505` (`confirmCashPayment`), which explicitly posts `CASH_CLEARING` DEBIT and `PLATFORM_REVENUE`/`PLATFORM_FLOAT` CREDIT. Delivery settlement did not use `postLedgerTx` cash-clearing semantics — it used generic wallet top-up-style mirroring. Result: platform float assets are overstated, courier cash liabilities are unrecorded, and merchant payouts are booked against phantom platform cash.

**Suggested fix:**
- Make `PICKED_UP → DELIVERED` **and** the settlement claim/credits/ledger postings happen inside **one DB transaction** (pass `tx` into `settleDelivery(tx, id)`), or introduce a durable `PENDING_SETTLEMENT` state with an idempotent settlement worker that retries until ledger-posted and only then marks `settledAt`.
- Return the actual `settleDelivery` result; make `/deliver` idempotent on retry when `status === 'DELIVERED'` (return current settlement state instead of 409).
- Replace `postWalletMovement` defaults in settlement with an explicit balanced multi-leg `postLedgerTx` for COD:
  - Debit `CASH_CLEARING` (or courier cash-liability account) for cash collected from customer,
  - Credit `MERCHANT_PAYABLE` for merchant net,
  - Credit `DRIVER_PAYABLE` for courier fee,
  - Credit `PLATFORM_REVENUE` for commission (adjusting for cash held by courier vs remitted).
- Write an accounting reconciliation test that asserts: sum of courier physical cash owed == `CASH_CLEARING` balance, and merchant wallet liability matches orders delivered net of commission. Also clean up `creditWalletTx` read-then-write balance updates (`settlement.service.ts:45–50`) — use `updateMany` with guarded balance or `increment` inside the ledger's versioned account update to avoid lost updates under concurrent deliveries for the same merchant.

### M-03 (P1): Cancellation fee service and feature flag exist — but the cancel route never calls them (and wallet tx sign convention is inconsistent)

- `apps/backend/src/services/feature-flags.service.ts:20` sets flag `'cancellation_fees': true` by default and admin UI exposes feature flags.
- `apps/backend/src/services/cancellation.service.ts` implements `evaluateCancellation` (grace period, fee, driver compensation, repeat-offender multiplier) and `applyCancellationFinancials` (`:40`, `:88`).
- Global grep across `apps/backend/src` (excluding tests) finds **no imports or calls** to either function outside `cancellation.service.ts` itself. `/trips/:id/cancel` (`trip.routes.ts:667–775`) never evaluates grace period, never charges a fee, never compensates the driver, and never increments rider repeat-cancel penalties. Riders cancel free after a driver has driven 10 minutes to pickup; drivers receive 0 compensation.
- Inside `cancellation.service.ts:110` itself: wallet debit writes `amount: result.feeAmount` (**positive**) while balance is decremented.
- Across codebase, `WalletTransaction.amount` mixes signed and unsigned conventions:
  - Positive on rider debit: `TRIP_PAYMENT` (`payments.service.ts:318`), `TIP_SENT` (`:185`).
  - Negative on rider/driver debit: `FLEET_UNLOCK` (`fleet.routes.ts:148`), `FLEET_RIDE` (`:269`), `WITHDRAWAL` (`wallet.routes.ts:101`, `settlement.routes.ts:135`).
  - Any report summing `WalletTransaction.amount` or exporting statements will be wrong.

**Fix:**
- Either wire `applyCancellationFinancials` into `/trips/:id/cancel` inside the cancellation `$transaction` (gated by `cancellation_fees` flag, with driver compensation + fee recorded in ledger `postLedgerTx`) and update specs/UI to match — or if free cancellation is the intended policy, remove the dead service/flag/spec promises so behavior isn't ambiguous.
- Standardize `WalletTransaction.amount` sign convention (recommend: **signed delta of wallet balance**, negative for every debit, positive for every credit) and enforce at write helpers; write a migration/backfill script only after auditing historical rows by type.

### M-04 (P2): Rider loyalty `rewardPct` cashback is advertised for riders but never paid

- `apps/backend/src/routes/loyalty.routes.ts:35–37` seeds rider tiers with `rewardPct: 1, 2, 3` (Silver/Gold/Platinum) and exposes `rewardPct` in rider tier benefits.
- `payments.service.ts:273–290` reads `rewardPct` **only for `computeUserTier(..., 'DRIVER')`** to boost `driverEarning`. Rider `rewardPct` is never credited to rider wallet on trip payment.

**Fix:** On successful `WALLET`/confirmed `CASH` payment, credit rider cashback (`round2(amount * riderRewardPct / 100)`) from a `PLATFORM_REVENUE`/marketing cost counter account into rider wallet inside the settlement transaction — or rename/remove rider `rewardPct` from benefits and UI until implemented.

### M-05 (P0): Push notification pipeline is doubly broken (fake token source + legacy FCM HTTP API + no token pruning)

**Evidence:**
- Mobile registration in all three apps uses a locally generated random ID, **not** a push token:
  - `apps/rider-mobile/src/lib/api-client.ts:124–144` (and `driver-mobile` / `merchant-mobile` equivalents):
    - `getOrCreateDeviceId()` creates `dev-${Date.now().toString(36)}-${Math.random()...}` and stores it locally.
    - `registerDeviceToken()` sends `{ token: <that dev-... string>, platform: ANDROID|IOS|WEB }` to `POST /notifications/device-token`.
    - It never imports `expo-notifications` here to call `getExpoPushTokenAsync()` or `getDevicePushTokenAsync()` (only `OnboardingFlow.tsx` imports `expo-notifications`).
- Backend push sender (`apps/backend/src/services/notification.service.ts:205–250`):
  - Sends HTTP POST to `https://fcm.googleapis.com/fcm/send` with header `Authorization: key=${FCM_SERVER_KEY}` — the **legacy FCM HTTP protocol** (deprecated by Google and replaced by FCM HTTP v1 API with OAuth2 service-account auth).
  - Even if FCM accepts/rejects the fake `dev-...` tokens with `NotRegistered`/`InvalidRegistration` inside an HTTP 200 body, backend throws into `Promise.allSettled` and logs `FAILED` — it **never deletes invalid tokens** from `DeviceToken` (`lastUsedAt` is only refreshed on register), so every future notification retries dead tokens for up to 90 days (`lastUsedAt >= now - 90 days`).
  - Also note backend comment/logic: for FCM HTTP v1 (once migrated), response shape differs from legacy `{ success, results }` — parsing must be updated alongside URL/auth.
- Socket fallback for foreground users doesn't compensate: backend emits `notification:new` (`notification.service.ts`), and **no client app registers a `socket.on('notification:new')` listener** (verified across all 5 apps).

**Impact:** Push notifications for driver trip offers, ride matched, trip cancelled, order confirmed, etc. **never arrive on devices** — even if `FCM_SERVER_KEY` is set. Users must be staring at the right screen with polling/socket connected to see changes. Combined with offer timeouts, this directly causes missed matches and uncompleted/unstarted rides.

**Suggested fix:**
1. In each mobile app, use `expo-notifications` properly: request permission, call `Notifications.getExpoPushTokenAsync({ projectId })` (if routing via Expo Push service) **or** `Notifications.getDevicePushTokenAsync()` (native FCM/APNs token if calling FCM directly). Choose **one** architecture end-to-end:
   - **Simplest reliable path:** use **Expo Push API** (`https://exp.host/--/api/v2/push/send`) with Expo push tokens + Expo receipt checks (`/push/getReceipts`) to disable `DeviceNotRegistered` tokens.
   - **Or native FCM HTTP v1:** Firebase Admin SDK (`firebase-admin` `messaging().sendEachForMulticast(...)`) with service-account `GOOGLE_APPLICATION_CREDENTIALS` / JSON env, project ID, and cleanup of tokens where `messaging/registration-token-not-registered` / `invalid-argument` errors are returned. Delete legacy `FCM_SERVER_KEY` code.
2. Store token `provider` (`EXPO` | `FCM`) and `lastUsedAt` properly; handle permission-denied gracefully.
3. Add `socket.on('notification:new', ...)` in all apps' global notification providers to update unread badge + show an in-app toast/banner and invalidate notifications query cache.

### M-06 (P1): SMS/email and FCM delivery status webhooks/callbacks are absent; recordings stored on ephemeral local container disk

- **Webhooks audit conclusion:** There are **no external payment webhooks** in the codebase — this is **intentional per spec** (`wiki/modules/Payments.md:16`: *"No external payment gateway is used — Stripe was permanently removed (ADR-0013)"*; `PaymentMethod` enum is only `CASH`, `WALLET`). Do not reintroduce Stripe by accident.
- However, for outbound messaging (`Twilio`, `AWS SES`, `FCM`) there are **no status callback webhooks** either:
  - Twilio SMS and SES email send adapters record delivery rows, but status callbacks (delivered/bounced/complained) are never received — `NotificationDelivery` rows cannot progress beyond initial send outcome.
  - Invalid phone/email destinations are not automatically flagged from bounce webhooks.
- Voice-call recordings (`communications.routes.ts:168–194`):
  - `POST /calls/:id/recording` writes audio files to local disk `join(process.cwd(), 'uploads', 'recordings')` inside the container filesystem (`RECORDINGS_DIR` line 37, hardcoded via `process.cwd()` — no env override despite comment saying `RECORDINGS_DIR`).
  - In Docker, this is **ephemeral container layer storage** (not a mounted volume in `docker-compose.prod.yml`) — recordings are lost on container recreate/redeploy.
  - There is **no `GET /calls/:id/recording` download/playback endpoint** (`GET` routes in `communications.routes.ts` are `/calls/history` and SOS routes; grep confirms no recording download handler). UI shows "Voice note saved" (`hasRecording: true`), but neither user nor admin can listen to it.
  - Backend has **zero MinIO/S3 client usage** (`grep MinIO` in `src` returns nothing) despite MinIO in compose, `MINIO_*` env vars, `CLAUDE.md` claiming MinIO object storage, and `docker-compose.oci.yml` parking MinIO on ARM.

**Fix:**
- Add `GET /calls/:id/recording` streaming endpoint with participant (`callerId`/`calleeId`) or `ADMIN` auth, supporting `Range` requests for audio playback, and wire play button in call history UI.
- Move uploads to S3-compatible storage (or mount a persistent volume + backup for single-node VPS) via a real storage service, make `RECORDINGS_DIR` read from `process.env.RECORDINGS_DIR` with a safe default, and fix the `voice-recorder.ts` client response parser to check `json.recording` consistently (already returned, fine).
- Add signed webhook receivers (`/webhooks/twilio/status`, `/webhooks/ses`) with signature verification and idempotency keys when you enable SMS/email.

---

## 7. Vertical Completeness & Cross-Role Workflow Gaps

Feature flags tell the story of intended rollout: all non-core verticals default to `false` (`feature-flags.service.ts:15–31`): `shared_rides`, `negotiable_pricing`, `courier_delivery`, `food_delivery`, `vehicle_services`, `fleet_sharing`, plus `scheduled_rides: false` — **but not every route checks its flag**:
- Enforced flags found via `isEnabled(...)`: `food_delivery` (order creation only, not merchant browsing), `courier_delivery` (courier create), `shared_rides` (booking, not driver start/complete), `vehicle_services` (provider register/job create), `negotiable_pricing` (offer create), `fleet_sharing` (nearby/unlock).
- **Never enforced server-side:**
  - `scheduled_rides` (`POST /trips` with `scheduledFor` only calls `validateScheduledFor`, never checks `scheduled_rides` flag — so admin turning off `scheduled_rides` does **not** stop riders from scheduling).
  - `driver_schedule` (driver-extended `/schedule` route does not check `isEnabled`).
  - `wallet_payments` flag defaults `true` — check: `POST /trips` accepts `paymentMethod: 'WALLET'` without checking `wallet_payments` flag; toggling `wallet_payments` off in admin does not stop wallet trip payments.
  - `promo_codes` flag not checked in `validatePromo`/`POST /trips` promo path (verify or treat flag toggles as partial).
- **Redis-only flag persistence:** flags live in Redis (`feature_flag:*` keys). Compose `redis:7-alpine` runs without `--appendonly yes` (default RDB snapshots only). Redis flush/failover/rebuild reverts all admin flag changes to `DEFAULT_FLAGS` (all verticals back to off), and `FeatureFlagService.isEnabled` on Redis error returns `DEFAULT_FLAGS` (mostly `false` — i.e. fails *closed* for verticals despite "never hang" comment).

**This connects directly to hardcoded UI tiles (F-01):** users see tiles for verticals that the backend rejects with `403 FEATURE_DISABLED`.

### V-01 (P1): Food delivery state order is inverted — merchant `accept` is unreachable and couriers see food before it's ready

**Evidence:**
- `apps/backend/src/routes/food.routes.ts:391–421` (`POST /merchants/:id/orders`):
  - Creates `MerchantOrder` with `status: 'CREATED'` (`:396`),
  - creates linked `Delivery` with `status: 'REQUESTED'` (Prisma default),
  - **immediately** updates `MerchantOrder` to `status: 'CONFIRMED'` in the same transaction (`:420`).
- Merchant accept endpoint (`food.routes.ts:482–503`) only allows `order.status === 'CREATED'` → `CONFIRMED` and otherwise returns `409 INVALID_STATE`. Code comment at `:479–481` admits: *"rider order creation auto-confirms + links a Delivery in one transaction, so most orders are already CONFIRMED; accept covers orders still sitting in CREATED."*
- Merchant `ready` endpoint transitions `CONFIRMED → READY` (`:519–540`).
- **Courier visibility ignores `MerchantOrder.status` completely:**
  - `delivery.routes.ts:122–129`: `GET /deliveries/available/list` returns all `Delivery` with `status: 'REQUESTED'` — which includes FOOD deliveries the moment the order is placed, before merchant accepts (`CREATED`/`CONFIRMED`) and before food is marked `READY`.
  - `delivery.routes.ts:149–170`: courier `/assign` claims the delivery by setting `ASSIGNED` — no check on linked `MerchantOrder.status`.
- Merchant schema comment (`schema.prisma` `MerchantOrder.status` line ~1275) says `// CREATED, CONFIRMED, DELIVERED, CANCELLED` while code also uses `READY` — and `status` is an untyped `String` column, not a Prisma enum.

**Resulting broken UX:**
- Merchant sees incoming orders already `CONFIRMED` (accept action fails with 409 if UI shows accept based on stale order type, or "Mark ready" appears while merchant never explicitly accepted).
- A courier can claim and mark `PICKED_UP` food while merchant is still preparing or hasn't confirmed — food sits cold or merchant hasn't even started.
- Merchant `POST /merchants` (`food.routes.ts:130`) hardcodes `status: 'ACTIVE'` with comment *"admin approval in V3"* — any authenticated user can create an auto-active restaurant/grocery store and immediately receive orders without KYC or admin approval.

**Suggested fix:**
- Choose one canonical food order flow:
  `CREATED (awaiting merchant) → CONFIRMED (merchant accepted) → READY (packed, dispatchable) → PICKED_UP → DELIVERED` (+ `CANCELLED` allowed by owner before `PICKED_UP`).
- Do **not** mark order `CONFIRMED` automatically at checkout. Create `MerchantOrder(CREATED)` **without** a courier-claimable `Delivery` (either create `Delivery` on merchant accept with `dispatchHold: true`, or keep `Delivery` unassignable until `MerchantOrder.status === 'READY'`).
- Enforce readiness in both `GET /deliveries/available/list` (exclude `serviceType: 'FOOD'` unless `order.status IN ('READY')` — join/query linked order IDs first) and in `/assign` (verify linked `MerchantOrder.status === 'READY'` inside the atomic claim). Check `/pickup` also verifies order is `READY`/`CONFIRMED` appropriately.
- Convert `MerchantOrder.status` to a Prisma enum (`OrderStatus`), add FK relation between `MerchantOrder.deliveryId` and `Delivery.id` (or model as 1:1 `delivery MerchantOrder?` — avoid loose non-FK strings; same for `Delivery.merchantOrderId` and `Trip.paymentId`), and require admin verification (`PENDING` → `ACTIVE` via `/merchants/:id/activate` which already exists for ADMIN).

### V-02 (P1): Grocery slot capacity is lifetime-cumulative and date calculation is flawed

- `apps/backend/src/routes/food.routes.ts:354–383`:
  - Computes `slotDate` for the next matching weekday (`today + ((slot.day - today.getDay() + 7) % 7)`). If `slot.day` is **today** and `startMin` is **already in the past**, `pickupWindow.start` is set to a past time today (no check rejecting past slots or rolling to next week).
  - Capacity check:
    ```ts
    const booked = await prisma.merchantOrder.count({
      where: { merchantId: merchant.id, slotId: slot.id, status: { not: 'CANCELLED' } },
    });
    ```
    Despite comment *"orders already booked into this slot this week"*, there is **no date/pickupWindow filter** — it counts **all orders ever placed in that slot for all future weeks**.
  - It is also **outside** the creation transaction and not locked/atomic with order insert (TOCTOU race: two concurrent checkouts both read `booked < capacity` and both succeed → oversold slots). Also overlapping slots on the same day can exceed total kitchen/store capacity if capacity is per-slot only.

**Fix:**
- Require explicit `slotDate` (YYYY-MM-DD) in order body, validate slot weekday matches that date and `start` is in the future (with city timezone from `City.timezone`, not server UTC).
- Enforce capacity atomically via a unique slot-instance booking counter row (`MerchantSlotCapacity(slotId, serviceDate)` with `booked < capacity` `updateMany` guard inside the order transaction, or serializable transaction), and filter capacity counts by `pickupWindow` date range (`start` between slot start and end on `serviceDate`).

### V-03 (P0/P1): Stale delivery auto-cancel leaves merchant orders stuck open forever; courier has no abandon/cancel action

- `apps/backend/src/workers/stale-state.worker.ts:105–110`: reaper cancels stale `Delivery` rows (`REQUESTED` or `ASSIGNED` older than 24h) via `prisma.delivery.updateMany({ data: { status: 'CANCELLED' } })`.
  - It does **not** update linked `MerchantOrder.status` (stays `CONFIRMED` or `READY` forever).
  - Merchant stats open-order count (`food.routes.ts:201–202`: `status: { notIn: ['CANCELLED', 'DELIVERED'] }`) then counts those dead orders **forever**.
- Courier abandonment gap (`delivery.routes.ts`):
  - Sender `/cancel` (`:217–229`) only allows cancelling when `delivery.status === 'REQUESTED'`. Once a courier claims (`ASSIGNED`), the sender **cannot cancel**.
  - Driver has **no delivery cancel/unclaim endpoint** (`grep` of `delivery.routes.ts` shows only `POST /`, `GET`, `/assign`, `/pickup`, `/deliver`, `/cancel` for sender — no driver cancel/return).
  - So if a courier claims a delivery and disappears, neither sender nor courier can release it; sender must wait for admin intervention or 24h reaper (and even then `MerchantOrder` stays stuck).

**Fix:**
- Add driver delivery unassign/release endpoint (`POST /deliveries/:id/unclaim` from `ASSIGNED` back to `REQUESTED` before pickup, penalized/logged; from `PICKED_UP` require support flow).
- Allow sender cancel in `ASSIGNED` with courier notification (before `PICKED_UP`).
- Put Delivery status transitions + linked `MerchantOrder.status` sync in one transaction (or a DB trigger/domain service `transitionDelivery` mirroring `transitionTrip` + `DeliveryEvent` audit table). Have the stale reaper sync linked orders via that service and emit socket notifications.

### V-04 (P1): Delivery and car-service job pools have no geo filtering, no courier availability/suspension checks, and allow unlimited stacking

- `delivery.routes.ts:149–169` (`POST /deliveries/:id/assign`):
  - Checks `role === 'DRIVER'` and a `DriverProfile` exists — **does not check** `driverProfile.status` (could be `OFFLINE`, `ON_TRIP` with a passenger, or `SUSPENDED_TEMPORARY`/`SUSPENDED_PERMANENT`), does not check active `User.status === 'SUSPENDED'`, and does not check `driverSuspensions` open rows.
  - Places **no limit** on active deliveries per courier — a driver can claim 30 open deliveries across the city (also starving other couriers) and claim them while driving a passenger.
- `delivery.routes.ts:122` `/available/list` and `car-services.routes.ts:113–127` `/jobs/available/list` return `take: 30` ordered by `createdAt asc` **with no lat/lng radius filter**. Drivers in Algiers see (and can claim) deliveries/jobs in Oran, Constantine, etc.

**Fix:**
- Require `driver.status === 'ONLINE'` (or explicitly supported `ON_TRIP` policy if batching is ever allowed — for food, only allow when no passenger trip active), check open `DriverSuspension` and `User.status`, and cap concurrent active deliveries (e.g. max 1–2 batching-friendly).
- Filter job/delivery pools by bounding box or Haversine radius from courier's current `currentLat`/`currentLng` (require known recent location) and validate proximity on pickup.

### V-05 (P1): Car services / roadside vertical is a 3-state skeleton with no money loop and hardcoded driver provider type

**Evidence (`car-services.routes.ts` + `ServiceJob` schema + driver `jobs.tsx`):**
- Schema (`schema.prisma` `model ServiceJob`) comment says statuses: `REQUESTED, ASSIGNED, EN_ROUTE, ON_SITE, COMPLETED, CANCELLED`, with `fare Decimal?` and `paymentMethod PaymentMethod @default(CASH)`.
- Implemented transitions: only `REQUESTED → ASSIGNED` (`/assign`, `:142`) and `ASSIGNED → COMPLETED` (`/complete`, `:166`). **No** `EN_ROUTE`, **no** `ON_SITE`, **no** `CANCELLED` route for rider or provider.
- `/complete` comment says `(cash settled)` (`:153`), but code **only** updates `ServiceJob.status = COMPLETED` and increments `ServiceProvider.totalJobs` (`:167–172`). It never:
  - charges wallet if `paymentMethod === 'WALLET'`,
  - creates a `Payment` or COD record,
  - credits provider wallet or records platform commission in ledger,
  - sets `fare` if null.
  Customer pays provider in cash (if any UI tells them amount) completely untracked by the platform — platform commission and provider earnings are zero in the ledger.
- `/providers/register` (`:202`) creates provider with hardcoded `status: 'ACTIVE'` (no KYC/admin approval), restricted to `role === 'DRIVER'`. Provider `type` cannot be changed after registration (`ALREADY_REGISTERED` 409 on re-register).
- Driver app `jobs.tsx:100` calls `api.post('/api/v1/services/providers/register', { type: 'ROADSIDE' })` — **hardcoded to `'ROADSIDE'`**. A driver can never register as `'MECHANIC'` or other provider types via UI. And `serviceCodesFor('ROADSIDE')` only exposes towing/tire/jump/fuel/lockout codes — mechanic jobs never appear in the driver's list.
- `ServiceJob` is **not included** in `stale-state.worker.ts` — an unclaimed `REQUESTED` job or abandoned `ASSIGNED` job stays non-terminal **forever**.

**Fix:**
- Define and enforce a real state machine for `ServiceJob`: `REQUESTED → ASSIGNED → EN_ROUTE → ON_SITE → COMPLETED` (+ `CANCELLED` by requester pre-en-route, provider release before en-route, dispatcher override). Persist transitions atomically and add `ServiceJob` to stale/reaper sweeps with owner notifications.
- Add settlement on `/complete`: record `Payment` / cash-collected confirmation (same pattern as ride cash + `CASH_CLEARING` ledger), credit provider wallet net of `commissionRate`, and make `fare` required and non-null before completion. For `WALLET` jobs, debit requester wallet atomically.
- Replace hardcoded `'ROADSIDE'` button in `jobs.tsx` with provider-type selection UI (and allow adding additional provider capabilities), default new providers to `PENDING` verification (like drivers) rather than `ACTIVE`.
- Filter available jobs by geo radius and provider capability.

### V-06 (P1): Shared rides have broken booking/cancel transitions, missing UI cash-confirm, and passenger data exposure

**Evidence (`shared-rides.routes.ts`, `shared-rides.worker.ts`, driver `shared-rides.tsx`):**

1. **No `confirm-cash` button in driver app:**
   - Backend endpoint `POST /shared-rides/departures/:id/bookings/:bid/confirm-cash` exists (`:498–535`), but static grep across `apps/` and `packages/` finds **zero client callers**. Driver `shared-rides.tsx` only calls `/start`, `/complete`, and list endpoints.
   - Bookings remain `CONFIRMED` with `cashCollectedByDriver: false` even after driver collects cash — and rider app may continue treating them as unpaid/pending.

2. **Rider booking cancel (`DELETE /departures/:id/bookings/:bid`, `:456–475`) has state-corruption bugs:**
   - Only rejects `booking.status === 'CANCELLED'` — **allows cancelling `status === 'COMPLETED'`** (already paid/confirmed by driver).
   - Does not check `SharedRide` status or departure time — rider can cancel a booking after the ride departed or even after it completed.
   - Unconditionally updates ride with `data: { bookedSeats: { decrement: booking.seats }, status: 'PUBLISHED' }` (`:470`):
     - Overwrites `CANCELLED`, `COMPLETED`, `DEPARTED`, or `FULL` ride status back to **`PUBLISHED`** (resurrecting a cancelled ride as bookable!).
     - Two concurrent DELETE requests both read `booking.status !== 'CANCELLED'` outside the transaction and both decrement `bookedSeats` (double-decrement race, can push `bookedSeats` negative or inconsistent with active bookings).
   - Never refunds wallet for `WALLET` bookings (see M-01).

3. **`/complete` (`:558–575`) ignores current status and bookings:**
   - Any non-terminal *or even already terminal* ride (`CANCELLED`, `PUBLISHED` that never started) owned by the driver can be set to `COMPLETED` — no `ride.status === 'DEPARTED'` guard.
   - Does not update remaining `CONFIRMED` `SeatBooking` rows or settle fares.

4. **Passenger list IDOR (`GET /departures/:id/bookings`, `:477–496`):**
   - Checks ride ownership **only if `role === 'DRIVER'`**. Any authenticated `RIDER`, `MERCHANT`, or other user can fetch **all non-cancelled `SeatBooking` rows** for any departure ID — exposing other riders' `riderId`, seat counts, `amount`, payment method, and pickup/dropoff stop sequence. (Same `else`-fallthrough pattern as `GET /trips` in A-01.)

5. **Background worker cancels rides without touching bookings or notifying anyone (`shared-rides.worker.ts:128–155`):**
   - Threshold failure sets `SharedRide.status = 'CANCELLED'` (`THRESHOLD_NOT_MET`), and stale cleanup sets `CANCELLED` (`STALE`) — **confirmed `SeatBooking` rows are left `CONFIRMED`** on a cancelled ride. Riders' `GET /bookings/mine` shows an active confirmed seat on a dead departure.
   - Stale cleanup (`status: 'PUBLISHED'`, `departureAt < now`) only matches `PUBLISHED` — **`FULL` departures whose departure time passed without departure are never cleaned up** and stay `FULL` forever. (`GATHERING` mode handling also needs review so `GATHERING` rows don't linger in a separate non-PUBLISHED state.)

**Fix:**
- Add `SeatBooking.status` state machine (`PENDING_PAYMENT` / `CONFIRMED` → `PAID`/`COMPLETED` → `CANCELLED`) with CAS `updateMany` guards. Cancel booking only from non-completed, pre-departure statuses; never modify ride status except atomically recomputing `FULL` vs `PUBLISHED` when ride is still `PUBLISHED`/`FULL`.
- Wrap cancel in one transaction with conditional booking `updateMany` (`where: { id: bid, status: 'CONFIRMED' }`), check `count === 1` before decrementing seats with a non-negative guard (`bookedSeats: { gte: booking.seats }`), and only set `status` if current ride status is `FULL`/`PUBLISHED`.
- Add UI for per-booking cash confirm + bulk "Confirm all cash collected" in driver `shared-rides.tsx`, and guard `/complete` to `status === 'DEPARTED'` (or `PUBLISHED`/`FULL` with explicit force flag by dispatcher).
- Restrict `GET /departures/:id/bookings` to ride owner driver, rider's own bookings (`where.riderId = userId` for riders), or ADMIN/DISPATCHER.
- On worker cancellation: cancel linked `SeatBooking`s and emit `trip:status`/notification to every affected `riderId` and driver; include `FULL` (and handle `GATHERING` explicitly) in stale departure cleanup.

### V-07 (P1): Fleet / scooter vertical strands riders on insufficient balance and lacks real parking/payment completion guarantees

**Evidence (`fleet.routes.ts`):**
- Unlock (`:85–168`) requires wallet balance >= `UNLOCK_FEE_DZD`, debits wallet, sets vehicle `IN_USE`, creates `FleetRide(status: 'ACTIVE')`. Good atomic claim pattern on vehicle.
- End ride (`:235–302`) computes `minutes = ceil(elapsedMs / 60000)` and `fare = minutes * PER_MINUTE_DZD`, marks `FleetRide` `ENDED`, then attempts `wallet.updateMany({ where: { userId, balance: { gte: fare } }, data: { balance: { decrement: fare } } })`. If balance insufficient → throws `InsufficientBalanceError`, **rolls back entire transaction**, returns `402 INSUFFICIENT_BALANCE`.
  - Consequence: rider whose wallet runs low mid-ride **cannot end the ride at all** until they top up via the manual agent cash top-up flow and an **admin manually confirms** it (`topup` is PENDING until admin confirms). Rider is stranded physically holding a scooter they cannot return in-app; meter keeps running; vehicle stays `IN_USE` and off the map.
  - Stale worker (`stale-state.worker.ts:112–115`) only frees vehicles `IN_USE` with `rides: { none: { status: 'ACTIVE' } }` — since the `FleetRide` row remains `ACTIVE`, the reaper **never frees** a vehicle locked by an unpayable ride.
- End-ride has **no location/proximity check** verifying rider is near vehicle or in a parking zone when ending (parking zones are checked on **unlock** at `:114`, not on end — scooters can be "returned" anywhere, showing as `AVAILABLE` at stale coordinates where nobody finds them).
- Feature flag `fleet_sharing` checked on unlock/nearby, but `/fleet/rides/:id/end` and `/fleet/rides/active` — verify end works when admin disables flag mid-ride (end is not flag-gated, good for riders to exit).

**Fix:**
- Allow ending a ride **always** (physical asset must not be held hostage by wallet balance): transition `FleetRide → ENDED` and vehicle `AVAILABLE` (or `NEEDS_PARKING_REVIEW`), and put any unpaid balance into a ledger debt (`RIDER_RECEIVABLE` / negative wallet debt or pending payment), blocking future ride/scooter unlocks until debt settled rather than blocking trip end.
- Enforce parking-zone proximity at end (lenient grace with fee or flag review), and use fresh GPS coordinates at end to update vehicle `lat`/`lng` so `nearby` shows the actual parked location.
- Add admin fleet management UI for stuck rides / manually ending with reason (admin web currently only has parking-zone CRUD + fleet admin endpoints exist without a visible admin web fleet page — check sidebar registry: admin sidebar has 25 pages, no `fleet` page; admin must manage parking zones via API only).

---

## 8. REST API, Auth/RBAC, Webhooks & Contract Findings

### A-01 (P0): `GET /trips` leaks all trips (and rider phone numbers) to `MERCHANT` role and to drivers missing a `DriverProfile`

**Evidence:**
- `apps/backend/src/routes/trip.routes.ts:362–369` (PR #8; same bug on `master` at `:226–233`):
  ```ts
  const where: Record<string, unknown> = {};
  if (role === 'RIDER') { where.riderId = userId; }
  else if (role === 'DRIVER') {
    const driverProfile = await prisma.driverProfile.findUnique({ where: { userId } });
    if (driverProfile) where.driverId = driverProfile.id;
  }
  ```
- For `role === 'MERCHANT'` (a valid `UserRole` enum value in `schema.prisma`), neither branch sets a filter — `where` is `{}` (plus optional status filter) → returns **every rider's trips in the database** with `rider: { fullName, phone }` and driver info, 20 per page (`limit` is client-controlled via query string with no max cap!).
- For `role === 'DRIVER'` where the `User` row lacks a `DriverProfile` row (inconsistent seed/account state), `where.driverId` is left unset → returns **all trips** to that driver account.
- Also `GET /:id` (`trip.routes.ts:408–437`) correctly checks ownership (`isOwnerRider` requires `role === 'RIDER'`, `isAssignedDriver` for assigned driver, `isAdminOrDispatcher`) — so list and detail have **inconsistent authorization rules**: a merchant can list trip IDs/names/phones from `/trips` but gets 403 on `/trips/:id`.
- `limit` query param is not Zod-validated or capped: `limit=100000` (or `NaN` -> `parseInt` NaN causing Prisma validation error 500) — `page=0` or negative `page` produces negative `skip` -> Prisma throws unhandled error → 500.

**Fix:**
- Default-deny scoping in list endpoints: `ADMIN`/`DISPATCHER` → all; `RIDER` → `riderId`; `DRIVER` → if no `driverProfile`, return `{ trips: [], pagination: ... }` (or 403), else `driverId = driverProfile.id`; all other roles (including `MERCHANT`) → `403 FORBIDDEN` (or explicitly scoped merchant-related deliveries only).
- Validate `page` (int ≥ 1) and `limit` (int 1..100) via Zod on every list endpoint.

### A-02 (P1): Authorization scoping inconsistencies and IDOR patterns across list/detail endpoints

Patterns where role checks only apply to *some* roles and `else` exposes data (or vice versa):
- `GET /shared-rides/departures/:id/bookings` — non-driver roles can read all passengers' bookings (see V-06).
- `GET /negotiation/offers/:id` (`negotiation.routes.ts:113–145`) — handles rider vs admin vs "else driver", but for the `else` branch it does not check `user.role === 'DRIVER'` — any non-rider non-admin (e.g. `MERCHANT` role) falls into driver view and receives offer summary including **`floorAmount: Number(offer.floorAmount)`** without being an invited/eligible driver. Exposing `floorAmount` (minimum acceptable fare threshold) to all drivers undermines fare negotiation (drivers can simply bid above floor).

**Fix:** Use explicit role switch with `default: return 403`; for negotiation offers, only allow `DRIVER` with active verified profile to view offers actually offered/available to them, and omit `floorAmount` from driver-visible fields (drivers only see rider offered amount / own counter response — never rider reserve floor).

### A-03 (P1): Three parallel assignment APIs and overlapping admin prefixes with subtly different semantics

UberCole exposes overlapping endpoint families that clients use inconsistently:

| Purpose | Competing endpoints | Consumers / differences |
|---|---|---|
| Assign driver to trip | `POST /dispatch/trips/:tripId/assign` (`dispatch.routes.ts:399`, body `{ driverId }` accepting profile.id **or** user.id) vs `POST /dispatcher/assign` (`dispatcher.routes.ts:138`, body `{ tripId, driverProfileId }` profile.id only) vs `/trips/:id/sim-assign` (non-prod) | `/dispatch/.../assign` requires `driver.status === 'ONLINE'` and rejects `ON_TRIP`, refuses trips already `MATCHED` (`409 CANNOT_ASSIGN` — cannot reassign via this route), and error codes mix `DRIVER_UNAVAILABLE` (422 pre-check) vs `DRIVER_BUSY` (409 CAS failure). `/dispatcher/assign` similar body shape difference. |
| Reassign trip | `POST /dispatcher/reassign` (`dispatcher.routes.ts:225`, uses `reassignTripDriver` allowing `MATCHED`, `DRIVER_ARRIVING`, `ARRIVED`) | Only exposed under `/dispatcher/*`; `/dispatch/*` console callers that only know `/dispatch/trips/:id/assign` get 409 on a `MATCHED` trip instead of reassigning. Driver picker UI calls which one? Both exist — inconsistent semantics depending on which screen initiated action. |
| Cancel trip | `POST /trips/:id/cancel` (participant rules) vs `POST /dispatch/trips/:tripId/cancel` (dispatcher override) | Duplicate cancel paths with different pre-checks/messages and side effects. |
| Admin surface split | `/api/v1/admin/*`, `/api/v1/admin-ext/*` (feature flags, audit-logs), plus loyalty/settlement/analytics/trust routes mounted under `/api/v1/admin` | `/admin-ext/*` vs `/admin/*` split is historical and breaks REST discoverability; also `PUT /admin/settings` (`admin.routes.ts`) vs `PUT /admin-ext/feature-flags/:flag` store settings in different backends (`PlatformSetting` Postgres table vs Redis keys) — flags in Redis, settings in DB, with no cross-sync. |

**Fix:** Consolidate on one canonical dispatcher namespace (e.g. `/api/v1/dispatch/...`) with sub-resources:
- `POST /dispatch/trips/:id/assign` (for unassigned `REQUESTED`/`MATCHING` only)
- `POST /dispatch/trips/:id/reassign` (for assigned states `MATCHED`..`ARRIVED` with explicit previous-driver release semantics)
- `POST /dispatch/trips/:id/cancel`
Deprecate and remove `/dispatcher/assign` once dispatcher-web is migrated (or keep thin backwards-compatible wrappers delegating to one service function `assignTripByDispatcher` with identical validation/errors). Use Zod discriminated request schemas so `driverId` ID-type ambiguity (`userId` vs `driverProfileId`) is eliminated (`driverProfileId` everywhere, since route param is `tripId`).

### A-04 (P1/P2): OpenAPI `/docs` is exposed in production but documents almost nothing; error envelope split across two formats

- `index.ts:166–183` registers `@fastify/swagger` and `swaggerUi` at `/docs` unconditionally in all environments with `servers: [{ url: 'http://localhost:3001' }]`.
- Routes use manual `zod.safeParse(request.body)` inside handlers and **do not register Fastify `schema: { body, querystring, response }` JSON schemas** on routes. Therefore generated OpenAPI paths have **no request bodies, query params, response schemas, or security schemes** — `/docs` is misleading and cannot generate typed clients, while `packages/api` remains thin/unadopted (PR #6 branch had only `createApiClient` with no app migration).
- Error response shape is inconsistent across routes:
  - `AppError.toJSON()` returns `{ error: { code, message, details? } }` (nested object).
  - Most route handlers return `{ error: 'SOME_CODE', message: '...' }` (string error).
  - Validation errors return `{ error: 'VALIDATION_ERROR', details: ... }` or global handler `{ error: { code: 'VALIDATION_ERROR', ... } }`.
  - Clients cope with custom guards (`typeof err === 'string' ? ... : err.code`), but external integrators and web/mobile code paths diverge.

**Fix:**
- Either disable `/docs` in production or protect it behind VPN/admin auth and correct `servers` URL from env.
- Add a Zod-to-JSON-schema bridge (`zod-to-json-schema` or TypeBox schemas) so Zod schemas are the single source of truth for both `preValidation` validation and OpenAPI documentation, and standardize all error responses to one envelope `{ error: { code, message, details? } }` via a response serializer/error-handler helper.

### A-05 (P2): Public unauthenticated endpoints allow abuse / enumeration

Unauthenticated routes verified on PR #8 (excluding `authenticate` via route-local `auth` const in `notification.routes.ts`, which **is** properly protected):
- `GET /maps/geocode` and `POST /maps/route` (`maps.routes.ts`) — public proxy to Nominatim/Photon/OSRM geocoding and routing with only the global per-IP rate limit. Attackers can scrape/abuse your routing/geocoding quota or overload self-hosted OSRM.
- `GET /promotions/lookup/:code` (`promotion.routes.ts:91`) — public promo-code validity/discount oracle; anyone can brute-force promo codes (`SAVE10`, etc.) without authenticating.
- `GET /pricing/surge-zones` and `GET /admin-ext/feature-flags/public` — public operational config visibility (low risk, intentional for public client bootstrap if needed).
- Auth endpoints `/auth/login`, `/register`, `/forgot-password`, `/reset-password` are public (expected), but rely only on the shared 100/min global per-IP limiter rather than stricter credential-specific rate limits (e.g. 5–10 login attempts/min/IP+identifier). `/auth/forgot-password` and `/reset-password` — verify user enumeration responses (return uniform 200 regardless of account existence) as hardening.

**Fix:** Require `authenticate` on `/maps/geocode` and `/maps/route` (or issue short-lived map session tokens with tighter rate limits); require auth for promo lookup and rate-limit promo checks per user/IP; apply stricter auth-endpoint rate limits (login 10/min, forgot-password 5/min) while keying authenticated API traffic by `userId`.

---

## 9. Realtime / Socket.IO Contract Audit

I cross-checked all socket `.emit` and `.on` string event names across backend and all 5 apps on PR #8 (and spot-checked `master`).

### Event contract matrix

| Event | Backend emitter & target room(s) | Client listeners (PR #8) | Status / defect |
|---|---|---|---|
| `trip:offer` | `matching.worker.ts` → `user:{driverUserId}` | `driver-mobile` | OK (plus offer token via Redis) |
| `trip:accept` (client→server) | `socket.handlers.ts:422` (`acceptTripOffer` atomic CAS + Redis publish wake) | Driver store emits socket **and** REST `/accept` backup (`driver-store.ts:174–176`) | Both paths now share `acceptTripOffer` so they are idempotent — but firing both doubles HTTP/socket traffic per accept under 100/min limiter. Prefer REST as primary (returns authoritative result/409) and socket publish only as wake, or socket ack with timeout fallback. |
| `trip:decline` (client→server) | `socket.handlers.ts` (`trip:decline` handler) | Driver store emits on decline | Check: `declineOffer` clears local offer immediately; server worker receives decline pub/sub. OK. |
| `match:found` | matching worker / accept routes / dispatch assign → rider `user:` + trip rooms | `rider-mobile`, `driver-mobile` | OK |
| `match:failed` | matching timeout → rider `user:` (and trip) | `rider-mobile`, `dispatcher-web` | Fixed vs earlier audit (now listened by rider). |
| `trip:status` | `emitTripStatus` → `user:rider`, `user:driver`, `trip:{id}`, `role:DISPATCHER` | `rider-mobile`, `driver-mobile`, `dispatcher-web` | Improved on PR #8. Note: `emitTripStatus` looks up `trip.driver.userId` — after **reassignment**, `reassignTripDriver` emits `trip:status MATCHED` with new driver attached, and old driver must leave `trip:{id}` room (`socket.handlers.ts` emits to old driver? Verify reassign also emits to old driver's `user:` room so old driver's active screen clears even if they left trip room — user room is included via lookup of *new* driver only, so **old driver does NOT receive `trip:status` for that reassigned trip**!). See RT-02. |
| `driver:location` | `socket.on('driver:location')` → `role:DISPATCHER` and active trip `trip:{activeTrip.id}` | `dispatcher-web`, `rider-mobile` | OK in room delivery; rider tracking needs to be in `trip:{id}` room (`trip:join` emitted by rider — verify rider joins after match on reconnect, not just initial mount). |
| `rider:location` | `socket.on('rider:location')` → `trip:{activeTrip.id}` | `driver-mobile` | OK only if driver socket joined `trip:{id}` room (driver emits `trip:join` on active trip — verify on reconnect driver-store re-joins active room). |
| `driver:status` | socket + status emitters → `role:DISPATCHER` | `dispatcher-web` | Earlier ID mismatch (`userId` vs `profile.id`) — check `emitDriverStatus(driverId...)` callers pass `driver.userId` consistently; dispatch routes pass `driver.userId`, matching helper uses userId. Confirm UI compares against userId. |
| `trip:status` (client→server) | `socket.handlers.ts:537` restricted to `SOCKET_ALLOWED_TRIP_STATUSES = ['ARRIVED']` | Driver `active-trip.tsx` only calls it as fallback when REST `/arrive` returns **404** | Safe on PR #8 (only ARRIVED allowed, CAS checked). |
| `message:new` | `socket.handlers.ts` / `messaging.routes.ts` → `trip:{id}` | `rider-mobile`, `driver-mobile` | OK (both chat screens join rooms). |
| `notification:new` | `notification.service.ts` → `user:{userId}` | **NONE in any app** | **Dead event** — badges/lists never update in realtime. |
| `negotiation:response` | bridge → `user:{riderId}` | **NONE** (rider relies on 3s HTTP polling) | Dead live event; polling masks it (3s delay + wasted battery/network). |
| `negotiation:accepted` | bridge → `user:{riderId}` | **NONE** (rider relies on 3s polling) | Dead live event. |
| `negotiation:withdrawn` | bridge → `user:{riderId}` | **NONE** | Dead live event. |
| `negotiation:expired` | `negotiation.worker.ts:115` bridge → **`user:${event.riderId}`** | **`driver-mobile` listens; `rider-mobile` does NOT** | **Wrong room.** Event is emitted to the *rider* (who doesn't listen for it — rider reads status via polling anyway), while the *drivers* who hold open offers never receive it. Drivers' expired negotiation offers stay displayed until manual refresh or failed tap. |
| `negotiation:chosen` / `negotiation:offer` | bridge → `user:driverUserId` | `driver-mobile` | OK. |
| `dispatch:alert` | trip/communications routes → `role:DISPATCHER` | `dispatcher-web` | ADMIN users connected to dispatcher console: earlier audit noted ADMIN lacks `role:DISPATCHER` room membership; verify socket handshake joins `role:${role}` (so ADMIN only joins `role:ADMIN`, not `role:DISPATCHER`). If so, SOS alerts and `dispatch:alert` are missed by ADMIN in dispatcher console. Emit to both rooms or join admin sockets to dispatch alert room. |
| `trip:error` | socket handlers → emitting socket | `rider-mobile`, `driver-mobile` | Listened on PR #8 (fixed). Verify UI surfaces non-blocking toasts (don't silently swallow `OFFER_LOST`/`PIN` errors). |
| `driver:status:rejected` | socket → emitting socket | `driver-mobile` | OK (REST PATCH `/drivers/me` status change path — verify also emits on rejection). |

### RT-01 (P1): `negotiation:expired` sent to wrong room + 4 server events have zero listeners

- Evidence: `negotiation.worker.ts:115` emits `negotiation:expired` to `user:${event.riderId}`; `driver-mobile` is the only app listening for it (`driver-store.ts`). `notification:new` has no listener anywhere.
- **Fix:**
  - For `expired`, publish to bridge with target driver user IDs (or broadcast `negotiation:expired` to each driver who received the offer — worker knows fanout recipients — emitting to each `user:{driverUserId}`; do **not** send rider offer details to all drivers, only `{ offerId }` is fine to drivers who were offered it).
  - Add `socket.on('notification:new')` in a shared mobile notification hook to update bell badge/query cache and trigger local notification banner.
  - Either subscribe to `negotiation:response` / `negotiation:accepted` / `negotiation:withdrawn` on rider to invalidate the negotiation query immediately (replacing 3s polling with event-driven + slow fallback), or stop emitting unused socket traffic.

### RT-02 (P1): Reassignment notifications miss the old driver; separate-worker emits silently drop when `_io` is uninitialized

- **Reassignment old-driver socket leak (`reassignTripDriver` + `emitTripStatus`):**
  - `emitTripStatus` (`socket.handlers.ts:93–111`) looks up `trip.driver.userId` **after** reassignment commits — that's the **new** driver's `userId`. Rooms targeted are `user:newDriver`, `trip:{tripId}`, `role:DISPATCHER`.
  - If old driver joined `trip:{tripId}` earlier, they receive the `trip:status` broadcast unless removed — and `reassignTripDriver` in `trip-state-machine.ts` has no socket handle and never makes old driver socket leave room (`disconnect`/`trip:leave` only on client request). If old driver is not in trip room, `emitTripStatus` **never sends to `user:{oldDriverUserId}`** at all. Meanwhile `dispatcher.routes.ts` `reassign` only emits `emitDriverStatus(oldDriverUserId, 'ONLINE')` and `notifyUser` — and `notifyUser` persistent socket emit is `notification:new`, which **driver-mobile does not listen to**!
  - **Result:** Old driver may keep seeing the trip on their active-trip screen until next `/trips?status=active` poll and still receive driver-location/privacy room messages.
  - **Fix:** Have `reassignTripDriver` return `previousDriverUserId` (it already computes `previousDriver` — return its `userId`, currently returns `previousDriverUserId` internally in result? Earlier read showed `previousDriverUserId: previousDriver?.userId ?? null` yes) and explicitly:
    - emit `trip:status` with `{ status: 'CANCELLED_BY_SYSTEM' }`? Better a dedicated **`trip:reassigned` / `trip:removed`** event `{ tripId, reason: 'REASSIGNED' }` to `user:{previousDriverUserId}`, and force `io.in` sockets of old driver user to `leave(trip:${tripId})` via `io.to('user:...')` room management (join user sockets to trip room on assignment server-side or `io.socketsLeave` scoped by user map).

- **Separate worker mode `_io` null silent drop (`WORKERS_INLINE=false`):**
  - `emitTripStatus` and `emitDriverStatus` use module globals `_io` and `_prisma` (`socket.handlers.ts:55`, `:146`), which are **only assigned inside `setupSocketHandlers(io, prisma, redis)`** (`:211–213`).
  - `worker.ts` creates a `new SocketIOServer()` and passes it to `startMatchingWorker` directly, **never calls `setupSocketHandlers`** (nor any `bindEmitterSocket` init).
  - Therefore in `worker.ts` process, `_io` is `null`, and `emitTripStatus` returns immediately at line 90 (`if (!_io || !_prisma) return;`). `stale-state.worker.ts` calls `emitTripStatus` and `emitDriverStatus` (`stale-state.worker.ts:78,83,88`) — all silently do nothing in separate worker mode, even with `SOCKET_REDIS_ADAPTER=true`. And `worker.ts` starts `startNegotiationJobs` (jobs consumer) while `index.ts` keeps `startNegotiationBridge` — good — but docs `16-ride-state-flow-contract.md:195,231` still acknowledge separate-worker drops.
  - **Fix:** Extract `bindRealtimeServices(io: SocketIOServer, prisma: PrismaClient, redis?: Redis)` from `setupSocketHandlers` (which only sets `_io`, `_prisma` and optionally `initNotificationService` on API, not registers client handlers) and call it in `worker.ts` with the headless Redis-adapter Socket.IO server. Add unit test asserting `emitTripStatus` emits after `bindRealtimeServices` in worker context, and add integration test for `WORKERS_INLINE=false` or remove separate-worker mode until tested in compose (`docker-compose.prod.yml` has no worker service).

---

## 10. Frontend / Mobile / Web Findings

### F-01 (P1): Rider home hardcodes 9 vertical tiles without checking feature flags; tiles show services that reject requests with 403

- `apps/rider-mobile/src/app/(tabs)/home.tsx:49–64`: `SERVICE_TILES` is a static array of 9 tiles (`ride`, `scooter`, `food`, `grocery`, `courier`, `roadside`, `shared`, `negotiate`, `loyalty`) with `{ key, icon, labelKey, route, color }` — **no `flagKey` or city field**, and grid render at `:523` maps all of them directly.
- Backend `DEFAULT_FLAGS` sets `scooter` (`fleet_sharing`), `food` (`food_delivery`), `grocery` (`food_delivery`), `courier` (`courier_delivery`), `roadside` (`vehicle_services`), `shared` (`shared_rides`), and `negotiate` (`negotiable_pricing`) **all to `false` by default**.
- `wiki/MultiServiceUX.md` rule 6 explicitly specifies: *"City-scoped availability — tiles render per city/flag (we already have feature flags per vertical — reuse them as the tile gate)."* Not implemented.
- Also `GET /merchants` (`food.routes.ts:137–150`) does **not** check `food_delivery` flag — food screen lists merchants and only fails when placing the order (`POST /orders` checks `food_delivery` → `403 FEATURE_DISABLED`). Same UX whiplash on courier/roadside/shared screens that open fine then reject the final submit.

**Fix:**
- Fetch public flags from `GET /admin-ext/feature-flags/public` (already exists unauthenticated!) via React Query and filter/disable `SERVICE_TILES` with a `flagKey` per tile (and `cityId` availability from city service config), showing honest "Unavailable in your city" labels rather than dead-end forms.
- Add consistent server-side flag checks at **both** read/list and mutation boundaries (or document intentional read-before-flag and show disabled state UI up front).

### F-02 (P1): Ghost demo driver and simulator orchestrator polling in rider production home

- `apps/rider-mobile/src/app/(tabs)/home.tsx:99–126` (no `__DEV__` guard):
  ```ts
  const ORCH = process.env.EXPO_PUBLIC_ORCHESTRATOR_URL || 'http://localhost:8787';
  // useEffect polls `${ORCH}/status` every 4000ms
  // maps st.driver.pos into liveDrivers with id: 'demo-driver'
  ```
- On a physical phone or release build, `localhost:8787` is the phone itself (nothing listening) — wasted network request every 4s forever while home is mounted. If `EXPO_PUBLIC_ORCHESTRATOR_URL` points to an accessible orchestrator (or emulator with orchestrator running on host), rider map shows a **fake demo driver marker (`id: 'demo-driver'`)** mixed in with real UI — directly contradicting PR8's claim of removing fake/demo driver locations. And comment says *"REAL roaming driver, not static mock dots"* — a simulator position is still a simulated driver.
- `demo-control.tsx` screen also exists under `(tabs)` (hidden with `href: null` when not dev — check `href: __DEV__ ? ... : null` around lines 92–100: lines 93 & 100 show conditional demo-control tab config — good if dev-gated, but verify it is `__DEV__` gated).

**Fix:** Remove orchestrator `demo-driver` polling from `home.tsx` entirely. Real nearby drivers on the home map should come from an authenticated `GET /drivers/nearby` (or `/dispatch` public-safe nearby summary) endpoint filtered to online verified drivers. Keep simulator visualizations only inside a `__DEV__`-only screen.

### F-03 (P2): Wallet transaction rows render wrong/doubled signs (`+DZD -150`, `-DZD -100`)

**Evidence:**
- `apps/rider-mobile/src/app/(tabs)/wallet.tsx:86–88`:
  `isCharge(type)` returns true **only** for `'TRIP_PAYMENT'` and `'WITHDRAWAL'`.
- Render at `:338–341`:
  ```tsx
  {charge ? '-' : '+'}
  {fmtMoney(tx.amount, locale)}
  ```
- `fmtMoney` calls `formatCurrency(n, locale)` (`packages/shared/src/i18n.ts:1762–1766`), which formats signed `value` directly (`DZD -150` / `150 DA` with `-` for negative numbers).
- Combined with mixed backend `WalletTransaction.amount` signs (M-03):
  - `FLEET_RIDE` (`amount: -fare`) and `FLEET_UNLOCK` (`amount: -fee`) → `isCharge` false → renders **`+DZD -150`** in **green** (looks like money gained, with `+` and `-` signs).
  - `TIP_SENT` (`amount: +amount`, not in `isCharge`) → renders **`+DZD 100`** in green — rider sees tip they *paid out* displayed as a positive credit!
  - `WITHDRAWAL` (`amount: -amount`, `isCharge` true) → renders **`-DZD -100`** (double negative).
  - `MERCHANT_EARNING`/`COURIER_EARNING` in shared wallet history — icons default to generic and classification by string list misses new types.

**Fix:**
- Standardize backend `amount` to signed balance delta (M-03), then in UI format `Math.abs(tx.amount)` with sign derived solely from `tx.amount >= 0` (or explicit direction field from API), and extend icon/label map for `FLEET_RIDE`, `FLEET_UNLOCK`, `TIP_SENT`, `MERCHANT_EARNING`, `COURIER_EARNING`. Add a component unit test with sample transactions of every `type`.

### F-04 (P0): KYC document upload stores phone-local `file://` URIs that admin can never view; driver UI and backend KYC enums diverge

- Backend `POST /verification/upload` (`verification.routes.ts:39–48`) accepts **only JSON** `{ type, fileUrl: z.string().url(), expiryDate? }` — **no binary/multipart upload endpoint**. `file://` URIs pass `z.string().url()` (`new URL('file:///...')` succeeds).
- Driver app `documents.tsx:11–15` comment explicitly admits:
  *"the backend upload endpoint takes JSON with a `fileUrl` (there is no binary document-upload endpoint), so the picked image's URI is submitted as the file reference."*
  On Android the picked URI is like `file:///data/user/0/com.ubercole.../cache/ImagePicker/...jpg` (local private app sandbox) — **stored in production Postgres `DriverDocument.fileUrl`**.
- Admin verification UI opens `<img>`/link pointing to that `fileUrl` — browsers block `file://` on remote pages and no other machine can access the driver's phone filesystem anyway. **Admins cannot view driver licenses/insurance photos.** KYC approval/rejection is therefore blind guesswork.
- Also `DocumentType` Prisma enum includes `INTERCITY_PERMIT` (`schema.prisma:55` on master / similar on PR #8) and `driver-mobile/documents.tsx` has `DOC_LABEL['INTERCITY_PERMIT']` and `INTERCITY_PERMIT` labels at `:69`, but `UPLOAD_TYPES` array at `:71–78` and backend `verification.routes.ts:40` Zod enum both **omit `INTERCITY_PERMIT`** — so intercity permit documents cannot be uploaded at all (needed for VAN/MINIBUS inter-wilaya transport per ADR-0018).
- Merchant KYC: `MerchantDocument` model exists in schema and `admin` verification mentions merchant KYC (`schema.prisma` comment), but merchant mobile has no document upload screen and `POST /merchants` auto-activates merchants without docs (V-01). Admin verification drawer — verify it handles merchant documents if endpoint exists (`verification.routes.ts` only queries `driverProfile` — merchant document review endpoints absent from `verification.routes.ts`).

**Fix:**
- Implement real multipart upload on backend (`POST /verification/upload` multipart via `@fastify/multipart`, file type/size validation — JPEG/PNG/PDF, max 10MB, magic-byte sniffing, virus/malware scan or content-disposition attachment serving) stored in private S3/MinIO bucket (or persistent volume + authenticated file-serving proxy), returning a short-lived **signed URL** or authenticated `/files/:id` endpoint — never raw public permanent URLs for sensitive PII IDs.
- Support `INTERCITY_PERMIT` in backend Zod enum and driver `UPLOAD_TYPES` (and require it for `VAN`/`MINIBUS` intercity vehicle types).
- Add merchant KYC upload + admin review endpoints before enabling merchant auto-activation removal.

### F-05 (P2): Admin web session guard redirects to `/forbidden` on transient network failures and uses 7-day cookie for 15-minute JWT

- `apps/admin-web/src/lib/api-client.ts` / `use-auth.ts`:
  - JWT `accessToken` signed with `expiresIn: '15m'` (`index.ts:155`), while login sets `document.cookie = access_token=...; max-age=${60*60*24*7}` (**7 days**).
  - Middleware (`middleware.ts`) checks cookie presence for 7 days, then dashboard layout calls `useServerAuthGuard` (`sidebar.tsx:74–101`).
  - `hydrate()` (`use-auth.ts:73–90`) returns `null` for **any** `api.get('/api/v1/auth/me')` failure (network timeout, 500, offline) as well as non-admin user.
  - In `useServerAuthGuard`: `if (!cancelled && verifiedUser?.role !== 'ADMIN') { await logout(); router.replace('/forbidden'); }` — when `hydrate()` returns `null`, `verifiedUser?.role` is `undefined`, so a valid admin having a momentary network hiccup gets **logged out (local tokens wiped) and redirected to `/forbidden`** instead of `/login` or a retry state. (Note: `api-client` already tries 401 refresh, so only non-401 failures reach here.)
- Dispatcher-web `RootLayout` renders `<DispatcherNav />` globally including on `/login` page unless `DispatcherNav` internally hides itself — check `dispatcher-nav.tsx` handles `/login` pathname cleanly (it links `/` which is valid). Also `admin-web` `/forbidden` is excluded from middleware so after logout it renders without auth — fine.

**Fix:** Distinguish `null` (unauthenticated → `/login`) from non-admin role (`/forbidden`) and network error (`ApiError.status === 0` → show retry screen without clearing tokens). Shorten cookie `max-age` to match refresh strategy (or set short session cookie / rely on client localStorage guard cleanly).

### F-06 (P1/P2): Remaining unfinished/stub UI features and dead imports indicating unwired logic

Concrete stubbed/placeholder items verified in source on PR #8:
- Rider `safety.tsx:74` — **Trusted contacts**: `label: 'Trusted contacts', sub: 'Coming soon', onPress: () => setNote('Trusted contacts are coming soon')` (file header comment: *"Trusted contacts is a placeholder (no backend support yet)"*). Safety/SOS vertical advertises safety features without backend trusted-contact model/alerting.
- Rider `settings.tsx:7,100` — settings rows show `${item.label} is coming soon` note for unwired items (check which items still hit that branch — edit-profile was wired, others like privacy/delete-account may still show "coming soon"; account deletion required by Google Play/App Store policies!). Verify and implement self-service account deletion (`User.status = DELETED`, token revocation) before store submission.
- Rider `chat-support.tsx:255` — support chat attachments button shows `'Attachments are coming soon'`.
- Rider `trip-tracking.tsx:105` (master line; on PR #8 check remaining simulated ETA constants) — master had `DRIVER_ETA_BASE_SEC = 300; // simulated driver ETA while heading to pickup`; PR #8 still has monotonic/guard complexity. Any simulated ETA constant must never be shown as real arrival time when routing ETA fails — label honestly ("ETA unavailable") or use OSRM route duration.
- Dead imports caught by PR #8 lint in `trip-store.ts` (`mapServerTripStatus`, `STATUS_RANK` imported but unused — store uses separate duplicate `SERVER_TO_STORE` map). Having **two** status-mapping maps (`trip-status.ts` and `trip-store.ts` `SERVER_TO_STORE`) is drift risk — keep one canonical mapper and import it in store.

---

## 11. Production Infrastructure, Docker, Security & Tooling Findings

### S-01 (P1, deploy-breaking): Caddy `handle_path` strips `/api` and `/socket.io` prefixes — same-origin proxy is broken

**Evidence (`infrastructure/Caddyfile`):**
- `admin.ubercole.com` block (`:40–45`) and `dispatch.ubercole.com` block (`:67–73`) use:
  ```caddyfile
  handle_path /api/* {
      reverse_proxy backend:3001
  }
  handle_path /socket.io/* {
      reverse_proxy backend:3002
  }
  ```
- In Caddy v2, **`handle_path` strips the matched path prefix** (`/api` and `/socket.io`) before proxying (it is shorthand for `handle` + `uri strip_prefix`).
- Result:
  - Browser calls `/api/v1/auth/login` → backend receives `/v1/auth/login` → **404** (backend mounts routes under `/api/v1/...`).
  - Socket.IO client connects with path `/socket.io` → Caddy strips `/socket.io`, backend receives `/` (or `/?EIO=4`) on port 3002 where Socket.IO expects `/socket.io/` → handshake fails / 404.
- Comments at `:39` explicitly describe `NEXT_PUBLIC_API_URL` left empty to "use the same-origin `/api` proxy" — so the documented zero-config default is broken.

**Fix:**
Replace `handle_path` with `handle` (which preserves full URI):
```caddyfile
handle /api/* {
    reverse_proxy backend:3001
}
handle /socket.io/* {
    reverse_proxy backend:3002
}
```
And validate with `caddy validate` plus an integration check `curl -fsS https://admin.example.com/api/v1/health` and Socket.IO polling handshake through the proxy.

### S-02 (P1): Dispatcher web port mismatch (3010 app vs 3003 Caddy/compose) + missing web Dockerfiles + runtime `NEXT_PUBLIC_*` mistake

- `apps/dispatcher-web/package.json:9`: `"start": "next start -p 3010"` — process listens on **3010** by default.
- `infrastructure/docker-compose.prod.yml:118`: maps host/container `"3003:3003"` (nothing mapped to 3010), and `environment` block has **no `PORT: 3010` / `PORT: 3003` override**.
- `infrastructure/Caddyfile:70`: `reverse_proxy dispatcher-web:3003`.
- Result: even with an image built from `npm start`, Next listens on container `3010`, Caddy connects to `3003` → **502 Bad Gateway / connection refused**, and host port `3003` forwards to container `3003` where nothing listens.
- **No Dockerfiles exist** for `admin-web` or `dispatcher-web` (`git ls-files | grep -i dockerfile` returns only `apps/backend/Dockerfile`), yet `docker-compose.prod.yml` pulls prebuilt `ubercole/admin-web:${IMAGE_TAG}` and `ubercole/dispatcher-web:${IMAGE_TAG}` with **no `build:` section** and no documented external build pipeline in `.github/workflows` (CI never builds Docker images!). Fresh Oracle bootstrap (`infrastructure/oracle/bootstrap.sh` → `ubercole.service` → `docker-compose.prod.yml -f docker-compose.oci.yml up -d`) cannot build those missing web images locally from the repo.
- `docker-compose.prod.yml` comments acknowledge `NEXT_PUBLIC_*` is baked at build time, yet still inject `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_SOCKET_URL` via **runtime `environment:`** on prebuilt images (`:91–98`, `:109–116`). Next.js inlines `NEXT_PUBLIC_*` at `next build`, so changing these at runtime has **no effect** on browser bundles. Also `api-client.ts` fallback when `NEXT_PUBLIC_API_URL` is empty is `window.location.origin` (good with Caddy proxy — once `handle_path` bug is fixed).
- Neither web `next.config.js` sets `output: 'standalone'`, which a proper multi-stage Next Docker image should use for small runtime images.

**Fix:**
- Add root-context `apps/admin-web/Dockerfile` and `apps/dispatcher-web/Dockerfile` with multi-stage `npm ci` + `npx prisma generate` (if workspace needs) + `npm run build -w ...`, `output: 'standalone'`, and `CMD ["node", "server.js"]` on a single consistent port (`3000` or `3010` — use `PORT` env consistently).
- Add `build:` sections in `docker-compose.prod.yml` (or a separate compose override for build-from-source on Oracle ARM64) and add a GitHub Actions workflow that builds and pushes multi-arch (`linux/amd64,linux/arm64`) images to GHCR on tag.
- Set `ARG NEXT_PUBLIC_API_URL` / `ARG NEXT_PUBLIC_SOCKET_URL` at **build time** (Dockerfile `ARG` + `ENV` before `next build`), not runtime container env.
- Unify dispatcher port everywhere (`3010` in package.json → make container `PORT=3010`, compose `"127.0.0.1:3010:3010"` or no host publish, and Caddy `dispatcher-web:3010`).

### S-03 (P1 security): Compose publishes backend and admin/dispatcher ports publicly, bypassing TLS and VPN allowlists

- `docker-compose.prod.yml`:
  - backend: `ports: ["3001:3001", "3002:3002"]`
  - admin-web: `ports: ["3000:3000"]`
  - dispatcher-web: `ports: ["3003:3003"]`
- Docker `ports` binds `0.0.0.0` by default, publishing directly to the internet (bypassing Docker's UFW rules in many setups because Docker writes iptables chains directly).
- Consequences:
  - Anyone can hit `http://VPS_IP:3001/api/v1/...` and `:3002` over **unencrypted HTTP** bypassing Caddy TLS/HTTPS redirects and security headers. Socket.IO `cors: { origin: '*' }` on `httpServer` (`index.ts:273–278`) allows cross-origin connections from any site directly to port 3002.
  - Anyone can open `http://VPS_IP:3000` (admin Next app) and `:3003` directly, bypassing Caddy's WireGuard VPN `remote_ip` allowlist ("VPN only" claim defeated at network layer). Backend JWT still protects APIs (so not an unauthenticated admin data breach by itself), but the private-console network perimeter control is void and brute-force/phishing attack surface is exposed.
- Oracle `bootstrap.sh` UFW rules only open `80/tcp`, `443/tcp`, `51820/udp` — because Docker bypasses UFW via `DOCKER-USER`/NAT chains, published ports can still be reachable unless Oracle's cloud VCN Security List blocks non-80/443 ingress (VCN Security List is an external layer that *does* block them if only 80/443 open — but on any other VPS or if VCN rules are broadened, ports are exposed; `0.0.0.0` binding remains unsafe practice).

**Fix:** Bind internal host ports to loopback only if needed for debugging (`"127.0.0.1:3001:3001"`), or remove `ports:` entirely and rely solely on Caddy reverse-proxying container service names over the internal Docker network (best option). Keep Socket.IO `origin` restricted to configured `CORS_ORIGIN` instead of `'*'`.

### S-04 (P1): Backend Dockerfile builds without workspace packages (currently fine, fragile) and lacks production lockdown — plus `migrate deploy` in CMD

- `apps/backend/Dockerfile` Stage 1 copies only backend `package.json`, `prisma`, `src`, root `tsconfig.json`, and stubs `expo/tsconfig.base.json` because root `tsconfig.json` extends `expo/tsconfig.base` (`Dockerfile:36–41`). This works today only because `apps/backend` has **no `@ubercole/*` runtime dependencies and zero `@ubercole/` imports in backend src** (verified — good). Add a CI check (or Dockerfile comment guard) that fails clearly if backend later imports `@ubercole/shared` (which is expected eventually, e.g. shared `TripStatus`/state machine — right now backend and `packages/shared` **duplicate** `VALID_TRIP_TRANSITIONS` in two files: `apps/backend/src/services/trip-state-machine.ts` and `packages/shared/src/trip-state-machine.ts`).
  - **Drift risk:** `VALID_TRIP_TRANSITIONS` is duplicated in backend service and `packages/shared` (and `packages/shared` version imports `TripStatus` from `@ubercole/types`). If one is updated and the other forgotten, clients and server disagree on legal transitions. Single-source it in `packages/shared` and have backend import it (updating backend Dockerfile to `COPY packages` and build workspace deps).
- Also `apps/backend/Dockerfile` Stage 2 copies the full builder `node_modules` (including devDependencies — large attack surface/image size) and runs `prisma migrate deploy` in every container's `CMD` (see T-04 crash-loop risk). Move migrations out of `CMD` and use `npm prune --omit=dev` in a dedicated runner dependency stage.

### S-05 (P0 on master / fixed on PR #8): Master JWT fallback secret has no production guard (fixed on PR #8)

- On `master` (`index.ts:72`): `JWT_SECRET = process.env.JWT_SECRET || 'ubercole-dev-jwt-secret-change-me'` with **no check** refusing defaults in production (and same for `JWT_REFRESH_SECRET`). Any environment running `master` with a missing/misnamed env var silently boots with public hardcoded secrets from GitHub → anyone can forge an `ADMIN` JWT (`fastify.jwt.sign({ userId: '...', role: 'ADMIN' })`).
- On PR #8 this prod guard **exists** (`index.ts:84–89`), so merging PR #8 fixes it — just verify `JWT_REFRESH_SECRET` is also guarded (line 84 check checks `JWT_SECRET` — check line 80–90 whether refresh secret is also checked; add explicit check for both and minimum entropy length ≥ 32 bytes).

### S-06 (P2): `npm ci` Prisma postinstall skipped on npm 11 + Node engine mismatch

- npm `11.19.0` skipped Prisma `postinstall` unless scripts approved (new npm security policy), producing `@prisma/client did not initialize yet` on master tests until `npm run db:generate -w @ubercole/backend` was run.
- Add `postinstall` root script `"prisma:generate"` or document `npm run db:generate` immediately after `npm ci` in README/CLAUDE (there is **no root `README.md`** in repo — `cat README.md` returned nothing; onboarding docs are `CLAUDE.md` and `wiki/`). Also align root `engines.node` to `>=22` (CI uses 22, `@mapbox/jsonlint-lines-primitives` requires >=22, Docker uses `node:22-alpine`, but `package.json` says `>=20.0.0`).

### S-07 (P1 DX/Build): Clean-checkout Expo Metro cache path fails with `ENOENT` on first bundle

- All three mobile apps set custom per-app file-map dirs in `metro.config.js` (e.g. `rider-mobile/metro.config.js:34`: `config.fileMapCacheDirectory = path.join(projectRoot, '.metro-file-map');` plus `FileStore` `.metro-cache`). `.metro-file-map` and `.metro-cache` are gitignored and **do not exist on a fresh clone**.
- Metro's `DiskCacheManager` tries `writeFileSync` into `.metro-file-map/metro-file-map-<hash>` **without ensuring the directory exists**, throwing `ENOENT` and failing `expo export` (and initial `expo start` cache snapshot persist). Reproduced on all 3 apps; creating `.metro-file-map` manually made all 3 `expo export --platform web` exit `0`.
- This explains intermittent "works after running once / fails on clean checkout or CI EAS build" Metro crashes in a monorepo where PR #4 introduced per-app cache dirs.

**Fix:** Either remove `config.fileMapCacheDirectory` override and rely on a **unique `cacheVersion` per app + unique project root in Metro's default cache key** (Metro hashes `cacheVersion` into default cache filename when `fileMapCacheDirectory` not forced, avoiding shared tmpdir collisions), or ensure directory creation in `metro.config.js` before exporting config:
```js
const fs = require('fs');
const cacheDir = path.join(projectRoot, '.metro-file-map');
fs.mkdirSync(cacheDir, { recursive: true });
config.fileMapCacheDirectory = cacheDir;
```
Do the same for `cacheStores` root (`fs.mkdirSync(..., { recursive: true })` for `.metro-cache`). Test on a clean clone / fresh CI job.

### S-08 (P2): Codebase hygiene — large binary assets and reference archives inside repo/PR diff

- PR #8 touches **934 files** with **+215,921 additions** (mostly not TypeScript — `splashes tempaltes/*.png`, `docs/integration/sources/**` including a whole external `motodelivery/genetic-simulation` repo that breaks repo-wide ESLint).
- Keeping large binary mockups and third-party simulation source trees inside the application repo bloats git clones, confuses ESLint/TS root `tsc --noEmit` (remember root `tsconfig.json` includes non-app files and caused root typecheck failures on master), and creates noise in PR reviews.

**Fix:** Add `docs/**` (or at least `docs/integration/sources/**`) and generated/template asset folders to `.eslintrc` `ignorePatterns` and root `tsconfig.json` `exclude`; move raw research archives/large splash PNG libraries to Git LFS or a separate design-assets repo/release artifact.

---

## 12. Complete Prioritized Findings Register (Quick Reference)

| ID | Severity | Branch | Short title | Primary fix owner area |
|---|---|---|---|---|
| B-01 / T-03 | P0 | Repo/`master` | Default `master` 64 commits behind; non-atomic `/complete`, raw bulk cancel, unguarded non-prod sim routes | Release/Git |
| T-04 | P0 | PR #8 | `state_flow_invariants` migration aborts on duplicate active trips; Docker CMD auto-runs migrate → API boot crash loop | DevOps + Backend |
| A-01 | P0 | Both | `GET /trips` returns all trips (with phone numbers) to `MERCHANT` and to `DRIVER` without profile; uncapped `limit` | Backend |
| T-02 | P0 | PR #8 | Wallet trip completion rolls back to `IN_PROGRESS` on insufficient funds; no payment-method switch; `PAYMENT_ALREADY_PROCESSED` also blocks | Backend + Driver UI |
| T-01 | P0 | PR #8 | `ARRIVED` has no rider/driver exit and no no-show flow → rider+driver locked up to 24h; `DRIVER_ARRIVING` never used | Backend + Specs |
| M-05 | P0 | Both (code on PR #8) | Push tokens registered are fake `dev-...` IDs; backend uses legacy FCM `/fcm/send`; no invalid-token pruning; `notification:new` unlistened | Mobile + Backend |
| F-04 | P0 | PR #8 | KYC document `fileUrl` is phone-local `file://` URI; admin can't view IDs; `INTERCITY_PERMIT` omitted; merchant KYC auto-bypassed | Full-stack |
| M-02 | P0 | PR #8 | Delivery `DELIVERED` commits before settlement; hardcoded `SETTLED` reply; no retry path; COD posts against `PLATFORM_FLOAT` instead of cash clearing | Backend / Payments |
| M-01 | P0 (latent) | PR #8 | `WALLET` accepted for Delivery & SharedRide but never debited; `confirm-cash` only handles `CASH` | Backend |
| S-01 | P0/P1 | PR #8 | Caddy `handle_path /api/*` and `/socket.io/*` strip prefixes → 404 on same-origin proxy | DevOps |
| B-03 / V-* | P1 | Repo | Root `test`/`build`/`db:migrate` exit 0 as no-op placeholders | Repo tooling |
| V-06 | P1 | PR #8 | Shared rides: no driver `confirm-cash` UI, booking cancel resurrects rides & races `bookedSeats`, unguarded `/complete`, passenger list IDOR, worker leaves bookings `CONFIRMED` | Full-stack |
| V-01 | P1 | PR #8 | Food orders auto-`CONFIRMED` + courier-visible delivery before merchant accepts/ready; merchant auto-`ACTIVE` without KYC | Backend |
| V-05 | P1 | PR #8 | Car services: no money settlement, no cancel/`EN_ROUTE`/`ON_SITE` states, no reaper sweep, UI hardcodes `ROADSIDE` type | Full-stack |
| V-03 / V-04 | P1 | PR #8 | Delivery: no courier release/cancel, sender can't cancel after `ASSIGNED`, stale reaper strands `MerchantOrder`, assign ignores suspension/ON_TRIP status & geo distance | Backend |
| T-05 | P1 | PR #8 | `SCHEDULED` blocks immediate rides via unique index & active check; rehydrates as `'searching'`; missed scheduled jobs reaped as stale | Backend + Rider UI |
| RT-01 / RT-02 | P1 | PR #8 | `negotiation:expired` wrong room; `notification:new` & negotiation events unlistened; reassignment misses old driver; separate-worker `_io` null drops emits | Backend realtime + Mobile |
| S-02 | P1 | PR #8 | Dispatcher 3010 vs 3003 mismatch, missing web Dockerfiles, `NEXT_PUBLIC_*` set at runtime | DevOps |
| S-03 | P1 | PR #8 | Prod compose publishes ports 3000–3003 on all interfaces bypassing Caddy TLS/VPN | DevOps |
| S-07 | P1 | PR #8 | `.metro-file-map` ENOENT on clean checkout Expo bundling | Mobile tooling |
| B-02 | P1 | Repo vs VPS | VPS systemd `ubercole-api` + ports 8443–8446 drift from repo compose/systemd/Caddy 80/443 | DevOps |
| T-07 / A-05 | P1 | PR #8 | Global 100/min per-IP limiter + polling + CGNAT causes random 429s on ride actions; weak auth-specific rate limits | Backend |
| V-02 / V-07 | P1 | PR #8 | Grocery slot lifetime capacity & past-slot dates; scooter end ride blocked by 402 wallet balance leaving scooter locked | Backend |
| A-03 | P1 | PR #8 | 3 overlapping assignment endpoints (`/dispatch/...`, `/dispatcher/...`, sim) with different bodies/states/errors | Backend API design |
| F-01 / F-02 | P1/P2 | PR #8 | Home 9 tiles ignore feature flags (all vertical flags default `false`); `demo-driver` simulator marker polled from localhost:8787 in prod | Mobile |
| M-03 / M-04 | P1/P2 | PR #8 | Cancellation fee service & flag completely unwired; wallet `amount` sign conventions mixed; rider loyalty cashback never paid | Backend |
| CI / S-06 / S-08 | P1/P2 | Both | CI non-blocking lint/audit and no frontend/mobile builds/typechecks; npm 11 Prisma postinstall skip; root `tsc` scope; 116 audit vulns | DevOps |
| F-03 / F-05 / F-06 / A-04 | P2 | PR #8 | Wallet tx `+DZD -150` / green `TIP_SENT`; admin `/forbidden` on network blip + 7d cookie; trusted contacts / attachments coming soon; OpenAPI `/docs` empty schema & prod exposed | Frontend / Backend |

---

## 13. Phased Remediation Plan & Concrete Runbooks

### Phase 0 — Emergency containment (do today, 0–4 hours)

1. **Switch the repo back to Private** (it was made public for this audit). Rotate any non-example secrets if you suspect real credentials ever appeared in commits or `.env` files; note `.env.example` files are templates (normal), verify no `.env` is tracked (`git ls-files | grep -E '(^|/)\.env$'`).
2. **Freeze `master` deploys.** Decide explicitly that the release candidate is **PR #8 (`consolidation/2026-12-15`)**, *not* `master` — but do **not** deploy PR #8 straight into production before DB reconciliation (T-04).
3. **Do not merge PR #2, PR #6, or PR #7 branches.** Merge order plan:
   - Fix the Phase 1 P0 code issues (or a minimal emergency patch set) on `consolidation/2026-12-15` and push.
   - Cherry-pick `wiki/audits/2026-12-23-mobile-live-audit.md` from PR #7 (`git checkout 511a5cd -- wiki/audits/2026-12-23-mobile-live-audit.md`) for audit trail completeness, then close PR #7 as superseded.
   - Merge **PR #8** (squash-merge if you want a clean `master` history and a clean tag; GitHub will mark PR #6 merged/closed automatically if merge commit, or close PR #6 manually if squashed). Close PR #2 manually with a comment explaining supersession.
   - Tag release `v0.2.0` on updated `master` and set branch protection on `master` (require PR + blocking typecheck/build/test CI).

### Phase 1 — Database reconciliation & safe migration runbook (P0, before `prisma migrate deploy`)

> Run on a **staging copy of the production database first**. Inspect rows manually before cancelling anything a real passenger is actively riding.

```sql
-- 1. Inspect duplicate non-terminal trips per rider (run read-only first)
SELECT "riderId", COUNT(*) AS n
FROM "Trip"
WHERE status IN ('REQUESTED','MATCHING','SCHEDULED','MATCHED','DRIVER_ARRIVING','ARRIVED','IN_PROGRESS')
GROUP BY "riderId" HAVING COUNT(*) > 1;

-- 2. Inspect duplicate assigned active trips per driver
SELECT "driverId", COUNT(*) AS n
FROM "Trip"
WHERE "driverId" IS NOT NULL
  AND status IN ('MATCHED','DRIVER_ARRIVING','ARRIVED','IN_PROGRESS')
GROUP BY "driverId" HAVING COUNT(*) > 1;

-- 3. Inspect duplicate ratings & open SOS (also checked by migration)
SELECT "tripId", "fromUserId", COUNT(*) FROM "Rating" GROUP BY 1,2 HAVING COUNT(*) > 1;
SELECT "userId", COALESCE("tripId", ''), COUNT(*) FROM "SOSEvent" WHERE status = 'OPEN' GROUP BY 1,2 HAVING COUNT(*) > 1;
```

Then write a **script** (TypeScript using Prisma so business rules and socket notifications run consistently — better than blind SQL) `scripts/pre-deploy-reconcile.ts` that:
1. Lists all non-terminal trips grouped by rider and driver. For each rider with multiple **non-SCHEDULED** active trips, keep the trip furthest along in FSM rank (and if tied, most recently updated) and cancel the others via a `CANCELLED_BY_SYSTEM` update with `cancelReason = 'PRE_MIGRATION_DUPLICATE'` and `cancelledAt = now()` (do this before `transitionTrip` exists if `TripEvent` table isn't created yet — use raw guarded Prisma `updateMany` on status + write audit log to `AuditLog`, not `TripEvent`).
2. Separately handles `SCHEDULED` duplicates (until you remove `SCHEDULED` from the index, keep at most one or cancel duplicate scheduled rows — better: **fix the migration itself before first deploy** to exclude `SCHEDULED` from `Trip_one_active_rider_idx` and drop the `SCHEDULED` check from the pre-check block, since you control unreleased migration `20261225000000_state_flow_invariants` and haven't shipped it to all envs yet!). **Editing an unmerged/unapplied migration is safe and cleaner** than coding workarounds around an over-broad index.
3. Releases `DriverProfile.status` from `ON_TRIP` to `ONLINE` for drivers who no longer have any trip in `MATCHED, DRIVER_ARRIVING, ARRIVED, IN_PROGRESS` (using `updateMany` with `status: 'ON_TRIP'` guard).
4. Deduplicates `Rating` (keep earliest) and `SOSEvent` (keep most recent OPEN, resolve others with reason) only after human review.
5. Clears stale Redis keys after DB cleanup: remove demand entries for cancelled trip IDs (`ZREM` surge demand keys) and rebuild `drivers:locations` GEO from DB `ONLINE` drivers with known coordinates (script using `geoadd`), rather than `FLUSHALL` (which would wipe sessions/feature flags).
6. Run `npx prisma migrate deploy` as a **one-off job** (`docker compose ... run --rm backend npx prisma migrate deploy` from repo with a step that only runs `migrate deploy` and exits — override the Dockerfile CMD) and verify `SELECT migration_name, finished_at, rolled_back_at FROM "_prisma_migrations"` has zero failed rows, **then** start the backend containers.

**Code change:** Remove `npx prisma migrate deploy &&` from `apps/backend/Dockerfile` `CMD` (`CMD ["node", "dist/index.js"]`) and run migrations explicitly in your deploy script (`infrastructure/oracle/stack.sh` or CI release job) *before* `up -d --no-deps backend`. Change `restart: unless-stopped` behavior for failed migration jobs by running them synchronously with `set -e`.

### Phase 2 — Week 1: Stop uncompleted rides and money corruption (P0 fixes)

Target backend + minimal UI changes with integration tests (against ephemeral Postgres + Redis in CI service containers):

1. **Payment & completion policy (T-02, M-01, M-02, A-01):**
   - Add `Payment.status` handling allowing `COMPLETED` trip with `PENDING` wallet obligation OR explicit `POST /payments/:tripId/payment-method` switch (prefer both: complete trip first + allow rider to pay cash or wallet retry).
   - Make `/complete` idempotently succeed if a valid `PENDING`/`SUCCESS` payment already exists.
   - Add `POST /payments/:tripId/retry` (rider, wallet top-up then pay) and return `INSUFFICIENT_WALLET_BALANCE` structured message to rider app with a wallet top-up deep link.
   - Reject `WALLET` on Delivery & SeatBooking schemas until wallet-charge paths exist (or implement atomic wallet hold+charge now).
   - Fix `GET /trips` role default-deny scoping, Zod `page`/`limit` bounds, and add RBAC regression tests (`MERCHANT` → 403, driver without profile → empty/403, rider A cannot see rider B).
2. **`ARRIVED` exit & no-show (T-01):**
   - Implement `POST /trips/:id/no-show` (driver, after configurable `arrivalGraceMinutes`, CAS `ARRIVED` + release driver + fee/compensation hook) and rider cancel from `ARRIVED` after timeout.
   - Add dispatcher one-click "Force release stuck trip" button that calls a canonical trip state transition (already `/cancel` admin allowed `ALL_ACTIVE` — surface it prominently in admin `trip-detail-drawer` and dispatcher UI with clear warning label for `IN_PROGRESS`).
   - Write DB migration adding `CANCELLED_NO_SHOW` (or use `CANCELLED_BY_SYSTEM` with reason code + `cancellation.service` policy to avoid enum churn — using existing enum + reason code is faster).
3. **Delivery & settlement atomicity (M-02, V-03):**
   - Move `settleDelivery` into the delivery transition `$transaction` (or state `DELIVERED_PENDING_SETTLEMENT` + worker with retries + admin retry button); make `/deliver` idempotent and return real settlement status.
   - Replace COD wallet credits' `postWalletMovement` with explicit balanced `postLedgerTx` including `CASH_CLEARING` / courier cash liability. Write unit + integration tests verifying balances and ledger sums match physical cash flows.
   - Sync `MerchantOrder.status` on delivery cancel/stale sweep and add courier unclaim endpoint.
4. **Push tokens & foreground notifications (M-05, RT-01):**
   - Replace fake `dev-...` ID registration with real Expo push tokens (`expo-notifications`) + Expo Push send & receipt-based token pruning (or Firebase Admin SDK FCM HTTP v1 + real device push tokens).
   - Add `socket.on('notification:new')` in mobile global providers.
   - Fix `negotiation:expired` emission to affected driver user rooms (include driver IDs from offer fanout in job/Redis payload).
5. **KYC upload (F-04):**
   - Add real multipart file upload endpoint + authenticated download endpoint storing files on persistent volume/S3; switch `documents.tsx` to multipart upload and support `INTERCITY_PERMIT`.
   - Stop auto-activating merchants (`status: 'PENDING'` until admin `/merchants/:id/activate`).

### Phase 3 — Week 2: Vertical completion & consistent actions (P1 fixes)

1. **Food & grocery (V-01, V-02, F-01):**
   - Separate merchant `CONFIRMED` from order creation; hold courier dispatch until order `READY` (enforce in list, assign, and pickup).
   - Add `OrderStatus` Prisma enum, FK relations for `deliveryId`/`merchantOrderId` (nullable 1:1 FK), real per-date slot capacity table or date-scoped atomic guard, timezone-aware slot windows.
   - Gate home `SERVICE_TILES` with `feature-flags/public` and city availability; enforce flags consistently on both browse and submit (or show disabled reason).
2. **Shared rides (V-06) & Car services (V-05):**
   - Fix booking cancel CAS/state guards and ride-status recompute; add driver `confirm-cash` UI button + bulk confirm; restrict passenger list endpoint; cascade worker cancellations to `SeatBooking` + notifications; guard `/complete` by `DEPARTED`.
   - Implement full `ServiceJob` state machine (`EN_ROUTE`, `ON_SITE`, `CANCELLED`), geo-filtered job pools, real settlement/commission on complete, provider-type selector in driver UI, admin provider approval.
3. **Scooter/fleet (V-07):**
   - Decouple ride end from immediate wallet sufficiency (record debt, block future unlocks), capture end GPS coordinates, enforce parking zones on end, add admin fleet ride management page.
4. **Realtime cleanup (RT-02, S-03 worker config):**
   - Extract `bindRealtimeServices` for worker process `_io` initialization (or remove separate-worker mode from docs until supported in compose). Add explicit `trip:reassigned`/`trip:removed` event to old driver user room and force-leave trip room.
5. **API consolidation (A-03, A-04, A-05):**
   - Consolidate dispatcher assignment endpoints, unify error envelope and Zod-driven OpenAPI schemas, protect `/docs` in prod, put stricter rate limits on `/auth/*` and IP- + user-keyed limits elsewhere, protect geocode/route proxy endpoints.

### Phase 4 — Weeks 2–3: Infra, CI/CD, and release hardening

1. Fix Caddy (`handle /api/*`, `handle /socket.io/*`), unify dispatcher port (`3010`), add missing Next Dockerfiles with `output: 'standalone'` + build-time `ARG NEXT_PUBLIC_*`, remove public host port publishes (or bind `127.0.0.1`), and reconcile repo deployment scripts with the actual VPS systemd/Caddy setup (document one source of truth in a new root `README.md`).
2. Fix Metro `fs.mkdirSync` for `.metro-file-map` & `.metro-cache`, align Node `engines` to `>=22`, exclude `docs/**` from ESLint/root `tsconfig`, fix the 14 app lint errors, and add CI jobs that:
   - typecheck all 6 workspaces (blocking),
   - build backend + both Next apps + Expo web exports (blocking),
   - run backend unit + integration tests against Postgres/Redis services,
   - block lint errors (after fixing current ones) and add `npm audit` triage for the 12 critical / 57 high packages.
3. Expand automated tests specifically around failure paths that caused production pain:
   - Rider wallet drops below fare mid-ride → trip still exits cleanly & rider can pay via cash/top-up.
   - Driver arrives → rider no-show → timeout/no-show releases both parties and fee policy applies.
   - Concurrent double-accept, cancel-vs-complete, double-cancel of shared booking, duplicate promo/slot checkout.
   - Delivery settlement throw → recovery job settles exactly once; COD ledger balances reconcile.
   - Push token invalid (`DeviceNotRegistered`) → token pruned; `notification:new` updates unread badge.
   - Clean checkout `npm ci && expo export` for all 3 mobile apps in CI.

---

## Appendix A — Suggested FSM State Matrix After Fixes (Core Rides)

| Current status | Allowed next status | Allowed actor / trigger | Guard conditions |
|---|---|---|---|
| `SCHEDULED` | `MATCHING` | System (scheduled job at lead time) | `scheduledFor` within lead window |
| `SCHEDULED` | `CANCELLED_BY_RIDER` / `CANCELLED_BY_SYSTEM` | Rider / admin / system | Policy fee (usually free >2h before) |
| `REQUESTED` | `MATCHING` | System / enqueue worker | Atomic enqueue |
| `MATCHING` | `MATCHED` | System accept / offer winner | Offer token valid + driver `ONLINE` + no active assigned trip + not suspended |
| `MATCHING` | `NO_DRIVER_FOUND` / `CANCELLED_BY_RIDER` / `CANCELLED_BY_SYSTEM` | Worker timeout / rider / admin | Release demand |
| `MATCHED` | `DRIVER_ARRIVING` / `ARRIVED` | Driver (arrive or en-route start) / reassign reset | Ownership |
| `MATCHED` | `CANCELLED_BY_RIDER` / `CANCELLED_BY_DRIVER` / `CANCELLED_BY_SYSTEM` | Rider (fee after grace) / driver / admin | Fee ledger entry if applicable |
| `DRIVER_ARRIVING` | `ARRIVED` / cancel states | Same as `MATCHED` | Same |
| `ARRIVED` | `IN_PROGRESS` | Driver `/start` with valid PIN | PIN attempts < max, stops handled, trip `ARRIVED` |
| `ARRIVED` | `CANCELLED_BY_RIDER` (after grace) / `CANCELLED_NO_SHOW` or `CANCELLED_BY_SYSTEM` | Rider / driver no-show / admin / arrival timeout | Grace timer + fee/compensation policy + `releaseDriverIfIdle` |
| `IN_PROGRESS` | `COMPLETED` | Driver `/complete` | Always transitions ride; payment either `SUCCESS` (wallet sufficient) or `PENDING` (cash or unpaid wallet debt to settle) |
| `IN_PROGRESS` | `CANCELLED_BY_SYSTEM` | Admin safety override / emergency only (never routine no-show) | Audit log + manual payment review |

**Key invariant for UI:** `IN_PROGRESS` completion is never blocked by a payment method failure, and `ARRIVED` always has a timed exit path so neither rider nor driver can be locked indefinitely.

---

*End of report. Findings are based on source code and configuration analysis of the commits listed at the top. Line numbers refer to files in PR #8 (`origin/consolidation/2026-12-15`, commit `02c11fd`) unless `master` is explicitly named.*
