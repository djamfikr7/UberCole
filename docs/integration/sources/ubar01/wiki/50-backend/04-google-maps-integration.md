---
title: "Google Maps Integration"
tags:
  - backend
  - integration
  - google-maps
  - maps
  - ubar
created: 2026-06-21
type: spec
---

# 🗺️ Google Maps Integration — UBAR

> Every Google API we touch, what we use it for, and how to call it. Brings together the API references scattered across the [[30-rider-app|rider]] and [[40-driver-app|driver]] docs.

## 🧰 APIs in Use

| API | Used by | Purpose | Cost |
|---|---|---|---|
| **Places Autocomplete** | Rider app | Search-as-you-type for destination. | $2.83 / 1K |
| **Place Details** | Rider app | Resolve `place_id` → lat/lng + address. | $17 / 1K |
| **Directions** | Rider app | Polyline from pickup → destination. | $5 / 1K |
| **Distance Matrix** | Both apps | Distance + ETA for pricing & ETA-to-pickup. | $5 / 1K |
| **Geocoding** | Both apps | Reverse-geocode lat/lng → address. | $5 / 1K |
| **Geolocation** | Server | Snap driver coords to road. | $4 / 1K (opt) |

## 🗝️ API Key Management

- **One key per app**, restricted by bundle ID + SHA1 (Android) or bundle ID (iOS).
- **Never** ship the unrestricted key.
- Set **per-day quotas** in the Google Cloud Console: Places 100 K/day, Distance Matrix 100 K/day, etc.
- Set **billing alerts** at 50%, 80%, 100%.

### `.env` (Expo)
```
EXPO_PUBLIC_GOOGLE_MAPS_API_KEY=AIza...restricted...
```

> The `EXPO_PUBLIC_` prefix bakes the key into the JS bundle. It's safe to ship because it's restricted by app, but **rotate quarterly**.

## 🔌 Places Autocomplete (Rider)

```ts
// app/api/places.ts
const BASE = 'https://maps.googleapis.com/maps/api/place/autocomplete/json';

export async function searchPlaces(input: string, sessionToken: string) {
  const url = `${BASE}?input=${encodeURIComponent(input)}`
            + `&components=country:ng`
            + `&sessiontoken=${sessionToken}`
            + `&key=${process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY}`;
  const res = await fetch(url);
  const data = await res.json();
  return data.predictions;
}
```

- Generate a `sessionToken` per "search session" (UUID) — Google bills a session as **one** Autocomplete + **one** Place Details at a discount.
- Debounce the input on the client (250 ms) to limit calls.

## 🔌 Place Details

```ts
const url = `https://maps.googleapis.com/maps/api/place/details/json`
          + `?place_id=${placeId}`
          + `&fields=geometry,formatted_address`
          + `&sessiontoken=${sessionToken}`
          + `&key=${API_KEY}`;
```

Returns `geometry.location.lat`, `geometry.location.lng`, `formatted_address`.

## 🔌 Directions (Polyline)

```ts
const url = `https://maps.googleapis.com/maps/api/directions/json`
          + `?origin=${pickup.lat},${pickup.lng}`
          + `&destination=${dest.lat},${dest.lng}`
          + `&mode=driving`
          + `&key=${API_KEY}`;

// Decode the overview_polyline.points string into a lat/lng array
const coords = decodePolyline(data.routes[0].overview_polyline.points);
```

Render the polyline with `react-native-maps` `<Polyline coordinates={coords} />`.

## 🔌 Distance Matrix

```ts
const url = `https://maps.googleapis.com/maps/api/distancematrix/json`
          + `?origins=${pickup.lat},${pickup.lng}`
          + `&destinations=${dest.lat},${dest.lng}`
          + `&units=metric`
          + `&key=${API_KEY}`;

const element = data.rows[0].elements[0];
const distanceKm = element.distance.value / 1000;
const durationMin = element.duration.value / 60;
```

- For **driver → pickup** distance, pass the driver's current cell coords as origin.
- For **batching**, up to 25 origins × 25 destinations per request.

## 🔌 Geocoding (Reverse)

```ts
const url = `https://maps.googleapis.com/maps/api/geocode/json`
          + `?latlng=${lat},${lng}`
          + `&result_type=street_address`
          + `&key=${API_KEY}`;

const address = data.results[0]?.formatted_address ?? 'Unknown address';
```

## 💾 Caching Strategy

| Cache | TTL | Where |
|---|---|---|
| Place Details | 24 h | Postgres `places_cache` (uuid PK) |
| Distance Matrix | 60 s | In-memory Redis (future) |
| Geocode | 7 d | Postgres `geocode_cache` (lat/lng key) |
| Directions polyline | 5 m | Client-side (per trip) |

## 💸 Cost Simulation (Lagos MVP, 1000 trips/day)

| API | Calls/day | $/day | $/month |
|---|---|---|---|
| Autocomplete | 5,000 (5 per trip avg) | $14 | $420 |
| Place Details | 1,000 | $17 | $510 |
| Directions | 1,000 | $5 | $150 |
| Distance Matrix | 2,000 (rider + driver) | $10 | $300 |
| Geocoding | 2,000 | $10 | $300 |
| **Total** | | **$56** | **$1,680** |

Google gives **$200/month** of free credit per project — covers dev/test only. Production needs billing.

## 🔁 Failure Modes

| Mode | Symptom | Mitigation |
|---|---|---|
| Quota exceeded | HTTP 429 | Fall back to cached data + show "Estimates may be off". |
| Network timeout | Fetch throws | 3 s client timeout + cached estimate. |
| `ZERO_RESULTS` | No route | Disable request button; suggest a different destination. |
| `OVER_QUERY_LIMIT` | Same as 429 | Exponential backoff with jitter. |

## 🔗 Related

- [[30-rider-app/01-screen-inventory]]
- [[40-driver-app/01-screen-inventory]]
- [[60-data/02-pricing-engine]]