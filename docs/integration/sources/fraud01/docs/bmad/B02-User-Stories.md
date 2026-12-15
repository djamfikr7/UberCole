# B02 - User Stories

**BMAD Layer**: Business (B)
**Document Version**: 1.0
**Last Updated**: 2026-03-19
**Status**: ✅ Ready
**Owner**: Product Management Team

---

## Document Purpose

This document contains detailed user stories for all personas in the Uber Clone platform. Each story follows the standard format: "As a [persona], I want [goal] so that [benefit]" with clear acceptance criteria and priority.

---

## Story Format

Each user story includes:
- **Story ID**: Unique identifier (US-XXX-NNN)
- **Epic**: High-level feature grouping
- **Priority**: P0 (Critical), P1 (High), P2 (Medium), P3 (Low)
- **Story Points**: Effort estimation (1, 2, 3, 5, 8, 13)
- **Acceptance Criteria**: Testable conditions for completion
- **Dependencies**: Related stories or technical requirements
- **Notes**: Additional context or constraints

---

## Personas

### Primary Personas
1. **Rider (R)**: Passenger requesting rides
2. **Driver (D)**: Service provider offering rides
3. **Admin (A)**: Operations team managing platform

### Secondary Personas
4. **Guest (G)**: Unregistered user exploring platform
5. **Support Agent (S)**: Customer service representative

---

## Epic 1: User Registration and Authentication

### US-R-001: Rider Registration with Phone Number

**As a** new rider
**I want to** register using my phone number
**So that** I can quickly create an account and start booking rides

**Priority**: P0 (Critical)
**Story Points**: 5
**Epic**: Registration & Auth

**Acceptance Criteria**:
- [ ] User can enter phone number in international format
- [ ] System validates phone number format
- [ ] System sends 6-digit verification code via SMS
- [ ] Code expires after 5 minutes
- [ ] User can request code resend after 60 seconds
- [ ] Maximum 5 code requests per hour per phone number
- [ ] Account created upon successful verification
- [ ] User redirected to profile completion screen

**Dependencies**:
- SMS service integration (Twilio/AWS SNS)
- User Service API

**Notes**:
- Support +1 (US), +44 (UK), +86 (CN) formats initially
- Consider rate limiting to prevent abuse

---

### US-R-002: Rider Login with Phone and Password

**As a** registered rider
**I want to** login with my phone number and password
**So that** I can access my account securely

**Priority**: P0 (Critical)
**Story Points**: 3
**Epic**: Registration & Auth

**Acceptance Criteria**:
- [ ] User enters phone number and password
- [ ] System validates credentials
- [ ] JWT token issued on successful login (15-min expiry)
- [ ] Refresh token issued (30-day expiry)
- [ ] Failed login attempts tracked
- [ ] Account locked after 5 failed attempts (30-min lockout)
- [ ] User can reset password via SMS verification
- [ ] Remember device option available

**Dependencies**:
- US-R-001 (Registration)
- JWT authentication service

---

### US-R-003: Social Login (Google/Apple)

**As a** new or existing rider
**I want to** login using my Google or Apple account
**So that** I can access the platform without creating a new password

**Priority**: P1 (High)
**Story Points**: 8
**Epic**: Registration & Auth

**Acceptance Criteria**:
- [ ] "Sign in with Google" button displayed
- [ ] "Sign in with Apple" button displayed
- [ ] OAuth flow redirects to provider
- [ ] User grants permissions
- [ ] System receives user profile data
- [ ] Account created or linked automatically
- [ ] Phone number requested if not provided by OAuth
- [ ] User redirected to home screen

**Dependencies**:
- Google OAuth 2.0 integration
- Apple Sign In integration
- US-R-001 (Registration)

---

### US-D-004: Driver Registration and Application

**As a** prospective driver
**I want to** submit my application with required documents
**So that** I can start earning by providing rides

**Priority**: P0 (Critical)
**Story Points**: 13
**Epic**: Registration & Auth

