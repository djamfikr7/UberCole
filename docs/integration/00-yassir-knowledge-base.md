# UberCole × Yassir knowledge base — integration architecture

> **Status:** assessment + first merge artifacts (2026-10-23). Read this before touching money or theme code.
> **Decision:** UberCole03 is the implementation base. The `project01/Replica` scaffold is retired as a platform and
> kept only as a **harness sandbox** (it proved that `Cuxi/Yassir/harness/schema.sql` applies cleanly: 40 tables).

## 1. What this repository already has (measured, not estimated)

| Area            | Evidence                                                                                                                                                                                                                            |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Backend         | Fastify 5 + Prisma 6, **59 models / 16 enums / 21 migrations**, 35 route modules under `/api/v1`, Socket.IO, BullMQ, zod, JWT + argon2, Swagger at `/docs`                                                                          |
| Apps            | 6: `rider-mobile`, `driver-mobile`, `merchant-mobile` (Expo Router), `admin-web`, `dispatcher-web`                                                                                                                                  |
| Packages        | `api`, `shared` (incl. i18n fr/ar/en + DZD), `types`, `ui` (NativeWind/Tailwind theme), `utils`                                                                                                                                     |
| Infrastructure  | Postgres/PostGIS, Redis, MinIO, OSRM (:5000), Valhalla (:8002), Caddy — staging stack running                                                                                                                                       |
| Quality         | 132 E2E tests (per `SERVICE_VERIFICATION_REPORT_2026-08-25.md`), 17 Vitest unit files, service verification + relaunch + bugfix reports                                                                                             |
| Product breadth | trips, dispatch + dispatcher, negotiation, shared rides, quests, subscriptions, wallet, payments, settlement, food/delivery/merchant, car services, fleet, parking, loyalty, support, messaging, notifications, verification, admin |

This is substantially ahead of a greenfield build. The integration work is therefore **surgical**, not a rewrite.

## 2. Where it diverges from the knowledge base — and why that matters

| Gap                                          | Evidence in this repo                                                                                                                                                                                                     | Consequence                                                                                                                                                                              |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Money is a mutable balance, not a ledger** | `Wallet.balance` is rewritten in **13 places** across `admin`, `fleet`, `settlement`, `wallet` routes and `cancellation`/`payments`/`settlement` services; each write appends a `WalletTransaction.balanceAfter` snapshot | Lost updates under concurrency, snapshots that never happened on rollback, no proof of conservation, and cash-held vs owed vs cleared collapsed into one number — in a cash-first market |
| **No reconciliation/clearance concept**      | Payouts exist (`/admin/payouts/:id/confirm`), but nothing models "courier holds S, owes S, in clearance, deficit"                                                                                                         | Cannot answer "who owes the platform what, this week" without ad-hoc queries                                                                                                             |
| **Ratings have no recency weighting**        | ✅ **Fixed 2026-12-14**: `summarizeRatings` (90-day half-life) in `rating.service.ts`; aggregates expose `weightedRating`; trip write-back stores weighted value in `ratingAvg` | Remaining: trust score/flags/appeals (W3 below)                                                                                                                                          |
| **No trust score / flags / appeals**         | `DriverSuspension`, `UserSuspension`, `verification` exist; no scoring rules, no queue, no appeal state machine                                                                                                           | Governance is manual and undocumented                                                                                                                                                    |
| **AuditLog is mutable**                      | `AuditLog` has no append-only guard; nothing writes governance decisions into it from claims/flags/bans                                                                                                                   | An audit trail that can be edited is not evidence                                                                                                                                        |
| **Design is a generic Tailwind palette**     | `packages/ui/src/theme/tokens.css`: sky-blue brand, 29 vars                                                                                                                                                               | No Arabic-first type, no money-signal discipline, no dark-first identity                                                                                                                 |

## 3. What was merged in this pass (verified)

### 3.1 Aurora design bridge — `packages/ui/src/theme/aurora.css`

- Keeps **every existing variable name** (`--brand-*`, `--surface-*`, `--text-*`, `--border-*`, `--status-*`,
  `--map-*`) so no screen changes; only values move to Aurora (magenta signal, plum premium, mint money-positive,
  ink/paper surfaces).
- Adds 31 namespaced `--aurora-*` structural tokens (type scale, spacing, radius, motion, tap targets, Arabic
  line-height boost) and the **numeral isolation rule** (`.numeric`/`.money`/`.eta` → `direction:ltr;
unicode-bidi:isolate; font-variant-numeric:tabular-nums`) that fixes the class of bug observed in production
  (a delivery range rendering as `د 36 - 26`).
