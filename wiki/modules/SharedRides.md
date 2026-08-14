---
title: SharedRides
status: draft
last_updated: 2026-08-08
parent_module: SharedRides
---

# SharedRides

Algeria-first ride sharing: **taxi-collectif style sub-inter-city lines**, **inter-wilaya shared rides**, and **scheduled rides for gathering riders** (families, events, recurring trips). Seats, not vehicles, are the unit of trade. Extends ADR-0016/0017; refines [[../../CompetitiveFeatures]] §2 (intercity/carpool) with Algerian market design.

---

## 1. Algeria Market Context (design inputs)

| Factor | Reality | Design consequence |
|---|---|---|
| **Taxi collectif** | Fixed intra-city lines (e.g., Algiers centre → Bab Ezzouar), per-seat fare, depart-when-full | Sub-inter-city "Line" concept with registered stops + seat-based pricing + departure threshold |
| **Inter-wilaya shared taxis** | Hub-based shared taxis between wilayas, per-seat, often depart on schedule/fulfillment | Inter-city `SharedRoute` + scheduled departures + seat booking |
| **Family gatherings** | Weddings, circumcisions, Eid visits — a family books a vehicle for the group, multi-stop, cash-settled | Private "gathering" mode: whole-vehicle booking with multi-stop itinerary |
| **Cash economy** | Cash-on-delivery is the norm; wallets are top-up cash | Per-seat cash collection (driver confirms per rider) + wallet prepay option; no card dependency |
| **Currency** | DZD (Algerian Dinar) | `City.currency` drives display/settlement; per-seat fares in DZD |
| **Fuel/tolls** | A1/A2 autoroutes tolls; fuel price volatility | Intercity fares include tolls + fuel factor (per `IntercityRoute` deadhead/toll fields from blueprint §2) |
| **Regulation** | Intercity passenger transport needs permits; driver license classes B (cars) / D (minibus) | `SharedRoute` requires permit attestation (document type); vehicle class gates (VAN/MINIBUS) |
| **Recurrence** | Friday prayers, weekly market days, commuting rhythms | Recurring schedules (daily/weekly) with automatic departure materialization |

## 2. Design Principles

1. **Seats are the unit of trade** — one ride, N riders, per-seat fare, per-seat settlement.
2. **Collectif economics** — rides depart when the **departure threshold** is met (e.g., ≥3 of 4 seats); platform commission applies **per booked seat** (configurable, Vision: 5–20%).
3. **Two supply modes**: driver-published rides (supply-first, BlaBlaCar/collectif) and rider seat-requests (demand-first, extends the [[Negotiation]] module).
4. **Schedules materialize** — recurring templates are turned into concrete departures by BullMQ repeatable jobs, so riders book against real, time-bounded departures.
5. **Cash-first settlement** — driver confirms cash per rider at drop-off (mirrors the trip cash-confirmation flow); wallet prepay available.
6. **Reuses ADR-0017**: `SharedRide` is a sibling job table sharing the payment/settlement/rating machinery, not a fork of `Trip`.

## 3. Concepts & Lifecycle

```
SharedRoute (published supply: line or intercity corridor)
  └─ RideTemplate (driver's standing offer: route, vehicle, seats, price/seat, recurrence)
       └─ SharedRide (materialized departure: date/time, booked seats, status)
            └─ SeatBooking (rider → seats, payment, status)
            └─ SharedRideStop (pickup/dropoff sequence, times)
RiderSeatRequest (demand) ─→ drivers respond (reuses negotiation offer/response pattern)
```

**SharedRide status:** `SCHEDULED → PUBLISHED → FULL → DEPARTED → COMPLETED | CANCELLED`
- `SCHEDULED`: template materialized, not yet open for booking
- `PUBLISHED`: open for booking
- `FULL`: all seats booked (wait-list allowed)
- `DEPARTED`: driver confirmed departure (first stop passed)
- `COMPLETED`: all riders dropped off + cash confirmed
- `CANCELLED`: threshold not met at T-2h, or driver/rider cancellation

