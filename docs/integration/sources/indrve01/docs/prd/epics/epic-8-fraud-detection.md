# Epic 8: Fraud Detection

**From PRD**: docs/prd/prd.md
**Epic ID**: E8
**Stories**: 7
**Status**: Draft
**Dependencies**: Epic 1 (Infrastructure), Epic 2 (User Management)

---

## Epic Goal

Build a multi-layer fraud detection system with real-time streaming analysis, risk scoring, and automated blocking to protect the platform from fraudulent activities.

---

## Epic Stories

### Story 8.1: Device Layer Detection

**User Story**: As a **fraud service**, I want to **detect compromised devices**, so that I can **block rooted/emulator devices**.

**Acceptance Criteria**:
- AC8.1: Detect rooted Android devices
- AC8.2: Detect jailbroken iOS devices
- AC8.3: Detect emulator/simulator environments
- AC8.4: Detect device fingerprint changes
- AC8.5: Block devices flagged as compromised
- AC8.6: Log device analysis results
- AC8.7: Support device whitelist (admin override)
- AC8.8: Rate limit device analysis requests

**Dev Notes**:
- Detection methods:
  - Android: Check for su binary, test-keys, SuperSU app
  - iOS: Check for Cydia substrate, jailbreak detection APIs
  - Emulator: Check for known emulator properties (Genymotion, BlueStacks)
- Device fingerprint: Canvas fingerprint, user agent, screen resolution
- Blocking: Return 403 Forbidden with reason
- Whitelist: Admin can approve specific devices
- Reference: From PRD (FR10: Fraud Detection)

**Tech Stack**:
- Express.js + TypeScript
- Device detection libraries (root-detection, jailbreak-detection)
- Prisma ORM
- Redis (caching)

**APIs**:
- `POST /api/v1/fraud/analyze-device`
- Internal: `isDeviceCompromised(deviceInfo)`
- `GET /api/v1/fraud/devices/whitelist` (admin)
- `POST /api/v1/fraud/devices/whitelist` (admin)

**Device Analysis Payload**:
```json
{
  "platform": "android|ios",
  "userAgent": "string",
  "screenResolution": "widthxheight",
  "deviceFingerprint": "sha256_hash",
  "isRooted": boolean,
  "isJailbroken": boolean,
  "isEmulator": boolean
}
```

**Tasks**:
- [ ] Create fraud-service directory structure
- [ ] Implement Android root detection
- [ ] Implement iOS jailbreak detection
- [ ] Implement emulator detection
- [ ] Implement device fingerprinting
- [ ] Add blocking logic
- [ ] Add device whitelist management
- [ ] Add analysis logging
- [ ] Add rate limiting
- [ ] Add unit tests
- [ ] Add integration tests

**Files to Create**:
- services/fraud-service/
  - src/index.ts
  - src/routes/fraud.routes.ts
  - src/controllers/fraud.controller.ts
  - src/services/device.service.ts
  - src/services/fingerprint.service.ts
  - src/types/fraud.types.ts

---

### Story 8.2: Location Layer Detection

**User Story**: As a **fraud service**, I want to **detect GPS spoofing**, so that I can **prevent location-based fraud**.

**Acceptance Criteria**:
- AC8.9: Detect GPS location jumps (>5km in <30s)
- AC8.10: Detect impossible velocities (>200km/h)
- AC8.11: Detect location patterns (same coordinates repeated)
- AC8.12: Detect VPN usage (IP location mismatch)
- AC8.13: Flag suspicious location events
- AC8.14: Block users with repeated violations
- AC8.15: Log location analysis results
- AC8.16: Support location whitelist (admin override)

**Dev Notes**:
- Detection methods:
  - Velocity check: distance / time > 200km/h
  - Location jump: Haversine distance > 5km in <30s
  - Pattern detection: Same coordinates for >10 updates
  - VPN detection: Compare IP geolocation with GPS
- Violation threshold: 3 violations within 1 hour = block
- Whitelist: Admin can approve specific users
- Reference: From PRD (FR10: Fraud Detection)

**Tech Stack**:
- Express.js + TypeScript
- Geolocation libraries (haversine, geolib)
- IP geolocation API (MaxMind)
- Prisma ORM
- Redis (caching)

**APIs**:
- `POST /api/v1/fraud/analyze-location`
- Internal: `isLocationSuspicious(userId, location)`
- `GET /api/v1/fraud/locations/whitelist` (admin)
- `POST /api/v1/fraud/locations/whitelist` (admin)

