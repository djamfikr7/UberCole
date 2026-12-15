# 10 — Live order tracking

> **The most "alive" screen in the app.** Shows the live map with
> restaurant / customer / rider pins, the ETA card, the order stepper,
> the rider card, and the order summary. All driven by WebSocket events.

**Status:** 🟡 **Phase 2** (initial render is REST; updates are WS)
**Reference:** `screens/UberChops.jpeg` row 1, col 5
**Image prompt:** `prompts-for-image-generation.md` §2.1.10

## Layout (390 × 844)

```
┌────────────────────────────────────────────────┐
│  ←  Order #UC-8F2A1          [Delivering]      │
│                                                │
│  ┌──────────────────────────────────────┐      │
│  │   [280 px map with 3 pins + polyline] │      │
│  │   🟠 restaurant    🔵 customer        │     │
│  │   🟢 rider (animated)                 │     │
│  │                          ┌──────────┐ │      │
│  │                          │ 8–10 min │ │      │
│  │                          │  ETA     │ │      │
│  │                          └──────────┘ │      │
│  └──────────────────────────────────────┘      │
│                                                │
│  ●━━●━━●━━○  Placed · Accepted · Out · Delivered │
│                                                │
│  ┌──────────────────────────────────────┐      │
│  │ ┌────┐ Prince                          │     │
│  │ │avt │ Rider · ⭐ 4.9                   │     │
│  │ │    │ [Call]  [Message]                │     │
│  │ └────┘                                │     │
│  └──────────────────────────────────────┘      │
│                                                │
│  Order summary                                 │
│  ┌──────────────────────────────────────┐      │
│  │ Jollof Rice × 1          450 دج        │     │
│  │ Fried Rice × 1          400 دج        │     │
│  │ Subtotal                850 دج        │     │
│  │ Delivery                  0 دج        │     │
│  │ Service fee              85 دج        │     │
│  │ Total                   935 دج        │     │
│  └──────────────────────────────────────┘      │
│                                                │
│  Help                                          │
└────────────────────────────────────────────────┘
```

## Components used

- `TopBar` (back + order id + status pill)
- `LiveMap` (280 px, Leaflet+OSM in Phase 1, Google Maps in Phase 5)
- `EtaCard` (floating on the map)
- `Stepper` (4 dots, connecting line)
- `RiderCard` (avatar + name + rating + Call/Message)
- `OrderSummary` (line items + totals)
- `HelpLink`

## Data

### API
- `GET /orders/:id` → `{ order, restaurant, rider? }` (initial render)
- `GET /geo/route?fromLat=&fromLng=&toLat=&toLng=` → `{ geometry, distanceKm, durationMin }` (polyline)

### WS events (subscribed on mount, room `order:<orderId>`)
| Event | UI effect |
|---|---|
| `order:status { orderId, status }` | Update status pill + stepper |
| `order:assigned { orderId, rider }` | Set the rider card; show "rider assigned" |
| `rider:location { orderId, lat, lng, recordedAt }` | Animate rider pin; recompute ETA from `/geo/route` debounced 5 s |

### Local state
```ts
{
  order: Order;
  restaurant: { lat: number; lng: number; name: string };
  rider: { id: string; firstName: string; phone: string; avatarUrl?: string; rating?: number } | null;
  riderLocation: { lat: number; lng: number; recordedAt: string } | null;
  polyline: GeoJSONLineString | null;
  etaMin: number | null;
  status: OrderStatus;
}
```

## User actions

| Action | UI feedback | API / navigation |
|---|---|---|
| Tap **Call** | Opens dialer with the rider's phone | `tel:+213...` |
| Tap **Message** | Opens SMS composer | `sms:+213...` |
| Tap **Help** | Bottom sheet with FAQ + "Contact support" link | (out of scope for v1: opens mailto) |
| Tap **←** | — | Back to [[09-orders-history]] |

## Empty / loading / error states

- **Loading:** skeleton map + skeleton stepper.
- **Order not found (404):** "This order is no longer available." with a Back button.
- **WS disconnected:** banner "Reconnecting…" at top; auto-reconnect with backoff.
- **No rider assigned yet:** "Waiting for a rider to accept your order." in place of rider card.

## Accessibility

- The map has a hidden list view of the route waypoints for screen readers.
- Stepper announces "Step 3 of 4: out for delivery."
- Status pill is announced on every WS update via `accessibilityLiveRegion="polite"`.

## Implementation notes

- On mount, subscribe to `order:<orderId>` room; on unmount, unsubscribe.
- The rider pin animates between consecutive `rider:location` events using
  `react-native-reanimated`. Don't snap — interpolate over 1 s.
- ETA is recomputed by calling `/geo/route` from `riderLocation` to the
  customer's `deliveryLat/Lng` — debounced 5 s to avoid hammering the
  OSRM public endpoint.
- When `orderStatus === COMPLETED`, the screen flips to a "Delivered — thanks!
  Pay the rider in cash (دج935)" banner; in v1 this is a confirmation
  message because payment is implicit in COD (see [[../../specs/payments]]).
- The polyline is decoded from GeoJSON and rendered as an SVG path on the
  map; OSRM returns `geometry.coordinates` as `[lng, lat][]`.

## Tests

- **Unit:** stepper state machine, ETA formatting.
- **Integration:** seed order + rider location; open WS; assert events.
- **E2E:** [[../../golden-path]] step 12.

## Cross-links

- [[08-checkout]] (origin of this order)
- [[09-orders-history]] (parent list)
- [[../rider/02-pickup]] (the rider's mirror screen at this point)
- [[../rider/03-delivering]] (the rider's screen during delivery — this triggers COD confirmation)
- [[../../specs/api#4-orders]]
- [[../../specs/realtime]]
- [[../../specs/data-model#3-state-machines]]
- [[../../adapters/maps]]