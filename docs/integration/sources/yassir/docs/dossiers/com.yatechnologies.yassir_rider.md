# YASSIR (Rider) — `com.yatechnologies.yassir_rider`

> Artifact: `research/apk/rider-1.3.82.apk` (Aptoide mirror), analysed **2026-10-23** — **plus the current build**
> `research/apk/rider-4.19.1-device/` pulled from an authorised device the same day (§Device build).
> Method: static read only — `aapt`/`apksigner` on the archives, `scripts/analyze-apk.mjs` on the 1.3.82 JS bundle,
> dex/asset inspection on 4.19.1, `scripts/probe-device.sh` for the live surface.
> **The 1.3.82 build ships no source map**, so for it there are no recovered routes, screens, i18n keys or package
> list. Nothing was executed as code, no class was decompiled, no traffic was captured, no key or token is reproduced.
> Template: [`15-reverse-engineering-runbook.md`](../15-reverse-engineering-runbook.md) §7.

## Identity

| Property | Value |
|---|---|
| Application label | **YASSIR** (default + `ar` + `fr` only — three label entries, all untranslated) |
| Package | `com.yatechnologies.yassir_rider` |
| versionName / versionCode | **1.3.82** / 4198551 |
| APK size / MD5 | 24,196,011 B / `8472b656ebfa93e3ff05254b791a7529` |
| SDK range | `minSdk 16` → `targetSdk 29` (compileSdk 28) — 2019–2021 vintage |
| ABI | **arm64-v8a only** |
| Signer | `CN=Assem Chelli, OU=com, O=yatechnologies, L=Algiers, ST=Algiers, C=dz` (same certificate as the driver app) |
| Launch activity | `com.yatechnologies.yassir_rider.MainActivity` |
| JS bundle / source map | `assets/index.android.bundle` 6,339,477 B · **no `.map` shipped** |
| Debug build? | No `application-debuggable` flag |

## Role

Consumer super-app client: ride-hailing tiers, food/grocery ordering, wallet and top-ups, promos, support. The store
listing (10M+ installs) enumerates six ride tiers plus Express and Market; the 1.3.82 bundle confirms the matching API
surface (`/b2c/rider/services/v3/{estimate,request}`, `/epay/*`, `discount-rules-list`). The current build shows a
broader surface — 10 services — see §Device build. `[E]`

## Device build — 4.19.1 (current, pulled 2026-10-23)

This is a **different application** from 1.3.82: native Kotlin, not React Native. The two dossiers are kept in one file
because they are the same package, but do not mix their facts.

| Property | Value |
|---|---|
| versionName / versionCode | **4.19.1** / 420419002 (Play 4.18.2 was the listing figure; the device had already updated) |
| SDK range | `minSdk 24` → `targetSdk 36` / `compileSdk 36` (Android 16) |
| Artifacts | 3 split APKs: base 196,176,444 B (`d48fcc4cea4e9e9eae60db7797ddf64e`), arm64 29,554,160 B, xxxhdpi 5,742,634 B |
| Signing | same `CN=Assem Chelli, O=yatechnologies` certificate **+ Google Play source stamp** (Play App Signing) |
| Device | HONOR PTP-AN10, Android 16, 1280×2800 @ 560 dpi |
| Installed / updated | first install 2026-07-09, last update **2026-10-23** |
| Permissions | **39**, including `CAMERA`, `RECORD_AUDIO`, `CALL_PHONE`, `BLUETOOTH_CONNECT`, `POST_NOTIFICATIONS`, `ACCESS_BACKGROUND_LOCATION`, `READ_CONTACTS`, and four `FOREGROUND_SERVICE_*` types |
| Labels | 127 localised label entries (vs 3 in 1.3.82) |
| Localisation (observed) | under `ar` the first-run **campaign sheet is English-only** and the balance chip shows `0.0 DA`; locale restored to the device default afterwards |

