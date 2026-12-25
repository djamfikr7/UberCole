# 07 · Core Flows & Data Flows

> End-to-end behaviour for each vertical, including failure branches. Sequence diagrams are `[P]`
> reconstructions of observable behaviour, not traces of real traffic.

## 1. Ride-hailing: request → completion

```
Rider app        API/BFF         Quotes      Dispatch      Driver app      Wallet        Trip
    │               │              │            │              │              │           │
    │─ POST quote ─►│─────────────►│            │              │              │           │
    │               │              │─ price ───►│              │              │           │
    │               │              │─ supply ──►│              │              │           │
    │◄─ fare+ETA ───│◄─────────────│            │              │              │           │
    │               │              │            │              │              │           │
    │─ POST ride ───►│──────────────┼───────────►│              │              │           │
    │               │              │            │─ offer ─────►│              │           │
    │               │              │            │◄─ accept ────│              │           │
    │               │              │            │─ lock driver ─────────────►│           │
    │◄─ assigned ───│◄─────────────┼────────────│              │              │           │
    │               │              │            │              │              │           │
    │  ── live ETA stream (WebSocket) ──────────────────────────►│              │           │
    │               │              │            │              │              │           │
    │               │              │            │              │─ arrived ───►│           │
    │               │              │            │              │─ start ─────►│           │
    │               │              │            │              │              │─ auth hold│
    │               │              │            │              │─ complete ──►│           │
    │               │              │            │              │              │─ capture ─│
    │◄─ receipt ────│◄─────────────┼────────────┼──────────────┼──────────────│◄──────────│
```

**Latency-critical path:** quote → render (< 1.2s p95). Everything else can be progressive.
**Money-critical path:** hold at start, capture at complete, receipt within 2s.

### 1.1 Price computation

```
fare = base(tier, city)
     + distance_km × per_km(tier, city, time_of_day)
     + duration_min × per_min(tier)
     + booking_fee(tier)
     × surge(cell, demand_supply_ratio, cap)
     − promo(user, vertical, cap)
     + waiting_fee(minutes_beyond_free)
```

| Rule | Why it exists | UI obligation |
|---|---|---|
| Surge capped per city | Regulatory + trust | Show multiplier **before** booking |
| Promo budget per user | Fraud control | Show applied discount, not "mystery price" |
| Waiting fee after N minutes | Driver compensation | Countdown visible to rider |
| Cancellation fee only after free window | Fairness | State the window in the confirm sheet |
| Cash fare rounded to nearest 5 DZD | Coin scarcity | Explain rounding in receipt |

`[I]` for exact rules; `[P]` for the UI obligations, which are our differentiator.

### 1.2 Failure branches

| Failure | Detection | UX | System |
|---|---|---|---|
| No supply | Candidate set empty after ring expansion | Show **why** + alternatives (Comfort, wait, schedule) | Emit `ride.no_supply` for city ops |
| Driver cancels | `driver_cancel` event | Instant re-dispatch with priority; apologise, no fee | Penalise, throttle repeat cancellers |
| Rider no-show | Wait timer expires | Charge no-show fee per policy | Release driver with compensation |
| Payment auth fails | PSP decline | Offer cash/wallet switch **inside** the trip | Don't drop the trip |
| Network loss mid-trip | Socket silence > 30s | "Reconnecting…" ribbon, cached state | Resume via poll, no duplicate events |
| Quote expired | 409 `QUOTE_EXPIRED` | Re-quote transparently, show delta if price changed | Never silently re-price |

## 2. Dispatch scoring (detail)

```
for ring in [1km, 2km, 4km, 8km]:
    candidates = geo_index.within(ring, vehicle_class=tier, online=true)
    if candidates: break

score = w1·(-eta_pickup)
      + w2·acceptance_rate
      + w3·rating_normalized
      + w4·idle_time_normalized      # fairness
      + w5·direction_alignment       # going toward destination
      + w6·incentive_state           # active quest/surge participation
      − w7·recent_decline_penalty

offer = top_k(score), fan-out sequentially with TTL=15s
on accept → atomic winner (Redis SETNX / DB unique partial index)
on timeout → next candidate, driver gets "missed offer" counter
```

| Tunable | Default | Risk if wrong |
|---|---|---|
| Ring expansion | 1→2→4→8 km | Too tight = no supply; too wide = long pickups |
| Offer TTL | 15s | Too short = declines ("disappears before 15s" complaint); too long = rider waits |
| `k` (fan-out) | 1–3 | Too many = driver spam, ignored offers |
| Idle boost weight | medium | Too low = starvation, driver churn |
| Decline penalty window | 10 min | Too long = drivers go offline to reset |

