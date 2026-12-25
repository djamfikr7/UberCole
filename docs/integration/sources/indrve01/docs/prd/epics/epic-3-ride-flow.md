# Epic 3: Core Ride Flow

**From PRD**: docs/prd/prd.md
**Epic ID**: E3
**Stories**: 6
**Status**: Draft
**Dependencies**: Epic 1 (Infrastructure), Epic 2 (Auth & Users)

---

## Epic Goal

Implement core ride booking, ride lifecycle FSM, real-time location sharing, pricing, and emergency flow. This is the **core business logic** of the platform.

---

## Epic Stories

### Story 3.1: Ride Booking Flow

**User Story**: As a **passenger**, I want to **request a ride**, so that I can **travel from A to B**.

**Acceptance Criteria**:
- AC3.1: Passenger selects pickup location via map (tap or drag)
- AC3.2: Passenger selects dropoff location via map
- AC3.3: Passenger selects vehicle type (Economy, Premium, XL, Wheelchair)
- AC3.4: System shows estimated fare before booking
- AC3.5: System shows estimated arrival time (ETA) for pickup
- AC3.6: Passenger taps "Request Ride" to submit
- AC3.7: Ride transitions to REQUESTED status
- AC3.8: Passenger can cancel ride before driver assigned (no fee)
- AC3.9: System shows waiting animation while matching
- AC3.10: System shows nearby drivers on map during matching

**Dev Notes**:
- Map provider: Mapbox (ride-hailing APIs)
- Fare calculation: Real-time from Pricing Service
- Vehicle availability: Query Matching Service for available drivers by type
- Ride creation: Publish RIDE_CREATED event to Kafka
- Validation: Input validation (Zod schema)
- Error handling: Mapbox API errors, pricing service errors

**Tech Stack**:
- Express.js + TypeScript (Ride Service)
- React Native + Mapbox GL RN (Passenger App)
- TanStack Query (data fetching)
- Zustand (UI state)

**APIs** (Ride Service):
- `POST /api/v1/rides/create`
- `GET /api/v1/rides/{rideId}`

**Events Produced**:
- `RIDE_CREATED`

**Tasks**:
- [ ] Implement pickup/dropoff location selection
- [ ] Implement vehicle type selector
- [ ] Integrate fare estimation endpoint
- [ ] Implement ride creation endpoint
- [ ] Add waiting animation
- [ ] Publish RIDE_CREATED event to Kafka
- [ ] Add unit tests
- [ ] Add integration tests

**References**:
- PRD: FR4 (Ride Booking Flow)
- Architecture: docs/architecture/architecture.md (Service 4: Ride Service)

---

### Story 3.2: Ride Lifecycle FSM

**User Story**: As a **ride service**, I want to **manage ride state transitions**, so that rides **progress predictably**.

**Acceptance Criteria**:
- AC3.11: Ride starts at IDLE (before request)
- AC3.12: REQUESTED when passenger submits request
- AC3.13: MATCHING when matching engine searches for drivers
- AC3.14: DRIVER_ASSIGNED when driver accepts
- AC3.15: DRIVER_EN_ROUTE when driver starts navigation
- AC3.16: DRIVER_ARRIVED when driver taps "Arrived" button
- AC3.17: IN_PROGRESS when driver taps "Start Ride" button
- AC3.18: COMPLETED when driver taps "Complete Ride" button
- AC3.19: SETTLED when payment completes
- AC3.20: Fare locked at IN_PROGRESS state (immutable post-accept)

**Cancellation Paths**:
- AC3.21: REQUESTED → CANCELLED_BY_RIDER (passenger cancels, no fee)
- AC3.22: MATCHING → CANCELLED_BY_SYSTEM (no drivers found after 5min)
- AC3.23: DRIVER_ASSIGNED → CANCELLED_BY_DRIVER (driver cancels, penalty)
- AC3.24: IN_PROGRESS → EMERGENCY_TERMINATION (SOS triggered)

**FSM Invariants**:
- AC3.25: One active driver per ride (DB constraint)
- AC3.26: One active ride per driver (DB constraint)
- AC3.27: State transitions append-only (audit log)
- AC3.28: Fare locked at IN_PROGRESS (immutable field)

**Dev Notes**:
- FSM Library: XState or custom
- State audit: Every transition logged to separate table
- Invariants enforced at DB level (UNIQUE constraints)
- Decision trace: Stored per ride (matching score, rejected drivers, surge factors)
- Error handling: Invalid transitions rejected with error code

**Tech Stack**:
- Express.js + TypeScript (Ride Service)
- XState (FSM library)
- Prisma ORM (PostgreSQL)

**APIs** (Ride Service):
- `POST /api/v1/rides/{id}/status`
- `PUT /api/v1/rides/{id}/cancel`
- `PUT /api/v1/rides/{id}/complete`
- `PUT /api/v1/rides/{id}/emergency`

