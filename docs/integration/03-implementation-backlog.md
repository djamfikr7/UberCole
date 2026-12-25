# Implementation backlog — consolidated

**Companion to:** `01-idea-inventory.md` (IDs are stable), `02-consolidated-blueprint.md`  
**Rule:** build in order; each item lands with tests. Nothing here is “done” without a passing check.

Effort: **S** < 2 days · **M** ~1 week · **L** 2–3 weeks · **XL** > 3 weeks.

---

## Done in this consolidation pass (2026-12-14/15)

| Item | Evidence |
|---|---|
| **OPS-01 Request correlation + Prometheus metrics** | `apps/backend/src/plugins/observability.ts` + `observability.test.ts` (6 tests). `x-request-id` echoed when safe; `/metrics` emits counters/histograms/process metrics, optional bearer token, bounded cardinality, excludes itself |
| **TRU-01 Recency-weighted ratings** | `apps/backend/src/services/rating.service.ts` + tests (7). Aggregate endpoints expose `weightedRating`; trip rating write-back now stores the weighted average in profile `ratingAvg` and returns `newAverage`/`ratingSummary` |
| **IDN-08 Backend session management** | `GET/DELETE /auth/sessions`, `POST /auth/sessions/revoke-others`, `POST /auth/sessions/revoke-all` + 8 mock-Prisma tests. No token values returned |
| **P0-2 Immutable audit trail (TRU-05, TRU-28)** | `prisma/migrations/20261214000000_audit_hash_chain` + `services/audit-chain.service.ts` + `routes/audit-chain.integration.test.ts` + `GET /admin-ext/audit-logs/verify` (409 on tamper). Chain lives in the `audit` schema (invisible to Prisma drift detection); UPDATE/DELETE/TRUNCATE rejected at DB level; tamper detected and reported at the break point. 9 unit + 7 DB tests |
| **P0-1 Ledger core (foundation + writer migration)** | `LedgerWallet/LedgerAccount/LedgerTxn/LedgerEntry` models + `20261214210624_ledger_core` migration (deferred balance constraint, append-only entries, currency guard, opening-balance backfill) + `services/ledger.service.ts` + `npm run ledger:reconcile`. Writers dual-written: trip wallet payment, cash confirmation (cash-clearing/revenue facets), driver earning, tip, refund, withdrawal, payout confirm, cash top-up confirm, cancellation fee/compensation, delivery/quest settlement, fleet unlock/ride. 16 unit + 8 DB tests |
| **P0-4 Dependency triage** | `@fastify/jwt` 9→10 and `fastify` 5.12.9 applied: backend runtime criticals 3 → 1 (the remaining one is ESLint-only). Every remaining advisory has a reachability verdict and owner in `05-dependency-triage.md` |
| **Verification** | PostgreSQL 16 provisioned locally; **all 20+2 migrations apply cleanly**; backend typecheck clean; **24 files / 220 tests passed**, including the DB-backed auth and ledger suites |
| **Source preservation** | 534 raw files under `docs/integration/sources/` (see `04-source-archive.md`) |

> Note: dependency numbers are now tracked in `05-dependency-triage.md` (backend runtime tree: 21 advisories, 1 critical dev-only; full monorepo: 127). Do not blind-force `npm audit fix`.

---

## P0 — integrity foundations

### P0-1 Ledger core (PAY-01, PAY-02) — L
- **Done:** additive schema + migration with DB-enforced balanced postings, append-only entries, currency guard and idempotent opening-balance backfill; `LedgerService` as the writer for every dual-written path; `Wallet.balance` stays a derived cache; `npm run ledger:reconcile` proves cache ↔ ledger equality; 24 tests (16 unit, 8 DB) including concurrency and replay.
- **Remaining:** make the ledger authoritative for reads; migrate the last raw balance writes if any appear; weekly cash-clearance job; drop `Wallet.balance` after a clean reconciliation period.
- Cash facets (held/owed/clearance/cleared/deficit) are modelled by `CASH_CLEARING`, `DRIVER_ADVANCE`, `RIDER_RECEIVABLE`, `AGENT_FLOAT` and `PLATFORM_FLOAT`.
- **Acceptance status:** unbalanced posting rejected by DB ✅; idempotent replay posts once ✅; cash settlement posts a balanced transaction ✅; wallet cache reconciles ✅; full suite green ✅.

