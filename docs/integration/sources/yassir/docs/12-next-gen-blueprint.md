# 12 · Next-Generation Platform Blueprint

> Synthesis of research, reconstruction, gaps, MVPs, strategy and design into one target state.
> Horizon: **36 months**. Everything here is a proposal `[P]` unless tagged otherwise.

## 1. Vision

**"The operating system for everyday life in the Maghreb."**

Not a ride-hailing app with tabs. Not a delivery app with a wallet. A **transaction operating system**:
one identity, one balance, one trust layer, one supply graph — with mobility, commerce, travel, freight and
finance as interchangeable modules on top.

```
                         ┌─────────────────────────────┐
                         │        DAILY HABIT          │
                         │  ride · eat · shop · travel │
                         │  send · save · pay · earn   │
                         └──────────────┬──────────────┘
        ┌───────────────────────────────┼───────────────────────────────┐
        │                               │                               │
   ┌────▼─────┐                   ┌─────▼──────┐                  ┌─────▼─────┐
   │ CONSUMER │                   │  PARTNER   │                  │ ENTERPRISE│
   │ rider app│                   │ driver     │                  │ business  │
   │ web      │                   │ courier    │                  │ TMC       │
   │ voice    │                   │ merchant   │                  │ API       │
   └────┬─────┘                   │ agent      │                  └─────┬─────┘
        └───────────────────────────┴──────────────┬────────────────────┘
                                                   │
                    ┌──────────────────────────────▼──────────────────────────────┐
                    │                    PLATFORM CAPABILITIES                     │
                    │ Identity · Trust · Money · Supply · Commerce · Data/AI · Dev │
                    └──────────────────────────────────────────────────────────────┘
```

## 2. North-star & KPI tree

**North star:** *monthly transacting households* (unique households completing ≥1 paid transaction in
mobility, commerce or travel).

```
Monthly Transacting Households
├── Acquisition        new households, CAC by channel, install→first-trip
├── Frequency          transactions / household / month (target 6.5)
├── Breadth            services used per household (target 2.4)
├── Retention          M3 / M6 / M12 cohort retention
├── Monetization       revenue per household, non-commission share
└── Trust              crash-free, on-time, completion, refund SLA, NPS
```

| KPI | Today (est.) | 12 m | 36 m |
|---|---|---|---|
| Monthly transacting households | baseline | +25% | +90% |
| Services per household | ~1.4 | 1.9 | 2.4 |
| Non-commission revenue share | ~10% | 25% | 45% |
| Wallet share of GMV | low | 25% | 45% |
| Crash-free sessions | unknown | 99.5% | 99.8% |
| Rider NPS | unknown | +20 | +40 |
| Enterprise accounts | small | 15 | 60 |

## 3. Capability model

| L0 | L1 capabilities | Why it is platform-level |
|---|---|---|
| **Identity & Trust** | Phone identity, sessions, devices, KYC, verification, reputation, safety incidents | Used by every vertical; trust compounds across them |
| **Money** | Ledger, wallets, payment orchestration, payouts, reconciliation, limits, credit scoring | One balance across verticals is the core differentiator |
| **Supply** | Driver/courier onboarding, availability, location, matching, incentives, earnings | Supply is shared across ride, food, cargo |
| **Commerce** | Catalog, cart, orders, pricing, promotions, substitutions, fulfilment | Food, market, pharmacy, shop all reuse it |
| **Travel** | Search, fare rules, booking, ticketing, ancillaries, refunds | Distinct supplier complexity; own bounded context |
| **Merchant** | Onboarding, catalog ops, settlements, ads, capital | Merchant OS serves all commerce verticals |
| **Enterprise** | Tenancy, policy, approvals, invoicing, SSO, exports | Serves Business, TMC, Cargo B2B |
| **Data & AI** | Event ingestion, warehouse, feature store, forecasting, ASR, fraud, ranking | Cross-vertical signal is the moat |
| **Developer** | Public API, webhooks, sandbox, mini-app runtime | Turns the platform into a distribution channel |
| **Ops** | Dispatch console, support, risk, finance ops, city management | Human layer of an automated marketplace |

