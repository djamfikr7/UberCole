# 02 · Product Surface & Binary Inventory

> Evidence tags: `[E]` observed · `[I]` inferred · `[P]` proposal.
> Method: public store metadata, anonymous HTTP fingerprinting, public page/bundle inspection, and **static**
> analysis of two publicly mirrored APKs (Oct 2026 — see §9).
> **Nothing was executed, no class was decompiled to Java, no traffic was decrypted, no credential was used.**

## 1. Mobile binaries — the authoritative list

All apps below are published under the Google Play developer **YASSIR** and share the `com.yatechnologies`
(or `com.yatech`) prefix — strong evidence of a single internal platform organization, `YA Technologies`. `[E]`

| # | App | Package ID | Installs | Rating (reviews) | Role served | Observed capability surface |
|---|---|---|---|---|---|---|
| 1 | **Yassir — Ride, Eat & Shop** | `com.yatechnologies.yassir_rider` | 10M+ | 4.1 (220K) | Rider / consumer | Live-observed **10 services** on the home screen: Food, Rides, Grocery, Mobile Top Up, Internet top-up, Games, Inter-wilaya, Tickets, Streaming, Donation Foodbank + Yassir Cash card (§1.2) |
| 2 | **Yassir Driver: Partner app** | `com.yatechnologies.yassir_driver` | 1M+ | 4.4 (37.4K) | Ride-hailing driver | Live-observed **2.58.0** home: Services (Yassir Cash, Inter-wilayas rides *New*, Mobile top-up *New*), Account (My vehicle, My profile), tabs Status · Rides · online toggle · Earnings · Balance (§1.3) |
| 3 | **Yassir Courier Partner** | `com.yatechnologies.yassirfoodpartner` | n/d | 4.6 | Delivery courier | Delivery task flow, pickup/drop-off, earnings |
| 4 | **Yassir Store for Merchants** | `com.yatechnologies.yassirfoodrestaurant` | 100K+ | 3.3 (252) | Restaurant / store operator | Order inbox with New / In progress / Ready / History, accept toggle, daily income |
| 5 | **Yassir Cash Agent** | `com.yatechnologies.fs.agent` | n/d | 4.1 | Financial-services agent | Cash-in / cash-out, float and customer KYC at agent point `[I]` for specifics |
| 6 | **Yassir Express (legacy)** | `com.yatechnologies.yassirfoodclient` | — | — | Legacy food client | **Delisted from Play** (404, verified in DZ and US zones); the package id still appears in job posts and older links |
| 7 | **Kool Delivery** | `com.mohamedhadiji.kool` | n/d | 3.3 | Tunisian food marketplace | Acquired June 2024; retained original package name |
| 8 | **Yara** | `com.yatech.yara` | n/d | 4.0 | Unverified | Published by YASSIR; purpose not publicly documented `[E]` (existence) / unverified (function) |

**Why this matters.** The binary portfolio *is* the authorization architecture: each app is a separate
client with a separate release train, session policy and permission set. A rider never holds driver
capabilities, and a merchant never holds courier capabilities. This is **role separation by packaging** —
cheap to operate, hard to accidentally escalate, but expensive to maintain (8 builds, 8 QA matrices). `[I]`

### 1.1 Artifacts analysed — identity, not inference `[E]`

Of the eight binaries, the mirror tested (Aptoide) served **two**: rider and driver. The other four packages
queried returned not-found, and APKPure/Uptodown were blocked by timeouts and a JS-gated download. Both
available APKs were fetched and read statically (see [`sources.md`](sources.md) §2):

