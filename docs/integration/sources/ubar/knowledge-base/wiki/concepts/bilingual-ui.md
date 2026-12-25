---
tags: [concept, i18n, l10n, fr, ar, rtl, dzd, fr-dz, accessibility]
sources: [youtube-tutorial-yumya.md]
created: 2026-06-21
updated: 2026-06-21
---

# Bilingual UI (French + Arabic, RTL)

[[Ubar]] is bilingual on every screen: French (default) and Arabic, with full RTL layout support for Arabic. Currency is hardcoded to the Algerian Dinar (DZD) and displayed with the `fr-DZ` locale (`1 200 DA`). This page documents the technical shape of that choice.

See also: [[Ubar]] §1.3 and §2.1 (G-04), [[Wilaya-Commune]] (bilingual place names), [[SPECIFICATION]] NFR-08.

## Languages

| Locale | Direction | Role |
|---|---|---|
| `fr` (French) | LTR | Default; official commercial / administrative language; widely used in urban Algeria. |
| `ar` (Arabic) | RTL | Default for users who prefer Arabic; Modern Standard Arabic used in UI strings (Darija dialect is a v1.1+ question). |

Persian / Berber (Tamazight) are out of scope for v1.0. (See [[SPECIFICATION]] §9 non-goals.)

## i18n library

**i18next + react-i18next** in both apps. Chosen because:

- Mature, small, framework-agnostic core, well-supported by Expo + React Native + React.
- Built-in plural rules, interpolation, and namespace splitting.
- JSON resource files (`locales/fr.json`, `locales/ar.json`) — easy to translate, easy to diff, no build step.

Naming convention is `screen.section.key`, e.g. `cart.line.empty` resolves to "Votre panier est vide" (FR) or "سلّتك فارغة" (AR).

## Locale storage

- Mobile: `i18next` is initialized from `profiles.preferred_locale` on login, falling back to `expo-localization` device locale, then `fr`.
- The user's choice persists in `AsyncStorage` and is written back to `profiles.preferred_locale` via FR-PROF-003.
- Admin web: same library, persisted in `localStorage`.

## RTL support

React Native's `I18nManager` is the official lever:

```ts
import { I18nManager } from 'react-native';

if (locale === 'ar' && !I18nManager.isRTL) {
  I18nManager.forceRTL(true);
  // expo-router reloads the root on next launch
}
```

Combined with **Nativewind** (ADR-005) which uses Tailwind's logical properties (`ms-2` instead of `ml-2`, `ps-4` instead of `pl-4`), the layout flips without per-component work. The same component renders correctly in LTR French and RTL Arabic.

A few caveats:

- `Text` alignment defaults to the locale's natural direction.
- Icons that imply direction (chevrons, back arrows) are swapped via `transform: [{ scaleX: isRTL ? -1 : 1 }]`.
- Numeric inputs (`phone`, `quantity`) stay LTR even in Arabic locale — Algerian users expect this.

## Currency display

Single currency: **Algerian Dinar (DZD)**, displayed `1 200 DA` (`fr-DZ` locale). No decimals, non-breaking space (`U+00A0`) as thousands separator, currency suffix `DA` (the local abbreviation for *Dinar Algérien*).

```ts
const fmt = new Intl.NumberFormat('fr-DZ', {
  style: 'decimal',
  maximumFractionDigits: 0,
});
const display = `${fmt.format(amountDzd)} DA`;
// 1200 -> "1 200 DA"
// 25000 -> "25 000 DA"
```

`price_dzd`, `subtotal_dzd`, `delivery_fee_dzd`, `total_dzd`, `cod_amount` are all stored as `integer` DZD in Postgres. The client formats; the server never sends formatted strings.

Dates and times use `fr-DZ` or `ar-DZ` `Intl.DateTimeFormat`:

- French: `21 juin 2026 à 14:32`
- Arabic: `21 يونيو 2026، 14:32`

## Phone numbers

Algerian local format is 10 digits starting with `0[5-7]` (Mobilis `05`, Djezzy `07`, Ooredoo `06`). The DB stores the local form; the UI displays it as `0X XX XX XX XX`. International form (`+213…`) is used in URLs and the rare cross-border SMS handoff.

Validation regex (NFR-08 implicit, FR-ADDR-002 explicit): `^0[5-7]\d{8}$`.

## Place names

Wilayas and communes ([[Wilaya-Commune]]) have `name_fr` and `name_ar` columns. The picker shows the user's-locale name with the other in parentheses on first hover for cross-checking.

## Numbers in Arabic locale

`Intl.NumberFormat('ar-DZ')` produces Eastern Arabic digits by default (`١٢٣`). We explicitly override to Western Arabic digits with `numberingSystem: 'latn'` to match what Algerian users see on bills and bank SMSes:

```ts
new Intl.NumberFormat('ar-DZ', { numberingSystem: 'latn', maximumFractionDigits: 0 });
```

## Accessibility (NFR-07)

- All strings live in `locales/*.json`, including `accessibility.*` keys for screen-reader labels.
- Touch targets are ≥ 44×44 pt; this is locale-independent but matters more in RTL where thumb reach differs.
- Color contrast meets WCAG AA in both themes (light-only in v1.0; dark theme is v1.1).

## File layout

```text
mobile/locales/
  fr.json
  ar.json
admin/src/i18n/
  fr.json
  ar.json
  index.ts            # i18next init
```

(Provisional paths; final structure in the repo.)

## Related

- [[Ubar]] §1.3 / §2.1 / §3 (Chahinez is bilingual FR/AR).
- [[Wilaya-Commune]] — bilingual place names.
- [[Cash on Delivery in Algeria]] — `Paiement à la livraison` / `الدفع عند الاستلام`.
- [[Decisions]] — ADR-005 (Nativewind enables logical-property layout).
- [[SPECIFICATION]] NFR-07, NFR-08.
