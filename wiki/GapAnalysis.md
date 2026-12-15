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

### G2 — Push notifications & channel preferences (MEDIUM) — ✅ IMPLEMENTED 2026-08-11
`DeviceToken`, `NotificationPreference`, `NotificationDelivery` models exist (adopted from
drift reconciliation) but were **unused**: no token registration endpoint, no FCM/SMS/email
delivery. Flags `push/sms/email_notifications` exist. In-app notifications work only.

**Implementation**: `POST/DELETE /notifications/device-token`, `GET/PUT /notifications/preferences`;
FCM legacy-HTTP adapter (real send when `FCM_SERVER_KEY` set, 5s timeout) + Twilio/SES stubs;
channel delivery respects feature flags + user prefs + `mutedTypes` and writes `NotificationDelivery`
rows (SENT/FAILED/SKIPPED + providerError); token registration wired into rider/driver/merchant
apps (login/register/restore/logout); rider settings channel toggles (AR/EN/FR). E2E Part F (7 checks).

### G3 — Analytics pipeline (MEDIUM) — ✅ IMPLEMENTED 2026-08-11
`AnalyticsEvent` model was unused; frontend analytics (`packages/shared/analytics.ts`) is
client-only. No server-side ingestion/dashboards beyond admin stats.

**Implementation**: `POST /analytics/events` (batch ingest ≤50, zod envelope) +
`GET /admin/analytics/events` (list + type counts + filters); `analytics.service.ts`
fire-and-forget recorder with server-side hooks (login_success, trip_requested); admin
analytics page Events-by-type panel + recent-events card. E2E Part H (5 checks).

### G4 — Fleet parking zones (MEDIUM) — ✅ IMPLEMENTED 2026-08-11
`ParkingZone` model unused — no zone enforcement or QR hardware flow in `fleet.routes`.

**Implementation**: zone CRUD (`GET /fleet/parking-zones`, `POST/PATCH/DELETE
/fleet/admin/parking-zones`, GeoJSON Polygon validation) + unlock-time enforcement:
ray-cast point-in-polygon (`utils/geo.ts`); when active zones exist an available vehicle
must be inside one to unlock (422 OUTSIDE_PARKING_ZONE), otherwise legacy lenient mode;
vehicles auto-tagged with `parkingZoneId`. E2E Part I (6 checks incl. enforcement).

### G5 — Gamification / driver quests (LOW) — ✅ IMPLEMENTED 2026-08-11
`DriverQuest`/`DriverQuestProgress`/`DriverSubscription` adopted but were unimplemented.

**Implementation**: `quest.routes.ts` — admin CRUD (zod, validFrom/validTo, minRating,
applicableVehicleTypes) + `GET /quests/me` (lazy enrollment) + `POST /quests/:id/claim`;
`quest.service.ts` — trip-completion hook (fire-and-forget `advanceQuestProgress`) and
atomic bonus claim (bonusPaid guard + wallet credit in ONE transaction, `QUEST_BONUS`
ledger row); driver app Quests tab (progress bars, claim button, AR/EN/FR).
E2E Part J (6 checks). `DriverSubscription` remains unused (V2 tiering).

### G6 — Chat is polling, not realtime (LOW-MEDIUM) — ✅ IMPLEMENTED 2026-08-11
Trip chat polls `/messages/conversation/:tripId` every 4 s. Socket bridge (message events
via Socket.IO) is the V1 enhancement; call UI is API-ready but has no mic-capture UI.

**Implementation**: `emitToTripRoom()` bridge — REST-sent messages now emit `message:new`
to `trip:{id}` rooms; rider + driver chat screens join the room and ingest messages
instantly (polling kept as fallback). E2E Part G (5 checks incl. socket echo + bridge).
Call mic-capture remains V2.

### G7 — Rider active-trip restoration (LOW) — ✅ IMPLEMENTED 2026-08-11
`trip-store` is in-memory: after app restart the active trip card doesn't reappear
(backend has the MATCHED trip). Persist current trip or rehydrate from `/trips?status=active`.

**Implementation**: trip-store persists a snapshot (web/native storage) on set/status
changes and clears it on terminal states; `rehydrateTrip()` restores the snapshot instantly
then reconciles against `GET /trips?status=active` (server = source of truth, status
mapping REQUESTED/MATCHING→searching, MATCHED→driver_matched, …); called on home mount.