| Artifact | Package | versionName / code | APK size | MD5 | minSdk → targetSdk | Signer DN |
|---|---|---|---|---|---|---|
| `rider-1.3.82.apk` | `com.yatechnologies.yassir_rider` | 1.3.82 / 4198551 | 24,196,011 B | `8472b656ebfa93e3ff05254b791a7529` | 16 → 29 | `CN=Assem Chelli, OU=com, O=yatechnologies, L=Algiers, ST=Algiers, C=dz` |
| `driver-1.3.11.apk` | `com.yatechnologies.yassir_driver` | 1.3.11 / 4197991 | 27,300,240 B | `03926ed01f1eec416549273fc8b10542` | 16 → 29 | same certificate |
| `rider-4.19.1-device/` — **current build**, pulled from an authorised device (3 splits) | `com.yatechnologies.yassir_rider` | **4.19.1** / 420419002 | base 196,176,444 B + arm64 29,554,160 B + xxxhdpi 5,742,634 B | `d48fcc4cea4e9e9eae60db7797ddf64e` (base) | **24 → 36** | same DN + **Google Play source stamp** |
| `driver-2.58.0-device/` — **current build**, pulled from the same device (3 splits) | `com.yatechnologies.yassir_driver` | **2.58.0** / 4211448 | base 118,203,587 B + arm64 26,002,891 B + xxxhdpi 3,882,322 B | `a8892c28e29e70f2466b434644089927` (base) | **27 → 36** | same DN + **Google Play source stamp** |

Same signing certificate on both apps `[E]` — one publisher identity across the ride binaries, so sideloaded
installs share a trust root. Both ship **arm64-v8a only** (no 32-bit ABI) with launch activity
`…MainActivity`, labels `YASSIR` (rider) and `YASSIR Chauffeur` (driver).

| Structural fact | Rider 1.3.82 | Driver 1.3.11 |
|---|---|---|
| `index.android.bundle` | 6,339,477 B | 5,666,856 B |
| React Native source map shipped | **no** (minified bundle only) | **yes** — 15,489,277 B |
| Recoverable JS source | — | 2,368 of 5,046 sources carry `sourcesContent`; 298 `app/` files |
| Runtime permissions | 37 | 34 |

The permission sets of the **1.3.x builds** are worth reading as a product statement. The **driver** app declares
`ACCESS_BACKGROUND_LOCATION`, `FOREGROUND_SERVICE`, `READ_PHONE_STATE`, `SYSTEM_ALERT_WINDOW` and
`USE_FINGERPRINT` (duty tracking + device binding). The **rider** app declares `READ_CONTACTS` /
`WRITE_CONTACTS` and `WRITE_EXTERNAL_STORAGE` — a contact-import surface (invite/referral). Notably **neither 1.3.x
app declares `CAMERA`, `RECORD_AUDIO`, `READ_SMS` or `CALL_PHONE`**: in those builds there is no photo/e-POD path, OTP
entry is manual, and calls go through a dialer intent. `[E]`

**The current rider build inverts that.** 4.19.1 declares **39 permissions**, adding `CAMERA`, `RECORD_AUDIO`,
`CALL_PHONE`, `BLUETOOTH_CONNECT`, `POST_NOTIFICATIONS`, `ACCESS_BACKGROUND_LOCATION` and the camera/microphone/
phone-call/`SPECIAL_USE` foreground-service types — consistent with the barcode, LiveKit calling and live-trip
features found in its dex (`02` §1.2).

**The current driver build moved the same way.** 2.58.0 declares **36 permissions**, now including `CAMERA`,
`CALL_PHONE`, `READ_CONTACTS`, `READ_PHONE_NUMBERS`, `ACCESS_BACKGROUND_LOCATION`, `FOREGROUND_SERVICE_LOCATION`
and `POST_NOTIFICATIONS` — the e-POD/scan surfaces that its 1.3.11 manifest explicitly did **not** request.

**Vintage caveat, now resolved for the rider app.** The mirrored builds are **2019–2021 vintage** and are no longer
representative on their own: on 2026-10-23 the current rider build (**4.19.1**, `minSdk 24`, `targetSdk 36`) was pulled
from an authorised device via `adb`. The two generations are different products internally — see §1.2. The driver
build in hand is still 1.3.11.

Per-binary detail (components, exported surface, SDK inventory, localisation drift, unknowns): the
**[driver dossier](dossiers/com.yatechnologies.yassir_driver.md)** and the **[rider dossier](dossiers/com.yatechnologies.yassir_rider.md)**.

Coverage boundary: **two of eight binaries are analysed**; the other six are metadata-only. Which ones, why, and what
would close each gap: [`16-binary-coverage.md`](16-binary-coverage.md).

