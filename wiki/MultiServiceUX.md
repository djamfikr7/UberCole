# Multi-Service Super-App UX — Research & Design Guide (Yassir/Careem/Grab)

**Status:** Research (2026-08-09)
**Purpose:** Design rules for the UberCole unified rider experience + merchant app,
competing with Yassir / Careem / Grab / Gojek in the Algeria market.
**Sources:** Koos agency Careem Super-App case study (koos.agency), Menabytes Careem
Super-App launch, suffescom super-app build guide, Grab UX case studies, Yassir product pages.

---

## 1. What the leaders do (observed patterns)

### Careem ("the everything app", MENA)
- **Map is the living backdrop** — the ride map stays visible while a vertical
  service tile grid floats above it. Mobility and context are never lost.
- **Service tiles, city-dependent** — a user in Dubai sees `Car · Hala Taxi · Bike ·
  Food · Delivery · Shops`; Lahore sees a different set. The tile system is a
  registry: adding a service = registering a tile (icon, color, label, route).
- **Unified design language** — every service uses the same tokens, cards, and
  bottom sheet patterns; onboarding new services is a design-system exercise
  ("Service Safari" / discoverability), not a re-skin.
- **Single account + wallet** — one login, one balance (Careem Pay) across every service.

### Yassir (Algeria's home-grown super app)
- Home is a **services carousel + content feed**: Ride / Food / Grocery / Cash
  (transfers) at the top, then merchant cards, promos, and order status cards.
- **Cash-first UI**: COD is first-class (payment method chips), not an afterthought.
- Bottom nav: **Home · Activity (orders) · Wallet · Profile** — one activity feed
  across all services.

### Grab / Gojek (Asia super apps)
- **Location hero bar** at top ("Where to?" / "Send to") — one search entry point
  that branches into ride, courier, or food destination flows.
- **Category grid** (Transport · Food · Mart · Express · Travel) + **personalized
  feed** below (promos, in-progress order cards).
- **In-progress state cards** pinned above the grid: active ride, food order,
  parcel — "continue where you left off".

### Shared success patterns (apply these)
1. **One hub, many tiles** — services are *tiles in a registry*, never separate apps.
2. **Persistent location/search bar** — the single "where are we going?" entry.
3. **Unified Orders/Activity hub** — every service's orders in one feed.
4. **In-progress card** — resume any active journey from home.
5. **Wallet + loyalty visible from home** — balance chip + tier badge.
6. **City-scoped availability** — tiles render per city/flag (we already have
   feature flags per vertical — reuse them as the tile gate).
7. **Consistent service identity** — each vertical has a fixed icon + color used
   everywhere (tile, order card, notification).

## 2. UberCole unified rider home (target composition)

```
┌────────────────────────────────────────────┐
│  [☰ Location: Algiers ▾]        [🔔][👤]  │  top bar: city + loyalty chip
├────────────────────────────────────────────┤
│  In-progress card (active trip/order)      │  ← resume card (auto)
├────────────────────────────────────────────┤
│  [Where to?  —  search bar]                │  ← unified entry (rides/courier/food)
├────────────────────────────────────────────┤
│  ◉ Ride   🛵 Scooters   🍽 Food            │  service tiles (flag-gated, colored)
│  🛒 Grocery 📦 Courier  🛟 Roadside        │
│  👥 Shared  💬 Negotiate  🏆 Loyalty       │
├────────────────────────────────────────────┤
│  Promo / announcement banner               │
│  Nearby scooters · open stores strip       │  live data strip
├────────────────────────────────────────────┤
│  [Home] [Orders] [Wallet] [Profile]        │  bottom tabs
└────────────────────────────────────────────┘
```

Rules:
- Tiles come from a **registry** (`SERVICE_TILES`): `{ key, icon, labelKey, color,
  route, flag }` — adding a vertical later = one registry entry.
- Tile visibility gated by the **existing feature flags** (`food_delivery`,
  `fleet_sharing`, `courier_delivery`, `vehicle_services`, `shared_rides`,
  `negotiable_pricing`) so per-city rollout works today.
- Every tile deep-links to the existing screen (no duplicate flows).
- All strings AR/EN/FR via the shared i18n store.

## 3. Merchant app (supply side for food/grocery)

- **Role app, not service app** — a third actor app mirroring rider/driver patterns.
- Tabs: **Dashboard (order inbox + stats) · Menu (items CRUD + availability) ·
  Slots (grocery pickup windows) · Settings (language, logout)**.
- Order inbox: status filters (CREATED/CONFIRMED/DELIVERED/CANCELLED), itemized
  lines, total, pickup window; COD note.
- Stats: today's orders, today's revenue (DZD), pending count.
- Web dev mode: Expo web (same as rider/driver) for fast iteration + browser testing.

## 4. Deliverables checklist

- [x] Merchant backend: order inbox, stats, item PATCH, owner view with slots,
      rider order hub (`GET /merchants/orders/me`)
- [x] `apps/merchant-mobile` — Expo app, same architecture (auth/api-client/tabs/i18n),
      web dev mode on :8083; MERCHANT role added to `UserRole` + auth register
- [x] Rider home → unified service hub (tile registry + resume card + search +
      live strip + 5th Orders tab)
- [x] E2E Part D: 17 new checks (role register, onboarding, item PATCH guards,
      inbox/stats, rider orders hub) — suite now **76/76**
- [x] Browser passes: merchant app (login → dashboard → menu → slots → settings/AR)
      and rider hub (9 tiles, live strip, Orders hub, AR switch)

## 5. Implementation notes

- **Service tile registry** lives in `rider-mobile/src/app/(tabs)/home.tsx`
  (`SERVICE_TILES`) — one entry per vertical: icon, brand color, i18n label, route.
- **Merchant identity**: `UserRole.MERCHANT`; the merchant row links `Merchant.userId`;
  onboarding is in-app (`POST /merchants`) with a 404 → onboard card flow.
- **Monorepo gotcha**: Expo apps need a local `node_modules/expo-router` symlink
  (Metro resolves the entry relative to the project root) and the
  `resolveRequest` react-18 pinning block in `metro.config.js` — the merchant
  app ships both (see its metro.config.js, mirroring rider/driver).
- **CORS**: every new app port must be added to the backend allowlist
  (`apps/backend/src/index.ts`).

## Related

- [[modules/ServiceVerticals]] · [[modules/Communications]] · [[modules/LoyaltyTiers]]
- [[TechStack]] · [[DesignTokens]] · [[DecisionLog]]