**Stack (dex + assets)** `[E]` — no `assets/index.android.bundle`, no `libreactnativejni`/`libhermes`; 15 `classes*.dex`
and 44,052 `com/yassir` symbol hits. UI is **Jetpack Compose** (34,897 refs); **Hilt** (257), coroutines (2,965),
**Realm** (694), Retrofit/OkHttp/Moshi, Coil; **LiveKit** WebRTC (3,720) for calls; a `phoenix` chat stack
(`PhoenixRestApi`, `RoomMetadataDto`, `ChatTokenCoordinator`, `ChatCallState`); **Datadog** (5,783) beside Crashlytics;
**ML Kit barcode** (222); PairIP anti-tamper and root/tool checks; 14 native libs.

**Surface (observed on the running app)** `[E]` — home: Yassir Cash card + 10 services (Food, Rides, Grocery, Mobile
Top Up, Donation Foodbank, Internet top-up, Games, Inter-wilaya, Tickets, Streaming), “Popular near you” carousel,
tabs Home/Promos/Activities/Profile. Rides entry: pickup, destination, **“Change rider”**, scheduling icon.

**Deep links (4.19.1)** `[E]` — 155 manifest components, **76 of them `com.yassir.*`** (vs 45 / 1 in 1.3.82), and
**29 deep-link hosts**: custom schemes `yassirone`, `yassir.food`, `yassirexpress`, `yassirloyalty`, `yassir-staging`
plus `stripe`, `stripe-auth`, `stripesdk`, `fbconnect`, and verified App Links incl. **Firebase Dynamic Links**
domains `yassir.go.link`, `yassir-preprod.go.link` and **`yassir-staging.go.link`**. Hosts cover `app`, `ride`,
`parcel`, `marketplace`, `loyalty`, `rewards`, `referral`, `subscription`, `airtime`, `assistance`,
`payment_return_url`, `link*`, `auth-redirect`. The 1.3.82 build had exactly one link: `yassir://app`.
Two observations for the owner: pre-production and **staging** Dynamic Links domains ship in a production build, and
the old Stripe default `example://` scheme is gone — proper `stripe*` schemes are declared here.

**Where the current build diverges from this dossier's 1.3.82 sections:** RN components, reducers, `app/utils/api.js`
and the `SOCKET_*` constants do not exist here; the API is a family of per-service hosts (`api`, `superapp`,
`one-user`, `food`/`food-preprod`, `assistance`, `apis.maps`, `api.xchat`, `airtime-api-dev`) listed in
[`05`](../05-domain-model-and-apis.md) §2.0b. Two of those are **pre-production/dev hosts in a production build**.

**Native layer (structure, via `dexdump`)** `[E]`:

| Question | Answer |
|---|---|
| Realtime in native code | still **Socket.IO** (`io/socket/client`, `engineio`); namespaces `/workers/trips/{status,extension}`, `/workers/drivers/locations`; events `room.join`, `trips.status`, `drivers.locations` |
| TLS posture | explicit `network_security_config`: `cleartextTrafficPermitted=false`, trust anchors **system only**, **no pin-set** → no pinning and no user-CA trust (a proxy needs a bypass) |
| Anti-tamper | **PairIP** + Play Integrity references |
| Calls / chat | **LiveKit** WebRTC classes + `phoenix` chat stack (`api.xchat.yassir.io`) |

Still `[I]`: token attachment to the socket, LiveKit room-token issuance, and how PairIP reacts at runtime.
Summary artifact: [`.rea/native-summary.json`](../../.rea/native-summary.json).

Reproduce:

```bash
bash scripts/probe-device.sh com.yatechnologies.yassir_rider .rea/device-build.json
adb shell pm path com.yatechnologies.yassir_rider        # then adb pull each split
unzip -l research/apk/rider-4.19.1-device/base.apk | grep -c '\.dex'
cat .rea/apk-extract/rider-device/classes*.dex | strings -a | grep -c 'androidx/compose'
```

## Permissions — 1.3.82

37 declared entries → **35 unique** (`WAKE_LOCK` and `WRITE_EXTERNAL_STORAGE` are each declared twice). For the
current build's 39 permissions see §Device build.

