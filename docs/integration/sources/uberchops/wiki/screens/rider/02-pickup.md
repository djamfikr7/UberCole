# 02 — Rider: Pickup

> **The rider is heading to the restaurant.** Map with the route from
> rider → restaurant → customer (preview). Stats at the top. A "Slide to
> pick up" pill at the bottom.

**Status:** 🟡 Phase 3
**Reference:** `screens/UberChops.jpeg` row 3, col 2 (Delivery Map)
**Image prompt:** `prompts-for-image-generation.md` §2.3.2

## Layout (390 × 844)

```
┌────────────────────────────────────────────────┐
│  ←  Order #UC-8F2A1          [Sliding]         │
│                                                │
│  ┌──────────────────────────────────────┐      │
│  │   [280 px map:                        │      │
│  │    🟢 rider (start) → 🟠 restaurant  │      │
│  │                    → 🔵 customer]    │      │
│  └──────────────────────────────────────┘      │
│                                                │
│  Distance 1.2 km   Earnings 935 دج   ETA 8 min  │
│                                                │
│  Customer                                      │
│  ┌──────────────────────────────────────┐      │
│  │ ┌────┐ Alex                            │     │
│  │ │avt │ +213 555 12 34 56   [📞 Call]   │     │
│  │ └────┘                                │     │
│  └──────────────────────────────────────┘      │
│                                                │
│  Items                                         │
│  • Jollof Rice × 1                             │
│  • Fried Rice × 1                             │
│                                                │
│  ┌──────────────────────────────────────┐      │
│  │ ◐ ─── Slide to pick up ────            │     │
│  └──────────────────────────────────────┘      │
└────────────────────────────────────────────────┘
```

## Components used

- `TopBar` (back + id + status pill)
- `LiveMap` (with 3 pins + polyline)
- `StatsRow` (distance / earnings / ETA)
- `CustomerCard` (avatar + name + Call)
- `ItemsList`
- `SlideToConfirm` (handle, label, action)

## Data

### API
- `POST /orders/:id/pickup` — flips a `pickedUpAt` timestamp on the order
- `GET /geo/route?fromLat=&fromLng=&toLat=&toLng=` (current → restaurant,
  and restaurant → customer previews)

### WS
- `rider:location` (the rider is broadcasting; nothing to subscribe here)

### Local state
```ts
{
  order: Order;
  riderLocation: { lat: number; lng: number } | null;
  pickupRoute: { distanceKm: number; durationMin: number; geometry: GeoJSONLineString };
  deliveryRoute: { distanceKm: number; durationMin: number; geometry: GeoJSONLineString };
  sliding: boolean;
}
```

## User actions

| Action | UI feedback | API |
|---|---|---|
| Tap **Call** | Opens dialer | `tel:+213...` |
| Slide **Slide to pick up** to the end | Pill animates to green; on 200, navigate to [[03-delivering]] | `POST /orders/:id/pickup` |
| Tap **←** | — | Back to [[01-available]] (order remains assigned) |

## Empty / loading / error states

- **Loading:** skeleton map + skeleton card.
- **Pickup failed (409):** "This order was reassigned. Returning to list." → [[01-available]].
- **No GPS fix:** "Waiting for location…" (slide-to-pickup disabled).

## Accessibility

- Slide-to-pickup has an alternative "Tap to confirm pickup" button for
  users who can't drag (a11y).
- Map has a hidden list view of waypoints.

## Implementation notes

- The rider's location is being broadcast every 60 s by the background
  service (Phase 5) or a foreground timer (Phase 1). On this screen, the
  timer is more frequent (every 10 s) for a smoother pin animation.
- The "Slide to pick up" handle uses `react-native-reanimated`; the spring
  snaps back if released mid-slide, and the action fires on full swipe.

## Tests

- **Unit:** slide-to-confirm threshold, route polyline decode.
- **E2E:** [[../../golden-path]] step 13.

## Cross-links

- [[01-available]] (previous)
- [[03-delivering]] (next)
- [[../customer/10-order-tracking]] (rider pin is animated here too)
- [[../../specs/api#4-orders]]
- [[../../specs/api#7-geo]]