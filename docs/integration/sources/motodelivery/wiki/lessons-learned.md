---
tags: [lessons, failures, debugging, production-readiness, velocity, flutter, playwright, canvas]
sources: [TAKEOVER_STATUS.md, base-actor.ts, customer-actor.ts, driver-actor.ts, merchant-actor.ts]
created: 2026-05-03
updated: 2026-05-08
---

# Lessons Learned

Every failure encountered during Velocity platform development, documented with root cause, lesson, and fix.

## Flutter CanvasKit + Playwright Integration (NEW — 2026-05-08)

**Problem:** Playwright cannot interact with Flutter web apps. `page.locator('input')` and `page.locator('button')` return zero elements. The entire UI is rendered into a single `<canvas>` element via CanvasKit (WebGL-based renderer). This means Playwright's DOM-based selectors find nothing — no login form, no buttons, no text fields.

**Root Cause:** Flutter web by default uses the CanvasKit renderer (not HTML renderer). CanvasKit paints UI directly to a WebGL canvas, bypassing the DOM entirely. The HTML renderer (`--web-renderer html`) exists but produces poor performance and layout issues.

**Lesson:**
1. Flutter CanvasKit apps are invisible to traditional DOM-based test automation tools
2. You cannot assume that "a web app is a web app" — Flutter's CanvasKit rendering creates a fundamentally different DOM structure than React/Angular/Vue apps
3. The Flutter `Semantics` widget and `SemanticsProperties` are the bridge between CanvasKit rendering and accessibility/automation tools
4. API-level fallbacks can serve as a stopgap for authentication and data operations when DOM interaction is impossible

**Fix Applied — Dual-Layer Interaction Strategy:**

1. **API Fallback for Login** (`base-actor.ts:211` `flutterLogin()`):
   - Detects CanvasKit rendering by checking if `< 2 input elements` exist on the page
   - Calls backend login API directly via `page.evaluate(fetch(...))`
   - Stores JWT tokens in both `localStorage` and actor's `setTokens()` context
   - Applied to all 3 actors: CustomerActor, DriverActor, MerchantActor

2. **Long-term solution needed** — Add `Semantics` annotations to Flutter widgets:
   ```dart
   Semantics(
     label: 'login-phone-input',
     textField: true,
     child: TextFormField(/* ... */),
   )
   ```
   This exposes `aria-label="login-phone-input"` in the accessibility tree, which Playwright can target with `page.locator('[aria-label="login-phone-input"]')`.

**Impact:** Without this fix, the genetic simulation produces zero fitness — actors cannot authenticate, so no scenarios can execute. With the API fallback, login succeeds and the simulation can achieve non-zero fitness (bestFitness=35 at generation 0 against real Flutter apps).

---

## Flutter Build: Missing Pub Cache (2026-05-08)

**Problem:** `flutter build web` failed with package resolution errors. The pub package cache was empty/missing after a fresh environment setup.

**Root Cause:** Flutter's dependency resolver (`pub`) requires a populated package cache at `~/.pub-cache/` or the project's `.dart_tool/` directory. Running `flutter pub get` downloads and caches all declared dependencies from `pubspec.yaml`.

**Lesson:** Always run `flutter pub get` before `flutter build web` — especially in CI/CD or after cloning. The build command does not automatically resolve missing packages.

**Fix:** `flutter pub get` in both `customer_app/` and `deliverer_app/` directories. After package resolution, `flutter build web --release` succeeded.