### 1.2 Two client generations — and the current one is **native**

The rider app was rewritten. The mirrored 1.3.x build is React Native; the current 4.19.1 build contains **no React
Native at all**. `[E]`

| Signal | 1.3.82 (mirrored, 2019–2021) | 4.19.1 (device pull, 2026-10-23) |
|---|---|---|
| `assets/index.android.bundle` | present (6.3 MB) | **absent** (0 hits) |
| `libreactnativejni` / `libhermes` / `libjscexecutor` | present | **absent** |
| Code containers | RN JS bundle | **15 `classes*.dex`**, 44,052 `com/yassir` symbol hits |
| UI toolkit | React Native views | **Jetpack Compose** (34,897 `androidx/compose` refs) |
| DI / state | Redux + redux-persist | **Hilt/Dagger** (257), kotlinx-coroutines (2,965), **Realm** (694) |
| Calls / chat | socket.io status rooms | **LiveKit WebRTC** (3,720) + a `phoenix` chat stack (`/api/phoenix/*` classes) |
| Observability | Sentry + Crashlytics | **Datadog** (5,783) + Crashlytics |
| Native extras | maps, push | **ML Kit barcode** (222), PairIP anti-tamper, root/tool checks, 14 native libs |
| Deep links | 1 scheme: `yassir://app` | **29 hosts**: `yassirone`, `yassir.food`, `yassirexpress`, `yassirloyalty`, **`yassir-staging`**, `stripe*`, App Links incl. `yassir.go.link` / **`yassir-preprod` & `yassir-staging` Dynamic Links** |
| SDK range | 16 → 29 | **24 → 36** (Android 16), Play source stamp |
| Surface | 6 ride tiers + Express/Market | **10 services** incl. Mobile/Internet top-up, Games, Inter-wilaya, Tickets, Streaming, Foodbank (§ observed below) |

**Observed surface (device, signed in, 2026-10-23)** `[E]` — home: Yassir Cash card, service grid
(Food · Rides · Grocery · Mobile Top Up · Donation Foodbank · Internet top-up · Games · Inter-wilaya · Tickets ·
Streaming), "Popular near you" store carousel, bottom tabs Home · Promos · Activities · Profile. Rides entry shows
pickup, destination field, **"Change rider"** (book for someone else) and a **schedule** icon.

| Home (address cropped) | Rides entry |
|---|---|
| ![Rider home](../research/assets/rider-device-home.png) | ![Rider rides](../research/assets/rider-device-rides.png) |

Privacy: screenshots were taken on the owner's device with permission, cropped to remove the status bar and
street-level address, and the raw frames stay local under `.rea/device/`. UI text is captured by
[`scripts/probe-device.sh`](../scripts/probe-device.sh) with address-like strings redacted.

**What this means for the rest of the package.** Every React-Native-specific finding (Redux reducers, route tables,
`app/utils/api.js`, the socket namespaces) describes **1.3.x only**. It must not be read as the current app's
internals. The API root and host family still hold, and the current build adds hosts of its own (see
[`05`](05-domain-model-and-apis.md) §2.0).

**Localisation, observed** `[E]` (per-app locale forced to `ar`, then reverted): 22 of 28 labelled nodes on the home
screen are Arabic and the layout mirrors correctly — service grid, cash-card arrow and bottom tabs all flip. Two
defects: delivery windows render **reversed** ("26 - 36 min" becomes `د 36 - 26`) and the "Popular near you" hero
stays English. Arabic labels: `مطاعم` · `تنقلات` · `قضيان` · `تعبئة الرصيد` · `شحن رصيد الإنترنت` · `ألعاب` ·
`بين الولايات` · `تذاكر` · `تبرع`.

![Rider home in Arabic](../research/assets/rider-device-home-ar.png)

### 1.3 The driver app was rewritten too

Same story, one release train behind: **2.58.0** is native, and the mirrored 1.3.11 build is the only RN driver binary
we ever had. `[E]`

