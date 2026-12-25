# 00 · Executive Summary

## The one-paragraph version

Yassir began as Algeria's first ride-hailing app and is now a **six-vertical transaction platform** —
mobility, food, grocery, payments, travel (flights + hotels) and freight — plus B2B fleet management,
delivered through **eight role-specific mobile binaries** and **six web surfaces**. Its real moat is not
software: it is Algerian liquidity, cash-native operations and regulatory fluency. The platform is
under-monetized relative to its surface area: Travel lacks ancillaries, the wallet lacks financial
products, merchants lack operational tooling, and the interface hides the trust work the company already
does. The winning next move is not more categories — it is **monetizing the existing graph**, then
expanding only where that graph gives an unfair advantage. **Aurora**, the proposed redesign, keeps the
magenta brand and the dual-script type system but replaces the loud violet interface with a dark-first,
Arabic-first, money-legible system in which trust is visible and price is the hero.

The device pass sharpened two facts. First, the **current ride apps expose ten consumer services**, not
two: food, rides, grocery, mobile top-up, internet top-up, games, inter-wilaya, tickets, streaming and a
foodbank donation — a super-app surface much wider than the public sites suggest. Second, **both ride apps
were rewritten from React Native to native Kotlin/Compose**, so the "cross-platform shop" phase is over for
the flagship clients. `[E]`

## What was actually verified

| Claim | Evidence |
|---|---|
| 8 published mobile binaries, one per role | Google Play developer listings + package IDs `[E]` |
| 6 consumer verticals + B2B + freight | Live hosts: `mobility-app`, `delivery`, `travel`, `cargo`, `business` `[E]` |
| Phone-OTP identity, same-origin Next.js auth | REA network capture: `POST /auth` + Firebase App Check `[E]` |
| Firebase project `yassir-f02d0`, reCAPTCHA Enterprise | REA capture from `mobility-app.yassir.com` `[E]` |
| A versioned public API already exists | `api.travel.yassir.com/api/v2/pub/*` `[E]` |
| Pre-production API called from production page | `preprod-api-oneapp.yassir.io` observed `[E]` |
| Gellix (Latin) + TheSansArab (Arabic) | Font requests in production `[E]` |
| Merchant tooling is the weak link | 3.3★ merchant app vs 4.6★ courier app `[E]` |
| Current apps expose ten consumer services | Live rider 4.19.1 home: food, rides, grocery, top-up, internet, games, inter-wilaya, tickets, streaming, foodbank `[E]` |
| Both ride apps are native Kotlin/Compose | 4.19.1 + 2.58.0 contain no React Native bundle; Compose/Hilt/Realm `[E]` |
| Non-production hosts ship in production clients | `wallet-api-{test,preprod,dev}`, `stg/qa.assistance`, `airtime-api-dev`, `food-preprod`, `events-stg`, `preprod-api-oneapp` `[E]` |

## The nine gaps that matter

| # | Gap | Why it costs money |
|---|---|---|
| 1 | Trust is invisible | Verification exists but is not shown; reviews are dominated by safety/price anxiety |
| 2 | No answer to fare negotiation | inDrive is winning the price-sensitive segment |
| 3 | No subscription/prepaid bundle | No retention lock-in, no float |
| 4 | Wallet is a payment instrument, not a product | No savings, credit, bill pay, QR acceptance |
| 5 | Travel stops at the ticket | No seats, baggage, insurance, price alerts, or airport transfer |
| 6 | Merchant tooling is thin | 3.3★, no bulk catalog, no staff roles, no self-serve ads |
| 7 | Business lacks policy/SSO/ERP | Blocks the banks and telcos already on the logo wall |
| 8 | **Arabic degrades in the details** | Observed in production: delivery ranges render reversed (`د 36 - 26`), a driver campaign sheet is English-only, balance shows `0.0 DA` — an Arabic-first brand loses credibility exactly where it claims advantage |
| 9 | **Production clients carry non-production hosts** | Nine dev/test/preprod hostnames across two released apps plus one web leak — an attack surface and a compliance question, fixable once in the shared SDK |

## The portfolio in one table

| Wave | Ships | Why now |
|---|---|---|
| **0–3 m** | Trust Rail, Address Graph, reliability patches | Cheapest, universal, fixes store-review damage |
| **3–9 m** | Yassir Pass, Merchant OS Lite, Fare Flex pilot | Retention + float + defence against inDrive |
| **9–18 m** | Wallet+, Travel Plus, Business Spend, Voice Yassir | Margin expansion, enterprise revenue |
| **18–36 m** | Commute, retail media, public API, cargo shipper | Platform economics |

## Design thesis

> In a market where the top complaints are "it didn't arrive", "nobody accepted" and "the price changed",
> **clarity is the feature**. Beauty is a by-product.

Concretely: magenta becomes a signal instead of a background; three ride tiers instead of six; price at
36px with tabular numerals; a verification ribbon on the driver card; every fee stated before commitment;
RTL and Arabic line-height treated as first-class; a ledger instead of a balance.

## What is in this package

- **Research:** company, market, every binary, every web host, auth and role model.
- **Reconstruction:** architecture, API surface, data model, state machines, flows — plus a machine-readable
  harness (`openapi.yaml`, `asyncapi.yaml`, `schema.sql`, `rbac.yaml`).
- **Strategy:** gap analysis with RICE, 10 MVPs with kill criteria, patch backlog, horizontal/vertical roadmaps.
- **Design:** Aurora system, contrast-audited tokens, before/after critique.
- **Proof:** an interactive, browser-verified prototype in `prototype/`.

## The three decisions that matter most

1. **Build the money platform, not more ride features.** The ledger is the asset; mobility is acquisition.
2. **Make trust visible.** It is the cheapest differentiator available and the one competitors cannot copy
   without doing the compliance work first.
3. **Sell to enterprises properly.** SSO, policy and invoicing turn existing logos into multi-year contracts.

## Honest limitations

No authenticated surface was inspected, no request or response bodies were retained, and no class was
decompiled. Two publicly mirrored APKs were read **statically** (bundle + driver source map), which is where
the mobile API root and endpoint inventory come from. The API contracts are a normalized reconstruction, not a
leaked specification. Yassir's internal admin, wallet limits and dispatch implementation remain inferred. See
`13-validation-and-limitations.md`.
