# 09 · MVP Portfolio

> Each MVP below is scoped to be **independently shippable in ≤ 3 months with ≤ 6 engineers**, measurable in
> one quarter, and reversible. If it cannot be killed cleanly, it is not an MVP.

## 0. Portfolio at a glance

| ID | MVP | Gap | Wave | Effort | Primary KPI | Revenue mechanism |
|---|---|---|---|---|---|---|
| **M1** | Trust Rail | G1, G23 | 1 | 4 pm | Completion rate, safety contacts | Retention, brand |
| **M2** | Address Graph | G15 | 1 | 3 pm | Failed-delivery rate | Support cost ↓ |
| **M3** | Yassir Pass | G3 | 1 | 5 pm | 30-day repeat rate | Prepaid float |
| **M4** | Fare Flex | G2 | 2 | 8 pm | Price-sensitive segment share | Take rate on negotiated trips |
| **M5** | Wallet+ | G4, G18 | 2 | 12 pm | Wallet MAU, float | Interchange, float, fees |
| **M6** | Merchant OS Lite | G7, G9 | 2 | 6 pm | Merchant NPS, catalog accuracy | Ads, SaaS, capital |
| **M7** | Travel Plus | G5, G6 | 2 | 6 pm | Ancillary attach rate | Ancillary margin |
| **M8** | Business Spend | G10 | 3 | 7 pm | Enterprise logos, seats | SaaS + consolidated billing |
| **M9** | Voice Yassir | G14 | 3 | 6 pm | Voice booking success | Inclusion, differentiation |
| **M10** | Commute | G12 | 4 | 12 pm | Cost per trip | Take rate, supply efficiency |

`pm` = person-months of engineering, excluding design/ops.

---

## M1 · Trust Rail

**Problem.** Yassir's compliance work (KYC, insurance, training) is invisible in the product, while the top
store complaints are about safety and cancellation. The platform *is* safer than it looks. `[E]`

**Hypothesis.** Surfacing verification, price composition and a one-tap safety path increases ride completion
and 30-day retention, and reduces support contacts per 1,000 rides.

**In scope**
- Verification badges on driver card: identity, vehicle, insurance, training — with expiry.
- Pre-trip safety sheet: driver photo, plate, rating, "share trip", "call emergency", "report".
- In-trip: persistent safety rail, live share, audio-recording consent (market-flagged).
- Post-trip: itemized fare receipt + "why this price" explainer.
- Public `yassir.com/safety` page: verification process, insurance coverage, response SLA, incident stats.
- Trust score for riders too (prevents driver-side abuse).

**Out of scope** — background re-screening automation, in-app insurance sales, panic-button hardware.

**Technical touchpoints** — Trip API (`verified`, `safety`), KYC document expiry job, notification service,
public marketing site (Astro), support console (read-only safety context).

**KPIs**

| Metric | Baseline | Target (2 quarters) |
|---|---|---|
| Ride completion rate | unknown | +3 pp |
| Safety-related support contacts / 1k rides | unknown | −25% |
| 30-day rider retention | unknown | +2 pp |
| Share-trip usage | 0 | 15% of trips |
| Driver-cancel rate | unknown | −1.5 pp |

**Risks** — publishing safety stats can backfire if numbers are bad; start with *process* transparency
(verification steps, SLA) and add outcome metrics only once measurement is defensible. `[P]`

---

## M2 · Address Graph

**Problem.** Text-first address entry fails in cities without reliable street addressing; this drives failed
deliveries, driver calls and refunds. `[E]` reviews.

**Hypothesis.** A structured location object (pin + landmark + building photo + voice note) reduces
failed deliveries by ≥ 30% and support contacts by ≥ 15%.

**In scope**
- `Place` object: `point`, `landmark_text`, `entrance_note`, `photo`, `voice_note`, `floor`, `access_code`.
- Address book with "home / work / other", shareable between ride and delivery.
- Driver-side "confirm location" with photo + one-tap "I'm here" geofence.
- Progressive fallback: GPS → map pin → landmark list → free text.
- Offline caching of last 20 places.

**Out of scope** — building a national address database, street imagery, postal integration.

**Technical touchpoints** — new `places` service or `places` table + PostGIS; geocoding provider; object
storage for photos/audio; trip and order payloads gain `place_id`.

