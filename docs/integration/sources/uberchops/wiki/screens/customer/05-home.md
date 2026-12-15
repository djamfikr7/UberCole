# 05 — Customer Home (restaurants)

> **The customer's home screen.** Greets them, shows their delivery location,
> search, category chips, and a grid of nearby restaurants. Tapping a card
> opens [[06-restaurant-detail]].

**Status:** 🟡 Phase 1 (read-only); ⚪ Phase 2 adds filters by promo / rating / ETA
**Reference:** `screens/UberChops.jpeg` row 1, col 2
**Image prompt:** `prompts-for-image-generation.md` §2.1.5

## Layout (390 × 844)

```
┌────────────────────────────────────────────────┐
│  📍 Ikeja, Lagos                       🛒 (2) │
│                                                │
│  Hello, Sarah 👋                               │
│  What are you craving today?                   │
│                                                │
│  ┌──────────────────────────────────────┐      │
│  │ 🔍  Search restaurants or dishes      │     │
│  └──────────────────────────────────────┘      │
│                                                │
│  [All stores]  [Deals near you]                │
│                                                │
│  Popular Restaurants           See all ›       │
│  ┌────────────┐  ┌────────────┐                │
│  │  [food]    │  │  [food]    │                │
│  │ Namaa's    │  │ Mama Joy's │                │
│  │ Pizza      │  │ Buka       │                │
│  │ ⭐ 4.6 1k  │  │ ⭐ 4.7 2k  │                │
│  │ 10–20 min  │  │ 15–25 min  │                │
│  │ Free       │  │ 200 دج     │                │
│  └────────────┘  └────────────┘                │
│                                                │
│  ┌────────────┐  ┌────────────┐                │
│  │  [food]    │  │  [food]    │                │
│  │ Cuisines   │  │  …         │                │
│  │ ⭐ 4.8 800 │  │            │                │
│  │ 20–30 min  │  │            │                │
│  │ 300 دج     │  │            │                │
│  └────────────┘  └────────────┘                │
│                                                │
│  [Home] [Orders] [Profile]                     │
└────────────────────────────────────────────────┘
```

## Components used

- `LocationRow` (chevron + address + cart icon with badge)
- `Greeting`
- `SearchInput`
- `TabRow` (pills)
- `CategoryChipsRow` (horizontal scroll)
- `RestaurantCard` (16:9 image + name + meta row + delivery fee)
- `BottomTabBar`

## Data

### API
- `GET /restaurants?lat=<user.lat>&lng=<user.lng>&status=accepted` → `{ restaurants }` with `distanceKm` populated
- Optional `?category=<id>` (Phase 2)
- Optional `?q=<query>` (Phase 2)

### Local state
```ts
{
  user: { firstName: string; address: string };
  restaurants: RestaurantWithDistance[];
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  cartCount: number;       // from cart store
}
```

### WS
- (none on this screen — restaurant list is read-only and refreshed on focus)

## User actions

| Action | UI feedback | API / navigation |
|---|---|---|
| Pull to refresh | Refresh spinner | Re-fetch `/restaurants` |
| Tap a category chip | Filter the grid | Optional `?category=` (Phase 2) |
| Tap a restaurant card | — | Push [[06-restaurant-detail]] with `restaurantId` |
| Tap **Search** | Open search overlay (Phase 2) | — |
| Tap cart icon | — | Push [[07-cart]] |
| Tap address row | — | Push [[04-address-capture]] to change |
| Tap bottom tab | — | Switch to [[09-orders-history]] or Profile |

## Empty / loading / error states

- **Loading:** skeleton cards (3 placeholders).
- **Empty:** "No restaurants nearby yet. Try changing your address." with a CTA.
- **Error:** toast + retry button.
- **Cart badge:** hidden when `cartCount === 0`.

## Accessibility

- Each card is `Pressable`, `accessibilityRole="button"`,
  `accessibilityLabel="Namaa's Pizza, rated 4.6, 10 to 20 minutes, free delivery"`.
- The screen reader announces the cart count on focus.

## Implementation notes

- The list is virtualized with `FlatList` (or `@shopify/flash-list` for perf).
- Distance / ETA are computed server-side via OSRM in Phase 1.
- Currency is DZD; use the formatter from `lib/money.ts`.

## Tests

- **Unit:** card press → router.push, pull-to-refresh.
- **Integration:** seed 3 restaurants, mock location, assert grid.
- **E2E:** [[../../golden-path]] step 4.

## Cross-links

- [[04-address-capture]]
- [[06-restaurant-detail]]
- [[07-cart]]
- [[09-orders-history]]
- [[../../specs/api#2-restaurants]]
- [[../../specs/design-system#0-tokens]]