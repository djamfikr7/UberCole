# Epic 7: Notifications

**From PRD**: docs/prd/prd.md
**Epic ID**: E7
**Stories**: 5
**Status**: Draft
**Dependencies**: Epic 1 (Infrastructure)

---

## Epic Goal

Build a multi-channel notification system supporting push notifications, SMS, and email with delivery tracking and fallback mechanisms to ensure users receive critical updates.

---

## Epic Stories

### Story 7.1: Push Notification Service

**User Story**: As a **user**, I want to **receive push notifications**, so that I can **stay informed about ride updates**.

**Acceptance Criteria**:
- AC7.1: Register device tokens (iOS APNs, Android FCM)
- AC7.2: Send push notifications for ride status updates
- AC7.3: Send push notifications for driver assignment
- AC7.4: Send push notifications for promotional offers
- AC7.5: Support notification preferences (opt-in/opt-out)
- AC7.6: Batch push notifications for efficiency
- AC7.7: Track delivery status
- AC7.8: Handle expired device tokens gracefully

**Dev Notes**:
- Push providers:
  - iOS: Apple Push Notification Service (APNs)
  - Android: Firebase Cloud Messaging (FCM)
- Device token storage: DeviceTokens table
- Notification types: ride_status, driver_assigned, promotional
- Batch size: 100 notifications per batch
- Delivery tracking: Sent, Delivered, Failed
- Reference: From Architecture Document (Service 9: Notification Service)

**Tech Stack**:
- Firebase Admin SDK (FCM)
- APNs (node-apn)
- Express.js + TypeScript
- Prisma ORM

**APIs**:
- `POST /api/v1/notifications/register-device`
- `POST /api/v1/notifications/unregister-device`
- `PUT /api/v1/notifications/preferences`
- Internal: `sendPushNotification(userId, type, payload)`

**Push Payload Structure**:
```json
{
  "type": "ride_status",
  "title": "Driver Arrived",
  "body": "Your driver has arrived",
  "data": {
    "rideId": "uuid",
    "status": "DRIVER_ARRIVED"
  }
}
```

**Tasks**:
- [ ] Create notification-service directory structure
- [ ] Implement device registration endpoint
- [ ] Implement device unregistration endpoint
- [ ] Implement notification preferences endpoint
- [ ] Integrate Firebase Admin SDK
- [ ] Integrate APNs
- [ ] Implement push notification sender
- [ ] Add batch sending logic
- [ ] Add delivery tracking
- [ ] Add expired token handling
- [ ] Add unit tests
- [ ] Add integration tests

**Files to Create**:
- services/notification-service/
  - src/index.ts
  - src/routes/notification.routes.ts
  - src/controllers/notification.controller.ts
  - src/services/push.service.ts
  - src/services/apn.service.ts
  - src/services/fcm.service.ts
  - src/types/notification.types.ts

---

### Story 7.2: SMS Integration

**User Story**: As a **user**, I want to **receive SMS notifications**, so that I can **get critical alerts when push fails**.

**Acceptance Criteria**:
- AC7.9: Send SMS for ride status updates
- AC7.10: Send SMS for OTP verification
- AC7.11: Send SMS for emergency alerts
- AC7.12: Support SMS preferences (opt-in/opt-out)
- AC7.13: Fallback from push to SMS on delivery failure
- AC7.14: Track SMS delivery status
- AC7.15: Rate limit SMS (max 10/day per user)
- AC7.16: Validate phone numbers

**Dev Notes**:
- SMS provider: AWS SNS or Twilio
- SMS types: ride_status, otp, emergency
- Fallback logic: Try push first, fallback to SMS after 30s
- Rate limiting: Redis-based sliding window
- Phone validation: E.164 format
- Reference: From Architecture Document (Service 9: Notification Service)

**Tech Stack**:
- AWS SNS SDK or Twilio SDK
- Express.js + TypeScript
- Redis (rate limiting)

**APIs**:
- Internal: `sendSMS(phoneNumber, message, type)`
- Internal: `sendOTP(phoneNumber, code)`
- `POST /api/v1/notifications/verify-otp`

