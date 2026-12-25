# Epic 4: Matching Engine

**From PRD**: docs/prd/prd.md
**Epic ID**: E4
**Stories**: 6
**Status**: Draft
**Dependencies**: Epic 1 (Infrastructure)

---

## Epic Goal

Implement multi-objective driver-rider matching algorithm with fairness, anti-gaming logic, and real-time dispatch. This is the **algorithmic core** of the platform.

---

## Epic Stories

### Story 4.1: Multi-Objective Driver Scoring

**User Story**: As a **matching engine**, I want to **calculate driver scores**, so that we can **find the best driver for each ride**.

**Acceptance Criteria**:
- AC4.1: Calculate multi-objective score:
  - w1*ETA (0.3 weight)
  - w2*AcceptanceRate (0.2 weight)
  - w3*DriverRating (0.2 weight)
  - w4*ZoneBalancing (0.1 weight)
  - w5*FairnessPenalty (0.1 weight)
  - w6*SurgeAlignment (0.1 weight)
- AC4.2: Query Redis GEORADIUS for drivers within 5km
- AC4.3: Filter by vehicle type matching request
- AC4.4: Filter by driver compliance (documents valid, not at rest)
- AC4.5: Sort drivers by score, take top-3
- AC4.6: Apply fairness rotation (rotate top driver to prevent starvation)
- AC4.7: Record decision trace per ride (score, rejected drivers, surge factors)

**Dev Notes**:
- Scoring function: Score(driver, ride) = Σ(weight × normalized_value)
- Normalization: Min-max scaling for each factor (0-1 range)
- Fairness rotation: Track driver order in last 5 assignments, rotate if at top
- Zone balancing: Prioritize drivers in underserved zones
- Decision trace: Stored in PostgreSQL, included in ride response

**Tech Stack**:
- Express.js + TypeScript (Matching Service)
- Redis (GEORADIUS for driver availability)
- PostgreSQL (decision traces)

**APIs**:
- `POST /matching/find-drivers`
- `GET /matching/decision-trace/{rideId}`

**Events Produced**:
- `DRIVER_ASSIGNED`
- `MATCHING_FAILED`

**Events Consumed**:
- `RIDE_CREATED` (trigger matching)

**Tasks**:
- [ ] Implement Redis GEORADIUS query
- [ ] Implement multi-objective scoring function
- [ ] Add vehicle type filtering
- [ ] Add compliance filtering
- [ ] Implement fairness rotation logic
- [ ] Store decision trace in database
- [ ] Add unit tests
- [ ] Add integration tests

**References**:
- PRD: FR5 (Real-Time Matching)
- Architecture: docs/architecture/architecture.md (Service 5: Matching Service)

---

### Story 4.2: Sequential Dispatch with Timeout

**User Story**: As a **matching engine**, I want to **dispatch ride requests sequentially**, so that we can **handle driver timeouts gracefully**.

**Acceptance Criteria**:
- AC4.8: Dispatch to driver 1 via WebSocket (10s timeout)
- AC4.9: If no response/timeout, dispatch to driver 2
- AC4.10: If all 3 reject, expand search radius to 10km, retry
- AC4.11: Track driver rejection rate (for acceptance penalty)
- AC4.12: Timeout fallback: If no driver after 3 expansions, cancel ride

**Dev Notes**:
- WebSocket delivery: Binary Protobuf frames via WebSocket Gateway
- Timeout handling: Exponential backoff between rejections
- Rejection tracking: Store in Redis, calculate acceptance rate
- Search radius expansion: 5km → 10km → 15km → 20km
- Driver unavailability: Update to remove from search set

**Tech Stack**:
- Express.js + TypeScript (Matching Service)
- WebSocket Gateway (Socket.io)
- Redis (driver rejection tracking, availability)

**APIs** (Matching Service):
- `POST /matching/assign-driver`
- `POST /matching/driver-response` (WebSocket message)

**Events Produced**:
- `DRIVER_ASSIGNED`
- `DRIVER_REJECTED`