| Signal | Driver 1.3.11 (mirrored) | Driver 2.58.0 (device pull, 2026-10-23) |
|---|---|---|
| RN bundle / Hermes | present (source map shipped) | **absent** (0 hits) |
| Code containers | RN bundle + 6 native modules | **9 `classes*.dex`**, 104 components, **16 own `com.yassir.*`** |
| UI toolkit | React Native views | **Jetpack Compose** (23,812 refs) |
| Stack | Redux, native sockets, GeoTrackingModule | Hilt (250), Coroutines (1,635), **Realm** (778), Retrofit/Moshi/Coil, **Datadog** (4,011) |
| Calls | — | **no LiveKit** (driver app does not do in-app calls) |
| Permissions | 34, no camera/contacts/call | **36**, adding `CAMERA`, `CALL_PHONE`, `READ_CONTACTS`, background location + `FOREGROUND_SERVICE_LOCATION` |
| Deep links | none | only Stripe/OAuth redirect schemes + `http(s)` (no user-facing scheme) |
| SDK range | 16 → 29 | **27 → 36** |

**Observed surface (device, signed in, 2026-10-23)** `[E]` — `HomeActivity`: profile card (name/phone/vehicle omitted
from this package), **Services** (Yassir Cash · Inter-wilayas rides *New* · Mobile top-up *New*), **Account**
(My vehicle · My profile), bottom bar **Status · Rides · online toggle · Earnings · Balance**, and a prompt to add a
profile photo.

![Driver home — services and account only](../research/assets/driver-device-services.png)

The screenshot is cropped to that section: the full frame contains the driver's real name, phone number and vehicle,
so it stays local and is not reproduced anywhere in this package.

**Localisation, observed** `[E]` (same `ar` pass): the first-run **campaign sheet is English-only** — "Check your
balance overview", the body copy and both buttons — while its artwork is Arabic; the balance chip renders **`0.0 DA`**
instead of a localised `دج`. Map labels are Google data, not app copy.

### Naming discipline problem

`Yassir Express` is simultaneously (a) the food-delivery *service line* inside the super app and (b) a
standalone *legacy binary*. `express.yassir.io` now 301-redirects to `delivery.yassir.com`. `[E]` This is a
real brand-debt issue: "Express" means food, delivery-as-a-service, and a deprecated app at once. `[P]`
Rename the service line, keep one canonical host.

### Release cadence & modernization

| Signal | Value | Implication |
|---|---|---|
| Rider listing "Updated" | 21 Oct 2026 | Weekly-to-biweekly cadence `[E]` |
| Rider version observed on mirror | 4.18.2, 6 Oct 2026 | High version velocity (≈18 major/minor in a year) `[E]` |
| Driver listing "Updated" | 11 Oct 2026 | Parallel train, not shared release `[E]` |
| Merchant listing "Updated" | 15 Oct 2026 | Parallel train `[E]` |
| Store "What's new" copy | Generic "bug fixes and improvements" | A driver review explicitly complains about this — release notes are a trust surface `[E]` |

## 2. Client platform hypothesis

| Layer | Assessment | Confidence |
|---|---|---|
| Rider/driver apps, **mirrored 1.3.x builds** | **React Native**, confirmed from the bundles: Redux + `redux-persist`, `react-navigation` (v4-era stack/drawer/tabs packages alongside `@react-navigation/core`), `axios`, `socket.io-client`, `@sentry/react-native`, `react-native-firebase`, `react-native-maps`, `libphonenumber-js` | High `[E]` |
| Rider app, **current 4.19.1** | **Native Kotlin**: Jetpack Compose, Hilt, Coroutines, Realm, Retrofit/OkHttp/Moshi, Coil, LiveKit, Datadog, ML Kit — **no RN bundle, no Hermes, no JNI bridge** | High `[E]` |
| Driver app, **current 2.58.0** | **Native Kotlin**: Compose, Hilt, Realm, Retrofit/Moshi/Coil, Datadog — no RN bundle, no LiveKit | High `[E]` |
| Navigation model | Per-app `app/config/routes.js` + `app/config/screens.js` registries (58 route identifiers, 36 screen constants in the driver app) — file-based per app, not a shared router | High `[E]` |
| State model | 14 Redux reducers in the driver app (`user`, `auth`, `trip`, `mainControls`, `connection`, `tripHistory`, `pushNotifications`, `paymentsHistory`, `driverLead`, `assistance`, `countries`, `resources`, `driverSafety`) | High `[E]` |
| Design system | **Per-app** `app/config/styles.js` + `app/config/colors.js`; no shared design-system package appears in the dependency graph | Medium `[E]` |
| Android shared services | **Kotlin, Kotlin Multiplatform, Hilt, MVVM, JUnit, Flutter** appear in Yassir Android job requirements | High `[E]` |
| iOS | Native Swift engineers hired alongside RN; **not observable here — no IPA was obtained or analysed**, so every mobile statement in this package is Android-only | Medium `[E]` |
| App size strategy | Rider 24.2 MB, driver 27.3 MB as mirrored; super app materially larger on Play | `[E]` |

