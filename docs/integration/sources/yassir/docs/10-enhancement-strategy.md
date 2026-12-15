# 10 · Enhancement Strategy: Fix, Deepen, Extend

> Three moves, in this order: **fix what erodes trust**, **deepen what already has liquidity**, **extend only
> where the existing graph gives an unfair advantage**. Extending before fixing is how super apps die.

## 1. The operating model

```
           ┌──────────────────────────────────────────────────────────────┐
           │  EXTEND  (new categories — only with graph advantage)        │
           ├──────────────────────────────────────────────────────────────┤
           │  DEEPEN  (more revenue per existing user / driver / merchant)│
           ├──────────────────────────────────────────────────────────────┤
           │  FIX     (trust, reliability, money clarity, offline)        │
           └──────────────────────────────────────────────────────────────┘
```

**Rule of thumb:** every new category must reuse at least **three** of: identity graph, driver supply, merchant
network, wallet/ledger, delivery fleet, city ops. If it reuses fewer, it is a new company, not a feature.

## 2. Patch backlog — existing features

`Effort`: S (≤2 weeks), M (≤6 weeks), L (≤1 quarter). `Impact`: 1–5.

### 2.1 Rider app

| ID | Symptom (evidence) | Patch | Effort | Impact |
|---|---|---|---|---|
| P-01 | "App stuck on loading / can't reach servers" `[E]` | Boot budget < 2.5s; cached shell; offline-capable home; exponential retry with visible state | M | 5 |
| P-02 | No offline behaviour | Local cache of places, last trips, wallet balance; queue actions; "pending sync" ribbon | M | 4 |
| P-03 | Address entry is text-first | Structured place capture (pin + landmark + photo + voice) — MVP M2 | L | 5 |
| P-04 | Price surprises / disputes `[E]` | Itemized fare + "why this price" sheet + immutable quote reference in receipt | S | 4 |
| P-05 | Cancellation feels arbitrary | Reason taxonomy for both sides, visible policy, fee preview before cancel | S | 4 |
| P-06 | "Ride never accepted" with no explanation `[E]` | `supply_note` in quote response; alternatives (Comfort, schedule, nearby pickup) | S | 4 |
| P-07 | ETA drifts | ETA confidence band ("4–6 min") instead of false precision | S | 3 |
| P-08 | Support is a black box | In-trip support entry with context pre-filled (trip, driver, fare) + SLA display | M | 4 |
| P-09 | RTL/Arabic inconsistencies `[E]` | Logical CSS, mirrored icons, Arabic numerals option, Darija copy review — **and isolate numeric ranges**: the live rider build renders `26 - 36 min` as `د 36 - 26` (`13` V30) | M | 3 |
| P-10 | No family use | "Book for someone else" with guardian confirmation + saved riders | M | 3 |

### 2.2 Driver app

| ID | Symptom | Patch | Effort | Impact |
|---|---|---|---|---|
| P-11 | Offers "disappear before 15s" `[E]` | Server-authoritative timer, clock-skew correction, visible countdown, offer replay if app resumes | M | 5 |
| P-12 | Earnings opacity `[E]` | Per-trip breakdown: gross, commission, incentives, cash owed, net; weekly statement PDF | S | 5 |
| P-13 | Commission payment friction `[E]` | Auto-deduct from card rides; in-app top-up; grace period; clear block reason | M | 4 |
| P-14 | No instant payout | Instant settlement for a fee (MVP M5 phase 3) | L | 4 |
| P-15 | No demand visibility | Heatmap with "where to wait" + expected earnings range, not just surge color | M | 3 |
| P-16 | No coaching | Weekly scorecard: acceptance, cancellation, rating, safety, with one concrete action | S | 3 |
| P-17 | Release notes are meaningless `[E]` | Human release notes per version; in-app changelog for driver-relevant changes | S | 2 |
| P-18 | Safety for drivers | In-trip SOS, rider verification badge, "report rider" parity | M | 4 |

### 2.3 Merchant & courier