**KPIs** — failed-delivery rate (−30%), "can't find you" calls (−40%), address-edit rate, time-to-pin.

**Risks** — photo storage cost and privacy; mitigate with compression, 90-day retention, and explicit consent.

---

## M3 · Yassir Pass

**Problem.** No subscription or prepaid bundle exists, so there is no mechanism to convert frequent users into
locked-in users, and no float. `[E]`

**Hypothesis.** A prepaid bundle ("10 rides + 2 delivery fees waived, 90 days") raises 30-day repeat rate and
creates interest-free float.

**In scope**
- Bundle catalogue per market: ride credits, delivery-fee waivers, grocery discounts.
- Purchase via wallet, card, or **cash at agent** (critical for the target segment).
- Credit ledger separate from cash balance (so refunds and expiry are unambiguous).
- Expiry, partial-use display, auto-renew opt-in.
- Breakage accounting (unused credits are revenue, disclosed in T&Cs).

**Out of scope** — tiered membership with status perks, partner bundles, gifting (v2).

**Technical touchpoints** — pricing/promotions, ledger (`credit_grant` accounts), agent cash-in, catalog.

**KPIs** — attach rate (target 8% of MAU), repeat rate (+5 pp), float (target 1.5% of monthly GMV),
breakage (target 6–10%).

**Risks** — regulatory treatment of prepaid value (e-money). Mitigate by structuring as **service credits**,
not stored monetary value, and clearing with legal per market. `[P]`

---

## M4 · Fare Flex (bounded negotiation)

**Problem.** inDrive wins price-sensitive riders with negotiation; Yassir has no answer. `[E]`

**Hypothesis.** Allowing a rider to propose a fare within a bounded band (±15% of platform price), with one
driver counter-offer, recovers price-sensitive demand without materially eroding yield.

**In scope**
- Rider slider: platform price ±15%, with "why" explainer.
- Driver sees proposed fare + delta vs. platform; may accept or counter once.
- Platform floor prevents below-cost trips; cap prevents gouging.
- Negotiated trips are visually distinct and excluded from some incentives.
- Fallback to fixed price when supply is thin (negotiation needs density).

**Out of scope** — open bidding, auctions, surge-free zones, driver-set prices.

**Technical touchpoints** — Quote service gains `pricing_mode`; Dispatch scoring weights revenue delta;
Trip ledger unaffected.

**KPIs** — share of trips in price-sensitive segments (+10 pp), average yield delta (target −3% max),
acceptance rate (target +5 pp in pilot cities), cannibalisation of fixed-price trips (< 15%).

**Risks** — yield erosion and driver confusion. Mitigate with a **city-level pilot**, hard floor, and
one-counter limit; kill-switch via LaunchDarkly.

---

## M5 · Wallet+

**Problem.** The wallet is a payment instrument, not a financial product. No savings, no bill pay, no instant
payout, no merchant acceptance. `[E]`

**Hypothesis.** Adding savings goals, bill pay/airtime and instant driver payout increases wallet MAU and float,
and makes the wallet the default payment method.

**In scope (phased)**
1. **Savings goals** — earmarked sub-balances ("Ramadan", "school fees"), no interest, instant release.
2. **Bill pay + airtime** — mobile top-up and utility bills via aggregator; commission share.
3. **Instant driver payout** — commission balance settled instantly for a fee (0.5–1%).
4. **Merchant QR** — static QR per store, customer pays from wallet, merchant settles T+1.
5. **Credit pre-qualification (not lending yet)** — score from trip/order history, show eligibility.

**Out of scope** — actual lending book, remittance corridors, virtual cards (all require licensing).

**Technical touchpoints** — ledger (sub-accounts, scheduled postings), payments (aggregator for bills),
merchant settlement, driver payouts, risk engine.

**KPIs** — wallet MAU (+25%), share of GMV paid by wallet (+8 pp), float (+40%), instant-payout adoption
(20% of active drivers), bill-pay transactions per user.

**Risks** — licensing and AML. Mitigate by partnering with a licensed institution for bill pay/credit and
keeping stored value as service credit until counsel approves otherwise. `[P]`

---

## M6 · Merchant OS Lite

