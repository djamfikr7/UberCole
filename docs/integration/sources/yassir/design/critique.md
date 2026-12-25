# Design Critique — Before / After

> Method: public store screenshots (`research/assets/rider-*.png`, `driver-*.png`, `merchant-*.png`),
> live web surfaces, REA evidence (`docs/14`), and the interactive prototype. Contrast ratios are
> computed with the WCAG 2.x relative-luminance formula, not eyeballed.

## 1. What Yassir already does well (keep it)

| Strength | Evidence | Why it matters |
|---|---|---|
| A distinct, memorable mark | Magenta `#FB2576 → #770653` "Y" mark | Instant recall across the Maghreb — rare and expensive to build |
| A real dual-script type system | **Gellix** (Latin) + **TheSansArab** (Arabic) loaded in production `[E]` | Most local competitors ship one Latin face and hope |
| Map-first booking | Screenshots show map + bottom sheet | Correct pattern for a spatial product |
| Cash is a first-class option | Tier sheet shows "Cash", prices in DA | Respects the actual payment reality |
| Clear tier naming | Classic / Comfort / Space / Chrono / Women / Premium | Localized, understandable, differentiated |
| Dense operational tooling | Merchant app has accept toggle, order tabs, daily income | The basics are present |

**The redesign does not remove any of these.** It removes the *competition for attention* between them.

## 2. What is working against them

### 2.1 Colour is doing three jobs at once

The marketing surfaces use a full-bleed violet field, a magenta mark and white text. Inside the app the
same violet appears as surfaces and CTAs (`research/assets/rider-3.png`).

- When background, brand and action share one hue, **nothing signals "press me"**.
- Large saturated fields on OLED cost battery and vibrate at edges on low-end panels.
- White text on magenta measures **3.73:1** — below AA for normal text. It only passes if the text is large.

**Aurora:** ink/paper base, magenta reserved for **signal**. Dark ink on magenta measures **5.24:1** and
passes AA at normal size.

### 2.2 The price is not the hero

`rider-3.png` shows six tiers in one list, each with a small price, inside a purple frame. The rider's
actual decision — *"what will this cost and when will it arrive?"* — is visually subordinate to the
container.

**Aurora:** three tiers visible, price at 36px with tabular numerals, ETA as a range, the rest behind
"More options". The fee and cancellation window sit **above** the CTA.

### 2.3 Trust is invisible

Yassir verifies identity, vehicle, insurance and training (driver onboarding requires documents `[E]`).
None of that appears in the ride experience.

**Aurora:** a verification ribbon on the driver card — ID, Vehicle, Insurance — plus a persistent
safety rail with 48px targets. The compliance work becomes a product feature.

### 2.4 Dark patterns of omission

The current experience makes users discover policy after the fact: cancellation fees, waiting charges,
substitution rules, refund timelines. Store reviews complain about exactly these `[E]`.

**Aurora:** every policy that can cost money is stated **before** commitment, in one line, in place.

### 2.5 Typography is under-used, not wrong

The faces are good. The **system** is flat: similar sizes, no tabular numerals, Arabic line-height set
like Latin. Prices jitter as digits change; Arabic diacritics crowd.

**Aurora:** three weights per script, a 1.25 ratio, tabular numerals on every changing value, +4%
line-height for Arabic.

### 2.6 The interface is loud but not calm

Gradients, full-bleed colour and promotional density read as "marketing inside the product". In a
trust-sensitive category, calm reads as competence.

## 3. Contrast audit (Aurora)

| Pair | Ratio | Verdict |
|---|---|---|
| Body text `#F7F2F5` on ink `#0B0710` | **18.03:1** | AAA |
| Muted `#B4A8BF` on surface `#171021` | **8.21:1** | AAA |
| Ink `#190610` on signal `#FB2576` | **5.24:1** | AA (normal text) |
| White `#FFFFFF` on signal `#FB2576` | **3.73:1** | Fails AA — **do not use** |
| Mint `#37E0AE` on surface `#171021` | **10.98:1** | AAA |
| Text `#1A1224` on paper `#FAF6F3` | **16.91:1** | AAA |
| Muted `#6B5E75` on paper `#FAF6F3` | **5.61:1** | AA |
| Amber `#FFB020` on surface `#171021` | **10.14:1** | AAA |

The white-on-magenta row is the single most important number here: it is the reason every Aurora primary
button uses **dark ink on magenta**, not white.

## 4. Before / after, screen by screen

| Screen | Before | After | Mechanism |
|---|---|---|---|
| Home | Marketing hero + tile grid | Live card, one search, four services, wallet strip, two promos, recent | Removes the "catalogue" feeling; time-to-action drops |
| Ride | 6 tiers, small prices, violet frame | 3 tiers, 36px price, fee + cancellation inline | Decision clarity; fewer price disputes |
| In-trip | Map + sheet | Trust ribbon + 4 safety actions + timeline | Perceived safety |
| Food | Order-first | Store-first with honest ETA + substitution policy | Fewer failed deliveries |
| Wallet | Secondary tab | Balance hero + ledger + savings + agent float | Wallet adoption |
| Driver | Earnings + on/off | Offer countdown + **net** fare + cash owed | Acceptance rate, fewer "offer vanished" complaints |
| Business | Dashboard | Budget bar + policy + out-of-policy queue + invoice | Enterprise readiness |
| System | — | Tokens, type, components, motion, bidi rules | Consistency across 8 binaries |

## 5. What not to change

1. **The mark.** Keep the magenta "Y". It is the most valuable visual asset the company owns.
2. **The tier names.** They are locally meaningful. Only the *presentation order* changes.
3. **Cash.** Do not hide it behind "more payment options". It is the default in many markets.
4. **Map-first.** Do not replace the map with a form. The map *is* the product's mental model.
5. **The Arabic voice.** Keep Darija in conversational microcopy; do not "MSA-ify" everything.

## 6. Deliberate trade-offs

| Decision | Cost | Why it is worth it |
|---|---|---|
| Dark-first | Some users expect light; marketing looks different | Night driving, OLED battery, premium feel, better map legibility |
| Magenta used sparingly | Less brand colour on screen | Creates hierarchy and makes the brand colour mean something |
| Three tiers visible | Less choice at a glance | Faster decisions, fewer abandoned quotes |
| Honest ETAs (ranges) | Looks less precise | Precision that is wrong destroys trust faster than a range |
| No gradients on content | Less "designed" at first glance | Legibility at 2 bars, on a 2 GB Android |
| Visible verification | Exposes compliance gaps if a document expires | Forces the platform to be as good as it claims |

## 7. Evidence of the before state

| Asset | What it shows |
|---|---|
| `research/assets/rider-1.png` | Violet canvas, magenta mark, "ALL IN ONE APP" |
| `research/assets/rider-3.png` | Map + 6-tier list, prices at small size, purple CTA |
| `research/assets/driver-1.png` | Map, "Revenue today 1800 DA", on/off toggle |
| `research/assets/merchant-1.png` | "My Orders", accept toggle, order rows |

After state: `research/assets/proto-*.png` (home, ride, trip, food, wallet, driver, business, system,
RTL wallet, light home). Prototype: `prototype/index.html`.
