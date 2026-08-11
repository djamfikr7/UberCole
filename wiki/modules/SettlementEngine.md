---
title: SettlementEngine
status: implemented
last_updated: 2026-08-11
parent_module: SettlementEngine
---

# Settlement Engine (G1)

Delivery/food/grocery money loop: merchant payouts, courier earnings, platform commission,
COD sender obligations, and admin-confirmed cash-outs. Closes the gap where courier COD
cash ended at the courier's pocket with no ledger, no merchant payout, and no commission.

---

## Overview

Every DELIVERED courier delivery is settled exactly once (idempotent `settledAt` guard):

- **Merchant order (food/grocery)**: merchant wallet `+= subtotal × (1 − commissionRate)`,
  courier wallet `+= delivery fare`, platform retains `subtotal × commissionRate`,
  `MerchantOrder.status → DELIVERED` (was stuck on CONFIRMED before G1).
- **Pure courier with COD**: courier wallet `+= fare`; the cash collected from the
  recipient is recorded as `codOwedToSender` and paid out by an admin
  (`POST /admin/deliveries/:id/pay-sender` → `COD_EARNING` ledger row).

All money movements write `WalletTransaction` ledger rows inside a single Prisma
transaction; the claim step (`updateMany ... where settledAt: null`) makes double-deliver
or concurrent settlement impossible.

References: [[../../Vision]] · [[../../TechStack]] · [[../../Architecture]] · [[../../GapAnalysis]]

## Architecture

```
apps/backend/src/services/settlement.service.ts   ← settleDelivery() + creditWalletTx()
apps/backend/src/routes/settlement.routes.ts      ← /api/v1 endpoints (below)
apps/backend/prisma/schema.prisma                 ← Delivery settlement fields, Wallet,
                                                     WalletTransaction, PayoutRequest
apps/merchant-mobile/src/app/(tabs)/wallet.tsx    ← merchant Wallet tab (balance, payout)
apps/admin-web/src/app/(dashboard)/settlements/   ← admin oversight (KPIs + ledger + pay-sender)
apps/admin-web/src/app/(dashboard)/payouts/       ← admin payout queue (confirm/reject)
apps/admin-web/src/app/(dashboard)/merchants/     ← merchant registry (suspend, commission)
```

## Endpoints (all /api/v1)

| Method & path | Role | Purpose |
|---|---|---|
| GET `/merchants/me/settlements` | MERCHANT | settled orders + subtotal/deliveryFees totals |
| POST `/payouts` | MERCHANT/DRIVER | request cash-out (CASH/BANK), 422 if over balance |
| GET `/payouts/me` | MERCHANT/DRIVER | own payout requests |
| GET `/admin/payouts?status=` | ADMIN | payout queue w/ user info |
| POST `/admin/payouts/:id/confirm` | ADMIN | debit wallet + WITHDRAWAL ledger + CONFIRMED (409 if processed) |
| POST `/admin/payouts/:id/reject` | ADMIN | REJECTED + reason |
| GET `/admin/settlement/overview` | ADMIN | platform KPIs (payouts/earnings/commission/COD owed/pending) |
| GET `/admin/settlements?page&limit` | ADMIN | settled ledger w/ pagination |
| POST `/admin/deliveries/:id/pay-sender` | ADMIN | credit sender wallet for collected COD (409 if already paid) |
| GET `/admin/merchants` | ADMIN | registry w/ revenue, order count, owner user |
| POST `/admin/merchants/:id/suspend` | ADMIN | activate/suspend |
| PATCH `/admin/merchants/:id/commission` | ADMIN | commission rate (0–0.5) |

## Business Rules

- Settlement is atomic + idempotent: `updateMany(where: { id, settledAt: null })` claims the
  delivery; zero rows claimed ⇒ `ALREADY_SETTLED`. A re-deliver of a settled delivery is a
  409 `INVALID_STATE`.
- Wallets are created lazily on first credit; all balances rounded to 2 dp.
- Payout confirm/reject is single-shot: `status !== 'PENDING'` ⇒ 409 `ALREADY_PROCESSED`.
- `codOwedToSender` is set only for pure-courier deliveries (no merchantOrderId);
  merchant orders have no sender obligation (recipient paid the merchant).
- Audit trail: every admin money action creates `WalletTransaction` + updates the payout row
  (`confirmedBy`, `confirmedAt`); wallet transactions carry `reference` (order/delivery/payout id).

## Tests

- `tests/e2e/all-in-one-e2e.ts` **Part E** — 21 checks: split math (1530/150/270),
  wallet deltas, `MERCHANT_EARNING` ledger, double-deliver idempotency, order lifecycle,
  payout request → queue → confirm-debit, over-balance 422, double-confirm 409,
  COD obligation → pay-sender → double-pay 409, overview KPIs, paginated ledger,
  merchant registry revenue, commission round-trip, suspend/reactivate round-trip.
- `.tmp/smoke-g1.ts` — 16-check fast smoke of the same flow.
