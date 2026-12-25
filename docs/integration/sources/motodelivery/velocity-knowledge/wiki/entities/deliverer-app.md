---
tags: [flutter, mobile, deliverer]
sources: [MotoBike Delivery App Bis.md, README.md]
created: 2026-04-29
updated: 2026-04-29
---

# Deliverer App

Flutter app for motorbike riders — accept orders, GPS tracking, earnings dashboard.

## Features
- Toggle online/offline status
- Receive new order notifications via WebSocket with 30s accept timeout
- GPS location tracking every 5 seconds
- Status updates: Pick Up → In Transit → Near Destination → Delivered
- Earnings dashboard with daily breakdown
- Daily settlement and fee clearance
- 8 screens: home, orders, order_detail, earnings, settlement, profile, login, register

## Tech
- Flutter + Provider
- geolocator for GPS
- socket.io-client for WebSocket
- shared_preferences for token storage (plaintext)
- No offline-first or encrypted local DB (blueprint gap)
- No biometric auth

## Location
`deliverer_app/lib/` — 23 Dart files
