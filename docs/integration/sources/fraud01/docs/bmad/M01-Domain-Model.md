# M01 - Domain Model

**BMAD Layer**: Model (M)
**Document Version**: 1.0
**Last Updated**: 2026-03-19
**Status**: ✅ Ready
**Owner**: Technical Architecture Team

---

## Document Purpose

This document defines the core domain model for the Uber Clone platform using Domain-Driven Design (DDD) principles. It identifies bounded contexts, aggregates, entities, value objects, and their relationships.

---

## 1. Bounded Contexts

The system is divided into the following bounded contexts, each representing a distinct business capability:

### 1.1 User Management Context
**Responsibility**: Manage rider accounts, authentication, and profiles

**Core Concepts**:
- User registration and authentication
- Profile management
- Address management
- Preferences and settings

### 1.2 Driver Management Context
**Responsibility**: Manage driver accounts, vehicles, and qualifications

**Core Concepts**:
- Driver registration and onboarding
- Vehicle management
- Document verification
- Earnings and payouts

### 1.3 Trip Management Context
**Responsibility**: Handle trip lifecycle from request to completion

**Core Concepts**:
- Trip requests and matching
- Trip execution and tracking
- Trip completion and history
- Real-time location updates

### 1.4 Payment Context
**Responsibility**: Process payments, refunds, and financial transactions

**Core Concepts**:
- Payment methods
- Transaction processing
- Refunds and disputes
- Wallet management

### 1.5 Pricing Context
**Responsibility**: Calculate fares and manage pricing rules

**Core Concepts**:
- Fare calculation
- Dynamic pricing (surge)
- Promotional codes
- Rate configurations

### 1.6 Notification Context
**Responsibility**: Send notifications across multiple channels

**Core Concepts**:
- Notification templates
- Multi-channel delivery (SMS, push, email)
- Notification preferences
- Delivery tracking

### 1.7 Map & Location Context
**Responsibility**: Provide location services and routing

**Core Concepts**:
- Geocoding and reverse geocoding
- Route planning
- ETA calculation
- Geofencing

### 1.8 Rating & Review Context
**Responsibility**: Manage ratings and feedback

**Core Concepts**:
- Trip ratings
- Driver and rider scores
- Review moderation
- Quality metrics

---

## 2. Context Map

```
┌─────────────────────────────────────────────────────────────────┐
│                     Uber Clone Platform                         │
└─────────────────────────────────────────────────────────────────┘

┌──────────────────┐         ┌──────────────────┐
│  User Management │◄────────┤ Trip Management  │
│     Context      │         │     Context      │
└────────┬─────────┘         └────────┬─────────┘
         │                            │
         │                            │
         ▼                            ▼
┌──────────────────┐         ┌──────────────────┐
│     Payment      │◄────────┤     Pricing      │
│     Context      │         │     Context      │
└──────────────────┘         └──────────────────┘
         ▲                            ▲
         │                            │
         │                            │
┌────────┴─────────┐         ┌────────┴─────────┐
│Driver Management │         │  Map & Location  │
│     Context      │         │     Context      │
└──────────────────┘         └──────────────────┘
         │                            │
         │                            │
         ▼                            ▼
┌──────────────────┐         ┌──────────────────┐
│   Notification   │         │ Rating & Review  │
│     Context      │         │     Context      │
└──────────────────┘         └──────────────────┘

Relationships:
─────► : Depends on (Upstream/Downstream)
◄────► : Shared Kernel
- - - >: Published Language (Events)
```

---

## 3. Core Domain Models

### 3.1 User Management Context

#### Aggregate: User

**Aggregate Root**: User
**Invariants**:
- Phone number must be unique
- Email must be unique (if provided)
- User must have at least one verified contact method

**Entities**:

**User** (Aggregate Root)
```
User {
  id: UUID (PK)
  phoneNumber: PhoneNumber (unique)
  email: Email (unique, optional)
  passwordHash: String (encrypted)
  fullName: String
  profilePictureUrl: URL
  status: UserStatus (active, suspended, deleted)
  createdAt: Timestamp
  updatedAt: Timestamp
  lastLoginAt: Timestamp

  // Methods
  + register(phoneNumber, password)
  + login(phoneNumber, password): AuthToken
  + updateProfile(name, email, photo)
  + changePassword(oldPassword, newPassword)
  + deactivate()
}
```

