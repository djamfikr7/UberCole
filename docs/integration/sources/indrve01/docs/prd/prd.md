# 📄 Product Requirements Document (PRD)

**Project**: Enterprise Ride-Hailing Platform
**Version**: 1.0
**Agent**: PM (Product Manager)
**Status**: Draft
**Date**: 2026-01-09
**BMAD Version**: v4.44.1

---

## Meta Information
- **Created By**: PM Agent
- **Based On**: specs01.md, specs02.md, ideation.md
- **Dependencies**: None
- **Next Artifact**: UX Specification

---

## 1. Goals & Background Context

### Vision
Build an enterprise-grade ride-hailing platform connecting passengers with drivers in real-time, optimized for fairness, safety, and transparency, achieving 99.99% uptime and supporting 100K+ events/second.

### Problem Statement
Urban transportation is fragmented, unreliable, and expensive. Existing solutions suffer from:
- Unfair driver allocation
- Opaque pricing algorithms
- Weak safety features
- Poor real-time experience
- Regulatory gaps

### Opportunity
- Market size: $XX billion growing at YY% CAGR
- Underserved markets: Secondary cities
- Technical differentiation: Multi-objective matching, neomorphic UI
- Regulatory readiness: Built-in GDPR, PCI-DSS compliance

---

## 2. Functional Requirements (FRs)

### FR1: User Authentication & Registration
**Priority**: Critical | **Epic**: Epic 2

As a **user**, I want to **register and login**, so I can **access the platform**.

**Acceptance Criteria**:
- Email + password registration with email verification
- OAuth2 support (Google, Apple)
- JWT access token (24h expiry) + refresh token (7d)
- Password reset (6-hour token)
- Rate limiting (5 attempts/15min)
- Device fingerprinting on login

---

### FR2: User Profiles & Preferences
**Priority**: High | **Epic**: Epic 2

As a **user**, I want to **manage my profile**, so I can **personalize my experience**.

**Acceptance Criteria**:
- Update name, avatar (5MB limit, JPG/PNG)
- Set preferred language (EN, ES, FR)
- Configure notifications (email, SMS, push, marketing)
- Offline sync via local DB

---

### FR3: Driver Registration & Onboarding
**Priority**: Critical | **Epic**: Epic 2

As a **driver**, I want to **register and submit documents**, so I can **start earning**.

**Acceptance Criteria**:
- Submit vehicle info (type, plate, color, registration)
- Upload documents (license, insurance)
- Background check async (24h turnaround)
- Status: PENDING → UNDER_REVIEW → APPROVED/REJECTED
- Set availability ON/OFF after approval

---

### FR4: Ride Booking Flow
**Priority**: Critical | **Epic**: Epic 3

As a **passenger**, I want to **request a ride**, so I can **travel from A to B**.

**Acceptance Criteria**:
- Select pickup/dropoff via map (Mapbox)
- Select vehicle type (Economy, Premium, XL, Wheelchair)
- See estimated fare before booking
- See ETA for pickup
- Cancel before driver assigned (no fee)

---

### FR5: Real-Time Matching Engine
**Priority**: Critical | **Epic**: Epic 4

As the **matching engine**, I want to **find and assign the best driver**, so the **passenger gets picked up fairly**.

**Acceptance Criteria**:
- Query Redis GEORADIUS (5km) for available drivers
- Filter by vehicle type + compliance
- Multi-objective scoring (ETA 30%, Acceptance 20%, Rating 20%, Zone 10%, Fairness 10%, Surge 10%)
- Fairness rotation (prevent driver starvation)
- Sequential dispatch with 10s timeout per driver
- Expand to 10km if top-3 all reject
- Record decision trace per ride

---

### FR6: Ride Lifecycle FSM
**Priority**: Critical | **Epic**: Epic 3

As the **ride service**, I want to **manage ride state transitions**, so rides **progress predictably**.

**Acceptance Criteria**:
- Main flow: IDLE → REQUESTED → MATCHING → DRIVER_ASSIGNED → DRIVER_EN_ROUTE → DRIVER_ARRIVED → IN_PROGRESS → COMPLETED → SETTLED
- Cancellation: REQUESTED → CANCELLED_BY_RIDER | MATCHING → CANCELLED_BY_SYSTEM | DRIVER_ASSIGNED → CANCELLED_BY_DRIVER | IN_PROGRESS → EMERGENCY_TERMINATION
- Invariants: One active driver/ride per DB constraint
- State transitions append-only (audit log)
- Fare locked at IN_PROGRESS

---

### FR7: Real-Time Location Sharing
**Priority**: High | **Epic**: Epic 3

