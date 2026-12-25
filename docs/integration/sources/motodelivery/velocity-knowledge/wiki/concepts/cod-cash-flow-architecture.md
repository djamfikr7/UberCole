---
tags: [cod, payments, settlement, cash-flow]
sources: [MotoBike Delivery App Bis.md]
created: 2026-04-29
updated: 2026-04-29
---

# COD Cash Flow Architecture

Cash-on-Delivery is the primary payment method, with digital payments as secondary.

## COD Flow
```
Customer pays COD → Deliverer collects → Deliverer deposits to platform (daily)
  └→ Keeps delivery fee portion
  └→ Platform fee deducted automatically
```

## Digital Payment Flow
```
Customer pays digital → Platform escrow → Merchant settlement (T+2)
                                        → Deliverer payout (daily)
                                        → Platform fee retained
```

## Settlement
- Daily settlement per deliverer via [[Settlement Service]]
- Calculates: total COD collected, total COD remitted, net earnings, platform fees, amount due
- Deliverer clears fees daily (not weekly)
- Admin can bulk-clear settlements via [[Backend API]]
- COD remittances tracked individually in cod_remittances table

## Liability Tracking
- cod_reconciliation_status on orders: pending, matched, discrepancy, resolved
- cod_remitted_amount tracks actual deposited amount
- Discrepancies flagged for manual review