**Departure threshold rule:** bookings open until T-2h; if `bookedSeats < minSeatsToDepart` at T-2h → auto-cancel with notifications; if met → riders notified "confirmed departing". Exceptions: group/gathering bookings bypass the threshold (whole vehicle booked).

## 4. Modes

| Mode | Who drives it | Booking | Price | Notes |
|---|---|---|---|---|
| **Collectif line** (sub-inter-city) | Driver on a registered `Line` (city-internal, fixed stops) | Public seats | Fixed per-seat (city config) | The taxi-collectif experience; `Line` admin-registered per city |
| **Intercity shared ride** (inter-wilaya) | Driver on a `SharedRoute` between cities | Public seats | Driver-set per-seat + tolls/fuel (IntercityRoute math) | Searchable by corridor + date |
| **Gathering ride** (private group) | Organizer books whole vehicle | Private (all seats) | Fixed vehicle price or per-seat × seats | Multi-stop itinerary; cash or wallet; family events |
| **Seat request** (demand) | Rider posts need; drivers respond | Offer/response | Negotiated per seat | Reuses NegotiationOffer/Response with `seatCount` |

## 5. Database Schema (Prisma, additive)

```prisma
enum SharedRideMode { COLLECTIF, INTERCITY, GATHERING, SEAT_REQUEST }

model SharedRoute {
  id             String   @id @default(cuid())
  mode           SharedRideMode
  originCityId   String
  originCity     City     @relation("SharedOrigin", fields: [originCityId], references: [id])
  destinationCityId String
  destinationCity City    @relation("SharedDest", fields: [destinationCityId], references: [id])
  lineId         String?  // registered collectif line (city-internal) or null
  name           String?
  permitDocId    String?  // intercity transport permit attestation (DriverDocument)
  stops          SharedRouteStop[]
  isActive       Boolean  @default(true)
  createdAt      DateTime @default(now())
  @@index([originCityId, destinationCityId, isActive])
}

model SharedRouteStop {
  id        String   @id @default(cuid())
  routeId   String
  sequence  Int
  type      String   // PICKUP, DROPOFF
  lat       Float
  lng       Float
  address   String
  @@index([routeId, sequence])
}

model RideTemplate {
  id            String   @id @default(cuid())
  driverId      String   // DriverProfile id
  vehicleId     String
  routeId       String
  totalSeats    Int
  pricePerSeat  Decimal  @db.Decimal(12, 2)  // DZD
  minSeatsToDepart Int    @default(2)
  frequency     String   // ONCE, DAILY, WEEKLY
  daysOfWeek    Int[]    // 0=Sunday..6=Saturday (WEEKLY only)
  departureTime String   // "HH:MM" local (city timezone)
  validFrom     DateTime
  validTo       DateTime?
  status        String   // ACTIVE, PAUSED, ENDED
  createdAt     DateTime @default(now())
  @@index([routeId, status])
}

model SharedRide {
  id            String   @id @default(cuid())
  templateId    String?
  driverId      String
  vehicleId     String
  routeId       String
  mode          SharedRideMode @default(INTERCITY)
  departureAt   DateTime
  arrivalAt     DateTime?
  totalSeats    Int
  bookedSeats   Int      @default(0)
  pricePerSeat  Decimal  @db.Decimal(12, 2)
  minSeatsToDepart Int    @default(2)
  thresholdMet  Boolean  @default(false)
  status        String   // SCHEDULED, PUBLISHED, FULL, DEPARTED, COMPLETED, CANCELLED
  cancellationReason String?
  stops         SharedRideStop[]
  bookings      SeatBooking[]
  currentLat    Float?   // live driver position while DEPARTED
  currentLng    Float?
  departedAt    DateTime?
  completedAt   DateTime?
  createdAt     DateTime @default(now())
  @@index([routeId, departureAt, status])
  @@index([status, departureAt])
}

model SeatBooking {
  id           String   @id @default(cuid())
  rideId       String
  ride         SharedRide @relation(fields: [rideId], references: [id], onDelete: Cascade)
  riderId      String
  seats        Int      @default(1)
  amount       Decimal  @db.Decimal(12, 2)  // seats × pricePerSeat
  paymentMethod PaymentMethod @default(CASH)
  status       String   // RESERVED, CONFIRMED, COMPLETED, CANCELLED
  // Cash flow: driver confirms collection per booking at drop-off
  cashCollectedByDriver Boolean @default(false)
  paymentId    String?
  pickupStopSeq Int?
  dropoffStopSeq Int?
  createdAt    DateTime @default(now())
  @@index([rideId, status])
  @@index([riderId, status])
}

model RiderSeatRequest {
  id             String   @id @default(cuid())
  riderId        String
  originLat      Float
  originLng      Float
  originAddress  String
  destinationLat Float
  destinationLng Float
  destinationAddress String
  seats          Int      @default(1)
  departureWindow Json?   // {start, end} ISO — flexible time window
  offeredAmount  Decimal? @db.Decimal(12, 2)
  status         String   // OPEN, ACCEPTED, WITHDRAWN, EXPIRED
  expiresAt      DateTime
  responses      RiderSeatResponse[]
  createdAt      DateTime @default(now())
  @@index([status, expiresAt])
}

model RiderSeatResponse {
  id        String   @id @default(cuid())
  requestId String
  driverId  String
  amount    Decimal  @db.Decimal(12, 2)
  status    String   // PENDING, CHOSEN, DECLINED, EXPIRED
  createdAt DateTime @default(now())
  @@index([requestId, status])
}
```