| ID | Symptom | Patch | Effort | Impact |
|---|---|---|---|---|
| P-19 | App crashes / address failures `[E]` | Crash budget, offline order queue, retry with idempotency | M | 5 |
| P-20 | Menu editing is one-item-at-a-time `[I]` | Bulk CSV + web dashboard + scheduled availability | L | 5 |
| P-21 | No staff accounts `[E]` | Owner/manager/prep roles with scoped permissions | M | 4 |
| P-22 | Payout visibility poor | Settlement ledger view with per-order breakdown and expected date | S | 4 |
| P-23 | No promo self-serve | Promotion builder with budget, radius, time window, performance readout | M | 4 |
| P-24 | Couriers lack batching visibility | Multi-order route preview, pickup order, time estimates | M | 3 |

### 2.4 Wallet, Travel & platform

| ID | Symptom | Patch | Effort | Impact |
|---|---|---|---|---|
| P-25 | Top-up "failed" when bank debited | Pending state + reconciliation within 15 min + auto-credit + notification | M | 5 |
| P-26 | Refund timing unclear | Refund timeline tracker (requested → approved → settled) with dates | S | 4 |
| P-27 | Wallet limits unexplained | Show tier, limit, and exact action to raise it | S | 3 |
| P-28 | Travel has no seat/baggage `[E]` | Supplier ancillary integration (MVP M7) | L | 4 |
| P-29 | Travel cancellations are manual `[E]` | Self-serve cancel with supplier quote + SLA clock on manual review | M | 5 |
| P-30 | No status page `[E]` | Public status + in-app incident banner + postmortem link | S | 3 |
| P-31 | Metrics drift across surfaces `[E]` | Single metrics service feeding site, store copy, and press kit | S | 2 |
| P-32 | No accessibility claim `[E]` | WCAG 2.2 AA audit, fix critical paths, publish statement | M | 3 |
| P-33 | Non-production hosts ship in release clients `[E]` | Build-type-aware base URLs in the shared `yassirfinancialservices` SDK + a CI gate that fails release builds containing `*-dev`/`*-test`/`*-preprod`/`stg.`/`qa.` hosts | S | 5 |
| P-34 | No device/session revoke `[E]` | Session list + revoke in `one-user`, surfaced in both apps' profile screens with step-up | M | 5 |
| P-35 | Campaign/currency localisation gaps `[E]` | Localisation QA gate (pseudo-locale + `ar` screenshot diff in CI); format currency through the locale (`دج` not `DA`) | M | 4 |
| P-36 | Integrity false-negative lockout `[E]` | Fallback path: explain, retry, open support with device context; never a dead-end sheet for the driver's only status control | S | 3 |

**Total patch load:** ~14 person-months of S/M work. This is the highest-ROI quarter in the entire plan.

## 3. Horizontal expansion — adjacency scoring

Scoring: Market (30%), Strategic fit (25%), Capability reuse (20%), Regulatory ease (15%), Speed (10%).
Each 1–5.

| Candidate | Market | Fit | Reuse | Reg. | Speed | **Weighted** | Verdict |
|---|---|---|---|---|---|---|---|
| **Retail media network** | 4 | 5 | 4 | 5 | 4 | **4.40** | **Do now** — monetizes existing traffic |
| **Travel management (TMC)** | 3 | 5 | 5 | 5 | 3 | **4.20** | **Do next** — extends M8 + Travel |
| **School & guardian transport** | 3 | 5 | 5 | 4 | 4 | **4.15** | **Do next** — trust moat, recurring |
| **Intercity bus / coach** | 5 | 4 | 3 | 3 | 3 | **3.85** | Pilot — inventory-heavy |
| **Pharmacy delivery** | 4 | 4 | 4 | 2 | 4 | **3.70** | Pilot — regulated, high trust |
| **Car rental** | 3 | 4 | 4 | 4 | 4 | **3.70** | Partner-led only |
| **Marketplace (Yassir Shop)** | 5 | 3 | 3 | 3 | 2 | **3.50** | Wait — ops-heavy |
| **BNPL** | 4 | 4 | 3 | 1 | 2 | **3.15** | Wait — licensing |
| **Micro-insurance** | 3 | 4 | 3 | 2 | 3 | **3.10** | Partner-led |
| **Home services** | 3 | 3 | 2 | 4 | 3 | **2.95** | No |
| **Remittance** | 4 | 3 | 2 | 1 | 2 | **2.70** | No (for now) |
| **EV charging** | 2 | 2 | 2 | 3 | 2 | **2.15** | No |

