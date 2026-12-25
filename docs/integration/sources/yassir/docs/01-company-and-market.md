# 01 · Company, Market & Strategic Position

> Evidence tags: `[E]` observed · `[I]` inferred · `[P]` proposal.

## 1. Snapshot

| Attribute | Value | Source class |
|---|---|---|
| Legal entity | Yassir Inc. (US, Palo Alto) operating as **YA Technologies** | `[E]` Play developer block, package prefix `com.yatechnologies` |
| Founded | 2017, Palo Alto — first ride-hailing service in Algeria | `[E]` About page, founder interviews |
| Founder | Noureddine Tayebi | `[E]` About page |
| HQ posture | Palo Alto registration, Algiers operating core, European tech hubs | `[E]` About page + job locations |
| Reported reach | 8M+ downloads, 100K+ partners, 4K+ employees, 45+ cities | `[E]` About page (self-reported) |
| Play installs (rider) | 10M+ | `[E]` Play listing |
| Markets | Algeria, Morocco, Tunisia, Senegal, South Africa, Canada, France; 8 "home markets", 7 offices | `[E]` About page |
| Capital raised | ~US$193M across seed/Series A/Series B | `[E]` Press (Fintech News Africa), company timeline |
| Series B | US$150M announced Nov 2022, led by **BOND**; company timeline cites a $130M priced round | `[E]` Press + About page |
| Strategic partnership | Global partnership with **Paris Saint-Germain** | `[E]` Fintech News Africa tag page, 2025 |
| Stated ambition | "pay, save and borrow digitally" — i.e. a financial super app, not a mobility app | `[E]` About page |

### Timeline

| Year | Event | Why it matters |
|---|---|---|
| 2017 | Founded; ride-hailing launch in Algiers | Built on cash-first, low-card-penetration reality rather than fighting it |
| 2019 | US$13M seed; launches e-commerce & delivery | First horizontal expansion — the super-app thesis appears |
| 2021 | Y Combinator; US$30M; European tech hub | Talent arbitrage: Algiers ops + Paris/Barcelona/Berlin/Cairo engineering |
| 2022 | US$150M Series B (BOND) | Capital to defend Algeria and expand Maghreb/West Africa |
| 2024 | Acquires **KooL**, Tunisian food-delivery leader | Buys share instead of building it; consolidates Tunisia |
| 2025 | PSG global partnership; Travel vertical scales | Brand-led premium push + higher-AOV inventory |
| 2026 | Travel ancillaries still incomplete; financial services still partial | The gap between narrative and shipped product is the opportunity |

## 2. Why the super-app strategy worked here

Yassir did not win by out-engineering Uber. It won by **removing friction that global players treated as
edge cases**:

1. **Cash was the product, not a fallback.** Driver settlement, COD reconciliation and agent networks were
   designed around cash from day one. `[E]` press consensus; `[I]` for specifics.
2. **Driver onboarding was localized to Algerian compliance** — licence validity, vehicle papers, in-person
   training — which global apps handled poorly. `[E]` chauffeur.yassir.com signup rules (own car, ≥2-year licence).
3. **Language and support in Arabic and French**, with Darija-friendly operations. `[E]` store listing, support.
4. **Breadth as retention.** A rider acquired for a trip is monetized again on food, groceries, wallet top-up
   and travel — lowering blended CAC and increasing session frequency. `[I]` standard super-app economics.
5. **Acquisition over construction** in contested verticals (KooL in Tunisia). `[E]`

## 3. Product portfolio (current state)

| Vertical | Brand | Surface | Maturity | Notes |
|---|---|---|---|---|
| Ride-hailing | **Yassir Go** | rider app, driver app, `mobility-app.yassir.com` | Mature, core | 6 tiers: Classic, Comfort, Space, Chrono (hourly), Women, Premium `[E]`; current app adds **book-for-someone ("Change rider")** and **scheduled rides** `[E]` |
| Food delivery | **Yassir Express** | rider app tab, `delivery.yassir.com`, merchant app, courier app, legacy `yassirfoodclient` | Mature | Acquired KooL in Tunisia `[E]` |
| Grocery / q-commerce | **Yassir Market** | rider app, delivery web | Growing | Assortment: fresh, pantry, household `[E]` |
| Everyday digital services | in-app | rider app (4.19.1) + driver app (2.58.0) | New | **Mobile top-up, internet top-up, games, inter-wilaya rides, tickets, streaming, foodbank donation** — all live-observed as home-screen services `[E]` |
| Payments / wallet | **Yassir Pay / Yassir Cash** | in-app wallet, cash-agent app (`fs.agent`) | Early–mid | CIB/Edahabia via SATIM; 3DS bank page; wallet pays Travel `[E]` |
| Travel (OTA) | **Yassir Travel** | `travel.yassir.com` | New | Flights + hotels; one-way/return/multi-city; PNR; refunds; **no seat selection, no extra baggage** `[E]` |
| Freight | **Yassir Cargo** | `cargo.yassir.com` (carrier signup) | Early | "Devenir transporteur" onboarding only — no public shipper product observed `[E]` |
| B2B fleet | **Yassir Business** | `yassir.com/business/` + dashboard | Mid | Corporate fleet, budget controls, employee rides `[E]` |
| Delivery-as-a-service | **Express for business** | `express.yassir.io` → `delivery.yassir.com` | Mid | Merchant onboarding, courier fleet `[E]` |

