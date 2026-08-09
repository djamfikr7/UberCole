---
title: Negotiation
status: implemented
last_updated: 2026-08-08
parent_module: Negotiation
---

# Negotiation

inDrive-style fare bargaining — riders post a price offer, drivers accept or counter, riders pick the winner and a Trip is created at the agreed amount (surge bypassed). Implements ADR-0017 / [[../../CompetitiveFeatures]] §3.

---

## Overview

The Negotiation module lets price-sensitive riders set their own fare. A rider posts an offer for a route; eligible nearby drivers are fan-out to over Socket.IO within a 60 s window; drivers respond with ACCEPT (offered amount) or COUNTER (own price); the rider picks one response and the system creates a Trip directly in `MATCHED` state with `fareFinal = agreed amount` and `surgeMultiplier = 1.0`.

References: [[../../Vision]] · [[../../TechStack]] · [[../../Architecture]] · [[Matching]] · [[Pricing]] · [[Trips]] · [[../../DecisionLog]] (ADR-0017)

## Business Rules

- **Floor enforcement:** offers and counters below 70% of the algorithmic fare (surge-aware) are rejected (`OFFER_BELOW_FLOOR`). Floor = `NEGOTIATION_FLOOR_FACTOR (0.7) × calculateFareEstimate()`.
- **One active offer per rider:** a rider cannot post a second offer while one is `OPEN` (`ACTIVE_OFFER_EXISTS`).
- **Offer window:** 60 s (`NEGOTIATION_OFFER_TTL_MS`); a BullMQ delayed job expires the offer + pending responses (`EXPIRED`) — guarded with `updateMany(status: OPEN)` so a concurrent accept can't be overwritten.
- **Driver eligibility:** ONLINE with an ACTIVE vehicle of the offered type; one response per driver per offer (`ALREADY_RESPONDED`); counters may not go below the floor.
- **Pick semantics:** only the owning rider can accept a response; the driver must still be ONLINE with an ACTIVE vehicle at pick time (`DRIVER_UNAVAILABLE`); the winning response becomes `CHOSEN`, all other pending responses `DECLINED`, the offer `ACCEPTED`.
- **Feature flag:** `negotiable_pricing` (Redis-backed, default OFF) gates offer creation and the floor endpoint.
- Negotiated trips bypass surge: `surgeMultiplier = 1.0`, `surgeFare = 0`; algorithmic breakdown is stored for the receipt but the agreed amount is authoritative (`fareEstimate = fareFinal = agreed`).

## Architecture

```
src/routes/negotiation.routes.ts        ← REST: offers, counter, accept, withdraw, floor
src/services/negotiation.service.ts     ← business rules, floor, trip creation (transaction)
src/services/pricing.service.ts         ← computeNegotiationFloor() + NEGOTIATION_FLOOR_FACTOR
src/workers/negotiation.worker.ts       ← BullMQ fanout + delayed expiry + realtime bridge
Redis channel negotiation:events        ← REST → Socket.IO bridge (HTTP never touches io)
Prisma: NegotiationOffer, NegotiationResponse, Trip.negotiationOfferId
```

### Realtime flow

```
REST POST /negotiation/offers
  → queues.negotiation.add('fanout')
  → worker: multi-radius GEO (5/10/20 km) → eligible ONLINE drivers with matching vehicle
  → publishes negotiation:events {type:'offer'} per driver
  → bridge emits Socket.IO 'negotiation:offer' → user:{driverId}
  → worker schedules delayed 'expire' job (60 s, jobId expire-{offerId})
Driver REST counter/accept → service publishes {type:'response'} → bridge → rider 'negotiation:response'
Rider REST accept {responseId} → transaction (trip MATCHED + offer closed) → bridge → rider 'negotiation:accepted', driver 'negotiation:chosen'
Delayed job → expireOffer() → bridge → rider 'negotiation:expired'
```

> **Operational note (worker pitfall):** a single BullMQ Worker must handle both job names via a `switch`. Two Workers on the same queue race and the wrong worker no-ops the other job type. Custom BullMQ jobIds must NOT contain `:` (`Custom Id cannot contain :`).

> **Operational note (ioredis GEO shape):** `redis.georadius(key, lng, lat, r, 'km', 'ASC')` returns a **flat `string[]`**; with `'WITHCOORD'` it returns `string[][]` (member + coords). Mapping `r[0]` over the flat form slices the first character of each member id — matching zero drivers. Always pass `WITHCOORD` (mirrors matching.worker.ts).

## Client wiring (2026-08-08)

- **rider-mobile:** `src/app/(tabs)/negotiate.tsx` — form (route/vehicle/payment/amount + floor preview via `GET /negotiation/floor`), posts the offer, then polls `GET /negotiation/offers/:id` every 3 s (TanStack Query `refetchInterval`) to render driver cards and pick a response; auto-returns to the form on expiry. Entry: "Negotiate Fare" button on home; hidden tab registered in `(tabs)/_layout.tsx`.
- **driver-mobile:** `driver-store.ts` — `negotiationOffer` state + `negotiation:offer` / `negotiation:chosen` socket listeners + `respondToNegotiation()` (accept/counter via REST); socket auth fixed (JWT now passed at handshake via `setSocketAuthToken` — the store socket was previously unauthenticated and dead). `src/app/(tabs)/negotiation-offer.tsx` renders the offer with Accept/Counter; dashboard shows a banner → screen. `initDriverSocket()` now called from the root layout.
- Realtime loop verified live: offer → fan-out → `negotiation:offer` socket → counter → rider pick → Trip MATCHED → `negotiation:chosen` socket.

## API

| Method | Endpoint | Role | Purpose |
|---|---|---|---|
| POST | `/negotiation/offers` | RIDER | Post fare offer (flag-gated) |
| GET | `/negotiation/offers/:id` | RIDER/DRIVER/ADMIN | Role-scoped detail + driver cards |
| POST | `/negotiation/offers/:id/counter` | DRIVER | Counter-offer |
| POST | `/negotiation/offers/:id/accept` | DRIVER/RIDER | Driver accepts amount; rider picks response → Trip |
| POST | `/negotiation/offers/:id/withdraw` | RIDER | Withdraw open offer |
| GET | `/negotiation/floor` | RIDER | Floor + algorithmic fare for a route (flag-gated) |

## Related

- [[Matching]] · [[Pricing]] · [[Trips]] · [[../../FunctionalRequirements]] · [[../../DecisionLog]] (ADR-0017)
- [[../../CompetitiveFeatures]] §3 (negotiable pricing) — §9 (driver cards / market floor)
