# YASSIR Chauffeur — `com.yatechnologies.yassir_driver`

> Artifact: `research/apk/driver-1.3.11.apk` (Aptoide mirror), analysed **2026-10-23** — **plus the current build**
> `research/apk/driver-2.58.0-device/` pulled from an authorised device the same day (§Device build).
> Method: static read only — `aapt`/`apksigner` on the archives, `scripts/analyze-apk.mjs` on the 1.3.11 JS bundle and
> source map, dex/manifest inspection on 2.58.0, `scripts/probe-device.sh` for the live surface.
> Nothing was executed as code, no class was decompiled, no traffic was captured, no key or token is reproduced.
> Template: [`15-reverse-engineering-runbook.md`](../15-reverse-engineering-runbook.md) §7.

## Identity

| Property | Value |
|---|---|
| Application label | **YASSIR Chauffeur** (identical in all 90 localised label entries) |
| Package | `com.yatechnologies.yassir_driver` |
| versionName / versionCode | **1.3.11** / 4197991 |
| APK size / MD5 | 27,300,240 B / `03926ed01f1eec416549273fc8b10542` |
| SDK range | `minSdk 16` → `targetSdk 29` (compileSdk 28) — 2019–2021 vintage |
| ABI | **arm64-v8a only** |
| Signer | `CN=Assem Chelli, OU=com, O=yatechnologies, L=Algiers, ST=Algiers, C=dz` (same certificate as the rider app) |
| Launch activity | `com.yatechnologies.yassir_driver.MainActivity` |
| JS bundle / source map | `assets/index.android.bundle` 5,666,856 B · **`index.android.bundle.map` 15,489,277 B** (2,368 of 5,046 sources carry `sourcesContent`) |
| Debug build? | No `application-debuggable` flag |

## Role

Driver-side counterpart to the rider app: onboarding and KYC, duty status, offer acceptance, trip lifecycle
(pickup → in-trip → payment), earnings, safety checklists, support chat. Route table (`app/config/routes.js`) is the
evidence for 1.3.11: `OnBoarding`, `VerifyPhoneNumber`, `SignupForm`, `CarForm`, `MainComponent`, `TripDetails`,
`PaymentList`, `DriverSafety`, `Assistance`. `[E]` The current build's surface is in §Device build.

## Device build — 2.58.0 (current, pulled 2026-10-23)

A **different application** from 1.3.11: native Kotlin, not React Native. Sections below are scoped "— 1.3.11".

| Property | Value |
|---|---|
| versionName / versionCode | **2.58.0** / 4211448 (installed fresh on the device the same day) |
| SDK range | `minSdk 27` → `targetSdk 36` / `compileSdk 36` |
| Artifacts | 3 splits: base 118,203,587 B (`a8892c28e29e70f2466b434644089927`), arm64 26,002,891 B, xxxhdpi 3,882,322 B |
| Signing | same `CN=Assem Chelli, O=yatechnologies` DN **+ Google Play source stamp** |
| Permissions | **36**, adding `CAMERA`, `CALL_PHONE`, `READ_CONTACTS`, `READ_PHONE_NUMBERS`, `ACCESS_BACKGROUND_LOCATION`, `FOREGROUND_SERVICE_LOCATION`, `POST_NOTIFICATIONS` vs 1.3.11 |
| Labels | 125 localised label entries (vs 90 in 1.3.11) |
| Components | **104** (vs 60), **16 own `com.yassir.*`** — auth, error/init activities, FCM service, notification receivers, startup migrators |
| Deep links | payment/OAuth redirects only (`stripe*`, `http(s)`: `auth-redirect`, `complete`, `link-accounts`, `link-native-accounts`, `native-redirect`, `payment_return_url`) — **no user-facing scheme** |

**Stack** `[E]` — no RN bundle, no Hermes; 9 `classes*.dex`, 15,917 `com/yassir` symbols, **Compose** 23,812, **Hilt** 250,
Coroutines 1,635, **Realm** 778, Retrofit/Moshi/Coil, **Datadog** 4,011. **No LiveKit** — the driver app does not carry
in-app calling, unlike the rider app (LiveKit 3,720 there).