**UserAddress** (Entity)
```
UserAddress {
  id: UUID (PK)
  userId: UUID (FK)
  type: AddressType (home, work, other)
  label: String
  addressLine: String
  city: String
  state: String
  country: String
  postalCode: String
  location: GeoPoint
  isDefault: Boolean

  // Methods
  + validate()
  + geocode(): GeoPoint
}
```

**UserPreferences** (Entity)
```
UserPreferences {
  id: UUID (PK)
  userId: UUID (FK)
  language: LanguageCode
  currency: CurrencyCode
  notificationsEnabled: Boolean
  smsEnabled: Boolean
  emailEnabled: Boolean
  pushEnabled: Boolean
  marketingConsent: Boolean

  // Methods
  + update(preferences)
}
```

**Value Objects**:

**PhoneNumber**
```
PhoneNumber {
  countryCode: String
  number: String

  // Methods
  + validate(): Boolean
  + format(): String
  + equals(other): Boolean
}
```

**Email**
```
Email {
  address: String

  // Methods
  + validate(): Boolean
  + equals(other): Boolean
}
```

**AuthToken**
```
AuthToken {
  accessToken: String (JWT)
  refreshToken: String
  expiresAt: Timestamp

  // Methods
  + isExpired(): Boolean
  + refresh(): AuthToken
}
```

---

### 3.2 Driver Management Context

#### Aggregate: Driver

**Aggregate Root**: Driver
**Invariants**:
- Driver must have approved background check
- Driver must have at least one active vehicle
- Driver license must be valid and not expired

**Entities**:

**Driver** (Aggregate Root)
```
Driver {
  id: UUID (PK)
  userId: UUID (FK to User)
  licenseNumber: String (unique)
  licenseExpiryDate: Date
  licenseFrontImageUrl: URL
  licenseBackImageUrl: URL
  backgroundCheckStatus: CheckStatus
  backgroundCheckDate: Date
  rating: Decimal (0.0 - 5.0)
  totalTrips: Integer
  status: DriverStatus (pending, active, suspended, inactive)
  onlineStatus: OnlineStatus (online, offline, busy)
  currentLocation: GeoPoint
  createdAt: Timestamp

  // Methods
  + applyForDriver(licenseInfo, documents)
  + updateLocation(location)
  + goOnline()
  + goOffline()
  + acceptTrip(tripId): Boolean
  + completeTrip(tripId)
}
```

**Vehicle** (Entity)
```
Vehicle {
  id: UUID (PK)
  driverId: UUID (FK)
  licensePlate: String (unique)
  make: String
  model: String
  year: Integer
  color: String
  vehicleType: VehicleType (economy, comfort, suv, van)
  capacity: Integer
  registrationExpiryDate: Date
  insuranceExpiryDate: Date
  vehicleImages: List<URL>
  status: VehicleStatus (active, maintenance, inactive)

  // Methods
  + validate(): Boolean
  + isExpired(): Boolean
  + updateStatus(status)
}
```

**DriverDocument** (Entity)
```
DriverDocument {
  id: UUID (PK)
  driverId: UUID (FK)
  documentType: DocumentType (license, insurance, registration, background_check)
  documentUrl: URL
  verificationStatus: VerificationStatus (pending, approved, rejected)
  verifiedAt: Timestamp
  verifiedBy: UUID (admin)
  rejectionReason: String
  expiryDate: Date

  // Methods
  + submit()
  + approve(adminId)
  + reject(adminId, reason)
}
```

**DriverEarnings** (Entity)
```
DriverEarnings {
  id: UUID (PK)
  driverId: UUID (FK)
  periodStart: Date
  periodEnd: Date
  totalEarnings: Money
  platformCommission: Money
  driverShare: Money
  bonuses: Money
  penalties: Money
  netPayout: Money
  payoutStatus: PayoutStatus (pending, processing, completed)

  // Methods
  + calculateNet(): Money
  + requestPayout()
}
```

