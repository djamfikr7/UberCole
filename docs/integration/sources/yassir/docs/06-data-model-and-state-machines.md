# 06 · Data Model & State Machines

> Reconstructed domain model. DDL: [`harness/schema.sql`](../harness/schema.sql).
> Conventions: ULID primary keys, `created_at`/`updated_at` timestamptz, soft-delete only where legally
> required, money in `bigint` minor units, geography in PostGIS `geography(Point,4326)`.

## 1. Bounded contexts

```
┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐
│  IDENTITY    │  │  SUPPLY      │  │  DEMAND      │  │  MONEY       │
│ users        │  │ drivers      │  │ quotes       │  │ wallets      │
│ phones       │  │ vehicles     │  │ trips        │  │ ledger_txns  │
│ devices      │  │ documents    │  │ orders       │  │ ledger_entries│
│ sessions     │  │ kyc_reviews  │  │ carts        │  │ payment_intents│
│ roles        │  │ shifts       │  │ deliveries   │  │ payouts      │
└──────────────┘  └──────────────┘  └──────────────┘  └──────────────┘
┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐
│  CATALOG     │  │  TRAVEL      │  │  GROWTH      │  │  GOVERNANCE  │
│ merchants    │  │ flight_offers│  │ promos       │  │ markets      │
│ stores       │  │ travel_orders│  │ referrals    │  │ audit_log    │
│ catalog_items│  │ pnrs         │  │ ad_campaigns │  │ feature_flags│
│ availability │  │ tickets      │  │ ad_events    │  │ policies     │
└──────────────┘  └──────────────┘  └──────────────┘  └──────────────┘
```

## 2. Core ERD (abridged)

```
users 1───* devices
  │ 1
  ├──* sessions
  ├──1 wallets ──1 wallet_accounts ──* ledger_entries ──1 ledger_txns
  ├──* user_roles ──* roles ──* role_permissions ──* permissions
  ├──0..1 drivers ──* vehicles
  │            └──* driver_documents (kyc)
  ├──* addresses / saved_places
  ├──* quotes
  ├──* trips (as rider)
  ├──* orders (as customer)
  └──* org_memberships ──1 organizations

merchants 1──* stores 1──* catalog_items 1──* item_variants
                    │ 1
                    └──* orders 1──* order_lines
                              │ 1
                              └──0..1 deliveries 1──* delivery_events

trips 1──* trip_events
     1──0..1 payments
     1──0..1 ratings
     0..* trip_stops

travel_orders 1──* passengers
             1──* flight_segments
             1──0..1 pnrs
```

## 3. Entity catalogue (key fields only)

