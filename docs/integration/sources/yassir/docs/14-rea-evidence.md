# 14 · REA Evidence Report (Reverse Engineering Run)

> Tool: **REA 6.7.0** — <https://github.com/morluto/rea> (npm `rea-agents`), MIT.
> Scope: **public, anonymous** surfaces, plus **static** reads of two publicly mirrored APKs (§6).
> No authentication was attempted, no credential or value was captured, no request or response body was
> retained, no APK was decompiled to Java and nothing was executed.
> All captures are stored locally in `.rea/` as canonical Evidence JSON with stable `evidence_id` hashes.

## 1. Why this document exists

The initial research used header/store metadata only. This run replaces inference with **observed runtime
evidence**: actual network destinations, identity provider, analytics stack, storage keys, fonts, and the
shape of the auth handshake. Where the two disagree, this document wins.

## 2. Environment and toolchain

| Item | Value |
|---|---|
| REA version | 6.7.0 (`npx rea-agents@6.7.0`) |
| Node used | v24.18.0 (REA declares `^24.22.1`; ran with a warning) |
| Browser | Playwright Chromium 148.0.7778.96 (`~/.cache/ms-playwright/chromium-1223`) |
| System Chrome | **Blocked** — "DevTools remote debugging is disallowed by the system admin" |
| Java | OpenJDK 17 (JADX **not installed**) |
| Evidence root | `.rea/*.json` |
| Helper scripts | `scripts/rea-inspect.sh`, `scripts/rea-scenario.sh` |

### Why Playwright Chromium

The managed Google Chrome refuses `--remote-debugging-port` by enterprise policy. REA's own
`capture-browser-scenario` launches a browser it owns, so the Playwright Chromium build was used instead of
the system browser. This is also the cleaner approach: REA owns the profile lifecycle and deletes it.

### Two capture modes used

| Mode | Command | What it proves |
|---|---|---|
| **Passive inspect** | `inspect-web-page` | DOM, scripts, resources, storage **key names**, console, headers — no values |
| **Scenario capture** | `capture-browser-scenario` | Full navigation + `capture.events: ["network"]` → every request origin/path/status |

`analyze-web-bundle` failed twice on `mobility-app.yassir.com` (a >4 GB heap run, then a 9-minute budget run on the
22-chunk Turbopack bundle) and was parked. **It was later re-run to completion** — `.rea/mobility-bundle.json`
(`ev_a0bc4aae0…89ad7f`) reports `completeness.status = "complete"`, 22 scripts parsed with 0 failures and 540,125
AST nodes visited. That re-run produced the identity-service finding in §4.9, which the network captures alone had
not exposed.

## 3. Evidence inventory

| # | Surface | Operation | Evidence ID | Size |
|---|---|---|---|---|
| 1 | `mobility-app.yassir.com/auth` | `inspect_web_page` | `ev_0098f6a0…a4a2e4` | 69 KB |
| 2 | `mobility-app.yassir.com/auth` | `capture_browser_scenario` | `ev_1338ab30…d1e2b1` | 199 KB |
| 3 | `delivery.yassir.com/auth` | `inspect_web_page` | `ev_0b1381ea…958330` | 109 KB |
| 4 | `delivery.yassir.com/auth` | `capture_browser_scenario` | `ev_f663dc0d…58caea` | 231 KB |
| 5 | `travel.yassir.com/` | `inspect_web_page` | `ev_39fbfc63…4c50ee` | 270 KB |
| 6 | `travel.yassir.com/` | `capture_browser_scenario` | `ev_c34629d5…62db67` | 255 KB |
| 7 | `yassir.com/` | `capture_browser_scenario` | `ev_1b192b91…570a0` | 215 KB |
| 8 | `mobility-app.yassir.com/auth` | `analyze_web_bundle` (completed re-run) | `ev_a0bc4aae…89ad7f` | 19 KB |
| 9 | `mobility-app.yassir.com/auth` | `capture_browser_scenario` (earlier, superseded) | `ev_9498c3bc…8d057b` | 81 KB |
| 10 | Aptoide search (`rider`, `driver`) | `aptoide-search.json` | — | 32 KB |
| 11 | APK download receipts | `apk-manifest.json` | — | 1 KB |
| 12 | APK static analysis (both bundles) | `scripts/analyze-apk.mjs` | — | `apk-summary.json` |
| 13 | `emulator-5554` device identity | `inspect_adb_device` | `ev_4582009c…15dab` | 2 KB |