**SMS Templates**:
- Ride status: "Your ride status has changed to {status}"
- OTP: "Your verification code is {code}. Valid for 10 minutes."
- Emergency: "Emergency alert: {message}"

**Tasks**:
- [ ] Integrate SMS provider (SNS or Twilio)
- [ ] Implement SMS sender service
- [ ] Implement OTP sender service
- [ ] Add phone number validation
- [ ] Add rate limiting
- [ ] Add fallback logic from push
- [ ] Add delivery tracking
- [ ] Add SMS preferences
- [ ] Add unit tests
- [ ] Add integration tests

**Files to Create**:
- services/notification-service/src/services/sms.service.ts
- services/notification-service/src/services/otp.service.ts

---

### Story 7.3: Email Service

**User Story**: As a **user**, I want to **receive email notifications**, so that I can **get receipts and summaries**.

**Acceptance Criteria**:
- AC7.17: Send email for ride receipts
- AC7.18: Send email for weekly summaries
- AC7.19: Send email for password reset
- AC7.20: Send email for marketing (opt-in only)
- AC7.21: Use HTML email templates
- AC7.22: Track email delivery status
- AC7.23: Handle bounces and complaints
- AC7.24: Support unsubscribe links

**Dev Notes**:
- Email provider: AWS SES
- Email templates: Handlebars or Mustache
- Template storage: S3 or filesystem
- Delivery tracking: SES events (send, delivery, bounce, complaint)
- Unsubscribe: Preference management
- Reference: From Architecture Document (Service 9: Notification Service)

**Tech Stack**:
- AWS SES SDK
- Handlebars (templates)
- Express.js + TypeScript
- Prisma ORM

**APIs**:
- Internal: `sendEmail(to, template, data)`
- Internal: `sendReceipt(userId, rideId)`
- Internal: `sendWeeklySummary(userId)`
- `POST /api/v1/notifications/unsubscribe`

**Email Templates**:
- Receipt: Ride details, fare, driver info
- Weekly summary: Rides completed, total spent, earnings (for drivers)
- Password reset: Reset link with token
- Marketing: Promotional offers

**Tasks**:
- [ ] Integrate AWS SES
- [ ] Implement email sender service
- [ ] Create HTML email templates
- [ ] Implement receipt email
- [ ] Implement weekly summary email
- [ ] Implement password reset email
- [ ] Add delivery tracking
- [ ] Add bounce/complaint handling
- [ ] Add unsubscribe logic
- [ ] Add unit tests
- [ ] Add integration tests

**Files to Create**:
- services/notification-service/src/services/email.service.ts
- services/notification-service/templates/receipt.html
- services/notification-service/templates/weekly-summary.html
- services/notification-service/templates/password-reset.html
- services/notification-service/templates/marketing.html

---

### Story 7.4: Delivery Tracking

**User Story**: As a **system**, I want to **track notification delivery**, so that I can **ensure reliability and troubleshoot issues**.

**Acceptance Criteria**:
- AC7.25: Log all notification attempts
- AC7.26: Track delivery status (sent, delivered, failed)
- AC7.27: Track delivery time
- AC7.28: Track failure reasons
- AC7.29: Query delivery logs by user
- AC7.30: Query delivery logs by date range
- AC7.31: Calculate delivery success rate (target: 99.95%)
- AC7.32: Alert on delivery rate drop below 99%

**Dev Notes**:
- Delivery log structure:
  ```
  NotificationLog {
    id: uuid,
    userId: string,
    type: 'push' | 'sms' | 'email',
    status: 'sent' | 'delivered' | 'failed',
    sentAt: timestamp,
    deliveredAt: timestamp,
    failureReason: string,
    payload: json
  }
  ```
- Success rate calculation: Delivered / Total * 100
- Alerting: PagerDuty on rate drop
- Reference: From Architecture Document (Service 9: Notification Service)

**Tech Stack**:
- Prisma ORM
- PostgreSQL
- Prometheus (metrics)
- PagerDuty (alerts)

