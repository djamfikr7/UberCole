# 11 · Redesign: "Yassir Aurora"

> A modern, Arabic-first, trust-forward design system that keeps Yassir's magenta brand equity but stops
> using it as wallpaper. Interactive proof: [`prototype/index.html`](../prototype/index.html).

## 1. Critique of the current interface

Based on the public store screenshots and live web surfaces (`research/assets/`).

| Dimension | Current | Problem | Aurora response |
|---|---|---|---|
| **Color** | Full-bleed violet canvas, magenta logo, white text | Violet is doing brand *and* background *and* CTA work, so nothing stands out; large saturated fields vibrate on OLED and raise battery cost | Deep plum-ink base; magenta reserved for **signal** (price, action, live state) |
| **Hierarchy** | Marketing-style full-bleed hero inside the app; ride tiers as a long list | The most important number (price) competes with decoration; six tiers shown at once | Map-first, **three** tiers visible, price as the largest numeral, rest behind "more options" |
| **Typography** | Four Gellix weights + three TheSansArab weights exist, but the scale is flat and numerals are not tabular | Prices and ETAs jitter; Arabic and Latin metrics don't align | Keep **Gellix + TheSansArab**, add a dual-script scale and tabular numerals |
| **Trust** | Verification, insurance and safety are invisible | Users cannot see what the platform already does | **Trust ribbon** on driver card + safety rail, always one tap |
| **Money** | Wallet is a secondary tab; no ledger view | Users don't know what they paid or why | Wallet as a first-class surface with ledger rows and price breakdown |
| **Density** | Crowded cards, small touch targets | Hard on low-end devices and for older users | 4pt grid, 44px minimum targets, progressive disclosure |
| **States** | Loading spinners, generic errors | "Couldn't reach our servers" reads as broken app `[E]` | Skeleton-first, offline ribbon, explicit retry with state |
| **Motion** | Decorative violet gradients | No functional feedback | Motion only for state change; 120/180/260 ms |

**Verdict:** the current UI is *loud but not clear*. Aurora trades decoration for legibility — which in this
market is a trust feature, not an aesthetic preference. `[P]`

## 2. Brand evolution

Keep the mark. Change its job.

