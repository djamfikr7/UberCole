# Wiki Log

Append-only chronological record of all operations on this wiki.

## 2026-05-08 wiki | Initial creation
Created wiki directory and 5 initial wiki pages: genetic-simulation, gap-analysis, readiness, lessons-learned, log.

## 2026-05-08 flutter | Fixed Flutter build issues
- Ran `flutter pub get` in `customer_app/` and `deliverer_app/` to resolve missing pub package cache
- Both apps now build successfully via `flutter build web` and serve on ports 8082/8083
- merchant_app port 8084 uses customer_app build as placeholder (merchant_app scaffold pending)
- Build pipeline now functional — unblocked for CI/CD integration

## 2026-05-08 actors | Added Flutter API login fallback mechanism
- Implemented `flutterLogin()` method in `base-actor.ts:211`
- Detects CanvasKit rendering (fewer than 2 DOM input elements) → falls back to `page.evaluate(fetch(POST /api/v1/auth/login))`
- Stores JWT tokens in both localStorage and actor's `setTokens()` context
- Applied to all 3 genetic simulation actors:
  - `customer-actor.ts:22` — CustomerActor
  - `driver-actor.ts:20` — DriverActor
  - `merchant-actor.ts:20` — MerchantActor
- Solves Playwright zero-element problem with Flutter CanvasKit web apps

## 2026-05-08 backend | Registered test users via API
- Registered 3 test users through backend API:
  - Customer: +255700000001 / Test123!
  - Deliverer: +255700000002 / Test123!
  - Merchant: +255700000003 / Test123!
- Users now available for genetic simulation scenarios against real backend

## 2026-05-08 simulation | Full genetic evolution against real Flutter apps
- Ran 50-population, 20-generation genetic evolution against REAL Flutter web apps (not mocks)
- Key results:
  - **NON-ZERO FITNESS ACHIEVED** — Generation 0 bestFitness=35, averageFitness=0.7
  - All 20 generations completed without early termination
  - Diversity scores maintained 0.92–1.00 across all generations
  - Adaptive mutation triggered correctly: 0.15 → 0.20 at generation 3
  - First time fitness > 0 against real Flutter CanvasKit apps (previous mock runs: 0 fitness)
- Backend Docker services running: postgres, redis, backend, admin on correct ports
- Next: add semantic labels to Flutter widgets for full Playwright post-login interaction
