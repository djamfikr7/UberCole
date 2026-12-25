# 15 · Reverse-Engineering Runbook (Binary & Runtime)

> Purpose: turn "we have an APK" into a repeatable, evidence-graded dossier for each Yassir binary.
> Everything here is **static or observational**. No authentication bypass, no licence circumvention,
> no certificate-pinning defeat. See §9 for the authorization boundary.

## 1. Current capability status

| Capability | Status | Notes |
|---|---|---|
| `adb` 37.0.0 | Ready | `~/Android/Sdk/platform-tools/adb` |
| Android emulator 36.2.12 | Ready | KVM installed and usable |
| AVDs available | `UberCole2` (Android 14 / SDK 34), `UberCole34`, `Bridge` | Boot verified in **18.9 s** |
| `apktool` | Ready | `~/.local/bin/apktool` — decodes manifest, resources, strings, locales |
| `unzip` | Ready | For `lib/`, `assets/`, `res/` inventory |
| `aapt2` / `apksigner` | Present in build-tools 36.1.0 | Not on `PATH`; call by absolute path |
| REA ADB tools | Verified | `inspect-adb-device`, `capture-adb-screen` produce Evidence |
| `jadx` | **Missing** | Needed for Java/Kotlin class inspection |
| `mitmproxy` / `tshark` | **Missing** | Needed for live app traffic capture |
| APK | **Available (2 of 8)** | `research/apk/rider-1.3.82.apk`, `driver-1.3.11.apk` from Aptoide; the other six are unmirrored — probe log in [`16-binary-coverage.md`](16-binary-coverage.md) |

## 2. Intake checklist

Before any analysis, record:

```yaml
artifact:
  path: research/apk/rider-1.3.82.apk
  md5: 8472b656ebfa93e3ff05254b791a7529     # APK-receipt hashes are kept in .rea/apk-manifest.json
  package: com.yatechnologies.yassir_rider
  version_name: "1.3.82"
  version_code: 4198551
  acquired_from: Aptoide (ws75.aptoide.com app API)
  acquired_at: "2026-10-23"
  authorization: public artifact; static analysis only (see §9)
```

Store binaries under `research/apk/` (**git-ignored**) and unpacked assets under `.rea/apk-extract/`
(also ignored). Commit the receipts and the derived JSON, never the binaries.

Use `node scripts/fetch-apks.mjs` for intake: it resolves each package through the mirror, records
version/versionCode/size/md5 to `.rea/apk-manifest.json`, and skips files that are already cached.

## 3. Static pass (≈15 minutes per binary)

Run in this order; each step feeds the dossier.

```bash
APK=research/apk/yassir-rider.apk
REA="npx -y rea-agents@6.7.0"

# 0. identity
sha256sum "$APK"

# 1. framework discriminator — settles Flutter vs React Native in one command
$REA identify-flutter-build "$APK" --format json > .rea/apk-flutter.json

# 2. signing identity (no dependencies)
$REA inspect-apk-signature "$APK" --format json > .rea/apk-signature.json

# 3. manifest, permissions, components (needs JADX for class detail)
$REA inspect-android-package "$APK" --format json > .rea/apk-package.json

# 4. resources, strings, locales (apktool is installed)
$REA decode-android-resources "$APK" --format json > .rea/apk-resources.json

# 5. archive inventory — native libs, assets, RN bundle
unzip -l "$APK" | sed -n '1,120p'

# 6. badging (label, SDK range, permissions, launchable activity)
~/Android/Sdk/build-tools/36.1.0/aapt2 dump badging "$APK" > .rea/apk-badging.txt

# 7. React Native JS layer — the highest-yield step for this platform
#    (bundle strings for every app, plus the source map when the build shipped one)
unzip -o "$APK" 'assets/*' -d .rea/apk-extract/rider
node scripts/analyze-apk.mjs        # → .rea/apk-summary.json: endpoints, hosts, rooms, screens, i18n
```

**Why step 7 matters more than class decompilation here.** Both Yassir ride apps are React Native, and the
driver build ships `index.android.bundle.map` with `sourcesContent`. That map recovers route tables, screens,
reducers, components, i18n keys and API constants *without* JADX — which is exactly how
[`05`](05-domain-model-and-apis.md) §2.0 and [`02`](02-product-surface-and-binaries.md) §9 were produced.
Check `has_source_map` in `.rea/apk-summary.json` before reaching for a decompiler.

### What to extract into the dossier

| Section | Source | Why it matters |
|---|---|---|
| Identity | badging, manifest | Version, SDK range, install footprint |
| Permissions | manifest | Location granularity, background access, SMS/phone, overlay |
| Components | manifest | Activities/services/receivers = attack surface + capabilities |
| Deep links | manifest `intent-filter` | Which URLs open which app; cross-app routing |
| SDK inventory | `assets/`, `lib/`, manifest meta-data | Maps, push, analytics, payments, attribution, crash |
| Native libs | `lib/<abi>/*.so` | ABI support, RN/JSI, Hermes, image/ML libs |
| JS bundle | `assets/index.android.bundle` | RN app surface; can be analysed statically |
| Strings | `res/values*/strings.xml` | Tier names, error codes, feature flags, Darija copy |
| Locales | `res/values-*` | Real language coverage vs store claims |
| Signing | `inspect-apk-signature` | Build provenance, key rotation |
| Cert pinning | network security config in manifest | Determines whether traffic capture is feasible |