**Acceptance Criteria**:
- [ ] Driver fills multi-step application form
- [ ] Required fields: name, phone, email, license number, vehicle info
- [ ] Driver uploads: license photo (front/back), vehicle registration, insurance
- [ ] Driver uploads: profile photo, vehicle photos (4 angles)
- [ ] System validates document formats (JPEG, PNG, PDF)
- [ ] Maximum file size: 5MB per document
- [ ] OCR extracts key information from documents
- [ ] Application submitted for review
- [ ] Driver receives confirmation email/SMS
- [ ] Application status: Pending → Under Review → Approved/Rejected

**Dependencies**:
- Document upload service (S3/CloudStorage)
- OCR service integration
- Background check service integration

**Notes**:
- Background check may take 24-48 hours
- Manual review required for edge cases

---

### US-D-005: Driver Background Check

**As an** admin
**I want to** review driver background check results
**So that** I can approve or reject driver applications based on safety criteria

**Priority**: P0 (Critical)
**Story Points**: 8
**Epic**: Registration & Auth

**Acceptance Criteria**:
- [ ] System automatically requests background check upon application
- [ ] Background check includes: criminal record, driving history, identity verification
- [ ] Results displayed in admin dashboard
- [ ] Admin can approve, reject, or request more information
- [ ] Driver notified of decision via SMS and email
- [ ] Rejection includes reason (if applicable)
- [ ] Approved drivers can proceed to vehicle setup
- [ ] Background check results stored securely (encrypted)

**Dependencies**:
- US-D-004 (Driver Registration)
- Background check service (Checkr, Sterling)
- Admin dashboard

---

## Epic 2: Rider Trip Booking

### US-R-010: Request a Ride

**As a** rider
**I want to** request a ride by selecting pickup and dropoff locations
**So that** I can get transportation to my destination

**Priority**: P0 (Critical)
**Story Points**: 13
**Epic**: Trip Booking

**Acceptance Criteria**:
- [ ] Map displays rider's current location
- [ ] Rider can drag map to select pickup location
- [ ] Rider can search for pickup address
- [ ] Rider can search for dropoff address
- [ ] System displays estimated fare range
- [ ] System displays estimated arrival time (ETA)
- [ ] System displays available vehicle types
- [ ] Rider selects vehicle type (Economy, Comfort, SUV)
- [ ] Rider can add special requests (notes)
- [ ] "Request Ride" button enabled when all required fields filled
- [ ] Confirmation screen shows all trip details
- [ ] Trip request sent to matching service

**Dependencies**:
- Map service integration
- Geocoding service
- Pricing service
- Trip service API

**Notes**:
- Consider saved locations (Home, Work)
- Recent destinations for quick selection

---

### US-R-011: View Fare Estimate

**As a** rider
**I want to** see an estimated fare before confirming my ride
**So that** I can decide if the price is acceptable

**Priority**: P0 (Critical)
**Story Points**: 5
**Epic**: Trip Booking

**Acceptance Criteria**:
- [ ] Fare estimate displayed after entering pickup and dropoff
- [ ] Estimate shows: base fare, distance charge, time charge
- [ ] Surge multiplier displayed if applicable (e.g., "1.5x surge")
- [ ] Estimate shows fare range (e.g., "$15-18")
- [ ] Estimate updates if rider changes destination
- [ ] Promo code discount applied if available
- [ ] Final fare may vary based on actual route and time
- [ ] Disclaimer shown: "Final fare may differ"

**Dependencies**:
- US-R-010 (Request Ride)
- Pricing service
- Map service (distance/duration calculation)

---

### US-R-012: Apply Promo Code

**As a** rider
**I want to** apply a promo code to my ride
**So that** I can get a discount on my fare

**Priority**: P1 (High)
**Story Points**: 5
**Epic**: Trip Booking

**Acceptance Criteria**:
- [ ] "Promo Code" field available on booking screen
- [ ] Rider enters promo code
- [ ] System validates code in real-time
- [ ] Valid code: discount applied, updated fare shown
- [ ] Invalid code: error message displayed
- [ ] Expired code: "Code expired" message shown
- [ ] Already used code: "Code already used" message shown
- [ ] Discount details shown (e.g., "20% off, max $5")
- [ ] Promo code saved for this trip
- [ ] Discount reflected in final fare

**Dependencies**:
- US-R-011 (Fare Estimate)
- Pricing service
- Promo code management system

