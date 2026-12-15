# 04 — Vendor: Add / edit dish

> **Create or edit a dish.** Image, name, description, price (DZD),
> category, sold-out default.

**Status:** 🟡 Phase 3
**Reference:** `prompts-for-image-generation.md` §2.2.4

## Layout (390 × 844)

```
┌────────────────────────────────────────────────┐
│  ←  Add a new dish                             │
│                                                │
│  ┌──────────────────────────────────────┐      │
│  │  ┌────────────────────────────┐      │      │
│  │  │   [200x200 photo dropzone] │      │      │
│  │  │   📷 Add a photo of         │     │      │
│  │  │      your dish             │      │      │
│  │  └────────────────────────────┘      │      │
│  │                                       │      │
│  │ Name                                  │      │
│  │ [_________________________________]   │      │
│  │ Description                           │      │
│  │ [_________________________________]   │      │
│  │ [_________________________________]   │      │
│  │ [_________________________________]   │      │
│  │                                       │      │
│  │ Price                                 │      │
│  │ [دج _____________________________]    │      │
│  │                                       │      │
│  │ Category                              │      │
│  │ [Main] [Side] [Beverage] [Dessert]    │      │
│  │                                       │      │
│  │ [ ] Mark as sold out                  │      │
│  │                                       │      │
│  │ ┌─────────────────────────────────┐   │      │
│  │ │           Save dish            │   │      │
│  │ └─────────────────────────────────┘   │      │
│  └──────────────────────────────────────┘      │
│                                                │
│  Customers will see this in the menu within    │
│  seconds.                                      │
└────────────────────────────────────────────────┘
```

## Components used

- `ImagePicker`
- `Input` (name, description multi-line, price)
- `SegmentedControl` (category)
- `Toggle` (sold-out default)
- `Button`

## Data

### API
- `POST /uploads` (image)
- `POST /dishes` (create) or `PATCH /dishes/:id` (edit) — body:
  ```ts
  {
    restaurantId: string;
    name: string;
    description: string;
    priceCents: number;   // integer DZD
    category: 'MAIN' | 'SIDE' | 'BEVERAGE' | 'DESSERT';
    imageUrl?: string;
    imageKey?: string;
    isSoldOut: boolean;
  }
  ```

### Local state
```ts
{
  image: { url: string; key: string } | null;
  name: string;
  description: string;
  priceInput: string;       // raw input, parsed on submit
  category: DishCategory;
  isSoldOut: boolean;
  submitting: boolean;
}
```

## User actions

| Action | UI feedback | API |
|---|---|---|
| Tap image | Open picker | — |
| Type price | Numeric keyboard; live preview "= X دج" | — |
| Tap category chip | Select | — |
| Tap **Save dish** | Client validation; on valid, submit | `POST /dishes` (or `PATCH`) |
| Tap **←** | Confirm modal if dirty | Back |

## Empty / loading / error states

- **Price missing or ≤ 0:** inline error.
- **Image missing:** inline "A photo helps orders. Skip for now?" with skip CTA.

## Accessibility

- Numeric keyboard on price; `accessibilityLabel="Price in Algerian dinars"`.

## Implementation notes

- Price is parsed with `parseDzd()` from `lib/money.ts`: integer DZD, no subdivision.
- The category segmented control is `accessibilityRole="tablist"`.

## Tests

- **Unit:** price parsing, validation.
- **Integration:** `POST /dishes` returns 201.

## Cross-links

- [[03-dishes]]
- [[../../specs/api#3-dishes]]
- [[../../specs/api#8-uploads]]