**Location Analysis Payload**:
```json
{
  "userId": "uuid",
  "latitude": number,
  "longitude": number,
  "timestamp": "ISO-8601",
  "ipAddress": "string",
  "previousLocations": [
    { "latitude": number, "longitude": number, "timestamp": "ISO-8601" }
  ]
}
```

**Tasks**:
- [ ] Implement velocity detection
- [ ] Implement location jump detection
- [ ] Implement pattern detection
- [ ] Implement VPN detection
- [ ] Add violation tracking
- [ ] Add blocking logic
- [ ] Add location whitelist management
- [ ] Add analysis logging
- [ ] Add unit tests
- [ ] Add integration tests

**Files to Create**:
- services/fraud-service/src/services/location.service.ts
- services/fraud-service/src/services/vpn.service.ts

---

### Story 8.3: Behavior Layer Detection

**User Story**: As a **fraud service**, I want to **detect behavioral anomalies**, so that I can **identify suspicious user patterns**.

**Acceptance Criteria**:
- AC8.17: Detect rapid ride cancellations (>5/day)
- AC8.18: Detect unusual payment patterns (>10 declined cards)
- AC8.19: Detect account creation spikes (same IP/device)
- AC8.20: Detect rating manipulation (mutual 5-star ratings)
- AC8.21: Detect suspicious ride patterns (same route repeatedly)
- AC8.22: Flag suspicious behaviors
- AC8.23: Throttle flagged accounts
- AC8.24: Log behavior analysis results

**Dev Notes**:
- Detection rules:
  - Rapid cancellations: >5 rides cancelled within 24h
  - Payment anomalies: >3 declined cards in 1h
  - Account spikes: >5 accounts from same IP in 1h
  - Rating manipulation: Same users always rate each other 5 stars
  - Route patterns: Same pickup/dropoff >10 times
- Throttling: Reduce API rate limits for flagged accounts
- Reference: From PRD (FR10: Fraud Detection)

**Tech Stack**:
- Express.js + TypeScript
- Prisma ORM
- Redis (caching, rate limiting)
- Apache Flink (streaming analysis, Phase 2)

**APIs**:
- Internal: `analyzeBehavior(userId, eventType, data)`
- Internal: `isBehaviorSuspicious(userId)`
- `GET /api/v1/fraud/behavior/flags` (admin)
- `PUT /api/v1/fraud/behavior/flags/{id}/resolve` (admin)

**Behavior Analysis Events**:
- `ride_cancelled`
- `payment_declined`
- `account_created`
- `rating_submitted`
- `ride_completed`

**Tasks**:
- [ ] Implement rapid cancellation detection
- [ ] Implement payment anomaly detection
- [ ] Implement account spike detection
- [ ] Implement rating manipulation detection
- [ ] Implement route pattern detection
- [ ] Add flagging logic
- [ ] Add throttling logic
- [ ] Add analysis logging
- [ ] Add unit tests
- [ ] Add integration tests

**Files to Create**:
- services/fraud-service/src/services/behavior.service.ts

---

### Story 8.4: Financial Layer Detection

**User Story**: As a **fraud service**, I want to **detect financial fraud**, so that I can **protect against payment abuse**.

**Acceptance Criteria**:
- AC8.25: Track card decline counts per user
- AC8.26: Detect stolen card usage (multiple accounts, same card)
- AC8.27: Detect refund abuse (excessive refunds)
- AC8.28: Detect payout manipulation (fraudulent earnings)
- AC8.29: Block users with >3 declined cards
- AC8.30: Flag suspicious financial activities
- AC8.31: Log financial analysis results
- AC8.32: Integrate with Payment Service

**Dev Notes**:
- Detection rules:
  - Card declines: >3 declined cards in 24h = block
  - Stolen cards: Same card fingerprint across >2 accounts
  - Refund abuse: >50% refund rate
  - Payout manipulation: Unusual earnings patterns
- Card fingerprint: Last 4 digits + expiry + holder name
- Reference: From PRD (FR10: Fraud Detection)

**Tech Stack**:
- Express.js + TypeScript
- Prisma ORM
- Redis (caching)
- Stripe API (card data)

**APIs**:
- Internal: `analyzeFinancialEvent(userId, eventType, data)`
- Internal: `isFinancialSuspicious(userId)`
- `GET /api/v1/fraud/financial/flags` (admin)
- `PUT /api/v1/fraud/financial/flags/{id}/resolve` (admin)

**Financial Events**:
- `payment_declined`
- `payment_succeeded`
- `refund_requested`
- `payout_processed`