**Events Produced**:
- `RIDE_STATUS_CHANGED` (all transitions)
- `RIDE_CANCELLED`
- `RIDE_COMPLETED`

**Events Consumed**:
- `DRIVER_ASSIGNED` (from Matching)

**Tasks**:
- [ ] Implement FSM with XState
- [ ] Define all states and transitions
- [ ] Implement invariants enforcement
- [ ] Add state audit logging
- [ ] Store decision trace per ride
- [ ] Implement cancellation logic
- [ ] Implement emergency termination
- [ ] Add unit tests
- [ ] Add integration tests

**References**:
- PRD: FR6 (Ride Lifecycle FSM)
- Architecture: docs/architecture/architecture.md (Service 4: Ride Service)

---

### Story 3.3: Real-Time Location Sharing

**User Story**: As a **passenger**, I want to **see driver's location in real-time**, so that I know **when to expect pickup**.

**Acceptance Criteria**:
- AC3.29: Driver updates GPS every 5-10 seconds
- AC3.30: Location updates published to Redis Pub/Sub topic: ride:{ride_id}:location
- AC3.31: Passenger subscribes to topic via WebSocket
- AC3.32: Passenger receives <100ms latency on location update
- AC3.33: Passenger sees driver marker moving smoothly on map (interpolated)
- AC3.34: System detects GPS spoofing (velocity > 200km/h for 5min)
- AC3.35: Location data anonymized after 30 days (only polyline retained)
- AC3.36: WebSocket reconnection: Exponential backoff (1s → 16s)
- AC3.37: Heartbeat: 30s interval

**Dev Notes**:
- Background location: iOS (Background Location), Android (Foreground Service)
- Redis Pub/Sub: Binary Protobuf frames
- WebSocket Gateway: Socket.io server
- GPS spoofing detection: Velocity heuristics
- Data retention: Location logs expire after 30 days, only polylines retained longer

**Tech Stack**:
- React Native + Location Services (Driver App)
- Socket.io Client (Passenger App, Driver App)
- WebSocket Gateway (services/websocket-gateway)
- Redis Pub/Sub

**WebSocket Messages**:
- `location_update` (Driver → Passenger, Admin)
- `ride_status` (Ride Service → Passenger, Driver)

**Tasks**:
- [ ] Implement background location services
- [ ] Implement GPS update intervals
- [ ] Publish location to Redis Pub/Sub
- [ ] Implement WebSocket subscription
- [ ] Implement smooth map marker animation
- [ ] Add GPS spoofing detection
- [ ] Implement data anonymization after 30 days
- [ ] Implement heartbeat mechanism
- [ ] Add reconnection logic
- [ ] Add unit tests
- [ ] Add integration tests

**References**:
- PRD: FR7 (Real-Time Location Sharing)
- Architecture: docs/architecture/architecture.md (Service 11: WebSocket Gateway)

---

### Story 3.4: Pricing & Surge

**User Story**: As a **pricing engine**, I want to **calculate fair dynamic fares**, so that the **platform balances supply and demand**.

**Acceptance Criteria**:
- AC3.38: Base fare configurable per city (e.g., $2.50)
- AC3.39: Distance rate: $1.50/km
- AC3.40: Time rate: $0.25/min
- AC3.41: Surge multiplier calculated dynamically:
  - Demand > 2× supply: surge 1.2×
  - Demand > 3× supply: surge 1.5×
  - Peak hours (7-9AM, 5-7PM): +0.2×
  - Weather rain: +0.15×
  - Weather snow: +0.2×
  - Traffic (Google Maps API): +0.1×
- AC3.42: Hard cap: 3.0× maximum surge
- AC3.43: Surge displayed to passenger before booking
- AC3.44: Surge immutable post-driver-accept (no mid-ride surge changes)
- AC3.45: Fare locked at pickup (driver taps "Arrived")
- AC3.46: Context adjustments stored per ride (explainability)
- AC3.47: Weekly surge audits (fairness impact reports)

**Dev Notes**:
- Surge calculation: Real-time based on Redis counters (active rides, available drivers)
- Weather API: OpenWeatherMap
- Traffic API: Google Maps Traffic
- Fare formula: (Base + Distance + Time) × Surge × ContextAdjustments
- Storage: Redis for surge multipliers, PostgreSQL for fare history

**Tech Stack**:
- Express.js + TypeScript (Pricing Service)
- Redis (surge multipliers)
- PostgreSQL (fare history, surge audits)
- OpenWeatherMap API
- Google Maps Traffic API

**APIs** (Pricing Service):
- `GET /pricing/estimate`
- `GET /pricing/surge/{city}`
- `GET /pricing/fare-breakdown/{rideId}`

**Events Produced**:
- `FARE_ESTIMATED`
- `SURGE_ACTIVATED`
- `SURGE_DEACTIVATED`