| Class | Permissions | Why it is plausible |
|---|---|---|
| **Dangerous** (runtime prompt) | `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `READ_CONTACTS`, `WRITE_CONTACTS`, `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE` | Pickup/drop-off location; contact import for invites; attachment handling for support |
| **Special access** | `SYSTEM_ALERT_WINDOW` | Likely inherited from the shared RN template rather than used for ride UI |
| **Normal** | `INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE`, `WAKE_LOCK` (×2), `VIBRATE`, `RECEIVE_BOOT_COMPLETED`, `USE_FINGERPRINT`, `com.android.vending.CHECK_LICENSE`, `com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE`, `com.google.android.c2dm.permission.RECEIVE` | Network, keep-awake during tracking, biometric unlock, install attribution, push |
| **Deprecated** | `GET_TASKS` | Ignored since API 21; manifest leftover |
| **Custom / third-party signature** | `com.yatechnologies.yassir_rider.permission.C2D_MESSAGE` + 16 launcher-badge permissions + `READ_APP_BADGE` | GCM targeting; OEM badge counters |

Contrast with the driver build: **no `ACCESS_BACKGROUND_LOCATION`**, **no `READ_PHONE_STATE`**, **no
`FOREGROUND_SERVICE`**. Also absent: `CAMERA`, `RECORD_AUDIO`, `READ_SMS`, `CALL_PHONE`. This version of the rider app
never tracks in the background, never scans anything, and never dials directly. `[E]`

## Components — 1.3.82

45 declared components; **13 effectively exported**; the only Yassir-owned component is the launcher activity — there
are **no native socket services** here, unlike the driver app. `exported` is the effective value (an explicit flag
wins, otherwise an `intent-filter` implies exported under `targetSdk 29`).

| Kind | Component | Exported | Why it matters |
|---|---|---|---|
| activity | `…yassir_rider.MainActivity` | **yes** (launcher + deep link) | RN host; also receives `yassir://app` |
| activity | `com.gettipsi.stripe.OpenBrowserActivity`, `RedirectUriReceiver`, `com.stripe.android.view.{AddSourceActivity,PaymentMethodsActivity,PaymentFlowActivity}` | **RedirectUriReceiver: yes**, others no | **Card payments happen in-app** through the Stripe SDK (3DS flow, saved cards) |
| receiver | `com.onesignal.{GcmBroadcastReceiver,BootUpReceiver,UpgradeReceiver}`, services `{GcmIntentService,GcmIntentJobService,SyncService,SyncJobService,RestoreJobService,RestoreKickoffJobService,NotificationRestoreService}`, `HmsMessageServiceOneSignal`, activity `NotificationOpenedActivityHMS` | **yes** (receivers) | OneSignal push, configured **natively** — 13 `com.onesignal.*` components (plus one unnamed permission activity); an HMS variant targets Huawei devices |
| service | `io.invertase.firebase.messaging.RNFirebaseMessagingService`, `…FirebaseInstanceIdService` | yes (platform entry) | FCM on the native side |
| receiver | `com.adjust.sdk.AdjustReferrerReceiver`, `com.learnium.RNDeviceInfo.RNDeviceReceiver` | **yes** | Install attribution (two receivers) |
| provider | `com.reactnativecommunity.webview.RNCWebViewFileProvider`, `cl.json.RNShareFileProvider`, `androidx.core.content.FileProvider` | no | WebView + **share sheet** (`react-native-share`) + file access for support attachments |
| activity | `com.facebook.FacebookActivity`, `CustomTabMainActivity`, `CustomTabActivity` | no | Facebook SDK / AccountKit surfaces |
| provider | `com.crashlytics.android.CrashlyticsInitProvider`, `com.facebook.marketing.internal.MarketingInitProvider`, `com.facebook.internal.FacebookInitProvider`, `com.google.firebase.provider.FirebaseInitProvider` | no | Crash, marketing and Firebase initialisers at app start |

`[E]` for names and flags. The structural difference from the driver app is the point: **rider state can die with the
JS runtime; driver state cannot.**

## Deep links — 1.3.82

Unlike the driver build, the rider manifest declares real deep links. `[E]` (The current build declares 29 hosts —
§Device build.)

| Scheme / host | Owner | Meaning |
|---|---|---|
| `yassir://app` | `MainActivity` | The consumer app's entry URI (referrals, campaigns, Adjust-routed links) |
| `example://` | `com.gettipsi.stripe.RedirectUriReceiver` | Stripe's 3DS return scheme — **left at the library default**, which suggests the production scheme override is not set in this build |