### 3.1 Why these three

**Retail media (4.40).** Yassir already runs ads on search and is hiring for ad serving `[E]`. A sponsored
placement sold to a merchant at 5–8% of basket value is pure margin, needs no new logistics, and improves
merchant retention. This is the fastest path from GMV to profit.

**TMC (4.20).** Travel + Business + wallet are all built. Corporate travel management is the same inventory
with policy, invoicing and duty-of-care layered on — and it sells to the accounts already on the logo wall `[E]`.

**School transport (4.15).** Recurring, schedule-driven, trust-critical, and a perfect use of verified drivers
plus guardian accounts. It converts idle morning supply into contracted revenue and creates a moat no global
player will bother to build. `[P]`

### 3.2 Explicitly deferred

- **Marketplace (Shop).** High market size, but requires catalog, returns, seller ops and trust — a different
  company. Revisit after Merchant OS is strong.
- **BNPL / remittance.** Licensing and credit risk are incompatible with a post-2022 capital position. Partner
  rather than build.
- **EV.** No charging infrastructure, no policy incentive yet. Watch, do not lead.

## 4. Vertical deepening roadmaps

### 4.1 Ride-hailing (Yassir Go)

| Horizon | Moves |
|---|---|
| 0–3 m | Offer-timer fix, earnings transparency, cancellation taxonomy, ETA bands, supply messaging |
| 3–6 m | Prepaid bundles, Fare Flex pilot (2 cities), scheduled rides hardening, multi-stop |
| 6–12 m | Commute corridors, airport transfer product, family accounts, EV/eco tier pilot |
| 12–18 m | Dynamic pooling, subscription tiers with status, driver financial products |

### 4.2 Food (Express)

| Horizon | Moves |
|---|---|
| 0–3 m | Merchant crash/queue fix, prep-time promises, substitution policy |
| 3–6 m | Group ordering, scheduled orders, pickup option (no fee), store promotions self-serve |
| 6–12 m | Subscription for delivery fees, dark-kitchen partnerships (asset-light), merchant ads |
| 12–18 m | Grocery integration depth (inventory accuracy), meal planning, corporate catering |

### 4.3 Market (grocery)

| Horizon | Moves |
|---|---|
| 0–3 m | Item availability accuracy, substitution UX, cold-chain labeling |
| 3–6 m | Scheduled slots, cluster-based delivery, "weekly basket" reorder |
| 6–12 m | Private label / bulk staples, recipe-to-cart, subscription staples |
| 12–18 m | Micro-fulfilment partnerships (not owned), B2B wholesale via Cargo |

### 4.4 Wallet (Pay)

| Horizon | Moves |
|---|---|
| 0–3 m | Top-up pending states, refund tracker, limits explainer, receipt ledger view |
| 3–6 m | Savings goals, instant driver payout, P2P transfer |
| 6–12 m | Bill pay + airtime, merchant QR acceptance, agent float management |
| 12–18 m | Credit pre-qualification (partner-led), virtual card (licensed partner), payroll disbursement |

### 4.5 Travel

| Horizon | Moves |
|---|---|
| 0–3 m | Self-serve cancel/change with SLA clock, status transparency |
| 3–6 m | Seat selection, extra baggage, insurance add-on |
| 6–12 m | Price alerts, airport transfer attach, corporate policy |
| 12–18 m | Bus/coach inventory, car rental partners, TMC console |

### 4.6 Cargo

| Horizon | Moves |
|---|---|
| 0–3 m | Ship a real shipper product: quote → book → track → POD |
| 3–6 m | Vehicle classes (van, pickup, truck), recurring contracts |
| 6–12 m | B2B wholesale corridors, COD collection for merchants |
| 12–18 m | Warehouse/fulfilment partnerships, cross-border pilot |

### 4.7 Business