**Problem.** The merchant app is the lowest-rated surface (3.3★) and appears to lack bulk operations, staff
roles and self-serve promotion. `[E]`

**Hypothesis.** Fixing catalog operations and adding staff roles raises merchant NPS and catalog accuracy,
which reduces order cancellations and refunds.

**In scope**
- **Web dashboard** (parity with app) — `delivery.yassir.com/merchant`.
- Bulk catalog: CSV upload, ETag-based sync, scheduled availability windows.
- Staff roles: owner / manager / prep — scoped permissions.
- Prep-time promises with auto-adjust from historical data.
- Self-serve promotion builder (budget, radius, time window) with performance readout.
- "Pause store" with reason (prevents silent failures).

**Out of scope** — POS hardware, full inventory, accounting.

**Technical touchpoints** — Catalog service, merchant auth (new roles), promotions, ads (later), RLS by store.

**KPIs** — merchant NPS (+15), catalog accuracy (target 98%), order rejection rate (−30%), time-to-first-order
for new merchants (−50%), promotion attach (25% of merchants).

**Risks** — merchant technical literacy. Mitigate with CSV templates, WhatsApp onboarding, and a "concierge
migration" for top 200 stores.

---

## M7 · Travel Plus

**Problem.** Travel sells flights and hotels but not seat selection, extra baggage, insurance, price alerts or
self-serve changes — its own FAQ says so. `[E]`

**Hypothesis.** Ancillaries and self-service raise AOV and reduce manual support load, turning Travel from a
thin OTA into a margin contributor.

**In scope**
- Seat map + extra baggage via supplier ancillary API.
- Travel insurance add-on (partner-underwritten, disclosed).
- Price alerts on saved routes.
- Self-serve cancel/change with supplier-derived quote and clear refund timeline.
- **Airport transfer attach**: after ticketing, offer a Yassir ride timed to the flight, with delay tracking.
- Corporate policy check at checkout (ties to M8).

**Out of scope** — visa services, car rental, packages, loyalty points transfer.

**Technical touchpoints** — Travel service, supplier integration, wallet/payments, ride quote service,
notifications.

**KPIs** — ancillary attach rate (target 25% of bookings), AOV (+12%), refund handling time (−60%),
transfer attach (8% of ticketed bookings).

**Risks** — supplier API limits and fare-rule complexity. Mitigate by starting with **one** supplier capability
(seats) in **one** market, then expanding.

---

## M8 · Business Spend

**Problem.** Yassir Business has a dashboard and budget control but no visible policy engine, approvals, SSO or
ERP export — which blocks banks, telcos and multinationals already on the logo wall. `[E]`

**Hypothesis.** A policy-and-approval layer plus SSO converts mid-market accounts into multi-year contracts.

**In scope**
- Policy engine: allowed tiers, time windows, monthly caps per member/cost center, geo-fencing.
- Approval workflow (in-app + email) with cost delta shown.
- SSO (OIDC first, SAML second) + SCIM provisioning.
- Consolidated invoicing across ride, food and travel; cost-center allocation.
- CSV + API export (ERP), monthly statements.
- Admin console with spend analytics.

**Out of scope** — corporate cards, expense reimbursement, procurement integrations.

**Technical touchpoints** — org service (new), identity federation, pricing policy hooks, invoicing, wallet
(org wallet as billing entity).

**KPIs** — enterprise logos (+10), seats per account (+40%), out-of-policy rate (−50%), invoice disputes (−70%),
sales cycle (−30%).

**Risks** — long enterprise sales cycles. Mitigate with a **product-led** self-serve tier for SMEs and a
white-glove tier for enterprises.

---

## M9 · Voice Yassir

**Problem.** A meaningful share of users are low-literacy or prefer Darija speech; typing addresses in French
or MSA is a barrier. No competitor offers Darija voice. `[E]` absence.

**Hypothesis.** Voice-first booking (Darija/Arabic/French) increases conversion among first-time and older
users, and reduces address errors.

**In scope**
- Push-to-talk on home: "أريد سيارة إلى وسط المدينة" → parsed intent + destination candidates.
- Confirmation sheet (never auto-book) with price and ETA.
- Voice notes attached to addresses (reuses M2).
- Support triage: voice → transcript → intent → self-serve resolution or routed ticket.
- On-device VAD + server ASR; degrade to text when offline.