**APIs**:
- `GET /api/v1/notifications/logs?userId=&start=&end=`
- `GET /api/v1/notifications/delivery-rate?period=`
- Internal: `logNotificationAttempt(userId, type, payload)`
- Internal: `updateDeliveryStatus(logId, status)`

**Metrics**:
- Notification success rate (push, SMS, email)
- Delivery time percentiles (p50, p95, p99)
- Failure reasons breakdown
- Daily notification volume

**Tasks**:
- [ ] Define NotificationLog Prisma model
- [ ] Implement log creation
- [ ] Implement status update
- [ ] Implement delivery log query
- [ ] Calculate delivery success rate
- [ ] Add Prometheus metrics
- [ ] Add PagerDuty alert
- [ ] Add unit tests
- [ ] Add integration tests

**Files to Create**:
- services/notification-service/src/services/delivery-tracker.service.ts
- infrastructure/prisma/schema.prisma (add NotificationLog model)

---

### Story 7.5: Fallback Mechanisms

**User Story**: As a **system**, I want to **fallback to alternative channels**, so that I can **ensure critical notifications are delivered**.

**Acceptance Criteria**:
- AC7.33: Fallback from push to SMS after 30s
- AC7.34: Fallback from SMS to email after 5 minutes
- AC7.35: Prioritize channels by notification type
- AC7.36: Respect user preferences
- AC7.37: Log all fallback attempts
- AC7.38: Prevent duplicate notifications
- AC7.39: Emergency notifications use all channels
- AC7.40: Configurable fallback delays

**Dev Notes**:
- Fallback chain:
  - Ride updates: Push → SMS → Email
  - OTP: SMS only
  - Emergency: Push + SMS + Email (simultaneous)
  - Marketing: Email only
- Deduplication: Check if already delivered via another channel
- Configurable delays: Environment variables
- Reference: From PRD (FR12: Notifications)

**Tech Stack**:
- Express.js + TypeScript
- Redis (deduplication)
- Node-cron (scheduled fallbacks)

**Fallback Logic**:
```typescript
async function sendWithFallback(userId, notification) {
  // Try push first
  const pushResult = await sendPush(userId, notification)
  if (pushResult.delivered) return

  // Fallback to SMS after 30s
  await delay(30000)
  const smsResult = await sendSMS(userId, notification)
  if (smsResult.delivered) return

  // Fallback to email after 5m
  await delay(270000)
  await sendEmail(userId, notification)
}
```

**Tasks**:
- [ ] Implement fallback orchestrator
- [ ] Add channel priority logic
- [ ] Add user preference checking
- [ ] Implement deduplication
- [ ] Add configurable delays
- [ ] Add emergency notification logic
- [ ] Log all fallback attempts
- [ ] Add unit tests
- [ ] Add integration tests

**Files to Create**:
- services/notification-service/src/services/fallback.service.ts
- services/notification-service/src/config/fallback.config.ts

---

## Epic Completion Criteria

- [ ] All 5 stories completed
- [ ] All acceptance criteria met
- [ ] Push notifications working (iOS + Android)
- [ ] SMS integration working
- [ ] Email service working
- [ ] Delivery tracking implemented
- [ ] Fallback mechanisms working
- [ ] Unit tests pass (70%+ coverage)
- [ ] Integration tests pass
- [ ] Events flowing to Kafka

---

## Epic Dependencies

**Depends On**: Epic 1 (Infrastructure) ✅

**Blocks**:
- None (can be developed in parallel with Epic 2-4)

---

## Epic Effort Estimate

**Total Effort**: 3-4 weeks
**Team Size**: 2 developers (1 backend, 1 QA)

---

## Epic Risks

| Risk | Mitigation |
|-------|------------|
| Push delivery failures | Fallback to SMS/email, retry logic |
| SMS rate limits | Respect provider limits, queue messages |
| Email bounces | Handle bounces, update preferences |
| Duplicate notifications | Deduplication logic |
| Provider downtime | Multi-provider support (future) |

---

**Status**: Draft - Ready for Story Creation