**Surface (observed on the running app)** `[E]` — `HomeActivity`: profile card (name, phone and vehicle deliberately
omitted here), **Services** (Yassir Cash · Inter-wilayas rides *New* · Mobile top-up *New*), **Account** (My vehicle ·
My profile), bottom bar **Status · Rides · online toggle · Earnings · Balance**, prompt to add a profile photo.

![Driver services and account only](../../research/assets/driver-device-services.png)

The published crop excludes the profile card; the full frame (name, phone, plate/vehicle) stays local under
`.rea/device/`, which is git-ignored. `.rea/device-build-driver.json` stores **no screen text** by design —
[`scripts/probe-device.sh`](../../scripts/probe-device.sh) refuses to persist it unless `PROBE_TEXTS=1`.

**Host hygiene — the strongest finding in this build** `[E]`: four wallet hosts (`wallet-api.yassir.io` plus
`-test`, `-preprod`, `-dev`), two assistance hosts (`assistance.yassir.io` plus `stg.` and `qa.`) and
`airtime-api-dev.yassir.io` all ship in a production binary. Full table: [`05`](../05-domain-model-and-apis.md) §2.0c.

**Native layer (structure, via `dexdump`)** `[E]` — no Java decompiler was used; the dump names classes and methods:

| Question | Answer |
|---|---|
| Realtime in native code | still **Socket.IO** (`io/socket/client`, `engineio`) with `AssignTripSocketManager` and `TripStatusSocketManager`; namespaces `/workers/trips/{assign,status,extension}`; events `room.join`, `trips.assign`, `trips.status` |
| TLS pinning | **none declared** — no `network_security_config`, no `pin-set`, zero pin strings; at `targetSdk 36` that means platform defaults (cleartext blocked, system CAs) |
| Device integrity | **Play Integrity gate** in `StatusViewModel` (`shouldBlockPlayIntegrity`, `handleGooglePlayIntegrityBottomSheet`) — the status screen blocks when the verdict fails |
| Who owns the env hosts | `com.yatechnologies.yassirfinancialservices.module.model.WalletEnvironment` — a **shared financial-services SDK**, not app code |
| Calls | no LiveKit classes (consistent with no in-app calling) |

Still `[I]`: how the socket attaches the token, how re-subscription is scheduled, and what `trips/extension` carries.
Summary artifact: [`.rea/native-summary.json`](../../.rea/native-summary.json).

Reproduce:

```bash
bash scripts/probe-device.sh com.yatechnologies.yassir_driver .rea/device-build-driver.json
adb shell pm path com.yatechnologies.yassir_driver     # then adb pull each split
unzip -l research/apk/driver-2.58.0-device/base.apk | grep -c '\.dex'
strings -a .rea/apk-extract/driver-device/classes*.dex | grep -oE 'https://[a-z.-]*wallet-api[^\"]*' | sort -u
```

## Permissions — 1.3.11

34 declared permissions. For the current build's 36 see §Device build.