The mixed stack is consistent with a company that **started cross-platform and is progressively native-ing
the performance-critical paths** (maps, background location, payments). `[I]` That is the correct call for
low-end Android, and it is exactly where the redesign's performance budget matters.

## 3. Web & portal inventory (observed, Oct 2026)

| Host | Purpose | Auth behaviour | Framework / infra fingerprint |
|---|---|---|---|
| `yassir.com` | Marketing, country landings, careers | Public | **Astro** (`/_astro/*.webp`), **Fastly** edge (`x-served-by: cache-mrs…`, `x-cache`, `x-timer`), geo variation on `x-country-code` |
| `yassir.com/business/` | B2B fleet pitch + dashboard entry | Public pitch / gated dashboard | Same Astro marketing shell |
| `mobility-app.yassir.com` | **Web ride booking (PWA-class)** | `307 → /auth` | **Next.js + Turbopack** (`/_next/static/chunks/turbopack-…`), Google front end |
| `delivery.yassir.com` | Food + grocery web ordering, auth | `/auth`, phone OTP | **Next.js App Router** (`x-middleware-rewrite`, `RSC` vary), Google Cloud |
| `travel.yassir.com` | Flights + hotels OTA | Public search, gated booking | Server-rendered (91 KB HTML), `Google Frontend`, DZD pricing |
| `chauffeur.yassir.com` | Driver acquisition & document upload | Public signup, Arabic default | **Next.js** (`/_next/image`), redirects `/` → `/ar/signup` |
| `cargo.yassir.com` | Freight carrier acquisition | Public signup | **Next.js**, `/ar/signup` |
| `express.yassir.io` | Legacy delivery host | `301 → delivery.yassir.com` | **nginx 1.30.4** |
| `food.yassir.io` | Legacy Express web app | Public | nginx + Express-style weak ETag (`W/"3246-…"`), CORS with credentials |
| `api.travel.yassir.com` | **Public Travel API v2** | Public (`/pub/`) | `/api/v2/pub/market/resolve?lang=`, `/api/v2/pub/content/home?scope=DZ` `[E]` |
| `cdn.travel.yassir.com` | Travel asset CDN | Public | Dedicated CDN host `[E]` |
| `preprod-api-oneapp.yassir.io` | "One app" config API (pre-production) | Public | Called from the production delivery page: `/api/configuration/countries/otp-enabled` `[E]` |
| `one-user.yassir.io` | **Identity service** — token refresh, profile, authenticate | Bearer-token calls from the mobility bundle | `/api/auth/tokens/refresh`, `/api/auth/one-user/{profile,authenticate}` `[E]` |
| `delivery.yassir.com/auth` | Unified consumer login | Phone + OTP | en/fr/ar hreflang, `NEXT_LOCALE` cookie |

### Login UX actually served `[E]`

> "Please enter your phone number. We'll send you a verification code to verify your identity."
> — `delivery.yassir.com/auth`

This confirms **phone-number-first identity with OTP**, shared across consumer web surfaces `[E]`, and is the
anchor for the auth/RBAC reconstruction in `03`. REA's network capture shows the form actually posts to the
**same origin** (`POST https://mobility-app.yassir.com/auth`, twice — a server action plus a follow-up), with
**Firebase App Check** completing an `exchangeRecaptchaEnterprise` call beforehand. There is no separate
`api.` gateway in the browser's auth **request** path `[E]` — but once a session exists the bundle calls
`one-user.yassir.io/api/auth/*` directly (§3 host table), so identity is a service behind the BFF, not part of it.
See `14-rea-evidence.md` §4.1 and §4.9.