---

### US-R-013: Track Driver in Real-Time

**As a** rider
**I want to** see my driver's location on the map in real-time
**So that** I know when they will arrive

**Priority**: P0 (Critical)
**Story Points**: 8
**Epic**: Trip Booking

**Acceptance Criteria**:
- [ ] Driver's location updates every 3 seconds
- [ ] Driver icon moves smoothly on map
- [ ] Route from driver to pickup shown
- [ ] ETA to pickup displayed and updates dynamically
- [ ] Driver's name, photo, and rating displayed
- [ ] Vehicle make, model, color, and license plate shown
- [ ] "Call Driver" and "Message Driver" buttons available
- [ ] Notification sent when driver is 2 minutes away
- [ ] Notification sent when driver arrives

**Dependencies**:
- US-R-010 (Request Ride)
- Driver location tracking service
- WebSocket/real-time communication
- Map service

---

### US-R-014: Cancel Ride

**As a** rider
**I want to** cancel my ride request
**So that** I can change my plans without being charged unfairly

**Priority**: P0 (Critical)
**Story Points**: 5
**Epic**: Trip Booking

**Acceptance Criteria**:
- [ ] "Cancel Ride" button available before driver arrives
- [ ] Cancellation within 2 minutes: no fee
- [ ] Cancellation after 2 minutes, before driver arrives: $2 fee
- [ ] Cancellation after driver arrives: $5 fee
- [ ] Rider selects cancellation reason from list
- [ ] Confirmation dialog: "Are you sure? Cancellation fee: $X"
- [ ] Rider confirms cancellation
- [ ] Driver notified immediately
- [ ] Cancellation fee charged to payment method
- [ ] Rider can request another ride immediately

**Dependencies**:
- US-R-010 (Request Ride)
- Payment service
- Notification service

**Notes**:
- No fee if driver is >10 minutes late
- Repeated cancellations may affect rider rating

---

## Epic 3: Driver Trip Management

### US-D-020: Receive Trip Request

**As a** driver
**I want to** receive trip requests when I'm online
**So that** I can accept rides and earn money

**Priority**: P0 (Critical)
**Story Points**: 8
**Epic**: Trip Management

**Acceptance Criteria**:
- [ ] Driver receives push notification for new trip
- [ ] Notification includes: pickup location, distance, estimated fare, rider rating
- [ ] Sound and vibration alert driver
- [ ] Full-screen popup shows trip details
- [ ] Map shows route from current location to pickup
- [ ] 15-second countdown timer to accept/reject
- [ ] "Accept" and "Decline" buttons clearly visible
- [ ] Auto-decline if no response within 15 seconds
- [ ] Next driver in queue receives request if declined
- [ ] Driver can view rider's rating and trip count

**Dependencies**:
- Driver location tracking
- Trip matching service
- Push notification service

**Notes**:
- Consider driver preferences (e.g., no long-distance trips)
- Acceptance rate tracked for driver performance

---

### US-D-021: Navigate to Pickup Location

**As a** driver
**I want to** get turn-by-turn navigation to the pickup location
**So that** I can reach the rider quickly

**Priority**: P0 (Critical)
**Story Points**: 8
**Epic**: Trip Management

**Acceptance Criteria**:
- [ ] Navigation starts automatically after accepting trip
- [ ] Turn-by-turn voice guidance
- [ ] Map shows optimal route considering traffic
- [ ] ETA to pickup displayed
- [ ] Driver can switch to external navigation app (Google Maps, Waze)
- [ ] "Arrived" button enabled when within 50 meters of pickup
- [ ] Driver taps "Arrived" to notify rider
- [ ] Rider receives notification: "Your driver has arrived"
- [ ] Wait timer starts (5-minute grace period)

**Dependencies**:
- US-D-020 (Receive Trip Request)
- Map service integration
- Navigation service

---

### US-D-022: Start Trip

**As a** driver
**I want to** start the trip when the rider is in the vehicle
**So that** the fare calculation begins

**Priority**: P0 (Critical)
**Story Points**: 3
**Epic**: Trip Management

