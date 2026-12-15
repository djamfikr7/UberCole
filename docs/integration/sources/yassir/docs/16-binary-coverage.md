# 16 · Binary Coverage & Acquisition Log

> **Short answer: no — 2 of 8 binaries are covered by analysis, 6 are metadata-only.**
> This page records exactly which, why, and what would close each gap. Probe data:
> [`.rea/mirror-probe.json`](../.rea/mirror-probe.json) (regenerate: `node scripts/probe-mirrors.mjs`);
> download receipts: [`.rea/apk-manifest.json`](../.rea/apk-manifest.json) (`node scripts/fetch-apks.mjs`).

## 1. Coverage matrix

| # | App | Package | Play listing | Binary held | Analysed | Evidence grade for this app |
|---|---|---|---|---|---|---|
| 1 | Yassir — Ride, Eat & Shop (rider) | `com.yatechnologies.yassir_rider` | 200 | **yes — 2 builds**: 1.3.82 (mirrored) + **4.19.1 (device pull, 2026-10-23)** | **yes** — [dossier](dossiers/com.yatechnologies.yassir_rider.md) | identity, manifest, endpoints, socket, deep links `[E]`; **current build is native** (`02` §1.2) |
| 2 | Yassir Driver (chauffeur) | `com.yatechnologies.yassir_driver` | 200 | **yes — 2 builds**: 1.3.11 (mirrored) + **2.58.0 (device pull, 2026-10-23)** | **yes** — [dossier](dossiers/com.yatechnologies.yassir_driver.md) | + source map for 1.3.11; **current build is native** (`02` §1.3); host-hygiene finding (`05` §2.0c) |
| 3 | Yassir Courier Partner | `com.yatechnologies.yassirfoodpartner` | 200 | no | no | store metadata only `[E]` |
| 4 | Yassir Store for Merchants | `com.yatechnologies.yassirfoodrestaurant` | 200 | no | no | store metadata only `[E]` |
| 5 | Yassir Cash Agent | `com.yatechnologies.fs.agent` | 200 | no | no | store metadata only `[E]` |
| 6 | Yassir Express (legacy) | `com.yatechnologies.yassirfoodclient` | **404** | no | no | **delisted from Play** `[E]` |
| 7 | Kool Delivery | `com.mohamedhadiji.kool` | 200 | no | no | store metadata only `[E]` |
| 8 | Yara | `com.yatech.yara` | 200 | no | no | existence only `[E]` |

**What "metadata-only" means:** package id, install count, rating, last-updated date and the store's own capability
blurb. No manifest, no permissions, no endpoints, no SDK inventory. Nothing in `02` §9, `05` §2.0 or the dossiers
applies to them by extension — those are facts about rider and driver builds only.

## 2. Probe results (2026-10-23)

Five sources, one row per missing package. `404` and `403` are answers; `fetch failed` is a network/timeout failure at
probe time and is not evidence of absence.

| Package | Aptoide app | Aptoide search (exact hits) | APKPure | APKCombo | Play page |
|---|---|---|---|---|---|
| `…yassirfoodpartner` (courier) | 404 | 0 | **403** (blocked) | fetch failed | 200 |
| `…yassirfoodrestaurant` (merchant) | 404 | 0 | **403** (blocked) | fetch failed | 200 |
| `…fs.agent` (cash agent) | 404 | 0 | **403** (blocked) | fetch failed | 200 |
| `com.mohamedhadiji.kool` | 404 | 0 | **403** (blocked) | fetch failed | 200 |
| `com.yatech.yara` | 404 | 0 | fetch failed | fetch failed | 200 |
| `…yassirfoodclient` (express) | 404 | 0 | fetch failed | fetch failed | **404** |

**Controls** (so a 404 can be read as "delisted", not "probe broken"): `yassir_rider` → 200, `yassir_driver` → 200 on
the same Play endpoint, while `yassirfoodclient` → 404 in **both** `gl=DZ` and `gl=US`.

### What this establishes

1. **Aptoide serves only 2 of 8.** The app-get endpoint 404s for the other six, and a package-name search returns zero
   exact matches — the other hits were unrelated apps, so the mirror is not a general Yassir source.
2. **APKPure blocks automated access** (403 for four packages) — not a coverage statement about Yassir.
3. **Google Play no longer lists `com.yatechnologies.yassirfoodclient`.** In `02` §1 that row said "still distributed";
   it is now corrected to "delisted (404)". The legacy Express binary is therefore only reachable from third-party
   mirrors or from devices that still have it installed.
4. **Everything else is alive on Play**, so the gap is acquisition, not existence.

## 3. Why the gap exists

- **Play does not serve APK files to anonymous clients.** Without an authenticated Play session (or a device pull),
  there is no legitimate first-party route.
- **Mirror economics cut against small regional apps.** Aptoide keeps what its users upload; APKPure's edge blocks
  non-browser clients; Uptodown generates download URLs through JavaScript behind a token (documented failure in
  `14` §6 history).
