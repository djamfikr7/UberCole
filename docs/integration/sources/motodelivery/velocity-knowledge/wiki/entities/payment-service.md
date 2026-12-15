---
tags: [payments, cod, wallet, backend-service]
sources: [MotoBike Delivery App Bis.md, IMPLEMENTATION_STATUS.md, takeover-audit-2026-04-30]
created: 2026-04-29
updated: 2026-04-30
---

# Payment Service

Handles COD + digital payment processing, wallet transactions, settlement payouts.

## Features
- `processPayment()` — COD and digital payment processing
- `processDigitalPayment()` — simulated gateway with 5% failure rate
- `processWalletTransaction()` — deposit/withdrawal with balance checks
- `getWalletBalance()` — wallet balance query
- `processSettlementPayout()` — admin-triggered deliverer payouts
- Gateway timeout retry logic (retry every 5 min for 1 hour)

## Critical Finding: No Real Payment Gateway

`processDigitalPayment()` in `paymentService.js` uses `Math.random() > 0.05` for a 5% random failure rate. There is no real payment gateway integration (no Stripe, CIB, etc.). This is simulation-only code that would randomly fail real payments. See [[Takeover Audit 2026-04-30]] finding #10.

## Route
`POST /api/v1/payments/*` at `backend/src/routes/payments.js`
- POST `/` — process payment
- GET `/wallet` — get balance
- POST `/wallet/transaction` — deposit/withdraw
- POST `/settlement-payout` — admin payout

## Currency
DZD (Algerian Dinar)