**Value Objects**:

**GeoPoint**
```
GeoPoint {
  latitude: Decimal
  longitude: Decimal

  // Methods
  + distanceTo(other): Distance
  + isWithinRadius(center, radius): Boolean
  + validate(): Boolean
}
```

**Money**
```
Money {
  amount: Decimal
  currency: CurrencyCode

  // Methods
  + add(other): Money
  + subtract(other): Money
  + multiply(factor): Money
  + equals(other): Boolean
}
```

---

### 3.3 Trip Management Context

#### Aggregate: Trip

**Aggregate Root**: Trip
**Invariants**:
- Trip must have valid pickup and dropoff locations
- Trip can only be started after driver arrives at pickup
- Trip can only be completed after it has started
- Cancellation rules must be enforced

**Entities**:

**Trip** (Aggregate Root)
```
Trip {
  id: UUID (PK)
  riderId: UUID (FK to User)
  driverId: UUID (FK to Driver, nullable)
  pickupLocation: GeoPoint
  dropoffLocation: GeoPoint
  pickupAddress: Address
  dropoffAddress: Address
  requestedVehicleType: VehicleType
  assignedVehicleType: VehicleType
  status: TripStatus
  estimatedPickupTime: Timestamp
  estimatedArrivalTime: Timestamp
  actualPickupTime: Timestamp
  actualDropoffTime: Timestamp
  distanceKm: Decimal
  durationMinutes: Integer
  fare: Money
  cancelReason: String
  cancelFee: Money
  createdAt: Timestamp

  // Methods
  + request(rider, pickup, dropoff, vehicleType)
  + assignDriver(driver)
  + start()
  + complete()
  + cancel(reason, cancelledBy)
  + updateLocation(location)
}
```

**TripQuote** (Entity)
```
TripQuote {
  id: UUID (PK)
  tripId: UUID (FK)
  baseFare: Money
  distanceFare: Money
  timeFare: Money
  surgeMultiplier: Decimal
  discount: Money
  totalFare: Money
  currency: CurrencyCode
  validUntil: Timestamp

  // Methods
  + calculate(distance, duration, surge)
  + applyDiscount(promoCode)
  + isValid(): Boolean
}
```

**TripRoute** (Entity)
```
TripRoute {
  id: UUID (PK)
  tripId: UUID (FK)
  waypoints: List<GeoPoint>
  polyline: String (encoded)
  distanceMeters: Integer
  durationSeconds: Integer
  trafficCondition: TrafficLevel

  // Methods
  + optimize()
  + recalculate()
}
```

**TripStatusHistory** (Entity)
```
TripStatusHistory {
  id: UUID (PK)
  tripId: UUID (FK)
  status: TripStatus
  timestamp: Timestamp
  location: GeoPoint (optional)
  note: String

  // Methods
  + record(status, location, note)
}
```

**Value Objects**:

**Address**
```
Address {
  addressLine: String
  city: String
  state: String
  country: String
  postalCode: String
  location: GeoPoint

  // Methods
  + format(): String
  + validate(): Boolean
}
```

**TripStatus** (Enum)
```
TripStatus {
  REQUESTED,
  DRIVER_ASSIGNED,
  DRIVER_ARRIVED,
  IN_PROGRESS,
  COMPLETED,
  CANCELLED_BY_RIDER,
  CANCELLED_BY_DRIVER,
  CANCELLED_BY_SYSTEM
}
```

---

### 3.4 Payment Context

#### Aggregate: Payment

**Aggregate Root**: Payment
**Invariants**:
- Payment must have valid payment method
- Payment amount must be positive
- Refund cannot exceed original payment amount

**Entities**:

**PaymentMethod** (Entity)
```
PaymentMethod {
  id: UUID (PK)
  userId: UUID (FK)
  type: PaymentType (card, wallet, paypal, apple_pay, google_pay)
  provider: String (visa, mastercard, amex)
  token: String (encrypted)
  lastFourDigits: String
  expiryMonth: Integer
  expiryYear: Integer
  isDefault: Boolean
  billingAddress: Address

  // Methods
  + validate(): Boolean
  + isExpired(): Boolean
  + tokenize(cardDetails): String
}
```