### Interesting: the web is not an afterthought

Yassir runs **four distinct Next.js applications** (mobility, delivery, chauffeur, cargo) plus a server-rendered
OTA and an Astro marketing site. That is a real web platform, not a link-in-bio. It also means:

- Session/cookie policy must be consistent across `*.yassir.com` and `*.yassir.io`. `[I]`
- The `.io` ↔ `.com` split (delivery vs. consumer) is historical, and creates cookie/CORS complexity — the
  `food.yassir.io` CORS-with-credentials header is evidence of cross-origin session sharing. `[E]`
- `[P]` Consolidate to one registrable domain per market with a shared auth subdomain, or move to a
  token-based BFF per channel and drop cross-site cookies entirely.

## 4. Infrastructure fingerprint

| Observation | Evidence | Inference |
|---|---|---|
| Google Cloud hosting | `via: 1.1 google`, `server: Google Frontend` on app + travel hosts | GKE / Cloud Run behind Google Cloud LB `[I]` |
| Fastly at marketing edge | `x-served-by: cache-mrs1530037-MRS`, `x-cache: HIT`, `x-timer`, `vary: x-country-code` | Geo-aware edge caching for country/currency variants `[E]` |
| HSTS everywhere | `strict-transport-security: max-age=63072000; includeSubDomains; preload` on delivery | Mature security baseline `[E]` |
| Strict CSP on delivery | `default-src 'self'`, `object-src 'none'`, explicit allow-list | Security-conscious team; CSP is maintained, not boilerplate `[E]` |
| Stripe in CSP | `frame-src https://*.stripe.com`, `connect-src … stripe.com` | International card acquiring / payment element `[E]` |
| LaunchDarkly in CSP | `*.launchdarkly.com` | Feature flags in production, i.e. progressive delivery `[E]` |
| Sentry in CSP | `*.sentry.io` | Client error monitoring `[E]` |
| Microsoft Clarity in CSP | `clarity.ms`, `cdn.clarity.ms` | Session replay / heatmaps on **web** `[E]` |
| GTM | `googletagmanager.com` | Tag management, marketing analytics `[E]` |
| ipify / myip / ipapi / ip.sb / geojs.io | `connect-src` allow-list plus a `get.geojs.io/v1/ip/geo.json` call in the mobility bundle | Client-side geo/IP resolution for currency, market routing, fraud `[E]` |
| Adjust | Marketing CTA `app.adjust.com/1k43r3a0` | Mobile attribution + deep-link routing `[E]` |
| Firebase App Check | `content-firebaseappcheck.googleapis.com/…projects/yassir-f02d0…:exchangeRecaptchaEnt…` | **Attestation before OTP**; project `yassir-f02d0` `[E]` |
| reCAPTCHA Enterprise | `www.google.com/recaptcha/enterprise/*` | Bot defence provider behind App Check `[E]` |
| GA4 | `G-J7N5Q44G02` (mobility), `G-L9PJJ1X0RE` (travel), `G-9X6X6BXZ4G` (marketing) | Separate property per surface `[E]` |
| Meta Pixel / Bing UET | `connect.facebook.net`, `c.bing.com` | Paid acquisition measurement `[E]` |
| Fonts | `Gellix_*` (Latin), `TheSansArab_*` (Arabic) | Real dual-script type system `[E]` |
| SATIM / CIB / Edahabia | Travel FAQ: "carte CIB ou Edahabia… page de paiement sécurisée de votre banque" | Domestic 3DS redirect; **card data never touches Yassir** `[E]` |
| i18n | `hreflang` en/fr/ar + `NEXT_LOCALE` + `/ar/signup` defaults | Arabic-first in acquisition, French-first in some markets `[E]` |

