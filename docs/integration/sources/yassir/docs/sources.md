# Sources

> All URLs accessed **23 October 2026**. Evidence tags in the docs refer to what was directly observed
> (`[E]`) versus inferred (`[I]`) or proposed (`[P]`). Vendor market forecasts are directional.

## 1. Company & product (primary)

| Source | URL | Used for |
|---|---|---|
| Yassir — home | https://yassir.com/ | Positioning: rides, food, groceries, payments |
| Yassir — Algeria | https://yassir.com/fr/algeria/ | Service lines, Travel/Cargo/Business links, self-reported metrics |
| Yassir — About | https://yassir.com/about-us/ | Founding story, funding timeline, markets, values, customers |
| Yassir — Business | https://yassir.com/business/ | B2B fleet pitch, dashboard, budget control |
| Yassir Travel | https://travel.yassir.com/ | Flights/hotels, fare rules, payment rails, documented gaps (seats, baggage) |
| Yassir Delivery (web) | https://delivery.yassir.com/auth | Phone-OTP login, i18n, framework fingerprint |
| Yassir Mobility (web) | https://mobility-app.yassir.com/auth | Web booking shell, auth gate, fonts, Firebase App Check |
| Driver acquisition | https://chauffeur.yassir.com | Signup requirements (own car, ≥2-year licence), document upload |
| Carrier acquisition | https://cargo.yassir.com | Freight onboarding (`/ar/signup`) |
| Legacy delivery host | https://express.yassir.io | 301 → `delivery.yassir.com` |
| Legacy food app | https://food.yassir.io | nginx + Express-style ETag |
| Travel API (observed) | https://api.travel.yassir.com/api/v2/pub/* | Public, versioned, market-scoped endpoints |
| Config API (observed) | https://preprod-api-oneapp.yassir.io/api/configuration/countries/otp-enabled | Per-country OTP flag; preprod host called from production |

## 2. App store listings

| App | URL | Notes |
|---|---|---|
| Yassir — Ride, Eat & Shop | https://play.google.com/store/apps/details?id=com.yatechnologies.yassir_rider | 10M+ installs, 4.1★ (220K), 6 ride tiers, payments, support |
| Yassir Driver | https://play.google.com/store/apps/details?id=com.yatechnologies.yassir_driver | 1M+ installs, 4.4★, earnings, commission payment, analytics |
| Yassir Courier Partner | https://play.google.com/store/apps/details?id=com.yatechnologies.yassirfoodpartner | 4.6★ |
| Yassir Store for Merchants | https://play.google.com/store/apps/details?id=com.yatechnologies.yassirfoodrestaurant | 100K+ installs, 3.3★, order inbox |
| Yassir Cash Agent | https://play.google.com/store/apps/details?id=com.yatechnologies.fs.agent | Agent role binary |
| Yassir Express (legacy) | https://play.google.com/store/apps/details?id=com.yatechnologies.yassirfoodclient | 1M+ installs, superseded |
| Kool Delivery | https://play.google.com/store/apps/details?id=com.mohamedhadiji.kool | Acquired Tunisian app, original package retained |
| Yara | https://play.google.com/store/apps/details?id=com.yatech.yara | Published by YASSIR; purpose unverified |
| Apple App Store | https://apps.apple.com/us/app/yassir/id1239926325 | iOS distribution (fetch intermittently blocked) |

### Binary artifacts (static analysis, §9 of `02`)

| Artifact | Source | Identity |
|---|---|---|
| Rider 1.3.82 APK | Aptoide app API `ws75.aptoide.com/api/7/app/get/package_name=com.yatechnologies.yassir_rider` → `research/apk/rider-1.3.82.apk` | versionCode 4198551, 24,196,011 B, MD5 `8472b656ebfa93e3ff05254b791a7529` |
| Driver 1.3.11 APK | same endpoint, `…=com.yatechnologies.yassir_driver` → `research/apk/driver-1.3.11.apk` | versionCode 4197991, 27,300,240 B, MD5 `03926ed01f1eec416549273fc8b10542` |
| Mirror availability | `.rea/aptoide-search.json`, `.rea/mirror-probe.json` | Only rider and driver are served; Express, Courier, Merchant, Cash Agent, Kool and Yara return 404 on the app API (APKPure blocks automated access; Express is delisted from Play) |
| Extracted assets | `.rea/apk-extract/{rider,driver}/assets` | JS bundles + the driver's 15.5 MB source map; raw dumps are local-only |
| Derived facts | `.rea/apk-summary.json` (`scripts/analyze-apk.mjs`) | Module tree, routes, screens, i18n keys, API constants, hosts, socket rooms |
| **Current rider build 4.19.1** | `adb pull` from the owner's authorised device (HONOR PTP-AN10, Android 16) → `research/apk/rider-4.19.1-device/` (3 splits) | 420419002, `minSdk 24` → `targetSdk 36`, base 196,176,444 B MD5 `d48fcc4cea4e9e9eae60db7797ddf64e`, Play source stamp. Metadata: `.rea/device-build.json` |
| **Current driver build 2.58.0** | same device, same method → `research/apk/driver-2.58.0-device/` (3 splits) | 4211448, `minSdk 27` → `targetSdk 36`, base 118,203,587 B MD5 `a8892c28e29e70f2466b434644089927`, Play source stamp. Metadata: `.rea/device-build-driver.json` |

