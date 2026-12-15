# Phase 4 — Admin web + observability

> **Goal:** the admin sees everything. Approve restaurants, block riders,
> watch revenue and transactions (including BARIDI Mob settlements).
> Plus Prometheus `/metrics` and structured logging everywhere.

## Acceptance

[[../golden-path]] step 16 passes:
- Admin logs in, sees KPIs and the revenue chart.
- Admin sees the order from steps 10–14 in the transactions table.
- Admin sees the BARIDI Mob settlement from step 15 in the same view.
- Admin can approve a new restaurant end-to-end.

## Parallel-agent split

**2 agents + the coordinator.**

### Agent A — Admin web

Files:
- `apps/admin/src/pages/Login.tsx` → [[../screens/admin/01-login]]
- `apps/admin/src/pages/Overview.tsx` → [[../screens/admin/02-overview]]
- `apps/admin/src/pages/Restaurants.tsx` → [[../screens/admin/03-restaurants]]
- `apps/admin/src/pages/RestaurantDetail.tsx` → [[../screens/admin/06-restaurant-detail]]
- `apps/admin/src/pages/Riders.tsx` → [[../screens/admin/04-riders]]
- `apps/admin/src/pages/Transactions.tsx` → [[../screens/admin/05-transactions]] ⭐ (BARIDI settlements view)
- `apps/admin/src/components/AdminLayout.tsx`
- `apps/admin/src/components/KpiCard.tsx`
- `apps/admin/src/components/LineChart.tsx` (Recharts)
- `apps/admin/src/components/TransactionsTable.tsx`
- `apps/admin/src/components/SidePanel.tsx`
- `apps/admin/tests/*` (Vitest + React Testing Library)

Done means:
- All 6 admin screens render with seeded data.
- Approve / Reject actions on the restaurants page work.
- Block / Unblock on the riders page works.
- The transactions page merges customer payments + rider settlements,
  filterable, with CSV export.
- Settlement verification works (`POST /admin/payments/settlements/:id/verify`).

### Agent B — Backend (admin endpoints + observability)

Files:
- `services/api/src/routes/admin.ts` — overview, restaurants, riders, transactions, settlements verify, CSV
- `services/api/src/routes/metrics.ts` — `/metrics` (Prometheus)
- `services/api/src/lib/analytics.ts` — KPI computation
- `services/api/src/lib/csv.ts` — CSV streaming
- `services/api/src/plugins/logger.ts` — pino configuration
- `services/api/src/plugins/rate-limit.ts` — login rate limit
- `services/api/tests/admin.test.ts`
- `services/api/tests/metrics.test.ts`
- `services/api/tests/csv.test.ts`

Done means:
- `GET /admin/analytics/overview` returns KPIs + 30-day chart.
- `GET /admin/transactions?from=&to=&method=` returns merged stream.
- `GET /admin/transactions.csv` streams CSV.
- `POST /admin/payments/settlements/:id/verify` flips `verifiedByAdminId`.
- `GET /metrics` returns Prometheus text format.
- All log lines are JSON in prod, pretty in dev (existing `pino-pretty` from Phase 0).

### Coordinator

Owns `packages/types/src/index.ts` (admin types), the merge, [[../../context.md]], [[../../prompts.md]].

## Disjoint-files guarantee

- A: only `apps/admin/src/**`.
- B: only `services/api/src/{routes,lib,plugins}/**` (admin + observability).
- Shared: `packages/types/src/index.ts` (admin User/Restaurant/Order/TransactionRow).

## What ships at the end of Phase 4

| Endpoint | Status |
|---|---|
| `GET /admin/analytics/overview` | ✅ |
| `GET /admin/restaurants` | ✅ |
| `GET /admin/restaurants/:id` | ✅ |
| `POST /admin/restaurants/:id/accept` | ✅ |
| `POST /admin/restaurants/:id/reject` | ✅ |
| `GET /admin/riders` | ✅ |
| `POST /admin/riders/:id/block` | ✅ |
| `POST /admin/riders/:id/unblock` | ✅ |
| `GET /admin/transactions` | ✅ |
| `GET /admin/transactions.csv` | ✅ |
| `POST /admin/payments/settlements/:id/verify` | ✅ |
| `GET /metrics` | ✅ |

| Screen | Status |
|---|---|
| [[../screens/admin/01-login]] | ✅ |
| [[../screens/admin/02-overview]] | ✅ |
| [[../screens/admin/03-restaurants]] | ✅ |
| [[../screens/admin/04-riders]] | ✅ |
| [[../screens/admin/05-transactions]] | ✅ **BARIDI settlements visible** |
| [[../screens/admin/06-restaurant-detail]] | ✅ |

## Phase 4 acceptance test (extends the golden path)

After [[../golden-path]] step 15:
```
16. Admin opens Overview → sees 1 completed order, revenue = totalCents,
    BARIDI settlement of (totalCents - platform fee).
17. Admin opens Transactions → sees the order + the settlement side-by-side.
18. Admin clicks Verify on the settlement → row flips to ✓ Verified.
19. Admin opens Riders → sees the test rider online (if still online).
20. Admin opens Restaurants → can see the test vendor's restaurant accepted.
```

## Cross-links

- [[../golden-path]] steps 16–20.
- [[../specs/api#9-admin]]
- [[../specs/api#10-health--meta]]
- [[../specs/design-system]] (the admin chrome uses the same tokens)