> **How these were observed.** Response-header **values** (HSTS, CSP, `x-served-by`, `x-cache`) come from live
> `curl -I` checks, not from the archived captures — the REA scenario envelopes retain header **names** only. Re-run
> `curl -sI <url>` before quoting a value; see [`evidence-index.md`](evidence-index.md) §3.

### PCI posture (worth calling out)

Travel's FAQ states card details are entered **on the bank's secure page** and that Yassir neither sees nor
stores the PAN. `[E]` That is a deliberate **SAQ-A / redirect** posture — the cheapest compliant path in a
market where domestic acquiring is bank-mediated. It also means the wallet, not the card, must carry
retry/refund UX. `[P]` Keep it.

## 5. Dependency & capability map

```
                         ┌──────────────────────────────┐
   Rider app (RN) ───────┤                              │
   Driver app (RN) ──────┤        Edge / BFF layer      │──► Identity & OTP
   Courier app ──────────┤  Next.js BFFs (4 apps)       │──► Ride / Dispatch
   Merchant app ─────────┤  Fastly (marketing, geo)     │──► Food / Market catalog
   Cash Agent app ───────┤  Google Cloud LB             │──► Orders & Delivery
   Web (mobility/delivery/travel/chauffeur/cargo)       │──► Wallet & Ledger
                         └──────────────────────────────┘──► Travel supplier (PNR)
                                    │                     ──► Cargo jobs
                                    ▼
        Stripe (intl cards) · SATIM/CIB/Edahabia (domestic) · Adjust (attribution)
        Sentry (errors) · LaunchDarkly (flags) · Clarity/GTM (analytics) · Maps (provider unverified)
```

`[I]` The supplier shape for Travel (PNR issuance, ticketing, refunds, multi-city, fare rules) is consistent
with a **Duffel-class flight API** rather than direct airline integration — the FAQ's language ("PNR",
"ticket numbers", "fare conditions shown before booking", "our team processes the request with the airline")
describes an aggregator workflow. This is a hypothesis to validate, not a fact.

## 6. Localization & distribution

| Dimension | Observation |
|---|---|
| Languages | Arabic (default on chauffeur/cargo), French, English; `hreflang` triple on web `[E]` |
| Translation payload | Driver build ships flat JSON key/value bundles (`localization/{en,fr,ar}.json`): **448 / 452 / 446 keys**. The rider build has no source map to count keys, but its bundle carries **8,762 escaped Arabic characters** (`\u06xx`) — a hand-maintained string table either way `[E]` |
| Currency | DZD displayed on Travel; local currency promise in marketing `[E]` |
| Country routing | `vary: x-country-code` + `x-fh-requested-host` on marketing edge `[E]` |
| Deep links | Adjust short links on marketing CTAs `[E]` |
| Support | In-app chat, email, phone; Zendesk help center (`yassir1251.zendesk.com`) `[E]` |
| Ratings drift | Merchant app 3.3 vs courier 4.6 — **the merchant tool is the weak link** `[E]` |

## 7. Surfaces that do **not** appear to exist

Absence is evidence too. As of Oct 2026, no public trace was found of:

1. **Public developer platform** — Travel exposes `/api/v2/pub/*` `[E]`, but there is no documented partner
   program: no developer portal, no API keys, no webhooks, no sandbox.
2. **Shipper-facing cargo product** — only carrier signup.
3. **Mini-app / third-party ecosystem** inside the super app.
4. **Web driver portal** — driver tooling appears app-only; web is acquisition-only.
5. **Consumer web account center** — wallet, history and profile appear app-bound.
6. **Accessibility statement / WCAG conformance claim**.
7. **Public safety report / transparency report**.
8. **Status page / incident history** — notable given "couldn't reach our servers" reviews.

Each absence maps directly to a proposal in `10-enhancement-strategy.md`.

## 8. Namespace collision warning

`yassir.app` is **not** Yassir Inc. Its privacy policy references Austrian/EU jurisdiction and a +963 (Syria)
WhatsApp contact, and its legal pages describe a different delivery business. `[E]` Any brand monitoring,
typosquat defense or SEO work must treat `yassir.app` as a **separate entity**; do not conflate the two in
research, analytics or due diligence.

## 9. Binary analysis actually performed (Oct 2026)

