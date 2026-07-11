---
title: Localization
status: draft
last_updated: 2026-07-11
---

# Localization

Multi-language support across all clients with currency + date localization.

---

## Supported Languages (V1)

| Code | Language | Direction | Pri |
|------|----------|-----------|-----|
| `en` | English | LTR | Primary |
| `ar` | Arabic | **RTL** | High |
| `fr` | French | LTR | Medium |
| `es` | Spanish | LTR | Medium |
| `id` | Indonesian | LTR | Medium |

## Future Roadmap

| Code | Language | Notes |
|------|----------|-------|
| `pt` | Portuguese | BR + PT |
| `sw` | Swahili | East Africa |
| `ur` | Urdu | Pakistan |

## Architecture

Single source of truth: JSON files per language, load via i18n. Naming convention:

```
apps/<app>/i18n/
  en.json
  ar.json
  fr.json
```

Backend returns canonical codes (e.g., `trip-not-found`). Frontend maps to localized string.

## File Structure

```json
// en.json
{
  "app":  { "name": "UberCole", "tagline": "Ride anywhere" },
  "auth": {
    "welcome": "Welcome back",
    "login": "Sign In",
    "register": "Create Account"
  },
  "trip": {
    "request": "Request ride",
    "matched": "Driver is on the way",
    "rate-driver": "Rate your driver",
    "errors": {
      "no-driver": "No drivers available right now",
      "payment-failed": "Payment couldn't be processed"
    }
  },
  "currency": {
    "USD": { "symbol": "$", "code": "USD", "decimal": ".", "thousand": "," }
  }
}
```

## RTL Support

For Arabic (`ar`):

- Layout mirrors via `I18nManager`
- Tailwind: `[dir="rtl"]` selectors
- Icons: arrows flipped where directional

```css
[dir="rtl"] .chevron-right { transform: rotate(180deg); }
```

Components positioned with logical CSS properties (`margin-inline-start` etc.).

## Currency

Per region:

| Region | Currency | Symbol |
|--------|----------|--------|
| US | `USD` | $ |
| EU | `EUR` | € |
| UK | `GBP` | £ |
| Algiers | `DZD` | دج |
| Saudi Arabia | `SAR` | ر.س |
| UAE | `AED` | د.إ |
| Indonesia | `IDR` | Rp |
| Egypt | `EGP` | £ |

### Formatting

| Currency | Example |
|----------|---------|
| `USD` | $5.99 |
| `SAR` | 5.99 ر.س |
| `DZD` | 1 200,00 DA |
| `IDR` | Rp 15.000 |

`Intl.NumberFormat` handles:

```ts
new Intl.NumberFormat('ar-DZ', { style: 'currency', currency: 'DZD' })
  .format(1000)  // "1.000,00 دج"
```

## Date / Time

Use `Intl.DateTimeFormat`:

```ts
new Intl.DateTimeFormat(userLocale, { dateStyle: 'medium', timeStyle: 'short' })
  .format(tripDate);
// en: "Jan 11, 2026, 5:42 PM"
// ar: "١١‏/٠١‏/٢٠٢٦ ٥:٤٢ م"
```

Calendar: Gregorian only in V1.

## Timezones

Stored as UTC in DB. Rendered in user's timezone.

## User-Selected Locale

- Default: browser/expo locale
- User can override in Settings
- Stored in user profile (`preferredLocale`)
- Server respects `Accept-Language` if not set

## Translation Workflow

1. Strings added to `en.json` (source of truth)
2. CI check: every `en.json` key has translations in all locales (or marked as TODO)
3. Translators (V2): provide translated JSON
4. Build embeds all locales; client picks at runtime

## Date Inputs

- Use `expo-date-time-picker` (fully localized)
- Web: native `<input type="date">` (browser-localized)

## Number Inputs

- Phone:ITU-E.164 format (`+213xxxxxxxxx` for Algeria)
- Currency: locale-decimal aware

## Email/SMS Templates

Backend templates use the same i18n. Stored in `apps/backend/src/i18n/`.

## Testing

- Each locale: smoke test (login, request trip, view trip summary)
- Visual regression for RTL layout (Playwright)
- Currency formatting verified per region

## Related

- [[UX]]
- [[Accessibility]]
- [[CodingStandards]]