| Class | Permissions | Why it is plausible |
|---|---|---|
| **Dangerous** (runtime prompt) | `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, **`ACCESS_BACKGROUND_LOCATION`**, `READ_PHONE_STATE` | Continuous duty tracking, including background; device binding for auth/anti-abuse |
| **Special access** | `SYSTEM_ALERT_WINDOW` | Draw-over-other-apps alert for incoming offers while another app is foreground |
| **Normal** | `INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE`, `WAKE_LOCK`, `VIBRATE`, `RECEIVE_BOOT_COMPLETED`, `FOREGROUND_SERVICE`, `USE_FINGERPRINT`, `com.android.vending.CHECK_LICENSE`, `com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE`, `com.google.android.c2dm.permission.RECEIVE` | Network access, background survival, biometric unlock, licensing, install attribution, push |
| **Deprecated** | `GET_TASKS` | Ignored since API 21; a manifest leftover |
| **Custom / third-party signature** | `com.yatechnologies.yassir_driver.permission.C2D_MESSAGE` plus 16 launcher-badge permissions (`sec`, `htc`, `sony`, `anddoes`, `majeur`, `huawei`, `oppo`, `me.everything`, `READ_APP_BADGE`) | GCM targeting; badge counters declared by OEM launchers |

Notable **absences**: no `CAMERA`, `RECORD_AUDIO`, `READ_SMS`, `CALL_PHONE`, `READ_CONTACTS`. In this build there is no
photo/e-POD path and OTP entry is manual. `[E]` The absence of `CALL_PHONE` also implies support calls are handed to
the dialer rather than placed by the app. `[I]`

## Components — 1.3.11

60 declared components (activities, services, receivers, providers); **17 are effectively exported** — only two of
those are Yassir's own (`MainActivity`, `GeoTrackingModule`), the other 15 are SDK entry points. `exported` below is
the *effective* value: an explicit `android:exported` wins, otherwise a component with an `intent-filter` defaults to
exported under `targetSdk 29`.

| Kind | Component | Exported | Why it matters |
|---|---|---|---|
| activity | `…yassir_driver.MainActivity` | **yes** (launcher) | Single RN host activity |
| activity | `…tripnotification.NotificationActivity` | no | Own full-screen offer/trip alert — the "incoming call"-style surface |
| activity | `…socket.NotificationDialogActivity` | no | Dialog variant of the same alert |
| activity | `…statusSocket.helpers.StatusNotification` | no | Duty-status notification surface |
| **service** | **`…yassir_driver.GeoTrackingModule`** | **yes** | Native location module. Declared exported — any app on the device can start it; worth a hardening review on the owner's side |
| **service** | **`…socket.SocketServiceProvider`** | no | Keeps the trip socket alive outside the JS runtime |
| **service** | **`…statusSocket.StatusSocketServiceProvider`** | no | Second native socket, for duty status |
| service | `io.invertase.firebase.messaging.RNFirebaseMessagingService` | **yes** | FCM entry point (platform binding makes it exported) |
| service | `com.dieam.reactnativepushnotification.modules.RNPushNotificationListenerService` | no | Local notification handling |
| receiver | `com.google.android.gms.gcm.GcmReceiver` | **yes** | GCM/FCM delivery |
| receiver | `…RNPushNotificationBootEventReceiver` | **yes** | Re-arms notifications after reboot |
| receiver | `com.onesignal.GcmBroadcastReceiver`, `…BootUpReceiver`, `…UpgradeReceiver` | **yes** | **A second push stack** (OneSignal) alongside FCM |
| receiver | `com.adjust.sdk.AdjustReferrerReceiver`, `com.learnium.RNDeviceInfo.RNDeviceReceiver` | **yes** | Two install-referrer receivers (Adjust + RNDeviceInfo) |
| activity | `com.zopim.android.sdk.prechat.ZopimChatActivity` | **yes** | In-app support chat, resumable via its own action |
| provider | `com.zendesk.belvedere.BelvedereFileProvider`, `RNCWebViewFileProvider`, `androidx.core.content.FileProvider` | no | Attachment/file sharing for support and web views |
| activity | `com.facebook.FacebookActivity`, `CustomTabMainActivity`, `CustomTabActivity` | no | Facebook SDK/AccountKit login surface |
| provider | `io.sentry.android.core.SentryInitProvider`, `com.crashlytics.android.CrashlyticsInitProvider` | no | Crash reporting initialised at app start |
| activity | `com.onesignal.PermissionsActivity` | no | OneSignal's runtime-permission prompt |

`[E]` for names and flags. The two **native socket services** plus the two **native alert activities** are the single
most informative finding in this manifest: realtime trip state and offer alerting are not pure-JS concerns in this
build — the socket survives the JS runtime, which is exactly what a dispatch product needs on low-end Android.

## Deep links — 1.3.11

**None.** The manifest contains zero `<data>` elements — no custom scheme, no verified `https` links, no
`pathPrefix`. `[E]` (The current build adds Stripe/OAuth redirects only — §Device build.) Implications:

- Acquisition is store/attribution-driven (Adjust) plus push, not links.
- There is no web → app handoff and no invite/referral deeplink surface in this version.
- Any "open this trip from a notification" flow must route internally (activity extras), not by URI. `[I]`

## SDK inventory — 1.3.11

| Vendor | Purpose | Evidence |
|---|---|---|
| Firebase | Messaging, Instance ID, Analytics, component discovery | `RNFirebaseMessagingService`, `firebase.components:*`, `FirebaseInitProvider` |
| Sentry | Crash/error reporting, auto-init | `io.sentry.android.core.SentryInitProvider`, `@sentry/*` in the bundle |
| Crashlytics (Fabric legacy) | Crash reporting, older pipeline | `CrashlyticsInitProvider`, meta-data `io.fabric.ApiKey` |
| OneSignal | Second push/notification stack | `com.onesignal.*` (12 components), meta-data `onesignal_app_id` |
| Zendesk / Zopim + Belvedere | In-app support chat and attachments | `ZopimChatActivity`, `ChatService`, `BelvedereFileProvider` |
| Facebook SDK + AccountKit + Marketing | Login fallback + install marketing | meta-data `com.facebook.sdk.ApplicationId`, `com.facebook.accountkit.*`, `MarketingInitProvider` |
| Adjust | Install attribution/deep-link attribution | `AdjustReferrerReceiver` |
| RNDeviceInfo | Device fingerprint + install referrer | `RNDeviceReceiver`, `com.learnium.RNDeviceInfo` |
| Google Maps (`react-native-maps`) | Map rendering | meta-data `com.google.android.geo.API_KEY`; `react-native-maps` in the bundle |
| `socket.io-client` | Realtime trip/dispatch/status | `app/utils/api.js` `SOCKET_*`, `app/actions/trip.js` |
| `react-native-sound` | Audible offer/trip alerts | imported by `app/actions/trip.js` |
| `libphonenumber-js`, `axios`, `redux-persist`, `react-navigation` | Phone validation, HTTP, state persistence, navigation | bundle package paths |

Key **values** (Maps, AccountKit client token, Fabric, OneSignal) are deliberately not reproduced. `[E]` names only.

## Network — 1.3.11

For the current build's per-service hosts (incl. the wallet/assistance environment leaks) see
[`05`](../05-domain-model-and-apis.md) §2.0c.

| Observation | Detail |
|---|---|
| API root | `https://api.yassir.io/public/api/v1` (`axios.defaults.baseURL`) |
| Socket host | `https://api.yassir.io` + `/workers/trips/assign`, `/workers/trips/status`, `/workers/drivers/status` |
| Auth transport | `Authorization` set from the Keychain value verbatim — no `Bearer` scheme |
| Cleartext | No `android:usesCleartextTraffic`, no `network_security_config`; with `targetSdk 29` cleartext is **blocked by default**. No `http://` Yassir hosts appear in the bundle |
| Pinning | No `sha256/`, `CertificatePinner` or pin-set strings in the JS layer. Native pinning remains possible and unverified |
| Legacy HTTP stack | `org.apache.http.legacy` is declared (used by older SDKs) |
| Proxy behaviour | Unverified — needs a capture environment with `mitmproxy` (not installed) |

## Localisation — 1.3.11

| Dimension | Observation |
|---|---|
| App-level locales | JS string bundles: **en 448 / fr 452 / ar 446** keys |
| Arabic coverage | 5 English keys have **no Arabic entry**: `keepDriving`, `markStop`, `hybrid`, `waitingList`, `waitingListText` — operational vocabulary (keep driving, stop marking, waiting list), i.e. exactly the strings a driver sees mid-trip |
| French drift | 4 English keys missing (`CANCELING`, `hybrid`, `doctorate`, `Bleu`); `fr` also carries 8 keys `en` does not |
| Direction | `android:supportsRtl="true"`; Arabic sample renders correctly (`أدخل رقم هاتفك` for "Enter your mobile phone number") |
| Android locale list | 91 locale entries (90 with label lines) appear in `aapt badging`, but those come from **library resources**, not app translations — the app's own i18n is the 3 JS files |
| App label | Never localised: `YASSIR Chauffeur` in every one of the 90 label entries |

## Feature surface reachable without an account — 1.3.11

Static evidence only (the 1.3.11 build was not launched; the current build was — §Device build):

- Splash and onboarding are the only pre-auth screens (`SPLASH_SCREEN`, `OnBoarding`), with onboarding copy
  served from the API rather than the bundle (`/pub/b2c/driver/appdata/global`, `/pub/b2c/driver/service/countries`).
- The auth stack starts at `VerifyPhoneNumber` / `ValidatePhoneNumber`; everything else (`DriverProfile`,
  `SignupForm`, `CarForm`, `MainComponent`, `TripDetails`, `PaymentList`, `DriverSafety`) sits behind it.
- Two non-happy states have dedicated screens: **`Blocked`** (account blocked/suspended) and
  **`UpdateAvailable`** (version gate via `/pub/b2c/common/apps/version`).
- `DRIVER_CHECKLIST_*` and `UNVERIFIED_DRIVER` screens confirm KYC state is a first-class, visible condition.

## Unknowns

| Question | Why unresolved | Cheapest next probe |
|---|---|---|
| Does `GeoTrackingModule` keep GPS alive with the app backgrounded, and does it require login? | Native code; exported flag observed but behaviour unread | JADX on the class, or a device run with background permission denied/accepted |
| Are the native socket services authenticated with the same Keychain token? | Native managers exist (`AssignTripSocketManager`, `TripStatusSocketManager`) but token attachment is invisible at structure level | JADX or a local capture with `mitmproxy` |
| Why two push stacks (FCM + OneSignal)? | Both manifests present; routing not visible | Compare notification payloads in a device run |
| Are wallet/payment limits enforced server-side? | No authenticated call made | Sandbox credentials + replay |
| Is TLS pinned in the native layer? | **Resolved for the current build** — no pinning declared (no `network_security_config`, no pin-set, no pin strings) | Re-check only if a future build ships a netsec config |
| Actual Arabic UI quality (not just key coverage) | Needs rendering | Device run in `ar` |
| Does the current Play release still look like this? | **Resolved** — 2.58.0 was pulled from the device (2026-10-23) and is documented in §Device build | — |

## Evidence

**Artifact identity**

- `research/apk/driver-1.3.11.apk` — 27,300,240 B, MD5 `03926ed01f1eec416549273fc8b10542` (`.rea/apk-manifest.json`)
- Bundle/source map + derived facts: `.rea/apk-summary.json` (regenerate: `node scripts/analyze-apk.mjs`)

**Command log**

```bash
BT=~/Android/Sdk/build-tools/36.1.0
$BT/aapt dump badging research/apk/driver-1.3.11.apk                 # identity, permissions, locales, ABI
$BT/aapt dump xmltree research/apk/driver-1.3.11.apk AndroidManifest.xml   # components, exported flags, meta-data
$BT/apksigner verify --print-certs research/apk/driver-1.3.11.apk     # signer DN
unzip -o research/apk/driver-1.3.11.apk 'assets/*' -d .rea/apk-extract/driver
node scripts/analyze-apk.mjs                                          # endpoints, hosts, rooms, i18n, packages
```

**Cross-references** — [`02`](../02-product-surface-and-binaries.md) §1.1/§9 (artifact inventory, what the pass
settled), [`05`](../05-domain-model-and-apis.md) §2.0/§4 (endpoints, realtime), [`03`](../03-identity-auth-and-rbac.md)
§2.1 (auth flow), [`13`](../13-validation-and-limitations.md) (confidence + limits), [`14`](../14-rea-evidence.md) §6
(run report).