Boundary kept: the two mirrored APKs were **downloaded, unzipped and read**. No code was executed, no class was
decompiled to Java, no Frida/instrumentation was used, no authenticated endpoint was called, and no key or
token is reproduced anywhere in this package. Method and commands: [`14-rea-evidence.md`](14-rea-evidence.md) §6;
numbers come from [`scripts/analyze-apk.mjs`](../scripts/analyze-apk.mjs) → `.rea/apk-summary.json`, plus
`aapt dump badging` and `apksigner verify --print-certs`.

The open questions from the earlier revision of this section now have answers:

| Question | Answer | Grade |
|---|---|---|
| Location/realtime: MQTT, WebSocket or polling? | **Socket.IO over HTTPS**, namespaced per concern: `/workers/trips/status`, `/workers/trips/assign`, `/workers/drivers/status` (driver) and `/workers/drivers/locations` (rider), with client-joined rooms and HTTP polling as fallback | `[E]` |
| Dispatch push: FCM data message or pull? | FCM is wired (`com.google.android.c2dm.permission.RECEIVE`, `react-native-firebase`) **and** a socket room joins per driver; offers likely arrive on both paths, with FCM for cold start | `[E]` infra / `[I]` routing |
| Pricing server-side or client-side? | Server: a dedicated estimate endpoint exists (`/b2c/rider/services/v3/estimate`); no fare table was found in the bundle | `[E]` endpoint / `[I]` computation |
| Wallet limits client- or server-side? | Client shows payment methods and card CRUD but the lock/limit calls are server endpoints (`/epay/payment/pm/lock`, `/epay/payment/check`) | `[E]` endpoints |
| Shared design system across apps? | **No** — each app carries its own `app/config/styles.js` and `colors.js` | `[E]` |
| Which map SDK? | `react-native-maps` (Google/Apple native backends); tile provider and API key are native-side, not in the JS bundle | `[E]` lib / `[I]` provider |

### Configuration observations worth an owner's review

1. **One mobile API root, versioned twice.** `axios.defaults.baseURL = https://api.yassir.io/public/api/v1`, with
   per-vertical groups inside it (`/b2c/rider/…`, `/b2c/driver/…`, `/pub/b2c/…`, `/epay/…`, `/trips/…`). The `/pub/`
   prefix marks the unauthenticated subset — the same convention as Travel's `/api/v2/pub/*`. `[E]` Full inventory:
   [`05-domain-model-and-apis.md`](05-domain-model-and-apis.md) §2.0.
2. **Auth header carries the raw token.** `axios.defaults.headers.Authorization = credentials.password` where the
   value comes straight from the Keychain (`react-native-keychain`), i.e. **no `Bearer` scheme prefix**. `[E]` The
   reconstruction keeps `Bearer` as a proposal, not a description.
3. **A staging events host is baked into a production build.** The rider bundle pins
   `SOCKET_FIDELITY_PLAN='https://events-stg.yassir.io/fidelity/plan/change'` while `ENV = ENV_PRODUCTION`. This is
   the mobile twin of the `preprod-api-oneapp` finding on web (§3) — same class of config leak, same fix: build-time
   environment validation. `[E]`
4. **Background location is declared, not requested at runtime only** — `ACCESS_BACKGROUND_LOCATION` is in the
   manifest, which on Android 10+ requires a separate user flow and is a Play policy surface. `[E]`

### What an authorized deep-dive would still add

| Question | Method | Why it matters |
|---|---|---|
| Which native modules implement maps/location/payments? | JADX on `com.yatechnologies.*` native classes | Tells whether the RN core is being replaced module-by-module |
| Are wallet limits enforced server-side only? | Instrumented replay against a sandbox | Fraud surface |
| Does the release train differ from the mirrored builds? | Obtain current Play APK under authorization | The mirrored artifacts are 2019–2021 vintage (§1.1) |
| Is there a shared design-system package across apps? | Compare resources/strings across all eight binaries | Cost of the 8-binary portfolio |

`[P]` These remaining questions require **written authorization** from the rights holder. The static pass above
stops at the public boundary and publishes no secret material.