## 3. Food delivery: order → delivery

```
Customer       API/BFF        Catalog       Orders        Merchant app     Delivery      Courier
   │              │              │             │              │              │            │
   │─ nearby ────►│─────────────►│             │              │              │            │
   │◄─ stores ────│◄─────────────│             │              │              │            │
   │─ add items ─►│──────────────┼────────────►│              │              │            │
   │─ POST order ►│──────────────┼────────────►│─ snapshot ──►│              │            │
   │              │              │             │─ push order ►│              │            │
   │              │              │             │◄─ accept ────│              │            │
   │◄─ accepted ──│◄─────────────┼─────────────│              │              │            │
   │              │              │             │─ request ────┼─────────────►│            │
   │              │              │             │              │              │─ offer ───►│
   │              │              │             │              │              │◄─ accept ──│
   │◄─ courier ───│◄─────────────┼─────────────│              │              │            │
   │              │              │             │              │─ ready ─────►│            │
   │              │              │             │              │              │─ pickup ──►│
   │              │              │             │              │              │◄─ picked ──│
   │              │              │             │              │              │─ deliver ─►│
   │◄─ delivered ─│◄─────────────┼─────────────│◄─────────────┼──────────────│◄─ POD ─────│
```

### 3.1 Substitution flow (grocery)

```
shopper/courier finds item unavailable
    → propose substitute (same category, ≤ price delta threshold)
    → customer notification with photo + price delta
    → accept  → line.substituted_with = item_b
    → reject  → line removed, total recalculated, partial refund
    → timeout (90s) → auto-remove (default) OR auto-accept (user preference)
```

Default-on-timeout is a policy decision with real P&L impact. The proposal is **auto-remove by default,
auto-accept only for explicit "don't substitute" opt-outs inverted**, because over-delivering costs more
support time than under-delivering. `[P]`

### 3.2 Failure branches

| Failure | UX | System |
|---|---|---|
| Store closed / paused mid-order | Offer nearest alternative with same basket | Catalog availability check at place-time |
| All couriers busy | Show honest ETA inflation + "schedule for later" | Delivery capacity signal |
| Courier can't reach customer | In-app call, 5-min timer, then return-to-store | POD failure reason taxonomy |
| Missing item | One-tap report with line selection | Auto-refund line + merchant debit |
| Cold food complaint | Photo evidence → credit | Merchant scorecard impact |

## 4. Wallet: cash-in, cash-out, COD reconciliation

### 4.1 Card top-up (SATIM/CIB)

```
User → POST /wallet/topups {amount, method: card}
     → Payments creates intent → redirect to bank 3DS page (PAN never touches Yassir)
     → Bank → return URL / webhook
     → Payments verifies signature
     → Ledger posts: debit PSP_clearing, credit user_wallet
     → Push: "Wallet credited"
```

Failure handling: if the bank debits but the callback is lost, a **reconciliation job** matches by
`psp_ref` within 15 minutes and posts the entry; the UI shows "pending" rather than "failed". `[P]`

### 4.2 Agent cash-in / cash-out

```
Customer → find agent (map, float status)
Agent app → verify customer phone (OTP on customer device)
          → POST /agents/{id}/cash-in {customer, amount}
          → Ledger: debit agent_float, credit customer_wallet
          → Receipt: {receipt_id, hash, agent, amount, timestamp}
          → Customer push confirmation
```

| Control | Purpose |
|---|---|
| Agent float limit | Prevents an agent from becoming an unlicensed bank |
| Customer-side confirmation | Prevents phantom cash-in |
| Receipt hash chain | Dispute evidence |
| Daily agent reconciliation | Detects skimming |
| Velocity caps by KYC tier | AML posture |

### 4.3 Cash ride reconciliation (the hard part)

```
Ride completed (cash)
  → Ledger: debit rider_receivable, credit driver_payable + platform_revenue
  → Driver owes platform commission (negative balance in driver_wallet)
  → Driver tops up commission weekly (in-app card) or offsets against card rides
  → If balance < −threshold → soft block (cannot go online) after grace period
```

This is why "cash" cannot be modelled as "no payment": it creates a **credit relationship with the driver**,
and that relationship is the platform's biggest balance-sheet risk in Algeria. `[I]`

## 5. Travel: search → ticket → refund

