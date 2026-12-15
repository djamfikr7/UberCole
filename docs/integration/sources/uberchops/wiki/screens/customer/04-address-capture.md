# 04 — Address capture (first-login)

> **First-login only.** Asks the customer where to deliver. This is the
> delivery address used to:
> 1. Filter restaurants by distance (see [[../../specs/api#2-restaurants]]).
> 2. Pre-fill checkout.
> 3. Show on the order once placed.

**Status:** 🟡 Phase 1
**Reference:** `prompts-for-image-generation.md` §2.1.4

## Layout (390 × 844)

```
┌────────────────────────────────────────────────┐
│  ←                                             │
│                                                │
│      Where should we deliver?                  │
│      Set your delivery address to see          │
│      restaurants near you.                     │
│                                                │
│  ┌──────────────────────────────────────┐      │
│  │ 📍  Use my current location           │     │
│  │     Detecting… (spinner)              │     │
│  └──────────────────────────────────────┘      │
│                                                │
│  ┌──────────────────────────────────────┐      │
│  │ 🔍  Search manually                   │     │
│  │     [____________________]            │     │
│  │     ┌───────────────────────┐         │     │
│  │     │ • Hydra, Alger         │         │     │
│  │     │ • Bab Ezzouar, Alger   │         │     │
│  │     │ • Hydra Centre, Alger  │         │     │
│  │     └───────────────────────┘         │     │
│  └──────────────────────────────────────┘      │
│                                                │
│  ┌──────────────────────────────────────┐      │
│  │  [small map preview with red pin]    │      │
│  │                            [+] [-]    │      │
│  └──────────────────────────────────────┘      │
│                                                │
│  ┌──────────────────────────────────────┐      │
│  │              Continue                 │      │
│  └──────────────────────────────────────┘      │
└────────────────────────────────────────────────┘
```

## Components used

- `LocationCard` (green-tinted when "current location" detected)
- `SearchInput` (autocomplete dropdown)
- `MapPreview` (Leaflet + OSM tiles)
- `Button`

## Data

### API
- `GET /geo/search?q=<query>&limit=5` → `{ results: [{ displayName, lat, lng, type }] }`
  (Nominatim in Phase 1, Google Places in Phase 5)
- `GET /geo/reverse?lat=&lng=` → `{ displayName }` (when "Use current location" chosen)
- `PATCH /users/me/address` → `{ address, latitude, longitude }` (when Continue tapped)

### Permissions
- iOS: `NSLocationWhenInUseUsageDescription` in `app.json`.
- Android: `ACCESS_FINE_LOCATION` in `app.json` plugins.
- If denied: gracefully fall back to manual search only.

### Local state
```ts
{
  query: string;
  results: GeoResult[];
  selected: GeoResult | null;
  locating: boolean;
  locationError: string | null;
}
```

## User actions

| Action | UI feedback | API |
|---|---|---|
| Tap **Use my current location** | Spinner; on success, pre-select result; on deny, show toast | browser geo + `/geo/reverse` |
| Type in search | Debounced (250 ms) autocomplete | `GET /geo/search` |
| Tap a result | Selects it; updates map preview | — |
| Tap pin on map | Drag-to-refine (optional v1.1) | — |
| Tap **Continue** | Persists to user; navigates to [[05-home]] | `PATCH /users/me/address` |

## Accessibility

- The map preview has `accessibilityLabel="Map preview, selected address"` and an
  alternative list view fallback for screen readers (Phase 1.1).
- Search results are `accessibilityRole="button"` with `accessibilityLabel=<displayName>`.

## Implementation notes

- Map tile URL for Phase 1:
  `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`
  with attribution `© OpenStreetMap contributors`.
- Phase 5: swap to Google Maps; same component, different URL.

## Tests

- **Unit:** debounce, geolocation fallback.
- **Integration:** seed user, `PATCH /users/me/address`, assert row updated.
- **E2E:** [[../../golden-path]] step 3.

## Cross-links

- [[03-signup-form]]
- [[05-home]]
- [[../../specs/api#7-geo]]
- [[../../adapters/maps]]