**Tasks**:
- [ ] Implement card decline tracking
- [ ] Implement stolen card detection
- [ ] Implement refund abuse detection
- [ ] Implement payout manipulation detection
- [ ] Add blocking logic
- [ ] Add flagging logic
- [ ] Add analysis logging
- [ ] Integrate with Payment Service
- [ ] Add unit tests
- [ ] Add integration tests

**Files to Create**:
- services/fraud-service/src/services/financial.service.ts

---

### Story 8.5: Network Layer Detection

**User Story**: As a **fraud service**, I want to **detect network-based fraud**, so that I can **prevent Sybil attacks**.

**Acceptance Criteria**:
- AC8.33: Detect multiple accounts from same IP
- AC8.34: Detect bot traffic (high request rate)
- AC8.35: Detect proxy/VPN usage
- AC8.36: Detect IP reputation issues (blacklisted IPs)
- AC8.37: Block suspicious IP addresses
- AC8.38: Flag suspicious network activities
- AC8.39: Log network analysis results
- AC8.40: Support IP whitelist (admin override)

**Dev Notes**:
- Detection rules:
  - Sybil attack: >5 accounts from same IP in 1h
  - Bot traffic: >1000 requests/min from same IP
  - Proxy/VPN: Check against known proxy lists
  - IP reputation: AbuseIPDB, Project Honey Pot
- Blocking: Return 403 Forbidden with reason
- Whitelist: Admin can approve specific IPs
- Reference: From PRD (FR10: Fraud Detection)

**Tech Stack**:
- Express.js + TypeScript
- IP reputation APIs (AbuseIPDB, Project Honey Pot)
- Proxy detection APIs (IPQualityScore)
- Prisma ORM
- Redis (caching, rate limiting)

**APIs**:
- `POST /api/v1/fraud/analyze-network`
- Internal: `isNetworkSuspicious(ipAddress)`
- `GET /api/v1/fraud/network/whitelist` (admin)
- `POST /api/v1/fraud/network/whitelist` (admin)

**Network Analysis Payload**:
```json
{
  "ipAddress": "string",
  "userAgent": "string",
  "requestCount": number,
  "timeWindow": "1h"
}
```

**Tasks**:
- [ ] Implement Sybil attack detection
- [ ] Implement bot traffic detection
- [ ] Implement proxy/VPN detection
- [ ] Implement IP reputation checking
- [ ] Add IP blocking logic
- [ ] Add IP whitelist management
- [ ] Add analysis logging
- [ ] Add unit tests
- [ ] Add integration tests

**Files to Create**:
- services/fraud-service/src/services/network.service.ts
- services/fraud-service/src/services/ip-reputation.service.ts

---

### Story 8.6: Risk Scoring Engine

**User Story**: As a **fraud service**, I want to **calculate risk scores**, so that I can **prioritize fraud detection**.

**Acceptance Criteria**:
- AC8.41: Calculate risk score per user (0-100)
- AC8.42: Aggregate scores from all detection layers
- AC8.43: Weight scores by severity (device=30%, location=25%, behavior=20%, financial=15%, network=10%)
- AC8.44: Define risk levels (Low=0-25, Medium=26-50, High=51-75, Critical=76-100)
- AC8.45: Auto-block users with Critical score
- AC8.46: Throttle users with High score
- AC8.47: Log risk score history
- AC8.48: Query risk score by user

**Dev Notes**:
- Risk score formula:
  ```
  RiskScore = 0.3*DeviceScore + 0.25*LocationScore + 0.2*BehaviorScore
             + 0.15*FinancialScore + 0.1*NetworkScore
  ```
- Risk levels:
  - Low (0-25): Allow, monitor
  - Medium (26-50): Allow, throttle (50% rate limit)
  - High (51-75): Allow, throttle (25% rate limit), flag for review
  - Critical (76-100): Block, auto-create fraud alert
- Score history: Track score changes over time
- Reference: From PRD (FR10: Fraud Detection)

**Tech Stack**:
- Express.js + TypeScript
- Prisma ORM
- Redis (caching)

**APIs**:
- `GET /api/v1/fraud/risk-score/{userId}`
- Internal: `calculateRiskScore(userId)`
- Internal: `updateRiskScore(userId, layer, score)`
- `GET /api/v1/fraud/risk-scores?level=`

**Risk Score Structure**:
```json
{
  "userId": "uuid",
  "overallScore": 75,
  "deviceScore": 80,
  "locationScore": 70,
  "behaviorScore": 65,
  "financialScore": 85,
  "networkScore": 60,
  "riskLevel": "HIGH",
  "calculatedAt": "ISO-8601"
}
```

