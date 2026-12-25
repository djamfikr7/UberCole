# Evidence Index

> One table from **claim class → artifact → how to regenerate it**. If this file and a document disagree, the
> artifact wins and the document is wrong. Last reconciled: 2026-10-23.

## 1. Rules

1. Every `[E]` claim must trace to an artifact in `.rea/`, to a file in `research/`, or to a command listed in §3
   that reproduces the observation from the public surface.
2. `[I]` and `[P]` claims need no artifact — they are argued, not observed.
3. Derived files (`apk-summary.json`, this index) are deterministic outputs of a script; treat them as reproducible
   summaries, not as primary evidence.
4. No artifact holds a credential, token, key value or request/response body. REA scenario captures were configured
   with `request_body: false`, `response_body: false`, `header_values: false` — they retain URLs, methods, statuses
   and header **names** only.

## 2. Artifact inventory

REA Evidence envelopes (stable `evidence_id` = hash of the normalized result):

| File | Operation | `evidence_id` | Size | Supports | Cited in |
|---|---|---|---|---|---|
| `web-mobility.json` | `inspect_web_page` | `ev_0098f6a0b…a4a2e4` | 69 KB | DOM/scripts/resources, storage **key names**, console, fonts on `mobility-app.yassir.com/auth` | `02` §3, §4 (fonts/storage; header values are curl-only), `03` §1, `14` §4.5–4.6 |
| `web-delivery.json` | `inspect_web_page` | `ev_0b1381ea1…d58330` | 109 KB | Delivery auth page resources, `auth-storage` key, framework fingerprint | `02` §3, `03` §1, `14` §4.6 |
| `web-travel.json` | `inspect_web_page` | `ev_39fbfc630…4c50ee` | 270 KB | Travel SSR page, assets, storage keys | `02` §3, `14` §4.6 |
| `scn-mobility.json` | `capture_browser_scenario` | `ev_9498c3bcb…8d057b` | 81 KB | First mobility run (7 s settle, DOM + accessibility only) — **superseded by `net-mobility.json`, cited nowhere** | — |
| `net-mobility.json` | `capture_browser_scenario` | `ev_1338ab30f…d1e2b1` | 199 KB | Full request inventory: Firebase App Check, reCAPTCHA Enterprise, auth POST | `02` §3, `14` §4.1 |
| `net-delivery.json` | `capture_browser_scenario` | `ev_f663dc0d8…58caea` | 231 KB | `preprod-api-oneapp.yassir.io` config call from a production page | `02` §3, `14` §4.2 |
| `net-travel.json` | `capture_browser_scenario` | `ev_c34629d5d…62db67` | 255 KB | `api.travel.yassir.com/api/v2/pub/*`, `cdn.travel.yassir.com` | `02` §3, `05` §2.5, `14` §4.3 |
| `net-marketing.json` | `capture_browser_scenario` | `ev_1b192b919…a570a0` | 215 KB | Astro assets, GTM/GA4/Clarity/Meta/Bing, Adjust link | `02` §3–§4, `14` §4.4, §4.7 |
| `mobility-bundle.json` | `analyze_web_bundle` | `ev_a0bc4aae0…89ad7f` | 19 KB | 22 scripts parsed (0 failures, 540,125 AST nodes): routes, **`one-user.yassir.io` endpoints**, vendor fingerprints | `03` §1–§2, `04` §2–§3, `14` §4.9 |
| `adb-device.json` | `inspect_adb_device` | `ev_4582009cd…156dad` | 2 KB | Emulator identity: Android 14 / SDK 34, x86_64, `ro.debuggable=1` | `13` V17, `14` §6 |

Replayable inputs (no `evidence_id`; feed `rea-scenario.sh`):

| File | Purpose |
|---|---|
| `scenario-https___mobility_app_yassir_com_auth_.json` | Scenario definition for the mobility capture |
| `scenario-https___delivery_yassir_com_auth_.json` | Delivery capture definition |
| `scenario-https___travel_yassir_com__.json` | Travel capture definition |
| `scenario-https___yassir_com__.json` | Marketing capture definition |

Mobile and mirror artifacts:

| File | What it is | Supports | Cited in |
|---|---|---|---|
| `apk-manifest.json` | Download receipts for **8 packages**: package, versionName/Code, bytes, MD5, status (`cached` for rider/driver, `not_found` for six) | Artifact identity; which binaries exist on the mirror | `02` §1.1, `sources.md` §2, `16` §1, dossiers |
| `mirror-probe.json` | 5-source availability probe (Aptoide app + search, APKPure, APKCombo, Play) for the six missing packages, plus rider/driver/express Play controls | Coverage boundary and the delisting of `yassirfoodclient` | `16` §2, `13` V24 |
| `aptoide-search.json` | Mirror search results | Which packages the mirror serves | `14` §6.1, `sources.md` |
| `aptoide-rider.json`, `aptoide-driver.json` | Raw app records (version, vercode, size, file path) | Version/ASO facts | `14` §6.1 |
| `apk-summary.json` | **Derived** by `scripts/analyze-apk.mjs`: endpoints, hosts, socket namespaces/rooms, i18n counts, packages, routes/screens | Every mobile claim in `02` §9, `05` §2.0/§4, `13` V13–V20, dossiers | — |
| `native-summary.json` | **Derived** by `dexdump -d` + dex string pool on both current builds: socket managers/namespaces, TLS posture, integrity gate, SDK ownership | Native-layer claims in `02` §1.2–1.3 notes, `03` §3, `05` §2.0b–c/§4, `13` V31, dossiers | `~/Android/Sdk/build-tools/36.1.0/dexdump -d <classes*.dex>` · `strings -a <dex>` |
| `device-build.json` · `device-build-driver.json` | **Derived** by `scripts/probe-device.sh` from an authorised device: package version/SDKs, split APKs, top activity, UI label count + resource-id sample. **No screen text is stored** (a signed-in screen carries name/phone/vehicle) | Current rider 4.19.1 and driver 2.58.0 identity (`02` §1.2–1.3, `13` V25–V29, dossiers) | — |

Device-derived artifacts (raw frames stay local, ignored by git):

| Path | What it is |
|---|---|
| `research/apk/rider-4.19.1-device/{base,split_config.arm64_v8a,split_config.xxxhdpi}.apk` | Current rider build, pulled with `adb pull`; base MD5 `d48fcc4cea4e9e9eae60db7797ddf64e` |
| `research/apk/driver-2.58.0-device/{base,split_config.arm64_v8a,split_config.xxxhdpi}.apk` | Current driver build; base MD5 `a8892c28e29e70f2466b434644089927` |
| `.rea/apk-extract/rider-device/classes*.dex`, `.rea/apk-extract/driver-device/classes*.dex` | 15 + 9 dex files used for the framework/service-host facts (`13` V26/V29) |
| `research/assets/rider-device-home.png`, `rider-device-rides.png`, `driver-device-services.png`, `rider-device-home-ar.png` | Cropped device screenshots (status bar, address, driver profile card removed; the Arabic one is the RTL evidence) |
| `.rea/device/` (screens, UI XML incl. `ui-rider-ar.xml`, `ui-driver-ar*.xml`) | **Local only** — uncropped frames and UI dumps, git-ignored |

Non-`.rea` evidence: `research/assets/` (store screenshots, brand mark, prototype renders), `research/apk/*.apk`
(git-ignored binaries), `harness/*` (derived contracts — not evidence).

## 3. Claim class → artifact → regenerate