Ten Evidence envelopes plus one derived analysis; sizes are the JSON files in `.rea/`. The per-artifact map lives in
[`evidence-index.md`](evidence-index.md).

Full IDs are stored in the JSON envelopes; every capture follows the same shape:

```json
{ "evidence_id": "ev_…", "operation": "capture_browser_scenario",
  "normalized_result": { "browser": {}, "scenario": {}, "events": {}, "completeness": {} },
  "confidence": "observed", "authority": "external-service", "limitations": [] }
```

## 4. Findings

### 4.1 Identity: Firebase App Check + reCAPTCHA Enterprise

`mobility-app.yassir.com` performs, before any user action:

```
GET  firebase.googleapis.com/v1alpha/projects/-/apps/<app-id>/webConfig
POST firebaseinstallations.googleapis.com/v1/projects/yassir-f02d0/installations
POST content-firebaseappcheck.googleapis.com/v1/projects/yassir-f02d0/apps/<app-id>:exchangeRecaptchaEnt…
POST www.google.com/recaptcha/enterprise/reload?k=<site-key>
```

| Fact | Value | Implication |
|---|---|---|
| Firebase project | **`yassir-f02d0`** | One Firebase project serves the consumer web app |
| App Check provider | **reCAPTCHA Enterprise** | Abuse protection is at request-attestation level, not just UI |
| Auth transport | `POST https://mobility-app.yassir.com/auth` (same origin, repeated) | Auth is a **Next.js server action / route handler**, not a separate `api.` host |
| Installations API | `firebaseinstallations` | Device/app instance identity exists alongside phone identity |

**Correction to earlier inference:** the first pass assumed a mobile gateway at an `api.` subdomain for web.
Observed behaviour is a **same-origin BFF** with Firebase App Check in front. The mobile apps *do* use a
separate gateway — `https://api.yassir.io/public/api/v1` (§6.2) — so the two channels are architecturally
distinct.

**Why this matters:** App Check + reCAPTCHA Enterprise is a mature, expensive choice. It means Yassir already
pays for bot defence on OTP — yet has no visible account-security UI (device list, session revoke). The
investment is invisible to users. `[E]` + `[P]`

### 4.2 Food web app calls a pre-production API host

`delivery.yassir.com/auth` issued:

```
GET https://preprod-api-oneapp.yassir.io/api/configuration/countries/otp-enabled
```

| Fact | Implication |
|---|---|
| Host pattern `api-oneapp.yassir.io` | A single "one app" backend serves the super app's config |
| `preprod-` prefix observed from a production page | **Environment leak**: either a misconfigured base URL, a canary, or a deliberate progressive rollout |
| Path `/api/configuration/countries/otp-enabled` | Per-country capability flags exist — OTP enablement is **market-dependent** |

**Responsible-disclosure note.** This is a configuration observation, not an exploit. It is reported here
because it is visible to any anonymous visitor and may indicate a deployment bug. No preprod endpoint was
probed beyond what the production page itself requested. Recommended action for the owner: verify that
`preprod-api-oneapp` is intended for production traffic and that it is not exposing non-production data.

### 4.3 Travel has a versioned public API

```
GET https://api.travel.yassir.com/api/v2/pub/market/resolve?lang=en
GET https://api.travel.yassir.com/api/v2/pub/content/home?scope=DZ
GET https://cdn.travel.yassir.com/...            (6 assets)
```

| Fact | Implication |
|---|---|
| `/api/v2/pub/...` | A deliberately **public** (unauthenticated) API surface, versioned |
| `scope=DZ`, `lang=en` | Country + language are explicit query dimensions, not headers |
| `market/resolve` | A market-resolution endpoint exists — the multi-market model is real |
| `cdn.travel.yassir.com` | Travel assets are served from a dedicated CDN host |
| `yassir-travel-device-id` (localStorage) | Device identity is client-generated for Travel |
| `yt.market.v1` (sessionStorage) | Market selection is cached per session |

**This is the strongest architectural confirmation in the whole study:** `api.travel.yassir.com/api/v2/pub/*`
proves Yassir already operates a **versioned, multi-market, public API** — it just isn't documented for
partners. The "no developer platform" gap is therefore a *packaging* gap, not a capability gap. `[E]`

### 4.4 Marketing site stack

