# 08 · Gap Analysis: Market Trends, Benchmarks & White Space

> Goal: separate **table stakes** (must close to compete) from **white space** (can win on).
> Method: feature benchmarking from public product documentation, store listings and market reporting,
> then scored against Yassir's observed surface.

## 1. Ten trends that define 2026

| # | Trend | Evidence | What it means for Yassir |
|---|---|---|---|
| **T1** | **Super app → "daily operating system"** — embedded finance, mini-programs, one identity | Super-app market ~$115B in 2025 at ~24% CAGR; competitors adding wallets and mini-services | Yassir has the surface but not the **money depth**: no credit, savings or bill pay visible |
| **T2** | **AI shifts from pricing to interface** — voice/agentic booking, Darija/Arabic ASR, support triage | Industry-wide; AI-enabled dispatch now standard in ride-hailing forecasts | Voice booking in Darija is the highest-leverage, lowest-cost differentiator in this market |
| **T3** | **Trust as a product** — verification badges, audio recording, live share, published safety stats | Rider reviews show safety/cancellation anxiety `[E]` | Yassir's compliance work is invisible; making it visible is nearly free |
| **T4** | **Price fairness backlash** — negotiation models and fare transparency beat opaque surge | inDrive's growth across North Africa `[E]` | A **bounded** negotiation product can defend the price-sensitive segment without destroying yield |
| **T5** | **Subscription & prepaid bundles** — passes, credits, membership | Bolt/Uber/Careem passes; wallet float value | Best fit for cash economies: **prepaid bundles** improve retention *and* create float |
| **T6** | **Q-commerce reality check** — dark stores fail where density, addresses and cash dominate | Quick-commerce consolidation globally; African last-mile reports cite informal addresses and COD | Grocery should be **cluster/scheduled**, not 10-minute promises |
| **T7** | **B2B spend consolidation** — corporate mobility, travel and expense in one bill | Yassir Business exists but looks thin `[E]` | Enterprise is the highest-margin, lowest-CAC channel available |
| **T8** | **Retail media inside marketplaces** — sponsored placements as a profit center | Yassir hiring "Backend Engineer — Ad Serving & Integrations" `[E]` | Ads are already being built; the gap is **self-serve** and **measurement** |
| **T9** | **Multi-modal & shared** — carpool, vans, buses, school runs | Swvl's traction; congestion economics | Carpool/commute is the missing supply-side efficiency lever |
| **T10** | **Financial inclusion rails** — agent networks, QR acceptance, remittances | Algeria's CIB/Edahabia + agent model; diaspora flows | Yassir already has agents — it is one product away from being a **neobank for the unbanked** |

## 2. Benchmark matrix

Legend: **✓** shipped · **◐** partial/unclear · **✗** absent · **?** unverified.

### 2.1 Rider experience

| Capability | Yassir | Uber | Bolt | inDrive | Careem | Glovo |
|---|---|---|---|---|---|---|
| Upfront price | ✓ | ✓ | ✓ | ◐ (proposed) | ✓ | n/a |
| Cash payment | ✓ | ◐ | ✓ | ✓ | ✓ | ✓ |
| In-app wallet | ✓ | ✓ | ◐ | ✗ | ✓ | ◐ |
| Scheduled rides | ? | ✓ | ✓ | ◐ | ✓ | n/a |
| Multi-stop | ? | ✓ | ✓ | ◐ | ✓ | n/a |
| Fare negotiation | ✗ | ✗ | ✗ | ✓ | ✗ | n/a |
| Ride tiers ≥ 4 | ✓ | ✓ | ✓ | ◐ | ✓ | n/a |
| Women-only option | ✓ | ◐ | ◐ | ✗ | ◐ | n/a |
| Carpool / shared | ✗ | ◐ | ◐ | ✗ | ◐ | n/a |
| Subscription / pass | ✗ | ✓ | ◐ | ✗ | ◐ | ✓ |
| Split fare | ✗ | ✓ | ◐ | ✗ | ◐ | n/a |
| Airport transfer product | ✗ (implicit) | ✓ | ◐ | ✗ | ✓ | n/a |
| EV / eco tier | ✗ | ✓ | ◐ | ✗ | ◐ | n/a |
| Live trip share | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| In-trip SOS | ? | ✓ | ✓ | ✓ | ✓ | ◐ |
| Audio recording | ✗ | ✓ | ◐ | ✗ | ◐ | n/a |
| Published safety stats | ✗ | ◐ | ◐ | ✗ | ✗ | ✗ |
| Voice booking | ✗ | ◐ | ✗ | ✗ | ✗ | ✗ |
| Web booking | ✓ | ✓ | ◐ | ◐ | ✓ | ✓ |
| Offline / low-data mode | ✗ | ✗ | ✗ | ◐ | ✗ | ✗ |
| Family / dependent accounts | ✗ | ◐ | ✗ | ✗ | ◐ | ✗ |