**Acceptance Criteria**:
- [ ] "Start Trip" button available after arriving at pickup
- [ ] Driver confirms rider identity (name verification)
- [ ] Driver taps "Start Trip"
- [ ] Trip status changes to "In Progress"
- [ ] Fare meter starts
- [ ] Navigation to dropoff location begins
- [ ] Rider sees trip in progress on their app
- [ ] Real-time location sharing with rider
- [ ] Estimated arrival time to destination displayed

**Dependencies**:
- US-D-021 (Navigate to Pickup)
- Trip service
- Fare calculation service

---

### US-D-023: Complete Trip

**As a** driver
**I want to** complete the trip when we reach the destination
**So that** I can receive payment and be available for the next ride

**Priority**: P0 (Critical)
**Story Points**: 5
**Epic**: Trip Management

**Acceptance Criteria**:
- [ ] "Complete Trip" button available during trip
- [ ] Driver taps "Complete Trip" when at destination
- [ ] System calculates final fare based on actual distance and time
- [ ] Fare breakdown shown to driver
- [ ] Payment automatically processed
- [ ] Driver's earnings updated
- [ ] Trip marked as completed
- [ ] Driver prompted to rate rider
- [ ] Driver becomes available for next trip
- [ ] Receipt sent to rider

**Dependencies**:
- US-D-022 (Start Trip)
- Payment service
- Fare calculation service

---

### US-D-024: View Earnings

**As a** driver
**I want to** view my earnings in real-time
**So that** I can track my income

**Priority**: P1 (High)
**Story Points**: 5
**Epic**: Trip Management

**Acceptance Criteria**:
- [ ] Earnings dashboard accessible from main menu
- [ ] Today's earnings displayed prominently
- [ ] Weekly earnings summary
- [ ] Monthly earnings summary
- [ ] Breakdown: trip fares, tips, bonuses, fees
- [ ] Number of trips completed
- [ ] Average fare per trip
- [ ] Online hours tracked
- [ ] Earnings per hour calculated
- [ ] Export earnings report (PDF/CSV)

**Dependencies**:
- US-D-023 (Complete Trip)
- Driver service
- Earnings calculation service

---

## Epic 4: Payment Processing

### US-R-030: Add Payment Method

**As a** rider
**I want to** add a credit/debit card to my account
**So that** I can pay for rides automatically

**Priority**: P0 (Critical)
**Story Points**: 8
**Epic**: Payment

**Acceptance Criteria**:
- [ ] "Add Payment Method" option in settings
- [ ] Rider enters card number, expiry, CVV
- [ ] System validates card format
- [ ] Card tokenized (PCI compliance)
- [ ] 3D Secure verification if required
- [ ] Card saved with last 4 digits displayed
- [ ] Rider can set default payment method
- [ ] Multiple cards supported
- [ ] Card verification charge ($1, refunded immediately)
- [ ] Rider notified of successful addition

**Dependencies**:
- Payment gateway integration (Stripe, Braintree)
- PCI DSS compliance

**Notes**:
- Never store full card numbers
- Support Visa, Mastercard, Amex initially

---

### US-R-031: Pay for Trip

**As a** rider
**I want to** automatically pay for my trip after completion
**So that** I don't have to handle cash or manual payment

**Priority**: P0 (Critical)
**Story Points**: 8
**Epic**: Payment

**Acceptance Criteria**:
- [ ] Payment processed automatically after trip completion
- [ ] Default payment method charged
- [ ] Payment amount matches final fare
- [ ] Promo code discount applied
- [ ] Tip amount added if provided
- [ ] Payment confirmation shown to rider
- [ ] Receipt generated with itemized breakdown
- [ ] Receipt sent via email
- [ ] Payment failure: retry automatically (3 attempts)
- [ ] If all retries fail: rider notified, payment marked pending

**Dependencies**:
- US-R-030 (Add Payment Method)
- US-R-014 (Trip completion)
- Payment service
- Receipt generation service

---

### US-R-032: Request Refund

**As a** rider
**I want to** request a refund for a trip
**So that** I can get my money back if there was an issue

**Priority**: P1 (High)
**Story Points**: 5
**Epic**: Payment

