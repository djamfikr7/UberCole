---
title: Competitive Feature Expansion Blueprint
status: draft
last_updated: 2026-08-08
---

# Competitive Feature Expansion Blueprint

Research-based blueprint for extending UberCole with advanced ride-hailing / mobility features modeled on **inDrive**, **Grab/Gojek**, **Uber**, **BlaBlaCar**, and **uShip**. Every feature includes technical design, API endpoints, Prisma schema changes, and integration notes that fit the existing monorepo architecture.

> **Status:** Research blueprint. Several modules below are now implemented and live
> (negotiation, shared rides, deliveries/courier, food/merchant, car-assist, fleet,
> tipping, trip-start PIN, scheduled rides, multi-stop — see [[Roadmap]] and the
> module pages). Unscoped items remain draft: implementation must not start without
> an approved spec, per wiki policy.

---

## 1. Current State Baseline

| Capability | UberCole today |
|---|---|
| Architecture | Fastify monolith (hexagonal per service area), BullMQ workers, Socket.IO + Redis adapter |
| Data | PostgreSQL 16 + PostGIS, Redis 7 (GEO, pub/sub, BullMQ), MinIO |
| Trip lifecycle | REQUESTED → MATCHING → MATCHED → ARRIVING → ARRIVED → IN_PROGRESS → COMPLETED (+ cancellations) |
| Matching | BullMQ worker: Redis GEO radii [5, 10, 20] km, 5-driver sequential cascade, 30 s offers, dispatcher override |
| Pricing | base + perKm + perMin + booking fee, zone surge (polygon) + dynamic surge (GEO), night surcharge, promos |
| Vehicles | ECONOMY, COMFORT, PREMIUM, XL, LUX, BIKE — seats, AC, pets flag |
| Payments | CASH (driver confirms) + WALLET only; 75/25 settlement; wallet top-up admin-confirmed |
| Multi-city | Only loose `cityId` strings on `PricingRule`/`Promotion` — **no City entity yet** (V1 = single city) |
| Feature flags | Redis-backed `feature-flags.service.ts`; V2 flags already stubbed: `scheduled_rides`, `shared_rides`, `multi_vehicle` |
| Roadmap | V2 (Q1 2027): multi-city, messaging, support, reviews, offline, federation, public API marketplace |