### P0-2 Immutable audit trail (TRU-05, TRU-28) — M
- **Done:** `audit` schema hash chain, append-only triggers on `AuditLog` and the chain, `GET /admin-ext/audit-logs/verify`, and tests proving UPDATE/DELETE/TRUNCATE rejection plus tamper detection at the exact break point.
- **Remaining:** include the verify result in admin monitoring/alerts (optional).
- **Acceptance:** UPDATE/DELETE on audit rows fails at DB level ✅; tamper one row → verify reports the break point ✅; existing `auditLog.create` call sites unchanged ✅ (28 sites untouched).

### P0-3 Location retention (TRU-25) — S
- Nightly job anonymises raw location pings > 30 days (keep trip polyline).
- **Acceptance:** job is idempotent, bounded batch, and respects legitimate support holds.

### P0-4 Dependency security triage (OPS-15) — M
- **Done:** `@fastify/jwt` 10.2.9 + `fastify` 5.12.9 applied and verified; `05-dependency-triage.md` lists every remaining advisory with path, reachability verdict, remediation and owner.
- **Remaining:** regenerate the lock and apply the `ws`/`engine.io`/`fast-uri` overrides; ESLint 9 (removes the last backend critical); `zod@4` migration; Swagger UI mount policy; client-app upgrades (Next.js, MapLibre).
- **Acceptance:** backend criticals = 0 **or** each has a written exception + owner ✅ (one remaining: ESLint-only `cross-spawn`).

---

## P1 — trust, dispatch and hardening

| ID | Item | IDs | Effort | Acceptance (short) |
|---|---|---|---|---|
| P1-1 | Trust score + flags + appeals (scan endpoint, flag queue, appeal FSM) | TRU-02/03/04 | L | Scan idempotent; appeal grant lifts suspension; every action in immutable audit |
| P1-2 | Fraud signal v1 (fare-farming <100 m, same-phone, GPS velocity/jump, ghost delivery, route deviation) as **flag-only** rules | TRU-06…09, TRU-15…17 | M | Seeded cases flag correctly; no auto-block; admin list with reasons |
| P1-3 | Dispatch score + decision trace + fairness rotation + compliance filter | DIS-01/02/03/08 | L | Trace stored per trip; admin viewer; score components in API test fixtures |
| P1-4 | Assignment lock + 409 contract + DB one-active constraints | DIS-05/06 | M | Two-driver race test: exactly one accept; loser gets 409; DB rejects second active |
| P1-5 | Arrival geofence + no-show timer/fee + fare/surge lock verification | DIS-10/12 | M | Arrive outside 50 m rejected (configurable); no-show fee posts once; fare unchanged after accept |
| P1-6 | Persistent alert acks + dispatch namespace consolidation | DIS-18/19 | M | Restart preserves acks; one canonical namespace documented; old paths aliased/deprecated |
| P1-7 | Weekly availability persisted + consumed by matching/scheduled dispatch; recurrence/reschedule | DIS-16/17 | M | Scheduled ride respects driver windows + city timezone; recurrence creates linked series |
| P1-8 | Provider approvals (merchant/garage pending queue + doc review) | VER-01/02, IDN-03 | M | PENDING providers cannot transact; approve/reject with reason audited |
| P1-9 | Delivery hardening: public tracking token route, recipient PIN/photo, multi-stop, scheduledAt/dimensions/fragile | VER-05…07 | L | Token route works unauthenticated; proof required to complete; multi-stop fare correct |
| P1-10 | COD reconciliation + BaridiMob reference match (422 on mismatch) | PAY-03/04 | M | Mismatch rejected; daily per-courier report; bulk-clear audited |
| P1-11 | Document dedupe + Algerian schema constraints + expiry reminders | IDN-01/02/03 | M | Duplicate hash rejected; invalid phone/licence rejected at DB/Zod; reminder job |
| P1-12 | Golden path gate doc + CI wiring | OPS-08 | M | One command runs 4-actor journey incl. negatives; CI fails on regression |
| P1-13 | Contract conformance: export OpenAPI, diff vs Yassir harness, mapping table | OPS-02/03 | M | `docs/contracts/` committed; diff report; breaking-change CI check |
| P1-14 | k6 trip-lifecycle + WS load; chaos catalogue | OPS-04/05 | M | Profiles committed; thresholds recorded; chaos scenarios pass in staging |
| P1-15 | Security suites (auth/CSRF/SQLi/XSS) + OWASP gate | OPS-06 | M | Suites run in CI; findings triaged |
| P1-16 | Client session UI (list/revoke) + flag consumption + per-city flags | IDN-08, OPS-17 | M | Rider/driver settings show sessions; tiles gate by flag+city |
| P1-17 | RTL/bidi test pack (ranges, prices, ETAs, phones in `ar`) | OPS-16, UX-01 | S | No reversed numeric range in ar screenshots/tests |
| P1-18 | Threat model doc (STRIDE per asset) | TRU-27 | S | Reviewed checklist linked from Security wiki |
| P1-19 | Docs truth pass (Stripe/languages/app count/testing claims) | OPS-20 | S | Vision/Security/TestingStrategy/Roadmap corrected; stale claims removed |