**Transaction** (Aggregate Root)
```
Transaction {
  id: UUID (PK)
  userId: UUID (FK)
  tripId: UUID (FK)
  amount: Money
  status: TransactionStatus
  paymentMethodId: UUID (FK)
  providerTransactionId: String
  failureReason: String
  createdAt: Timestamp
  processedAt: Timestamp

  // Methods
  + process()
  + retry()
  + refund(amount, reason)
  + cancel()
}
```

**Refund** (Entity)
```
Refund {
  id: UUID (PK)
  transactionId: UUID (FK)
  amount: Money
  reason: String
  status: RefundStatus (pending, approved, processed, rejected)
  requestedAt: Timestamp
  processedAt: Timestamp
  processedBy: UUID (admin)

  // Methods
  + request(amount, reason)
  + approve(adminId)
  + reject(adminId, reason)
  + process()
}
```

**Wallet** (Entity)
```
Wallet {
  id: UUID (PK)
  userId: UUID (FK)
  balance: Money
  currency: CurrencyCode

  // Methods
  + credit(amount, source)
  + debit(amount, purpose)
  + getBalance(): Money
}
```

**Value Objects**:

**TransactionStatus** (Enum)
```
TransactionStatus {
  PENDING,
  PROCESSING,
  COMPLETED,
  FAILED,
  REFUNDED,
  CANCELLED
}
```

---

### 3.5 Pricing Context

#### Aggregate: PricingRule

**Aggregate Root**: PricingRule
**Invariants**:
- Rate configuration must have positive values
- Surge multiplier must be between 1.0 and 3.0
- Promo code must have valid date range

**Entities**:

**RateConfiguration** (Aggregate Root)
```
RateConfiguration {
  id: UUID (PK)
  cityCode: String
  vehicleType: VehicleType
  baseFare: Money
  minimumFare: Money
  perKmRate: Money
  perMinuteRate: Money
  currency: CurrencyCode
  effectiveFrom: Date
  effectiveTo: Date

  // Methods
  + calculateFare(distance, duration): Money
  + isActive(): Boolean
}
```

**SurgeRule** (Entity)
```
SurgeRule {
  id: UUID (PK)
  cityCode: String
  conditionType: SurgeCondition (demand, weather, event)
  thresholds: JSON
  multiplierRange: Range<Decimal>
  isActive: Boolean

  // Methods
  + evaluate(context): Decimal
  + calculateMultiplier(supplyDemandRatio): Decimal
}
```

**PromoCode** (Entity)
```
PromoCode {
  id: UUID (PK)
  code: String (unique)
  type: PromoType (percentage, fixed, credit)
  value: Decimal
  minOrderAmount: Money
  maxDiscount: Money
  usageLimit: Integer
  usageCount: Integer
  userUsageLimit: Integer
  validFrom: Timestamp
  validUntil: Timestamp
  isActive: Boolean

  // Methods
  + validate(userId, orderAmount): Boolean
  + apply(orderAmount): Money
  + incrementUsage()
}
```

**Value Objects**:

**SurgeCondition** (Enum)
```
SurgeCondition {
  DEMAND_BASED,
  WEATHER_BASED,
  EVENT_BASED,
  TIME_BASED
}
```

---

### 3.6 Notification Context

#### Aggregate: Notification

**Aggregate Root**: Notification
**Invariants**:
- Notification must have valid recipient
- Template must exist for notification type
- Delivery must respect user preferences

**Entities**:

**NotificationTemplate** (Entity)
```
NotificationTemplate {
  id: UUID (PK)
  name: String
  channel: NotificationChannel (sms, push, email, in_app)
  subject: String
  content: String (with variables)
  variables: List<String>
  locale: LanguageCode
  version: Integer
  isActive: Boolean

  // Methods
  + render(variables): String
  + validate(): Boolean
}
```