As a **passenger**, I want to **see driver's location in real-time**, so I know **when to expect pickup**.

**Acceptance Criteria**:
- Driver updates GPS every 5-10s
- Publish to Redis Pub/Sub topic: ride:{ride_id}:location
- Passenger subscribes via WebSocket (<100ms latency)
- GPS spoofing detection (velocity > 200km/h)
- Location anonymized after 30 days
- WebSocket reconnection: Exponential backoff (1s → 16s)

---

### FR8: Pricing & Surge
**Priority**: High | **Epic**: Epic 3

As the **pricing engine**, I want to **calculate fair dynamic fares**, so the **platform balances supply and demand**.

**Acceptance Criteria**:
- Fare = (Base + Distance + Time) × Surge × ContextAdjustments
- Surge based on demand/supply ratio (hard cap 3.0×)
- Surge factors: Peak hours (+0.2×), Weather rain (+0.15×), Traffic (+0.1×)
- Surge displayed before booking
- Surge immutable post-driver-accept
- Fare locked at pickup
- Weekly surge audits

---

### FR9: Payment Processing
**Priority**: Critical | **Epic**: Epic 5

As the **payment service**, I want to **process ride fares securely**, so platform and driver get paid.

**Acceptance Criteria**:
- Payment FSM: INITIATED → AUTHORIZED → CAPTURED → SETTLED
- Retry 3× on AUTHORIZED failure, then ESCALATE
- Double-entry ledger (Rider Wallet ↔ Platform ↔ Driver Wallet)
- Driver payout: 70% of fare
- Refund: Full if cancelled before driver assigned
- PCI-DSS: Tokenization only, no card data stored

---

### FR10: Fraud Detection
**Priority**: High | **Epic**: Phase 2

As the **fraud service**, I want to **detect and block fraudulent activity**, so platform is protected.

**Acceptance Criteria**:
- Device: Block rooted/emulator devices
- Location: GPS spoofing detection (velocity heuristics)
- Behavior: Rapid cancellations (>5/day), unusual payments
- Financial: Card decline tracking (>3 → block)
- Network: Sybil attack detection (same IP/device)
- Risk scoring: Low/Allow, Medium/Throttle, High/Review, Critical/Block
- Real-time: Flink streaming
- Batch: Daily reports

---

### FR11: Support Tickets & Safety
**Priority**: Medium | **Epic**: Phase 2

As a **user**, I want to **submit support tickets**, so I can **get help**.

**Acceptance Criteria**:
- Ticket FSM: OPEN → IN_REVIEW → RESOLVED → CLOSED
- Emergency: One-tap SOS → Live agent + local emergency integration
- Real-time location sharing on SOS
- Automatic ride suspension on SOS
- Priority: LOW/MEDIUM/HIGH/URGENT

---

### FR12: Notifications
**Priority**: Medium | **Epic**: Phase 2

As a **user**, I want to **receive notifications**, so I stay **informed**.

**Acceptance Criteria**:
- Push: Ride status updates, driver assigned, promotional
- SMS: Emergency alerts, OTP (optional)
- Email: Receipts, weekly summaries, marketing (opt-out)
- Delivery tracking: 99.95% success rate
- Fallback: SMS if push fails

---

### FR13: Admin Dashboard
**Priority**: High | **Epic**: Phase 1

As an **admin**, I want to **monitor operations**, so I can **manage the platform**.

**Acceptance Criteria**:
- Real-time metrics: Active rides, revenue, wait time
- Live map: All active rides with driver locations
- Driver management: Approve/reject, view ratings, earnings
- System health: Service status (99.99% SLO)
- Analytics: Revenue charts, ride volume, surge patterns
- Neomorphic UI: Dark mode with gradient vivid colors, 3D animated buttons

---

### FR14: Driver Availability
**Priority**: High | **Epic**: Epic 2

As a **driver**, I want to **set my availability**, so I can **receive ride requests**.

**Acceptance Criteria**:
- Toggle ON/OFF availability
- Share current location (GPS) when online
- See earnings breakdown (Total, This Week, This Month, Payout Pending)
- See completed rides and rating

---

### FR15: Rating System
**Priority**: Medium | **Epic**: Epic 3

As a **user**, I want to **rate rides**, so I can **provide feedback**.

**Acceptance Criteria**:
- 1-5 star rating after ride completion
- Rate both driver and passenger (mutual)
- Rating affects matching score (weighted 20%)
- Cannot rate after 24 hours
- Flag inappropriate content

---

## 3. Non-Functional Requirements (NFRs)

### NFR1: Performance
**Target**: p95 < 300ms API latency
**Measurement**: Prometheus histograms

---