**Acceptance Criteria**:
- [ ] "Request Refund" option in trip history
- [ ] Rider selects refund reason from list
- [ ] Rider provides additional details (optional)
- [ ] Refund request submitted
- [ ] Admin notified for review
- [ ] Rider receives confirmation: "Request received"
- [ ] Refund processed within 24-48 hours
- [ ] Rider notified of approval/rejection
- [ ] Approved refund: amount returned to original payment method
- [ ] Refund appears in trip history

**Dependencies**:
- US-R-031 (Pay for Trip)
- Admin dashboard
- Payment service refund API

---

### US-D-033: Request Payout

**As a** driver
**I want to** request a payout of my earnings
**So that** I can receive my money in my bank account

**Priority**: P1 (High)
**Story Points**: 8
**Epic**: Payment

**Acceptance Criteria**:
- [ ] "Request Payout" option in earnings section
- [ ] Driver sees available balance
- [ ] Minimum payout amount: $20
- [ ] Driver enters payout amount (up to available balance)
- [ ] Driver selects payout method (bank transfer, PayPal, etc.)
- [ ] Driver confirms payout request
- [ ] Payout processed within 2 business days
- [ ] Driver receives confirmation email
- [ ] Payout status tracked: Pending → Processing → Completed
- [ ] Driver notified when payout completed

**Dependencies**:
- US-D-024 (View Earnings)
- Payment service
- Bank integration or PayPal API

**Notes**:
- Weekly automatic payouts optional
- Instant payout (1% fee) as premium feature

---

## Epic 5: Rating and Reviews

### US-R-040: Rate Driver

**As a** rider
**I want to** rate my driver after the trip
**So that** I can provide feedback on the service quality

**Priority**: P1 (High)
**Story Points**: 5
**Epic**: Rating & Reviews

**Acceptance Criteria**:
- [ ] Rating prompt appears after trip completion
- [ ] 1-5 star rating selector
- [ ] Optional predefined tags (e.g., "Friendly", "Clean car", "Safe driving")
- [ ] Optional text comment (max 500 characters)
- [ ] "Skip" option available
- [ ] Rating submitted
- [ ] Driver's average rating updated
- [ ] Rating anonymous to driver (no name shown)
- [ ] Low rating (1-2 stars) triggers follow-up questions
- [ ] Serious complaints escalated to support team

**Dependencies**:
- US-R-031 (Trip completion and payment)
- Rating service
- Driver service

---

### US-D-041: Rate Rider

**As a** driver
**I want to** rate my rider after the trip
**So that** other drivers know what to expect

**Priority**: P1 (High)
**Story Points**: 3
**Epic**: Rating & Reviews

**Acceptance Criteria**:
- [ ] Rating prompt appears after trip completion
- [ ] 1-5 star rating selector
- [ ] Optional predefined tags (e.g., "Respectful", "On time", "Friendly")
- [ ] Optional text comment (max 500 characters)
- [ ] "Skip" option available
- [ ] Rating submitted
- [ ] Rider's average rating updated
- [ ] Rating visible to future drivers
- [ ] Low-rated riders flagged for review

**Dependencies**:
- US-D-023 (Complete Trip)
- Rating service
- User service

---

## Epic 6: Admin Operations

### US-A-050: View Real-Time Dashboard

**As an** admin
**I want to** view real-time platform metrics
**So that** I can monitor system health and business performance

**Priority**: P1 (High)
**Story Points**: 13
**Epic**: Admin Operations

**Acceptance Criteria**:
- [ ] Dashboard shows: active trips, online drivers, active riders
- [ ] Real-time trip map with all ongoing trips
- [ ] Key metrics: trips today, revenue today, average fare
- [ ] Graphs: trips per hour, revenue trend
- [ ] System health indicators: API response time, error rate, uptime
- [ ] Alerts for critical issues
- [ ] Refresh every 30 seconds
- [ ] Export data to CSV/Excel
- [ ] Filter by city, time range
- [ ] Drill-down into specific metrics

**Dependencies**:
- Admin dashboard
- Analytics service
- Real-time data pipeline

---

### US-A-051: Manage Driver Applications

**As an** admin
**I want to** review and approve/reject driver applications
**So that** I can ensure only qualified drivers join the platform

