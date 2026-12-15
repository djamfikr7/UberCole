# 09 · Money flow

**What this is:** the full money picture of UberCole, drawn for a non-technical owner — who pays whom, what the platform records for every money event, where the books can break, and what is still done by hand.

**Audit date:** 2026-12-15 · **Method:** read-only source inspection (no Docker, tests or installs were run for this document).

**Primary sources**

| Area | File |
|---|---|
| Rides: charge, cash confirm, split, tips, refunds | `apps/backend/src/services/payments.service.ts` |
| Deliveries, merchants, couriers: settlement | `apps/backend/src/services/settlement.service.ts` |
| Cancellation fees | `apps/backend/src/services/cancellation.service.ts` |
| Double-entry ledger (the books) | `apps/backend/src/services/ledger.service.ts` |
| Wallet API: top-up request, withdrawal | `apps/backend/src/routes/wallet.routes.ts` |
| Payouts, COD, merchant registry | `apps/backend/src/routes/settlement.routes.ts` |
| Admin: top-up confirm/reject, refunds | `apps/backend/src/routes/admin.routes.ts` |
| Fleet scooters (wallet-only) | `apps/backend/src/routes/fleet.routes.ts` |
| Trip completion + tip endpoints | `apps/backend/src/routes/trip.routes.ts` |
| Payment endpoints + delivery completion | `apps/backend/src/routes/payment.routes.ts`, `delivery.routes.ts` |
| Shared-ride seat booking | `apps/backend/src/routes/shared-rides.routes.ts` |
| Data model | `apps/backend/prisma/schema.prisma` |
| Ledger migration (database rules) | `apps/backend/prisma/migrations/20261214210624_ledger_core/migration.sql` |
| Reconciliation script | `apps/backend/src/scripts/ledger-reconcile.ts` (`npm run ledger:reconcile`) |
| Backlog of what is left | `docs/integration/03-implementation-backlog.md` |

**File codes used in citations:** `PAYSVC` = payments.service.ts · `SETTLE` = settlement.service.ts · `CANCEL` = cancellation.service.ts · `LEDGER` = ledger.service.ts · `WALLET` = wallet.routes.ts · `SETTLE-R` = settlement.routes.ts · `ADMIN` = admin.routes.ts · `FLEET` = fleet.routes.ts · `TRIP` = trip.routes.ts · `DELIV` = delivery.routes.ts · `FOOD` = food.routes.ts · `SHARED` = shared-rides.routes.ts · `SCHEMA` = prisma/schema.prisma · `MIG` = the ledger migration · `BACKLOG` = 03-implementation-backlog.md.

---

## 1. Plain words first

| Term | What it means here |
|---|---|
| **Rider** | The customer who books a ride, a seat, a food order or a scooter. |
| **Driver / courier** | The person who carries the rider or the parcel. One `DriverProfile` covers both. |
| **Merchant** | A restaurant or grocery with a `Merchant` account. |
| **Agent** | A person (shop, office) who takes the rider's cash for a wallet top-up; an admin confirms it in the system. |
| **Platform** | UberCole itself: the app, the backend, the books, the admin team. |
| **Wallet** | A stored balance inside UberCole (`Wallet.balance`). It is not a bank account and it holds no banknotes. |
| **Cash in hand** | Real banknotes held by a driver, courier or agent. The software cannot see them; someone must report them. |
| **Payment** | The business record of one trip's money (`Payment`). |
| **Settlement** | The moment a share is worked out and credited: 75% driver / 25% platform on rides; merchant net + courier fee + commission on deliveries. |
| **Payout** | Taking wallet money out: a `PayoutRequest` that an admin confirms, or the direct driver withdrawal. |
| **COD (cash on delivery)** | The customer pays the courier in cash when the parcel or food arrives. |
| **Commission / platform fee** | The platform's share: 25% of a ride, 15% of a food order by default. |
| **Debit / credit** | The two sides of one bookkeeping movement. They are just the left and right columns; the only rule is that both sides of one transaction must be equal. |
| **Ledger** | The double-entry books: `LedgerTxn` (one event) + `LedgerEntry` (its lines) + `LedgerAccount` (running balances). |
| **Float** | `PLATFORM_FLOAT`, the platform's treasury / clearing counter-account. |
| **Clearing** | `CASH_CLEARING`, the record of cash that a driver or courier is holding for the platform. |
| **Idempotency key** | A unique label for one business event. Replaying the same event posts nothing new. |
| **Reference** | A free-text receipt number (agent receipt, BaridiMob / CCP transfer reference) stored on a top-up or payout. |