### 2.2 Money

| Capability | Yassir | Careem | Uber | Local banks |
|---|---|---|---|---|
| P2P transfer | ? | ✓ | ✗ | ✓ |
| Merchant QR acceptance | ✗ | ◐ | ✗ | ◐ |
| Bill pay / airtime | ✗ | ✓ | ✗ | ✓ |
| Savings product | ✗ | ◐ | ✗ | ✓ |
| Credit / BNPL | ✗ | ◐ | ✗ | ✓ |
| Remittance | ✗ | ◐ | ✗ | ✓ |
| Insurance micro-products | ✗ | ◐ | ◐ | ✓ |
| Agent cash network | ✓ | ✗ | ✗ | ✓ |
| Virtual card | ✗ | ◐ | ✗ | ✓ |

**Read:** Yassir's wallet is a **payment instrument**, not a **financial product**. The agent network is a
unique asset that no competitor in the region has at this density. `[E/I]`

### 2.3 Merchant & B2B

| Capability | Yassir | Glovo | Uber Eats | Notes |
|---|---|---|---|---|
| Merchant app | ✓ (3.3★) | ✓ | ✓ | Lowest-rated surface `[E]` |
| Web merchant dashboard | ◐ (`delivery.yassir.com`) | ✓ | ✓ | Parity unclear |
| Bulk catalog / CSV | ? | ✓ | ✓ | Likely absent given app UX `[I]` |
| POS integration | ✗ | ◐ | ✓ | Greenfield |
| Inventory management | ✗ | ◐ | ◐ | Greenfield |
| Self-serve ads | ✗ | ✓ | ✓ | Ads team exists `[E]` |
| Working capital | ✗ | ◐ | ✗ | High-value, high-risk |
| Business policy engine | ✗ | n/a | ✓ | Blocks enterprise deals |
| SSO / SCIM | ✗ | n/a | ✓ | Blocks bank/telco clients |
| ERP / expense export | ? | n/a | ✓ | `[I]` absent |

### 2.4 Travel & logistics

| Capability | Yassir Travel | Booking.com | Airline direct |
|---|---|---|---|
| Flights + hotels | ✓ | ✓ | ◐ |
| Seat selection | ✗ | ✓ | ✓ |
| Extra baggage | ✗ | ✓ | ✓ |
| Travel insurance | ✗ | ✓ | ◐ |
| Price alerts | ✗ | ✓ | ✗ |
| Bus / train | ✗ | ◐ | n/a |
| Car rental | ✗ | ✓ | n/a |
| Corporate travel policy | ✗ | ✓ | ◐ |
| Ground transfer attach | ✗ | ✓ | ◐ |

## 3. Gap inventory

Severity: **P0** = blocks growth or damages trust now; **P1** = material revenue/retention; **P2** = strategic.

G1–G24 come from public-surface analysis; **G25–G29 were found on the device pass** (current builds), which is why
they carry specific artefact evidence.

