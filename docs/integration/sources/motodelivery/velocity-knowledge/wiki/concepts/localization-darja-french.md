---
tags: [localization, darja, arabic, french, l10n]
sources: [MotoBike Delivery App Bis.md]
created: 2026-04-29
updated: 2026-04-29
---

# Localization Darja French

Algerian Arabic dialect (Darja) with French phonemes, RTL layout, and code-switching support.

## Language Settings
- Custom locale: ar-DZ-darja (Arabic script, embedded French terms phonetically spelled)
- Fallback: French → MSA (Modern Standard Arabic)
- Code-switching engine: inserts French for technical terms (GPS, PIN, commande)

## ARB Files
3 files with ~200 translation keys each:
- `app_darja.arb` — Algerian Arabic with French borrowings
- `app_fr.arb` — French fallback
- `app_en.arb` — English fallback

## UI Features
- RTL layout: Flutter Directionality for Arabic script
- Optional LTR for French-heavy views
- Darja notifications: friendly tone for promotions, formal for transactions
- Dates/Numbers: Gregorian calendar, DZD with French formatting (spaces, comma decimal)

## Current Coverage
- Full ARB files exist in [[Merchant App]] (`apps/merchant/lib/l10n/`)
- Copied to [[Customer App]] and [[Deliverer App]] (not yet integrated into UI)
- Darija file uses mixed Arabic/French vocabulary (intentional for Algerian market)
