---
tags: [gaps, blueprint, implementation, business-model, revenue, web, mobile]
sources: [MotoBike Delivery App Bis.md, IMPLEMENTATION_STATUS.md, docker-compose.yml]
created: 2026-05-02
updated: 2026-05-08
---

# Implementation Gap Analysis

Gap analysis comparing the blueprint specification against actual implementation.

## Summary Gaps

| Category | Specified | Implemented | Gap % |
|----------|----------:|------------:|------:|
| Revenue Streams | 16 | 10 | 37.5% |
| Subscription Plans | 8 | 8 | 0% |
| Order States | 11 | 11 | 0% |
| Fraud Layers | 4 | 2.5 | 37.5% |
| Incentive Types | 10 | 5 | 50% |
| API Endpoints | 72 | 56 | 22.2% |
| Database Tables | ~45 | 41 | 8.9% |
| Docker Services | ~20 | 12 | 40% |

**Overall Blueprint Fidelity: ~68%**

## Web/Mobile Client Score: 6/10 (↑ from 3/10)

### Flutter Web Apps — Current Status

| App | Port | Build | Serve | Semantic Labels | Status |
|-----|------|-------|-------|-----------------|--------|
| customer_app | 8082 | ✅ `flutter build web` | ✅ Serving | ❌ Missing | CanvasKit — no DOM elements |
| deliverer_app | 8083 | ✅ `flutter build web` | ✅ Serving | ❌ Missing | CanvasKit — no DOM elements |
| merchant_app | 8084 | ⚠️ Placeholder | ✅ Serving | ❌ Missing | Uses customer_app build; scaffold pending |

### What's Working

- **Build pipeline fixed** — `flutter pub get` resolves missing pub cache, both apps build successfully
- **Serving on correct ports** — customer_app (8082), deliverer_app (8083), merchant_app placeholder (8084)
- **Login via API fallback** — genetic simulation actors authenticate against real backend via `page.evaluate(fetch(...))`
- **Backend fully integrated** — Docker services (postgres, redis, backend, admin) all running and healthy

### What's Blocking Full Playwright Interaction

Flutter web apps render using **CanvasKit** — a WebGL-based renderer that paints directly to a `<canvas>` element. This means:
- No `<input>` elements (inputs are drawn on canvas)
- No `<button>` elements (buttons are painted pixels)
- No `data-testid` attributes (not exposed to the DOM)
- Playwright's `page.locator('input')` returns 0 elements
- Playwright's `page.locator('button')` returns 0 elements

**Solution needed:** Add Flutter `Semantics` widget annotations or `SemanticsProperties` with `aria-label`/`data-testid` equivalents so that Playwright can locate and interact with Flutter widgets via accessibility tree selectors.

### Recommended Approach

```dart
// Example: expose login button to Playwright
Semantics(
  label: 'login-button',
  child: ElevatedButton(
    onPressed: () { /* login */ },
    child: Text('Login'),
  ),
)
```

Then Playwright can target: `page.locator('[aria-label="login-button"]')` or `page.getByLabel('login-button')`.

### Docker Services Status (2026-05-08)

| Service | Status | Port | Notes |
|---------|--------|------|-------|
| postgres | ✅ Running | 5432 | Healthy |
| redis | ✅ Running | 6379 | Connected |
| backend | ✅ Running | 3000 | `npm start` (was broken with nodemon) |
| admin | ✅ Running | 5173 | Vite dev server |
| matching-engine | ❌ Not started | 3002 | Build exists |
| ml-demand | ❌ Not started | 8000 | Missing DB env vars |
| ml-fraud | ❌ Not started | 8001 | Missing DB env vars |
| osrm | ❌ Not started | 5000 | Missing Algeria OSM data |
| tileserver | ❌ Not started | 8080 | Empty data dir |
| prometheus | ❌ Not started | 9090 | Config exists |
| grafana | ❌ Not started | 3005 | Datasources exist |
| jaeger | ❌ Not started | 16686 | Not instrumented |

**Running: 4/12 defined services (33%)**

### Frontend App Gaps

| App | Directory | Has Dockerfile | In docker-compose | Port | Status |
|-----|-----------|---------------|-------------------|------|--------|
| Customer App | `customer_app/` | ❌ No | ❌ Not included | 8082 | Flutter web build + serve ✅ |
| Deliverer App | `deliverer_app/` | ❌ No | ❌ Not included | 8083 | Flutter web build + serve ✅ |
| Merchant App | ❌ Missing | ❌ No | ❌ Not included | 8084 | Placeholder via customer_app build ⚠️ |
| Admin Dashboard | `admin_dashboard/` | ✅ Yes | ✅ Yes | 5173 | Running ✅ |

## Revenue Streams (16 Specified)

| # | Revenue Stream | Blueprint Rate | Status |
|---|---------------|----------------|--------|
| 1 | Merchant Commission | 15-30% (tiered) | ✅ Active |
| 2 | Merchant SaaS Subscription | $29-$299/mo | ✅ Active |
| 3 | Customer Delivery Fee | $0.50-$3.00 | ✅ Active |
| 4 | Customer Service Fee | 5-10% | ✅ Active |
| 5 | Small Order Fee | $1.00-$2.00 | ✅ Active |
| 6 | Surge Pricing | 1.2x-2.5x | ✅ Active |
| 7 | Customer Velocity Plus | $4.99/mo | ✅ Active |
| 8 | Deliverer Pro/Elite | $9.99-$19.99/mo | ✅ Active |
| 9 | Sponsored Listings | Auction PPC/CPM | ❌ Schema only |
| 10 | Display Ads | $5-$15 CPM | ❌ Schema only |
| 11 | Priority Delivery | $1.50 skip-queue | ❌ Not implemented |
| 12 | Payment Processing Markup | 0.3-0.5% | ✅ Active |
| 13 | Instant Payout Fees | $0.50 or 1% | ✅ Active |
| 14 | Data & Insights API | $0.001/request | ❌ Not implemented |
| 15 | White-Label Delivery | Contract-based | ❌ Not implemented |
| 16 | Data API (B2B) | Per-request | ❌ Not implemented |

**Score: 10/16 (62.5%)**