**Events Consumed**:
- `RIDE_CREATED` (initial assignment)
- `DRIVER_REJECTED` (track rejection rate)

**Tasks**:
- [ ] Implement WebSocket dispatch logic
- [ ] Implement timeout handling
- [ ] Implement search radius expansion
- [ ] Track driver rejections
- [ ] Add unit tests
- [ ] Add integration tests

**References**:
- PRD: FR5 (Real-Time Matching) - Dispatch logic
- Architecture: docs/architecture/architecture.md (Service 11: WebSocket Gateway)

---

### Story 4.3: Anti-Gaming Logic

**User Story**: As a **matching engine**, I want to **prevent gaming and exploitation**, so that the **platform is protected**.

**Acceptance Criteria**:
- AC4.13: Surge fishing mitigation: Surge decay (exponential decay over time)
- AC4.14: Cancel to reroll mitigation: Penalties for rapid cancellations
- AC4.15: Reject for better ride mitigation: Acceptance penalty (reduces score)
- AC4.16: GPS spoofing mitigation: Velocity heuristics (flag suspicious behavior)
- AC4.17: Store gaming signals in decision trace (for fraud service)

**Dev Notes**:
- Surge decay: multiplier reduces by 0.05 every 5 minutes until base (1.0×)
- Cancellation penalty: Reduce next matching score by 10% for 1 hour
- Acceptance penalty: Reduce next matching score by 5% for 30 minutes
- GPS spoofing: Calculate velocity between points, flag if > 200km/h for 5min
- Gaming signals: Stored in decision_trace, consumed by Fraud Service

**Tech Stack**:
- Express.js + TypeScript (Matching Service)
- Redis (surge decay, penalty tracking)
- PostgreSQL (decision traces with gaming signals)

**APIs** (Matching Service):
- `POST /matching/assess-gaming` (internal)

**Events Produced**:
- `FRAUD_DETECTED` (gaming signals)

**Events Consumed**:
- None (internal logic)

**Tasks**:
- [ ] Implement surge decay logic
- [ ] Implement cancellation penalty tracking
- [ ] Implement acceptance penalty tracking
- [ ] Add GPS velocity calculation
- [ ] Store gaming signals in decision trace
- [ ] Add unit tests
- [ ] Add integration tests

**References**:
- PRD: FR5 (Real-Time Matching) - Anti-Gaming
- Architecture: docs/architecture/architecture.md (Service 8: Fraud Service)

---

### Story 4.4: Presence System

**User Story**: As a **matching engine**, I want to **track driver presence**, so that we can **efficiently find available drivers**.

**Acceptance Criteria**:
- AC4.18: Drivers update availability via API or app
- AC4.19: Online drivers stored in Redis GEORADIUS per city
- AC4.20: TTL-based liveness (30 minutes - remove if no update)
- AC4.21: Geo-sharded by city (separate GEORADIUS per city)
- AC4.22: Real-time presence query (<10ms latency)
- AC4.23: Drivers in rest mode excluded from matching

**Dev Notes**:
- Redis data structure: GEOADD driver:{cityId} driver:{id} {latitude, longitude, status, lastUpdate}
- Liveness check: GEORADIUS city:{cityId} 0 30000 "ONLINE" (5km radius)
- GEOREM driver:{cityId} driver:{id} (remove on logout)
- TTL monitoring: Scan for expired entries every 5 minutes, remove

**Tech Stack**:
- Express.js + TypeScript (Matching Service)
- Redis 7 (presence system)

**APIs** (Matching Service):
- `PUT /drivers/availability` (from User Service)
- `GET /drivers/available/{cityId}?lat={lat}&lon={lon}&radius=5`

**Tasks**:
- [ ] Implement Redis GEORADIUS operations
- [ ] Implement TTL-based liveness
- [ ] Implement geo-sharding by city
- [ ] Add rest mode support
- [ ] Implement presence query endpoint
- [ ] Add TTL monitoring and cleanup
- [ ] Add unit tests
- [ ] Add integration tests

