# 02 — Create / edit restaurant

> **First-login for a vendor.** Sets up the restaurant profile. The
> restaurant is created with `status=PENDING` and is invisible to customers
> until an admin approves it.

**Status:** 🟡 Phase 1
**Reference:** `prompts-for-image-generation.md` §2.2.2

## Layout (390 × 844)

```
┌────────────────────────────────────────────────┐
│  ←  Create your restaurant                     │
│                                                │
│  ┌──────────────────────────────────────┐      │
│  │  ┌────────────────────────────┐      │      │
│  │  │      [Add restaurant photo]│      │      │
│  │  │       📷 tap to add         │     │      │
│  │  └────────────────────────────┘      │      │
│  │                                       │      │
│  │ Restaurant name                       │      │
│  │ [_________________________________]   │      │
│  │ Description                           │      │
│  │ [_________________________________]   │      │
│  │ [_________________________________]   │      │
│  │ [_________________________________]   │      │
│  │                                       │      │
│  │ Address                               │      │
│  │ [_________________________________]   │      │
│  │ ┌───────────────────────────┐         │      │
│  │ │ • Hydra, Alger            │         │      │
│  │ │ • Bab Ezzouar, Alger      │         │      │
│  │ └───────────────────────────┘         │      │
│  │ ┌───────────────────────────┐         │      │
│  │ │   [map preview + red pin] │         │      │
│  │ └───────────────────────────┘         │      │
│  │                                       │      │
│  │ Opens at    Closes at                 │      │
│  │ [09:00]     [22:00]                   │      │
│  │                                       │      │
│  │ ┌─────────────────────────────────┐   │      │
│  │ │            Save                │   │      │
│  │ └─────────────────────────────────┘   │      │
│  └──────────────────────────────────────┘      │
│                                                │
│  Your restaurant will be reviewed by an admin  │
│  before it goes live.                          │
└────────────────────────────────────────────────┘
```

## Components used

- `TopBar`
- `ImagePicker` (drop zone with camera icon)
- `Input` (name, description, address)
- `Autocomplete` (Nominatim via `/geo/search`)
- `MapPreview`
- `TimePicker` × 2
- `Button` (primary)

## Data

### API
- `POST /uploads` (for the restaurant image) → `{ url, key }`
- `GET /geo/search?q=<query>` (Nominatim)
- `POST /restaurants` (vendor-only) — body:
  ```ts
  {
    name: string;
    description: string;
    address: string;
    latitude: number;
    longitude: number;
    openTime: string;   // "HH:mm"
    closeTime: string;
    imageUrl?: string;
    imageKey?: string;
    deliveryRadiusKm?: number;  // default 5
  }
  ```
- `PATCH /restaurants/:id` for editing later

### Local state
```ts
{
  image: { url: string; key: string } | null;
  name: string;
  description: string;
  addressQuery: string;
  addressResults: GeoResult[];
  selected: GeoResult | null;
  openTime: string;
  closeTime: string;
  submitting: boolean;
}
```

## User actions

| Action | UI feedback | API |
|---|---|---|
| Tap image drop zone | Open image picker | — |
| After image picked | Preview + "Replace" | `POST /uploads` |
| Type in address | Debounced autocomplete | `GET /geo/search` |
| Tap a result | Selects; updates map | — |
| Tap **Save** with invalid | Inline errors | — |
| Tap **Save** with valid | Spinner; on 201, show "Pending approval" screen; on 200 (edit), toast "Saved" | `POST /restaurants` |
| Tap **←** | Confirm modal if dirty | Back |

## Empty / loading / error states

- **Image too large:** toast "Max 5 MB, jpg/png/webp only."
- **Address not geocoded:** inline "Pick an address from the suggestions."
- **Save failed (network):** inline error + retry.

## Accessibility

- Time pickers are accessible wheels (`accessibilityRole="adjustable"`).
- The map preview has a list-view fallback for screen readers.

## Implementation notes

- The form is also used in "edit" mode (vendor updates hours or photo);
  `PATCH /restaurants/:id` with the changed fields.
- The restaurant is created with `status=PENDING` server-side; the vendor
  sees a "Pending approval" state in the menu screen until an admin flips it.

## Tests

- **Unit:** validation, geocoding debounce.
- **Integration:** `POST /restaurants` returns 201 with `status=PENDING`.
- **E2E:** [[../../golden-path]] step 8.

## Cross-links

- [[../admin/03-restaurants]] (admin approves)
- [[03-dishes]] (after approval)
- [[../../specs/api#2-restaurants]]
- [[../../adapters/maps]]
- [[../../specs/api#8-uploads]]