**Critical observation.** The public numbers disagree with each other: 45+ cities (site) vs 58 cities (Play);
100K+ partners (site) vs 150K partners (Play); 8M+ downloads (site) vs 10M+ installs (Play). Downloads and
installs are legitimately different metrics, but the partner and city counts are not. `[E]` For a platform
selling trust, **public metric drift is a brand liability** — one canonical metrics service should feed every
surface `[P]`.

## 4. Competitive landscape

Market size anchors: Africa ride-hailing ≈ **US$2.53B in 2025 → US$3.16B by 2030** (Mordor Intelligence, via
WeeTracker); global ride-hailing ≈ **US$57.4B in 2026** (Fortune Business Insights); global super-app market
≈ **US$115B in 2025 at ~24% CAGR** (Maximize Market Research). Treat vendor forecasts as directional. `[E]`

| Player | Model | Where strong | Structural weakness vs Yassir | Threat |
|---|---|---|---|---|
| **inDrive** | Rider-proposed fare, driver counter-offer | Egypt, Morocco, Tunisia; price-sensitive youth | No wallet, no grocery, thin B2B; negotiation can degrade trust/safety perception | **High** — attacks Yassir's price floor |
| **Bolt** | Low commission (15–20%), low fares | Casablanca, Rabat, Tunis, Cairo | No local payments depth, no super-app, regulatory exposure (Tunisia suspension moves, 2025) | **High** |
| **Uber / Careem** | Global brand, algorithmic pricing, Careem Pay | Egypt dominance, premium | Weak in Algeria; cash operations historically secondary | Medium (Egypt), Low (Algeria) |
| **Heetch** | Hybrid licensed-taxi model | Morocco top-3, loyal Algerian niche | Sub-scale, no wallet/grocery | Medium |
| **Yango** | Engineering-first routing/ETA, fleet partners | Morocco, Tunisia | No local financial services | Medium |
| **iTAXI** | Digitized licensed taxis, regulated fares | Algiers, Oran, Constantine; older riders | Minimal product surface, no growth capital | Low–Medium (niche defense) |
| **Swvl** | App-booked minibuses | Cairo mass transit | Different category — but signals demand for **shared/commute** | Medium (category) |
| **Glovo / local q-commerce** | Dark-store quick commerce | Urban grocery | Weak in Algeria logistics; no ride liquidity | Medium (Market) |

### Where Yassir's moat actually is

| Moat | Strength | Durability |
|---|---|---|
| Two-sided liquidity in Algeria | Strong | High — hardest to replicate |
| Cash-native operations + agent network | Strong | High |
| Regulatory/compliance fluency per country | Strong | Medium–High |
| Brand ("Yassir" = "easy") + PSG halo | Strong | Medium |
| Multi-vertical cross-sell data | Medium | High if monetized |
| Technology | Medium | Low — table stakes |
| Capital | Medium (last round 2022) | **Declining** — no disclosed round since |

**The strategic risk is capital vintage.** A 2022 Series B competing in 2026 against Bolt (deep pockets) and
inDrive (asset-light, low burn) means Yassir must shift from **growth-funded** to **margin-funded** expansion.
That reframes the roadmap: prioritize products with *prepaid float, take-rate expansion and ad/lead revenue*
over products requiring heavy subsidy. `[I]`

## 5. Structural context that any redesign must respect

| Constraint | Reality | Design consequence |
|---|---|---|
| Payments | Cash dominant; CIB/Edahabia are domestic rails, card acceptance uneven; international cards via Stripe only at the edge | Wallet must model **cash-in/cash-out and float**, not just "cards" |
| Addresses | No reliable street-number system; landmarks and voice directions dominate | Location capture must accept **pin + landmark + photo + voice note**, not a text field |
| Connectivity | 3G/4G with intermittent coverage; data cost sensitive | Offline-first caches, <150KB critical path, skeleton states, resumable flows |
| Devices | Skew to mid/low-tier Android | No heavy blur/parallax; 60fps on 2GB RAM; APK size discipline |
| Language | Arabic (MSA + Darija), French, Tamazight pockets; RTL | Arabic-first layout, logical CSS properties, Darija voice as a feature |
| Trust | Low tolerance for surge, cancellation, and "driver refused" stories (visible in store reviews) | Show **price composition, cancellation reasons, verification, and refund SLA** |
| Regulation | Ride-hailing legality varies; fintech licensing is slow; driver status contested | Keep money flows separable per country; feature-flag by jurisdiction |

### Store-review signal (rider, Oct 2026) `[E]`

The most-upvoted recent complaints cluster into four themes — this is free product research:

1. **App won't launch / "couldn't reach our servers"** → resilience & boot-time budget.
2. **Ride never accepted / order never assigned** → supply liquidity transparency (show *why* and offer alternatives).
3. **Driver cancels after accepting, refuses destinations** → commitment mechanics + penalty/replacement guarantee.
4. **Price disputes with drivers** → price must be explicit, immutable at pickup, and explained.

## 6. So what?

1. Yassir's defensible core is **Algerian liquidity + cash operations + local compliance**, not software.
2. Its expansion logic is sound but **under-monetized**: Travel lacks ancillaries, Wallet lacks credit/savings,
   Market lacks subscription, Business lacks spend controls, Cargo lacks a shipper product.
3. The next growth curve is **monetizing the existing graph** — same users, same drivers, same cash rails,
   higher revenue per session — before adding new geography.
4. Any redesign must **reduce perceived risk** (price, safety, refunds, connectivity). Beauty is a by-product
   of clarity here, not the goal.