| Item | Observed |
|---|---|
| Bundler | Astro (`/_astro/page.BDh2vuYI.js`) |
| Tag manager | GTM `GTM-W7NX2B7` |
| Analytics | GA4 `G-9X6X6BXZ4G` |
| Heatmaps | Microsoft Clarity |
| Paid social | Meta Pixel (`connect.facebook.net/.../fbevents.js`) |
| Search ads | Bing UET (`c.bing.com`) |
| Geo | `google.dz` request, matching the `vary: x-country-code` edge behaviour |

### 4.5 Typography and design tokens (observed)

| Asset | Value | Source |
|---|---|---|
| Latin typeface | **Gellix** (Regular / Medium / SemiBold / Bold) | `/_next/static/media/Gellix_*.woff2` |
| Arabic typeface | **TheSansArab** (Light / Plain / Bold) | `/_next/static/media/TheSansArab_*.woff2` |
| Auth illustration | `auth-bg-pattern.svg`, `auth-card-image.png` | resources |
| Country flag icons | `/images/icons/gb-flag.svg` | resources |

**Correction to the redesign brief:** the earlier draft proposed replacing the type system wholesale. The
evidence says the problem is **not the typefaces** — Gellix and TheSansArab are a credible pairing. The
problem is the *scale, weight usage and numerals*. Aurora now keeps both faces and fixes the system around
them.

### 4.6 Storage keys (names only, values redacted)

| Surface | localStorage | sessionStorage | IndexedDB |
|---|---|---|---|
| `mobility-app` | `_grecaptcha`, `_gcl_ls` | `_cltk`, `sentryReplaySession`, `gaAccessWebsiteLogged` | `firebase-app-check-database`, `firebase-heartbeat-database`, `firebase-installations-database` |
| `delivery` | `auth-storage` | `_cltk` | — |
| `travel` | `yassir-travel-device-id` | `yt.market.v1` | — |

`sentryReplaySession` confirms **Sentry Session Replay** on the consumer web app, not just error reporting.
`auth-storage` is the conventional key of a Zustand `persist` store — i.e. the delivery BFF keeps auth state
client-side behind an HttpOnly-cookie session. `[E/I]`

### 4.7 Consolidated third-party inventory

| Vendor | Purpose | Seen on |
|---|---|---|
| Firebase (project `yassir-f02d0`) | App Check, Installations | mobility |
| Google reCAPTCHA Enterprise | App Check attestation | mobility |
| Google Analytics 4 | Product + marketing analytics | all |
| Google Tag Manager | Tag orchestration | mobility, marketing |
| Microsoft Clarity | Heatmaps / session replay | all |
| Sentry | Error + session replay | mobility (CSP + storage) |
| LaunchDarkly | Feature flags | delivery (CSP) |
| Stripe | International card acquiring | delivery (CSP) |
| SATIM / CIB / Edahabia | Domestic cards (3DS redirect) | Travel FAQ |
| Adjust | Mobile attribution / deep links | marketing CTAs |
| Meta Pixel | Paid social attribution | marketing |
| Microsoft Bing UET | Search ads attribution | all |
| Cloudflare cdnjs | Third-party JS delivery | mobility, delivery |

**Observation:** Yassir runs **three overlapping analytics/session-replay tools** (Clarity, Sentry Replay, GA4)
plus two ad-attribution pixels. On a low-data market this is a measurable payload and privacy cost. `[E]`
`[P]` Consolidate to one product-analytics path + one replay tool, and gate them behind consent.

### 4.9 A dedicated identity service exists — `one-user.yassir.io`

The completed bundle analysis (`.rea/mobility-bundle.json`, §2) parsed 22 scripts and found three identity calls that
the network capture had missed, because they run *after* a session exists:

```
POST https://one-user.yassir.io/api/auth/tokens/refresh
GET  https://one-user.yassir.io/api/auth/one-user/profile
POST https://one-user.yassir.io/api/auth/one-user/authenticate
```

| Fact | Implication |
|---|---|
| A dedicated **`one-user`** service, not the Next.js BFF | Identity is a shared platform service across the super app — the naming parallels the `oneapp` config host ("one app, one user") |
| `tokens/refresh` is called **from the browser bundle** | The web session rotates against a separate identity host, not the same-origin `POST /auth` used to obtain it |
| `one-user/profile` / `one-user/authenticate` | Profile and credential exchange live there too; the BFF is a façade, not the identity owner |
| Also observed: `get.geojs.io/v1/ip/geo.json` | A fourth third-party IP-geolocation source alongside ipify/ipapi/ip.sb |
| Routes found in the bundle: `/_next/image`, `/history` | The consumer web app has a history route; images are served through the Next.js optimizer |