Both APKs are redistributed publicly by the mirror; they are the developers' own signed builds
(`CN=Assem Chelli, O=yatechnologies`). Nothing was executed and no class was decompiled.

## 3. Press, funding & market

| Source | URL | Used for |
|---|---|---|
| Fintech News Africa — Series B | https://fintechnews.africa/41284/fintech-algeria/algerian-super-app-yassir-raises-150-million-in-series-b-funding/ | US$150M Series B, ~US$193M total, North Africa's most valuable startup |
| Yassir newsroom — Series B | https://yassir.com/news/yassir-raises-150-million-in-series-b-funding-from-global-investors-for-on-demand-services-marketplace/ | Company announcement |
| WeeTracker — North Africa ride-hailing (Oct 2025) | https://weetracker.com/2025/10/15/10-ride-hailing-apps-competing-for-north-africas-riders/ | Competitive landscape, Yassir/iTAXI/Uber/Bolt/inDrive/Heetch/Yango/Swvl |
| Launch Base Africa — KooL acquisition | https://launchbaseafrica.com/2024/06/19/algerias-yassir-acquires-tunisian-delivery-startup-kool-fresh-off-150m-raise-and-flink-deal/ | KooL acquisition, June 2024 |
| DispathRisk — KooL acquisition | https://dispatchrisk.com/mobility-startup-yassir-acquires-meal-delivery-app-kool/ | Secondary confirmation |
| Fintech News Africa — Yassir tag | https://fintechnews.africa/tag/yassir/ | PSG partnership (2025), regional moves |
| Multiples — Yassir | https://multiples.vc/private-comps/yassir | 2021 valuation reference (US$185M) |
| Fortune Business Insights — ride-hailing | https://www.fortunebusinessinsights.com/ride-hailing-services-market-116621 | Global market size estimate (vendor) |
| Maximize Market Research — super apps | https://www.maximizemarketresearch.com/market-report/super-apps-market/280713/ | Super-app market estimate (vendor) |
| Craftpalm — super apps 2026 | https://www.craftpalm.com/en/blog/super-apps-2026 | Mini-programs, embedded finance trends |

## 4. Payments & market context

| Source | URL | Used for |
|---|---|---|
| Centeem — mobile payments in Algeria 2026 | https://www.centeem.com/en/blog/paiement-mobile-algerie-2026 | CIB/Edahabia, CCP, acceptance reality |
| Transfi — Algeria payment rails | https://www.transfi.com/blog/algerias-payment-rails-how-they-work---satim-e-payments-the-path-to-digital-banking | SATIM, bank integrations |
| AllBusiness Africa — last-mile 2026 | https://allbusiness.africa/insights/african-last-mile-delivery-ecommerce | Informal addresses, congestion, cash-on-delivery |

## 5. Engineering & tooling

| Source | URL | Used for |
|---|---|---|
| REA repository | https://github.com/morluto/rea | Tool used for runtime evidence; version 6.7.0 |
| REA browser scenario contract | `tools/rea/docs/browser-scenario-contract.md` | Capture configuration (`events: ["network"]`) |
| REA disclaimer | `tools/rea/DISCLAIMER.md` | Scope boundaries for lawful analysis |
| Next.js / Turbopack fingerprints | Observed chunks `/_next/static/chunks/turbopack-*.js` | Framework identification |
| Astro fingerprints | Observed `/_astro/*.webp`, `/_astro/page.*.js` | Marketing stack |
| Fastly edge headers | `x-served-by`, `x-cache`, `x-timer` on `yassir.com` | CDN identification |

## 6. Job postings (stack signals)

| Source | URL | Signal |
|---|---|---|
| Yassir — Senior Mobile iOS (Cairo) | https://www.linkedin.com/jobs/view/4288465394/ | React Native hiring |
| Yassir — Senior Mobile Android, Shared Services | https://androiddev.careers/senior-mobile-android-engineer-shared-services-at-yassir-1338 | Kotlin, KMP, Hilt, MVVM, Flutter |
| Yassir — Backend Engineer, Ad Serving | https://startup.jobs/backend-engineer-ad-serving-integrations-yassir-9829756 | Ad-serving platform being built |
| Yassir — Backend Developer, Strapi & CMS | https://startup.jobs/backend-developer-strapi-cms-yassir-3905093 | CMS stack |
| RemoteOK — Yassir | https://remoteok.com/company/yassir | Go backend roles |

## 7. Namespace collision (important)

| Source | URL | Note |
|---|---|---|
| `yassir.app` legal/privacy | https://yassir.app/legal/privacy | **Not** Yassir Inc.: references Austrian/EU jurisdiction and a +963 (Syria) contact. Do not conflate. |

## 8. What is deliberately not cited

- No leaked documents, private APIs, scraped personal data, or paywalled proprietary reports.
- No decompiled Java/Kotlin source. The APK pass read manifests, JS bundles and one shipped source map;
  class-level extraction was not performed.
- No third-party "Yassir clone" repositories were used as evidence about Yassir's internals.