| Horizon | Moves |
|---|---|
| 0–3 m | SSO (OIDC), invoice improvements, member limits |
| 3–6 m | Policy engine, approvals, cost centers |
| 6–12 m | Unified ride+food+travel billing, ERP export, spend analytics |
| 12–18 m | TMC product, duty of care, procurement integrations |

## 5. Monetization architecture

Current revenue is dominated by **commission on GMV**. That is a single point of failure in a price war.

| Stream | Mechanism | Current | 18-month target | Margin |
|---|---|---|---|---|
| Ride commission | % of fare | Dominant | 55% of revenue | High |
| Food/market commission | % of basket | Material | 20% | Medium |
| Delivery fees | Per order | Material | 8% | Low |
| **Prepaid bundles** | Breakage + float | 0 | 5% | Very high |
| **Wallet float** | Yield on balances | Minimal | 3% | Very high |
| **Ads / retail media** | Sponsored placement | ~0 | 5% | Very high |
| **Travel margin** | Supplier commission + ancillaries | Small | 3% | Medium |
| **SaaS (Business / Merchant)** | Subscription | 0 | 1% | High |
| **Financial fees** | Payout, bill pay, transfers | 0 | 1% | High |

**Target:** reduce commission dependence from ~85% to ~55% of revenue in 18 months. That is the difference
between a price war being existential and being annoying.

## 6. Sequencing & governance

| Quarter | Theme | Ships | Gate |
|---|---|---|---|
| Q4 2026 | **Reliability & trust** | P-01, P-04, P-05, P-11, P-12, M1, M2 | Crash-free ≥ 99.5%, support contacts −15% |
| Q1 2027 | **Money habit** | M3 Pass, M6 Merchant OS, P-19/20/21 | Pass attach ≥ 5%, merchant NPS +10 |
| Q2 2027 | **Price & travel** | M4 Fare Flex, M7 Travel Plus, P-28/29 | Yield delta ≥ −3%, ancillary attach ≥ 15% |
| Q3 2027 | **Enterprise & voice** | M8 Business, M9 Voice | 5 enterprise contracts, voice success ≥ 60% |
| Q4 2027 | **Shared mobility** | M10 Commute, retail media MVP | 2.2 seats/vehicle, ads revenue pilot |

### Stage gates (non-negotiable)

1. **Liquidity gate** — no growth feature ships in a city where no-supply rate > 8%.
2. **Trust gate** — no new vertical launches while app-store rating < 4.2 or crash-free < 99.3%.
3. **Money gate** — no financial product ships without reconciliation + ledger invariants passing.
4. **Design gate** — every surface ships on Aurora tokens, AA contrast, RTL parity.

## 7. Organisation implications

| Capability | Today (inferred) | Needed | Why |
|---|---|---|---|
| Platform org | Service teams per vertical | + Platform group (identity, ledger, dispatch, design system) | Stop duplicating core in each vertical |
| Design | Per-app designers | Central design system team + embedded product designers | 8 binaries, 1 language |
| Trust & Safety | Ops-led | Dedicated T&S product + policy + data | Safety is a product surface now |
| Fintech | Payments team | Licensed-partner management, risk, compliance | Wallet+ requires it |
| Data/ML | Analytics | Forecasting, fraud, ASR, ranking | Dispatch + voice + ads all need ML |
| Developer relations | None | 1–2 people | Public API/partner platform |
| Localization | Translations | Darija content + voice dataset | The differentiator nobody else can copy quickly |

## 8. Risks of this strategy

| Risk | Likelihood | Mitigation |
|---|---|---|
| Patch backlog slips behind new-feature pressure | High | Publish the patch list as a public commitment; gate launches on it |
| Fare Flex erodes yield | Medium | City pilot, hard floor, one-counter rule, kill switch |
| Prepaid bundles regulated as e-money | Medium | Structure as service credits; legal review per market |
| Merchant OS adoption slow | Medium | Concierge onboarding for top 200 stores; CSV templates |
| Enterprise sales cycle long | High | Product-led SME tier + white-glove enterprise tier |
| Voice ASR underperforms on Darija | Medium | Constrained grammar, top-1000 destinations, human fallback |
| Ads degrade marketplace trust | Medium | Cap ad density, label sponsored, measure CTR and NPS |