| ID | Gap | Evidence | Impact | Severity |
|---|---|---|---|---|
| **G1** | No visible safety/verification proof | Store reviews; no safety page `[E]` | Trust, conversion, brand | P0 |
| **G2** | No answer to fare negotiation | inDrive growth `[E]` | Losing price-sensitive riders | P0 |
| **G3** | No subscription/prepaid bundle | No trace on any surface `[E]` | Retention, float | P0 |
| **G4** | Wallet lacks financial products | "pay, save, borrow" stated but not shipped `[E]` | Revenue per user, moat | P0 |
| **G5** | Travel ancillaries missing | Travel FAQ admits it `[E]` | AOV, margin | P1 |
| **G6** | No airport/ground transfer attach | Travel sells flights only `[E]` | Highest-ROI cross-sell | P1 |
| **G7** | Merchant tooling weak | 3.3★ vs 4.6★ courier `[E]` | Supply quality, churn | P0 |
| **G8** | No merchant working capital | Absent `[E]` | Fintech revenue, lock-in | P1 |
| **G9** | Ads not self-serve | Hiring for ad serving `[E]` | Margin, merchant value | P1 |
| **G10** | Business lacks policy/SSO/ERP | No trace `[E]` | Enterprise deals | P1 |
| **G11** | Cargo has no shipper product | Only carrier signup `[E]` | New market left open | P2 |
| **G12** | No carpool/commute | Absent `[E]` | Supply efficiency, congestion | P1 |
| **G13** | No offline/low-data mode | Absent `[E]` | Emerging-market UX | P1 |
| **G14** | No voice/Darija interface | Absent `[E]` | Inclusion, differentiation | P1 |
| **G15** | Address capture is text-first | Store complaints `[E]` | Failed deliveries, support cost | P0 |
| **G16** | No public developer platform | Travel has `/api/v2/pub/*` but no docs/keys/webhooks `[E]` | B2B2C distribution | P2 |
| **G17** | No status page / incident comms | Absent `[E]` | Trust during outages | P1 |
| **G18** | Instant driver payout absent | Monthly commission model `[E]` | Driver retention | P1 |
| **G19** | Metrics drift across surfaces | 45 vs 58 cities `[E]` | Credibility | P2 |
| **G20** | No family/dependent accounts | Absent `[E]` | Household penetration | P2 |
| **G21** | No intercity bus/coach | Absent `[E]` | Large adjacent market | P2 |
| **G22** | No EV tier / sustainability posture | Absent `[E]` | Regulation, brand | P2 |
| **G23** | No accessibility conformance | Absent `[E]` | Inclusion, tenders | P1 |
| **G24** | No merchant staff roles | Single-operator app `[E]` | Multi-store chains blocked | P2 |
| **G25** | Nine non-production hosts ship in production clients | `wallet-api-{test,preprod,dev}`, `stg/qa.assistance`, `airtime-api-dev`, `food-preprod`, `events-stg`, `preprod-api-oneapp` `[E]` | Security surface, incident blast radius, audit findings | P0 |
| **G26** | Arabic numeric ranges reverse | `26 - 36 min` renders as `د 36 - 26` on the live rider home `[E]` | Delivery time is misread; Arabic-first claim weakens | P1 |
| **G27** | English leakage and unlocalised currency | Driver campaign sheet English-only under `ar`; balance shows `0.0 DA` `[E]` | Arabic-first positioning, comprehension | P1 |
| **G28** | No device/session revoke | No session-list or revoke surface in either app, the web bundle, or the mobile API `[E]` (absence) | Stolen-phone blast radius; no self-service recovery | P1 |
| **G29** | Integrity gate has no recovery path | Driver status screen blocks behind a Play Integrity sheet; no visible remedy for a false negative `[E]` | Locked-out drivers after OS/ROM changes | P2 |