**Foundational gap:** every vertical below (intercity, delivery, freight, roadside, fleet) needs (a) a real `City` model and (b) a `serviceType` discriminator. These two changes are the prerequisite for everything else and are specified in [§11 Cross-Cutting Foundations](#11-cross-cutting-foundations).

---

## 2. Intercity / Multi-City Capabilities

### Competitive research

- **inDrive City to City:** door-to-door intercity rides; live in 30 countries / 600+ cities; in-app fare calculator; scheduled advance booking ("City to City" tab, book ahead); offer-based pricing applies to long distance too.
- **BlaBlaCar:** supply-side ridesharing — drivers publish a route + departure time + price per seat; passengers book seats; platform takes 10–20% commission per booking; trust scores ("Bla" levels), verified profiles, scheduled departures.
- **Uber Reserve:** pre-book up to 90 days ahead with a driver commitment; the earlier you book, the stronger the guarantee.
- **Intercity pricing models observed:** distance-tiered per-km rates, toll inclusion, fuel adjustment, **empty-return (deadhead) factor** priced into the fare (driver must return to home city), per-seat pricing for carpool legs.

### Technical design

- Add a real **`City`** entity (PostGIS boundary polygon, currency, timezone, active services) — see §11.
- **`IntercityRoute`** table: origin/destination city pair, distance, duration, per-km rate, toll fee, deadhead factor. Pricing service gains an `intercityPricing` path: `fare = (km × perKmRate) + tollFee + bookingFee`, capped by a per-city max.
- **Scheduled intercity rides:** `Trip.scheduledAt` + BullMQ **delayed job** (`delay = scheduledAt − now` minus a lead window) that enqueues the normal matching job; driver pre-commit model for reserve-style bookings (driver accepts ahead of time; both sides commit with a cancellation fee).
- **Carpool / ride sharing (BlaBlaCar model):** new supply-side flow — driver publishes a `RidePosting` (route, departure, seats, price per seat); riders search + book seats. No GEO cascade needed: matching is **route-corridor search** (PostGIS `ST_DWithin` on corridor geometry or matching origin/destination city + time window).
- Long-distance routing: prefer **Valhalla** (better long-route profiles) over OSRM for intercity geometry; both already wired in Maps Service.
- Multi-city driver operations: `DriverCityAssignment` join table (per-city status) so a driver can toggle online per city; city-level driver quotas.

### API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/cities` | List active cities (id, name, currency, timezone) |
| GET | `/cities/:id` | City details + service coverage |
| GET | `/intercity/estimates?originCityId&destinationCityId&seats` | Fare estimate incl. tolls + deadhead |
| POST | `/intercity/rides` | Book intercity ride (now or scheduled) |
| POST | `/intercity/postings` | Driver publishes a seat-availability ride |
| GET | `/intercity/search?originCityId&destinationCityId&date` | Rider searches published rides |
| POST | `/intercity/postings/:id/booking` | Rider books seats on a posting |
| GET | `/scheduled-rides` / DELETE `/scheduled-rides/:id` | Rider manage pre-booked rides |
| POST | `/admin/cities` · POST `/admin/intercity-routes` | Admin: city + route pricing CRUD |
| POST | `/admin/drivers/:id/cities` | Admin: assign driver to cities |

### Database schema

```prisma
model City {
  id          String   @id @default(cuid())
  name        String
  countryCode String
  timezone    String
  currency    String   @default("USD")
  boundaryGeo String   @db.Text  // GeoJSON polygon
  isActive    Boolean  @default(true)
  intercityRoutesFrom IntercityRoute[] @relation("RouteOrigin")
  intercityRoutesTo   IntercityRoute[] @relation("RouteDest")
  pricingRules PricingRule[]
  zones       SurgeZone[]
  createdAt   DateTime @default(now())
}

model IntercityRoute {
  id             String  @id @default(cuid())
  originCityId   String
  originCity     City    @relation("RouteOrigin", fields: [originCityId], references: [id])
  destCityId     String
  destCity       City    @relation("RouteDest", fields: [destCityId], references: [id])
  distanceKm     Float
  durationSec    Int
  baseFare       Decimal @db.Decimal(12, 2)
  perKmRate      Decimal @db.Decimal(12, 2)
  tollFee        Decimal @db.Decimal(12, 2) @default(0)
  deadheadFactor Float   @default(1.5) // empty-return priced into fare
  isActive       Boolean @default(true)
  @@unique([originCityId, destCityId])
}

model RidePosting {
  id             String   @id @default(cuid())
  driverId       String
  vehicleId      String
  originCityId   String
  destCityId     String
  departureAt    DateTime
  arrivalAt      DateTime?
  totalSeats     Int
  bookedSeats    Int      @default(0)
  pricePerSeat   Decimal  @db.Decimal(12, 2)
  status         String   // PUBLISHED, FULL, CANCELLED, COMPLETED
  bookings       SeatBooking[]
  createdAt      DateTime @default(now())
  @@index([originCityId, destCityId, departureAt])
}

model SeatBooking {
  id        String   @id @default(cuid())
  postingId String
  posting   RidePosting @relation(fields: [postingId], references: [id], onDelete: Cascade)
  riderId   String
  seats     Int
  amount    Decimal  @db.Decimal(12, 2)
  status    String   // RESERVED, CONFIRMED, CANCELLED, COMPLETED
  paymentId String?
  createdAt DateTime @default(now())
  @@index([riderId, status])
}

model ScheduledRide {
  id           String   @id @default(cuid())
  tripId       String   @unique
  scheduledAt  DateTime
  committedDriverId String?  // Reserve-style pre-commit
  commitWindowMin   Int      @default(60)
  status       String   // PENDING, PRE_COMMITTED, IN_PROGRESS, CANCELLED
  createdAt    DateTime @default(now())
  @@index([scheduledAt, status])
}

model DriverCityAssignment {
  driverId String
  cityId   String
  status   String   @default("ACTIVE") // ACTIVE, INACTIVE
  joinedAt DateTime @default(now())
  @@id([driverId, cityId])
}
```

### Integration considerations

- `Trip` gains `tripKind` (CITY | INTERCITY), `scheduledAt`, `isCarpool`, `seatsRequested`, `routeId?` — see §11 consolidated diff.
- Matching worker stays untouched for city rides; intercity uses route-corridor search + scheduled jobs (new `intercity.worker.ts`).
- Enable via existing feature flags: `scheduled_rides`, `shared_rides` (already stubbed V2 flags).
- Driver app needs a new "Publish intercity ride" screen; rider app an "Intercity" tab; both are separate flows from the city ride.
- Analytics: intercity trip KPIs (per-route volume, avg fare/km, seat occupancy).

---

## 3. Dynamic / Negotiable Pricing (inDrive Model)

### Competitive research

- **inDrive core model:** rider sets an offer price → drivers accept, decline, or **counter-offer** → rider sees responding drivers (rating, vehicle, ETA) and **chooses** one. Drivers also see destination + price before accepting (supply-side transparency).
- **Oxford Economics study:** in-app fare bargaining leads to *more completed trips* — negotiation converts price-sensitive riders and idle drivers.
- **Uber/Bolt counterpoint:** algorithmic fixed pricing + surge; inDrive competes on price discovery in price-sensitive markets (consistent with UberCole's Algeria cash-first market).
- **uShip (freight):** reverse auction — carriers compete with quotes on posted shipments (same pattern reused for freight in §6).

### Technical design

- **`NegotiationOffer`** lifecycle: rider posts offer (pickup, destination, vehicle type, amount) → published to eligible drivers via Redis pub/sub channel `negotiation:{zoneId}` → drivers respond (ACCEPT | COUNTER) within a time-box (e.g., 60 s window, max 2 counter rounds) → rider picks one response → `Trip` created with `fareFinal = agreed amount` and surge **bypassed** (negotiation replaces surge).
- **Price floor:** `pricing.service.getFloorAmount()` — system-computed floor per route/vehicle (e.g., 70% of algorithmic fare) so offers can't sink below cost; counter-offers bounded between floor and a cap.
- **Driver eligibility:** ONLINE + ACTIVE vehicle of the type + within zone (Redis GEO), not already in N active negotiations; rate-limit offers per user (anti-spam) via `@fastify/rate-limit`.
- **Dual-track UX:** rider chooses "Negotiate" (offer flow) or "Instant fare" (current algorithmic flow). Both enqueue distinct workers; negotiation expiry handled by a BullMQ `negotiation.worker.ts` job.
- Driver responses are pushed to the rider in realtime; rider selection endpoint atomically converts the winning response + offer to `ACCEPTED` (guard against double-pick).

### API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/negotiation/offers` | Rider posts fare offer |
| GET | `/negotiation/offers/:id` | Status + live driver responses |
| POST | `/negotiation/offers/:id/counter` | Driver counter-offer |
| POST | `/negotiation/offers/:id/accept` | Rider picks a driver → creates Trip |
| POST | `/negotiation/offers/:id/withdraw` | Rider withdraws |
| GET | `/negotiation/offers/:id/floor` | Suggested floor for the route (shown pre-offer) |
| POST | `/admin/negotiation/floor` | Admin: per-city/vehicle floor % config |
| Socket | `negotiation:offer` → driver room `zone:{zoneId}` | New offer broadcast |
| Socket | `negotiation:response` / `negotiation:counter` → rider | Driver responses |

### Database schema

```prisma
model NegotiationOffer {
  id               String   @id @default(cuid())
  riderId          String
  pickupLat        Float
  pickupLng        Float
  pickupAddress    String
  destinationLat   Float
  destinationLng   Float
  destinationAddress String
  vehicleType      VehicleType
  offeredAmount    Decimal  @db.Decimal(12, 2)
  floorAmount      Decimal  @db.Decimal(12, 2)
  status           String   // OPEN, ACCEPTED, WITHDRAWN, EXPIRED
  expiresAt        DateTime
  acceptedResponseId String?
  tripId           String?  // created trip on acceptance
  responses        NegotiationResponse[]
  createdAt        DateTime @default(now())
  @@index([status, expiresAt])
  @@index([riderId, createdAt])
}

model NegotiationResponse {
  id        String   @id @default(cuid())
  offerId   String
  offer     NegotiationOffer @relation(fields: [offerId], references: [id], onDelete: Cascade)
  driverId  String
  type      String   // ACCEPT, COUNTER
  amount    Decimal  @db.Decimal(12, 2)
  status    String   // PENDING, CHOSEN, DECLINED, EXPIRED
  respondedAt DateTime @default(now())
  @@index([offerId, status])
}
```

### Integration considerations

- `Trip.negotiationOfferId String?`; on acceptance, `Trip` is created directly in `MATCHED` state (skips matching worker) — add that transition guard to `trip-state-machine.ts`.
- Broadcast infra: drivers already join zone rooms via Socket.IO handlers — negotiation reuses `zone:{zoneId}` rooms instead of per-user rooms for multi-driver fan-out.
- New `src/workers/negotiation.worker.ts` (BullMQ): offer expiry, counter-round limits, cleanup.
- Pricing service exposes `getFloorAmount()`; surge logic is skipped when `negotiationOfferId` is present.
- Admin console: negotiation monitoring panel (offer volume, avg discount vs floor, time-to-match, win rate).
- Feature flag: `negotiable_pricing` (new).

---

## 4. Vehicle Services (Towing, Roadside Assistance, Maintenance)

### Competitive research

- **inDrive partnerships** (e.g., GARI PARTS Express): in-app booking of car towing, flat-tire replacement, emergency fuel delivery, lockout assistance, mobile mechanic, auto electrician — a marketplace of onboarded service providers, not owned fleets.
- **ReadyAssist / OCHO:** 24/7 dispatch of trained partners; pay-per-use (no membership) or subscription tiers.
- **Key model insight:** providers are onboarded + verified like drivers (documents, background), dispatched via the same geo-matching machinery, rated after each job.

### Technical design

- **`ServiceProvider`** profile (TOWING | ROADSIDE | GARAGE | MECHANIC) reusing the driver verification pattern (`DriverDocument` generalized, MinIO uploads, admin approval workflow).
- **`ServiceJob`** — a Trip sibling with its own lifecycle (REQUESTED → MATCHING → ASSIGNED → EN_ROUTE → ON_SITE → COMPLETED | CANCELLED) and the same payment/wallet/rating machinery.
- Service catalog per city with fixed price list (`ServicePricing`: TOW_PER_KM, TIRE_CHANGE, JUMP_START, FUEL_DELIVERY, LOCKOUT, MECHANIC_ON_SITE) — cash + wallet payment both apply.
- Dispatch reuses the **matching worker** with `serviceType=ROADSIDE` filter + provider GEO position (providers stream location via the same Socket.IO handler).
- **Maintenance module:** `MaintenanceRecord` per vehicle (mileage, service history) + `MaintenanceBooking` (appointment with a GARAGE provider, scheduled); reminders via BullMQ repeatable jobs (time/mileage based).
- Vehicle ties back to its service history: `Vehicle` gains `lastServiceMileage` / `lastServiceAt` (or derived from records).

### API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/roadside/requests` | Request help (type, location, vehicleId, description) |
| POST | `/roadside/requests/:id/accept` | Provider accepts |
| POST | `/roadside/requests/:id/status` | EN_ROUTE / ON_SITE / COMPLETED transitions |
| GET | `/roadside/requests/:id` | Live tracking |
| POST | `/maintenance/bookings` | Book garage appointment |
| GET | `/maintenance/bookings` · DELETE `/:id` | List / cancel appointments |
| GET | `/vehicles/:id/maintenance-history` | Service history per vehicle |
| POST | `/admin/providers` · GET `/admin/providers` | Onboard + list providers |
| GET | `/admin/roadside/requests` | Ops view of all service jobs |

### Database schema

```prisma
enum ServiceProviderType { TOWING, ROADSIDE, GARAGE, MECHANIC }

model ServiceProvider {
  id            String   @id @default(cuid())
  userId        String   @unique
  type          ServiceProviderType
  status        String   // PENDING, ACTIVE, SUSPENDED
  ratingAvg     Float    @default(5.0)
  totalJobs     Int      @default(0)
  currentLat    Float?
  currentLng    Float?
  documents     ServiceProviderDocument[]
  verifiedBy    String?
  verifiedAt    DateTime?
  createdAt     DateTime @default(now())
  @@index([type, status])
}

model ServiceProviderDocument {
  id        String   @id @default(cuid())
  providerId String
  type      DocumentType  // + LICENSE, INSURANCE, CERTIFICATION
  status    DocumentStatus @default(PENDING)
  fileUrl   String
  expiryDate DateTime?
  createdAt DateTime @default(now())
}

model ServicePricing {
  id          String   @id @default(cuid())
  providerType ServiceProviderType
  cityId      String
  serviceCode String   // TOW_PER_KM, TIRE_CHANGE, JUMP_START, ...
  baseFee     Decimal  @db.Decimal(12, 2)
  perKmFee    Decimal? @db.Decimal(12, 2)
  isActive    Boolean  @default(true)
  @@unique([providerType, cityId, serviceCode])
}

model ServiceJob {
  id           String   @id @default(cuid())
  serviceCode  String
  providerId   String?
  requesterId  String
  vehicleId    String?
  locationLat  Float
  locationLng  Float
  locationAddress String
  description  String?
  status       String   // REQUESTED, MATCHING, ASSIGNED, EN_ROUTE, ON_SITE, COMPLETED, CANCELLED
  fareEstimate Decimal? @db.Decimal(12, 2)
  fareFinal    Decimal? @db.Decimal(12, 2)
  paymentMethod PaymentMethod @default(CASH)
  paymentId    String?
  scheduledAt  DateTime?
  completedAt  DateTime?
  createdAt    DateTime @default(now())
  @@index([status, createdAt])
  @@index([providerId, status])
}

model MaintenanceRecord {
  id        String   @id @default(cuid())
  vehicleId String
  serviceJobId String?  // link when booked via roadside
  mileageKm Int
  serviceType String
  providerId String?
  cost      Decimal  @db.Decimal(12, 2)
  notes     String?
  performedAt DateTime @default(now())
  @@index([vehicleId, performedAt])
}

model MaintenanceBooking {
  id          String   @id @default(cuid())
  vehicleId   String
  providerId  String
  serviceType String
  scheduledAt DateTime
  status      String   // REQUESTED, CONFIRMED, IN_PROGRESS, COMPLETED, CANCELLED
  reminderSentAt DateTime?
  createdAt   DateTime @default(now())
  @@index([providerId, scheduledAt])
}
```

### Integration considerations

- `ServiceJob` should share the payment/settlement core: recommend extracting a small `settleJob()` helper in `payments.service.ts` so Trip, ServiceJob, Delivery, Freight all settle through one code path (see §11 payee abstraction).
- Dispatcher live map shows roadside jobs alongside trips; admin gets provider performance KPIs.
- Ratings: `Rating.targetType` extension (USER | PROVIDER | MERCHANT) so the existing rating flow works for providers.
- Feature flag: `vehicle_services` (new). Provider apps: extend driver-mobile into a multi-mode driver/provider app with a mode switcher.

---

## 5. Delivery Services (Food, Courier, Grocery)

### Competitive research

- **inDrive Courier:** parcels up to ~20 kg, multiple deliveries per run, door-to-door, live tracking, scheduled pickup; dedicated business courier portal with transparent rates.
- **Grab (GrabFood/GrabExpress/GrabMart) & Gojek (GoFood/GoSend/GoMart):** food delivery marketplace (merchant commission), instant courier, grocery with slot scheduling.
- **UberEats / Uber Connect:** courier-mode toggle in the driver app; recipient tracking links; PIN/photograph proof of delivery.
- **Operational pattern:** merchant onboarding + commission %, courier dispatch via same geo-matching, COD or wallet for both order and delivery fee.

### Technical design

- **`Delivery`** job model (COURIER | FOOD | GROCERY): sender/recipient info, parcel attributes (weight, dimensions, declared value, fragile), optional COD amount, and `DeliveryStop[]` for multi-stop runs (pickup + N drops; sequencing via OSRM table API for ≤5 stops, nearest-neighbor otherwise).
- **Food/grocery marketplace:** `Merchant` onboarding (status workflow, commission rate, delivery radius) + `MerchantItem` catalog + `MerchantOrder` → auto-creates a `Delivery`. Merchant confirms, courier picks up, recipient confirms with PIN or photo (MinIO).
- **Courier mode toggle** on `DriverProfile.serviceTypes` (RIDE | DELIVERY | FREIGHT | INTERCITY) — one app, multiple modes (Grab driver pattern).
- **Recipient tracking:** public link with `trackingToken` (unauthenticated) — `GET /public/deliveries/:token`; live location via Socket.IO `delivery:location`.
- Grocery: slot-based scheduling (pick window) vs on-demand; scheduled deliveries reuse the BullMQ delayed-job pattern from §2.
- COD: reuse the cash-confirmation flow (courier confirms receipt of COD amount; wallet COD capture instant).

### API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/deliveries/estimate` | Quote (parcel attrs, distance, vehicle class) |
| POST | `/deliveries` | Create on-demand parcel delivery |
| POST | `/deliveries/:id/stops` | Add/arrange stops |
| GET | `/deliveries/:id` · GET `/deliveries` | Track / history (sender & courier) |
| POST | `/deliveries/:id/cancel` | Cancel before pickup |
| POST | `/deliveries/:id/confirm-recipient` | PIN/photo proof of delivery |
| POST | `/merchants/register` · POST `/admin/merchants/:id/approve` | Merchant onboarding |
| POST | `/merchants/:id/items` · GET `/merchants/:id/items` | Catalog management |
| POST | `/merchants/:id/orders` | Food/grocery order (auto-creates Delivery) |
| GET | `/public/deliveries/:token` | Recipient tracking (unauthenticated) |
| Socket | `delivery:offer`, `delivery:status`, `delivery:location` | Realtime events |

### Database schema

```prisma
model Delivery {
  id             String   @id @default(cuid())
  senderId       String
  courierId      String?
  serviceType    String   // COURIER, FOOD, GROCERY
  parcelWeightKg Float?
  parcelDimensions Json?  // {l, w, h}
  declaredValue  Decimal? @db.Decimal(12, 2)
  codAmount      Decimal? @db.Decimal(12, 2)
  status         String   // REQUESTED, MATCHING, ASSIGNED, PICKUP_EN_ROUTE, AT_PICKUP, PICKED_UP, DELIVERING, DELIVERED, COMPLETED, CANCELLED
  fareEstimate   Decimal? @db.Decimal(12, 2)
  fareFinal      Decimal? @db.Decimal(12, 2)
  paymentMethod  PaymentMethod @default(CASH)
  paymentId      String?
  trackingToken  String   @unique
  merchantOrderId String?
  scheduledAt    DateTime?
  completedAt    DateTime?
  stops          DeliveryStop[]
  createdAt      DateTime @default(now())
  @@index([senderId, status])
  @@index([courierId, status])
  @@index([status, scheduledAt])
}

model DeliveryStop {
  id           String   @id @default(cuid())
  deliveryId   String
  delivery     Delivery @relation(fields: [deliveryId], references: [id], onDelete: Cascade)
  sequence     Int
  type         String   // PICKUP, DROP
  lat          Float
  lng          Float
  address      String
  contactName  String?
  contactPhone String?
  recipientNote String?
  arrivedAt    DateTime?
  leftAt       DateTime?
  @@index([deliveryId, sequence])
}

model Merchant {
  id               String   @id @default(cuid())
  userId           String   @unique
  name             String
  status           String   // PENDING, ACTIVE, SUSPENDED
  logoUrl          String?
  cityId           String
  commissionRate   Float    @default(0.2)
  deliveryRadiusKm Int      @default(5)
  ratingAvg        Float    @default(5.0)
  walletId         String?  // payout wallet
  items            MerchantItem[]
  orders           MerchantOrder[]
  createdAt        DateTime @default(now())
}

model MerchantItem {
  id          String   @id @default(cuid())
  merchantId  String
  name        String
  description String?
  price       Decimal  @db.Decimal(12, 2)
  imageUrl    String?
  category    String?
  isAvailable Boolean  @default(true)
}

model MerchantOrder {
  id          String   @id @default(cuid())
  merchantId  String
  userId      String
  items       Json     // [{itemId, qty, price}]
  subtotal    Decimal  @db.Decimal(12, 2)
  deliveryFee Decimal  @db.Decimal(12, 2)
  total       Decimal  @db.Decimal(12, 2)
  status      String   // CREATED, CONFIRMED, PREPARING, READY, PICKED_UP, DELIVERED, CANCELLED
  deliveryId  String?
  createdAt   DateTime @default(now())
  @@index([merchantId, status])
  @@index([userId, createdAt])
}
```

### Integration considerations

- **DriverProfile.serviceTypes** `String[]` filter added to matching worker eligibility (RIDE drivers don't get delivery offers and vice versa; mode switcher in driver app).
- Settlement: merchant payout = order total − commission − delivery fee, credited to merchant wallet on `DELIVERED` (mirrors 75/25 driver settlement; generalize the split config).
- Wallet `type` extended with `MERCHANT_PAYOUT`; food COD handled by existing cash confirmation.
- Analytics: delivery KPIs (avg delivery time per segment, merchant GMV, courier utilization, food vs courier mix).
- Feature flags: `courier_delivery`, `food_delivery` (new). Admin console gets Merchant section.

---

## 6. Freight / Logistics

### Competitive research

- **inDrive Freight:** book trucks for cargo within town or city-to-city; offer-your-fare applies; freight-specific insurance; auto-complete when driver forgets to finish.
- **uShip / digital freight matching:** shippers post shipments; **carriers compete with quotes** (reverse auction); load boards match shipper demand with carrier capacity; spot market pricing.
- **Key distinction vs courier (§5):** freight = larger vehicle classes (pickup → heavy truck), declared cargo specs, loading/unloading, proof of delivery, insurance on value, time-slot pickup windows.

### Technical design

- **`FreightOrder`** with cargo spec (type, weight, volume, pieces, loading/unloading flags), vehicle class (new `FreightVehicleClass`: PICKUP, LIGHT_TRUCK, HEAVY_TRUCK), optional insurance on declared value, scheduled pickup window.
- **Two matching modes:**
  1. *Reverse auction (inDrive/uShip style):* shipper posts → `FreightBid[]` from eligible drivers within a bid window (BullMQ expiry job) → shipper picks a bid → order ASSIGNED.
  2. *Load board (supply-side):* drivers publish `FreightCapacity` (route + available payload + price/km) → shippers search + book. Same pattern as §2 RidePosting.
- **Multi-stop freight:** `FreightStop[]` + per-stop fee + wait-time pricing.
- **Proof of delivery:** photo + signature capture → MinIO; `podUrl`/`podSignatureUrl`; auto-complete timer fallback (inDrive pattern) so the shipper isn't blocked by a forgotten "complete".
- **Two-phase payment:** deposit (wallet) at booking + balance COD at delivery (cash confirmation reuse) — protects both parties for high-value cargo.
- **Vehicle capacity fields:** `payloadKg`, `volumeM3`, `hasLiftgate` on Vehicle (trucks only).

### API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/freight/orders/estimate` | Quote (cargo spec, vehicle class, route, stops) |
| POST | `/freight/orders` | Shipper posts freight order |
| POST | `/freight/orders/:id/bid` | Driver submits bid |
| POST | `/freight/orders/:id/assign` | Shipper accepts a bid |
| POST | `/freight/orders/:id/pod` | Upload proof of delivery (photo/signature) |
| GET | `/freight/orders/:id` · GET `/freight/orders` | Track / history (shipper & driver) |
| POST | `/freight/capacity` | Driver publishes available capacity |
| GET | `/freight/board?from&to&date&payloadKg` | Shipper searches load board |
| Socket | `freight:offer`, `freight:bid`, `freight:status` | Realtime events |
| POST | `/admin/vehicle-classes` · GET `/admin/freight/orders` | Admin: classes + ops view |

### Database schema

```prisma
enum FreightVehicleClass { PICKUP, LIGHT_TRUCK, HEAVY_TRUCK }

model FreightOrder {
  id               String   @id @default(cuid())
  shipperId        String
  driverId         String?
  vehicleClass     FreightVehicleClass
  cargoType        String   // BOXES, PALLETS, VEHICLE, MOVING, HEAVY, OTHER
  weightKg         Float
  volumeM3         Float?
  pieces           Int      @default(1)
  loadingRequired  Boolean  @default(false)
  unloadingRequired Boolean @default(false)
  insuranceAmount  Decimal? @db.Decimal(12, 2)
  insuranceFee     Decimal? @db.Decimal(12, 2)
  pickupLat        Float
  pickupLng        Float
  pickupAddress    String
  dropoffLat       Float
  dropoffLng       Float
  dropoffAddress   String
  depositAmount    Decimal? @db.Decimal(12, 2)   // wallet deposit at booking
  fareEstimate     Decimal  @db.Decimal(12, 2)
  fareFinal        Decimal? @db.Decimal(12, 2)
  status           String   // POSTED, BIDDING, ASSIGNED, AT_PICKUP, IN_TRANSIT, DELIVERED, COMPLETED, CANCELLED
  paymentMethod    PaymentMethod @default(CASH)
  paymentId        String?
  podUrl           String?
  podSignatureUrl  String?
  pickupWindow     Json?    // {start, end} ISO strings
  bidDeadline      DateTime?
  completedAt      DateTime?
  stops            FreightStop[]
  bids             FreightBid[]
  createdAt        DateTime @default(now())
  @@index([shipperId, status])
  @@index([status, bidDeadline])
}

model FreightBid {
  id        String   @id @default(cuid())
  orderId   String
  order     FreightOrder @relation(fields: [orderId], references: [id], onDelete: Cascade)
  driverId  String
  amount    Decimal  @db.Decimal(12, 2)
  status    String   // ACTIVE, WITHDRAWN, WON, LOST
  createdAt DateTime @default(now())
  @@index([orderId, status])
}

model FreightCapacity {
  id           String   @id @default(cuid())
  driverId     String
  vehicleId    String
  fromCityId   String?
  toCityId     String?
  availableFrom DateTime
  availableTo  DateTime
  payloadKg    Float
  pricePerKm   Decimal  @db.Decimal(12, 2)
  notes        String?
  status       String   // ACTIVE, BOOKED, EXPIRED
  createdAt    DateTime @default(now())
  @@index([fromCityId, toCityId, availableFrom, availableTo, status])
}

model FreightStop {
  id        String   @id @default(cuid())
  orderId   String
  sequence  Int
  lat       Float
  lng       Float
  address   String
  contactName String?
  arrivedAt DateTime?
  departedAt DateTime?
  @@index([orderId, sequence])
}
```

### Integration considerations

- `Vehicle` gains `payloadKg`, `volumeM3`, `hasLiftgate`, `vehicleClass FreightVehicleClass?` (truck registrations require these fields; `FreightVehicleClass` reuses the existing admin vehicle-verification workflow).
- New `src/workers/freight.worker.ts`: bid-window expiry, capacity expiry, auto-complete watchdog.
- Pricing: `freightPricing` = perKm × class rate + perStop fee + loading fee + insurance premium (rate % of declared value); intercity freight uses §2 deadhead math.
- Settlement: driver 75% of freight fare; platform keeps margin on loading/insurance fees; deposit vs COD handled by payment status machine (`DEPOSIT_PAID` → `BALANCE_COD`).
- Insurance is a *risk-pool V2* (see §8); V1 just collects and passes through to a partner policy.
- Dispatcher map + admin freight dashboard; freight appears in the same AnalyticsEvent stream.
- Feature flag: `freight` (new).

---

## 7. Multi-Modal Transportation (Two-Wheelers, Scooters, Bikes)

### Competitive research

- **Two-wheeler ride-hailing:** Gojek GoRide, GrabBike, Uber Moto dominate SE/South Asia congestion markets (Jakarta, Bangkok, Bangalore) — cheaper per km, faster in traffic; rider + one passenger, helmet required.
- **inDrive:** moto + auto/rickshaw verticals in Pakistan/India/LatAm markets with the same negotiation model.
- **Scooter/bike sharing (Lime, Bird, dockless systems):** company-owned fleet; QR/IoT unlock; per-minute pricing; geofenced parking zones; battery management for e-scooters; damage reporting.
- **Cargo bikes (Zoomo et al.):** last-mile delivery workhorses — relevant to §5 courier at low cost.

### Technical design

- **Two-wheeler rides (P2P):** `BIKE` vehicle type already exists — complete the vertical: moto driver onboarding (helmet rule, license class check via `DriverDocument`), separate `PricingRule` (lower perKm), matching eligibility already filters by type. Add `AUTO` (3-wheeler rickshaw) for South-Asian markets.
- **Fleet sharing (company-owned):** new `FleetVehicle` model (SCOOTER, BICYCLE, CARGO_BIKE) + `FleetRide` self-service flow: scan QR → unlock (API contract; MVP can simulate unlock, hardware/BLE integration is an adapter) → ride → end at a `ParkingZone` (geofence check via PostGIS) → per-minute charge to wallet (instant deduction, cash not applicable).
- **Parking zones:** `ParkingZone` polygons per city with capacity; end-ride validates the vehicle is inside one (grace radius), else surcharge.
- **Fleet ops:** battery level + health status on FleetVehicle; BullMQ sweep job moves low-battery vehicles to maintenance queue (ties into §4 MaintenanceRecord); ops dashboard.
- Fleet vehicles' locations maintained in a Redis GEO set `fleet:locations` for `GET /fleet/vehicles/nearby`.

### API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/trips` (vehicleType=BIKE/AUTO) | Existing endpoint — no change |
| GET | `/fleet/vehicles/nearby?lat&lng&radius&type` | Nearest available vehicles |
| POST | `/fleet/vehicles/:id/unlock` | QR unlock start |
| POST | `/fleet/rides/start` · `/fleet/rides/end` | Ride lifecycle (end = photo + zone check + charge) |
| GET | `/fleet/rides/active` | Rider's current fleet ride |
| POST | `/fleet/rides/:id/damage` | Damage report (photo) |
| GET | `/parking-zones` · POST `/admin/parking-zones` | Zone discovery + admin CRUD |
| POST | `/admin/fleet/vehicles` · GET `/admin/fleet/vehicles` | Fleet CRUD + health |
| Socket | `fleet:vehicle:status` | Availability/battery updates to ops |

### Database schema

```prisma
enum VehicleType { ECONOMY, COMFORT, PREMIUM, XL, LUX, BIKE, AUTO }

model FleetVehicle {
  id              String   @id @default(cuid())
  type            String   // SCOOTER, BICYCLE, CARGO_BIKE
  status          String   // AVAILABLE, IN_USE, MAINTENANCE, OFFLINE, LOW_BATTERY
  lat             Float?
  lng             Float?
  batteryLevel    Int      @default(100)
  qrCode          String   @unique
  lockStatus      String   // LOCKED, UNLOCKED
  parkingZoneId   String?
  cityId          String
  lastMaintenanceAt DateTime?
  mileageKm       Float    @default(0)
  createdAt       DateTime @default(now())
  @@index([status, cityId])
}

model FleetRide {
  id          String   @id @default(cuid())
  vehicleId   String
  userId      String
  startedAt   DateTime @default(now())
  endedAt     DateTime?
  startLat    Float
  startLng    Float
  endLat      Float?
  endLng      Float?
  minutes     Int?
  fareFinal   Decimal? @db.Decimal(12, 2)
  paymentId   String?
  status      String   // ACTIVE, ENDED, CANCELLED
  damageReport Json?
  createdAt   DateTime @default(now())
  @@index([userId, status])
  @@index([vehicleId, status])
}

model ParkingZone {
  id       String   @id @default(cuid())
  cityId   String
  name     String
  zoneGeo  String   @db.Text // GeoJSON polygon
  capacity Int      @default(10)
  isActive Boolean  @default(true)
}
```

### Integration considerations

- `PricingRule.perMinuteRate Decimal?` for fleet billing; charge on `FleetRide.end` via the wallet-charge path (same transaction pattern as trip wallet payments).
- Matching worker: only P2P modes (BIKE/AUTO) go through matching; fleet rides are self-service — no matching, no cash.
- Driver app mode switcher includes BIKE/AUTO; fleet rider flow lives in rider-mobile (scan screen) — no driver needed.
- Maps: parking-zone polygons rendered on dispatcher + rider maps (MapLibre/MapLibre Native already used).
- Analytics: fleet utilization, avg ride duration, battery drain rate, zone occupancy.
- Feature flags: `two_wheeler_rides`, `fleet_sharing` (new). Hardware (IoT locks) is out of scope — adapter interface only.

---

## 8. Financial Services (Wallet Expansion, P2P, Lending, Insurance)

### Competitive research

- **inDrive Money:** driver loans fully integrated in-app — apply, check balance, **repay automatically as they earn** (deduction % of each trip earning); AI-native loan origination; neobank partnerships (Fingular in Indonesia, Ammana money ops); credit cards in some markets.
- **Grab:** GrabPay wallet → PayLater BNPL (pay in 4 instalments / next month, no interest if on time), GrabRewards, GrabInsure, driver micro-loans; claims Grab's financial services address 20× the market of rides alone.
- **Relevance to UberCole:** wallet + driver earnings ledger already exist — the settlement event is the natural repayment hook. The cash-first Algeria market means **digital finance must be phased with regulatory review**; partner rails (inDrive's model) over owning a bank.

### Technical design

- **Wallet expansion (V1 of this vertical):** P2P `WalletTransfer` (PIN-protected, daily limits, velocity checks), `BillPayment` (provider + reference lookup), merchant QR payment (`GET /wallet/qr/:code` → charge), KYC levels on Wallet (`kycStatus`, `kycLevel`).
- **Driver micro-lending (inDrive Money pattern):** `DriverLoan` — internal credit score from *existing* performance metrics (ratingAvg, cancellationRate, completedTrips30d, unconfirmedPayments, lateConfirmations); `LoanRepayment` worker: on each settlement event, atomically deduct `min(repaymentRatePct × earning, outstanding)` into the loan (hard cap e.g. 25% of earnings); overdue → driver suspension tie-in (existing suspension machinery).
- **Insurance products:** `InsuranceProduct` + `InsurancePolicy` (RIDE_ACCIDENT, VEHICLE, CARGO, HEALTH); premium from wallet or per-trip micro-premium; `InsuranceClaim` with MinIO document uploads and admin review queue.
- **BNPL (PayLater):** V3 — `CreditLine` with interest-free window + instalment schedules; needs more underwriting + regulatory work than driver loans.
- All money endpoints get `@fastify/rate-limit` + per-wallet daily caps + `AuditLog` for admin decisions.

### API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/wallet/transfers` | P2P transfer (PIN required) |
| GET | `/wallet/transfers` | Transfer history |
| GET | `/wallet/qr/:code` | Resolve merchant QR → pay |
| POST | `/wallet/qr/pay` | Confirm merchant payment |
| GET | `/bills/providers` · POST `/bills` | Bill payment catalog + pay |
| POST | `/loans/driver/apply` · GET `/loans/me` | Driver loan application + status |
| GET | `/loans/me/eligibility` | Score-based eligibility + max amount |
| POST | `/loans/:id/repay-now` | Manual early repayment |
| POST | `/insurance/products/:id/policies` | Purchase policy |
| GET | `/insurance/policies` · POST `/insurance/policies/:id/claims` | Policies + claims |
| POST | `/insurance/claims/:id/documents` | Upload claim evidence |
| POST | `/admin/loans/:id/approve` · `/reject` | Loan underwriting |
| GET | `/admin/insurance/claims` · POST `/admin/claims/:id/decide` | Claim review |

### Database schema

```prisma
model Wallet {
  // existing fields...
  kycStatus String @default("UNVERIFIED") // UNVERIFIED, PENDING, VERIFIED
  kycLevel  Int    @default(0)
  pinHash   String?  // argon2 — for transfers / QR pay
  dailyTransferLimit Decimal @default(200) @db.Decimal(12, 2)
  transfersSent   WalletTransfer[] @relation("TransferFrom")
  transfersRecv   WalletTransfer[] @relation("TransferTo")
  bills     BillPayment[]
}

model WalletTransfer {
  id           String   @id @default(cuid())
  fromWalletId String
  fromWallet   Wallet   @relation("TransferFrom", fields: [fromWalletId], references: [id])
  toWalletId   String
  toWallet     Wallet   @relation("TransferTo", fields: [toWalletId], references: [id])
  amount       Decimal  @db.Decimal(12, 2)
  fee          Decimal  @default(0) @db.Decimal(12, 2)
  note         String?
  status       String   // PENDING, SUCCESS, FAILED, REVERSED
  createdAt    DateTime @default(now())
  @@index([fromWalletId, createdAt])
  @@index([toWalletId, createdAt])
}

model BillPayment {
  id         String   @id @default(cuid())
  walletId   String
  providerCode String
  providerRef  String
  amount     Decimal  @db.Decimal(12, 2)
  fee        Decimal  @default(0) @db.Decimal(12, 2)
  status     String   // PENDING, SUCCESS, FAILED, REFUNDED
  receiptUrl String?
  createdAt  DateTime @default(now())
  @@index([walletId, createdAt])
}

model DriverLoan {
  id              String   @id @default(cuid())
  driverId        String
  principal       Decimal  @db.Decimal(12, 2)
  interestRatePct Float    @default(3)
  termMonths      Int      @default(6)
  repaymentRatePct Float   @default(20) // % of each trip earning
  status          String   // PENDING, ACTIVE, PAID, OVERDUE, DEFAULTED
  paidPrincipal   Decimal  @default(0) @db.Decimal(12, 2)
  paidInterest    Decimal  @default(0) @db.Decimal(12, 2)
  disbursedAt     DateTime?
  nextDueAt       DateTime?
  approvedBy      String?
  repayments      LoanRepayment[]
  createdAt       DateTime @default(now())
  @@index([driverId, status])
  @@index([status])
}

model LoanRepayment {
  id        String   @id @default(cuid())
  loanId    String
  loan      DriverLoan @relation(fields: [loanId], references: [id], onDelete: Cascade)
  amount    Decimal  @db.Decimal(12, 2)
  source    String   // EARNINGS_DEDUCTION, MANUAL
  tripId    String?
  createdAt DateTime @default(now())
  @@index([loanId, createdAt])
}

model InsuranceProduct {
  id            String   @id @default(cuid())
  code          String   @unique
  name          String
  type          String   // RIDE_ACCIDENT, VEHICLE, CARGO, HEALTH
  premium       Decimal  @db.Decimal(12, 2)
  coverageAmount Decimal @db.Decimal(12, 2)
  termMonths    Int      @default(12)
  isActive      Boolean  @default(true)
}

model InsurancePolicy {
  id            String   @id @default(cuid())
  productId     String
  userId        String
  status        String   // ACTIVE, EXPIRED, CANCELLED, PENDING_CLAIM
  premiumPaid   Decimal  @db.Decimal(12, 2)
  coverageAmount Decimal @db.Decimal(12, 2)
  startAt       DateTime
  endAt         DateTime
  claims        InsuranceClaim[]
  createdAt     DateTime @default(now())
  @@index([userId, status])
}

model InsuranceClaim {
  id           String   @id @default(cuid())
  policyId     String
  status       String   // SUBMITTED, UNDER_REVIEW, APPROVED, REJECTED, PAID
  amount       Decimal  @db.Decimal(12, 2)
  description  String
  documentUrls String[]
  decidedBy    String?
  decidedAt    DateTime?
  createdAt    DateTime @default(now())
  @@index([status, createdAt])
}
```

### Integration considerations

- **Repayment hook:** in `payments.service.ts` settlement transaction (driver earning credit), enqueue BullMQ `loan-repayment` job (or inline within the same transaction) — deduct at `repaymentRatePct` with a floor/ceiling, `WalletTransaction` types: `LOAN_DISBURSEMENT`, `LOAN_REPAYMENT`, `P2P_SEND`, `P2P_RECEIVE`, `BILL_PAYMENT`, `INSURANCE_PREMIUM`, `CLAIM_PAYOUT`, `MERCHANT_QR`.
- **Compliance first-class:** KYC gating on transfers/bills/loans; lending + insurance require licenses — the doc assumes *partner rails* (neobank adapter under `adapters/outbound/fintech/`) like inDrive's model, not owning the balance sheet.
- Wallet PIN: argon2-hashed `pinHash` (same hashing as passwords), set/reset via OTP (phone verified users only).
- Dispatcher/admin: loan book dashboard, overdue escalation (ties into existing suspension rules), claims review queue.
- Feature flags: `p2p_payments`, `bill_payments`, `driver_loans`, `insurance` (new).

---

## 9. Advanced Marketplace Features (Bidding, Comparison, Ratings)

### Competitive research

- **inDrive rider-side choice:** compare responding drivers by rating, vehicle (make/model/color/generation filters), arrival time, and offer before booking — the marketplace UX differentiator.
- **inDrive driver-side choice:** drivers see destination + price before accepting (reduces wasted pickups and cancellations).
- **uShip quote comparison:** parallel competing quotes with carrier profiles.
- **BlaBlaCar trust system:** verified profiles, trust scores, seat selection.
- **Pattern:** both sides are *markets*, not just dispatch queues — matching becomes preference-aware on both sides.

### Technical design

- **Driver cards on offer:** extend the negotiation/trip offer Socket payload with a driver summary card (rating, vehicle photo/model/color, ETA, response amount) so riders choose informed (see §3 — the pick step).
- **Driver-side trip preferences:** `DriverPreferences` (max pickup radius, min fare, max trip distance, vehicle-type toggles, destination allow/block list) — matching worker filters candidates *before* offering; rider can opt to hide destination (privacy toggle; tradeoff: fewer matched drivers).
- **Market price transparency:** `RoutePriceStat` — rolling 24 h avg/min/max fare per route corridor (GeoHash pair + vehicle type), maintained incrementally on trip completion (Redis counters → periodic flush to Postgres; or hourly BullMQ aggregation job). Shown pre-request + used for the §3 floor calibration.
- **Provider ratings everywhere:** `Rating.targetType` (USER | PROVIDER | MERCHANT | FREIGHT) + moderation queue hooks into the V2 Reviews module.
- **Bidding:** negotiation (§3) and freight bids (§6) both implement reverse auction on the same `NegotiationResponse`/`FreightBid` primitives — keep one shared auction helper in the domain layer.

### API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/market/price-stats?fromLat&fromLng&toLat&toLng&vehicleType` | Route price corridor stats |
| PATCH | `/drivers/me/preferences` | Driver filters (radius, min fare, destination policy) |
| GET | `/drivers/me/preferences` | Read preferences |
| GET | `/negotiation/offers/:id` | Includes driver cards (already in §3) |
| POST | `/trips/:id/driver-choice` | Explicit rider pick post-match (fallback) |
| POST | `/admin/market/floor` | Floor calibration per corridor/vehicle |

### Database schema

```prisma
model DriverPreferences {
  id               String   @id @default(cuid())
  driverId         String   @unique
  maxPickupRadiusKm Int     @default(10)
  minFare          Decimal? @db.Decimal(12, 2)
  maxTripDistanceKm Int?
  preferredVehicleTypes VehicleType[]
  destinationPolicy String  @default("ALLOW_ALL") // ALLOW_ALL, BLOCKLIST, ALLOWLIST
  destinationZones  String[] // zone/city ids per policy
  isActive         Boolean  @default(true)
  updatedAt        DateTime @updatedAt
}

model RoutePriceStat {
  id          String   @id @default(cuid())
  cityId      String
  fromCell    String   // geohash6 of pickup
  toCell      String   // geohash6 of destination
  vehicleType VehicleType
  windowStart DateTime
  windowEnd   DateTime
  avgFare     Decimal  @db.Decimal(12, 2)
  minFare     Decimal  @db.Decimal(12, 2)
  maxFare     Decimal  @db.Decimal(12, 2)
  sampleCount Int      @default(0)
  @@unique([cityId, fromCell, toCell, vehicleType, windowStart])
  @@index([windowEnd])
}
```

### Integration considerations

- Matching worker: insert the `DriverPreferences` filter between the GEO radius query and the DB eligibility filter (cheap: one indexed lookup per driver id).
- `trip:offer` Socket payload gains a `driverCard` object (rating, vehicle summary, ETA) — client renders the chooser sheet; falling back to current auto-accept when no negotiation.
- Price stats feed both the rider pre-request screen and `getFloorAmount()` (adaptive floor = max(70% algo fare, market min percentile)).
- Analytics: negotiation win-rate, avg accepted discount, driver preference adoption.
- Feature flag: `marketplace_choice` (new).

---

## 10. Specialized Transportation (WAV, Pets, Luggage, Child Seats, Cargo Bikes)

### Competitive research

- **Uber WAV:** wheelchair-accessible vehicles priced the same as UberX; dedicated WAV program + certification; also Uber Assist (one foldable wheelchair). Portland's PDX WAV program shows municipal regulation pressure — accessibility is often *legally required* in regulated markets.
- **Pet transport:** Uber Pet (per-trip fee), inDrive pet-friendly driver filters.
- **Luggage:** airport/intercity trips with luggage allowance per vehicle class; XL/trunk-space matching.
- **Cargo bikes:** last-mile delivery (see §7) — the specialized-transport answer for courier economics.
- **Pattern:** capabilities are *attributes of vehicles* + *request-time rider declarations*, filtered at matching time, with additive fees.

### Technical design

- **Vehicle capability model:** extend `Vehicle` with `wheelchairAccessible`, `luggageCapacity`, `childSeats`, `wavCertified` (+ `WAV_CERTIFICATION` DocumentType); admin verification workflow attests capabilities (extend `POST /admin/vehicles/:id/verify` payload).
- **Request-time declarations:** `POST /trips` payload gains `{ wheelchairRequired, petCount, luggageCount, childSeatCount }`; matching worker adds capability filters when declared.
- **Additive fees:** `PricingRule.petFee`, `luggagePerItemFee`, `childSeatFee` — additive in pricing service estimate + final fare; WAV priced at the ECONOMY rate (Uber model) with a configurable `wavSurcharge`.
- **Cargo bike:** `VehicleType.CARGO_BIKE` for courier mode (§5) with payload fields from §6 (`payloadKg`).
- Policy configurability per city (WAV regulation parity): admin toggles + required minimum WAV fleet % per city (V2 analytics).

### API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/trips` (extended payload) | Declare accessibility needs |
| GET | `/trips/fare-estimate` (extended) | Include pet/luggage/child fees |
| PATCH | `/drivers/me/vehicles/:id` | Set capability attributes |
| GET | `/vehicles/types?cityId` | Public catalog incl. capability flags |
| POST | `/admin/vehicles/:id/verify` (extended) | Attest capabilities |
| GET | `/admin/accessibility/stats?cityId` | WAV utilization, demand metrics |

### Database schema

```prisma
model Vehicle {
  // existing fields...
  wheelchairAccessible Boolean @default(false)
  wavCertified         Boolean @default(false)
  luggageCapacity      Int     @default(2)   // standard suitcases
  childSeats           Int     @default(0)
}

model Trip {
  // existing fields...
  wheelchairRequired Boolean @default(false)
  petCount           Int     @default(0)
  luggageCount       Int     @default(0)
  childSeatCount     Int     @default(0)
  petFee             Decimal? @db.Decimal(12, 2)
  luggageFee         Decimal? @db.Decimal(12, 2)
  childSeatFee       Decimal? @db.Decimal(12, 2)
}
```

- `DocumentType` + `WAV_CERTIFICATION`; `PricingRule` + `petFee`, `luggagePerItemFee`, `childSeatFee`, `wavSurcharge`.

### Integration considerations

- Matching worker eligibility adds: `wheelchairRequired ⇒ vehicle.wavCertified && wheelchairAccessible`, `petCount > 0 ⇒ vehicle.allowsPets`, `luggageCount ≤ vehicle.luggageCapacity`, `childSeatCount ≤ vehicle.childSeats`.
- Pricing service: additive fees applied in both `estimate` and final-fare recalculation (existing per-status recalculation hook).
- Rider app: accessibility chip selector on the request screen; driver app: capability flags on vehicle registration form.
- Compliance note: WAV regulations vary per city — per-city config in `City` settings; analytics track accessible-trip share.
- Feature flag: `specialized_transport` (new).

---

## 11. Business Services (Corporate Rides, Fleets, Expense Tracking)

### Competitive research

- **Uber for Business:** central billing (wallet or invoice), employee ride booking on company account, automatic expensing + reporting, budget controls, ride *policies* (allowed vehicle types, fare caps, business-hours windows), vouchers for events, admin dashboard, SAP Concur-style integrations.
- **Bolt Business:** corporate trips billed to company, expense tracking, admin management.
- **Fleet solutions:** company-owned vehicles operated by platform drivers with configurable revenue splits; per-vehicle analytics.

### Technical design

- **`BusinessAccount`** + **`BusinessMember`** (employee link): booking with `billing: BUSINESS` routes the fare to the account wallet (prefunded) or an invoice ledger (`Invoice`/`InvoiceLine`); employee never pays.
- **`BusinessPolicy`**: allowed vehicle types, max fare/trip, business-hours window, approval threshold (rides over $X require manager approval → `BusinessApproval` queue), cost-center requirement.
- **Expense reporting:** BullMQ job exports per-account/per-period trip reports (CSV/PDF → MinIO); member expense views; outbound webhook adapter for expense platforms (V3, same event infrastructure as AnalyticsEvent).
- **Vouchers:** `BusinessVoucher` — budget-capped, usage-limited promo codes for events (reuse Promotion with a budget ledger).
- **Company fleet:** `Vehicle.ownerType` (DRIVER | COMPANY) + `FleetAssignment` (vehicle ↔ driver ↔ company with `revenueSplitDriverPct`) — fleet drivers get vehicles, ops sees per-vehicle P&L.
- `Trip` gains `businessTrip`, `businessMemberId`, `costCenter`, `businessApprovalId`.

### API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/business/accounts` · GET `/admin/business/accounts` | Account CRUD (admin) |
| POST | `/business/accounts/:id/members` | Invite employee |
| PATCH | `/business/accounts/:id/policies` | Ride policies |
| GET | `/business/accounts/:id/reports?period&format=csv|pdf` | Expense report export |
| POST | `/business/accounts/:id/vouchers` | Budget-capped vouchers |
| POST | `/trips` (`billing: BUSINESS`) | Employee books corporate ride |
| POST | `/business/approvals/:id/decide` | Manager approves/rejects out-of-policy ride |
| GET | `/business/members/me/expenses` | Employee expense view |
| POST | `/admin/fleet-assignments` | Assign company vehicle to driver |
| GET | `/admin/fleet/vehicles/:id/pnl?period` | Per-vehicle P&L |

### Database schema

```prisma
model BusinessAccount {
  id           String   @id @default(cuid())
  name         String
  status       String   // ACTIVE, SUSPENDED
  billingMethod String  // WALLET, INVOICE
  walletId     String?
  monthlyBudget Decimal? @db.Decimal(12, 2)
  policy       BusinessPolicy?
  members      BusinessMember[]
  vouchers     BusinessVoucher[]
  invoices     BusinessInvoice[]
  createdAt    DateTime @default(now())
}

model BusinessPolicy {
  id              String   @id @default(cuid())
  accountId       String   @unique
  allowedVehicleTypes VehicleType[]
  maxFarePerTrip  Decimal? @db.Decimal(12, 2)
  allowedHours    Json?    // [{day, start, end}]
  approvalRequiredOver Decimal? @db.Decimal(12, 2)
  costCenterRequired Boolean @default(false)
}

model BusinessMember {
  id             String   @id @default(cuid())
  accountId      String
  userId         String   @unique
  department     String?
  costCenter     String?
  approvalLimit  Decimal? @db.Decimal(12, 2)
  status         String   // INVITED, ACTIVE, DISABLED
  createdAt      DateTime @default(now())
}

model BusinessVoucher {
  id        String   @id @default(cuid())
  accountId String
  code      String   @unique
  budget    Decimal  @db.Decimal(12, 2)
  spent     Decimal  @default(0) @db.Decimal(12, 2)
  validFrom DateTime
  validTo   DateTime
  maxUses   Int      @default(100)
  createdAt DateTime @default(now())
}

model BusinessApproval {
  id          String   @id @default(cuid())
  tripId      String?
  requesterId String
  amount      Decimal  @db.Decimal(12, 2)
  status      String   // PENDING, APPROVED, REJECTED
  approverId  String?
  decidedAt   DateTime?
  createdAt   DateTime @default(now())
}

model BusinessInvoice {
  id        String   @id @default(cuid())
  accountId String
  periodStart DateTime
  periodEnd   DateTime
  total     Decimal  @db.Decimal(12, 2)
  status    String   // DRAFT, SENT, PAID, OVERDUE
  pdfUrl    String?
  lines     Json     // [{tripId, date, member, costCenter, amount}]
  createdAt DateTime @default(now())
}

model FleetAssignment {
  id              String   @id @default(cuid())
  vehicleId       String
  driverId        String
  companyId       String   // BusinessAccount id
  revenueSplitDriverPct Float @default(75)
  status          String   // ACTIVE, PAUSED, ENDED
  startedAt       DateTime @default(now())
  endedAt         DateTime?
}
```

- `Vehicle.ownerType` (DRIVER | COMPANY) + `Vehicle.companyId String?`; `Trip.businessTrip`, `businessMemberId`, `costCenter`, `businessApprovalId`.

### Integration considerations

- Billing: business trips settle against the account wallet (prefunded) or accrue to `BusinessInvoice`; the existing settlement worker stays untouched — only the *payer* changes (rider wallet → account wallet → invoice ledger). Payment.payerId generalization in §11.
- Policy check runs at trip request (before fare estimate) — 400 with `POLICY_VIOLATION` code if outside policy; approval flow for over-threshold.
- Reporting uses existing trip aggregation patterns; CSV/PDF generation as a BullMQ job storing to MinIO (same pattern as document upload).
- Admin console gains a Business section (accounts, policies, approvals, P&L); dispatcher unaffected.
- Feature flag: `business_rides` (new).

---

## 12. Cross-Cutting Foundations

These two changes are prerequisites for nearly every section above. Both are formalized as accepted ADRs: **ADR-0016** (First-Class City Model) and **ADR-0017** (Service-Type Discriminator) — see [[DecisionLog]]. A dedicated design + migration plan is required before any vertical ships.

### 12.1 City model

`cityId` is currently a loose string on `PricingRule`/`Promotion`. Promote it to a first-class `City` entity (§2 schema) with PostGIS boundary, currency, timezone, and per-city feature-flag overrides. Consequences: pricing localization, intercity routing, fleet zoning, and per-market compliance toggles all key off it. **Migration:** backfill cities from existing `cityId` values; keep `PricingRule.cityId`/`Promotion.cityId` as FKs.

### 12.2 Service verticals (serviceType discriminator)

Add `serviceType` to `Trip` and introduce sibling job types: `ServiceJob` (§4), `Delivery` (§5), `FreightOrder` (§6), `FleetRide` (§7). Rather than a full `Job` refactor (high risk to the working trip state machine), keep Trip as-is and share the *services*, not the tables:

- **`payments.service.ts`** — generalize `settleJob(payee, amount, split, sourceJobType)`: payees become an abstraction (`driver`, `provider`, `merchant`, `courier`) with per-type split config; wallet transaction types extended.
- **`rating.service.ts`** — `Rating.targetType` (USER | PROVIDER | MERCHANT).
- **`notification.service.ts`** — template registry per job type.
- **`AnalyticsEvent`** — `eventType` namespaced per vertical (`freight.assigned`, `delivery.delivered`, ...).
- **Matching worker** — eligibility filter becomes `(serviceType, vehicleType, capability flags, driverPreferences)`; new workers are thin siblings (`negotiation`, `freight`, `intercity`, `loan-repayment`).
- **Realtime rooms** — extend to `job:{id}`, `provider:{id}`, `merchant:{id}`, `zone:{id}` (negotiation broadcast).

### 12.3 Recommended feature flags

```
negotiable_pricing, intercity, scheduled_rides (exists), shared_rides (exists),
courier_delivery, food_delivery, freight, vehicle_services, two_wheeler_rides,
fleet_sharing, p2p_payments, bill_payments, driver_loans, insurance,
marketplace_choice, specialized_transport, business_rides
```

---

## 13. Phased Rollout (mapped to Roadmap)

| Phase | Features | Rationale |
|---|---|---|
| **V2-a** (multi-city foundation) | City model, intercity + scheduled rides, RidePosting carpool | Roadmap V2 = 3+ cities; intercity is the highest-leverage expansion and reuses trip/payment code |
| **V2-b** (marketplace depth) | Negotiable pricing, driver preferences, market price stats, courier delivery | inDrive-identical differentiators; courier rides the existing BIKE type + matching |
| **V2-c** (service ecosystem) | Roadside/vehicle services, specialized transport capabilities, two-wheeler/AUTO vertical | Reuses verification, matching, pricing; adds WAV compliance value |
| **V3-a** (commerce) | Food/grocery marketplace, freight + load board | Merchant onboarding + commission machinery; freight reuses negotiation |
| **V3-b** (finance, regulated) | P2P, bills, driver loans, insurance, business services | Requires KYC + regulatory review; partner rails; business rides are lower-risk and can pull forward |
| **V3-c** (fleet ops) | Fleet sharing (scooters/bikes), company fleets, expense integrations | Hardware/IoT adapter + ops investment |

**Rule:** every vertical ships behind its feature flag, per city, with analytics events + admin dashboards before GA. Each vertical gets its own wiki module page + ADR when implementation begins (see [[DecisionLog]] template).

---

## 14. Sources

- inDrive — app store listings, indrive.com (delivery/freight pages), blog.indrive.com (City to City; financial services), help center (scheduled rides, freight booking), inDrive Money / Fingular coverage (DigFin).
- Oxford Economics study on fare bargaining (via ZAG Daily).
- BlaBlaCar — official site + business-model analyses (commission 10–20%, seat-based pricing).
- Grab — grab.com (Deliveries/Mobility/Financial Services), PayLater terms, GrabPay (Adyen).
- Gojek — GoRide/GoSend/GoFood coverage.
- Uber — Uber Moto, Uber WAV, Uber Reserve (90-day pre-booking), Uber for Business (billing/expense/reporting/vouchers).
- uShip + digital freight matching industry guides (load boards, quote competition).
- Roadside services: ReadyAssist, OCHO, GARI PARTS × inDrive partnership.
- Lime/Bird dockless scooter sharing patterns (unlock, per-minute pricing, parking zones, battery ops).

## Related

- [[Roadmap]] · [[FunctionalRequirements]] · [[Architecture]] · [[TechStack]] · [[DecisionLog]]
- [[modules/Matching]] · [[modules/Pricing]] · [[modules/Trips]] · [[modules/Payments]] · [[modules/Wallet]] · [[modules/Dispatcher]]