## 4. Target architecture

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ EXPERIENCE                                                                    │
│  Rider native · Driver native · Courier · Merchant · Agent · Web (Next.js)     │
│  Business console · TMC console · Developer portal · Voice (IVR/assistant)    │
└───────────────────────────────┬──────────────────────────────────────────────┘
                                │ GraphQL supergraph + REST edge
┌───────────────────────────────▼──────────────────────────────────────────────┐
│ CHANNEL BFFs (thin, generated)                                                │
│  consumer · partner · merchant · enterprise · public-api                      │
│  shared kernel: authn, market, i18n, money formatting, idempotency, flags     │
└───────────────────────────────┬──────────────────────────────────────────────┘
┌───────────────────────────────▼──────────────────────────────────────────────┐
│ DOMAIN SERVICES (own data, publish events)                                    │
│  identity · trust · ledger · payments · pricing · quotes · dispatch · trip     │
│  catalog · cart · orders · fulfilment · travel · cargo · merchant · org       │
│  ads · promotions · notifications · chat · support · risk                     │
└───────────────────────────────┬──────────────────────────────────────────────┘
┌───────────────────────────────▼──────────────────────────────────────────────┐
│ PLATFORM SERVICES                                                             │
│  API gateway · policy (OPA/Cedar) · event bus · outbox/CDC · scheduler         │
│  object storage · search · feature store · secrets · observability            │
└───────────────────────────────┬──────────────────────────────────────────────┘
┌───────────────────────────────▼──────────────────────────────────────────────┐
│ DATA & AI                                                                     │
│  Lakehouse (CDC) · warehouse · real-time stream processing · ML platform      │
│  ETA · demand forecast · dispatch ranking · fraud · ASR (Darija) · credit     │
└──────────────────────────────────────────────────────────────────────────────┘
```

**Client generation, observed.** The rider (4.19.1) and driver (2.58.0) apps are **native Kotlin/Compose**, not
React Native — the RN builds in this package are 1.3.x. The target architecture therefore should not assume a shared
RN shell for the flagship clients; contract-generated clients (REST/GraphQL schema → SDK) are the portable layer, and
the shared kernel is where cross-client behaviour (money formatting, i18n, integrity gating) must live. `[E]` for the
generation split, `[P]` for the generated-client direction.

### 4.1 Ten architecture rules

1. **One identity, many capabilities.** Roles are grants, not separate user tables.
2. **One ledger, many payment methods.** Cash, card, wallet, credit are postings, not code paths.
3. **Events over joins.** Cross-vertical features subscribe; they never read another service's DB.
4. **Market is a dimension, not a branch.** Every entity that matters carries `market_id`.
5. **Idempotency is mandatory** on anything that moves money or creates work.
6. **Read models are disposable.** Rebuild from events; never migrate a read model by hand.
7. **Feature flags for every risky change**, with a kill switch and a named owner.
8. **A public contract per domain** — internal gRPC/REST, external OpenAPI, events in AsyncAPI.
9. **Observability by default**: every request has a trace ID surfaced to support.
10. **Delete code.** Eight binaries and four BFFs are a maintenance tax; consolidate what does not differentiate.

### 4.2 Build vs buy

| Capability | Decision | Rationale |
|---|---|---|
| Ledger | **Build** | Core differentiator, regulatory sensitivity |
| Dispatch/matching | **Build** | Directly drives liquidity and margin |
| Catalog/orders | **Build** | Vertical-specific semantics |
| Maps/routing/geocoding | **Buy** (with offline cache) | Commodity; drivers already use their own apps `[E]` |
| SMS/WhatsApp OTP | **Buy** (multi-vendor) | Deliverability matters more than ownership |
| ASR | **Buy + fine-tune** | Darija models need local data, not local infra |
| Flight/hotel inventory | **Buy** (aggregator) | Supplier integration is a commodity moat only at scale |
| Fraud/AML tooling | **Buy + rules** | Regulatory expectations favor proven vendors |
| Ads server | **Build thin** | Needs deep integration with catalog and ranking |
| Data warehouse | **Buy** (managed) | No differentiation in storage |
| Design system | **Build** | Brand and consistency across 14 surfaces |

## 5. Identity & trust platform

| Layer | Capability | Notes |
|---|---|---|
| Authentication | Phone OTP, passkeys, device attestation, step-up | OTP is the base; passkeys reduce SMS cost and SIM-swap risk |
| Authorization | RBAC + ABAC via policy decision point | Permission strings; attributes: market, city, KYC tier, org |
| Identity graph | Person ↔ phone ↔ device ↔ roles ↔ orgs | One person can be rider, driver and merchant |
| Verification | Document KYC, liveness, vehicle inspection, insurance expiry | Expiry-driven auto-suspension |
| Reputation | Two-sided ratings, completion, cancellation, safety flags | Feeds dispatch scoring and fraud |
| Safety | SOS, live share, audio consent, incident workflow, insurance claim | Product surface, not a policy page |
| Privacy | Data residency, field masking, purpose-bound access, audit | Trust differentiator in enterprise deals |

**Already partially real `[E]`:** device attestation is not hypothetical — the driver app blocks its status screen
behind Google Play Integrity and the rider carries PairIP (`13` V31). The blueprint's contribution is to make that a
first-class trust signal with a **recovery path**, rather than a dead-end sheet.

**Trust Rail as a platform product** means every vertical inherits it: a verified driver in Cargo is verified
in Ride; a merchant's KYC in Food counts for Market.

## 6. Money platform

```
            ┌───────────────────────────────────────────────┐
            │                 LEDGER CORE                   │
            │  accounts · postings · holds · balances       │
            │  multi-currency · invariants · audit          │
            └───────┬───────────┬───────────┬───────────────┘
                    │           │           │
             ┌──────▼───┐ ┌─────▼────┐ ┌────▼─────┐
             │ WALLETS  │ │ PAYOUTS  │ │ CREDIT   │
             │ consumer │ │ driver   │ │ scoring  │
             │ merchant │ │ merchant │ │ limits   │
             │ agent    │ │ agent    │ │ (partner)│
             └──────┬───┘ └─────┬────┘ └────┬─────┘
                    │           │           │
             ┌──────▼───────────▼───────────▼─────┐
             │ PAYMENT ORCHESTRATION              │
             │ cash · CIB/Edahabia · Stripe ·     │
             │ agent · wallet · credit            │
             └────────────────────────────────────┘
