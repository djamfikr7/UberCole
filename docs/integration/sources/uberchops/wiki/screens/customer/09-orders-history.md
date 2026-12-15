# 09 — Orders history

> **List of all the customer's past and active orders.** Tap an active row
> to re-open [[10-order-tracking]].

**Status:** 🟡 Phase 2
**Reference:** `prompts-for-image-generation.md` §2.1.9

## Layout (390 × 844)

```
┌────────────────────────────────────────────────┐
│  Your orders                                   │
│                                                │
│  [All] [Active] [Delivered] [Cancelled]        │
│                                                │
│  ┌──────────────────────────────────────┐      │
│  │ ┌────┐ Mama Joy's Buka      [Active]│      │
│  │ │img │ Jollof × 1, Drink × 1          │     │
│  │ └────┘ 935 دج   2 min ago  Track ›   │     │
│  └──────────────────────────────────────┘      │
│  ┌──────────────────────────────────────┐      │
│  │ ┌────┐ Namaa's Pizza   [Delivered]   │      │
│  │ │img │ Pizza × 1                      │     │
│  │ └────┘ 650 دج   Yesterday             │     │
│  └──────────────────────────────────────┘      │
│  ┌──────────────────────────────────────┐      │
│  │ ┌────┐ Cuisines       [Cancelled]    │      │
│  │ │img │ Burger × 1, Fries × 1         │      │
│  │ └────┘ 750 دج   3 days ago           │     │
│  └──────────────────────────────────────┘      │
│                                                │
│  [Home] [Orders] [Profile]                     │
└────────────────────────────────────────────────┘
```

## Components used

- `FilterChipsRow`
- `OrderCard` (thumb + restaurant name + summary + status pill + price + time)
- `BottomTabBar`

## Data

### API
- `GET /orders?role=customer` → `{ orders: Order[] }` (the server scopes by `req.user.id`)
- WS: none (this screen is refreshed on focus)

### Local state
```ts
{
  filter: 'ALL' | 'ACTIVE' | 'DELIVERED' | 'CANCELLED';
  orders: Order[];
  loading: boolean;
  error: string | null;
}
```

## User actions

| Action | UI feedback | API / navigation |
|---|---|---|
| Tap a filter chip | Refilter the list | (client-side) |
| Tap an active row | — | Push [[10-order-tracking]] |
| Tap a delivered row | — | Push [[10-order-tracking]] in read-only mode |
| Tap **Track** link | — | Same as tap row |
| Pull to refresh | Spinner | Re-fetch `/orders` |

## Empty / loading / error states

- **Loading:** skeleton cards (3 placeholders).
- **Empty:** "You haven't ordered yet. Browse restaurants" → [[05-home]].
- **Filter has 0 results:** muted "No orders in this category."

## Status pill mapping

| Order `orderStatus` | Pill colour |
|---|---|
| `PENDING`, `ACCEPTED`, `OUT_FOR_DELIVERY`, `DELIVERING` | accent (blue) — "Active" |
| `COMPLETED` | ok (green) — "Delivered" |
| `REJECTED` | bad (red) — "Cancelled" |

## Accessibility

- Each row announces: "Mama Joy's Buka, active, Jollof and a drink, 935 dinars, 2 minutes ago, track order."
- The **Track** action is also reachable as a separate `accessibilityRole="button"`.

## Implementation notes

- Time is relative ("2 min ago") using `Intl.RelativeTimeFormat('en', { numeric: 'auto' })`
  in the client; the DB stores UTC.
- Filter is purely client-side in Phase 2 (server already returns scoped list).

## Tests

- **Unit:** status pill mapping, filter logic.
- **E2E:** [[../../golden-path]] step 14 (verify the order appears).

## Cross-links

- [[05-home]]
- [[10-order-tracking]]
- [[../../specs/api#4-orders]]