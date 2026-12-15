# 01 — Vendor Orders (incoming)

> **The vendor's home screen.** Lists active orders for their restaurant,
> with Accept / Reject / Ready actions. Real-time via WebSocket.

**Status:** 🟡 Phase 3
**Reference:** `screens/UberChops.jpeg` row 2, col 1 (Incoming Orders)
**Image prompt:** `prompts-for-image-generation.md` §2.2.1

## Layout (390 × 844)

```
┌────────────────────────────────────────────────┐
│  📍 Mama Joy's Buka              🟢 Open  ◐     │
│                                                │
│  Orders                                        │
│  [Active (2)] [History]                        │
│                                                │
│  Today                                         │
│  ┌──────────────────────────────────────┐      │
│  │ #UC-8F2A1                  [Awaiting]│      │
│  │ Alex                                   │     │
│  │ 2 items · 935 دج · 2 min ago          │     │
│  │ ┌──────────────┐ ┌──────────────┐     │      │
│  │ │   Accept     │ │   Reject     │     │      │
│  │ └──────────────┘ └──────────────┘     │      │
│  └──────────────────────────────────────┘      │
│  ┌──────────────────────────────────────┐      │
│  │ #UC-8F2A2           [In progress]     │      │
│  │ John                                   │     │
│  │ 1 item · 450 دج · 5 min ago            │     │
│  │ ┌──────────────────────────────────┐  │      │
│  │ │         Ready for pickup         │  │      │
│  │ └──────────────────────────────────┘  │      │
│  └──────────────────────────────────────┘      │
│                                                │
│  [Home] [Menu] [History] [Profile]             │
└────────────────────────────────────────────────┘
```

## Components used

- `LocationRow` (restaurant name + Open/Closed toggle)
- `TabsRow` (Active / History)
- `OrderCard` (id + customer + items + total + time + status + actions)
- `BottomTabBar`

## Data

### API
- `GET /orders?status=ACCEPTED` (vendor scope)
- `POST /orders/:id/accept`
- `POST /orders/:id/reject`
- `POST /orders/:id/ready`

### WS (subscribed `restaurant:<id>` room)
- `order:created { order }` → prepend to the list
- `order:status { orderId, status }` → update row

### Local state
```ts
{
  restaurant: { id: string; isOpen: boolean };
  activeTab: 'ACTIVE' | 'HISTORY';
  orders: Order[];
  submitting: string | null;   // orderId
}
```

## User actions

| Action | UI feedback | API |
|---|---|---|
| Tap **Open/Closed** toggle | Updates restaurant; broadcasts via WS | `PATCH /restaurants/:id { isOpen }` |
| Tap **Accept** | Spinner on the row; on success, status pill flips | `POST /orders/:id/accept` |
| Tap **Reject** | Confirm modal; on confirm, row removes | `POST /orders/:id/reject { reason? }` |
| Tap **Ready for pickup** | Spinner; on success, row moves to "in progress" then disappears (now with a rider) | `POST /orders/:id/ready` |
| Tap **History** tab | Switch tab | — |
| Tap a row (no actions) | (Phase 2.1) Open detail modal | — |

## Empty / loading / error states

- **No active orders:** "No active orders right now. We'll ping you when one arrives."
- **Restaurant pending approval:** "Your restaurant is approved first. Create your menu." (Phase 1; the rest of the flow is locked until admin approval).
- **Restaurant closed (isOpen=false):** banner "You're closed. New orders won't arrive."

## Status pill mapping

| Order `orderStatus` | Pill |
|---|---|
| `PENDING` | warn (amber) — "Awaiting" |
| `ACCEPTED` | accent (blue) — "In progress" |
| `OUT_FOR_DELIVERY`, `DELIVERING` | accent — disappears from active (now rider's) |
| `COMPLETED` | ok (green) — in History |
| `REJECTED` | bad (red) — in History |

## Accessibility

- Accept/Reject buttons announce their action; status changes are announced
  via `accessibilityLiveRegion="polite"`.

## Implementation notes

- The vendor app uses the same Expo Router stack as the customer app, gated
  on `userType=VENDOR`. The post-login route is `(vendor)/index`.
- The restaurant's `isOpen` toggle is the master switch: when off, no orders
  arrive (the customer-facing list filters them out).

## Tests

- **Unit:** status pill mapping, optimistic updates.
- **E2E:** [[../../golden-path]] steps 11–12.

## Cross-links

- [[03-dishes]] (Menu tab)
- [[05-history]] (History tab)
- [[../customer/08-checkout]] (the source of `order:created`)
- [[../../specs/api#4-orders]]
- [[../../specs/realtime]]
- [[../../phases/3-vendor-rider-realtime]]