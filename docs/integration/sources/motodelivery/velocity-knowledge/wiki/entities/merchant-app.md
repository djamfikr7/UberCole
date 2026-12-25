---
tags: [flutter, mobile, merchant]
sources: [MotoBike Delivery App Bis.md]
created: 2026-04-29
updated: 2026-04-29
---

# Merchant App

Flutter app for restaurants/stores — manage menu, process orders, view analytics.

## Features
- Menu management (add/edit/delete products)
- Order dashboard with status filtering
- Analytics: total orders, revenue, active orders, average rating
- Store profile management
- Localization: Darja (ar-DZ), French (fr-FR), English (en-US)

## Tech
- Flutter + Provider state management
- flutter_secure_storage for token storage (encrypted — correct)
- http for REST API
- socket_io_client for real-time updates
- flutter_localizations + intl for i18n
- flutter_map for map views
- ARB files: app_darja.arb, app_fr.arb, app_en.arb (~200 keys each)

## Location
`apps/merchant/lib/` — 11 Dart files (scaffold, providers, services, models, screens, l10n)
