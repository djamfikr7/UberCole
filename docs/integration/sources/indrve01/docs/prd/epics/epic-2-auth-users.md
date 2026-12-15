# Epic 2: User Management & Authentication

**From PRD**: docs/prd/prd.md
**Epic ID**: E2
**Stories**: 5
**Status**: Draft
**Dependencies**: Epic 1 (Infrastructure)

---

## Epic Goal

Build the authentication and user management services, enabling user registration, login, profile management, and driver onboarding. This is a **critical dependency** for ride booking and payment flows.

---

## Epic Stories

### Story 2.1: User Authentication Service

**User Story**: As a **user**, I want to **register and login to the platform**, so that I can **access all features securely**.

**Acceptance Criteria**:
- AC2.1: Registration endpoint (POST /auth/register)
- AC2.2: Login endpoint (POST /auth/login)
- AC2.3: JWT access token generation (24h expiry)
- AC2.4: Refresh token generation (7d expiry)
- AC2.5: Password validation (8+ chars, mixed case, numbers)
- AC2.6: Email verification before account activation
- AC2.7: Password reset endpoint (6-hour token expiry)
- AC2.8: Rate limiting (5 attempts/15min)
- AC2.9: Device fingerprinting on login
- AC2.10: Logout endpoint (invalidate session)

**Dev Notes**:
- Password hashing: bcrypt (salt rounds: 10)
- JWT signing: HS256 with secret from AWS Secrets Manager
- Token structure: { userId, userRole, iat, exp }
- Device fingerprint: Canvas fingerprint + IP reputation
- Rate limiting: Redis-based sliding window
- Email service: SES (email verification, password reset)

**Tech Stack**:
- Express.js + TypeScript
- Prisma ORM
- Redis (sessions, rate limiting)
- AWS SES (emails)
- AWS Secrets Manager (JWT secret)