| Element | Before | After |
|---|---|---|
| Mark | Magenta "Y" gradient (#FB2576 → #770653) on violet | Same mark, on ink or paper; minimum clear space = 0.5× mark height |
| Primary brand color | Violet field | **Ink plum** `#120C1A` (dark) / warm paper `#FAF6F3` (light) |
| Signal color | Violet CTA | **Magenta** `#FB2576` — actions, live state, price emphasis only |
| Secondary | — | **Mint** `#37E0AE` for money-positive, **Amber** `#FFB020` for caution |
| Gradient | Backgrounds | Only on marketing hero and the wallet card; never behind text |
| Tone | Promotional | Calm, precise, locally fluent |

**Why not abandon magenta?** Brand recall is one of Yassir's few durable assets, and magenta is instantly
recognizable across the Maghreb. The redesign's job is to make it *mean something* — action and live state —
rather than to replace it.

## 3. Principles

1. **Price before promise.** The number appears before the marketing sentence.
2. **One thumb, one decision.** Every screen has exactly one primary action in the bottom third.
3. **Trust is visible.** Verification, safety, refund policy and support SLA are UI elements, not legal pages.
4. **Works at two bars.** Offline-aware, < 150 KB critical path, skeleton-first.
5. **Arabic first, not Arabic after.** Mirror the layout, not just the text; design the Arabic screen first.
6. **Money is legible.** Tabular numerals, explicit currency, itemized breakdowns, no mystery totals.
7. **Calm by default.** Saturated color only when something is live, urgent, or monetary.

## 4. Tokens

Full implementation: [`design/tokens.css`](../design/tokens.css).

```css
/* core palette */
--ink-950:#0B0710; --ink-900:#120C1A; --ink-800:#1A1224; --ink-700:#241A31;
--paper:#FAF6F3;  --paper-2:#F1E9E3;
--signal:#FB2576; --signal-600:#D91A60; --plum:#770653;
--mint:#37E0AE;   --amber:#FFB020;  --danger:#FF5A6E; --info:#6BB8FF;

/* semantic (dark) */
--bg:var(--ink-900); --surface:var(--ink-800); --surface-2:var(--ink-700);
--text:#F6F1F4; --text-muted:#B9AEC4; --line:rgb(255 255 255 / 9%);

/* type */
--font-ar:"TheSansArab","IBM Plex Sans Arabic","Noto Kufi Arabic",system-ui,sans-serif;
--font-lat:"Gellix","Inter",system-ui,-apple-system,sans-serif;
--fs-12:12px; --fs-14:14px; --fs-16:16px; --fs-18:18px;
--fs-22:22px; --fs-28:28px; --fs-36:36px; --fs-48:48px;
--num: "tnum" 1, "lnum" 1;

/* space: 4pt grid */
--s-1:4px; --s-2:8px; --s-3:12px; --s-4:16px; --s-5:20px; --s-6:24px; --s-8:32px; --s-10:40px; --s-12:48px;

/* radius & elevation */
--r-sm:10px; --r-md:14px; --r-lg:20px; --r-xl:28px; --r-pill:999px;
--e-1:0 1px 2px rgb(0 0 0 / .24);
--e-2:0 8px 24px -12px rgb(0 0 0 / .55);
--e-3:0 24px 48px -24px rgb(0 0 0 / .65);

/* motion */
--t-fast:120ms; --t-base:180ms; --t-slow:260ms;
--ease:cubic-bezier(.2,0,0,1); --spring:cubic-bezier(.16,1,.3,1);
```

### Type scale & numerals

**Observed in production** `[E]`: **Gellix** (Latin; Regular/Medium/SemiBold/Bold) and **TheSansArab**
(Arabic; Light/Plain/Bold). Aurora **keeps both** — the typefaces are not the problem. The problems are:

1. too many weights used at similar sizes, flattening hierarchy;
2. no tabular numerals, so prices and ETAs shift as digits change;
3. Arabic line-height set like Latin, which crowds diacritics and ascenders.

Aurora fixes the *system*, not the font: three weights per script (Regular / Medium / Bold), a 1.25 ratio,
`font-variant-numeric: tabular-nums` on every money and time element, and +4% line-height for Arabic.

| Role | Size / line | Weight | Notes |
|---|---|---|---|
| Display (price) | 36/40 | 600 | Tabular, currency suffix smaller |
| H1 (screen title) | 28/34 | 600 | |
| H2 (section) | 22/28 | 600 | |
| Body | 16/24 | 400 | 16px minimum on mobile |
| Meta | 14/20 | 400 | Muted |
| Micro | 12/16 | 500 | Labels, never for critical info |

Arabic gets **+4% line-height** and no italic (italic is not idiomatic in Arabic UI).

## 5. Layout

```
┌──────────────────────────────────────┐
│ status bar / safe area               │
│ ┌──────────────────────────────────┐ │
│ │ contextual header (28px title)   │ │  56–64px
│ └──────────────────────────────────┘ │
│                                      │
│           PRIMARY CANVAS             │  map / content / list
│         (map or scroll region)        │
│                                      │
│ ╭──────────────────────────────────╮ │
│ │ bottom sheet (3 detents)         │ │  peek 28% · half 55% · full 92%
│ │  • primary action (pill, 56px)   │ │
│ │  • secondary links (text)        │ │
│ ╰──────────────────────────────────╯ │
│ tab bar (5 max, 56px + safe area)    │
└──────────────────────────────────────┘
```

- **Grid:** 4pt; content gutter 16px; card padding 16–20px.
- **Sheet detents:** peek (glance), half (decide), full (configure). Never a fourth.
- **Tab bar:** Home · Rides · Food · Wallet · Account. Market-specific tabs replace "Food" (e.g. "Market").
- **RTL:** logical properties only (`margin-inline-start`), mirrored chevrons, map controls swap sides, but
  **numbers stay LTR** and phone numbers render LTR inside RTL text.

> This is not hypothetical: the production rider app was observed reversing delivery windows in Arabic
> (`26 - 36 min` → `د 36 - 26`) during the device pass — see [`13`](13-validation-and-limitations.md) V30 and the
> rider dossier. Two-way numeric ranges are the exact case Aurora's isolated-number rule protects.

## 6. Components

| Component | Anatomy | Rules |
|---|---|---|
| `ServiceTile` | icon + label + one-line state ("4 min") | Max 4 visible; overflow into "More" |
| `LiveCard` | live pill · title · ETA · primary action | Only one per screen; magenta border |
| `RideTierCard` | icon · name · seats · ETA band · price · selection ring | 3 visible; "More options" discloses rest |
| `PriceBreakdown` | line items · total · policy note | Always itemized; no rounded total without explanation |
| `DriverCard` | photo · name · rating · trips · plate · trust ribbon | Trust ribbon = identity + vehicle + insurance |
| `SafetyRail` | SOS · share · support | Persistent during trip, 48px targets |
| `MapSheet` | map · detents · drag handle | Map never fully covered; keeps context |
| `WalletHero` | balance · currency · 3 actions | Balance is the largest number in the app |
| `LedgerRow` | icon · label · amount · time · ref | Amount right-aligned, sign explicit (+/−) |
| `SavingsGoal` | name · progress ring · target · release | No interest language |
| `OrderTracker` | 4-step timeline · courier · ETA | Steps are honest (no fake 10-min promises) |
| `MerchantOrderCard` | #id · items · total · timer · action | Accept/reject within 90s |
| `AgentMap` | pins · float status · distance | Float status is part of the pin |
| `PolicyCard` | rule · limit · used | Used in Business |
| `AssistantDock` | mic · hint · state | Push-to-talk, never auto-books |
| `OfflineRibbon` | icon · "Offline — showing saved data" | Replaces spinners |
| `StatusPill` | dot · label | `live` / `scheduled` / `pending` / `failed` |

**Spacing rule:** a card has one job. If a card needs two primary buttons, it is two cards.

## 7. Screen redesigns

### 7.1 Home — "Today", not a catalogue

```
┌────────────────────────────────────────┐
│  Good evening, Amine        [bell]     │
│                                        │
│  ╭──────────────────────────────────╮  │
│  │ ● LIVE  ·  Ride in progress      │  │  ← only if active
│  │ Karim · 4 min away     [Track]   │  │
│  ╰──────────────────────────────────╯  │
│                                        │
│  Where to?                    [mic]    │  ← voice-first entry
│  ╭──────────────────────────────────╮  │
│  │ 🔍  Search a place or landmark   │  │
│  ╰──────────────────────────────────╯  │
│                                        │
│  [Ride]   [Food]   [Market]   [Travel] │  ← 4 tiles, one line each
│                                        │
│  ╭──────────────────────────────────╮  │
│  │ Wallet       1,250 DZD   [Top up]│  │
│  │ ▸ 3 rides left on your Pass      │  │
│  ╰──────────────────────────────────╯  │
│                                        │
│  For you                               │
│  ╭────────────╮ ╭────────────╮         │
│  │ 20% off    │ │ Airport    │         │
│  │ first order│ │ transfer   │         │
│  ╰────────────╯ ╰────────────╯         │
└────────────────────────────────────────┘
```

Changes vs. today: no full-bleed marketing hero, one live card, voice entry, wallet strip with Pass balance,
exactly two promos.

### 7.2 Ride booking — price is the hero

```
┌────────────────────────────────────────┐
│  ←   Algiers Centre → Airport          │
│  ╭──────────────────────────────────╮  │
│  │              MAP                 │  │
│  │        (route + driver pins)     │  │
│  ╰──────────────────────────────────╯  │
│  ╭──────────────────────────────────╮  │
│  │  Classic          ~18 min        │  │
│  │  1,850 DZD        [selected]     │  │
│  │  ─────────────────────────────   │  │
│  │  Comfort          ~16 min        │  │
│  │  2,400 DZD                       │  │
│  │  ─────────────────────────────   │  │
│  │  More options (Space, Chrono…) ▸ │  │
│  │                                  │  │
│  │  Cash · Change payment ▸         │  │
│  │  ⓘ Price includes 100 DZD fee    │  │
│  │                                  │  │
│  │  [   Request Classic · 1,850   ] │  │
│  │  Free cancellation for 2 min     │  │
│  ╰──────────────────────────────────╯  │
└────────────────────────────────────────┘
```

Changes: three tiers instead of six, ETA as a band, fee disclosure inline, cancellation window stated
**before** booking, price repeated in the button.

### 7.3 In-trip — calm, with safety always visible

```
┌────────────────────────────────────────┐
│  ● Arriving in 4 min                   │
│  ╭──────────────────────────────────╮  │
│  │              MAP                 │  │
│  ╰──────────────────────────────────╯  │
│  ╭──────────────────────────────────╮  │
│  │ [photo] Karim B.        ★ 4.87   │  │
│  │ Hyundai Accent · Blanc · 16-2345 │  │
│  │ ✓ ID  ✓ Vehicle  ✓ Insurance     │  │  ← trust ribbon
│  │ ─────────────────────────────    │  │
│  │ [Message]  [Call masked]         │  │
│  │ [Share trip]  [SOS]              │  │  ← 48px, always visible
│  ╰──────────────────────────────────╯  │
└────────────────────────────────────────┘
```

### 7.4 Wallet — the ledger is the product

```
┌────────────────────────────────────────┐
│  Wallet                                │
│  ╭──────────────────────────────────╮  │
│  │ Balance                          │  │
│  │ 1,250 DZD                        │  │  ← largest number on screen
│  │ [Top up] [Send] [Pay]            │  │
│  ╰──────────────────────────────────╯  │
│  Savings                               │
│  ╭──────────────────────────────────╮  │
│  │ Ramadan        680 / 5,000  67%  │  │
│  ╰──────────────────────────────────╯  │
│  Recent                                │
│  ─ Ride to Airport        −1,850  2h   │
│  ─ Market order           −2,340  yst  │
│  ─ Cash-in · Agent Ali    +3,000  2d   │
│  ─ Pass purchase         −4,500   3d   │
└────────────────────────────────────────┘
```

### 7.5 Driver — earnings first, offer second

```
┌────────────────────────────────────────┐
│  ● Online            Today 1,800 DZD   │
│  ╭──────────────────────────────────╮  │
│  │   NEW REQUEST          ●●●○○ 12s │  │  ← countdown, not a surprise
│  │   Pickup 3 min · 6.2 km          │  │
│  │   Trip 14 min · 22 km            │  │
│  │   1,850 DZD  (you earn 1,572)    │  │  ← net, not gross
│  │   [Decline]      [Accept]        │  │
│  ╰──────────────────────────────────╯  │
│  ╭──────────────────────────────────╮  │
│  │ Today: 9 trips · 82% accept      │  │
│  │ Cash owed to Yassir: −420 DZD    │  │  ← no surprises at week end
│  ╰──────────────────────────────────╯  │
└────────────────────────────────────────┘
```

### 7.6 Business — policy made visible

```
┌────────────────────────────────────────┐
│  Acme SARL · October            [⋯]    │
│  Budget  ███████░░░  68%  (340k/500k)  │
│  ────────────────────────────────────  │
│  Team (24)                 [Invite]    │
│  A. Benali     42 rides   18,400 DZD   │
│  S. Haddad     11 rides    5,200 DZD   │
│  ────────────────────────────────────  │
│  Policy: Classic & Comfort · 06–23h    │
│  Out-of-policy requests: 3  [Review]   │
└────────────────────────────────────────┘
```

## 8. Content design

| Context | Wrong | Right |
|---|---|---|
| No supply | "No drivers available" | "No Classic nearby. Comfort is 4 min away, or schedule for 07:30." |
| Payment failed | "Transaction error" | "Your bank declined the payment. Pay with cash or try another card." |
| Driver cancel | "Ride cancelled" | "Karim cancelled. We're finding another driver — no charge." |
| Substitution | "Item unavailable" | "Yassir replaced your milk with a same-size brand (+20 DZD). Keep or remove?" |
| Refund | "Refund processed" | "Refund of 1,850 DZD sent to your wallet. Usually instant; cards take up to 7 days." |

**Voice:** second person, present tense, no exclamation marks, no blame, always state the next action.
**Arabic:** MSA for legal/transactional, Darija for conversational microcopy (validated with native reviewers).
**French:** same register as Arabic; avoid Canadian/European idioms.

## 9. Accessibility

| Requirement | Target |
|---|---|
| Contrast | ≥ 4.5:1 body, ≥ 3:1 large text and UI boundaries |
| Touch targets | ≥ 44×44 px, ≥ 48 px for safety actions |
| Dynamic type | Support 200% without layout break |
| Screen readers | Every map state has a text equivalent ("Driver 400 m away, turning onto Rue Didouche") |
| Reduce motion | Respect `prefers-reduced-motion`; no essential info in animation |
| Color independence | Status uses icon + text, not color alone |
| Keyboard | Full focus order on web, visible focus ring at 0.4 opacity signal |
| RTL | Logical properties; no `left/right` in component code |

## 10. Performance budget

| Metric | Budget |
|---|---|
| Critical CSS | ≤ 18 KB |
| Home first render (4G, mid-tier Android) | ≤ 1.4 s |
| Home payload (JSON, gzipped) | ≤ 60 KB |
| Map tile initial | ≤ 120 KB (vector, cached) |
| Animation cost | Transform/opacity only; no layout thrash |
| Images | AVIF/WebP, ≤ 40 KB thumbnails, lazy below fold |
| Fonts | ≤ 2 files, subset Arabic + Latin, `font-display: swap` |

**Low-data mode** (auto-detected or manual): grayscale map, no hero images, text-first cards, 30% smaller payload.

## 11. Before / after summary

| Screen | Before | After | Expected effect |
|---|---|---|---|
| Home | Marketing hero, many tiles | One live card, voice entry, wallet strip | Faster time-to-action |
| Ride | 6-tier list, small price | 3 tiers, price as hero, fee disclosure | Higher request conversion, fewer disputes |
| Tracking | Map + generic sheet | Trust ribbon + safety rail | Perceived safety |
| Wallet | Secondary tab | First-class ledger + savings | Wallet adoption |
| Driver offer | Countdown ambiguous `[E]` | Server-timed countdown, net earnings | Acceptance rate |
| Merchant | Dense list, crashes `[E]` | Timer, one action, offline queue | Fewer rejected orders |
| Business | Dashboard | Policy + budget + out-of-policy review | Enterprise readiness |

## 12. Governance

1. **Tokens are the contract.** No hard-coded colors, spacing or radii in feature code.
2. **One component library, two runtimes.** React Native + web share token names and anatomy specs.
3. **Arabic review is a merge gate**, not a post-launch fix.
4. **Accessibility is a CI check**: contrast and target size are linted, not eyeballed.
5. **Design debt is tracked** like technical debt, with a visible burn-down.
6. **Quarterly brand audit** across 8 binaries + 6 web hosts for drift.
