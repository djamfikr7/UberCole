---
title: Testing Strategy
status: implemented
last_updated: 2026-08-25
---

# Testing Strategy

Test pyramid + automation. Every PR must ship with tests; coverage gates in CI.

---

## Test Pyramid

```
                     ╱╲
                    ╱  ╲       E2E
                   ╱ 5% ╲      (~5% of tests)
                  ╱──────╲
                 ╱        ╲    Contract
                ╱  15%     ╲   (~15%)
               ╱────────────╲
              ╱              ╲ Integration
             ╱      30%       ╲ (~30%)
            ╱──────────────────╲
           ╱                    ╲ Unit
          ╱        50%           ╲ (~50%)
         ╱────────────────────────╲
```

## Levels

### Unit Tests (Vitest)

- File: `*.test.ts` next to source
- Coverage target: **80% lines** for `apps/backend`
- Pure functions, edge cases, error paths
- Mock Prisma, mock external HTTP, mock time
- Run in CI on every PR

### Integration Tests (Vitest + Supertest)

- Spin up Fastify app + ephemeral Postgres + Redis
- HTTP request/response
- Auth flows, RBAC enforcement
- DB-level verification after action

### Contract Tests (Pact)

- Provider (backend) published contracts
- Consumer (mobile/web) verifies it
- Schemas in `tests/contracts/*.pact`

### E2E Tests

| Layer | Tool |
|-------|------|
| Backend | Supertest + Vitest |
| Web (admin, dispatcher) | Playwright |
| Mobile (rider, driver) | Detox |
| **Mobile (ADB, 2026-08-25)** | **Android Debug Bridge for physical device/emulator testing** |
| **Multi-Agent API** | **Custom harness (`tests/e2e/run-e2e.ts`)** |
| **All-in-one journey + stress** | **`tests/e2e/all-in-one-e2e.ts` — 59/59 checks** |

E2E runs on merge to main (and scheduled nightly).

### Mobile App Testing via ADB (2026-08-25)

Physical Android devices and emulators are tested using Android Debug Bridge (ADB):

**Setup:**
```bash
# Enable USB debugging on device
# Connect via USB or WiFi
adb devices  # Verify device is connected

# Install APK
adb install apps/rider-mobile/android/app/build/outputs/apk/debug/app-debug.apk

# View logs
adb logcat -s ReactNativeJS:V ReactNative:V

# Capture screenshots
adb exec-out screencap -p > screen.png
```

**Testing workflow:**
1. Start Metro bundler: `npm run dev -w @ubercole/rider-mobile`
2. Connect device/emulator via ADB
3. Install and launch app
4. Monitor logs for errors and state transitions
5. Verify real-time features (Socket.IO location updates, trip status changes)

**Log files:** Stored in `.tmp/` directory:
- `rider-mobile-metro.log` — Metro bundler output
- `driver-mobile-metro.log` — Metro bundler output
- `rider-live.log` — Live rider app logs

### All-in-One E2E (2026-08-09, 59/59)

`tests/e2e/all-in-one-e2e.ts` is the primary regression gate:

- **Part A — journey (17 checks):** negotiation→trip→cash 75/25, admin/dispatcher
  visibility, shared rides (seats/cash/departure), courier COD, food, roadside,
  fleet — all verticals end-to-end.
- **Part C — comms/grocery/loyalty (31 checks):** trip chat send/read-back/unread,
  AI assist (conflict detection + 404), call lifecycle + guards (409/422/403),
  recording upload, call history with trip context, SOS create/admin/dispatcher
  ack, tier computation, admin tier CRUD gate, heatmap gating, distance gate
  (40 km → 403, short ride → 201 + tier info), grocery kind filter, slot
  capacity guard (`SLOT_FULL`), pickupWindow, merchant detail.
- **Part B — stress (10 checks):** 8-rider negotiation flood, seat-booking race,
  fleet unlock race, 10-way courier/job assign races, 300-event location flood,
  status flapping, trip burst, backend stability; p95 ≈ 63 ms; deliberate-error
  budget tracked (`totalErrors ≤ 35`).

Run: `npx tsx tests/e2e/all-in-one-e2e.ts` (backend :3001 + socket :3002 up).

### Autonomous Multi-Agent E2E Harness

Location: `tests/e2e/run-e2e.ts` + `tests/e2e/dashboard.html`

A self-contained testing system that simulates real-world usage by spawning autonomous agents representing different user roles (riders, drivers, admin) that interact with the live backend API concurrently.

**Architecture:**

```
tests/e2e/
  run-e2e.ts        # Orchestrator: agent lifecycle, scenarios, SSE dashboard server
  dashboard.html    # Live animated HTML dashboard (SSE-powered)
```