| Entity | Purpose | Key columns | Notes |
|---|---|---|---|
| `users` | Person identity | `id`, `phone_e164` (unique), `name`, `locale`, `market_id`, `status` | One row per phone; roles are separate |
| `devices` | Device binding | `id`, `user_id`, `platform`, `attestation`, `last_seen_at` | Play Integrity / App Attest result |
| `sessions` | Refresh tokens | `id`, `user_id`, `device_id`, `token_hash`, `rotated_from`, `revoked_at` | Reuse detection |
| `roles` / `permissions` | RBAC | `code`, `scope` | See `harness/rbac.yaml` |
| `organizations` | Business tenant | `id`, `name`, `billing_mode`, `market_id` | Row-level security key |
| `org_memberships` | Delegated admin | `org_id`, `user_id`, `role_code`, `limits` | Budget per member |
| `drivers` | Supply identity | `id`, `user_id`, `status`, `rating`, `acceptance_rate`, `city_id` | Separate from `users` |
| `vehicles` | Asset | `plate`, `make`, `model`, `year`, `class`, `capacity` | Plate unique per country |
| `driver_documents` | KYC | `driver_id`, `type`, `expires_at`, `review_state`, `object_key` | Expiry drives auto-suspension |
| `markets` / `cities` / `zones` | Geography & config | `id`, `currency`, `timezone`, `regulations` | `zones` are PostGIS polygons |
| `quotes` | Time-boxed offer | `id`, `user_id`, `tier`, `fare_minor`, `expires_at`, `payload` | TTL ~120s, single-use |
| `trips` | Ride | `id`, `rider_id`, `driver_id`, `state`, `origin`, `destination`, `fare_final_minor` | Party to ledger |
| `trip_stops` | Multi-stop | `trip_id`, `seq`, `point`, `kind` | `[P]` not observed today |
| `trip_events` | Append-only timeline | `trip_id`, `event`, `at`, `actor`, `meta` | Feeds UI timeline & disputes |
| `orders` | Food/grocery | `id`, `store_id`, `customer_id`, `state`, `subtotal`, `fees`, `total` | Immutable price snapshot |
| `order_lines` | Basket line | `order_id`, `item_id`, `qty`, `unit_price`, `substituted_with` | Price frozen at placement |
| `catalog_items` | Menu/SKU | `store_id`, `name`, `price`, `availability`, `modifiers` | i18n name fields |
| `deliveries` | Courier task | `id`, `order_id`, `courier_id`, `state`, `pod_ref` | Geofenced proof |
| `wallets` | Owner wallet | `id`, `owner_type`, `owner_id`, `currency`, `tier` | One per owner per currency |
| `wallet_accounts` | Ledger account | `wallet_id`, `kind`, `balance_minor` | Materialized balance |
| `ledger_txns` | Balanced group | `id`, `type`, `ref_type`, `ref_id`, `posted_at` | Immutable |
| `ledger_entries` | Postings | `txn_id`, `account_id`, `direction`, `amount_minor`, `balance_after_minor` | Append-only |
| `payment_intents` | PSP state | `id`, `amount`, `psp`, `status`, `psp_ref`, `idempotency_key` | One per attempt |
| `payouts` | Driver/merchant payout | `id`, `beneficiary`, `amount`, `state`, `batch_id` | Reconciliation |
| `travel_orders` | OTA booking | `id`, `type` (flight/hotel), `state`, `total`, `pnr`, `supplier_ref` | Supplier-scoped |
| `flight_segments` | Itinerary | `order_id`, `carrier`, `flight_no`, `dep`, `arr`, `cabin`, `baggage` | Timezone-aware |
| `promos` | Discount | `code`, `rule`, `budget`, `per_user_limit`, `stackable` | Fraud-sensitive |
| `ad_campaigns` | Retail media | `id`, `advertiser`, `targeting`, `budget`, `state` | Sponsored placements |
| `audit_log` | Governance | `actor`, `action`, `resource`, `reason`, `at` | Immutable, exportable |

## 4. The ledger, precisely

```sql
-- invariant enforced per transaction, per currency
SELECT txn_id, currency, SUM(CASE WHEN direction='debit' THEN amount_minor
                                  ELSE -amount_minor END) AS imbalance
FROM ledger_entries GROUP BY txn_id, currency HAVING SUM(...) <> 0;
-- must return zero rows
```

| Account kind | Normal balance | Example posting for a 1850 DZD cash ride with 15% commission |
|---|---|---|
| `rider_receivable` | debit | +1850 (cash collected by driver, owed to platform) |
| `driver_payable` | credit | −1572.5 → driver's share |
| `platform_revenue` | credit | −277.5 → commission |
| `cash_clearing` | debit/credit | nets to zero once driver remits |

When the rider pays by wallet instead, the debit hits `rider_wallet` and `cash_clearing` is bypassed. This is
why "cash vs wallet" must be a **payment-method dimension of the same posting logic**, not two code paths. `[P]`

## 5. State machines

### 5.1 Trip

```
                    ┌──────────── cancel ────────────┐
                    ▼                                │
 [requested] ──► [searching] ──► [assigned] ──► [driver_arriving] ──► [arrived]
      │              │                  │                                │
      │              │                  ├── driver_cancel ──► [searching] (re-dispatch)
      │              │                  └── rider_cancel ──► [cancelled] (fee policy)
      │              └── no_supply ──► [expired]                          │
      └── payment_auth_failed ──► [failed]                                ▼
                                                                    [in_progress]
                                                                          │
                                             ┌──── rider_cancel ───────────┤
                                             ▼                             ▼
                                       [cancelled]                    [completed]
                                                                          │
                                                                          ├─► [payment_captured]
                                                                          └─► [disputed] (optional)
```

| Transition | Guard | Side effects |
|---|---|---|
| `searching → assigned` | Offer accepted atomically (single-winner) | Driver lock, ETA stream, push |
| `assigned → searching` | Driver cancels | Penalty counter, priority re-dispatch, rider notice |
| `arrived → in_progress` | PIN/OTP or manual start | Start billing clock, enable SOS |
| `in_progress → completed` | Distance/time captured | Final fare, capture/hold release, receipt |
| `* → cancelled` | Policy by state & actor | Fee, refund, dispatch credit |