- **Verified:** 29/29 base variables overridden, 0 missing; light/dark parity checked.
- **To wire in:** import after `tokens.css` in both web apps; map the same tokens in the NativeWind theme; mount app
  shells with `dark` on the root (Aurora is dark-first by intent — a one-line default, not a cascade inversion).

### 3.2 Ledger core reference — `apps/backend/prisma/sql/ledger-core.reference.sql`

- Ports the harness money core: `wallets` + `wallet_accounts` (account kinds incl. `cash_clearing`,
  `driver_payable`, `platform_revenue`), `ledger_txns` (unique `idempotency_key`), `ledger_entries` (append-only,
  `amount_minor > 0`), and the **deferred `assert_ledger_balanced()` constraint trigger**.
- **Verified by execution** in a scratch schema: applied cleanly; an unbalanced ride-payment posting was rejected with
  `ERROR: ledger transaction t_bad is unbalanced`. Scratch schema dropped afterwards.
- **Not wired yet** — wiring is workstream W2 below.

## 4. Integration workstreams

### W1 — Design (executed 2026-10-23, web verified)

What was found while wiring: the tokens were **never reaching the UI**. Three separate causes, all fixed:

1. **Wrong colour function.** Web tokens are RGB triplets (`14 165 233`) but `tailwind.config.ts` wrapped them in
   `hsl(var(--primary))`. `hsl(14 165 233)` is invalid HSL, so every mapped utility clamped. Configs now use
   `rgb(var(--token) / <alpha-value>)` (26 utilities in admin, 32 in dispatcher).
2. **Hard-coded palette in components.** 973 + 120 hard-coded `bg-slate-*` / `bg-sky-*` / `text-slate-*` classes
   across 40 admin files and 12 dispatcher files bypassed the token layer entirely. A deterministic codemod
   (`scripts/aurora-codemod.mjs`) now maps them onto semantic tokens; residual hard-coded palette classes: **0** in
   both apps.
3. **Shell painted outside the system.** `body` used `bg-slate-50 dark:bg-slate-900`; now `bg-background
text-foreground`.

Also done:

- `packages/ui/src/theme/aurora-web.css` (RGB-triplet scheme) and `aurora.css` (hex scheme) are canonical;
  `scripts/sync-aurora-tokens.mjs` injects them into all five app stylesheets between markers, with a `--check`
  mode for CI. `npm run tokens:sync` / `tokens:check` / `theme:codemod`.
- `ThemeProvider` defaults to `dark` (Aurora is dark-first); a persisted user choice still wins.
- Button contrast corrected: signal fills use ink `#190610` as foreground, not white (white on magenta is 3.73:1).

Verified in a browser (computed styles, not just source):

| Probe                    | Dark (default)                      | Light                                |
| ------------------------ | ----------------------------------- | ------------------------------------ |
| `documentElement.class`  | `dark`                              | ``                                   |
| `--primary`              | `251 37 118`                        | `251 37 118`                         |
| `--background`           | `11 7 16`                           | `250 246 243`                        |
| `body` background / text | `rgb(11,7,16)` / `rgb(247,242,245)` | `rgb(250,246,243)` / `rgb(26,18,36)` |
| submit button bg / text  | `rgb(251,37,118)` / `rgb(25,6,16)`  | same                                 |

Screenshots: `assets/admin-login-dark.png`, `assets/admin-login-light.png`, `assets/dispatcher-login-dark.png`.

Still open for W1 follow-up (not blocking W2):

- Mobile parity check on a device for the three Expo apps (tokens are injected; the `.numeric` utility does not
  compile under NativeWind, so RN needs `fontVariant: ['tabular-nums']` + `writingDirection` at the component level).
- Arabic (`ar`) pass on the rethemed screens once a locale switch is wired in the web shells.
- Any remaining inline hex in charts or map layers.

### W2 — Money core (2–3 weeks; highest risk)

1. Generate a Prisma migration from `ledger-core.reference.sql` (additive: new tables only).
2. Backfill: one `opening_balance` txn per existing `Wallet.balance` (debit/credit pair), idempotent by wallet id.
3. Introduce `LedgerService` (`post(txn)`, `balance(accountId)`, `statements(accountId)`) — the **only** writer.
4. Migrate the 13 writer sites to it, in this order: `wallet` → `payments` → `settlement` → `cancellation` → `fleet` →
   `admin`. Each route keeps its response shape; `Wallet.balance` becomes a derived cache (trigger or job) until the
   read paths move, then drop the column in a later release.