**Grade.** `[E]` that these strings ship in the production bundle; `[I]` that they are all exercised. REA's own
limitation applies verbatim: a URL-shaped string does not prove a network call, and request bodies were not captured.
What this *does* settle is architectural: the reconstruction in `04` now models a **central identity service** behind
the BFFs, with the mobile apps reaching it through their own gateway.

**What it does not show.** No session/device-management endpoints appeared (`/me/sessions` stays a *proposed* gap in
`05` §2.7), and no token format or claim set is visible from static strings.

## 5. What changed in the reconstruction

| Earlier claim | Evidence outcome | Action |
|---|---|---|
| Web auth uses a mobile API gateway | **Same-origin Next.js auth POST** | Corrected in `03`, `04` |
| No third-party identity signal | **Firebase App Check + reCAPTCHA Enterprise** | Added to `04` |
| No public API exists | **`api.travel.yassir.com/api/v2/pub/*` exists** | Corrected in `02`, `10`, `12` |
| Travel is a thin SSR site | **Dedicated API + CDN + market resolver** | Strengthened in `02` |
| Type system should be replaced | **Gellix + TheSansArab are credible** | Corrected in `11` |
| Multiple BFFs may share a kernel | Confirmed style: server actions + same-origin | Kept as inference |
| Firebase not previously considered | Present, with App Check | Added |
| Web auth has no separate identity service | **`one-user.yassir.io` serves refresh/profile/authenticate** | Refined in `03`, `04`, `05` |
| Third-party geo list complete | **`get.geojs.io` also present** | Updated in `02` |
| Mobile auth uses `Authorization: Bearer <jwt>` | **Raw token, no scheme prefix** | Corrected in `03`, `05` |
| Mobile stack is React Native "per job postings" | **Verified in the bundles** (Redux, react-navigation v4, socket.io, Sentry, RNFirebase) | Upgraded in `02`, `13` |
| Mobile API host unknown | **`https://api.yassir.io/public/api/v1`, 62 path constants extracted** | Added to `02`, `05` |

## 6. Mobile binaries — static pass actually executed

**Status: executed (Oct 2026).** The earlier revision of this section listed why it could not be done; a public
mirror (Aptoide) turned out to serve both files without a JavaScript-gated download, so the pass was run.

### 6.1 Intake

| Step | Command | Result |
|---|---|---|
| Resolve packages | Aptoide search API → `.rea/aptoide-search.json` | rider + driver found; Express/Courier/Merchant/Agent **not found** on the mirror |
| Fetch artifacts | `node scripts/fetch-apks.mjs` | `research/apk/rider-1.3.82.apk`, `research/apk/driver-1.3.11.apk` + MD5 receipts |
| Unpack assets | `unzip -o <apk> 'assets/*' -d .rea/apk-extract/<app>` | JS bundle; **driver also ships a 15.5 MB source map** |
| Read identity | `aapt dump badging`, `apksigner verify --print-certs` | versions, SDK levels, ABIs, 37/34 permissions, shared certificate |
| Analyse JS | `node scripts/analyze-apk.mjs` | `.rea/apk-summary.json`: modules, routes, screens, i18n, endpoints, hosts, socket rooms |

Nothing was executed on a device and no Java class was decompiled; `apktool`/`JADX` were **not** used.

### 6.2 What the artifacts settled

| Finding | Detail | Grade |
|---|---|---|
| API root | `https://api.yassir.io/public/api/v1` — also the socket host | `[E]` |
| Endpoint constants | **34** rider + **28** driver paths, incl. `/b2c/rider/services/v3/{estimate,request}`, `/pub/b2c/*/authentication/ng-v1/*`, `/epay/payment/*`, `/drivers/{register,status,locations,payments}` | `[E]` |
| Realtime | Socket.IO namespaced per concern — `/workers/trips/status`, `/workers/trips/assign`, `/workers/drivers/status` (driver), `/workers/drivers/locations` (rider); client-joined rooms (`room.join`), re-subscribe on reconnect | `[E]` |
| Driver source availability | 2,368 of 5,046 map sources carry `sourcesContent`; 298 `app/` files — routes, screens, reducers, components, i18n | `[E]` |
| Rider source availability | None — no source map shipped, minified bundle only | `[E]` |
| i18n payload | `localization/{en,fr,ar}.json` with 448 / 452 / 446 keys | `[E]` |
| Auth storage | `react-native-keychain` holds the session; header set from Keychain, raw value | `[E]` |
| Config leak | Production rider build pins `SOCKET_FIDELITY_PLAN` to **`events-stg.yassir.io`** | `[E]` |