The second row is worth flagging to the owner: a default `example://` redirect is the kind of thing that breaks
3-D Secure returns in the field. It is a string observation, not a test. `[E]` string / `[I]` impact.

## SDK inventory — 1.3.82

| Vendor | Purpose | Evidence |
|---|---|---|
| Stripe (`tipsi-stripe` + Android SDK) | Card payment UI, saved cards, 3DS | five `com.stripe.*` / `com.gettipsi.stripe.*` components; `tipsi-stripe` and `stripe` strings in the bundle |
| PayPal (modal path) | Alternate checkout | `paypalModal`, `paymentRequest` payment-state strings — **presence of a code path, not proof of a live option** `[E]` strings / `[I]` availability |
| OneSignal | Push, natively configured | 13 `com.onesignal.*` components incl. an HMS service; meta-data `onesignal_app_id`. The JS bundle carries no OneSignal strings, so the SDK is driven natively |
| Firebase | FCM, Instance ID, Analytics | `RNFirebase*` services, `firebase.components:*`, `FirebaseInitProvider` |
| Crashlytics (Fabric legacy) | Crash reporting | `CrashlyticsInitProvider`, meta-data `io.fabric.ApiKey` |
| Facebook SDK + AccountKit + Marketing | Login fallback, install marketing | meta-data `com.facebook.sdk.ApplicationId`, `com.facebook.accountkit.*`, `MarketingInitProvider` |
| Adjust, RNDeviceInfo | Install attribution | `AdjustReferrerReceiver`, `RNDeviceReceiver` |
| Glide (via OkHttp integration) | Image loading | meta-data `com.bumptech.glide.integration.okhttp3.OkHttpGlideModule` |
| `react-native-share` | Share sheet | provider `cl.json.RNShareFileProvider` |
| `react-native-maps`, `socket.io-client` | Map rendering, realtime | bundle strings; namespaces in §Network |
| `react-native-vector-icons` (Material Design Icons) | Icon set | the MaterialDesignIcons glyph table (`octagon-outline`, `paypal`, `peace`…) is embedded in the bundle |

Key **values** (Maps, AccountKit client token, Fabric, OneSignal) are deliberately not reproduced. `[E]` names only.

## Network — 1.3.82

For the current build's per-service host family see [`05`](../05-domain-model-and-apis.md) §2.0b.

| Observation | Detail |
|---|---|
| API root | `https://api.yassir.io/public/api/v1` (`axios.defaults.baseURL`, same as the driver app) |
| Socket namespaces | `/workers/trips/status` (trip state) and `/workers/drivers/locations` (live driver positions for the map) |
| Owned hosts in the bundle | `api.yassir.io`, `yassir.io`, `www.yassir.io`, `www.yassir.dz`, `market.yassir.io`, **`events-stg.yassir.io`**, `recaptcha.google.com` |
| Staging leak | `SOCKET_FIDELITY_PLAN = https://events-stg.yassir.io/fidelity/plan/change` ships in a production build (`ENV = production`) — the mobile twin of the `preprod-api-oneapp` finding |
| Cleartext risk | The bundle hard-codes **`http://`** links for legal pages (`http://www.yassir.dz/legal/{rider,privacy}`, `/documents/rider`) and `http://yassir.io/files/...`. With `targetSdk 29`, cleartext is blocked by default, so those links likely fail on modern Android `[E]` strings / `[I]` impact |
| Auth transport | `Authorization` set from the Keychain value verbatim — no `Bearer` scheme |
| Pinning | No pinning strings in the JS layer; native pinning unverified |
| Proxy behaviour | Unverified — needs `mitmproxy` (not installed) |

## Localisation — 1.3.82

**Current build (4.19.1), observed on device** `[E]`: with the app locale forced to `ar`, **22 of 28** labelled nodes
on the home screen render Arabic and the whole layout mirrors (service grid, cash card, bottom tabs). Two defects:

1. **Delivery windows reverse** — `26 - 36 min` renders as `د 36 - 26` (numbers flipped, unit split). Same class of
   bidi bug that was found and fixed in the Aurora prototype (`13` §2), now confirmed in production.
2. **The hero banner stays English** ("Popular near you") — it is an image asset, so this may be a campaign decision,
   but it is the largest text on screen in an Arabic UI.