5. Add the cash facets the market needs: cash held, owed S, in clearance, cleared, deficit — as account kinds +
   a weekly clearance batch (settlement already has admin approval; reuse it).
6. Acceptance: (a) unbalanced posting rejected, (b) replaying a request with the same idempotency key posts once,
   (c) a completed cash trip produces exactly one balanced txn and the driver's four facets reconcile to zero after
   settlement, (d) the 132-test E2E suite stays green.

### W3 — Governance & trust (1.5–2 weeks)

1. Recency-weighted rating aggregate (exponential half-life, as in the knowledge base) stored alongside the raw score.
2. Trust score v1 as **pure functions** (payment/refusal history, rating, on-time, clearance discipline) with unit
   tests; expose `POST /admin/trust/scan`.
3. Behavior-flag queue (failure frequency, ping anomaly, deficit streaks, rating dips) with idempotent upserts.
4. Suspension/appeal state machine on top of the existing suspension tables; every admin action appended to an
   **immutable** event table (no UPDATE/DELETE; enforced by a trigger like the ledger one).
5. Acceptance: scan idempotency, appeal grant lifts the ban, an edit attempt on the event table fails.

### W4 — Contract conformance (2–3 days)

1. Export the live OpenAPI from `/docs` into `docs/contracts/` and diff it against
   `Cuxi/Yassir/harness/openapi.yaml`; keep a **mapping table** (ours → reconstructed), not a replacement.
2. Document the Socket.IO namespaces actually used here next to the observed ones
   (`/workers/trips/status`, `/workers/trips/assign`, `/workers/trips/extension`).
3. Acceptance: a reviewer can answer "which of our endpoints has no counterpart in the reconstruction" in one file.

### W5 — Arabic and quality quick wins (2–3 days)

1. Bidi acceptance tests: ranges, prices, ETAs and phone numbers in `ar` (the production defect class).
2. Locale QA gate: screenshot diff of home in `fr`/`ar` in CI.
3. Session revoke — ✅ backend implemented 2026-12-14 as `/auth/sessions` (list/revoke-one/revoke-others/revoke-all); client UI pending. **Observability also implemented**: `x-request-id` + Prometheus `/metrics` (`src/plugins/observability.ts`).
4. Acceptance: no reversed numeric range in `ar`; revoke invalidates the refresh token on the next call. (Session acceptance passes at API level; bidi tests still pending.)

## 5. What NOT to port

- Yassir's 10 verticals, travel/cargo/agent network — out of scope here; this platform's breadth is already larger
  than the MVP slice needs.
- Their private API shapes and any brand asset. The knowledge base contributes **architecture and rules**, not
  identity.
- Play Integrity/PairIP gating: interesting, but it is an anti-tamper product decision, not a requirement here.

## 6. Risk register

| Risk                                  | Mitigation                                                                                        |
| ------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Wallet migration on live staging data | Opening-balance backfill is idempotent and re-runnable; keep `Wallet.balance` until reads migrate |
| 13 writer sites = wide blast radius   | One route per PR, suite green each time; `LedgerService` is the only new dependency               |
| Design regression across 6 apps       | Token bridge changes values only; screen diff per app in light/dark/`ar`                          |
| Governance scope creep                | Ship trust scan + flags first; appeals after                                                      |

## 7. Verification log (this pass)

```
# ledger DDL
docker exec -i replica-db psql -U replica -d replica -v ON_ERROR_STOP=1 \
  -c "CREATE SCHEMA ledger_check" -c "SET search_path TO ledger_check" \
  -f - < apps/backend/prisma/sql/ledger-core.reference.sql          # APPLIED OK
# unbalanced posting (expected failure)
... insert txn + 1 debit entry ... COMMIT;
ERROR:  ledger transaction t_bad is unbalanced
# token bridge coverage
29/29 base variables overridden; 31 Aurora additions; light/dark parity checked

# W1 execution (browser-verified)
hsl->rgb utilities: 26 (admin) + 32 (dispatcher)
palette codemod: 973 + 120 classes across 52 files; residual 0
body bg/text: rgb(11,7,16)/rgb(247,242,245) dark; rgb(250,246,243)/rgb(26,18,36) light
submit button: rgb(251,37,118) bg / rgb(25,6,16) text (AA)
typecheck: admin-web, dispatcher-web clean;
```