**Agent Roles:**

| Agent | Role | Actions |
|-------|------|---------|
| Rider-α | RIDER | Request rides, cancel, rate drivers |
| Rider-β | RIDER | Request rides, complete full cycle |
| Rider-γ | RIDER | Concurrent stress requests |
| Driver-α | DRIVER | Accept trips, complete, confirm cash |
| Driver-β | DRIVER | Performance checks, wallet ops |
| Admin-α | ADMIN | Oversight, suspension management |

**Scenarios (6 parallel):**

1. **Full Ride Cycle (Cash Payment)** — request → match → accept → arrive → start → complete → confirm cash → verify wallet
2. **Trip Cancellation Flow** — request → cancel → verify status + no payment created
3. **Admin Oversight & Driver Management** — list drivers, view performance, suspend/lift
4. **Driver Performance & Wallet** — check metrics, pending payments, wallet balance
5. **Concurrent Ride Requests (Stress)** — 5 simultaneous trip requests from multiple riders
6. **Authentication & Security** — invalid tokens, role escalation attempts, expired tokens

**Live Dashboard:**

- Served at `http://localhost:9473` via SSE (Server-Sent Events)
- Real-time agent status cards with role badges and spinners
- Per-scenario progress with step-by-step pass/fail indicators
- Animated progress bar, summary counters, live log panel
- Dark theme, monospace font, CSS animations

**Running:**

```bash
# Prerequisites: Docker services + backend running
npm run docker:up
npm run dev --workspace=@ubercole/backend

# Launch harness + dashboard
npm run test:e2e
# Dashboard: http://localhost:9473
```

**Design Decisions:**

- Zero external dependencies (uses Node.js native `fetch`, `node:http`, `node:fs`)
- Runs via `tsx` for TypeScript ESM support
- `Promise.allSettled` for parallel scenario execution
- Each step is independently timed and error-captured
- Graceful handling of backend unavailability (clear exit message)
- Health check against `/health/live` before starting

### Load Tests (k6)

Scripts: `tests/load/*.js`:

- `matching-throughput.js` — driver/trip concurrent matching
- `realtime-broadcast.js` — 10k concurrent sockets
- `pricing-engine.js` — 1000 estimates/sec

Run weekly + before major releases.

### Accessibility Tests

- Static: `eslint-plugin-jsx-a11y` for React
- Runtime (web): `axe-core` via Playwright
- Mobile: instrumented manual test plan (V2 automate)

### Security Tests

- `npm audit` (every PR)
- Snyk/Owasp scans: weekly
- Dependency check (OWASP) on each CI run

### Performance/Benchmark Tracking

- Route `/trips` GET p95 < 100ms (verified nightly)
- WebSocket location latency < 200ms

## Coverage Configuration

`apps/backend/vitest.config.ts`:

```ts
export default {
  test: {
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 75,
        statements: 80,
      },
      exclude: ['**/node_modules/**', 'src/utils/logger.ts'],
    },
  },
};
```

## Test Conventions

### Naming

| File | Purpose |
|------|---------|
| `*.test.ts` | Unit or integration test co-located |
| `e2e/*.spec.ts` | E2E feature spec |
| `tests/fixtures/*` | Seed data builder |
| `tests/mocks/*` | Mock services |

### AAA

```ts
it('calculates fare for a 5km economic ride', async () => {
  // Arrange
  const pickup = { lat: 0, lng: 0 };
  const dest = { lat: 0.045, lng: 0 };  // ~5km
  // Act
  const fare = await calcFare(pickup, dest, 'ECONOMY', prisma);
  // Assert
  expect(fare).toBeGreaterThan(5);
});
```

### Fixtures

`tests/fixtures/trip.ts`:

```ts
export const tripFixture = (override?: Partial<Trip>): Trip => ({
  id: faker.string.uuid(),
  status: TripStatus.REQUESTED,
  vehicleType: VehicleType.ECONOMY,
  ...override,
});
```

## CI Workflow

```yaml
- lint
- typecheck
- test (vitest --coverage)
- e2e (when main branch)
- security: npm audit
```

Fail PR if coverage drops below threshold.

## Performance Test Recipe

```js
// tests/load/matching-throughput.js
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '30s', target: 100 },
    { duration: '1m', target: 1000 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<250'],
    http_req_failed: ['rate<0.001'],
  },
};

export default () => {
  const res = http.post(`${__ENV.BASE}/api/v1/trips`, payload, { headers: { Authorization: `Bearer ${__ENV.TOKEN}` }});
  check(res, { '201': r => r.status === 201 });
  sleep(1);
};
```

## Related

- [[Backend]]
- [[APIStandards]]
- [[FunctionalRequirements]]
