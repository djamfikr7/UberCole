# 05 — Vendor history

> **Past orders and today's revenue.** Read-only summary.

**Status:** 🟡 Phase 3
**Reference:** `prompts-for-image-generation.md` §2.2.5

## Layout (390 × 844)

```
┌────────────────────────────────────────────────┐
│  ←  History                                    │
│                                                │
│  ┌──────────────────────────────────────┐      │
│  │ Today's revenue                       │     │
│  │ 4 850 دج   [+12% vs yesterday]       │     │
│  │ 18 orders                              │     │
│  └──────────────────────────────────────┘      │
│                                                │
│  [Today] [Yesterday] [This week]               │
│                                                │
│  ┌──────────────────────────────────────┐      │
│  │ #UC-8F2A0   Alex      10:42  935 دج   │     │
│  │                            [Completed]│     │
│  └──────────────────────────────────────┘      │
│  ┌──────────────────────────────────────┐      │
│  │ #UC-8F2A9   John      10:15  450 دج   │     │
│  │                            [Completed]│     │
│  └──────────────────────────────────────┘      │
│  ┌──────────────────────────────────────┐      │
│  │ #UC-8F2A8   Samir     09:55  680 دج   │     │
│  │                            [Rejected] │     │
│  └──────────────────────────────────────┘      │
└────────────────────────────────────────────────┘
```

## Components used

- `TopBar`
- `SummaryCard` (revenue + delta + order count)
- `DateChipsRow`
- `OrderRow` (compact: id + customer + time + total + status pill)

## Data

### API
- `GET /orders?role=vendor&status=COMPLETED&from=<date>&to=<date>` → `{ orders }`
- (Revenue computed client-side from `totalCents`)

### Local state
```ts
{
  range: 'TODAY' | 'YESTERDAY' | 'WEEK';
  orders: Order[];
  totals: { revenueCents: number; orderCount: number; deltaPct: number };
}
```

## User actions

| Action | UI feedback | API |
|---|---|---|
| Tap a date chip | Refetch | Re-`GET /orders` with new range |
| Tap a row | Open detail modal | — |

## Empty / loading / error states

- **No orders in range:** muted "No orders in this period."

## Accessibility

- Summary card is `accessibilityRole="summary"`; delta colour isn't the only
  signal — the arrow and "+12%" text are announced too.

## Implementation notes

- Delta is computed by comparing the current range to the previous equivalent
  range (today vs yesterday, this week vs last week).
- Revenue sums `totalCents` for orders with `paymentStatus=SUCCESSFUL` (COD
  flips on delivery).

## Tests

- **Unit:** date range math, delta computation.
- **E2E:** [[../../golden-path]] step 16 (admin sees this).

## Cross-links

- [[01-orders]] (active list)
- [[../../specs/api#4-orders]]
- [[../admin/05-transactions]]