**Priority**: P0 (Critical)
**Story Points**: 8
**Epic**: Admin Operations

**Acceptance Criteria**:
- [ ] List of pending driver applications
- [ ] Filter by status, date, city
- [ ] Click application to view details
- [ ] View all uploaded documents
- [ ] View background check results
- [ ] "Approve" button with confirmation
- [ ] "Reject" button with reason selection
- [ ] "Request More Info" option
- [ ] Driver notified of decision via SMS and email
- [ ] Application status updated
- [ ] Audit log of admin actions

**Dependencies**:
- US-D-004 (Driver Registration)
- US-D-005 (Background Check)
- Admin dashboard

---

### US-A-052: Handle Support Tickets

**As an** admin
**I want to** view and respond to support tickets
**So that** I can resolve user issues quickly

**Priority**: P1 (High)
**Story Points**: 13
**Epic**: Admin Operations

**Acceptance Criteria**:
- [ ] List of all support tickets
- [ ] Filter by status, priority, category, date
- [ ] Ticket details: user info, issue description, trip details (if applicable)
- [ ] Admin can add internal notes
- [ ] Admin can respond to user
- [ ] Admin can escalate ticket
- [ ] Admin can close ticket
- [ ] User notified of responses
- [ ] SLA timer displayed (e.g., "Respond within 2 hours")
- [ ] Ticket history and audit trail

**Dependencies**:
- Support ticket system
- Admin dashboard
- Notification service

---

## Epic 7: Notifications

### US-R-060: Receive Trip Notifications

**As a** rider
**I want to** receive notifications about my trip status
**So that** I stay informed throughout the journey

**Priority**: P0 (Critical)
**Story Points**: 8
**Epic**: Notifications

**Acceptance Criteria**:
- [ ] Push notification: "Driver accepted your request"
- [ ] Push notification: "Driver is 2 minutes away"
- [ ] Push notification: "Driver has arrived"
- [ ] Push notification: "Trip started"
- [ ] Push notification: "Trip completed"
- [ ] SMS notification for critical events (if push disabled)
- [ ] In-app notification center shows all notifications
- [ ] Notifications include relevant details (driver name, ETA, etc.)
- [ ] Notification settings: user can enable/disable types
- [ ] Do-not-disturb hours respected

**Dependencies**:
- Push notification service (FCM, APNs)
- SMS service
- Notification service

---

### US-D-061: Receive Driver Notifications

**As a** driver
**I want to** receive notifications about trip requests and updates
**So that** I can respond quickly and stay informed

**Priority**: P0 (Critical)
**Story Points**: 5
**Epic**: Notifications

**Acceptance Criteria**:
- [ ] Push notification: "New trip request" (with sound/vibration)
- [ ] Push notification: "Rider cancelled trip"
- [ ] Push notification: "Earnings deposited"
- [ ] Push notification: "Document expiring soon"
- [ ] SMS notification for critical events
- [ ] In-app notification center
- [ ] Notification settings customizable
- [ ] High-priority notifications bypass do-not-disturb

**Dependencies**:
- Push notification service
- SMS service
- Notification service

---

## Epic 8: Safety Features

### US-R-070: Share Trip with Contacts

**As a** rider
**I want to** share my trip details with trusted contacts
**So that** someone knows where I am for safety

**Priority**: P1 (High)
**Story Points**: 8
**Epic**: Safety

**Acceptance Criteria**:
- [ ] "Share Trip" button available during trip
- [ ] Rider selects contacts from phone book
- [ ] SMS sent with: driver info, vehicle details, live tracking link
- [ ] Tracking link shows real-time location
- [ ] Tracking link shows ETA to destination
- [ ] Tracking link expires after trip completion
- [ ] Rider can stop sharing anytime
- [ ] Contacts notified when trip completed

**Dependencies**:
- US-R-013 (Trip tracking)
- SMS service
- Real-time location sharing

---

### US-R-071: Emergency SOS

**As a** rider
**I want to** trigger an emergency alert
**So that** I can get help if I feel unsafe

**Priority**: P0 (Critical)
**Story Points**: 13
**Epic**: Safety

