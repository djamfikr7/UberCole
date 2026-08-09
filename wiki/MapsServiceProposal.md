# Maps Service Proposal — Free, Richer Alternative with Navigation & Animations

**Status:** Proposal (ADR-0020)
**Author:** Platform team
**Date:** 2026-08
**Related:** [[TechStack]], [[Architecture]], [[Roadmap]], [[NonFunctionalRequirements]]

---

## 1. Current State (2026-08)

| Layer | Today | Notes |
|-------|-------|-------|
| Map rendering (mobile) | `react-native-maps` (native Apple/Google providers on device; **MapLibre GL web stub** for Expo web) | Google/Apple providers require paid keys on Android/iOS; web path already uses MapLibre |
| Map rendering (admin/dispatcher web) | MapLibre GL + OSM raster tiles (no key) | `packages/ui` map component |
| Geocoding | Photon (self-hosted + public demo fallback) | `GET /maps/geocode` |
| Routing | OSRM (local-first, public demo fallback) | `POST /maps/route`, returns `{ distanceMeters, durationSeconds, geometry }` |
| Trip animations | None — static markers + polyline | Riders/drivers see pins only; no camera follow, no route progress |

**Pain points**
1. `react-native-maps` on native needs Google Maps API keys (paid) or Apple Maps (no custom styling, no turn-by-turn).
2. No turn-by-turn navigation — drivers switch to external apps (Waze/Google) today.
3. No camera/route animations (car marker movement, route drawing) on native.
4. OSRM demo fallback is rate-limited and has no map-matching for live location.

## 2. Requirements

- **Free** (open-source or generous free tier), self-hostable, works in Algeria.
- **Turn-by-turn navigation** for drivers (voice + visual instructions, lanes, arrival).
- **Smooth animations**: live vehicle marker with heading rotation, camera follow, animated route drawing, ETA updates.
- **Offline-tolerant**: cached tiles + local routing fallback for connectivity gaps.
- Same stack on **iOS / Android / Web** (Expo + Next.js) to kill the web/native split.
- Preserve the existing API contract: `GET /maps/geocode`, `POST /maps/route` (no client rewrites for the backend contract).

## 3. Candidate Comparison (free tier, Algeria coverage)

| Option | Cost | Algeria coverage | Turn-by-turn | Animations | Offline | Verdict |
|--------|------|------------------|--------------|------------|---------|---------|
| **MapLibre GL Native + OpenFreeMap tiles + Valhalla/OSRM + MapLibre Navigation** | $0 (MIT + ODbL tiles; self-hostable) | OSM-based — good for Algiers/Oran/Constantine; improving | ✅ (MapLibre Navigation SDK) | ✅ (camera + marker + route events) | ✅ (tile caching + offline routing) | **Recommended** |
| Mapbox (GL) | $0 tier: 25k tiles + 50k directions/mo | Good | ✅ | ✅ | ⚠️ limited | Paid beyond tier; vendor lock |
| Google Maps Platform | ~$200/mo effective after $200 credit | Excellent | ✅ | ✅ | ❌ | Costs; out of scope |
| Leaflet (web-only) | $0 | OSM | ❌ (plugins weak) | ⚠️ | ✅ | Admin web only |
| HERE/MapTiler free tiers | MapTiler: 100k tiles/mo free | Good | ⚠️ | ✅ | ⚠️ | Tiles-only, no nav |

**Recommended stack:** **MapLibre GL** (rendering) + **OpenFreeMap** or self-hosted OSM vector tiles (cartography) + **Valhalla** (routing, map-matching, isochrones — richer than OSRM; OSRM kept as fallback) + **MapLibre Navigation for React Native** (turn-by-turn). All MIT/compatible, all self-hostable on the existing Docker Compose host.

## 4. Proposed Architecture

```
┌─────────────────────────────┐        ┌──────────────────────────────┐
│  rider-mobile / driver-mobile │        │  admin-web / dispatcher-web  │
│  @maplibre/maplibre-react-native│        │  maplibre-gl (already)       │
│  MapLibreNavigation (RN)      │        │                              │
└──────────────┬──────────────┘        └──────────────┬───────────────┘
               │  POST /maps/route · GET /maps/geocode │
┌──────────────▼──────────────────────────────────────▼───────────────┐
│  backend (Fastify) — contract unchanged                              │
│  maps.routes.ts: geocode (Photon) + route (Valhalla → OSRM fallback) │
│  NEW: /maps/tiles proxy (optional, caches vector tiles)              │
└──────────────┬──────────────────────────────────────┬───────────────┘
               │                                      │
      ┌────────▼────────┐                   ┌─────────▼─────────┐
      │ Valhalla (Docker)│                   │ Photon + OSM PBF  │
      │ routing/match    │                   │ geocoding (exists)│
      └─────────────────┘                   └───────────────────┘
      tiles: OpenFreeMap CDN (dev) → self-hosted OSM tiles (prod)
```

