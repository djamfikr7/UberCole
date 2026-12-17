# Map Features & Coverage

_Checked: 2026-12-17 · Scope: rider, driver, merchant, admin and dispatcher maps_

This note records what the UberCole maps do today, how that compares with established
ride-hailing apps, and which gaps remain. It complements `10-screens-and-apis.md`
(screen/API inventory) and `11-deployment-capacity.md` (hosting + PostGIS caveat).

## 1. How the maps are built

- **Mobile apps** use the `react-native-maps` API. On web it is aliased to the shared
  `packages/ui` MapLibre stub; on native it is a MapLibre WebView bridge. Both now expose
  the same camera handle (`animateToRegion`, `animateCamera`, `fitToCoordinates`, `getCamera`).
- **Dispatcher** draws MapLibre GL directly; live driver and trip markers come from
  Socket.IO.
- **Routing** is OSRM/Valhalla through `POST /maps/route`; **geocoding** is Photon through
  `GET /maps/geocode`.
- **Live positions** flow as `driver:location` → Redis GEO + `DriverProfile.currentLat/Lng`
  → trip room (rider) and `role:DISPATCHER` (operations).

## 2. Coverage

### Rider

| Feature | Status | Where |
|---|---|---|
| Pickup / destination search sheet | ✅ | `request-ride`, `LocationSearchSheet` |
| Tap the map to place a pin | ✅ | `request-ride`, `home` |
| Multi-stop (2 intermediate stops) | ✅ | `request-ride` |
| Route polyline + framed camera | ✅ | booking, tracking, summary, detail |
| Fare + duration per vehicle type | ✅ | booking |
| Schedule Now/Later (1 h–7 d) | ✅ | booking |
| Searching radius animation | ✅ | `trip-tracking` |
| Live driver position during trip | ✅ | socket `driver:location` + 3 s poll |
| ETA to pickup / to destination | ✅ routed for driver→pickup | OSRM duration via `/maps/route`; straight-line fallback |
| Pickup PIN | ✅ | tracking |
| Recenter / zoom controls | ✅ | new `MapControls` |
| Share trip / SOS / chat / call | ✅ | safety + trip chat |
| Draggable pickup / stop / drop-off pins | ✅ | booking markers, reverse-geocoded on drop |
| Draggable pin constrained to a circle + explicit **Confirm** | ⚠️ partial | drag works; no bounded circle or confirm step yet |
| Public live-tracking link for family | ⚠️ partial | share sheet text, no web tracking link |
| Alternative routes / traffic layer | ❌ | single OSRM route |
| Car heading / animated car marker | ❌ | marker is static |
| Offline maps | ❌ | internet tiles required |

### Driver

| Feature | Status | Where |
|---|---|---|
| Offer map with pickup/drop-off pins + route | ✅ | `incoming-request` (offer payload now carries coordinates) |
| Offer ETA / distance / fare | ✅ | route response, DZD |
| Offer countdown + expiry | ✅ | 30 s UI + matching worker timeout |
| Active-trip map, route, stops | ✅ | `active-trip` |
| Live ETA banner | ✅ | route metadata |
| Recenter / zoom | ✅ | new `MapControls` |
| Tap map → navigate to point | ✅ | new card with distance + `geo:` hand-off |
| External turn-by-turn navigation | ✅ | Google Maps / OsmAnd / Waze via `geo:` |
| In-app turn-by-turn + voice guidance | ❌ | out of scope for now |
| Demand heatmap / surge zones | ❌ | surge zones exist only in admin data |

### Dispatcher

| Feature | Status | Where |
|---|---|---|
| Live map with driver markers | ✅ | `dispatch-map` |
| Trip pickup/destination markers + selected route | ✅ | `dispatch-map` |
| ETA to pickup per active ride | ✅ | active-ride card, socket position + DB fallback |
| Manual assign / reassign | ✅ | active-rides panel |
| Supply/demand, queue, avg wait metrics | ✅ | header |
| Marker clustering at scale | ❌ | one marker per driver |
| Geofence/zone drawing | ❌ | zones are configured in admin |
| Trip replay | ❌ | not built |

### Merchant / Admin

- Merchant has no map (store console).
- Admin has surge-zone and city configuration screens but no live map yet.

## 3. Industry references checked

Fetched on 2026-12-17 (no general web search was available; pages were opened directly):

- **Uber – How it works / Edit pickup points:** pickup is confirmed before matching,
  the rider can drag the pin **within a gray circle** (one edit), then taps **Confirm**;
  driver arrival is tracked live; rides can be scheduled and have extra stops; safety
  includes sharing the trip.
  Sources: `uber.com/us/en/ride/how-it-works/`, `.../change-location/`.
- **Bolt – Estimated time of arrival:** ETA can be shared with friends and family so they
  follow the trip in real time on the map; ETA changes with traffic and road works.
  Source: `bolt.eu/en/support/articles/115003353433/`.
- **Lyft – Rider:** multiple ride classes (Wait & Save, Priority Pickup, XL), rewards and
  accessibility programs. Source: `lyft.com/rider`.
- **Yassir – Algeria:** ride-hailing with geolocated rides and an upfront price, part of a
  super-app (food, market, travel, events). Source: `yassir.com/en/`.
- **inDrive:** rider and driver agree on the fare (negotiation), which UberCole also
  supports. Source: `indrive.com/en/`.

## 4. Concerns and next priorities

1. **ETA accuracy.** ✅ Driver→pickup now uses the routed duration (refreshed after 200 m / 15 s),
   with the straight-line estimate only as a fallback. Remaining: traffic layer and
   alternative routes.
2. **Pickup editing.** ⚠️ Pins are draggable and reverse-geocoded. Industry flow is
   drag-within-circle + Confirm; the bounded circle and confirm step are still missing.
3. **Heading.** `driver:location` already carries `heading`; the web stub drops it. A
   rotated car marker is a small visual upgrade (native bridge needs a custom marker).
4. **Sharing.** Bolt shares a live ETA; we only share text. A signed public tracking link
   would match the industry and reuse the trip room data.
5. **Traffic / alternative routes.** Only one route is fetched; no traffic layer.
6. **Offline.** Tiles are online-only; a cached/offline tile pack matters for drivers on
   poor networks.
7. **Clustering and replay** for dispatcher scale.
8. **PostGIS.** Spatial SQL is optional and separate from the map stack; see
   `11-deployment-capacity.md`. The local PostGIS 3.4.3 extension is verified, but a plain
   Postgres or a stopped database means no spatial queries.

## 5. Verified evidence

- Driver offer map (real Socket.IO offer): route polyline drawn, **~13 min / 6.0 km**,
  **6.84 DA**; the PNG contains the green route pixels.
- Dispatcher (light theme): active ride card shows **ECONOMY · ETA ~1 min** from the
  driver's live/persisted position.
- Rider home/booking map controls: zoom and recenter visible; tapping the map moves the
  pickup pin; the booking map keeps the same controls.
- Draggable pin (browser check): the pickup marker was dragged ~65 px; its address field
  switched to the pinned fallback and the marker moved.
- Routed ETA (browser check, real trip): the rider app requested `driver → pickup` from
  `/maps/route`; the routed duration 423 s was displayed as **7 min** in both the status
  header and the driver sheet (straight-line fallback would have been ~2–5 min).
- All six workspaces typecheck; backend 232/232 tests; all-in-one E2E 135/135.