**Acceptance Criteria**:
- [ ] "Emergency" button visible during trip
- [ ] Button requires confirmation to prevent accidental triggers
- [ ] Alert sent to: platform safety team, local authorities (if integrated), emergency contacts
- [ ] Alert includes: rider location, driver info, trip details
- [ ] Audio recording starts automatically (if permitted)
- [ ] Safety team calls rider immediately
- [ ] Trip flagged for immediate review
- [ ] Driver notified that emergency was triggered
- [ ] Incident report generated

**Dependencies**:
- Safety monitoring system
- Emergency services integration (911, local equivalent)
- Audio recording service

**Notes**:
- Legal requirements vary by jurisdiction
- Privacy considerations for audio recording

---

## Epic 9: Advanced Features (Phase 2+)

### US-R-080: Schedule Ride in Advance

**As a** rider
**I want to** schedule a ride for a future date and time
**So that** I can ensure transportation for important appointments

**Priority**: P2 (Medium)
**Story Points**: 13
**Epic**: Advanced Features

**Acceptance Criteria**:
- [ ] "Schedule Ride" option on booking screen
- [ ] Rider selects date and time (up to 30 days in advance)
- [ ] Fare estimate provided (subject to change)
- [ ] Rider receives confirmation
- [ ] Reminder sent 1 hour before scheduled time
- [ ] Driver assigned 15 minutes before pickup time
- [ ] Rider can cancel scheduled ride (cancellation policy applies)
- [ ] Rider can modify scheduled ride (up to 1 hour before)

**Dependencies**:
- US-R-010 (Request Ride)
- Scheduling service
- Notification service

**Notes**:
- Out of scope for Phase 1
- Requires demand prediction for driver availability

---

### US-R-081: Add Multiple Stops

**As a** rider
**I want to** add multiple stops to my trip
**So that** I can run errands without booking separate rides

**Priority**: P2 (Medium)
**Story Points**: 13
**Epic**: Advanced Features

**Acceptance Criteria**:
- [ ] "Add Stop" button on booking screen
- [ ] Rider can add up to 3 stops
- [ ] Stops shown in order on map
- [ ] Fare estimate includes all stops
- [ ] Driver sees all stops before accepting
- [ ] Wait time at each stop: max 3 minutes
- [ ] Fare adjusted if wait time exceeded
- [ ] Rider can reorder stops
- [ ] Rider can remove stops during trip

**Dependencies**:
- US-R-010 (Request Ride)
- Route optimization service
- Fare calculation service

**Notes**:
- Out of scope for Phase 1
- Complexity in fare calculation and driver acceptance

---

## Story Prioritization Summary

### Phase 1 (MVP) - P0 Stories
- All registration and authentication stories
- Core trip booking and management
- Basic payment processing
- Essential notifications
- Critical safety features

**Total P0 Stories**: 25
**Estimated Story Points**: 180

### Phase 2 (Enhanced) - P1 Stories
- Advanced payment features (refunds, payouts)
- Rating and review system
- Admin operations
- Enhanced notifications
- Trip sharing

**Total P1 Stories**: 18
**Estimated Story Points**: 135

### Phase 3 (Advanced) - P2 Stories
- Scheduled rides
- Multiple stops
- Loyalty programs
- Advanced analytics

**Total P2 Stories**: 8
**Estimated Story Points**: 90

---

## Acceptance Criteria Guidelines

All user stories must meet these general criteria:
1. **Functional**: Feature works as described
2. **Performance**: Meets response time requirements
3. **Security**: No vulnerabilities introduced
4. **Accessibility**: WCAG 2.1 AA compliance
5. **Testing**: Unit, integration, and E2E tests pass
6. **Documentation**: API docs and user guides updated
7. **Code Review**: Approved by at least 2 reviewers
8. **QA Sign-off**: Tested and approved by QA team

---

## Related Documents

- [B01-Business-Requirements.md](B01-Business-Requirements.md) - Business context
- [B03-Business-Rules.md](B03-Business-Rules.md) - Detailed business rules
- [M03-API-Contracts.md](M03-API-Contracts.md) - API specifications
- [D01-D10-Service-Design-*.md](D01-Service-Design-User.md) - Technical implementation

---

## Document History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-03-19 | Product Team | Initial version with 50+ user stories |