**Tasks**:
- [ ] Implement risk score calculation
- [ ] Add layer aggregation logic
- [ ] Add risk level classification
- [ ] Add auto-blocking logic
- [ ] Add throttling logic
- [ ] Implement score history tracking
- [ ] Add risk score query endpoint
- [ ] Add unit tests
- [ ] Add integration tests

**Files to Create**:
- services/fraud-service/src/services/risk-scoring.service.ts
- infrastructure/prisma/schema.prisma (add RiskScore model)

---

### Story 8.7: Analyst Dashboard

**User Story**: As a **fraud analyst**, I want to **review flagged activities**, so that I can **take action on fraudulent accounts**.

**Acceptance Criteria**:
- AC8.49: Display list of flagged users with risk scores
- AC8.50: Filter flags by risk level, layer, date range
- AC8.51: View user details (profile, activity history, risk score history)
- AC8.52: View detection layer results (device, location, behavior, financial, network)
- AC8.53: Take actions: Block, Unban, Whitelist, Throttle
- AC8.54: Add notes to flagged accounts
- AC8.55: Export fraud reports (CSV, PDF)
- AC8.56: Real-time updates via WebSocket

**Dev Notes**:
- Dashboard features:
  - Flagged users table with risk scores
  - User details modal with full history
  - Action buttons (Block, Unban, Whitelist, Throttle)
  - Notes system for analyst comments
  - Export functionality
- Real-time updates: Socket.io for new flags
- Reference: From Architecture Document (Service 8: Fraud Service)

**Tech Stack**:
- Next.js 14 + TypeScript
- Socket.io client
- TanStack Query
- Prisma ORM

**APIs**:
- `GET /api/v1/fraud/flags?level=&layer=&start=&end=`
- `GET /api/v1/fraud/flags/{id}`
- `POST /api/v1/fraud/flags/{id}/block`
- `POST /api/v1/fraud/flags/{id}/unban`
- `POST /api/v1/fraud/flags/{id}/whitelist`
- `POST /api/v1/fraud/flags/{id}/throttle`
- `POST /api/v1/fraud/flags/{id}/notes`
- `GET /api/v1/fraud/export?format=`
- WebSocket: `/socket.io/`

**Dashboard Components**:
- Flagged users table
- User details modal
- Risk score chart
- Detection layer results
- Action buttons
- Notes system
- Export buttons

**Tasks**:
- [ ] Create fraud dashboard page
- [ ] Implement flagged users table
- [ ] Implement user details modal
- [ ] Add action buttons (Block, Unban, Whitelist, Throttle)
- [ ] Add notes system
- [ ] Implement filters
- [ ] Add export functionality
- [ ] Add WebSocket updates
- [ ] Add unit tests
- [ ] Add integration tests

**Files to Create**:
- apps/web-admin/src/pages/fraud-dashboard.tsx
- apps/web-admin/src/components/fraud/FlaggedUsersTable.tsx
- apps/web-admin/src/components/fraud/UserDetailsModal.tsx
- apps/web-admin/src/components/fraud/RiskScoreChart.tsx
- apps/web-admin/src/components/fraud/DetectionLayerResults.tsx

---

## Epic Completion Criteria

- [ ] All 7 stories completed
- [ ] All acceptance criteria met
- [ ] All 5 detection layers implemented
- [ ] Risk scoring engine working
- [ ] Analyst dashboard functional
- [ ] Unit tests pass (70%+ coverage)
- [ ] Integration tests pass
- [ ] Events flowing to Kafka

---

## Epic Dependencies

**Depends On**:
- Epic 1 (Infrastructure) ✅
- Epic 2 (User Management) ✅

**Blocks**:
- None (can be developed in parallel with Epic 3-4)

---

## Epic Effort Estimate

**Total Effort**: 5-6 weeks
**Team Size**: 2-3 developers (1 backend, 1 frontend, 1 data scientist)

---

## Epic Risks

| Risk | Mitigation |
|-------|------------|
| False positives | Whitelist system, analyst review, gradual throttling |
| Detection bypass | Multiple layers, ML models (Phase 2), regular updates |
| Performance impact | Caching, async processing, rate limiting |
| Privacy concerns | Data anonymization, GDPR compliance |
| Evolving fraud tactics | Regular rule updates, ML model retraining |

---

**Status**: Draft - Ready for Story Creation
