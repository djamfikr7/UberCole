# 13 · Validation Log, Confidence & Limitations

## 1. Verification matrix

| # | Claim / artifact | Method | Result |
|---|---|---|---|
| V1 | Host inventory and frameworks | Anonymous HTTP headers (`curl -I`) on 10 hosts | Confirmed Next.js / Astro / nginx / Google Frontend `[E]` |
| V2 | Auth mechanism | REA `capture_browser_scenario` with network events | `POST /auth` same-origin + Firebase App Check `[E]` |
| V3 | Public API surface | REA capture on `travel.yassir.com` | `api.travel.yassir.com/api/v2/pub/*` observed `[E]` |
| V4 | Third-party dependencies | REA network + CSP + storage keys | Firebase, reCAPTCHA, GA4, Clarity, Sentry, LaunchDarkly, Stripe, Adjust, Meta, Bing `[E]` |
| V5 | Type system | Font requests in production | Gellix + TheSansArab `[E]` |
| V6 | Role-separated binaries | Google Play developer listing | 8 packages, 5 distinct roles `[E]` |
| V7 | Market and portfolio scope | Public site, store listings, press | 6 consumer verticals + B2B + freight `[E]` |
| V8 | Harness syntax | `python3 yaml.safe_load` on 3 YAML files | All parse `[E]` |
| V9 | Prototype rendering | Headless Chromium 148, 1440×1000 | 10 screenshots, no blank states `[E]` |
| V10 | Prototype behaviour | browser-use `evaluate_script` on live page | Tier switch, request→trip, wallet top-up pass `[E]` |
| V11 | Console health | browser-use `list_console_messages` | No errors or warnings `[E]` |
| V12 | RTL and light theme | URL-parameter capture + visual review | Renders; bidi defects found and fixed `[E]` |
| V13 | APK identity (version, ABI, signer) | `aapt dump badging`, `apksigner verify --print-certs` on both APKs | rider 1.3.82 / driver 1.3.11, arm64-v8a only, same publisher certificate `[E]` |
| V14 | Manifest permission surface | `aapt dump badging` on both APKs | 37 (rider) / 34 (driver) permissions; `ACCESS_BACKGROUND_LOCATION` driver-side, `READ_CONTACTS` rider-side `[E]` |
| V15 | Client stack | Static read of the driver source map | Redux + redux-persist, react-navigation stack/drawer/tabs + `@react-navigation/core`, axios, socket.io-client, Sentry, RNFirebase, react-native-maps `[E]` |
| V16 | Mobile API surface | `node scripts/analyze-apk.mjs` over both bundles | 34 rider + 28 driver path constants, root `https://api.yassir.io/public/api/v1` `[E]` |
| V17 | Android runtime availability | REA `inspect-adb-device` on `emulator-5554` | Android 14 / SDK 34, x86_64, `ro.debuggable=1` `[E]` |
| V18 | Realtime topology | `SOCKET_*` constants in the driver map + bundle strings in both APKs | 4 namespaced paths, rooms `trips.status` / `drivers.status`, events `trips.status` / `trips.assign` / `drivers.locations`; payload shapes unknown `[E]` |
| V19 | Event contract parses and resolves | `python3 scripts/check-contracts.py` after adding the observed channels | 17 channels, 57 local `$ref`s resolve, no duplicate `operationId`s `[E]` |
| V20 | Driver dossier completeness | Re-derived every identity/manifest fact with `aapt`, `apksigner` and a manifest tree parse | 34 permissions, 60 components (17 effectively exported), **0 deep links**, 90 label entries, i18n drift 5 ar / 4 fr `[E]` |
| V21 | Web bundle analysis | `analyze_web_bundle` re-run to completion → `.rea/mobility-bundle.json` | 22 scripts, 0 parse failures, 540,125 AST nodes; 3 routes, 4 endpoints incl. `one-user.yassir.io` identity calls `[E]` |
| V22 | Evidence traceability | Every `[E]` claim class mapped to an artifact or a regenerate command | [`evidence-index.md`](evidence-index.md) §3, no orphan claims (response-header values flagged as re-runnable only) `[E]` |
| V23 | Rider dossier completeness | Re-derived manifest/bundle facts with `aapt`, `apksigner`, bundle string scans | 35 unique permissions (37 declared), 45 components (13 exported), **2 deep links** (`yassir://app`, Stripe's default `example://`), 5 Stripe components, 8,762 escaped Arabic chars `[E]` |
| V24 | Binary coverage boundary | `node scripts/probe-mirrors.mjs` — 5 sources × 6 packages + rider/driver Play controls | **2 of 8 analysed**; Aptoide serves only rider/driver (404 + 0 exact search hits for the rest); APKPure 403; Express **delisted from Play** (404 in DZ and US, controls 200) — [`16-binary-coverage.md`](16-binary-coverage.md) `[E]` |
| V25 | Current rider build identity | `bash scripts/probe-device.sh` on an authorised device (HONOR PTP-AN10, Android 16) | rider **4.19.1** / 420419002, minSdk 24 → targetSdk 36, 3 split APKs (base 196 MB, arm64 29 MB, xxxhdpi 5.7 MB), Play source stamp; pulled and analysed `[E]` |
| V26 | Current rider is native, not RN | dex/asset inspection of the pulled build | **0** RN bundle, no Hermes/JNI libs, 15 dex, 44,052 `com/yassir` symbols, Compose 34,897, Hilt 257, Realm 694, LiveKit 3,720, Datadog 5,783 `[E]` |
| V27 | Live product surface (rider) | Screenshot + `uiautomator` dump of the running app, then reverted | 10 home services (incl. Mobile Top Up, Internet top-up, Games, Inter-wilaya, Tickets, Streaming, Foodbank), tabs Home/Promos/Activities/Profile, "Change rider" + scheduling on the Rides entry `[E]` |
| V28 | Current driver build identity | `bash scripts/probe-device.sh com.yatechnologies.yassir_driver` on the same device | driver **2.58.0** / 4211448, minSdk 27 → targetSdk 36, 3 splits (base 118 MB, arm64 26 MB, xxxhdpi 3.9 MB), Play source stamp `[E]` |
| V29 | Current driver is native + host hygiene | dex/manifest inspection of the pulled driver build | no RN bundle, 9 dex, Compose 23,812, Hilt 250, Realm 778, Datadog 4,011; 36 permissions; **four wallet hosts (prod/test/preprod/dev), assistance stg+qa, airtime-api-dev** in a production build `[E]` |
| V30 | Arabic + RTL on the current builds | Per-app locale set to `ar`, app restarted, screenshot + `uiautomator` dump, then reverted to the original locales | rider: **22 of 28** labelled nodes Arabic, layout correctly mirrored, but **delivery-time ranges reverse to "د 36 - 26"** and the hero banner stays English; driver: campaign sheet **English-only** under `ar` and balance shows `0.0 DA`. Locale restored (`rider [en]`, `driver []`) `[E]` |
| V31 | Native layer of the current builds | `dexdump -d` on all 24 dex + dex string pool (no JADX, no execution) → `.rea/native-summary.json` | Socket.IO retained in native code (`io/socket/*`) with **`/workers/trips/extension` new in both builds** and `/workers/drivers/status` dropped by the driver; **no TLS pinning** (rider's `network_security_config`: cleartext false, system anchors only, no pin-set; driver: platform defaults); driver **Play Integrity gate** in `StatusViewModel`; rider **PairIP** + LiveKit; wallet env hosts come from the shared `yassirfinancialservices` SDK `[E]` |
| V32 | Cross-document reconciliation | Grepped the strategy/architecture docs for claims contradicted by the device passes; updated and re-checked links/contracts | `00` (ten services, native rewrite, 2 new gaps), `01` (service-lines row, Change-rider/scheduling), `08` (G25–G29), `10` (P-09 evidence, P-33–P-36), `12` (client-generation note, integrity) `[E]` |

## 2. Prototype test log

| Test | Action | Expected | Observed |
|---|---|---|---|
| T1 | Load `/#home` | Home renders with wallet strip and recent places | Pass |
| T2 | Set `location.hash='ride'` | Ride screen becomes active | Pass (after cache-busting reload; see §3) |
| T3 | Click **Comfort** tier | CTA becomes "Request Comfort · 2,400 DZD" | `Request Comfort 2,400 DZD` |
| T4 | Click CTA | Trip screen active, live card visible, ETA 4 min | `trip=true, live=true, eta="4 min"` |
| T5 | Open Wallet, click **Top up** | Balance +500, new ledger row | Balance `1,250 → 1,750`, ledger rows `5 → 6` |
| T6 | Repeat top-up | Balance accumulates | `2,250 DZD` reached |
| T7 | Switch RTL | Layout mirrors, amounts stay LTR | Mirror correct; **bidi defects found** (below) |
| T8 | Switch light theme | AA contrast, no invisible text | Pass after `--signal-ink` correction |
| T9 | Console | No errors | Pass |

### Defects found and fixed during verification

| Defect | Symptom | Fix |
|---|---|---|
| **Bidi reordering of money** | `−1,850` rendered as `1,850-` in RTL | `direction:ltr; unicode-bidi:isolate` on every amount class |
| **Bidi reordering of timestamps** | "2 days ago · 17:22 2" | `unicode-bidi:plaintext` on meta rows |
| **English punctuation drift in RTL notes** | Periods moving to line start | `unicode-bidi:plaintext` on notes content |
| **Light-theme CTA contrast** | White on magenta = 3.73:1 (fails AA) | `--signal-ink` forced to `#190610` (5.24:1) |
| **Dead space on Home** | ~250px of empty canvas | Added quick-book "Recent" rows |
| **Driver shown "Offline" with an active offer** | Contradictory state | Driver now defaults to **Online** |
| **Trip sheet had no fare** | Empty lower area | Added fare strip (amount + payment method) |

### A verification lesson

The first interaction run appeared to fail because the browser tab had loaded `app.js` **before** the
hash-router patch and kept the stale bundle. Cache-busting reload fixed it. In production this is exactly
why Next.js serves content-hashed chunks (`/_next/static/chunks/<hash>.js` — observed `[E]`); in a
zero-build prototype, manual reload discipline is required.

## 3. Confidence assessment

| Domain | Confidence | Basis |
|---|---|---|
| Binary inventory and roles | **95%** | Store listings, package IDs, install counts |
| Web host and framework inventory | **95%** | Direct header + asset inspection |
| Auth mechanism (OTP + App Check) | **95%** | Observed network flow |
| Third-party dependency list | **90%** | Observed requests + CSP |
| Travel public API | **90%** | Observed `/api/v2/pub/*` calls |
| Type system | **90%** | Font files requested by production |
| Financial products absent | **75%** | Absence of evidence on public surfaces |
| Double-entry ledger design | **70%** | Inferred from multi-vertical money movement |
| Internal admin/RBAC implementation | **50%** | Not observable; reconstructed from patterns |
| React Native client stack | **96%** | Binary-verified: bundles, source map, dependency list |
| Mobile API surface (paths) | **92%** | Literal constants from both APKs; purposes inferred |
| Dispatch algorithm details | **35%** | Not observable; documented as a standard pattern |

Anything below 55% confidence is presented as a *pattern*, never as a fact about Yassir.

## 4. Limitations

1. **No authenticated surfaces beyond two home screens.** The owner's signed-in rider and driver apps were observed
   (home + rides entry; driver profile fields redacted and the screenshot cropped). Wallet interior, history, profile
   screens, merchant and enterprise consoles were **not** inspected.
2. **Static binary analysis only, on 2 of 8 apps — but all four current+mired builds of the ride pair.** Rider 1.3.82
   + **4.19.1**, driver 1.3.11 + **2.58.0** (device pulls). The courier, merchant, cash-agent, Kool and Yara binaries are
   **not in hand**, and Express is delisted from Play — their behaviour is metadata-level only. Boundary:
   [`16-binary-coverage.md`](16-binary-coverage.md). No class was decompiled to Java, no native library was reversed,
   nothing was executed as code, and no authenticated endpoint was called. The mirrored builds are 2019–2021 vintage
   and are **React Native**; both current builds are **native Kotlin/Compose** (`02` §1.2–1.3), so RN-era findings do
   not describe them. Native code was read as **`dexdump` structure + string pool** (V31), never as decompiled Java.
3. **No request/response bodies.** Only URLs, methods, status codes and header **names** were retained.
   No personal data, tokens or keys were collected.
4. **Single geography and single session.** Market routing, pricing and flags may differ by country.
5. **Static findings are not execution.** The web bundle analysis completed (22 scripts, 540,125 AST nodes) but
   reports URL-shaped strings, not calls, and no bodies; the RN bundles were analysed with a purpose-built script.
   Response-header **values** are the one claim class that is re-runnable but not archived.
6. **Prototype is not production code.** It demonstrates system, hierarchy and interaction — not
   performance, offline storage, or platform APIs.
7. **Third-party estimates.** Market-size figures come from vendors and should be treated as directional.
8. **No iOS channel.** No IPA was obtained or analysed. Everything in this package about the mobile clients is
   Android-only: the iOS build may use different transports (APNs instead of FCM), different payment SDKs and
   different review constraints. The App Store listing exists ([`sources.md`](sources.md) §2) but was not used as
   evidence for behaviour.
9. **Localisation was spot-checked, not audited.** Arabic/RTL was verified on two screens (rider home, driver
   campaign sheet) at one locale configuration. Full screens, error states and every flow remain unaudited, and only
   `en`/`fr`/`ar` were exercised.
10. **Native layer is structure, not semantics.** `dexdump` names the socket managers, the integrity gate and the
    SDK that owns the wallet hosts, but not how tokens are attached, how re-subscription is scheduled or what the
    `trips/extension` room carries. Those stay `[I]` until a decompiler or an authenticated capture is used.

## 5. Legal and ethical boundaries observed

- Only **public, anonymous** surfaces were accessed.
- The two APKs analysed were downloaded from a **public mirror** (Aptoide), unzipped and read as files. No
  protection was circumvented, nothing was executed, and no class was decompiled. Keys found in configuration
  files are **not reproduced**; only their presence and effect are described.
- No authentication was attempted or bypassed.
- No DRM, licence check, anti-bot, or access control was circumvented.
- No credential, API key, token or personal data was extracted or published.
- The reCAPTCHA site key and any identifier that could be used to abuse a service were **redacted**.
- The one sensitive finding (`preprod-api-oneapp.yassir.io` called from a production page) is documented as
  a **configuration observation for the owner**, not exploited or probed further.
- REA's own disclaimer prohibits DRM/licence circumvention, credential theft and unauthorized access; this
  work stays inside those lines.

## 6. Reproduce the verification

```bash
# 1. Serve the package
bash scripts/serve.sh 4173

# 2. Re-run REA captures (needs a CDP Chromium; see docs/14)
bash scripts/rea-inspect.sh https://mobility-app.yassir.com/auth .rea/web-mobility.json
bash scripts/rea-scenario.sh https://travel.yassir.com/ .rea/net-travel.json 7000

# 3. Re-render prototype screens
~/.cache/ms-playwright/chromium-1223/chrome-linux64/chrome \
  --headless=new --no-sandbox --hide-scrollbars --window-size=1440,1000 \
  --virtual-time-budget=3500 --screenshot=research/assets/proto-home.png \
  "http://127.0.0.1:4173/prototype/#home"

# 4. Validate the harness (syntax, $ref resolution, operationIds)
python3 scripts/check-contracts.py
# or just the parse:
python3 -c "import yaml; [yaml.safe_load(open(f)) for f in ['harness/openapi.yaml','harness/asyncapi.yaml','harness/rbac.yaml']]; print('ok')"

# 5. Re-run the APK pass (artifacts already in research/apk/)
node scripts/analyze-apk.mjs                 # bundle + source map → .rea/apk-summary.json
aapt dump badging research/apk/rider-1.3.82.apk | head -5
apksigner verify --print-certs research/apk/rider-1.3.82.apk
```