## 4. Prioritisation (RICE)

Reach = % of monthly active users affected. Impact 0.25–3. Confidence 0–100%. Effort in person-months.

| Gap | Reach | Impact | Conf. | Effort | RICE | Wave |
|---|---|---|---|---|---|---|
| G1 Trust layer | 100% | 2.0 | 0.9 | 4 | **45.0** | 1 |
| G15 Address capture | 80% | 2.0 | 0.9 | 3 | **48.0** | 1 |
| G7 Merchant tooling | 15% | 2.5 | 0.8 | 6 | **5.0** | 1 |
| G3 Prepaid bundles | 55% | 2.0 | 0.7 | 5 | **15.4** | 1 |
| G2 Fare flexibility | 45% | 2.0 | 0.6 | 8 | **6.8** | 2 |
| G4 Wallet products | 60% | 2.5 | 0.5 | 14 | **5.4** | 2 |
| G5+G6 Travel ancillaries + transfer | 12% | 2.5 | 0.7 | 6 | **3.5** | 2 |
| G10 Business suite | 5% | 3.0 | 0.7 | 7 | **1.5** | 2 |
| G12 Carpool | 30% | 2.0 | 0.5 | 12 | **2.5** | 3 |
| G13 Offline mode | 70% | 1.5 | 0.8 | 4 | **21.0** | 1 |
| G14 Voice/Darija | 40% | 2.0 | 0.6 | 6 | **8.0** | 2 |
| G9 Ads self-serve | 20% | 2.0 | 0.6 | 8 | **3.0** | 3 |
| G8 Merchant capital | 10% | 3.0 | 0.4 | 10 | **1.2** | 3 |
| G11 Cargo shipper | 3% | 2.5 | 0.5 | 9 | **0.4** | 4 |
| G16 Public API | 2% | 2.0 | 0.5 | 6 | **0.3** | 4 |

> RICE here is a **conversation tool**, not a verdict. G1 and G15 score highest because they are cheap and
> universal — which is exactly what a trust-and-connectivity market rewards.

## 5. Five "takes" (opinionated positions)

1. **Yassir should not become a 10-minute grocery company.** The unit economics of dark stores collapse in
   low-density, cash-heavy cities. The right move is **"same-day + scheduled + cluster"** — beat Glovo on
   reliability rather than speed. `[P]`
2. **Negotiation is not a gimmick; it is a pricing UI.** inDrive won because haggling is culturally native.
   A bounded negotiation (rider proposes within ±15%, driver can counter once, platform guarantees floor)
   captures the segment without destroying dispatch quality. `[P]`
3. **The wallet is the real product.** Mobility is the acquisition channel; the ledger is the business. Every
   ride, order and ticket should increase wallet balance, credit history and float. `[P]`
4. **Enterprise is under-exploited.** Yassir already has Natixis, Amadeus, Emirates, Decathlon and Ouedkniss
   on its customer wall `[E]` — but no SSO, no policy engine, no ERP export. Closing G10 is the cheapest
   revenue in the portfolio.
5. **Design is a trust instrument here, not decoration.** In a market where the top complaints are "didn't
   arrive", "wasn't accepted" and "price changed", clarity *is* the feature. That is the thesis of the Aurora
   redesign in `11`. `[P]`

## 6. What *not* to build

| Temptation | Why to resist |
|---|---|
| 10-minute dark-store network | Capex-heavy, density-dependent, low margin |
| Full turn-by-turn navigation | Drivers already prefer their own map app `[E]`; cost without differentiation |
| Crypto / stablecoin wallet | Regulatory exposure in every operating market |
| Ride-hailing in Egypt head-on | Uber/Bolt/inDrive/DiDi already compress margins; enter only via a differentiated category |
| Own delivery fleet employment | Asset-light courier marketplace is the proven model in the region |
| Generic LLM chatbot | Voice + task completion in Darija is useful; a generic chat assistant is not |
