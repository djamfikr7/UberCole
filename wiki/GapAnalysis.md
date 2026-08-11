# Gap Analysis — Spec vs Implementation Audit (2026-08-11)

**Status:** Audit (2026-08-11)
**Method:** recursive feature verification (unit 121/121, E2E 76/76, live API probes,
route-path diff backend↔frontend, Prisma model coverage, auth matrix, socket probes)
**Related:** [[TestingStrategy]] · [[DecisionLog]] · [[Architecture]] · [[Roadmap]]

---

## 1. Verified working (baseline)

- **Backend**: 166 routes registered; migrations clean (14, up to date); typecheck green;
  unit tests **121/121**; E2E **76/76** (journey + comms/grocery/loyalty/merchant + stress, p95 ~73 ms).
- **All 5 apps** typecheck clean; bundles compile; services healthy.
- **Auth**: full role matrix verified (401 no/bad token, 403 cross-role on admin/dispatcher,
  MERCHANT owner-scoped routes, admin 200). Refresh flow rejects empty tokens.
- **Realtime**: live probe — rider creates trip → driver socket receives `trip:offer` → match.
  Negotiation channels verified by E2E.
- **Cross-app journey** (E2E Part A): rider books → driver accepts → trip progresses/completes →
  cash 75/25 settlement → admin/dispatcher visibility.
- **New admin surfaces**: loyalty tiers + SOS queue (P04/P02) verified live.
- **i18n**: 460+ keys × FR/AR/EN across every rider/driver screen; DZD formatting; browser-verified.

## 2. Fixed during this audit

| # | Finding | Fix |
|---|---------|-----|
| F1 | `payments.service.test` 3 failures after P04 driver-bonus wiring (mock missing `loyaltyTier`/`trip.count`) | mock extended; **`computeUserTier` defensive BRONZE fallback** when config table empty (never crashes pricing/payments) |
| F2 | Admin **Payments / Ratings / Settings pages called nonexistent routes (404)** | Added `GET /admin/payments` + `POST :id/refund`, `GET /admin/ratings` + `POST :id/flag` + `DELETE :id`, `GET/PUT /admin/settings` (new `PlatformSetting` KV model + `Rating.flagged/flaggedAt`; migration `admin_moderation_settings`) — all verified live |

## 3. Critical gaps (highest impact first)

### G1 — Delivery / food / grocery settlement is a money hole (CRITICAL) — ✅ IMPLEMENTED 2026-08-11
The courier delivery chain (courier, food, grocery) has **no settlement**:
- Rider pays courier cash; `codCollected: true` is a flag only — **no wallet credit,
  no earnings tracking, no platform commission, no merchant payout**.
- Food/grocery: `MerchantOrder.status` stays `CONFIRMED` forever (never `DELIVERED`),
  so the merchant inbox "delivered" view is always empty.
- ADR-0019 promised "merchant payout credited on courier confirmation" — **not implemented**;
  `Merchant.commissionRate` is stored but unused.
- **Fix scope**: merchant/courier wallet ledger (reuse `WalletTransaction` types
  `MERCHANT_EARNING`/`COURIER_EARNING`), settlement on `deliver` (commission split per
  `Merchant.commissionRate`, courier fee + COD), and `MerchantOrder.status → DELIVERED` sync.

**Implementation (2026-08-11)**: `settlement.service.ts` (idempotent `settleDelivery` on
`settledAt` guard), `settlement.routes.ts` (merchant ledger, payout requests + admin
confirm/reject, settlement overview/ledger, pay-sender COD, merchant registry + suspend +
commission), schema migration `20260811110514_settlement_engine`. UIs: merchant-mobile
Wallet tab (balance, revenue, payout request, history, ledger) + admin-web Settlements /
Payouts / Merchants pages (sidebar Finance section). E2E Part E: 21 checks, all green
(split math, wallet credits, idempotency, payout lifecycle, COD obligations).

