---
tags: [flutter, mobile, customer]
sources: [MotoBike Delivery App Bis.md, README.md]
created: 2026-04-29
updated: 2026-04-29
---

# Customer App

Flutter app for end customers — browse merchants, place orders, real-time tracking.

## Features
- Browse merchants by category, search, and location
- Add items to cart with special instructions
- Checkout with COD or Mobile Money
- Real-time order tracking with OpenStreetMap
- Rate deliverers and merchants
- 11 screens: home, cart, checkout, orders, order_tracking, profile, login, register, merchant_detail

## Tech
- Flutter + Provider state management
- flutter_map + latlong2 for maps
- socket.io-client for real-time WebSocket
- shared_preferences for token storage (plaintext — not secure)
- No offline-first SQLCipher (blueprint gap)
- No biometric auth (blueprint gap)

## Location
`customer_app/lib/` — 25 Dart files