```
Customer       Travel BFF       Supplier API       Wallet/Payments      Notifications
   │               │                 │                    │                  │
   │─ search ─────►│────────────────►│                    │                  │
   │◄─ offers ─────│◄────────────────│                    │                  │
   │─ select ─────►│─ fare rules ───►│                    │                  │
   │◄─ conditions ─│◄────────────────│                    │                  │
   │─ passengers ─►│                 │                    │                  │
   │─ pay ────────►│─ create order ─►│                    │                  │
   │               │                 │─ auth/capture ────►│                  │
   │               │◄─ PNR + tickets ─│                    │                  │
   │◄─ ticketed ───│─────────────────┼────────────────────│─────────────────►│
   │               │                 │                    │                  │
   │─ cancel ─────►│─ quote cancel ─►│                    │                  │
   │◄─ fee shown ──│◄────────────────│                    │                  │
   │─ confirm ────►│─ void/refund ──►│                    │                  │
   │               │                 │─ refund ──────────►│                  │
   │◄─ refunded ───│◄────────────────┼────────────────────│─────────────────►│
```

| Stage | Current observed state `[E]` | Proposed improvement `[P]` |
|---|---|---|
| Seat selection | Not available | Paid seat map via supplier ancillary API |
| Extra baggage | Not available (airline only) | Pre-purchase ancillary |
| Price alerts | None | Watch route → push when fare drops |
| Cancellation | Manual team mediation | Automated void/refund within supplier rules |
| Change | Manual quote | Self-serve change with price delta |
| Corporate | Not visible | Policy-compliant booking + invoice consolidation |

**The insight:** Travel's own FAQ admits the gaps. That is unusually honest documentation — and it is a
ready-made roadmap handed to competitors. `[E]`

## 6. Cargo (freight)

```
Shipper → POST /cargo/quotes {pickup, dropoff, load_type, weight, vehicle_class}
        → Pricing returns range (distance, load, time, return-trip factor)
        → Shipper creates job → dispatch to carriers (van / pickup / truck)
        → Carrier accepts → pickup proof → in-transit → delivery proof → settlement
```

Current public surface is **carrier acquisition only** `[E]`; the shipper product is a greenfield opportunity
(SME wholesale movement between Algiers–Oran–Constantine is a real, underserved corridor). `[P]`

## 7. Business (B2B) ride flow

```
Employee (org member) books ride
  → Policy check: tier allowed? time window? monthly budget remaining? cost center?
  → If in-policy: auto-approve → ride proceeds → billed to org
  → If out-of-policy: route to approver (in-app) with cost delta
  → Nightly: consolidate trips → invoice per cost center
  → Monthly: consolidated invoice + CSV/API export to ERP
```

Missing today (observable): no evidence of policy engine, approval workflow, or ERP export. `[E]` absence.
This is the **Business Spend MVP** in `09`. `[P]`

## 8. Cross-vertical flows (the super-app advantage)

| Flow | Trigger | Mechanic | Revenue |
|---|---|---|---|
| Ride → Food credit | Trip completed | "You earned 50 DZD off your next order" | Cross-sell, higher frequency |
| Food → Ride | Order delivered | "Need a ride? Driver 3 min away" (same courier zone) | Conversion |
| Wallet → Travel | Top-up | Wallet balance shown at Travel checkout | Float, lower PSP cost |
| Travel → Ride | Flight ticketed | "Book airport transfer" with flight-time-aware pickup | High-AOV attach |
| Business → all | Org policy | One invoice across ride, food, travel | Sticky B2B |
| Ads → Market | Search | Sponsored store placement | Retail media |

**The airport-transfer flow is the single highest-ROI integration** in the portfolio: Travel already knows the
flight number, arrival time and passenger; a one-tap transfer with flight-delay awareness is a premium product
that Uber, Bolt and local OTAs all sell separately. `[P]`

## 9. Observability per flow

| Flow | Golden signals | Alert threshold |
|---|---|---|
| Ride request | quote→request conversion, no-supply rate, time-to-assign | no-supply > 8% for 10 min in a city |
| Dispatch | offer acceptance rate, p95 offer latency | acceptance < 55% for 15 min |
| Trip | completion rate, cancel-by-driver rate | driver-cancel > 6% |
| Food | store accept rate, prep-time variance, on-time delivery | on-time < 80% |
| Wallet | top-up success rate, ledger imbalance | any imbalance = page |
| Travel | search→book conversion, ticketing time, refund SLA | ticketing p95 > 10 min |
| Support | contacts per 1k orders, first-response time | CPO > 25 |

These become the dashboards in the ops console (`12-next-gen-blueprint.md` §6).