**VehicleType additions:** `VAN` (7–9 seats) and `MINIBUS` (12–16 seats) — collectif/inter-wilaya vehicles; `PricingRule`/seating config per type. **DocumentType addition:** `INTERCITY_PERMIT`.

## 6. API Endpoints

| Method | Endpoint | Role | Purpose |
|---|---|---|---|
| POST | `/shared-routes` | DRIVER/ADMIN | Publish a route/line (permit-gated for intercity) |
| GET | `/shared-routes/search?fromCityId&toCityId&date&seats` | RIDER | Corridor + date search (intercity & collectif) |
| POST | `/shared-routes/:id/templates` | DRIVER | Create RideTemplate (schedule + seats + price) |
| GET | `/shared-routes/:id/departures?date` | RIDER/DRIVER | List materialized departures |
| POST | `/departures/:id/bookings` | RIDER | Book seats (RESERVED → CONFIRMED on threshold/payment) |
| DELETE | `/departures/:id/bookings/:bid` | RIDER | Cancel booking (before T-2h) |
| POST | `/departures/:id/start` · `/departures/:id/complete` | DRIVER | Ride lifecycle |
| POST | `/departures/:id/bookings/:bid/confirm-cash` | DRIVER | Per-rider cash collection (mirrors trip cash flow) |
| POST | `/shared-rides/gathering` | RIDER | Whole-vehicle private booking (multi-stop) |
| POST | `/seat-requests` · POST `/seat-requests/:id/respond` | RIDER/DRIVER | Demand-first seat negotiation |
| Socket | `ride:{id}` room: `ride:status`, `ride:location`, `ride:threshold-met` | — | Realtime ride room |

## 7. Scheduling & Materialization (gathering riders)

- **BullMQ repeatable job per RideTemplate** (cron from `frequency`/`daysOfWeek`/`departureTime`, city timezone): at **T-24h** materializes a `SharedRide` (SCHEDULED) → **T-12h** opens booking (PUBLISHED) → **T-2h** threshold check → **T-0** `DEPARTED` readiness + notifications.
- **Threshold check job**: if unmet at T-2h → auto-cancel + notify booked riders; if met → `thresholdMet=true` + "confirmed departing" push to riders + driver.
- **Gathering mode**: organizer books all seats at once (bypasses threshold); driver confirms; multi-stop itinerary editable until T-12h.
- **Notifications** (extend existing registry): `SEAT_CONFIRMED`, `RIDE_DEPARTING`, `RIDE_FULL`, `RIDE_CANCELLED_THRESHOLD`, `DRIVER_ARRIVING_STOP`, `CASH_COLLECTED`.