**APIs**:
- `POST /api/v1/auth/register`
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/refresh`
- `POST /api/v1/auth/logout`
- `POST /api/v1/auth/forgot-password`
- `POST /api/v1/auth/reset-password`

**Events Produced**:
- `USER_REGISTERED`
- `USER_LOGGED_IN`

**Events Consumed**:
- `USER_DELETED` (cleanup)

**Tasks**:
- [ ] Create auth-service directory structure
- [ ] Implement registration endpoint
- [ ] Implement login endpoint
- [ ] Implement JWT token generation
- [ ] Implement refresh token endpoint
- [ ] Implement logout endpoint
- [ ] Implement password reset flow
- [ ] Add device fingerprinting
- [ ] Configure rate limiting
- [ ] Add unit tests (Jest)
- [ ] Add integration tests (Supertest)

**References**:
- PRD: FR1 (User Authentication)
- Architecture: docs/architecture/architecture.md (Service 2: Auth)

---

### Story 2.2: User Profile Management

**User Story**: As a **user**, I want to **manage my profile and preferences**, so that I can **personalize my experience**.

**Acceptance Criteria**:
- AC2.11: Get profile endpoint (GET /users/profile)
- AC2.12: Update profile endpoint (PUT /users/profile)
- AC2.13: Fields: firstName, lastName, avatar (5MB limit, JPG/PNG)
- AC2.14: Set preferred language (EN, ES, FR)
- AC2.15: Configure notification preferences (email, SMS, push, marketing)
- AC2.16: Profile sync across devices (web, mobile)
- AC2.17: Avatar upload validation (size, format)
- AC2.18: Offline sync support (local DB on mobile)

**Dev Notes**:
- Avatar storage: AWS S3 with encryption
- Notification preferences stored in UserProfile.notificationPreferences (JSON)
- Avatar URL: S3 signed URL (1-hour expiry)
- Offline sync: Not in Phase 1 (Phase 2)

**Tech Stack**:
- Express.js + TypeScript
- Prisma ORM
- AWS S3 (avatars)

**APIs**:
- `GET /api/v1/users/profile`
- `PUT /api/v1/users/profile`
- `GET /api/v1/users/profile/avatar/{userId}` (signed URL)
- `POST /api/v1/users/profile/avatar` (upload)

**Events Produced**:
- `PROFILE_UPDATED`

**Events Consumed**:
- `USER_DELETED` (cleanup)

**Tasks**:
- [ ] Implement get profile endpoint
- [ ] Implement update profile endpoint
- [ ] Add avatar upload endpoint
- [ ] Configure S3 bucket for avatars
- [ ] Implement signed URL generation
- [ ] Add notification preferences
- [ ] Add unit tests
- [ ] Add integration tests

**References**:
- PRD: FR2 (User Profiles)
- Architecture: docs/architecture/architecture.md (Service 3: User)

---

### Story 2.3: Driver Registration & Onboarding

**User Story**: As a **driver**, I want to **register and submit documents**, so that I can **start earning**.

**Acceptance Criteria**:
- AC2.19: Driver registration endpoint
- AC2.20: Submit vehicle information (type, plate, color, registration)
- AC2.21: Upload documents (license, insurance, vehicle registration)
- AC2.22: Document expiry validation and tracking
- AC2.23: Background check initiated async (24h turnaround)
- AC2.24: Driver status FSM: PENDING → UNDER_REVIEW → APPROVED/REJECTED
- AC2.25: Rejected drivers receive email with reason
- AC2.26: Approved drivers can set availability ON/OFF
- AC2.27: Drivers must complete vehicle compliance check

**Dev Notes**:
- Document storage: AWS S3 with encryption
- Background check: Third-party API (async, 24h)
- Status tracked in DriverProfile.status field
- Email notifications: SES for status changes
- Compliance check: Document expiry dates validated

**Tech Stack**:
- Express.js + TypeScript
- Prisma ORM
- AWS S3 (documents)
- AWS SES (notifications)
- Third-party background check API (async)

**APIs**:
- `POST /api/v1/drivers/register`
- `POST /api/v1/drivers/vehicles`
- `POST /api/v1/drivers/documents`
- `GET /api/v1/drivers/status/{driverId}`
- `PUT /api/v1/drivers/availability`

**Events Produced**:
- `DRIVER_REGISTERED`
- `DRIVER_APPROVED`
- `DRIVER_REJECTED`
- `DRIVER_AVAILABILITY_CHANGED`

**Tasks**:
- [ ] Implement driver registration endpoint
- [ ] Implement vehicle information endpoint
- [ ] Implement document upload endpoint
- [ ] Configure S3 for document storage
- [ ] Implement background check integration
- [ ] Implement driver status FSM
- [ ] Implement availability endpoint
- [ ] Add email notifications for status changes
- [ ] Add unit tests
- [ ] Add integration tests

**References**:
- PRD: FR3 (Driver Registration)
- Architecture: docs/architecture/architecture.md (Service 3: User)

---

### Story 2.4: Driver Availability & Presence

**User Story**: As a **driver**, I want to **set my availability and share my location**, so that I can **receive ride requests**.

**Acceptance Criteria**:
- AC2.28: Toggle ON/OFF availability
- AC2.29: Share current location (GPS) when online
- AC2.30: See earnings breakdown (Total, This Week, This Month, Payout Pending)
- AC2.31: See completed rides and rating
- AC2.32: Real-time presence in Redis (TTL-based liveness)
- AC2.33: Geo-sharded by city
- AC2.34: Offline support (not Phase 1)

**Dev Notes**:
- Presence system: Redis sorted sets with 30-minute TTL
- Geo-sharding: driver:{cityId}:online
- Location updates: Publish to Redis Pub/Sub when online
- Earnings: DriverEarnings table with breakdown

**Tech Stack**:
- Express.js + TypeScript
- Prisma ORM
- Redis (presence system)

**APIs**:
- `PUT /api/v1/drivers/availability` (toggle ON/OFF, location)
- `GET /api/v1/drivers/earnings/{driverId}`
- `GET /api/v1/drivers/rides/{driverId}`

**Events Produced**:
- `DRIVER_AVAILABILITY_CHANGED`

**Events Consumed**:
- `RIDE_COMPLETED` (update earnings)
- `DRIVER_RATED` (update rating)

**Tasks**:
- [ ] Implement availability endpoint
- [ ] Implement presence system (Redis sorted sets)
- [ ] Implement earnings query endpoint
- [ ] Implement rides history endpoint
- [ ] Add geo-sharding logic
- [ ] Add unit tests
- [ ] Add integration tests

**References**:
- PRD: FR14 (Driver Availability)
- Architecture: docs/architecture/architecture.md (Service 3: User)

---

### Story 2.5: Rating System

**User Story**: As a **user**, I want to **rate rides**, so that I can **provide feedback**.

**Acceptance Criteria**:
- AC2.35: Submit rating endpoint (1-5 stars)
- AC2.36: Rate both driver and passenger (mutual)
- AC2.37: Rating affects matching score (20% weight)
- AC2.38: Cannot rate after 24 hours
- AC2.39: Flag inappropriate content
- AC2.40: Rating stored in DriverProfile.completedRides / UserProfile

**Dev Notes**:
- Rating range: 1-5 stars
- Rating affects matching: w3*DriverRating (20% weight in score function)
- Rating window: 24 hours after ride completion
- Inappropriate content: Flagged for review, not counted in rating
- Rating history: Stored for fraud detection (suspicious patterns)

**Tech Stack**:
- Express.js + TypeScript
- Prisma ORM

**APIs**:
- `POST /api/v1/ratings/submit`
- `GET /api/v1/ratings/history/{userId}`

**Events Produced**:
- `DRIVER_RATED`

**Events Consumed**:
- `RIDE_COMPLETED` (allow rating)

**Tasks**:
- [ ] Implement rating submission endpoint
- [ ] Implement rating history endpoint
- [ ] Add inappropriate content flag
- [ ] Implement 24-hour window check
- [ ] Update matching service with new rating
- [ ] Add unit tests
- [ ] Add integration tests

**References**:
- PRD: FR15 (Rating System)
- Architecture: docs/architecture/architecture.md (Service 3: User)

---

## Epic Completion Criteria

- [ ] All 5 stories completed
- [ ] All acceptance criteria met
- [ ] Unit tests pass (70%+ coverage)
- [ ] Integration tests pass
- [ ] Events flowing to Kafka

---

## Epic Dependencies

**Depends On**: Epic 1 (Infrastructure)
**Blocks**:
- Epic 3 (Ride Flow) - needs Auth
- Epic 4 (Matching) - needs Driver Availability

---

## Epic Effort Estimate

**Total Effort**: 3-4 weeks
**Team Size**: 2-3 developers

---

**Status**: Draft - Ready for Story Creation
