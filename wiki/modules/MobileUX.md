# Mobile UI/UX Redesign Plan (rider · driver · merchant)

Status: in progress · started 2026-12-22
Goal: bring the three Expo apps up to the interaction quality of mainstream
ride-hailing apps while keeping UberCole's own identity.

## Benchmark (patterns worth copying)

| Pattern | Uber | Bolt | Careem | inDrive | Yassir | Notes for us |
|---|---|---|---|---|---|---|
| Map-first home, sheet that drags/peeks | ✓ | ✓ | ✓ | ✓ | ✓ | Our sheet is fixed and eats the map |
| "Where to?" search with recents + saved places | ✓ | ✓ | ✓ | ✓ | ✓ | Recents now come from trip history |
| Pin-on-map with a crosshair + "confirm location" | ✓ | ✓ | ✓ | ✓ | ✓ | We rely on taps with no crosshair |
| Ride options carousel with price + ETA per class | ✓ | ✓ | ✓ | ✓ | ✓ | Exists, needs visual pass |
| Live tracking: driver card, ETA, route, share trip | ✓ | ✓ | ✓ | ✓ | ✓ | Exists; route line was broken (fixed) |
| Negotiation (fare offer/counter) | – | – | – | ✓ | – | Our differentiator; needs clearer thread UI |
| Safety centre: SOS, trusted contacts, trip share | ✓ | ✓ | ✓ | ✓ | ✓ | SOS exists; contacts/sharing to review |
| Post-trip receipt + tip + rating | ✓ | ✓ | ✓ | ✓ | ✓ | Exists |
| Driver: offer card with map + accept/decline timer | ✓ | ✓ | ✓ | ✓ | ✓ | Screen exists; not always reachable |
| Driver: earnings dashboard, heatmap, quests | ✓ | ✓ | ✓ | ✓ | ✓ | Exists |
| Offline/low-network states, retries, skeletons | ✓ | ✓ | ✓ | ✓ | ✓ | Weak today |

## Inventory

- Rider: 35 screens under `apps/rider-mobile/src/app` (home, request-ride,
  trip-tracking, trip-summary, wallet, history, chat, safety, shared rides,
  food/grocery/courier/roadside/fleet, loyalty, promotions, settings, …).
- Driver: dashboard, incoming-request, active-trip, earnings, trips, missions,
  documents, schedule, negotiation-offer, settings.
- Merchant: orders, menu, payouts, settings.

## Prioritized gaps

### P0 (trust + usability)
1. Map space on home/request screens: the sheet covers most of the map.
2. Pin-on-map: no crosshair, no explicit "use this location"; taps were ignored
   unless a mode was armed (fixed: bare tap now fills the next empty field).
3. Route line missing on every map (fixed: bridge sent `{latitude,longitude}`
   where the WebView expected `{lat,lng}`).
4. Destination recents were hardcoded Algiers landmarks (fixed: real history).
5. Stuck onboarding when a permission dialog is dismissed (seen on device;
   needs a "retry / skip" affordance).
6. Driver request reachability: socket drops (Huawei/Honor battery management)
   leave the driver "online" but unreachable; needs a foreground service or
   keep-alive + reconnect banner.

### P1 (polish)
7. Consistent spacing/typography tokens across the three apps; empty/loading/
   error states everywhere (skeletons, retry buttons).
8. Trip tracking: share-trip link, driver card actions (call/chat), better ETA.
9. Negotiation thread UI (rider + driver): offer history, countdown, clear CTA.
10. Bottom sheets that drag (peek/half/full) instead of fixed heights.
11. Dark/light theme audit; contrast on map overlays.

### P2 (parity nice-to-haves)
12. Saved places management surfaced in the destination sheet.
13. Scheduled rides UI.
14. Driver heatmap + quests visual pass.
15. Accessibility pass (labels, tap targets ≥ 44px, dynamic font).

## Audit findings (code-level, 2026-12-23)

Checked against the rider/driver code while testing on a physical Honor device:

| # | Finding | Where | Status |
|---|---|---|---|
| 1 | Controlled `MapView` (`region` prop) silently overrides `animateToRegion` → recenter did nothing | `request-ride.tsx` | fixed (camera override state) |
| 2 | Map taps ignored unless a pick mode was armed first | `request-ride.tsx` | fixed (bare tap fills destination, then pickup) |
| 3 | Polyline points sent as `{latitude, longitude}` but the WebView bridge reads `{lat, lng}` → no route line anywhere | `packages/ui/react-native-maps-native-bridge.tsx` | fixed |
| 4 | Destination "recents" were hardcoded Algiers landmarks | `LocationSearchSheet.tsx` | fixed (real trip history, template fallback) |
| 5 | Permission dialogs awaited unbounded → onboarding spinner stuck forever when dismissed | `OnboardingFlow.tsx` | fixed (15 s bound) |
| 6 | `getCurrentPositionAsync` unbounded on cold GPS → pickup stuck on the Algiers demo centre | home, request-ride, driver dashboard | fixed (bounded + last-known + watch fallback) |
| 7 | expo-av `AVManager.installJSIBindings` NPE crashed the driver app on launch | driver build | worked around (module excluded; voice notes off) |
| 8 | Driver socket drops in background → removed from matching GEO | driver app | mitigated (foreground service + doze whitelist; Honor still kills it sometimes) |
| 9 | "Navigate" opens an external maps chooser instead of in-app navigation | `active-trip.tsx` | open |
| 10 | API/socket URLs duplicated as constants in 5+ files | mobile apps | open (centralize in `lib/config.ts`) |
| 11 | Demo credentials baked into bundles and login screens prefilled | rider/driver/dispatcher | open (pre-launch hardening) |
| 12 | 429 rate-limit responses not surfaced in the UI (silent failures) | api-client | open |
| 13 | No visible back/cancel/reset on several terminal states | rider screens | partly fixed (retry on no-driver) |
| 14 | No password change screen for admin (API exists) | admin-web | open |

## Batches

- **Batch 1 (this round):** polyline bridge fix · real recents · bare map-tap
  inference · device builds installed (rider+driver).
- **Batch 2:** map-space layout (draggable sheet), pin crosshair + confirm,
  permission retry on onboarding.
- **Batch 3:** trip-tracking and negotiation thread polish; driver request
  reachability (foreground service / reconnect banner).
- **Batch 4:** state handling (loading/empty/error), theme + a11y pass.
- **Batch 5:** merchant app pass and the admin live map.