```

Products, in order of regulatory difficulty:

| Product | Regulatory load | Partner needed | Why it matters |
|---|---|---|---|
| Service credits / Pass | Low | No | Float + retention |
| P2P transfer | Medium | Possibly | Habit formation |
| Bill pay / airtime | Medium | Yes (aggregator) | Daily utility |
| Merchant QR | Medium | Yes (acquirer) | Merchant lock-in |
| Instant payout | Medium | No | Driver retention |
| Savings goals | Low–Medium | Possibly | Deposit gathering |
| BNPL / credit | High | Yes (bank) | Revenue, but risk |
| Remittance | High | Yes | Diaspora value |

**Sequencing rule:** ship the low-regulatory products first, use them to build the transaction history that
makes the high-regulatory products underwritable. `[P]`

## 7. Supply & dispatch platform

| Capability | Description |
|---|---|
| Unified supply pool | One driver entity, multiple capabilities (ride, food, cargo) with eligibility rules |
| Availability & shifts | Online/offline, scheduled shifts, guaranteed-hours programs |
| Location ingest | Adaptive ping rate, battery-aware, offline buffering |
| Matching | Score = ETA + acceptance + rating + idle fairness + direction + incentive state |
| Offer delivery | Push + socket, server-authoritative TTL, replay on resume |
| Incentives | Quests, surge participation, guaranteed earnings, referral |
| Earnings | Per-trip breakdown, cash owed, instant payout, statements |
| Coaching | Weekly scorecard, one action, safety micro-training |
| Financial health | Fuel/insurance partners, savings pots, emergency advance (partner-led) |

The strategic shift: **from "drivers for rides" to "a verified, flexible workforce with portable reputation"**
that can be allocated across ride, delivery and cargo. That is the true supply-side moat.

## 8. Commerce platform

| Capability | Food | Market | Pharmacy | Shop (future) |
|---|---|---|---|---|
| Catalog model | Menu + modifiers | SKU + variants | SKU + prescription flag | Listing + variants |
| Fulfilment | Merchant → courier | Store picker → courier | Pharmacy → courier | Merchant → courier |
| Substitutions | Meal-level | Line-level (critical) | Not allowed (safety) | Allowed |
| Cold chain | No | Yes | No | No |
| Returns | Refund only | Refund/return | Regulated | Standard |
| Scheduling | Yes | Yes (slots) | Same-day | Standard |

One **order state machine** with vertical-specific guards beats four copies. `[P]`

## 9. Travel, cargo & enterprise

| Domain | Target state |
|---|---|
| **Travel** | Full OTA: seats, baggage, insurance, price alerts, self-serve changes, corporate policy, airport transfer attach, bus/coach inventory |
| **Cargo** | Real shipper product: quote → book → track → POD → COD collection; vehicle classes; recurring contracts; wholesale corridors |
| **Enterprise** | Tenancy, SSO/SCIM, policy engine, approvals, consolidated invoicing across ride/food/travel, ERP export, TMC console, duty of care |

## 10. Retail media

Ads are the highest-margin revenue available and Yassir is already hiring for ad serving `[E]`.

| Layer | Capability |
|---|---|
| Inventory | Sponsored store in search, sponsored item in catalog, home banner, post-order slot |
| Targeting | City, cuisine/category, basket history, time of day (no sensitive attributes) |
| Pricing | CPC + CPM hybrid, auction with floor |
| Measurement | Impressions, clicks, attributed orders, ROAS dashboard for merchants |
| Guardrails | Max 2 sponsored results per screen, always labeled, NPS monitored |

**Why it works here:** the advertiser is the merchant already transacting on the platform, so there is no
cold-start problem and no need for a global ad sales team.

## 11. Data & AI platform

| Use case | Input | Output | Horizon |
|---|---|---|---|
| ETA prediction | Historical trips, live traffic, weather | Confidence band, not a single number | 0–6 m |
| Demand forecast | Orders, events, weather, paydays | Supply positioning, incentives | 3–9 m |
| Dispatch ranking | Offers, acceptances, outcomes | Better match rate at same supply | 3–9 m |
| Fraud & abuse | Device, velocity, refunds, promos | Risk score, step-up, block | 0–6 m |
| Darija ASR | Voice samples + transcripts | Voice booking, support triage | 6–12 m |
| Substitution recommendation | Basket + availability | Suggested substitute | 6–12 m |
| Credit scoring | Wallet + trip + order history | Pre-qualification (partner-lent) | 12–18 m |
| Merchant ranking | Conversion, prep time, ratings | Better search relevance | 6–12 m |

**Data governance:** consent-based, purpose-limited, PII-tokenized in the lakehouse, retention schedules per
market, and a documented model card per production model. `[P]`

## 12. Developer platform

| Surface | Contents |
|---|---|
| Public API | OpenAPI 3.1, scoped keys, sandbox, rate plans |
| Webhooks | HMAC-signed, retries, replay, event catalogue |
| Mini-apps | Sandboxed web views inside the super app for partners (utility bills, ticketing, loyalty) |
| Partner portal | Self-serve onboarding, keys, usage, invoices |
| Docs | Quickstarts per use case: merchant ERP, corporate TMC, cargo shipper |

This is how a super app becomes a **platform**: third parties ship features Yassir would never build, and
Yassir captures the transaction.

## 13. Ops console

| Module | Users | Core screens |
|---|---|---|
| Live city map | Ops dispatcher | Supply/demand heat, open incidents, no-supply zones |
| Trip console | Support | Trip timeline, fare breakdown, driver/rider context, refund action |
| Risk console | Risk analyst | Flagged accounts, device clusters, promo abuse, agent anomalies |
| Finance console | Finance ops | Reconciliation, payout batches, ledger exceptions |
| Merchant console | Merchant ops | Onboarding queue, catalog quality, closures, disputes |
| Content console | Localization | Arabic/French strings, promo copy, help center |
| Governance | Admin | Role grants, audit log, feature flags, kill switches |

Every action is reason-coded and audited; high-impact actions require four-eyes. `[P]`

## 14. Roadmap

| Horizon | Theme | Key deliverables | Exit gate |
|---|---|---|---|
| **H1 · 0–6 m** | Reliability & trust | Boot/offline fixes, offer timer, earnings transparency, address graph, trust rail, merchant stability | Crash-free ≥ 99.5%, support contacts −15%, store rating ≥ 4.3 |
| **H2 · 6–12 m** | Money & merchants | Pass, wallet savings/P2P/instant payout, merchant OS, ads MVP, travel ancillaries | Pass attach ≥ 5%, wallet GMV share ≥ 20%, merchant NPS +10 |
| **H3 · 12–24 m** | Price, enterprise & voice | Fare Flex, Business suite + SSO, TMC, voice booking, commute corridors, bill pay | 15 enterprise accounts, non-commission revenue ≥ 25% |
| **H4 · 24–36 m** | Platform | Public API + webhooks + mini-apps, retail media scale, cargo shipper, credit pre-qualification, intercity | 60 enterprise accounts, non-commission ≥ 45%, API partners ≥ 25 |

## 15. Economics

### 15.1 Revenue mix target

| Stream | Year 0 | Year 1 | Year 3 |
|---|---|---|---|
| Ride commission | ~70% | 60% | 45% |
| Commerce commission + delivery fees | ~25% | 22% | 18% |
| Prepaid / pass | 0% | 6% | 8% |
| Wallet float & fees | ~2% | 5% | 9% |
| Ads / retail media | 0% | 3% | 10% |
| Travel margin | ~3% | 3% | 5% |
| SaaS & enterprise | 0% | 1% | 5% |

### 15.2 Unit economics guardrails

| Metric | Rule |
|---|---|
| Contribution margin per ride | Positive after driver incentive, before fixed cost |
| Delivery contribution | ≥ 0 after courier + packaging + support |
| CAC payback | ≤ 6 months blended |
| Pass breakage | 6–10% (disclose in T&Cs) |
| Float | ≥ 1.5% of monthly GMV by month 18 |
| Support cost | ≤ 1.8% of GMV |
| Refund rate | ≤ 1.2% of orders |

### 15.3 Investment posture

Capital-efficient by design: no dark stores, no owned fleet, no vehicle capex, partner-led lending and
insurance. The only heavy investments are **platform engineering** and **Darija voice data** — both of which
compound.

## 16. Organisation

| Group | Teams | Headcount signal |
|---|---|---|
| Consumer | Rider app, web, growth, personalization | 25–35 |
| Partner | Driver, courier, earnings, onboarding | 20–25 |
| Merchant | Merchant app/web, catalog, settlements | 15–20 |
| Commerce | Orders, fulfilment, pricing | 20–25 |
| Money | Ledger, payments, risk, financial products | 20–25 |
| Platform | Identity, dispatch, data, infrastructure, design system | 30–40 |
| Enterprise | Business console, TMC, integrations | 10–15 |
| Trust & Safety | Policy, incidents, verification, support tooling | 10–15 |
| Data & AI | Forecasting, ranking, ASR, fraud | 15–20 |

## 17. Risk register

| Risk | Impact | Likelihood | Mitigation |
|---|---|---|---|
| Price war with Bolt/inDrive | High | High | Fare Flex, Pass, non-commission revenue |
| Regulatory action on ride-hailing | High | Medium | Per-market legal entities, compliance playbook, government relations |
| Fintech licensing delay | High | Medium | Partner-led products first; credits not e-money |
| Cash fraud / agent losses | High | Medium | Limits, receipts, reconciliation, mystery shopping |
| Driver relations / strikes | High | Medium | Earnings transparency, instant payout, coaching, guaranteed hours |
| Safety incident with media coverage | Very high | Low–Medium | Trust Rail, incident SLA, insurance, transparent reporting |
| Technical fragmentation | Medium | High | Platform group, shared kernel, delete duplicated code |
| Talent concentration | Medium | Medium | Distributed hubs (Algiers, Tunis, Cairo, Barcelona, Paris) |
| Data breach | Very high | Low | Least privilege, masking, audit, pen tests, incident drills |
| Capital constraint | High | Medium | Margin-funded roadmap; no subsidized expansion |

## 18. What "done" looks like in 36 months

- A household opens **one app** to move, eat, shop, book travel, pay bills and save.
- A driver earns across **ride, delivery and cargo** with one reputation and instant payout.
- A merchant runs catalog, promotions, ads and working capital from **one console**.
- An enterprise buys **mobility + travel + food** on one invoice with policy and SSO.
- A developer builds on **documented APIs** with webhooks and a sandbox.
- The platform earns **less than half** its revenue from ride commission.
- The brand is known for **clarity and safety**, not just for being local.

That is the difference between a ride-hailing app that added tabs and a platform that owns the transaction.