| Claim class | Where it is argued | Artifact | Regenerate with |
|---|---|---|---|
| Host inventory, frameworks, CDN/edge behaviour | `02` §3 | `net-*.json`, `web-*.json` | `bash scripts/rea-inspect.sh <url> .rea/web-x.json` · `bash scripts/rea-scenario.sh <url> .rea/net-x.json 7000` |
| Web auth flow + App Check | `03` §2.1, `14` §4.1 | `net-mobility.json` | same as above |
| Identity service calls (`one-user.yassir.io`) | `03` §2.1, `04` §3, `14` §4.9 | `mobility-bundle.json` | `npx rea-agents@6.7.0 analyze-web-bundle https://mobility-app.yassir.com/auth --format json > .rea/mobility-bundle.json` |
| Travel public API | `05` §2.5, `14` §4.3 | `net-travel.json` | `bash scripts/rea-scenario.sh https://travel.yassir.com/ .rea/net-travel.json 7000` |
| Pre-production host called from production | `14` §4.2 | `net-delivery.json` | `bash scripts/rea-scenario.sh https://delivery.yassir.com/auth .rea/net-delivery.json 7000` |
| Storage **key names**, fonts, third-party list | `02` §4, `14` §4.5–4.7 | `web-*.json`, `net-marketing.json` | `bash scripts/rea-inspect.sh <url> .rea/web-x.json` |
| **Response header values** (HSTS, CSP, `x-served-by`, `x-cache`) | `02` §4 | *not in the archive* — captured by live `curl -I`; REA scenarios retain header names only | `curl -sI https://delivery.yassir.com/auth` (values change over time; re-check before quoting) |
| APK identity: version, ABI, SDK range, signer, permissions | `02` §1.1, dossier §Identity/§Permissions | the APK + `apk-manifest.json` | `aapt dump badging` · `apksigner verify --print-certs` |
| APK components, exported flags, meta-data, deep links | dossier §Components/§Deep links | the APK | `aapt dump xmltree <apk> AndroidManifest.xml` |
| Mobile endpoints, socket namespaces/rooms, i18n drift, packages | `02` §9, `05` §2.0/§4, dossier | `apk-summary.json` | `unzip -o <apk> 'assets/*' -d .rea/apk-extract/<app>` then `node scripts/analyze-apk.mjs` |
| Android runtime availability | `13` V17, `14` §6 | `adb-device.json` | `npx rea-agents@6.7.0 inspect-adb-device emulator-5554 --format json` |
| Binary availability / coverage | `16` §1–§2, `13` V24 | `apk-manifest.json`, `mirror-probe.json` | `node scripts/fetch-apks.mjs` · `node scripts/probe-mirrors.mjs` |
| Current build identity, SDK range, splits | `02` §1.2–1.3, dossiers §Device build | `device-build*.json` + pulled APKs | `bash scripts/probe-device.sh [package]` · `adb shell pm path` + `adb pull` · `aapt dump badging` |
| Framework / SDK stack of the current builds | `02` §1.2–1.3, `13` V26/V29 | `classes*.dex` strings | `cat .rea/apk-extract/{rider,driver}-device/classes*.dex | strings -a \| grep -c 'androidx/compose'` |
| Service hosts and deep links (current builds) | `05` §2.0b–2.0c, dossiers | dex strings + manifest | `aapt dump xmltree <base.apk> AndroidManifest.xml` · `strings` on dex |
| Live product surface | `02` §1.2–1.3, `13` V27 | cropped screenshots + `device-build*.json` label counts | `adb exec-out screencap -p` · `uiautomator dump` |
| Arabic / RTL behaviour | `02` §1.2–1.3, `13` V30, dossiers | `research/assets/rider-device-home-ar.png` + local UI dumps | `adb shell cmd locale set-app-locales <pkg> --locales ar` (app stopped) → relaunch → capture → restore the original locale |
| Native layer structure (sockets, TLS, integrity, SDK ownership) | `05` §2.0b–c/§4, `03` §3, `13` V31 | `native-summary.json` | `dexdump -d` on `classes*.dex`; `aapt dump xmltree <apk> res/xml/network_security_config.xml` |
| Harness integrity | `13` V19 | the YAML files | `python3 scripts/check-contracts.py` |
| Prototype rendering | `13` V9/V12 | `research/assets/proto-*.png`, `proto-*-rtl/light` | headless Chromium command in `13` §6 |
| Prototype interaction behaviour | `13` §2 (T1–T9) | *not snapshotted* — browser-use session results, re-runnable | serve + replay the steps in `13` §2 |
| Market size, funding, store copy | `00`, `01`, `02` §1, `sources.md` §1–§3 | *cited URLs only*, no snapshot | re-open the URL (dated in `sources.md`) |

## 4. Known gaps and reconciliations

| Item | State |
|---|---|
| `scn-mobility.json` | Extra capture, never cited. Kept as a replayable artifact; not load-bearing |
| Response-header **values** | Re-runnable, not archived — the only major claim class without a stored artifact |
| Play listing metrics | Cited to live URLs; numbers drift, so treat as dated |
| Prototype test log T1–T9 | Results quoted from a live browser session; artifacts are renders only |
| Six of eight binaries | Not on Aptoide; APKPure blocks automated access; Express delisted from Play. Probe log and per-app closure route: [`16-binary-coverage.md`](16-binary-coverage.md) |
| Device screenshots | Cropped copies in `research/assets/`; uncropped frames and UI dumps stay local (`.rea/device/`, git-ignored) because they contain the owner's street-level location (rider) and name/phone/vehicle (driver) |

### Mismatches found while building this index (2026-10-23)

1. **`analyze-web-bundle` was reported as abandoned** in `14` §2, but `.rea/mobility-bundle.json` exists with
   `completeness.status = "complete"` (22 scripts, 0 parse failures, 540,125 AST nodes). The report now reflects the
   re-run and its findings (§4.9).
2. That completed analysis exposed a host the package did not mention — a dedicated identity service,
   **`one-user.yassir.io`** (`/api/auth/tokens/refresh`, `/api/auth/one-user/profile`,
   `/api/auth/one-user/authenticate`) — plus IP geolocation via `get.geojs.io`. Corrected in `02`, `03`, `04`, `05`.
3. `14` §3's capture inventory listed 7 evidence bundles; there are 10 Evidence envelopes on disk plus one derived
   analysis. Inventory updated.

## 5. What is deliberately absent

- No request or response bodies, no tokens, no key values, no personal data, no decompiled source.
- No private or authenticated surface.
- No artifact whose acquisition would require bypassing an access control.