**Out of scope** — full conversational agent, multi-turn negotiation, voice payments.

**Technical touchpoints** — new ASR service (vendor or fine-tuned), NLU intent layer, places, quote API,
support tooling.

**KPIs** — voice booking success rate (target 70% of attempts), first-time user conversion (+8%), ASR WER on
Darija (target < 25%), support deflection (+15%).

**Risks** — Darija ASR accuracy and cost per minute. Mitigate with a **limited grammar** (destinations,
times, tiers), caching of common places, and a cheap fallback to text.

---

## M10 · Commute (carpool)

**Problem.** No shared/commute product; single-occupancy trips inflate cost and congestion, and Swvl proves
demand for app-booked shared transport. `[E/I]`

**Hypothesis.** Scheduled shared rides on dense corridors (Algiers: Bab Ezzouar–Centre, Oran: Es Sénia–Centre)
reduce cost per trip by 30–40% and improve driver utilization.

**In scope**
- Corridor definitions with fixed pickup windows (e.g. 07:00–08:30).
- Seat booking, 2–4 passengers, max detour budget.
- Driver commitment: route accepted in advance, penalty for no-show.
- "School run" variant with verified guardians (later).

**Out of scope** — real-time dynamic pooling, minibus operations, B2B shuttles (later).

**Technical touchpoints** — Dispatch (batch matching), routing (detour constraint), scheduling, identity
(guardian verification).

**KPIs** — seats filled per vehicle (target 2.4), cost per rider (−35%), on-time arrival (85%), driver
utilization (+20%).

**Risks** — matching complexity and rider patience. Mitigate with **fixed corridors and time windows** rather
than on-demand pooling; launch on 3 corridors only.

---

## 11. Sequencing

```
Q4 2026 ───────── Q1 2027 ───────── Q2 2027 ───────── Q3 2027 ───────── Q4 2027
 M2 Address Graph   M1 Trust Rail      M4 Fare Flex       M8 Business Spend   M10 Commute
 M1 Trust Rail      M3 Yassir Pass     M5 Wallet+         M9 Voice Yassir
                    M6 Merchant OS     M7 Travel Plus
```

**Dependency logic**
- M2 before M1: safety depends on precise location.
- M3 before M5: bundles create the wallet habit that financial products monetize.
- M6 before M8: merchant quality is a prerequisite for corporate food/travel bundling.
- M7 depends on M5 for wallet payment at checkout.

## 12. Portfolio economics (directional)

| MVP | Capex (pm) | Year-1 revenue logic | Payback |
|---|---|---|---|
| M1 Trust | 4 | Retention lift on existing GMV | < 2 quarters |
| M2 Address | 3 | Support cost reduction | < 1 quarter |
| M3 Pass | 5 | Float + breakage + frequency | 2–3 quarters |
| M4 Fare Flex | 8 | Defends share in price-sensitive cities | 3–4 quarters |
| M5 Wallet+ | 12 | Interchange, float, payout fees, bill commissions | 4–6 quarters |
| M6 Merchant OS | 6 | Ads, SaaS tier, lower refunds | 3 quarters |
| M7 Travel Plus | 6 | Ancillary margin (10–20% of ancillary value) | 2–3 quarters |
| M8 Business | 7 | SaaS + consolidated billing margin | 3–4 quarters |
| M9 Voice | 6 | Conversion lift, support deflection | 3–4 quarters |
| M10 Commute | 12 | Take rate on higher volume per vehicle | 5–7 quarters |

## 13. Kill criteria (write these down before you start)

| MVP | Kill if… |
|---|---|
| M1 | Completion/retention lift < 1 pp after 8 weeks in 2 cities |
| M2 | Failed-delivery rate improves < 10% |
| M3 | Attach < 3% of MAU after 2 quarters |
| M4 | Yield erosion > 5% without share gain |
| M5 | Wallet share of GMV grows < 3 pp and float < 0.5% GMV |
| M6 | Merchant NPS unchanged after 2 quarters |
| M7 | Ancillary attach < 8% |
| M8 | < 5 enterprise contracts signed in 2 quarters |
| M9 | Voice success < 50% or cost per booking > 3× text |
| M10 | Seats filled < 1.8 after 2 quarters |