**NotificationLog** (Aggregate Root)
```
NotificationLog {
  id: UUID (PK)
  userId: UUID (FK)
  templateId: UUID (FK)
  channel: NotificationChannel
  recipient: String (phone/email/device_token)
  title: String
  content: String
  status: NotificationStatus
  errorMessage: String
  sentAt: Timestamp
  deliveredAt: Timestamp
  readAt: Timestamp

  // Methods
  + send()
  + markDelivered()
  + markRead()
  + retry()
}
```

**UserNotificationPreferences** (Entity)
```
UserNotificationPreferences {
  id: UUID (PK)
  userId: UUID (FK)
  channel: NotificationChannel
  enabled: Boolean
  quietHoursStart: Time
  quietHoursEnd: Time
  notificationTypes: List<NotificationType>

  // Methods
  + update(preferences)
  + shouldSend(type, time): Boolean
}
```

**Value Objects**:

**NotificationChannel** (Enum)
```
NotificationChannel {
  SMS,
  PUSH,
  EMAIL,
  IN_APP
}
```

**NotificationStatus** (Enum)
```
NotificationStatus {
  PENDING,
  SENT,
  DELIVERED,
  FAILED,
  READ
}
```

---

## 4. Domain Events

Domain events represent significant business occurrences that other contexts may need to react to.

### 4.1 User Management Events

```
UserRegistered {
  userId: UUID
  phoneNumber: String
  email: String
  timestamp: Timestamp
}

UserProfileUpdated {
  userId: UUID
  changes: Map<String, Any>
  timestamp: Timestamp
}

UserDeactivated {
  userId: UUID
  reason: String
  timestamp: Timestamp
}
```

### 4.2 Driver Management Events

```
DriverApplicationSubmitted {
  driverId: UUID
  documents: List<DocumentType>
  timestamp: Timestamp
}

DriverApproved {
  driverId: UUID
  approvedBy: UUID
  timestamp: Timestamp
}

DriverWentOnline {
  driverId: UUID
  location: GeoPoint
  timestamp: Timestamp
}

DriverWentOffline {
  driverId: UUID
  timestamp: Timestamp
}

DriverLocationUpdated {
  driverId: UUID
  location: GeoPoint
  heading: Decimal
  speed: Decimal
  timestamp: Timestamp
}
```

### 4.3 Trip Management Events

```
TripRequested {
  tripId: UUID
  riderId: UUID
  pickupLocation: GeoPoint
  dropoffLocation: GeoPoint
  vehicleType: VehicleType
  timestamp: Timestamp
}

TripDriverAssigned {
  tripId: UUID
  driverId: UUID
  estimatedPickupTime: Timestamp
  timestamp: Timestamp
}

TripStarted {
  tripId: UUID
  startLocation: GeoPoint
  timestamp: Timestamp
}

TripCompleted {
  tripId: UUID
  endLocation: GeoPoint
  distance: Decimal
  duration: Integer
  fare: Money
  timestamp: Timestamp
}

TripCancelled {
  tripId: UUID
  cancelledBy: UUID (rider or driver)
  reason: String
  cancelFee: Money
  timestamp: Timestamp
}
```

### 4.4 Payment Events

```
PaymentProcessed {
  transactionId: UUID
  tripId: UUID
  amount: Money
  paymentMethodId: UUID
  timestamp: Timestamp
}

PaymentFailed {
  transactionId: UUID
  reason: String
  timestamp: Timestamp
}

RefundRequested {
  refundId: UUID
  transactionId: UUID
  amount: Money
  reason: String
  timestamp: Timestamp
}

RefundProcessed {
  refundId: UUID
  amount: Money
  timestamp: Timestamp
}
```

### 4.5 Pricing Events

```
SurgeActivated {
  cityCode: String
  zone: GeoPolygon
  multiplier: Decimal
  timestamp: Timestamp
}

SurgeDeactivated {
  cityCode: String
  zone: GeoPolygon
  timestamp: Timestamp
}

PromoCodeApplied {
  promoCodeId: UUID
  userId: UUID
  tripId: UUID
  discount: Money
  timestamp: Timestamp
}
```

---

## 5. Ubiquitous Language