### G2 — Push notifications & channel preferences (MEDIUM)
`DeviceToken`, `NotificationPreference`, `NotificationDelivery` models exist (adopted from
drift reconciliation) but are **unused**: no token registration endpoint, no FCM/SMS/email
delivery. Flags `push/sms/email_notifications` exist. In-app notifications work only.

### G3 — Analytics pipeline (MEDIUM)
`AnalyticsEvent` model unused; frontend analytics (`packages/shared/analytics.ts`) is
client-only. No server-side ingestion/dashboards beyond admin stats.

### G4 — Fleet parking zones (MEDIUM)
`ParkingZone` model unused — no zone enforcement or QR hardware flow in `fleet.routes`.

### G5 — Gamification / driver quests (LOW)
`DriverQuest`/`DriverQuestProgress`/`DriverSubscription` adopted but unimplemented (V2).

### G6 — Chat is polling, not realtime (LOW-MEDIUM)
Trip chat polls `/messages/conversation/:tripId` every 4 s. Socket bridge (message events
via Socket.IO) is the V1 enhancement; call UI is API-ready but has no mic-capture UI.

### G7 — Rider active-trip restoration (LOW)
`trip-store` is in-memory: after app restart the active trip card doesn't reappear
(backend has the MATCHED trip). Persist current trip or rehydrate from `/trips?status=active`.

### G8 — Dead/legacy model (LOW)
`AdminProfile` never referenced; role checks use `User.role`. Safe to remove or keep as schema
scaffold (decision needed).

## 4. Spec items still designed-only (per DecisionLog/Roadmap)

- Merchant admin approval workflow (pilot auto-actives; V3 approval) — `POST /merchants/:id/activate` exists (admin), onboarding flow pending
- Ramadan slot scheduling · maintenance records/bookings · intercity ParcelSeat piggyback · business courier accounts
- Maps replacement (ADR-0020 proposal — MapLibre+Valhalla phases A–D not started)
- Loyalty wallet cashback credit (hook reserved; `wallet.cashback` transaction type unused)
- Public feature-flags endpoint for per-city tile gating (client registry lists all tiles)

## 5. Recommended next steps (priority order)

1. ~~**G1 settlement engine**~~ ✅ DONE 2026-08-11 — wallets + splits + payout lifecycle +
   COD obligations + admin oversight (see `wiki/modules/SettlementEngine.md`); E2E Part E green
2. ~~**Admin capability gaps**~~ ✅ DONE 2026-08-11 — verification revoke + merchant docs,
   performance scorecard UI, manual dispatch override, broadcast city targeting,
   user temp/permanent suspension + ban UI, pricing delete, audit date filters,
   merchant registry (see `wiki/AdminCapabilityMatrix.md` + `wiki/AdminDashboardPatterns.md`)
3. ~~**Resilience hardening**~~ ✅ DONE 2026-08-11 — process guards, socket try/catch +
   location throttle, Redis commandTimeout + fail-open fallbacks, circuit breakers wired,
   maps degradation, client timeouts/retry/single-flight refresh (see `wiki/ResilienceAudit.md`)
4. **G2 push notifications** — device-token registration (rider/driver/merchant apps),
   FCM adapter behind the existing flags, notification preferences UI
5. **G6 chat realtime** — Socket.IO message events to `user:{id}` rooms (reuse negotiation bridge)
6. **G3 analytics ingestion** — POST /analytics events + admin analytics page wiring
7. **G4 parking zones** — zone CRUD + unlock-time validation
8. **G7 trip rehydration** — restore active trip on app start
9. **G8** — drop `AdminProfile` or document as scaffold
10. **ADR-0020 maps** — Phase A rendering unification (largest UX win per cost)

## Related

- [[Architecture]] · [[DecisionLog]] · [[Roadmap]] · [[TestingStrategy]] · [[MultiServiceUX]]