### NFR2: Scalability
**Target**: 100K+ events/second
**Strategy**: Kafka partitioning, K8s auto-scaling

---

### NFR3: Availability
**Target**: 99.99% uptime
**Measurement**: PagerDuty alerts, SLO dashboards

---

### NFR4: Security
**Target**: SOC2 Type II compliance
**Controls**: mTLS, WAF, zero-trust, Vault secrets

---

### NFR5: Real-Time
**Target**: <100ms location update latency
**Measurement**: Redis Pub/Sub timestamps

---

### NFR6: Throughput
**Target**: 10K+ concurrent rides
**Strategy**: Database sharding (city_id + date)

---

## 4. Epic List

### Epic 1: Foundation & Core Infrastructure
**Stories**:
1. Project setup & CI/CD
2. Database schema & migrations
3. API Gateway & microservices structure
4. Real-time infrastructure (WebSocket + Redis)
5. Event bus setup (Kafka)

**Dependencies**: None
**Priority**: Critical

---

### Epic 2: User Management & Authentication
**Stories**:
1. User registration & login
2. OAuth2 integration
3. User profile management
4. Driver registration & onboarding
5. Driver availability

**Dependencies**: Epic 1
**Priority**: Critical

---

### Epic 3: Core Ride Flow
**Stories**:
1. Ride booking flow
2. Ride lifecycle FSM
3. Real-time location sharing
4. Pricing & surge calculation
5. Rating system
6. Emergency flow (SOS)

**Dependencies**: Epic 1, Epic 2
**Priority**: Critical

---

### Epic 4: Matching Engine
**Stories**:
1. Multi-objective scoring algorithm
2. Geo-radius candidate filtering
3. Fairness rotation
4. Dispatch logic with timeout
5. Decision trace recording
6. Anti-gaming logic

**Dependencies**: Epic 1
**Priority**: High

---

### Epic 5: Payments & Ledger
**Stories**:
1. Payment FSM implementation
2. Stripe integration
3. Double-entry ledger
4. Driver payouts
5. Refund handling
6. Dispute management

**Dependencies**: Epic 3
**Priority**: Critical

---

### Epic 6: Admin Dashboard
**Stories**:
1. Neomorphic design system
2. Real-time metrics dashboard
3. Live ride map
4. Driver management UI
5. Analytics charts

**Dependencies**: Epic 1, Epic 3
**Priority**: High

---

### Epic 7: Notifications
**Stories**:
1. Push notification service
2. SMS integration
3. Email service
4. Delivery tracking
5. Fallback mechanisms

**Dependencies**: Epic 1
**Priority**: Medium

---

### Epic 8: Fraud Detection
**Stories**:
1. Device layer (root/emulator detection)
2. Location layer (GPS spoofing)
3. Behavior layer (pattern anomalies)
4. Financial layer (decline tracking)
5. Network layer (sybil attacks)
6. Risk scoring engine
7. Analyst dashboard

**Dependencies**: Epic 1, Epic 2
**Priority**: High

---

## 5. Technical Assumptions

- PostgreSQL 15 for OLTP, PostGIS + Citus for geo-sharding
- Redis 7 for caching + Pub/Sub
- Kafka 3.6 for event backbone
- AWS EKS for container orchestration
- Next.js 14 for web admin
- React Native for mobile apps
- Prisma ORM for database access
- Stripe for payments
- Mapbox for maps

---

## 6. UI Design Goals

- Neomorphic dark mode with vivid gradient colors
- 3D shadowed animated buttons
- Smooth transitions (0.3s cubic-bezier)
- Responsive design (mobile, tablet, desktop)
- Accessibility: WCAG AA compliance
- Performance: <2s initial load time

---

## 7. Success Metrics

### Technical KPIs
- 99.99% uptime
- <300ms API latency (p95)
- 10K+ concurrent rides
- 100K+ events/second

### Product KPIs
- 4.5+ average rating
- >95% ride completion rate
- <3 minute average wait time
- <10% cancellation rate
- >80% driver retention (3 months)

### Business KPIs
- 100K+ active users (Year 1)
- Positive unit economics per ride
- Platform revenue: $XXX million (Year 1)

---

## 8. Open Decisions

| Decision | Options | Recommendation | Due Date |
|----------|---------|-----------------|------------|
| Map Provider | Google Maps, Mapbox, HERE | Mapbox | Epic 3 start |
| Payment PSP | Stripe, Adyen, Braintree | Stripe | Epic 5 start |
| Fraud ML | Build, Vendor | Hybrid (Rules + ML Phase 2) | Epic 8 start |

---

**Status**: Draft - Ready for UX Specification
**Next**: UX Expert Agent creates Frontend Specification
