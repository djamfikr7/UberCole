---
title: Testing Strategy
status: draft
last_updated: 2026-07-11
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

E2E runs on merge to main (and scheduled nightly).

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