Key terms used consistently across the domain:

| Term | Definition |
|------|------------|
| **Rider** | A user who requests and pays for rides |
| **Driver** | A service provider who offers rides |
| **Trip** | A journey from pickup to dropoff location |
| **Fare** | The amount charged for a trip |
| **Surge** | Dynamic price increase based on demand |
| **Matching** | Process of assigning a driver to a trip request |
| **ETA** | Estimated Time of Arrival |
| **Pickup** | Location where rider is collected |
| **Dropoff** | Destination location |
| **Rating** | Score (1-5) given by rider or driver |
| **Payout** | Transfer of earnings to driver's account |
| **Cancellation Fee** | Charge applied when trip is cancelled |
| **Geofence** | Virtual boundary around a geographic area |
| **Waypoint** | Intermediate point along a route |
| **Promo Code** | Discount code for fare reduction |

---

## 6. Aggregate Design Principles

### 6.1 Consistency Boundaries

Each aggregate maintains its own consistency boundary:
- **User Aggregate**: Ensures user data integrity
- **Driver Aggregate**: Ensures driver qualification and status
- **Trip Aggregate**: Ensures trip lifecycle integrity
- **Payment Aggregate**: Ensures transaction consistency

### 6.2 Aggregate Size

Keep aggregates small:
- Limit to entities that must change together
- Use eventual consistency between aggregates
- Reference other aggregates by ID only

### 6.3 Transaction Boundaries

- One transaction = One aggregate modification
- Use domain events for cross-aggregate coordination
- Implement Saga pattern for distributed transactions

---

## 7. Repository Interfaces

Each aggregate root has a corresponding repository:

```
interface UserRepository {
  + save(user: User): User
  + findById(id: UUID): User
  + findByPhoneNumber(phone: PhoneNumber): User
  + findByEmail(email: Email): User
  + delete(id: UUID)
}

interface DriverRepository {
  + save(driver: Driver): Driver
  + findById(id: UUID): Driver
  + findByUserId(userId: UUID): Driver
  + findOnlineDriversNear(location: GeoPoint, radius: Distance): List<Driver>
  + updateLocation(driverId: UUID, location: GeoPoint)
}

interface TripRepository {
  + save(trip: Trip): Trip
  + findById(id: UUID): Trip
  + findByRiderId(riderId: UUID): List<Trip>
  + findByDriverId(driverId: UUID): List<Trip>
  + findActiveTrips(): List<Trip>
}

interface PaymentRepository {
  + save(transaction: Transaction): Transaction
  + findById(id: UUID): Transaction
  + findByTripId(tripId: UUID): Transaction
  + findByUserId(userId: UUID): List<Transaction>
}
```

---

## 8. Domain Services

Services that don't naturally belong to a single entity:

### 8.1 MatchingService
```
MatchingService {
  + findBestDriver(trip: Trip): Driver
  + calculateMatchScore(driver: Driver, trip: Trip): Score
  + notifyDrivers(trip: Trip, drivers: List<Driver>)
}
```

### 8.2 FareCalculationService
```
FareCalculationService {
  + calculateEstimate(distance: Distance, duration: Duration, vehicleType: VehicleType): Money
  + calculateFinal(trip: Trip): Money
  + applySurge(baseFare: Money, multiplier: Decimal): Money
  + applyPromo(fare: Money, promoCode: PromoCode): Money
}
```

### 8.3 RouteOptimizationService
```
RouteOptimizationService {
  + calculateRoute(origin: GeoPoint, destination: GeoPoint): Route
  + optimizeWaypoints(waypoints: List<GeoPoint>): List<GeoPoint>
  + calculateETA(route: Route, trafficCondition: TrafficLevel): Duration
}
```

---

## Related Documents

- [B01-Business-Requirements.md](B01-Business-Requirements.md) - Business context
- [B02-User-Stories.md](B02-User-Stories.md) - User stories
- [M02-Data-Models.md](M02-Data-Models.md) - Database schemas
- [A01-System-Architecture.md](A01-System-Architecture.md) - System architecture

---

## Document History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-03-19 | Architecture Team | Initial domain model |