### 4.1 Incremental migration (no big-bang)

1. **Phase A — rendering unification (week 1):** replace `react-native-maps` in both mobile apps with `@maplibre/maplibre-react-native` (same component API surface we already use — `MapView/Marker/Polyline` — so screens barely change). Reuse the existing web MapLibre stub as the web implementation.
2. **Phase B — routing upgrade (week 2):** add Valhalla container to `infrastructure/docker-compose.yml`; change `maps.routes.ts` to call Valhalla first, fall back to OSRM/public demo. Add `/maps/route` response fields: `instructions[]` (turn-by-turn steps, localized AR/EN/FR), `legs`, `waypoints`.
3. **Phase C — navigation + animations (week 3):** driver app gets a navigation mode screen using MapLibre Navigation SDK: camera follows vehicle (heading-aware), animated marker, progress line, voice guidance hooks (expo-speech), arrival sheet. Rider app gets camera follow + animated car marker + route progress on `trip-tracking` (currently static polyline).
4. **Phase D — tiles & offline (week 4):** production serves self-hosted vector tiles (openmaptiles on the existing host); mobile caches tile packs per city; offline routing falls back to the cached Valhalla graph.

### 4.2 API contract additions (backward compatible)

```jsonc
// POST /maps/route — existing fields unchanged
{
  "distanceMeters": 4210,
  "durationSeconds": 611,
  "geometry": "polyline6...",
  // NEW (Phase B+):
  "instructions": [
    { "distanceMeters": 120, "turn": "LEFT", "street": "Rue Didouche Mourad",
      "text_ar": "انعطف يسارًا", "text_fr": "Tournez à gauche", "text_en": "Turn left" },
    { "distanceMeters": 4090, "turn": "STRAIGHT", "street": "N1", "...": "..." }
  ],
  "provider": "valhalla"
}
```

## 5. Animations & UX wins (why riders/drivers feel the upgrade)

- **Live vehicle marker** — car icon rotated by heading (`MapLibreMarker.rotation`), interpolated along the route polyline each tick.
- **Camera follow** — `camera.setCenter` per location update with 0.5–1 s easing; toggled off when the user drags the map.
- **Animated route drawing** — polyline revealed progressively (progress = distance traveled / route length).
- **ETA ticker** — recomputed from Valhalla's time-dependent routing; shows delay cause (traffic is V2 via OSRM traffic data).
- **Turn-by-turn banner** — next instruction with street name, localized (AR/EN/FR), lane hints; voice via `expo-speech` (Arabic voice available on both platforms).

## 6. Cost & Ops

| Item | Cost |
|------|------|
| MapLibre GL Native / Navigation | $0 (BSD-3 / MIT) |
| OpenFreeMap tiles (dev) | $0 |
| Self-hosted OSM vector tiles (prod, one node) | ~2–4 GB RAM, ~30 GB disk for Algeria extract; same host as OSRM |
| Valhalla container | ~1–2 GB RAM; same host |
| Photon (already running) | unchanged |
| External API keys | **None** |

Total incremental infra: one Docker service (Valhalla) + a tile cache volume. No per-request fees.

## 7. Risks & Mitigations

| Risk | Mitigation |
|------|-----------|
| OSM coverage gaps in small wilayas | Keep OSRM/public fallback chain; Photon geocoding already covers; crowdsource POI fixes upstream |
| Valhalla memory on small VPS | Use Algeria-only extract (~1 GB graph); swap to OSRM mode if RAM is tight |
| MapLibre Navigation SDK maturity on Expo | Phase C gated behind a feature flag; fallback = current pin-based screen |
| Turn-by-turn voice in Arabic | expo-speech + platform TTS; degrade to visual banner if unavailable |

## 8. Decision (proposed)

**Adopt MapLibre GL Native + OpenFreeMap/self-hosted OSM tiles + Valhalla + MapLibre Navigation** as the free maps stack, replacing `react-native-maps` on native and upgrading the web path already on MapLibre. Backend contract (`/maps/geocode`, `/maps/route`) stays stable and gains `instructions` + `provider` fields. Phases A→D above, feature-flagged, with OSRM/Photon fallbacks retained throughout.

## Related

- [[TechStack]] — current OSRM + Photon + MapLibre web
- [[Architecture]] — backend maps routes
- [[Roadmap]] — navigation milestone
- [[DecisionLog]] — ADR-0005 (OSM + MapLibre), ADR-0020 (this proposal)