## 8. Settlement

- Per **booked seat**, mirroring the 75/25 driver/platform split (configurable per city per Vision):
  - Wallet prepay: rider wallet debited at booking (CONFIRMED), driver wallet credited at COMPLETED (settlement worker).
  - Cash: driver confirms per-booking collection at drop-off (`cashCollectedByDriver`), wallet credit on confirmation — same ledger pattern as trip cash payments.
- Platform commission per seat; `WalletTransaction` types: `SEAT_BOOKING`, `SEAT_EARNING`, `SEAT_REFUND`.

## 9. Realtime & Driver App

- Driver app gains a **"Shared ride" mode**: route playback between stops, per-stop rider list with cash-confirm buttons, live location streamed to `ride:{id}` room.
- Rider app: "Ridesharing" tab — search corridors, browse departures, book seats, live ride view with stop list + driver position; gathering organizer view (itinerary + invite link).

## 10. Intercity Courier Piggyback (V3, Algeria integration)

Inter-wilaya collectif taxis routinely carry parcels. Design: `ParcelSeat` on intercity SharedRide (capacity = 2 parcels per seat); shipper books a parcel slot; courier carries it; recipient confirms receipt (photo/PIN); COD capture reuses the cash flow. This unifies [[../../CompetitiveFeatures]] §5 (freight) and §6 (courier) with the shared-ride network at near-zero marginal cost.

## 11. Phasing

| Phase | Scope |
|---|---|
| **V2-b** | Collectif lines (one city) + intercity shared rides (one-off departures), seat booking, cash confirm + wallet prepay, ride room realtime |
| **V2-c** | RideTemplates + recurring schedules + threshold automation; gathering group bookings; seat requests (negotiation reuse) |
| **V3** | Intercity courier piggyback; VAN/MINIBUS onboarding + permit attestation; wait-lists |

## 12. Risks & Mitigations

| Risk | Mitigation |
|---|---|
| Intercity permit/regulatory exposure | `INTERCITY_PERMIT` document + admin attestation before route activation |
| No-show riders (collectif economics) | Deposit-free but cancellation window T-2h; repeated no-shows → rider suspension rules (existing machinery) |
| Threshold never met (driver loses the run) | Auto-cancel + compensation-free; drivers price to market; demand-first seat requests as fallback |
| Cash disputes per rider | Per-booking confirm + receipt (existing cash-confirmation ledger) |
| Vehicle class abuse (overloading) | `totalSeats` enforced at booking; driver suspension hook on overload complaints |

## Implementation Status (2026-08-08)

**Live (V2-b core):** collectif/intercity `SharedRoute` + stops (intercity permit-gated), `RideTemplate` (ONCE/DAILY/WEEKLY), manual + automatic materialization (5-min BullMQ tick: T-24h window, idempotent per departure minute), `SharedRide` lifecycle (PUBLISHED → FULL → DEPARTED → COMPLETED | CANCELLED), seat booking with seat-capacity guard, booking cancel, per-rider cash confirmation, driver start/complete, rider search by corridor+date, gathering whole-vehicle bookings. Feature flag `shared_rides`.

**Not yet implemented (designed):** `RiderSeatRequest` demand-first negotiation, threshold auto-cancel notifications (worker sets thresholdMet/cancels — push notification wiring pending), ParcelSeat intercity courier piggyback, VAN/MINIBUS onboarding flow, wait-lists.

**Files:** `src/routes/shared-rides.routes.ts` · `src/workers/shared-rides.worker.ts` · schema models (SharedRoute, SharedRouteStop, RideTemplate, SharedRide, SharedRideStop, SeatBooking) · driver screen `(tabs)/shared-rides.tsx` · rider screen `(tabs)/shared-rides.tsx`.

## Related

- [[../../CompetitiveFeatures]] §2 (intercity/carpool) · §3 (negotiation) · [[Negotiation]] · [[Matching]] · [[Pricing]] · [[Trips]] · [[../../FunctionalRequirements]] · [[../../DecisionLog]] (ADR-0018) · [[../../Vision]]