### 5.2 Food/grocery order

```
[placed] ─► [merchant_pending] ─► [accepted] ─► [preparing] ─► [ready]
    │              │                  │                          │
    │              └─ reject ─► [rejected/refunded]              ▼
    └─ payment_failed ─► [failed]                          [courier_assigned]
                                                                  │
                                                     [picked_up] ─┤
                                                                  ▼
                                                            [delivered]
                                                                  │
                                                          [settled] ─► [disputed]
```

Grocery adds `[shopping]` between `accepted` and `ready`, plus per-line `substitution_pending` — the single
biggest source of support contacts in q-commerce. `[I]`

### 5.3 Delivery task

```
[offered] → [accepted] → [en_route_pickup] → [at_pickup] → [picked_up]
   │                          │                                │
   └─ timeout → [reassigned]  └─ cancel → [reassigned]          ▼
                                                        [en_route_dropoff]
                                                                 │
                                                    ┌────────────┴────────────┐
                                                    ▼                         ▼
                                              [delivered]              [failed_attempt]
                                                    │                         │
                                                    ▼                         ▼
                                              [settled]                 [return_to_store]
```

### 5.4 KYC / partner onboarding

```
[draft] → [submitted] → [in_review] → [approved] → [active]
                 │            │
                 │            ├─► [info_requested] ─► [submitted]
                 │            └─► [rejected] ─► [resubmit_allowed] ─► [submitted]
                 └─► [expired] (documents older than policy window)
```

Document expiry must be a **scheduled job that auto-suspends** the partner, not a dashboard warning. `[P]`

### 5.5 Travel booking

```
[search] → [offer_selected] → [passengers_entered] → [payment_pending]
                                                          │
                        ┌─────────────────────────────────┤
                        ▼                                 ▼
                 [payment_failed]              [supplier_pending]
                 (auto-release)                         │
                                        ┌───────────────┼───────────────┐
                                        ▼               ▼               ▼
                                   [ticketed]     [failed_refunded]  [manual_review]
                                        │
                            ┌───────────┴───────────┐
                            ▼                       ▼
                     [cancel_requested]      [change_requested]
                            │                       │
                     [refund_pending] ──► [refunded] │
                                                    ▼
                                            [reissued]
```

The `manual_review` state is where OTAs lose trust. The proposal in `10` is a **hard SLA clock** on that state
with customer-visible status and automatic escalation. `[P]`

## 6. Invariants

1. `SUM(debits) == SUM(credits)` per `ledger_txn`, per currency.
2. A trip has exactly one driver at a time (enforced by a partial unique index on active trips).
3. A quote can be consumed once; re-use returns `QUOTE_CONSUMED`.
4. `order.total` equals `SUM(order_lines) + fees − discounts`, frozen at placement.
5. Wallet balance never goes negative unless `wallet.tier` explicitly allows a credit line.
6. Every state transition writes an event row (audit + replay).
7. Every money mutation carries a non-null `idempotency_key`.
8. Document expiry dates are timezone-normalized to the issuing market.

## 7. Storage & scaling notes

| Data | Store | Partitioning / retention |
|---|---|---|
| Trips, orders | PostgreSQL | Monthly range partitions; 24-month hot retention, archive older |
| `trip_events`, `delivery_events` | PostgreSQL → warehouse | Append-only; keep 90 days hot |
| Driver pings | Time-series / Redis with TTL | 24–72h raw, aggregate to heatmaps |
| Ledger | PostgreSQL (strict) | Never delete; monthly partitions; immutable |
| Catalog | PostgreSQL + search index | Reindex on write via outbox |
| KYC docs | Object storage | Encrypted, region-pinned, retention policy |
| Analytics | Lakehouse via CDC | 13-month rolling + cold archive |
| Chat | Document store / partitioned SQL | 90-day retention, legal hold flag |

## 8. Multi-tenancy & privacy

- **Business tenants**: row-level security on `org_id`; invoices and member data never cross tenants.
- **Market residency**: `market.data_residency_region` selects the storage region; the EU (France/Spain)
  and African markets may require separate clusters. `[I]`
- **PII minimisation**: driver/rider phone numbers are masked in chat and support views; full numbers require
  a reason-coded, audited unmask action. `[P]`
- **Right to erasure**: hard-delete PII, retain financial records under a pseudonymous ID, keep ledger
  integrity intact — the standard "crypto-shred + tombstone" pattern. `[P]`