Arabic service labels as rendered: `مطاعم` · `تنقلات` · `قضيان` · `تعبئة الرصيد` · `شحن رصيد الإنترنت` · `ألعاب` ·
`بين الولايات` · `تذاكر` · `تبرع`. The app's per-app locale was `en` before this pass and was restored to `en`.

![Rider home in Arabic](../../research/assets/rider-device-home-ar.png)

The table below describes the **1.3.82** build only.

| Dimension | Observation |
|---|---|
| Resource locales | `ar`, `fr` + default (three label entries, all `YASSIR`) — far fewer than the driver's 90, i.e. the rider build ships a leaner resource set |
| App-level strings | **Counts not recoverable** (no source map), but Arabic is present: the minified bundle carries **8,762 `\u06xx` escapes** (driver: 10,325), i.e. non-ASCII text is escaped rather than UTF-8. Key inventory needs a map; only the driver build has one |
| Direction | `android:supportsRtl="true"` `[E]` |
| Arabic quality | Cannot be assessed statically in this build (escaped strings, no key inventory) — a device run in `ar` is the cheapest next probe |

## Feature surface reachable without an account — 1.3.82

Static evidence only (this build was not launched; the current build was — §Device build).

- `yassir://app` is the single external entry point; everything else is internal navigation.
- Onboarding content and global config are server payloads (`/pub/b2c/rider/service/screen/content`,
  `/pub/b2c/rider/appdata/global`), so the pre-login surface can change without an app release.
- Auth begins at `/pub/b2c/rider/authentication/ng-v1/request-pin`; the store listing is the only public description
  of what a signed-out user sees (tier picker and service tiles), and that cannot be verified here.
- No account-deletion, privacy-centre or session-management endpoint appears in the bundle.

## Unknowns

| Question | Why unresolved | Cheapest next probe |
|---|---|---|
| Screen/route inventory | No source map in this build; **partially resolved** for the current build via device (home + rides entry only) | Device run across the remaining tabs, or a build that ships a map |
| Is Arabic actually complete in the UI? | Strings not in the bundle | Device run in `ar` |
| Does the PayPal path work in DZ? | Code path present, market availability unknown | Device run / server flag inspection |
| Is the Stripe redirect scheme really `example://` in production? | **Resolved for the current build** — 4.19.1 declares `stripe`, `stripe-auth`, `stripesdk` schemes; the `example://` default is a 1.3.82-only issue | — |
| Are legal links broken on Android 9+ (http) | Cleartext blocked by default at `targetSdk 29` | Device tap-through test |
| Is the JS socket enough without a native service? | Rider shows no native socket service | Device run with the app backgrounded mid-trip |
| Does the current Play release still look like this? | **Resolved** — 4.19.1 was pulled from the device (2026-10-23) and is documented in §Device build | — |

## Evidence

**Artifact identity**

- `research/apk/rider-1.3.82.apk` — 24,196,011 B, MD5 `8472b656ebfa93e3ff05254b791a7529` (`.rea/apk-manifest.json`)
- Bundle strings and derived facts: `.rea/apk-summary.json` (regenerate: `node scripts/analyze-apk.mjs`)

**Command log**

```bash
BT=~/Android/Sdk/build-tools/36.1.0
$BT/aapt dump badging research/apk/rider-1.3.82.apk                      # identity, permissions, locales, ABI
$BT/aapt dump xmltree research/apk/rider-1.3.82.apk AndroidManifest.xml  # components, exported flags, deep links, meta-data
$BT/apksigner verify --print-certs research/apk/rider-1.3.82.apk          # signer DN
unzip -o research/apk/rider-1.3.82.apk 'assets/*' -d .rea/apk-extract/rider
node scripts/analyze-apk.mjs                                              # endpoints, hosts, socket namespaces
```

**Cross-references** — [`02`](../02-product-surface-and-binaries.md) §1.1/§9, [`05`](../05-domain-model-and-apis.md)
§2.0/§4, [`03`](../03-identity-auth-and-rbac.md) §2.1, [`13`](../13-validation-and-limitations.md), [`14`](../14-rea-evidence.md)
§6, [`evidence-index.md`](../evidence-index.md) §3, and the companion
[driver dossier](com.yatechnologies.yassir_driver.md).