**References**:
- PRD: FR5 (Real-Time Matching) - Presence
- Architecture: docs/architecture/architecture.md (Service 3: User Service)

---

### Story 4.5: Decision Trace Recording

**User Story**: As a **matching engine**, I want to **record decision traces**, so that we have **explainability and auditability**.

**Acceptance Criteria**:
- AC4.24: Store decision trace per ride in PostgreSQL
- AC4.25: Trace includes: matching score, rejected drivers, surge factors
- AC4.26: Trace accessible via API for transparency
- AC4.27: Trace included in admin dashboard ride details
- AC4.28: Historical traces retained for audit (7 years for rides)

**Dev Notes**:
- Decision trace structure: JSON field in Ride table
- Transparency: Ride API returns decision trace for passenger view
- Audit: All traces queryable by admin
- Compliance: Required for surge audits (fairness impact)

**Tech Stack**:
- Express.js + TypeScript (Matching Service, Ride Service)
- PostgreSQL (decision traces stored in Ride table)

**APIs**:
- `GET /matching/decision-trace/{rideId}`

**Events Produced**:
- None (stored in database)

**Tasks**:
- [ ] Define decision trace schema
- [ ] Implement trace recording in matching logic
- [ ] Add API endpoint for querying traces
- [ ] Integrate with admin dashboard
- [ ] Add unit tests
- [ ] Add integration tests

**References**:
- PRD: FR5 (Real-Time Matching) - Decision Trace
- Architecture: docs/architecture/architecture.md (Service 4: Ride Service)

---

### Story 4.6: Load Testing & Optimization

**User Story**: As a **backend engineer**, I want to **test and optimize matching performance**, so that we can **handle 10K concurrent rides**.

**Acceptance Criteria**:
- AC4.29: Load test with 1K concurrent ride requests
- AC4.30: Load test with 10K concurrent ride requests
- AC4.31: Target matching latency <2s (p95)
- AC4.32: Target Redis query latency <10ms
- AC4.33: Optimize Redis GEORADIUS for large driver sets
- AC4.34: Optimize decision trace recording (batch inserts)

**Dev Notes**:
- Load testing tool: k6
- Scenarios: Peak hours (high surge), normal load, off-peak
- Optimization targets: p95 < 2s, 99th percentile < 500ms
- Redis optimization: Use pipelining for batch operations
- Database optimization: Connection pooling, prepared statements

**Tech Stack**:
- k6 (load testing)
- Express.js + TypeScript (Matching Service)
- Redis 7 (pipelining, connection pooling)
- PostgreSQL (connection pooling, prepared statements)

**APIs**:
- None (load testing only)

**Tasks**:
- [ ] Create k6 load test scripts
- [ ] Implement Redis pipelining
- [ ] Optimize database queries
- [ ] Run load tests
- [ ] Analyze results and optimize bottlenecks
- [ ] Document optimization findings

**References**:
- PRD: NFR1, NFR2, NFR6 (Performance, Scalability, Throughput)
- Architecture: docs/architecture/architecture.md (Service 5: Matching Service)

---

## Epic Completion Criteria

- [ ] All 6 stories completed
- [ ] All acceptance criteria met
- [ ] Unit tests pass (70%+ coverage)
- [ ] Integration tests pass
- [ ] Load tests pass (10K concurrent rides)
- [ ] Matching latency <2s (p95)

---

## Epic Dependencies

**Depends On**: Epic 1 (Infrastructure)

**Blocks**:
- Epic 3 (Ride Flow) - needs driver assignment

---

## Epic Effort Estimate

**Total Effort**: 3-4 weeks
**Team Size**: 2-3 developers (backend, algorithm specialist)

---

## Epic Risks

| Risk | Mitigation |
|-------|------------|
| Unfair matching | Fairness rotation, zone balancing, regular audits |
| Gaming exploits | Anti-gaming logic, acceptance penalties, surge decay |
| Performance at scale | Load testing, Redis pipelining, database optimization |
| Driver shortage | Incentive programs, earnings protection |

---

**Status**: Draft - Ready for Story Creation