**The payment model is cash + wallet only.** ADR-0013 removed cards entirely: `PaymentMethod` has exactly `CASH` and `WALLET` (`SCHEMA:64-67`), there is no card vault, and BaridiMob is a *reference text*, not an integrated API (no BaridiMob code exists in `apps/backend`).

---

## 2. Who pays whom

`==>` is real money (banknotes or a bank transfer). `-->` is a number moving inside the platform (no banknotes).

```
LEGEND   ==>  real money: cash in hand or a bank transfer
         -->  a number moving inside the platform (no banknotes)

LANE 1 - CASH RIDE
  rider  == fare ==>  driver  == keeps 75% ==>
                      driver  == remits 25% ==>  platform      (manual today)

LANE 2 - WALLET RIDE
  rider wallet  -- fare -->  platform  -- 75% -->  driver wallet
  driver wallet  -- payout -->  cash or bank transfer

LANE 3 - CASH TOP-UP
  rider  == cash ==>  agent  == cash ==>  platform  -- admin confirms -->  rider wallet

LANE 4 - FOOD / COURIER (cash on delivery)
  customer  == order total ==>  courier        (the courier holds the cash)
  platform  -- merchant share -->  merchant wallet
  platform  -- delivery fee ---->  courier wallet
  platform  -- COD owed -------->  sender wallet    (only after an admin pays it)

LANE 5 - PAYOUTS
  driver / merchant wallet  -- admin confirms -->  cash or bank transfer
  bank / BaridiMob / CCP  <-- reference number --  stored on the request (no live API)

LANE 6 - SHARED RIDE SEAT
  rider  == cash ==>  driver                    (recorded as SeatBooking.amount)
  WALLET seat  -- recorded only -->  no wallet charge exists today

LANE 7 - PLATFORM INCOME
  25% of each ride + merchant commission (15% default) + fleet fees + cancellation fees
  kept by the platform
```

Read it as seven separate stories. In the real world, banknotes move in lanes 1, 3, 4 and 6 and on the last arrow of lane 5; the other arrows are the platform's records of what it owes or is owed. The two worlds meet only when an admin or a driver tells the system that cash changed hands.

---

## 3. Where money is recorded

Every money event is written at three levels.

```
 +------------------------------+
 |  BUSINESS DOCUMENT           |  what happened, and its state
 |  Payment                     |  trip, method, amount, 75/25 split, PENDING -> SUCCESS
 |  WalletTopUp                 |  PENDING -> CONFIRMED | REJECTED
 |  PayoutRequest               |  PENDING -> CONFIRMED | REJECTED
 |  Delivery / MerchantOrder    |  settlement amounts, COD amounts, paid flags
 |  SeatBooking                 |  seats, amount, payment method
 +---------------+--------------+
                 | the same code, in the same database transaction, also writes
                 v
 +------------------------------+
 |  STATEMENT                    |
 |  WalletTransaction           |  one row per wallet change: type, amount, balanceAfter
 |  Wallet.balance (cache)      |  the number the apps display
 +---------------+--------------+
                 |
                 v
 +------------------------------+
 |  THE BOOKS (double entry)     |
 |  LedgerTxn                   |  one per business event + a unique idempotency key
 |  LedgerEntry                 |  2+ lines: DEBIT or CREDIT, amount, balanceAfter
 |  LedgerAccount               |  running balance + version for safe concurrent writes
 +------------------------------+
```