## 4. Runtime pass (≈10 minutes)

The emulator is fast enough to make this routine.

```bash
export PATH="$HOME/Android/Sdk/emulator:$HOME/Android/Sdk/platform-tools:$PATH"

# boot headless (verified: 18.9s to boot_completed)
emulator -avd UberCole2 -no-window -no-audio -no-snapshot -no-boot-anim \
  -gpu swiftshader_indirect > .rea/emulator.log 2>&1 &
adb wait-for-device
until [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = "1" ]; do sleep 2; done

# install and launch
adb install -r research/apk/yassir-rider.apk
adb shell monkey -p com.yatechnologies.yassir_rider -c android.intent.category.LAUNCHER 1

# REA evidence
$REA inspect-adb-device emulator-5554 --format json   > .rea/adb-device.json
$REA inspect-adb-package emulator-5554 com.yatechnologies.yassir_rider --format json > .rea/adb-package.json
$REA capture-adb-screen emulator-5554 --output-directory research/assets --format json
```

### Observables that answer real questions

| Command | Question answered |
|---|---|
| `adb logcat -d` | What SDKs initialise, what hosts are contacted, what fails on emulator |
| `adb shell dumpsys package <pkg>` | Permissions actually granted, services, receivers |
| `adb shell dumpsys activity activities` | Launch path, deep-link handling |
| `adb shell dumpsys meminfo <pkg>` | Baseline memory on a mid-tier profile |
| `adb shell settings get global http_proxy` | Whether a proxy is already configured |
| `adb shell pm path <pkg>` | Split APK layout (base + config splits) |
| `adb shell getprop ro.product.cpu.abilist` | ABI coverage |

**Do not** grant permissions the app does not request, root the emulator, or patch the app. The goal is
observing shipped behaviour, not altering it.

## 5. Traffic capture (optional, and often blocked)

Two legitimate routes:

1. **Web surfaces (already done).** Chrome + REA `capture-browser-scenario` with
   `capture.events: ["network"]` produces request metadata without bodies.
2. **App traffic.** Requires a proxy CA installed as a user certificate and an app that does not pin.
   If the manifest shows a network-security-config with pinning, **stop** — defeating it is out of scope.

If capture is possible:

```bash
# in a workspace venv, to avoid touching system Python
python3 -m venv .venv && .venv/bin/pip install mitmproxy
.venv/bin/mitmdump -w .rea/yassir.flows
adb shell settings put global http_proxy 10.0.2.2:8080
# ...exercise the app, then:
adb shell settings put global http_proxy :0
```

Convert to HAR and inspect with REA:

```bash
$REA inspect-web-network-capture .rea/yassir.har --format json > .rea/apk-traffic.json
```

Record only: host, path, method, status, header **names**, timing. Never retain bodies containing personal
data, tokens or payment information.

## 6. Contract upgrade

Observed endpoints replace inferred ones in `harness/openapi.yaml`. For each finding:

```yaml
x-evidence:
  source: runtime-capture
  evidence_id: ev_...
  observed_at: 2026-10-23T14:20:00Z
  confidence: observed
```

Rule: an endpoint enters the contract only with a matching evidence record. Anything else stays marked
`[I]` in the docs.

## 7. Dossier template

Create one file per binary: `docs/dossiers/<package>.md`.

Already written:
**[`dossiers/com.yatechnologies.yassir_driver.md`](dossiers/com.yatechnologies.yassir_driver.md)** (full evidence: source map)
and **[`dossiers/com.yatechnologies.yassir_rider.md`](dossiers/com.yatechnologies.yassir_rider.md)** (manifest + bundle
strings only — use it to see what the template yields without a source map).

```
# <App name> — <package>
## Identity        version, versionCode, SDK range, size, ABI, signing cert
## Role            which human role this binary serves
## Permissions     table: permission | protection level | why it is plausible
## Components      activities / services / receivers / providers that matter
## Deep links      scheme + host + path → destination
## SDK inventory   vendor | purpose | evidence
## Network         hosts, TLS posture, pinning, proxy behaviour
## Localisation    locales shipped, RTL support, Arabic quality notes
## Feature surface screens reachable without an account
## Unknowns        what could not be determined, and the cheapest next probe
## Evidence        evidence_ids + command log
```

## 8. Definition of done

A binary is "documented" when:

1. Identity and signing are recorded with hashes.
2. Permissions and components are enumerated and explained.
3. SDK inventory is complete enough to explain every outbound host.
4. The app launches on the emulator and its unauthenticated screens are captured.
5. Network posture (pinning, proxy, TLS) is stated.
6. Every claim is tagged observed / inferred / unknown.
7. Unknowns have a named next probe.

## 9. Authorization boundary

Static analysis of a publicly distributed binary is widely treated as lawful interoperability and security
research, but it can be restricted by the app's terms or local law. Before running this pass, confirm:

- [ ] The analysis is for documentation/interoperability, not circumvention.
- [ ] No DRM, licence check, anti-cheat or access control will be bypassed.
- [ ] No credentials, tokens or personal data will be extracted.
- [ ] Traffic capture will stop if pinning is present.
- [ ] Findings that affect security are disclosed responsibly, not published as exploit material.

If any box cannot be ticked, stop at the public-surface evidence already collected in `docs/14`.
