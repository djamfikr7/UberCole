# 02 — Admin Overview (dashboard)

> **The admin home.** KPIs, revenue chart, recent transactions. All live
> (KPIs refresh every 30 s; transactions refresh on focus).

**Status:** 🟡 Phase 4
**Reference:** `screens/UberChops.jpeg` row 4 (Admin Web)
**Image prompt:** `prompts-for-image-generation.md` §2.4.2

## Layout (1440 × 900)

```
┌────────────────────────────────────────────────────────────────────────┐
│ UberChops Admin            [Search restaurants, riders, orders…]  🔔3 👤│
├──────────┬─────────────────────────────────────────────────────────────┤
│ Overview │  KPIs                                                      │
│ Restaurants│ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐        │
│ Riders   │ │Revenue   │ │Orders    │ │Restaurants│ │Riders    │        │
│ Trans-   │ │125 480 دج│ │1 245     │ │52         │ │98        │        │
│ actions │ │+12%      │ │+8%       │ │+2         │ │-1        │        │
│ Settings │ └──────────┘ └──────────┘ └──────────┘ └──────────┘        │
│          │                                                              │
│          │  Revenue, last 30 days                                       │
│          │  ┌────────────────────────────────────────────────────────┐  │
│          │  │     [line chart, gradient blue fill]                  │  │
│          │  │  9 638 ──── 55 360 ──── 55 360 ──── 25 470            │  │
│          │  │  Feb ── Mar ── Apr ── May ── Jun ── …                 │  │
│          │  └────────────────────────────────────────────────────────┘  │
│          │                                                              │
│          │  Recent transactions                                         │
│          │  ┌────────────────────────────────────────────────────────┐  │
│          │  │ #      │ Customer │ Restaurant │ Amount │ Status │ Date │  │
│          │  ├────────────────────────────────────────────────────────┤  │
│          │  │ 1000   │ Alex     │ Mama Joy's │ 935 دج │ [Paid] │ …  │  │
│          │  │ 999    │ John     │ Namaa's    │ 650 دج │ [Paid] │ …  │  │
│          │  │ 998    │ Samir    │ Cuisines   │ 750 دج │ [Paid] │ …  │  │
│          │  │ 997    │ Amine    │ Mama Joy's │ 480 دج │ [Failed│ …  │  │
│          │  └────────────────────────────────────────────────────────┘  │
└──────────┴─────────────────────────────────────────────────────────────┘
```

## Components used

- `AdminTopBar` (logo + search + bell + avatar)
- `AdminSidebar`
- `KpiCard` × 4
- `LineChartCard` (30-day revenue)
- `TransactionsTable` (top 10)

## Data

### API
- `GET /admin/analytics/overview` →
  ```ts
  {
    kpis: {
      revenueCents: number;
      orders: number;
      activeRestaurants: number;
      activeRiders: number;
      deltas: {
        revenuePct: number;
        ordersPct: number;
        restaurantsPct: number;
        ridersPct: number;
      };
    };
    chart: { date: string; revenueCents: number }[];   // 30 days
    recentTransactions: TransactionRow[];
  }
  ```
- `GET /admin/transactions?limit=10` (or nested in overview)

### WS (subscribed `role:admin`)
- `settlement:created { settlementId }` → toast "New settlement recorded"
- `rider:online { riderId, isOnline }` → live rider count

### Local state
```ts
{
  kpis: Kpis;
  chart: ChartPoint[];
  recentTransactions: TransactionRow[];
  refreshing: boolean;
}
```

## User actions

| Action | UI feedback | API / navigation |
|---|---|---|
| Hover a KPI card | Subtle lift | — |
| Tap a KPI card | Navigate to the related page (Restaurants / Riders / Transactions) | — |
| Tap **Search** | Open search overlay (Phase 4.1) | — |
| Tap **🔔** | Open notifications dropdown | — |
| Tap a transaction row | Open detail modal | — |
| Click sidebar link | Switch page | Push route |

## Empty / loading / error states

- **Loading:** KPI skeletons + chart skeleton + table skeleton.
- **No data yet (fresh deploy):** chart shows a flat line at 0; "No revenue
  in the last 30 days." KPIs show 0 with no delta.
- **Error:** toast + retry.

## Accessibility

- Charts have a tabular data alternative (`<table>` in the markup, hidden
  visually, exposed to screen readers).
- KPI cards have `accessibilityLabel="Total revenue 125 480 dinars, up 12 percent from last period"`.

## Implementation notes

- Charts: **Recharts** (MIT, no account needed) or `visx` in Phase 1.
- All numbers use `font-variant-numeric: tabular-nums` so columns align.
- The "Active riders" KPI is computed as "online in the last 5 minutes" —
  not "ever registered" — to match the operational meaning.

## Tests

- **Unit:** KPI delta computation, chart data shape.
- **E2E:** [[../../golden-path]] step 16 (admin sees revenue).

## Cross-links

- [[01-login]]
- [[03-restaurants]]
- [[04-riders]]
- [[05-transactions]]
- [[../../specs/api#9-admin]]
- [[../../phases/4-admin-observability]]