### G8 — Dead/legacy model (LOW) — ✅ RESOLVED 2026-08-11
`AdminProfile` was never referenced; role checks use `User.role`. **Dropped** via
migration `20260811141500_drop_admin_profile` (removed the model + `User.adminProfile`
relation). Decision: role-based access lives on `User.role` (ADMIN/DISPATCHER); a future
RBAC layer (permission tables) would be built fresh per AdminDashboardPatterns research.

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
4. ~~**G2 push notifications**~~ ✅ DONE — device tokens + prefs endpoints, FCM adapter,
   delivery trail, rider prefs UI; E2E Part F
5. ~~**G6 chat realtime**~~ ✅ DONE — REST→socket bridge + client room joins; E2E Part G
6. ~~**G3 analytics ingestion**~~ ✅ DONE — ingest endpoint + server hooks + admin panel; E2E Part H
7. ~~**G4 parking zones**~~ ✅ DONE — CRUD + unlock enforcement; E2E Part I
8. ~~**G7 trip rehydration**~~ ✅ DONE — snapshot + server reconcile on app start
9. ~~**G8 dead AdminProfile**~~ ✅ DROPPED — migration `20260811141500_drop_admin_profile` + DecisionLog
10. ~~**G5 driver quests**~~ ✅ DONE — admin CRUD + trip progress hook + atomic bonus claim + Quests tab; E2E Part J
11. ~~**SMS/email adapters**~~ ✅ DONE — real Twilio REST + AWS SES (SigV4) adapters, env-gated, delivery trail
12. ~~**Call mic-capture**~~ ✅ DONE — rider/driver call panels record + upload voice notes (MediaRecorder web / expo-av native); E2E Part K
13. ~~**ADR-0020 Phase A**~~ ✅ DONE — shared MapLibre web surface in `packages/ui`, both apps aliased; Phases B–D remain
14. **ADR-0020 Phases B–D** — Valhalla + instructions, navigation/animations, self-hosted tiles/offline

## 2. Follow-ups recorded 2026-09-10 (audit, no severity inflation)

- **Saved places duality** — `/api/v1/places` (standalone table) vs `/users/me/saved-places`
  (`riderProfile.savedPlaces` JSON). Both work; consolidate to one source of truth
  before adding sharing/sync features. No data loss risk today.
- **Dispatcher overlap** — `/dispatch/*` (12 endpoints) vs `/dispatcher/*` (3 endpoints)
  cover assign/reassign with different guards. Both work; document one as canonical
  or merge before extending ops tooling.
- **Dispatch alert acks in-memory** (`acknowledgedAlerts` Set) — acks lost on restart.
  Acceptable for ops display; persist (Redis/DB) if ack audit becomes required.
- **Driver weekly availability** (`/drivers-ext/schedule`, Redis hash) is unintegrated
  with scheduled-ride matching and invisible to admin/dispatcher. Wire or drop in V2.
- **Recurrence / reschedule for SCHEDULED trips** — out of scope per spec; only cancel
  exists today. Revisit if Reserve-style flows are requested.

## 3. Consolidation follow-ups recorded 2026-12-14

Multi-project harvest (`docs/integration/01-idea-inventory.md`) confirms the gaps above and adds sequencing in
`docs/integration/03-implementation-backlog.md`. Closed as a side effect of that pass:

- **Observability** — `x-request-id` + Prometheus `/metrics` (was: health-only). See `src/plugins/observability.ts`.
- **Recency-weighted ratings** — stored `ratingAvg` is now the 90-day-half-life weighted value; raw average still returned.
- **Session revoke API** — list/revoke endpoints exist; only the client UI remains.

Still open (priority order): double-entry ledger (W2), immutable audit chain, trust score/flags/appeals,
dispatch decision traces + persistent acks, provider approvals + delivery proof/tracking, OpenAPI contract
diff, k6/chaos/security suites, per-city feature-flag consumption, Valhalla fallback.

## Related

- [[Architecture]] · [[DecisionLog]] · [[Roadmap]] · [[TestingStrategy]] · [[MultiServiceUX]]