- **Courier/merchant/agent are low-install, role-specific apps**, exactly the ones least likely to be mirrored.

## 4. What would close each gap

| Gap | Cheapest legitimate route | Effort |
|---|---|---|
| Courier, Merchant, Cash Agent, Kool, Yara | Install from Play on the emulator (`adb install` via Play, or a device with the app) then `adb shell pm path <pkg>` + `adb pull` | ~10 min per app, needs a Play-enabled device/account |
| Express (delisted) | Ask the owner for the build, or use a device that still has it installed | owner-dependent |
| Current versions of rider/driver (4.18.2 vs 1.3.82/1.3.11) | Same device-pull route — the mirrored builds are 2019–2021 vintage | ~5 min per app |
| Native behaviour for any of them | JADX on the pulled APK, then the runbook's static pass | hours, per app |

`[P]` If the package is ever shared beyond this dossier, the device-pull route is the one to document, because it is
rooted in a licence the user already holds rather than in a third-party redistribution.

## 5. Reproduce

```bash
node scripts/fetch-apks.mjs      # 8 packages → .rea/apk-manifest.json (2 cached, 6 not_found)
node scripts/probe-mirrors.mjs   # 5 sources × 6 packages + controls → .rea/mirror-probe.json
```

Both scripts are read-only against public endpoints, download nothing except the two APKs already analysed, and record
status codes rather than content. A `fetch failed` row is a transient network result — re-run before drawing a
conclusion from it.

## 6. Honest summary

- **Mobile coverage is 25% by count** (2 of 8 apps), but both ride-hailing apps are covered in **both generations** —
  mirrored 1.3.x and the current 4.19.1 / 2.58.0 pulled from an authorised device. Those two apps bracket the whole
  loop (demand and supply), which is why they were prioritised.
- The six uncovered apps are **named, located and monitored**, not unknown: we know their package ids, their Play
  status and the exact reason no binary is in hand.
- No claim in this package is extended to an app that was not analysed; §1's matrix is the boundary.

## 7. What is still missing, exactly

Grouped by what it blocks. "Ceiling" is the strongest evidence grade any claim in that area can carry today.

| # | Gap | What it blocks | Ceiling today | Prerequisite | Effort |
|---|---|---|---|---|---|
| 1 | **Six Android binaries** (courier, merchant, agent, kool, yara, express) | Per-app manifest, permissions, endpoints, SDK inventory, deep links; the courier and merchant flows in `07` stay reconstructed | listing copy only | A **Play-enabled device** (this machine's AVD is an AOSP `sdk_gphone64` image without Play) → `adb shell pm path` + `adb pull` | ~10 min/app |
| 2 | **iOS** (no IPA at all) | Any iOS behaviour: APNs vs FCM, payment SDK, review constraints, iOS-specific UI | none | Owner-supplied IPA / TestFlight access | hours + authorization |
| 3 | **Current build versions** — rider **and** driver **closed** (4.19.1 and 2.58.0 pulled 2026-10-23) | Nothing on the ride pair; other six apps remain metadata-only | `[E]` for all four ride-pair builds | n/a | — |
| 4 | **Native layer semantics** — partially closed: `dexdump` structure + strings done (socket managers, integrity gate, SDK ownership, TLS posture) | Readable code logic: token attachment, re-subscription timing, `trips/extension` payload, map-key restrictions | `[E]` structure / `[I]` behaviour | JADX (not installed) or an authenticated capture | 2–4 h |
| 5 | **Authenticated capture** (never attempted, by design) | Request/response payload shapes (AsyncAPI models them as open objects), server-side limit enforcement, dispatch algorithm, admin/RBAC detail (50%), Kafka reality (55%) | `[I]` / pattern | Test credentials **and** written authorization | half a day |
| 6 | **Runtime device run** — **closed for both ride apps** | Rider and driver home surfaces observed on a live device. Arabic UI and payment flows still untested | `[E]` for observed screens; `[I]` for untapped flows | Tap through Arabic and 3DS flows on the device | ~1 h |
| 7 | **Web evidence depth** | Response-header **values** (curl-only), dated Play metrics, prototype interaction logs, second geography/session | `[E]` but not archived | re-run `curl -I`, re-capture, or a second market | minutes each |

Items **6** and **7** are closable from this machine today (6 is already closed for both ride apps via the owner's
device); **1** needs a Play-enabled device; **2** and **5** need the rights holder; **4** needs one tool install.

### What this does *not* block

The deliverable itself — the numbered research set (`00`–`16`), a source list, an evidence index, a design system, a
verified prototype, three machine-readable contracts and two dossiers — is complete and internally graded. The gaps
above limit the **depth of claims about the six unanalysed apps, iOS, and the native/server layers**; they do not
leave any promised artifact missing.