---

## P2 — growth and depth

| ID | Item | IDs | Effort | Notes |
|---|---|---|---|---|
| P2-1 | Dispute FSM + evidence upload | PAY-05 | M | Needs ledger for refunds |
| P2-2 | Loyalty cashback credited to rider wallet | PAY-12 | M | Needs P0-1; double-credit/refund abuse tests |
| P2-3 | Business accounts (members, policies, invoices) | PAY-13 | L | Needs ledger |
| P2-4 | P2P transfers, bill pay, driver advances | PAY-08/09/10 | L | One at a time behind ledger |
| P2-5 | Surge cap/decay + fairness audit reports | MON-08/09, TRU-21 | M | Cap verify + decay job + weekly report |
| P2-6 | Provider/merchant analytics tiers, deliverer priorities | MON-01/02/03/05 | L | Only with real merchant demand |
| P2-7 | Maps Phase C–D: Valhalla fallback + instructions, navigation, offline, recalculation | MAP-01/02/03/10 | XL | Measure OSRM gaps first |
| P2-8 | Premium matching pool + preferences | GH-01 | M | Explicit opt-in; never silent upsell |
| P2-9 | Server-driven action cards + share-ETA links | UX-05/06 | M | After flag consumption |
| P2-10 | Offline GPS/draft queues + geocode cache | MAP-03/04/05 | M | Device testing required |
| P2-11 | Socket.IO Redis adapter; geo-cell channels if measured | MAP-07/08 | M | Only for multi-instance |
| P2-12 | Playwright API-mock layer; evolutionary testing adaptation | AST-01/02/06 | L | Fix CanvasKit/Semantics first |
| P2-13 | Saved-places consolidation; dispatcher drag/bulk UX | OPS-18, DIS-20 | M | One source of truth + migration |
| P2-14 | Intercity/parcel seat after tracking+proof | VER-09/14 | L | Depends on P1-9 |
| P2-15 | Support routing rules (priority/sentiment/confidence → human) | GH-03 | M | Rules first; no cloud LLM |
| P2-16 | Profit/leakage admin reporting (no auto-optimisation) | GH-02 | M | Reports only; reject ROI claims |

---

## P3 — deferred / rejected (recorded so they are not re-proposed)

- Advertising auction (MON-06), data services (GH-07), carbon/EV scoring (MON-10): revisit only with liquidity/telemetry.
- Freight/cargo, maintenance vertical, WAV, money delivery: stage-gated (VER-04/10/12/13).
- Face-match/biometric KYC, OCR: legal review first (IDN-04/05).
- AI profit optimisation, cloud AI support: rejected now (GH-02/03 full form).
- Microservices/Kafka/K8s/multi-region, Stripe/Google/Clerk stacks: rejected (see blueprint §5).
- Double-charge commission, neomorphic UI, shared passwords/OTPs, demo bypasses: rejected permanently.

---

## Suggested order of attack

1. **P0-4** dependency triage (quick risk reduction) → **P0-3** retention → **P0-2** audit chain.
2. **P0-1** ledger (longest pole; start dual-write early).
3. **P1-12/13/14/15** quality gates in parallel (protects everything after).
4. **P1-3/4/5** dispatch integrity → **P1-6/7** ops reliability.
5. **P1-1/2** trust/fraud flag-only → **P1-8/9/10/11** vertical hardening.
6. **P1-16/17/19** client/docs polish.
7. P2 only after P0/P1 acceptance passes.
