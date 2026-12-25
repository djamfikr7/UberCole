# Maps adapter

> **OpenStreetMap** by default (Nominatim + OSRM). **Google Maps Platform**
> as the cloud promotion. Same `MapsService` interface.

## 0. Files

```
packages/adapters/maps/
├── interface.ts
├── osm.ts              ← Leaflet + Nominatim + OSRM (Phase 1 default)
├── google.ts           ← Google Maps + Places + Directions (Phase 5)
└── index.ts
```

## 1. Interface

```ts
// packages/adapters/maps/interface.ts
export interface MapsService {
  search(q: string, limit?: number): Promise<GeoResult[]>;
  reverse(lat: number, lng: number): Promise<GeoResult | null>;
  route(from: LatLng, to: LatLng): Promise<RouteResult>;
  staticMapUrl(params: { center: LatLng; zoom: number; width: number; height: number; markers?: Marker[] }): string;
}

export interface LatLng { lat: number; lng: number; }
export interface GeoResult { displayName: string; lat: number; lng: number; type?: string; }
export interface RouteResult {
  distanceKm: number;
  durationMin: number;
  geometry: GeoJSONLineString;   // encoded polyline
}
```

## 2. Local impl (`osm.ts`)

- **Geocoding:** Nominatim `https://nominatim.openstreetmap.org/search?q=…&format=json&limit=5`
- **Reverse:** `…/reverse?lat=&lon=&format=json`
- **Routing:** OSRM public `https://router.project-osrm.org/route/v1/driving/<lng,lat>;<lng,lat>?overview=full&geometries=geojson`
- **Static map URL:** OpenStreetMap tile URL pattern
  `https://staticmap.openstreetmap.de/staticmap.php?center=…&zoom=…&size=…&markers=…`
  (free, no key, lower quality than Google but sufficient for thumbnails).

### Rate limits (be polite)

- Nominatim's public endpoint: ≤ 1 req/s. Add a small in-process debounce
  on the autocomplete.
- OSRM public endpoint: 5 000 req/day per IP. For development this is fine;
  for production Phase 5 self-host OSRM or use Google.

## 3. Cloud impl (`google.ts`, Phase 5)

- **Geocoding:** Google Places Autocomplete API.
- **Reverse:** Google Geocoding API.
- **Routing:** Google Directions API (returns `overview_polyline` encoded).
- **Static map:** Google Static Maps API (needs `GOOGLE_MAPS_KEY`).

## 4. Tier selector

```ts
// packages/adapters/maps/index.ts
const tier = process.env.MAPS_TIER ?? 'local';
export const Maps: MapsService = tier === 'google' ? new Google() : new Osm();
```

## 5. Env vars

```bash
MAPS_TIER=local
NOMINATIM_URL=https://nominatim.openstreetmap.org
OSRM_URL=https://router.project-osrm.org

# Cloud:
# MAPS_TIER=google
# GOOGLE_MAPS_KEY=AIza…
```

## 6. What this enables

- [[../specs/api#7-geo]]
- [[../screens/customer/04-address-capture]] (search + map preview)
- [[../screens/customer/05-home]] (distance filter)
- [[../screens/customer/10-order-tracking]] (route polyline)
- [[../screens/rider/02-pickup]] and [[../screens/rider/03-delivering]] (route polyline)

## 7. Promotion checklist

1. Sign up for Google Maps Platform.
2. Restrict the API key by HTTP referrer (web) + bundle id (mobile).
3. Implement `google.ts`.
4. Set `MAPS_TIER=google` + `GOOGLE_MAPS_KEY` in staging.
5. Re-run [[../golden-path]].
6. Promote to prod.