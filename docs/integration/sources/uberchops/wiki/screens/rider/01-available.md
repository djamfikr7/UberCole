# 01 — Rider: Available orders

> **The rider's home screen.** Online toggle at the top; below it, a list
> of `OUT_FOR_DELIVERY` orders near them. Tap an order card to see details
> and claim.

**Status:** 🟡 Phase 3
**Reference:** `screens/UberChops.jpeg` row 3, col 1 (Available Orders)
**Image prompt:** `prompts-for-image-generation.md` §2.3.1

## Layout (390 × 844)

```
┌────────────────────────────────────────────────┐
│  ← 📍 Hydra, Alger              [🟢 Online  ◐] │
│                                                │
│  Available orders                              │
│  Showing 1 order near you                      │
│                                                │
│  ┌──────────────────────────────────────┐      │
│  │  Order #UC-8F2A1                    │      │
│  │  Mama Joy's Buka                    │      │
│  │  📍 1.2 km away                      │      │
│  │  ⏱  Pickup in 5 min                  │      │
│  │  💰 935 دج payout                    │      │
│  │  ┌─────────────────────────────────┐ │      │
│  │  │            Accept              │ │      │
│  │  └─────────────────────────────────┘ │      │
│  └──────────────────────────────────────┘      │
│                                                │
│  No more orders right now                      │
│                                                │
│  Tip: stay online to see more orders in        │
│  real time.                                    │
│                                                │
│  [Home] [History] [Profile]                    │
└────────────────────────────────────────────────┘
```

## Components used

- `LocationRow` (chevron + city + Online toggle pill)
- `SectionTitle`
- `AvailableOrderCard` (id + restaurant + distance + ETA + payout + Accept)
- `EmptyState`
- `BottomTabBar`

## Data

### API
- `PATCH /riders/me/online { isOnline: bool }`
- `GET /riders/available-orders?lat=&lng=` → `{ orders: OrderWithDistance[] }` (sorted by distance)
- `POST /orders/:id/claim`

### WS (subscribed `user:<riderId>` and `role:rider`)
- `order:status { orderId, status: 'OUT_FOR_DELIVERY' }` → new card appears
- `order:assigned { orderId, rider: { ... self ... } }` (Phase 3.1) — when you
  claim, this is your confirmation; navigate to [[02-pickup]]
- `order:assigned { orderId, rider: { ... other ... } }` → another rider got
  it; remove the card optimistically

### Local state
```ts
{
  isOnline: boolean;
  orders: AvailableOrder[];
  claiming: string | null;   // orderId
  location: { lat: number; lng: number } | null;
}
```

## User actions

| Action | UI feedback | API |
|---|---|---|
| Tap **Online** toggle | Spinner; pill colour flips; broadcasts to admin room | `PATCH /riders/me/online` |
| Tap **Accept** | Spinner on the card; on 200, navigate to [[02-pickup]] | `POST /orders/:id/claim` |
| Tap location row | — | Open location picker (Phase 2.1) |
| Pull to refresh | Spinner | Re-fetch `/riders/available-orders` |

## Empty / loading / error states

- **Offline:** "You're offline. Toggle on to see orders." (cards hidden)
- **Online but no orders:** "No orders right now. We'll ping you when one arrives."
- **Loading:** skeleton card.

## Status / payout logic

- **Payout** = `order.totalCents` minus platform fee (e.g. 15 % in v1; configurable).
  Server returns `payoutCents` on the order so the client doesn't recompute.
- **Distance** is from the rider's last known location to the restaurant.
- **ETA pickup** = `/geo/route` duration from rider to restaurant.

## Accessibility

- Online toggle announces "Online, you'll receive orders" / "Offline, you won't receive orders".
- The pulsing blue border on the card is visual only; screen readers get the
  full card content.

## Implementation notes

- The "Accept" call must be idempotent at the API level: if two riders tap
  Accept simultaneously, only the first 200s; the other gets 409
  (`STATE_TRANSITION_INVALID`). The client treats 409 as "lost the race" and
  removes the card with a toast.
- When the rider toggles online, the app requests a fresh location fix.

## Tests

- **Unit:** distance sort, online state, payout display.
- **Integration:** seed order, mock location, claim, assert 200.
- **E2E:** [[../../golden-path]] step 13.

## Cross-links

- [[02-pickup]] (next screen)
- [[../customer/10-order-tracking]] (customer sees the rider on the map)
- [[../../specs/api#5-riders]]
- [[../../specs/realtime]]