# Admin Capability Matrix — UberCole Admin (READ-ONLY AUDIT)

Audit date: 2026-08-11 · Method: source inspection of `apps/admin-web/src/app/(dashboard)/*`, `apps/backend/src/routes/*.routes.ts` + `index.ts` registration map, and live HTTP probes (Bearer token from `admin@ubercole.test` / `admin12345`, backend on `:3001`).

Route prefix map (from `apps/backend/src/index.ts`): `admin.routes` → `/api/v1/admin` · `admin-extended.routes` → `/api/v1/admin-ext` · `loyalty/communications/food/fleet` → `/api/v1` (sub-paths) · `pricing` → `/api/v1/pricing` · `promotion` → `/api/v1/promotions` · `verification` → `/api/v1/verification` · `dispatch` → `/api/v1/dispatch` · `support` → `/api/v1/support`.

| # | Capability | Page exists | Endpoint exists | Live | Gap notes |
|---|------------|-------------|-----------------|------|-----------|
| 1 | User management (list riders/drivers, details) | ✅ `/users`, `/drivers` | ✅ `GET /admin/users`, `/users/:id`, `/drivers`, `/drivers/:id` | ✅ 200 | In sidebar; detail drawers wired |
| 2 | User suspension/unsuspension (temp/permanent, reason) | ✅ via detail drawers | ✅ `POST /admin/users/:id/suspend`, `/drivers/:id/suspend` (TEMPORARY/PERMANENT+reason), `/lift-suspension`; `ban`/`unban` | ✅ 200 | User-level suspend is boolean only; `ban`/`unban` have no UI |
| 3 | Document verification approve/reject/revoke | ✅ `/verification` (driver docs) | ✅ `GET /verification/queue`, `POST /verification/:id/approve`, `/:id/reject` | ✅ 200 | ❌ No **revoke** endpoint; ❌ no merchant doc review |
| 4 | Driver performance monitoring (rating/acceptance/cancellation/complaints/earnings) | ⚠️ partial (driver drawer) | ✅ `GET /admin/drivers/:id/performance` | ✅ 200 | Endpoint **never called** by admin-web; no complaints view; metrics omit earnings |
| 5 | Trip history (all trips, filters, detail) | ✅ `/trips` + read-only drawer | ✅ `GET /admin/trips` (status filter) | ✅ 200 | Only status filter; drawer reuses list row (no detail endpoint); no date/range filters |
| 6 | Manual dispatch override (assign/cancel) | ❌ admin-web; ✅ dispatcher-web `/trips` | ✅ `POST /dispatch/trips/:id/assign`, `/:id/cancel` (ADMIN+DISPATCHER) | ✅ 200 | Lives only in dispatcher-web console, not admin |
| 7 | Surge zone management | ✅ `/surge-zones` | ✅ `GET/POST/PATCH/DELETE /admin/surge-zones` | ✅ 200 | Complete |
| 8 | Pricing rule configuration | ✅ `/pricing` | ✅ `POST/PUT /pricing/rules` (GET requires any auth) | ✅ 200 | No DELETE; no effective-dating/scheduling |
| 9 | Promotion management (CRUD + apply) | ✅ `/promotions` | ✅ `GET/POST/PATCH/DELETE /promotions` + `validate` | ✅ 200 | Complete |
| 10 | Broadcast notifications (role/city targeting) | ✅ `/notifications` | ✅ `POST /admin/notifications/broadcast` | ✅ 200 | ❌ No **city** targeting — role (RIDER/DRIVER/ALL) + audience (ALL/ACTIVE) only |
| 11 | Feature flag toggles | ✅ `/feature-flags` | ✅ `GET /admin-ext/feature-flags`, `PUT /:flag` | ✅ 200 | Complete |
| 12 | Audit log review | ✅ `/audit-log` | ✅ `GET /admin-ext/audit-logs` (+ basic `/admin/audit-log`) | ✅ 200 | Empty `/audit/` folder = dead path |
| 13a | Settlement — trip payment ledger | ✅ `/payments` | ✅ `GET /admin/payments` | ✅ 200 | ⚠️ **Not in sidebar** → unreachable via nav |
| 13b | Settlement — merchant payouts | ❌ | ❌ none | — | Missing entirely |
| 13c | Settlement — courier earnings | ❌ | ❌ none | — | Missing entirely |
| 13d | Settlement — driver wallet | ❌ | ❌ (`GET /wallet` is self-only) | — | Only aggregate total in `/admin/analytics` |
| 13e | Settlement — wallet top-ups | ✅ `/wallet-topups` | ✅ `GET /admin/wallet-topups`, `POST confirm`/`reject` | ✅ 200 | In sidebar; complete |
| 13f | Settlement — refunds | ✅ in `/payments` | ✅ `POST /admin/payments/:id/refund`, `/payments/:tripId/refund` | ✅ 200 | OK |
| 14 | SOS queue (under `/loyalty`) | ✅ `/loyalty` (SOS section) | ✅ `GET /admin/sos`, `POST /admin/sos/:id/acknowledge` | ✅ 200 | Complete |
| 15 | Merchant management (list, activate/suspend, commission) | ❌ no page | ⚠️ `POST /merchants/:id/activate` only; `GET /merchants` is rider-facing | ✅ 200 | ❌ No admin list-all, no suspend, no commission-rate update |
| 16 | Loyalty tier configuration | ✅ `/loyalty` | ✅ `GET/POST /admin/loyalty/tiers` | ✅ 200 | Complete |

## Top broken / missing items

1. **Merchant management (15) is effectively absent** — no admin page, no admin list endpoint, only `activate`; suspend + commission-rate controls missing.
2. **Financial settlement (13) is the largest hole** — merchant payouts, courier earnings, and driver-wallet oversight have no endpoints or pages; the payment ledger page exists but is unreachable from the sidebar.
3. **Document verification (3) cannot revoke** an approved document, and there is no merchant document-review flow.
4. **Driver performance (4)** — the rich `/admin/drivers/:id/performance` endpoint is never consumed by the UI; no complaints listing; metric set lacks earnings.
5. **Manual dispatch override (6) is dispatcher-web-only** — admins get no assign/cancel surface in admin-web; broadcast (10) lacks city targeting.

Minor: dead `/audit/` folder; user-level suspend lacks temp/permanent; `ban`/`unban` endpoints unused; pricing rules lack delete/effective-dating.
