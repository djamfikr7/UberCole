# Phase 3 — Vendor + Rider + real-time

> **Goal:** the full 16-step [[../golden-path]] works end-to-end locally.
> Vendor accepts, marks ready; rider claims, picks up, delivers, confirms
> COD; customer sees live updates; rider records BARIDI Mob settlement.

## Acceptance

[[../golden-path]] steps 11–15 pass:
- 11. Vendor sees the order (WS), accepts, marks ready.
- 12. Rider sees the order in their available list, claims.
- 13. Rider navigates to restaurant, slides to pick up.
- 14. Rider delivers to customer, slides to confirm (COD confirmation fires).
- 15. Rider records BARIDI Mob settlement.

## Parallel-agent split

**3 agents + the coordinator.**

### Agent A — Vendor screens

Files:
- `apps/mobile/app/(vendor)/index.tsx` → [[../screens/vendor/01-orders]] ⭐
- `apps/mobile/app/(vendor)/menu.tsx` → [[../screens/vendor/03-dishes]]
- `apps/mobile/app/(vendor)/menu/add.tsx` → [[../screens/vendor/04-add-dish]]
- `apps/mobile/app/(vendor)/menu/[id].tsx` (edit dish)
- `apps/mobile/app/(vendor)/history.tsx` → [[../screens/vendor/05-history]]
- `apps/mobile/components/OrderActionCard.tsx`
- `apps/mobile/components/SoldOutToggle.tsx`

Done means:
- Vendor sees incoming orders live (WS).
- Accept / Reject / Ready buttons work and the row updates in place.
- Dish CRUD works (Phase 3.1).
- History shows today's revenue DZD.

### Agent B — Rider screens

Files:
- `apps/mobile/app/(rider)/index.tsx` → [[../screens/rider/01-available]] ⭐
- `apps/mobile/app/(rider)/pickup.tsx` → [[../screens/rider/02-pickup]]
- `apps/mobile/app/(rider)/delivering.tsx` → [[../screens/rider/03-delivering]] ⭐
- `apps/mobile/app/(rider)/history.tsx` → [[../screens/rider/04-history]] ⭐
- `apps/mobile/components/SlideToConfirm.tsx`
- `apps/mobile/lib/location-tick.ts` (60 s timer, foreground in Phase 1)
- `apps/mobile/components/SettlementModal.tsx`

Done means:
- Online toggle works.
- Available orders list updates in real time as orders appear/disappear.
- Claim → navigate to [[../screens/rider/02-pickup]] → slide to pick up → [[../screens/rider/03-delivering]] → slide to confirm delivery.
- Slide-to-confirm fires both `POST /orders/:id/deliver` and `POST /payments/cod/confirm` atomically.
- History shows earnings + the Settle via BARIDI Mob modal records the settlement.

### Agent C — Backend (real-time, dispatch, status machine, riders)

Files:
- `services/api/src/plugins/realtime.ts` — wires Socket.IO + rooms
- `services/api/src/lib/realtime.ts` — thin wrapper over the RealtimeService
- `services/api/src/lib/dispatch.ts` — finds nearest online rider
- `services/api/src/routes/orders.ts` (extends) — `accept`, `reject`, `ready`, `claim`, `pickup`, `deliver`
- `services/api/src/routes/riders.ts` — `me`, `online`, `location`, `available-orders`
- `packages/adapters/realtime/ws.ts` — Socket.IO impl
- `packages/adapters/realtime/interface.ts`
- `packages/adapters/realtime/index.ts`
- `services/api/tests/orders-flow.test.ts` (end-to-end through the state machine)
- `services/api/tests/dispatch.test.ts`
- `services/api/tests/riders.test.ts`

Done means:
- WS server connects, JWT-authenticates, joins rooms.
- `order:created` fires when an order is POSTed.
- `order:status` fires on every transition.
- `rider:online` fires when a rider toggles.
- Dispatch: when vendor marks ready, the nearest online rider gets the order assigned (algorithm: haversine over last-known location, fall back to round-robin if no locations yet).
- Location tick writes to DB and broadcasts `rider:location` to the order's customer.

### Coordinator

Owns `packages/types/src/index.ts`, the merge, [[../../context.md]], [[../../prompts.md]].

## Disjoint-files guarantee

- A: only `apps/mobile/app/(vendor)/**` and a few vendor components.
- B: only `apps/mobile/app/(rider)/**` and a few rider components.
- C: only `services/api/src/{plugins,lib,routes}/**` for the realtime +
  riders + order-status-machine additions, and `packages/adapters/realtime/**`.
- Shared: `packages/types/src/index.ts` (coordinator); the `apps/mobile/lib/api.ts`
  client may need an update — the coordinator applies it.

## What ships at the end of Phase 3

| Endpoint | Status |
|---|---|
| `POST /orders/:id/accept` | ✅ |
| `POST /orders/:id/reject` | ✅ |
| `POST /orders/:id/ready` | ✅ |
| `POST /orders/:id/claim` | ✅ |
| `POST /orders/:id/pickup` | ✅ |
| `POST /orders/:id/deliver` | ✅ |
| `GET /riders/me` | ✅ |
| `PATCH /riders/me/online` | ✅ |
| `POST /riders/me/location` | ✅ |
| `GET /riders/available-orders` | ✅ |
| `POST /payments/cod/confirm` | ✅ (called from rider's deliver action) |
| `POST /payments/baridi/settlement` | ✅ (called from rider's history modal) |
| `GET /ws` (Socket.IO) | ✅ |

| Screen | Status |
|---|---|
| [[../screens/customer/10-order-tracking]] | ✅ live WS |
| [[../screens/vendor/01-orders]] | ✅ live WS |
| [[../screens/vendor/03-dishes]] | ✅ |
| [[../screens/vendor/04-add-dish]] | ✅ |
| [[../screens/vendor/05-history]] | ✅ |
| [[../screens/rider/01-available]] | ✅ live WS |
| [[../screens/rider/02-pickup]] | ✅ |
| [[../screens/rider/03-delivering]] | ✅ **COD confirmation** |
| [[../screens/rider/04-history]] | ✅ **BARIDI settlement CTA** |

## Cross-links

- [[../golden-path]] full 16 steps pass at the end of this phase.
- [[../specs/realtime]]
- [[../specs/api#4-orders]]
- [[../specs/api#5-riders]]
- [[../specs/api#6-payments]]
- [[../specs/data-model#3-state-machines]]