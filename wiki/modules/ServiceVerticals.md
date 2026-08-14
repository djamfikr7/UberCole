---
title: ServiceVerticals
status: draft
last_updated: 2026-08-08
parent_module: ServiceVerticals
---

# ServiceVerticals

Algeria-market designs for **scooter/moto**, **food delivery**, **car services**, and **goods/courier**. Each vertical references the generic blueprint ([[../../CompetitiveFeatures]] §4–§7) and adds the Algeria-specific decisions (DZD pricing, cash-on-delivery flows, provider verification, phasing). All follow ADR-0017: sibling job tables sharing the payment/settlement/rating machinery.

---

## 1. Scooter & Two-Wheeler (moto + fleet)

### Market context
Two-wheelers dominate Algerian city traffic (fuel is cheap, parking is scarce). P2P moto rides suit congested corridors; scooter fleets are a later option. Helmets are legally required; license class A.

### Design (from blueprint §7, Algeria-adapted)

| Aspect | Decision |
|---|---|
| P2P moto | `VehicleType.BIKE` already exists — complete the vertical: helmet flag on vehicle, license class A document check, per-km rate in DZD (cheaper than ECONOMY), matching filter already type-based |
| Fleet scooters | `FleetVehicle` (SCOOTER/BICYCLE) + `FleetRide` self-service: QR unlock, per-minute DZD pricing, `ParkingZone` geofence, battery ops — blueprint §7 models adopted as-is |
| Cash | **Not applicable to fleet rides** (wallet-only, instant charge on end) — P2P moto rides keep CASH |
| Compliance | Helmet rule enforcement via rider-facing reminder + driver suspension hook on safety complaints; license class in `DriverDocument` |
| Pricing | `PricingRule` per type in DZD; fleet per-minute from `PricingRule.perMinuteRate` |
| Phasing | V2-c: P2P moto (BIKE vertical complete). V3-a: fleet scooters (requires ops + QR hardware adapter) |

**New models:** `FleetVehicle`, `FleetRide`, `ParkingZone` (blueprint §7 schema), `VehicleType.AUTO` for 3-wheelers (South-market pattern, optional).

## 2. Food Delivery

### Market context
Food delivery is the most contested vertical in Algeria (Yassir, Temtem, FoodLabs). Winning factors: **cash on delivery**, low delivery fees, restaurant commission below 25%, Ramadan iftar rush handling.

### Design (from blueprint §5, Algeria-adapted)

| Aspect | Decision |
|---|---|
| Merchant onboarding | `Merchant` (commission 10–20% configurable), `MerchantItem` catalog, `MerchantOrder` → auto-`Delivery`; photo menu (MinIO) |
| COD-first | **Courier collects cash from the customer**; merchant share settled from courier-confirmed cash (extend the cash-confirmation ledger: `merchantPayout = orderTotal − commission − deliveryFee` credited to merchant wallet on courier confirmation) |
| Wallet prepay | Available for repeat customers; no card dependency |
| Delivery fee | Per-km DZD tariff + surge-free (price-sensitive market); free-delivery promos via existing Promotion module |
| Ramadan slots | `MerchantOrder.scheduledSlot` (iftar window) reuses scheduled-delivery pattern (BullMQ delayed materialization like [[SharedRides]] §7) |
| Courier eligibility | `DriverProfile.serviceTypes` includes DELIVERY; BIKE preferred for speed, car for family orders |
| Phasing | V3-a: courier + merchant marketplace in one pilot city (Algiers); Ramadan readiness as the launch gate |

**New models:** `Delivery`, `DeliveryStop`, `Merchant`, `MerchantItem`, `MerchantOrder` (blueprint §5 schema).

## 3. Car Services (roadside, towing, maintenance)

### Market context
Roadside assistance demand is real (old vehicle fleet, long highways); garages are informal but eager for booking + ratings. Towing is per-km priced; cash is the norm.

### Design (from blueprint §4, Algeria-adapted)

| Aspect | Decision |
|---|---|
| Provider onboarding | `ServiceProvider` (TOWING/ROADSIDE/GARAGE/MECHANIC) with document verification (license, insurance, garage registration) — reuses the driver-verification workflow |
| Service catalog | `ServicePricing` per city in DZD: TOW_PER_KM, TIRE_CHANGE, JUMP_START, FUEL_DELIVERY, LOCKOUT, MECHANIC_ON_SITE |
| Job lifecycle | `ServiceJob` sibling table: REQUESTED → MATCHING → ASSIGNED → EN_ROUTE → ON_SITE → COMPLETED; cash + wallet both settle via shared `settleJob` |
| Maintenance module | `MaintenanceRecord` per vehicle (mileage-based reminders via BullMQ repeatable jobs) + `MaintenanceBooking` (garage appointments) |
| Dispatch | Reuses the matching worker with `serviceType` filter + provider GEO position |
| Phasing | V3-a: roadside (towing/tire/fuel) first — highest demand; V3-b: garages + maintenance records |

