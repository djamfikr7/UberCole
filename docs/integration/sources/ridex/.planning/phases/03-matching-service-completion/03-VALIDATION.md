# Phase 3: Matching Service Completion - Validation Architecture

**Purpose:** Define test validation architecture for matching service completion phase.

## Test Framework

| Property | Value |
|----------|-------|
| Framework | Jest v29.7.0 with ts-jest preset |
| Config file | `jest.config.js` (standard pattern from payment-service) |
| Quick run command | `npm test -- matching.test.ts` |
| Full suite command | `npm test` |

## Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command |
|--------|----------|-----------|-------------------|
| MATCH-01 | Redis GEORADIUS returns drivers within radius | unit | `npm test -- matching.test.ts -t "GEORADIUS"` |
| MATCH-02 | Weighted scoring ranks drivers correctly | unit | `npm test -- ranking.test.ts -t "scoring"` |
| MATCH-03 | Broadcast sends notifications to multiple drivers | integration | `npm test -- integration.test.ts -t "broadcast"` |
| MATCH-04 | Timeout triggers rematching with backoff | unit | `npm test -- timeout.test.ts -t "rematch"` |
| MATCH-05 | No-driver-found updates ride status | unit | `npm test -- matching.test.ts -t "no-driver"` |

## Sampling Rate

- **Per task commit:** `npm test -- --testPathPattern="(matching|ranking|timeout).test.ts"`
- **Per wave merge:** `npm test`
- **Phase gate:** Full suite green with >80% coverage before `/gsd:verify-work`

## Wave 0 Test Gaps

Test files created during Plan 03 and Plan 05:
- `tests/matching.test.ts` — Redis GEORADIUS queries, driver filtering, no-driver-found handling
- `tests/ranking.test.ts` — Weighted scoring algorithm, driver sorting
- `tests/timeout.test.ts` — BullMQ job scheduling, exponential backoff, max attempts
- `tests/integration.test.ts` — End-to-end matching flow with mock Kafka/Redis
- `jest.config.js` — Jest configuration with ts-jest preset
- `tests/setup.ts` — Test fixtures (mock Redis, mock Kafka, test database)

## Coverage Thresholds

| Metric | Threshold |
|--------|-----------|
| Branches | 80% |
| Functions | 80% |
| Lines | 80% |
| Statements | 80% |

## Key Verification Points

1. **Redis GEORADIUS Integration**: Verify drivers within 5km radius are returned
2. **Driver Scoring**: Confirm 50/30/20 weighting (distance/rating/acceptance rate)
3. **Exponential Backoff**: Validate 15s, 30s, 60s timeout intervals
4. **Max Attempts**: Enforce 3-attempt limit before NO_DRIVER_FOUND
5. **Broadcast Pattern**: Ensure notifications sent to 3 drivers per batch
6. **Cleanup Handling**: Verify timeout jobs cancelled on RIDE_ACCEPTED