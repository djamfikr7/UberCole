# 06 — Restaurant detail

> **All the info + the menu for one restaurant.** The customer scrolls
> dishes and adds to cart. The sticky bottom bar shows the running cart total.

**Status:** 🟡 Phase 1 (read-only menu); ⚪ Phase 2 adds add-to-cart
**Reference:** `screens/UberChops.jpeg` row 1, col 3
**Image prompt:** `prompts-for-image-generation.md` §2.1.6

## Layout (390 × 844)

```
┌────────────────────────────────────────────────┐
│  ←                                  ♡          │
│  ┌──────────────────────────────────────┐      │
│  │   [220px hero image of jollof rice]  │      │
│  └──────────────────────────────────────┘      │
│                                                │
│  Mama Joy's Buka                               │
│  ⭐ 4.7  2k reviews  •  15–25 min  •  🟢 Open   │
│  We serve the best smoky jollof in Algiers.    │
│                                                │
│  [Menu]  Reviews  Info                         │
│                                                │
│  [All] [Mains] [Sides] [Drinks] [Desserts]     │
│                                                │
│  ┌──────────────────────────────────────┐      │
│  │ ┌────┐ Jollof Rice                    │     │
│  │ │img │ Smoky party-style jollof       │     │
│  │ │    │                  450 دج   [+] │     │
│  │ └────┘                                │     │
│  └──────────────────────────────────────┘      │
│  ┌──────────────────────────────────────┐      │
│  │ ┌────┐ Fried Rice                     │     │
│  │ │img │ Basmati with mixed veg         │     │
│  │ │    │                  400 دج   [+] │     │
│  │ └────┘                                │     │
│  └──────────────────────────────────────┘      │
│                                                │
│ ┌──────────────────────────────────────────┐   │
│ │ View cart (2)  ·  850 دج           ›     │   │
│ └──────────────────────────────────────────┘   │
└────────────────────────────────────────────────┘
```

## Components used

- `TopBar` (transparent over hero, then solid on scroll)
- `HeroImage` (220 px, parallax on scroll)
- `MetaRow` (rating, ETA, open pill)
- `TabsRow` (Menu / Reviews / Info)
- `CategoryChipsRow`
- `DishCard` (80 px thumb + name + price + "+" button)
- `StickyCartBar` (count + total + chevron)

## Data

### API
- `GET /restaurants/:id` → `{ restaurant, menu: Dish[] }`
- WS: none

### Local state
```ts
{
  restaurant: Restaurant;
  dishes: Dish[];
  activeCategory: DishCategory | 'ALL';
  cart: { dishId: string; qty: number }[];   // local; cleared on restaurant switch
  adding: string | null;                      // dishId while POSTing (Phase 2)
}
```

## User actions

| Action | UI feedback | API / navigation |
|---|---|---|
| Tap tab (Menu/Reviews/Info) | Switch content section | — |
| Tap a category chip | Filter dishes | — |
| Tap "+" on a dish | Bump qty in cart; update sticky bar; brief haptic | local + (Phase 2) `POST /cart/items` |
| Tap sticky cart bar | — | Push [[07-cart]] |
| Tap ♡ (favorite) | (Phase 5) | — |
| Tap ← | — | Back to [[05-home]] |

## Empty / loading / error states

- **Loading menu:** skeleton dish cards (3 placeholders).
- **No dishes in category:** muted "No dishes in this category yet."
- **Restaurant closed (isOpen=false):** grey "Closed" pill, sticky bar replaced
  with "This restaurant is currently closed."

## Accessibility

- Dish card's "+" button is `accessibilityLabel="Add Jollof Rice to cart, 450 dinars"`.
- Sticky bar announces the running total on update.

## Implementation notes

- The cart is a Zustand store keyed by `restaurantId`; switching restaurants
  in [[05-home]] clears it (with a confirm modal if items exist).
- Sold-out dishes show a red "Sold out" pill and the "+" is disabled.
- Price is `Intl.NumberFormat('ar-DZ', { style: 'currency', currency: 'DZD', maximumFractionDigits: 0 })`.

## Tests

- **Unit:** filter by category, add to cart, sticky bar total.
- **Integration:** seed restaurant + dishes, assert list.
- **E2E:** [[../../golden-path]] step 5.

## Cross-links

- [[05-home]]
- [[07-cart]]
- [[../../specs/api#2-restaurants]]
- [[../../specs/design-system]]