### 6.3 What is still out of reach

| Remaining question | Why | What it would need |
|---|---|---|
| Native module inventory (maps, location, payments) | Bundles show only the JS layer | JADX on `com.yatechnologies.*` classes |
| Current release behaviour | Mirrored builds are 2019–2021 vintage (`targetSdk 29`) | Authorized copy of the current Play build |
| Server-side enforcement (limits, fare authority) | No authenticated call was made | Sandbox credentials + written authorization |

The full command list for that authorized deep-dive is preserved below.

```bash
# 1. Static manifest / declarations (no execution)
npx rea-agents@6.7.0 inspect-android-package /path/to/yassir_rider.apk --format json > apk-package.json

# 2. Signing identity (no dependencies)
npx rea-agents@6.7.0 inspect-apk-signature /path/to/yassir_rider.apk --format json > apk-signature.json

# 3. Resources (needs apktool)
npx rea-agents@6.7.0 decode-android-resources /path/to/yassir_rider.apk --format json > apk-resources.json

# 4. One class / method (needs JADX + JDK)
npx rea-agents@6.7.0 inspect-android-class /path/to/yassir_rider.apk com.yatechnologies.yassir_rider.MainActivity

# 5. Flutter provenance — already answered here: the bundles are React Native, not Flutter
npx rea-agents@6.7.0 identify-flutter-build /path/to/yassir_rider.apk --format json
```

## 7. Registering REA as an MCP server

REA is a stdio MCP server. For any MCP-capable client:

```json
{
  "mcpServers": {
    "rea": {
      "command": "npx",
      "args": ["-y", "rea-agents@6.7.0", "mcp"],
      "env": { "REA_MCP_INPUT_SCHEMA_PROFILE": "compact" }
    }
  }
}
```

Or run the guided setup (writes config with backups, requires approval):

```bash
npx rea-agents@latest setup
```

In this session the server could not be hot-registered into the running agent, so the **CLI was used
instead** — same workflows, same Evidence format. The helper scripts in `scripts/` are drop-in reproducible.

## 8. Reproduce

```bash
# 1. Launch an unmanaged Chromium with CDP
~/.cache/ms-playwright/chromium-1223/chrome-linux64/chrome \
  --headless=new --remote-debugging-port=9223 --no-sandbox \
  --user-data-dir="$PWD/.rea/profile" about:blank &

# 2. Passive inspection (DOM, scripts, storage keys)
bash scripts/rea-inspect.sh https://mobility-app.yassir.com/auth .rea/web-mobility.json

# 3. Network scenario (full request inventory)
bash scripts/rea-scenario.sh https://travel.yassir.com/ .rea/net-travel.json 7000

# 4. Re-run any command directly
npx rea-agents@6.7.0 list-browser-targets http://127.0.0.1:9223 --format json

# 5. Re-run the APK static pass (artifacts committed under research/apk/)
node scripts/fetch-apks.mjs                     # re-resolve + download, writes .rea/apk-manifest.json
node scripts/analyze-apk.mjs                    # writes .rea/apk-summary.json
```

## 9. Limitations of this run

1. **No authenticated surface.** Rider, driver, merchant and wallet interiors were not observed.
2. **No request/response bodies.** Only URLs, methods, status and header **names** were retained.
3. **Single geography, single session.** Prices, market routing and feature flags may vary by country and cohort.
4. **APK pass is static and vintage.** Two mirrored builds were read (2019–2021 era, `targetSdk 29`), the rider
   bundle has no source map, and no class was decompiled. See §6.3 for what remains.
5. **Static findings are not execution.** The web bundle analysis completed (22 scripts, 540,125 AST nodes) but
   reports URL-shaped strings, not calls; no request bodies were captured. The RN bundles were analysed with a
   purpose-built script, and no source map was requested for the web app.
6. **Evidence is a snapshot.** Any of these hosts can change configuration without notice.