| Model | What it is | Where |
|---|---|---|
| `Wallet` | One balance per user. During the ledger rollout it is a **cache** of the books. | `SCHEMA:550-561` |
| `WalletTransaction` | The user-visible statement: `TOP_UP`, `TRIP_PAYMENT`, `TRIP_EARNING`, `TIP_SENT`, `TIP_RECEIVED`, `REFUND`, `WITHDRAWAL`, `MERCHANT_EARNING`, `COURIER_EARNING`, `COD_EARNING`, `QUEST_BONUS`, `FLEET_UNLOCK`, `FLEET_RIDE`, … (`type` is a free string) | `SCHEMA:563-579` |
| `WalletTopUp` | A cash top-up request; the wallet is credited only after an admin confirms the cash. | `SCHEMA:584-605` |
| `Payment` | One row per trip (`tripId` is unique): method, status, amount, `driverEarning`, `platformFee`, `confirmedAt`, `settledAt`. | `SCHEMA:607-633` |
| `PayoutRequest` | A cash-out request by a merchant or driver, pending admin action. | `SCHEMA:1319-1338` |
| `Delivery` | Courier job plus its settlement fields: `merchantPayout`, `courierEarning`, `platformFee`, `codOwedToSender`, `senderPaidAt`. | `SCHEMA:1121-1156` |
| `LedgerWallet` / `LedgerAccount` | An owner (user, merchant, driver, agent, platform), its accounts and their balances. | `SCHEMA:1491-1524` |
| `LedgerTxn` / `LedgerEntry` | The immutable books: one transaction per event, two or more lines per transaction. | `SCHEMA:1526-1558` |

Statuses are small and strict: `PaymentStatus` = `PENDING`, `PROCESSING`, `SUCCESS`, `FAILED`, `REFUNDED` (`SCHEMA:69-75`); `TopUpStatus` and `PayoutStatus` = `PENDING`, `CONFIRMED`, `REJECTED` (`SCHEMA:109-119`).

---

## 4. Every money event

The columns name the ledger accounts on each side. **Debit** and **credit** are the two bookkeeping sides (see §8), not "lost" and "gained". To keep the table readable, an event's postings are shown net: platform-float lines that cancel inside one event are left out. Cash in hand is physical and has no account of its own; it is only represented through `CASH_CLEARING` when a driver confirms a cash fare.

