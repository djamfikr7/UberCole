# Testing

**Generated:** 2026-03-25
**Focus:** Testing Strategy & Coverage

## Overview

RideX uses Jest as the primary testing framework. Testing is currently minimal with only skeleton tests in place.

## Testing Framework

### Configuration

```json
// jest.config.js
{
  "preset": "ts-jest",
  "testEnvironment": "node",
  "testMatch": ["**/*.test.ts"],
  "collectCoverageFrom": ["src/**/*.ts"],
  "coverageDirectory": "coverage"
}
```

### Test Structure

```
service/
├── src/
│   ├── services/
│   │   └── auth.service.ts
│   └── routes/
│       └── auth.routes.ts
├── tests/
│   ├── auth.test.ts          # Integration tests
│   ├── unit/
│   │   └── auth.service.test.ts
│   └── integration/
│       └── auth.routes.test.ts
└── jest.config.js
```

## Current Test Coverage

### Services with Tests

| Service | Test Files | Coverage | Status |
|---------|------------|----------|--------|
| auth-service | 1 | Minimal | ⚠️ Skeleton only |
| *others* | 0 | 0% | 🔴 No tests |

### Existing Test (auth-service)

```typescript
// tests/auth.test.ts
describe('Auth Service', () => {
  describe('POST /auth/otp/send', () => {
    it('should send OTP to valid phone number', async () => {
      // Skeleton test
    });
  });
});
```

## Test Types Needed

### 1. Unit Tests
- Service methods (business logic)
- Utility functions
- Validation schemas
- State machines

### 2. Integration Tests
- API endpoints
- Database operations
- Redis operations
- Kafka consumers/producers

### 3. E2E Tests
- Complete ride flow
- Payment flow
- Driver onboarding

### 4. Load Tests
- Concurrent ride requests
- WebSocket connections
- API throughput

## Testing Patterns

### Unit Test Pattern

```typescript
describe('RideService', () => {
  let service: RideService;
  let mockPrisma: jest.Mocked<PrismaClient>;
  let mockRedis: jest.Mocked<RedisClient>;

  beforeEach(() => {
    mockPrisma = createMockPrisma();
    mockRedis = createMockRedis();
    service = new RideService(mockPrisma, mockRedis);
  });

  describe('calculateFare', () => {
    it('should calculate correct fare for 10km ride', () => {
      const fare = service.calculateFare(10, 15, 'STANDARD');
      expect(fare).toBeCloseTo(15.50, 2);
    });
  });
});
```

### API Integration Test Pattern

```typescript
describe('POST /api/rides', () => {
  let app: Express;
  let authToken: string;

  beforeAll(async () => {
    app = await createTestApp();
    authToken = await getTestToken();
  });

  it('should create ride with valid data', async () => {
    const response = await request(app)
      .post('/api/rides')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        pickupLat: 40.7128,
        pickupLng: -74.0060,
        dropoffLat: 40.7580,
        dropoffLng: -73.9855,
        vehicleTypeId: 'standard-uuid'
      });

    expect(response.status).toBe(201);
    expect(response.body.data).toHaveProperty('id');
  });
});
```

### Kafka Handler Test Pattern

```typescript
describe('RideRequestedHandler', () => {
  it('should find nearby drivers and emit match event', async () => {
    const event = {
      rideId: 'ride-123',
      pickupCoords: { lat: 40.7128, lng: -74.0060 }
    };

    await handler.handle(event);

    expect(mockKafkaProducer.send).toHaveBeenCalledWith(
      'driver.match.found',
      expect.objectContaining({ rideId: 'ride-123' })
    );
  });
});
```

## Test Database Strategy

### Options
1. **Testcontainers** - Real PostgreSQL/Redis in Docker
2. **In-memory** - SQLite for simple tests
3. **Mocks** - Mock Prisma client

### Recommended: Testcontainers

```typescript
// tests/setup.ts
import { GenericContainer } from 'testcontainers';

let postgresContainer;
let redisContainer;

beforeAll(async () => {
  postgresContainer = await new GenericContainer('postgres:16')
    .withExposedPorts(5432)
    .start();

  redisContainer = await new GenericContainer('redis:7')
    .withExposedPorts(6379)
    .start();
});

afterAll(async () => {
  await postgresContainer.stop();
  await redisContainer.stop();
});
```

## CI/CD Testing

### GitHub Actions (Partial)

```yaml
# .github/workflows/ci.yml
test:
  runs-on: ubuntu-latest
  services:
    postgres:
      image: postgres:16
    redis:
      image: redis:7
  steps:
    - uses: actions/checkout@v4
    - run: npm ci
    - run: npm run test
```

## Test Coverage Goals

| Type | Target | Current |
|------|--------|---------|
| Unit Tests | 80% | ~5% |
| Integration Tests | 70% | 0% |
| E2E Tests | Critical paths | 0% |

## Gaps & Recommendations

### Critical Gaps
1. **No meaningful tests exist** - Only skeleton in auth-service
2. **No test database setup** - Tests would fail without proper DB
3. **No E2E testing infrastructure** - Mobile apps untested

### Recommendations
1. **Phase 1**: Set up test infrastructure
   - Add testcontainers
   - Create test utilities package
   - Add factory functions for test data

2. **Phase 2**: Critical path tests
   - Auth flow (login, OTP)
   - Ride creation flow
   - Payment processing

3. **Phase 3**: Comprehensive coverage
   - All service methods
   - All API endpoints
   - WebSocket handlers

4. **Phase 4**: E2E & Load testing
   - Detox for mobile E2E
   - Artillery for load testing