**New models:** `ServiceProvider`, `ServiceProviderDocument`, `ServicePricing`, `ServiceJob`, `MaintenanceRecord`, `MaintenanceBooking` (blueprint §4 schema).

## 4. Goods & Courier

### Market context
Documents and small parcels between businesses/individuals (intra-city), plus e-commerce COD deliveries. Intercity parcels ride on the shared-ride network ([[SharedRides]] §10).

### Design (from blueprint §5/§6, Algeria-adapted)

| Aspect | Decision |
|---|---|
| Parcel spec | `Delivery` with weight/size/declared value; ≤20 kg courier standard (inDrive pattern) |
| COD capture | **Recipient pays cash to the courier**; sender pays fee upfront (wallet) or cash at pickup; courier confirms both (extend cash-confirm per delivery) |
| Multi-stop | `DeliveryStop[]` sequencing (OSRM table ≤5 stops) for route runs |
| Intercity courier | **ParcelSeat piggyback on intercity SharedRide** (2 parcels per seat) — near-zero marginal cost, matches real collectif practice |
| Business courier | Recurring contract accounts (V3-c: ties into [[../../CompetitiveFeatures]] §11 business services) |
| Phasing | V2-c: intra-city document courier (BIKE) with COD. V3: intercity piggyback + e-commerce COD scale |

**New models:** `Delivery`, `DeliveryStop` (blueprint §5) + `ParcelSeat` (SharedRides §10).

## 5. Cross-Vertical Rules (Algeria)

1. **Currency**: every new price field is DZD-denominated via `City.currency`; UI/i18n shows `DA` with `ar/fr` locales (roadmap Localization module).
2. **Cash-first**: every vertical defaults `paymentMethod=CASH`; wallet is the upgrade path; no card gateways (ADR-0013 stands).
3. **Provider verification**: all new supply actors (merchants, providers, couriers, shared-ride drivers) onboard through the document workflow with admin attestation.
4. **Feature flags**: one flag per vertical (`scooter_p2p`, `fleet_sharing`, `food_delivery`, `vehicle_services`, `courier_delivery`, `shared_rides`, `seat_requests`) — see [[../../CompetitiveFeatures]] §12.3.
5. **Analytics**: per-vertical KPIs namespaced in `AnalyticsEvent` (`food.order.created`, `svc.job.completed`, `courier.delivered`, `ride.departure.completed`).
6. **Phasing order** (ADR-0019): shared rides → courier → food → roadside → fleet/scooter. Each ships per city, per flag, with admin dashboards before GA.

## Implementation Status (2026-08-08)

**Live (MVP slices):** intra-city courier with recipient COD (`Delivery` + courier assign/pickup/deliver, fare = 200 DA base + 40 DA/km) · food delivery MVP (`Merchant` + items + orders auto-creating a COD delivery, 150 DA fee, courier collects order total) · roadside/towing (`ServiceProvider` register, `ServicePricing` catalog, `ServiceJob` assign/complete) · fleet scooters (wallet-only: 50 DA unlock + 25 DA/min, nearby + unlock + end) · P2P moto via existing BIKE class. Flags: `courier_delivery`, `food_delivery`, `vehicle_services`, `fleet_sharing`.

**Not yet implemented (designed):** merchant admin approval workflow (auto-active in pilot), Ramadan slot scheduling, maintenance records/bookings, per-city ServicePricing admin CRUD, fleet parking-zone enforcement + QR hardware, ParcelSeat intercity piggyback, business courier accounts.

**Files:** `src/routes/delivery.routes.ts` · `car-services.routes.ts` · `food.routes.ts` · `fleet.routes.ts` · rider screens (courier/food/roadside/fleet) · driver Jobs hub (`(tabs)/jobs.tsx`) · admin Cities page.

## Grocery (2026-08-09, P03)

**Live:** `Merchant.kind = GROCERY` (restaurant vs supermarket) · `MerchantSlot` (day/startMin/endMin/capacity per store) · slot-based ordering: `POST /merchants/:id/orders` with `slotId` computes a concrete `pickupWindow` (ISO start/end from the slot's weekday+time) and enforces capacity atomically (`booked >= capacity → 409 SLOT_FULL`) · `GET /merchants?kind=GROCERY` filter · merchant detail returns slots + items · rider `grocery.tsx` screen (store list → slots with remaining capacity → items → COD checkout with delivery fee 150 DA) · food.routes slot endpoints admin-created (`POST /merchants/:id/slots`).

**Status:** E2E Part C covers kind filter, slot creation, capacity guard (2nd order → 409) and pickupWindow; browser pass verified store/slots/menu UI on the rider app.

## Related

- [[../../CompetitiveFeatures]] §4 (vehicle services) · §5 (delivery) · §6 (freight) · §7 (multi-modal)
- [[SharedRides]] · [[Negotiation]] · [[../../DecisionLog]] (ADR-0019) · [[../../Vision]]