| Event | Debited | Credited | Recorded in | What can go wrong |
|---|---|---|---|---|
| **Rider books a cash ride** (trip completes) | nothing yet | nothing yet | `Payment` `PENDING` with amount, `driverEarning` (75%), `platformFee` (25%); `Trip.paymentStatus` (`PAYSVC:277-346`) | No money record at all until the driver confirms; unconfirmed payments accumulate toward a suspension review (threshold 15, `PAYSVC:59-62`) |
| **Driver confirms cash** (fare 1000) | driver's cash in hand (`CASH_CLEARING`) | driver `DRIVER_PAYABLE` 750 + platform `PLATFORM_REVENUE` 250 | `Payment` `SUCCESS`; `WalletTransaction` `TRIP_EARNING`; `LedgerTxn` `CASH_SETTLEMENT` (`PAYSVC:368-461`, postings `428-445`) | The `PENDING` check is read before the transaction, so two simultaneous confirms can both pass; the driver can withdraw the 750 while still holding all 1000; nothing records the 250 remittance |
| **Rider pays by wallet** | rider `USER_WALLET` | driver `DRIVER_PAYABLE` (75%) + platform `PLATFORM_FLOAT` (25%) | `WalletTransaction` `TRIP_PAYMENT` and `TRIP_EARNING`; two `LedgerTxn`; `Payment` `SUCCESS` (`PAYSVC:280-351`) | Insufficient balance; the wallet debit commits before the `Payment` row, so a retry can charge twice; no revenue line for the 25% |
| **Rider requests a cash top-up** | nothing | nothing | `WalletTopUp` `PENDING` (`WALLET:43-62`) | No money moves until an admin confirms |
| **Admin confirms a top-up** | platform `PLATFORM_FLOAT` (the cash the agent received) | rider `USER_WALLET` | `WalletTopUp` `CONFIRMED`; `WalletTransaction` `TOP_UP`; `LedgerTxn` (`ADMIN:539-595`) | Double-confirm race; the request endpoint caps the amount at 500 (`WALLET:11`); the agent's cash is not tracked; no BaridiMob API |
| **Driver withdraws directly** | driver `DRIVER_PAYABLE` | platform `PLATFORM_FLOAT` | `WalletTransaction` `WITHDRAWAL`; `LedgerTxn` (`WALLET:74-103`) | No admin approval; the cash or transfer is paid outside the system; drivers only |
| **Driver / merchant requests a payout** | nothing yet | nothing yet | `PayoutRequest` `PENDING` (`SETTLE-R:62-83`) | The balance is checked but not reserved; two pending requests can together exceed the balance |
| **Admin confirms a payout** | merchant/driver `MERCHANT_PAYABLE` / `DRIVER_PAYABLE` | platform `PLATFORM_FLOAT` | `PayoutRequest` `CONFIRMED`; `WalletTransaction` `WITHDRAWAL`; `LedgerTxn` (`SETTLE-R:105-152`) | Read-then-write status guard; the admin must actually hand over the cash or transfer |
| **Admin rejects a payout** | nothing | nothing | `PayoutRequest` `REJECTED` + reason (`SETTLE-R:154-165`) | None (no balance change) |
| **Cancellation fee** | rider `USER_WALLET` | platform `PLATFORM_REVENUE` (fee); driver `DRIVER_PAYABLE` (compensation) | `WalletTransaction` `DEBIT` / `CREDIT`; two `LedgerTxn` (`CANCEL:88-152`) | The trip cancel route never calls the engine today, so no fee is actually charged; if the wallet is short, no fee and no debt is recorded |
| **Tip** | rider `USER_WALLET` | driver `DRIVER_PAYABLE` | `WalletTransaction` `TIP_SENT` / `TIP_RECEIVED`; two `LedgerTxn` (`PAYSVC:130-224`) | One tip per trip; the rider needs the balance; 1 to 10 000 DA |
| **Refund (admin)** | driver wallet (earning reversal) + platform `PLATFORM_FLOAT` | rider `USER_WALLET` | `Payment` `REFUNDED`; `WalletTransaction` `REFUND`; `LedgerTxn` (`PAYSVC:569-664`) | Cash refunds move no money in the system; the driver reversal defaults to `USER_WALLET` instead of `DRIVER_PAYABLE`; the cached wallet is clamped at 0 while the books post the full debit; no revenue reversal |
| **Shared ride seat** | nothing (booking only) | nothing | `SeatBooking.amount`, `paymentMethod` (`SHARED:410-445`) | `WALLET` prepay is never charged; a cancelled booking has no refund code; no per-seat settlement exists |
| **Food order COD** | platform `PLATFORM_FLOAT` (counter-side; the customer's cash is physical, held by the courier) | merchant `MERCHANT_PAYABLE` (net) + courier `DRIVER_PAYABLE` (delivery fee); the commission is not posted | `MerchantOrder`; `Delivery` settlement fields; `WalletTransaction`; `LedgerTxn` (`FOOD:348-386`, `SETTLE:86-162`) | Settlement is claimed (`settledAt`) *before* the credit transaction: a failure leaves it marked settled with no wallet credit; the courier's COD cash is not tracked |
| **Courier COD (no merchant order)** | platform `PLATFORM_FLOAT` (counter-side; the recipient's cash is physical) | courier `DRIVER_PAYABLE` (fare); the sender's COD is recorded | `Delivery.codOwedToSender`; `WalletTransaction` `COURIER_EARNING` (`SETTLE:109-161`) | The platform pays the sender before the courier remits the cash; no remittance record |
| **Admin pays the sender's COD** | platform `PLATFORM_FLOAT` | sender `USER_WALLET` | `Delivery.senderPaidAt`; `WalletTransaction` `COD_EARNING`; `LedgerTxn` (`SETTLE-R:206-229`) | `senderPaidAt` is set before the credit: a failure marks it paid without paying |
| **Fleet unlock / fleet ride** | rider `USER_WALLET` (−50 unlock; −25 per minute) | platform `PLATFORM_FLOAT` | `WalletTransaction` `FLEET_UNLOCK` / `FLEET_RIDE`; `LedgerTxn` (`FLEET:23-24, 121-164, 232-280`) | The ride cannot end if the balance is below the final fare (it stays `ACTIVE`, the vehicle stays `IN_USE`); no revenue line |
| **Quest bonus** | platform `PLATFORM_FLOAT` | driver wallet (`USER_WALLET` by default) | `WalletTransaction` `QUEST_BONUS`; `LedgerTxn` (`apps/backend/src/services/quest.service.ts:60-96`) | Credited as `USER_WALLET` by default (a reporting label only); the claim guard is atomic, which is good |

**One more note on labels:** `postWalletMovement` maps a wallet movement to an account kind by its type string (`LEDGER:339-352`). Anything unknown lands in `USER_WALLET`. The reconciliation script sums `USER_WALLET + DRIVER_PAYABLE + MERCHANT_PAYABLE` per user (`LEDGER:435-445`), so a wrong label does not hide a difference, but per-account reports can be off.

---

## 5. A cash ride, end to end (1000 DA, 75/25)

```
 RIDER               DRIVER                BACKEND                 BOOKS
   |                   |                      |
   |  ride; trip COMPLETED ------------------> |
   |                   |                      | chargeTrip(CASH, 1000)
   |                   |                      | Payment PENDING
   |                   |                      | driver 750 / platform 250
   |                   |                      |
   | == 1000 DA cash =>|                      |
   |    (banknotes)    |                      |
   |                   | -- confirm cash ---->|
   |                   |                      | Payment SUCCESS
   |                   |                      | WalletTx TRIP_EARNING +750
   |                   |                      | Ledger A: DRIVER_PAYABLE   CR 750
   |                   |                      |           PLATFORM_FLOAT   DE 750
   |                   |                      | Ledger B: CASH_CLEARING    DE 1000
   |                   |                      |           PLATFORM_FLOAT   CR 750
   |                   |                      |           PLATFORM_REVENUE CR 250
   |                   |                      |
   |                   | keeps 1000 cash      |
   |                   | owes 250 to platform |
```

The split is `calculateSettlement`: 75% to the driver, 25% to the platform, rounded to 2 decimals (`PAYSVC:81-88`). A driver tier reward can move a few points from the platform fee to the driver, still funded from the 25% (`PAYSVC:255-272`).

**Where the 1000 DA sits after the confirmation**

| After the ride | Cash in hand | `Wallet.balance` | Ledger accounts |
|---|---|---|---|
| Rider | 0 (handed over 1000) | unchanged | unchanged |
| Driver | **1000** | **+750** | `DRIVER_PAYABLE` +750 |
| Platform | 0 | n/a | `PLATFORM_REVENUE` +250; `CASH_CLEARING` +1000; `PLATFORM_FLOAT` net 0 |

The driver is holding 1000 but the app says he earned 750. The 250 difference is the platform's share. The clean end state is: the driver keeps 750, hands the platform 250, and `CASH_CLEARING` falls to 750, exactly matching what the platform owes him. Nothing in the repository records that hand-over: there is no remittance route, no weekly clearance job, and no deduction from the driver's wallet for the cash he holds (`BACKLOG:29-33` lists it as remaining work). If the driver withdraws the 750 *and* keeps the 1000, the platform has paid out twice. That is the single biggest cash-control gap.

Late confirmation (more than 24 hours after completion) is tracked on the driver's profile, and 15 unconfirmed cash payments trigger a suspension review (`PAYSVC:59-62`).

---

## 6. A wallet ride, end to end

The rider must have enough wallet balance. The wallet is debited immediately and the driver's share is credited immediately; the payment is `SUCCESS` at once (`PAYSVC:280-351`).

```
 rider wallet --1000--> platform float --750--> driver payable
                           |
                           +-- 250 stays in the float
                               (no PLATFORM_REVENUE line today)

 later, driver payout:
 driver payable --750--> platform float        (WalletTx WITHDRAWAL)
```

| Step | WalletTransaction | Ledger posting |
|---|---|---|
| Rider pays | `TRIP_PAYMENT` −1000 | `USER_WALLET` DEBIT 1000 / `PLATFORM_FLOAT` CREDIT 1000 |
| Driver share | `TRIP_EARNING` +750 | `DRIVER_PAYABLE` CREDIT 750 / `PLATFORM_FLOAT` DEBIT 750 |
| Driver payout | `WITHDRAWAL` −750 | `DRIVER_PAYABLE` DEBIT 750 / `PLATFORM_FLOAT` CREDIT 750 |

Only the cash path posts the platform's 25% to `PLATFORM_REVENUE` (`PAYSVC:428-445`); on the wallet path the 250 is kept only on the `Payment` row (`platformFee`) and in admin reports. If the trip has no driver, no driver share is credited but the payment can still be `SUCCESS`.

---

## 7. Settlement, payouts and the COD cycle

```
 SETTLEMENT AND PAYOUT CYCLE
 ---------------------------
 courier marks the delivery DELIVERED
        |
        v
 settleDelivery() -- one atomic claim on Delivery.settledAt
        |
        +--> merchant wallet  += subtotal - commission   (15% default)
        +--> courier wallet   += delivery fee            (150 DA for food)
        +--> platform keeps the commission
        |
        v
 POST /payouts  (driver or merchant; balance checked, not reserved)
        |
        v
 PayoutRequest PENDING  ---- admin rejects ---> REJECTED (no money moves)
        |
        +---- admin confirms ----> one DB transaction:
                                     wallet balance -= amount
                                     WalletTransaction WITHDRAWAL
                                     Ledger: DEBIT payable / CREDIT platform float
                                     PayoutRequest CONFIRMED
        |
        v
 admin hands over cash or makes a bank transfer (outside the system)

 COD AND COURIER CYCLE
 ---------------------
 customer  == cash ==>  courier (holds the banknotes)
 merchant  <-- wallet credit -- settlement
 courier   <-- wallet credit -- delivery fee
 platform  <-- commission kept
 sender    <-- wallet credit -- admin "pay-sender"
 courier   == cash remittance ==> platform     NOT TRACKED / NOT AUTOMATED
```

**The merchant earning.** A food order of 1000 DA goods + 150 DA delivery: the customer hands the courier 1150. At delivery, `settleDelivery` credits the merchant `1000 − 15% = 850`, credits the courier 150, and keeps 150 as commission (`SETTLE:86-162`; the 150 DA fee is `FOOD:57`). The merchant can request a payout of the 850 right away, even though the courier's 1150 cash has not reached the platform yet. The platform is effectively fronting the merchant from its float.

**The COD obligation.** For pure courier jobs (no merchant order) the recipient's cash is owed to the sender and stored in `Delivery.codOwedToSender`; an admin pays it with `POST /admin/deliveries/:id/pay-sender` (`SETTLE-R:206-229`). The courier's cash is not deducted anywhere.

**The payout.** `POST /payouts` only checks the wallet and creates the request; the money leaves the wallet when an admin confirms (`SETTLE-R:105-152`). The payment itself (banknotes or a bank transfer) happens outside the software; the `method` field is `CASH` or `BANK`, and `reference` is where a BaridiMob / CCP receipt number can be pasted.

---

## 8. The books must always balance

**In plain words.** Every movement has two sides: something is taken from one account and put into another. A *debit* is one side, a *credit* is the other. The rule is not "debit is good" or "credit is bad" — the rule is that **the two sides of one transaction must be the same size**. If 1000 DA leaves a wallet, 1000 DA must appear somewhere else. If the two sides do not match, the transaction is refused.

Three real examples from the code:

```
 1) CASH TOP-UP 500 (admin confirms the agent received the cash)
    DEBIT   platform float        500     (the platform now holds 500 cash)
    CREDIT  rider wallet          500     (the rider can spend 500)
                          500 = 500

 2) CASH RIDE 1000 CONFIRMED (driver 750, platform 250)
    DEBIT   cash clearing        1000     (cash the driver holds)
    CREDIT  platform float        750
    CREDIT  platform revenue      250
                         1000 = 1000

 3) DRIVER PAYOUT 750
    DEBIT   driver payable        750
    CREDIT  platform float        750
                          750 = 750

 CASH RIDE CONFIRMATION (1000 DA, driver 750, platform 250)

   DEBIT side (left column)           CREDIT side (right column)
   ------------------------------     ------------------------------
   cash clearing          1000        platform float        750
                                      platform revenue      250
   ------------------------------     ------------------------------
   total                  1000        total                1000
```

**What the database enforces** (`MIG` is the ledger migration):

| Rule | Plain meaning | Where |
|---|---|---|
| Balanced transaction | A **deferred constraint trigger** checks each `LedgerTxn` at COMMIT, so the lines may be written one at a time but the saved transaction must balance. | `MIG:120-144` |
| At least one entry | A transaction with no lines is rejected. | `MIG:147-163` |
| Positive amounts | A line's amount must be greater than zero. | `MIG:116-117` |
| Currency consistency | Entry, transaction and account must use the same currency. | `MIG:166-186` |
| Append-only | `UPDATE`, `DELETE` and `TRUNCATE` on transactions and entries are rejected; corrections are new entries. | `MIG:188-210` |
| One posting per event | `LedgerTxn.idempotencyKey` is unique; the service returns the existing transaction on replay. | `MIG:80`; `LEDGER:182-191, 276-298` |
| No negative spendable account | The service refuses to push `USER_WALLET`, `DRIVER_PAYABLE`, `MERCHANT_PAYABLE` or `CREDIT_GRANT` below zero (service-level, not a DB constraint). | `LEDGER:104-109, 246-253` |
| No lost update | Accounts are updated with an optimistic `version` lock and retried. | `LEDGER:222-274` |
| Exact amounts | Amounts are converted to integer centimes (`bigint`) instead of floating point. | `LEDGER:112-125` |
| Opening agreement | Existing wallet balances were backfilled as `OPENING_BALANCE` transactions, so the books start equal to the wallet cache. | `MIG:219-306` |

---

## 9. Money safety

| Guarantee | How it is enforced | Where |
|---|---|---|
| **No negative spendable wallet** | The ledger refuses to push a spendable account below zero; routes check the balance first. | `LEDGER:104-109, 246-253`; `WALLET:82`; `FLEET:123-125, 244-247` |
| **A replay posts once** | Unique idempotency key, an early return for a known key, and unique-constraint race handling; each wallet movement is keyed by its wallet-transaction id (`wallet-tx:<id>`). | `LEDGER:182-191, 276-298, 363-394`; `MIG:80` |
| **No double settlement** | Delivery settlement uses an atomic conditional claim (`updateMany` where `settledAt` is null). Cash confirmation, top-up confirmation and payout confirmation check the status *before* the transaction, which is weaker. | `SETTLE:112-122`; `PAYSVC:384`; `ADMIN:543`; `SETTLE-R:110` |
| **Wallet cache == ledger** | The cache and the ledger are written in the same Prisma transaction during the dual-write; `npm run ledger:reconcile` compares every wallet with its ledger accounts and exits 1 on any drift. | `LEDGER:426-457`; `apps/backend/src/scripts/ledger-reconcile.ts:1-44`; `apps/backend/package.json:15` |
| **The books balance** | The service checks before writing, and the database re-checks at COMMIT. | `LEDGER:147-169`; `MIG:120-144` |
| **History cannot be edited** | Append-only triggers reject update, delete and truncate. | `MIG:188-210` |
| **No lost update on one account** | Optimistic version lock with up to three attempts. | `LEDGER:222-274` |
| **Money is exact** | Integer centimes, not floats. | `LEDGER:112-125` |

The honest weak spots, all visible in the code:

- **Read-then-write guards.** Cash confirmation, top-up confirmation and payout confirmation read the status outside the transaction and then update unconditionally. Two simultaneous requests can both pass. The wallet cache may even hide it (both requests write the same new balance), but the ledger gets two postings; `npm run ledger:reconcile` is what exposes it.
- **Multi-step flows.** `chargeTrip` for a wallet payment commits the wallet debit, then writes the `Payment`, then credits the driver in separate transactions (`PAYSVC:288-351`). A crash in between leaves a debit without a matching `SUCCESS` payment, and a retry can charge again, because the idempotency check only looks at `SUCCESS`.
- **Signs and currencies are inconsistent.** `WalletTransaction.amount` is stored positive by some writers and negative by others (fleet is negative, `FLEET:146`; a wallet trip payment is positive, `PAYSVC:294`). `Payment.currency` can still default to `USD` (`payment.routes.ts:26`, `PAYSVC:273`) while the database default is now `DZD` (`MIG:212-217`) and the ledger always defaults to `DZD` (`LEDGER:186`). Admin notifications still print `$` (`ADMIN:590`).

---

## 10. What is not yet automatic

| Gap | What exists today | What is missing | Where it is tracked |
|---|---|---|---|
| **Cash remittance tracking** | `CASH_CLEARING` records cash a driver holds when he confirms a fare (`PAYSVC:428-445`). | No route or job deducts that cash when he remits it; no record of who handed what to whom. | `BACKLOG:29-33` ("weekly cash-clearance job") |
| **Weekly clearance** | Nothing. | A recurring job that reconciles cash held vs remitted, per driver/courier. | `BACKLOG:31` |
| **Dispute refunds** | Admin can call `refundTrip` through `POST /admin/payments/:id/refund` (`ADMIN:955-975`). | A dispute workflow with evidence upload, states and a decision trail. | `BACKLOG:81` (P2-1) |
| **Loyalty cashback** | Driver tier rewards already adjust the ride split (`PAYSVC:255-272`). | Rider cashback credited to the wallet, with abuse tests. | `BACKLOG:82` (P2-2) |
| **Business accounts** | Nothing. | Company members, policies, invoices. | `BACKLOG:83` (P2-3) |
| **COD reconciliation + BaridiMob reference match** | COD amounts are stored; the payout/top-up `reference` field is free text. | Matching a courier's cash and a BaridiMob receipt against the recorded amount, with a 422 on mismatch. | `BACKLOG:64` (P1-10); `06-launch-readiness.md:122` |
| **Ledger as the read source** | Every writer dual-writes; `Wallet.balance` is still what the apps read. | Reads from the ledger, then dropping the cache column after a clean period. | `BACKLOG:31` |
| **Cancellation fees** | The policy engine is written (`CANCEL:22-152`). | The trip cancel route does not call it, so no fee or compensation is charged today. | Code read: `CANCEL:88-152` has no caller |
| **Shared-ride seat payment** | `SeatBooking` stores the amount and method (`SHARED:410-445`). | Charging a `WALLET` seat and settling the per-seat split. | Code read |
| **BaridiMob integration** | A reference string on top-ups and payouts. | No API, no OTP, no confirmation loop anywhere in `apps/backend`. | Code read; P1-10 above |

---

**Summary**

- Cash is the product: riders, couriers and drivers move banknotes, and the platform's records only follow when a person confirms that the cash changed hands.
- Every recorded movement is double-entry and replay-safe, and `Wallet.balance` is a cache that `npm run ledger:reconcile` proves against the books.
- The remaining risk is the physical side: cash remittance, weekly clearance, COD/BaridiMob matching and payout hand-overs are still manual.
