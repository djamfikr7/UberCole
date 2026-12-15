# 03 — Admin Restaurants

> **Approve / reject restaurants.** Filter by status; inline action buttons;
> tap a row to open [[06-restaurant-detail]].

**Status:** 🟡 Phase 4
**Reference:** `prompts-for-image-generation.md` §2.4.3

## Layout (1440 × 900)

```
┌────────────────────────────────────────────────────────────────────────┐
│ UberChops Admin                                                         │
├──────────┬─────────────────────────────────────────────────────────────┤
│          │  Restaurants                                  [+ New (n/a)] │
│          │  [All 24] [Pending 3] [Accepted 21] [Rejected 0]            │
│          │  🔍 [Search restaurants…]                                    │
│          │                                                              │
│          │  ┌────────────────────────────────────────────────────────┐  │
│          │  │ Restaurant │ Vendor  │ Status  │ Open │ Submitted │ Act│  │
│          │  ├────────────────────────────────────────────────────────┤  │
│          │  │ Mama Joy's │ Solomon │ [Accept]│ ● on │ 2d ago    │ V │  │
│          │  │ Namaa's    │ Karim   │ [Accept]│ ● on │ 5d ago    │ V │  │
│          │  │ Cuisines   │ Yacine  │ [Pend]  │ ○ off│ 1d ago    │ V A R│ │
│          │  │ SushiTime  │ Lina    │ [Pend]  │ ○ off│ 3h ago    │ V A R│ │
│          │  │ Phở 24     │ Hung    │ [Pend]  │ ○ off│ 8h ago    │ V A R│ │
│          │  └────────────────────────────────────────────────────────┘  │
└──────────┴─────────────────────────────────────────────────────────────┘
```

## Components used

- `AdminTopBar`
- `AdminSidebar`
- `FilterChipsRow`
- `SearchInput`
- `RestaurantsTable` (avatar, name, vendor, status pill, open toggle, date, actions)
- `SidePanel` ([[06-restaurant-detail]] opens here on row click)

## Data

### API
- `GET /admin/restaurants?status=&q=` → `{ restaurants }`
- `POST /admin/restaurants/:id/accept`
- `POST /admin/restaurants/:id/reject` (body `{ reason? }`)
- `PATCH /restaurants/:id` (admin override)

### Local state
```ts
{
  filter: 'ALL' | 'PENDING' | 'ACCEPTED' | 'REJECTED';
  query: string;
  restaurants: RestaurantWithVendor[];
  submitting: string | null;   // restaurantId
  panelRestaurantId: string | null;
}
```

## User actions

| Action | UI feedback | API |
|---|---|---|
| Tap a status chip | Filter | (client-side) |
| Type in search | Debounced filter | (client-side) |
| Tap **Accept** on a pending row | Spinner; row's pill flips to green | `POST /admin/restaurants/:id/accept` |
| Tap **Reject** | Confirm modal with reason input | `POST /admin/restaurants/:id/reject` |
| Tap a row | Open [[06-restaurant-detail]] side panel | — |

## Empty / loading / error states

- **No restaurants match:** muted "No restaurants in this category."
- **Submitting:** row's action buttons disabled with spinner.

## Accessibility

- Action buttons announce "Approve Mama Joy's Buka" / "Reject Mama Joy's Buka".
- The table has `role="grid"`; columns have `aria-sort` where applicable.

## Implementation notes

- Accepting a restaurant is immediate — the vendor gets a WS notification
  (Phase 5) and can start toggling `isOpen=true` to receive orders.
- Rejecting requires a reason (optional but encouraged); the reason is stored
  on the Restaurant row (Phase 4.1) and shown to the vendor.

## Tests

- **Unit:** filter + search logic, optimistic accept.
- **E2E:** [[../../golden-path]] step 8 (admin approves a vendor).

## Cross-links

- [[02-overview]] (KPIs include restaurant count)
- [[06-restaurant-detail]] (drill-down)
- [[../vendor/02-create-restaurant]] (vendor's source)
- [[../../specs/api#9-admin]]