**Tasks**:
- [ ] Implement fare calculation endpoint
- [ ] Implement surge calculation logic
- [ ] Add context adjustments (weather, traffic, peak hours)
- [ ] Implement surge hard cap (3.0×)
- [ ] Store fare breakdown per ride
- [ ] Implement surge audit reports
- [ ] Add unit tests
- [ ] Add integration tests

**References**:
- PRD: FR8 (Pricing & Surge)
- Architecture: docs/architecture/architecture.md (Service 6: Pricing Service)

---

### Story 3.5: Emergency Flow (SOS)

**User Story**: As a **user**, I want to **trigger emergency SOS**, so that I can **get help instantly**.

**Acceptance Criteria**:
- AC3.48: One-tap SOS button (prominent, red, pulsing)
- AC3.49: Live agent + local emergency integration (911 in US)
- AC3.50: Real-time location sharing on SOS
- AC3.51: Automatic ride suspension on SOS
- AC3.52: Notification sent to support team (high priority)
- AC3.53: Emergency status stored in ride record
- AC3.54: SOS event published to Kafka

**Dev Notes**:
- SOS button: Inset neomorphic red button with glow effect
- Emergency contacts: Configured per city (local emergency numbers)
- Location sharing: High-frequency GPS updates (every 1s)
- Ride suspension: Force status change to EMERGENCY_TERMINATION
- Alerting: PagerDuty escalation for all SOS events

**Tech Stack**:
- React Native (Passenger App, Driver App)
- Express.js + TypeScript (Ride Service)
- Twilio (emergency SMS/call integration)
- PagerDuty (alerting)

**APIs** (Ride Service):
- `POST /rides/{id}/sos`
- `GET /rides/{id}/emergency-status`

**Events Produced**:
- `SOS_TRIGGERED`
- `RIDE_EMERGENCY_TERMINATION`

**Tasks**:
- [ ] Implement SOS button component
- [ ] Implement emergency contact integration (Twilio)
- [ ] Implement real-time location sharing on SOS
- [ ] Implement automatic ride suspension
- [ ] Add support ticket creation (high priority)
- [ ] Publish SOS events to Kafka
- [ ] Add unit tests
- [ ] Add integration tests

**References**:
- PRD: FR10 (Support & Safety) - Emergency Flow
- Architecture: docs/architecture/architecture.md (Service 4: Ride Service)

---

### Story 3.6: Rating System

**User Story**: As a **user**, I want to **rate rides**, so that I can **provide feedback**.

**Acceptance Criteria**:
- AC3.55: 1-5 star rating after ride completion
- AC3.56: Rate both driver and passenger (mutual)
- AC3.57: Rating affects matching score (20% weight)
- AC3.58: Cannot rate after 24 hours
- AC3.59: Flag inappropriate content
- AC3.60: Rating stored in DriverProfile (driver) and separate table (passenger)

**Dev Notes**:
- Rating window: 24 hours after ride completion
- Rating updates: Driver rating affects matching score immediately
- Fraud detection: High volume of 1-star ratings flagged
- Inappropriate content: Flagged for manual review

**Tech Stack**:
- React Native (Passenger App, Driver App)
- Express.js + TypeScript (Ride Service)
- Prisma ORM

**APIs**:
- `POST /ratings/submit`
- `GET /ratings/history/{userId}`

**Events Produced**:
- `DRIVER_RATED`

**Events Consumed**:
- `RIDE_COMPLETED` (allow rating)

**Tasks**:
- [ ] Implement rating component (5 interactive stars)
- [ ] Implement rating submission endpoint
- [ ] Implement rating history endpoint
- [ ] Add 24-hour window check
- [ ] Update driver matching score on new rating
- [ ] Add inappropriate content flagging
- [ ] Add unit tests
- [ ] Add integration tests

**References**:
- PRD: FR15 (Rating System)
- Architecture: docs/architecture/architecture.md (Service 3: User Service)

---

## Epic Completion Criteria

- [ ] All 6 stories completed
- [ ] All acceptance criteria met
- [ ] Unit tests pass (70%+ coverage)
- [ ] Integration tests pass
- [ ] Events flowing to Kafka
- [ ] Real-time updates working (<100ms latency)

---

## Epic Dependencies

**Depends On**:
- Epic 1 (Infrastructure) - completed
- Epic 2 (Auth & Users) - completed

**Blocks**:
- Epic 5 (Payments) - depends on ride completion

---

## Epic Effort Estimate

**Total Effort**: 4-5 weeks
**Team Size**: 3-4 developers (1 backend, 1 mobile iOS, 1 mobile Android)

---

## Epic Risks

| Risk | Mitigation |
|-------|------------|
| Real-time latency >100ms | Load test Redis Pub/Sub, optimize Protobuf serialization |
| GPS spoofing undetected | Implement velocity heuristics, device fingerprinting |
| Fare calculation errors | Validate with unit tests, store decision trace |
| State machine bugs | Use XState for type safety, comprehensive testing |

---

**Status**: Draft - Ready for Story Creation
