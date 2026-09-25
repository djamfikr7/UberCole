# Rider-to-Driver Tipping — Design

**Date:** 2026-09-05
**Status:** Approved by user (wallet-only, chips 50/100/200 DZD + custom).
**Constraints:** No card processing (Stripe removed, ADR-0013). No DB migration
(`WalletTransaction.type` is a free String — `TIP_SENT`/`TIP_RECEIVED` need no schema change).

## Goal

Let a rider send a wallet-funded tip (100% to driver) after a completed trip,
from the rate-driver screen. Driver sees it in existing wallet transactions.

## Architecture

Dedicated endpoint + UI section; rating contract untouched. Money moves in one
Prisma `$transaction` (rider debit + driver credit), guarded once-per-trip via
existing `WalletTransaction` lookup. Follows the `creditDriverWallet`
pattern (`payments.service.ts:300-329`: find-or-create driver wallet,
`totalEarnings` increment).

## API contract

`POST /trips/:id/tip` (rider auth), body `{ amount: number }`:

| Case | Response |
|---|---|
| Trip missing | 404 `NOT_FOUND` |
| Trip not COMPLETED | 409 `TRIP_NOT_COMPLETED` |
| Caller is not the trip rider | 403 `FORBIDDEN` |
| amount not int 1–10,000 | 400 `VALIDATION_ERROR` |
| Tip already given for trip | 409 `TIP_ALREADY_GIVEN` |
| No rider wallet / balance < amount | 422 `INSUFFICIENT_WALLET_BALANCE` |
| Trip has no driver | 422 `NO_DRIVER` |
| Success | 200 `{ tip: { amount, riderBalanceAfter, driverBalanceAfter } }` |

Side effect (best-effort, never throws): `notifyUser` `TIP_RECEIVED` to driver.

## UI

`rate-driver.tsx` done-view gains a tip block under the thanks text, above Done:
chips 50 / 100 / 200 DZD + custom numeric input; states idle → sending
(spinner, disabled) → sent (check + amount) / error (inline text, retryable).
409 from a previous session renders as sent. Skips gracefully when wallet
balance is insufficient (explicit message, no dead end — Done still works).

## Testing

Pure helpers unit-tested (`validateTipAmount`, `isTipAmount` bounds, once-per-trip
predicate shape); full backend suite + rider typecheck green. No E2E (needs live
backend); manual verify via staging + wallet balances.

## Out of scope

Cash tips (offline, unrecorded), tip refunds/adjustments, tip splitting or
platform fee on tips (100% to driver), driver-app tip UI (existing wallet
transactions surface suffices).
