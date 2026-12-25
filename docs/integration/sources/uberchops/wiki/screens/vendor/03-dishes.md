# 03 — Vendor dishes (menu)

> **The vendor's menu manager.** List of dishes with a sold-out toggle
> and an Add button.

**Status:** 🟡 Phase 3
**Reference:** `prompts-for-image-generation.md` §2.2.3
**Image prompt:** `prompts-for-image-generation.md` §2.2.3

## Layout (390 × 844)

```
┌────────────────────────────────────────────────┐
│  ←  Menu                          [+ Add dish] │
│                                                │
│  [All] [Mains] [Sides] [Drinks] [Desserts]     │
│                                                │
│  ┌──────────────────────────────────────┐      │
│  │ ┌────┐ Jollof Rice          450 دج   │      │
│  │ │img │ Mains                [○ off]  │      │
│  │ └────┘                          ✎   │      │
│  └──────────────────────────────────────┘      │
│  ┌──────────────────────────────────────┐      │
│  │ ┌────┐ Fried Rice           400 دج   │      │
│  │ │img │ Mains                [○ off]  │      │
│  │ └────┘                          ✎   │      │
│  └──────────────────────────────────────┘      │
│  ┌──────────────────────────────────────┐      │
│  │ ┌────┐ Plantain            150 دج    │      │
│  │ │img │ Sides                [● on]   │      │
│  │ └────┘ [Sold out red badge]      ✎   │      │
│  └──────────────────────────────────────┘      │
│                                                │
│  [Home] [Menu] [History] [Profile]             │
└────────────────────────────────────────────────┘
```

## Components used

- `TopBar`
- `CategoryChipsRow`
- `DishCard` (thumb + name + price + sold-out toggle + edit icon)
- `FAB` (floating "+ Add dish")
- `BottomTabBar`

## Data

### API
- `GET /restaurants/:id/dishes` → `{ dishes }`
- `PATCH /dishes/:id/sold-out { isSoldOut: bool }`
- `PATCH /dishes/:id` (edit, opens [[04-add-dish]] in edit mode)
- `DELETE /dishes/:id`

### WS
- `dish:sold-out { dishId, isSoldOut }` → sync toggle if multiple devices

### Local state
```ts
{
  dishes: Dish[];
  activeCategory: DishCategory | 'ALL';
  toggling: string | null;   // dishId
}
```

## User actions

| Action | UI feedback | API |
|---|---|---|
| Tap a category chip | Filter | — |
| Tap sold-out toggle | Spinner; optimistic update | `PATCH /dishes/:id/sold-out` |
| Tap edit icon | — | Push [[04-add-dish]] in edit mode |
| Tap **+ Add dish** | — | Push [[04-add-dish]] in create mode |
| Long-press a dish | Action sheet: Edit / Delete | — |
| Tap **Delete** | Confirm modal | `DELETE /dishes/:id` |

## Empty / loading / error states

- **Loading:** skeleton cards.
- **No dishes yet (status=PENDING restaurant):** banner "Your restaurant will be reviewed by an admin before it goes live." + "Add your first dish" CTA.
- **No dishes in category:** muted "No dishes in this category yet."

## Accessibility

- Sold-out toggle announces "Mark Jollof Rice as sold out" / "Mark as available".

## Implementation notes

- Sold-out is a separate toggle from "menu visibility" — the dish stays
  visible to customers with a red badge, not hidden (so customers who
  have it in cart know it's unavailable).
- The "+ Add dish" CTA is a FAB in the bottom-right on mobile.

## Tests

- **Unit:** filter, optimistic toggle revert on error.
- **E2E:** [[../../golden-path]] step 11 prep.

## Cross-links

- [[04-add-dish]]
- [[../../specs/api#3-dishes]]
- [[../admin/03-restaurants]]