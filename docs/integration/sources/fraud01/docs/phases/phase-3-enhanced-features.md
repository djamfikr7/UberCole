# Phase 3: Enhanced Features

## Overview
**Duration**: 6 weeks (Weeks 11-16)
**Goal**: Add production-ready features, notifications, ratings, and admin dashboard

## Prerequisites
- Phase 2 completed
- MVP deployed to staging
- Core features tested and working

## Week 11-12: Notification & Pricing Services

### 11.1 Notification Service

#### Database Schema
```sql
-- notification_templates table
CREATE TABLE notification_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) UNIQUE NOT NULL,
    channel VARCHAR(20) NOT NULL, -- sms, push, email, in_app
    subject VARCHAR(255),
    content TEXT NOT NULL,
    variables JSONB, -- {name: "user_name", type: "string"}
    locale VARCHAR(10) DEFAULT 'en',
    version INTEGER DEFAULT 1,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- notification_logs table
CREATE TABLE notification_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id),
    template_id UUID REFERENCES notification_templates(id),
    channel VARCHAR(20) NOT NULL,
    recipient VARCHAR(255) NOT NULL, -- phone/email/device_token
    title VARCHAR(255),
    content TEXT NOT NULL,
    status VARCHAR(20) NOT NULL, -- pending, sent, delivered, failed
    error_message TEXT,
    sent_at TIMESTAMP,
    delivered_at TIMESTAMP,
    read_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_notif_logs_user ON notification_logs(user_id);
CREATE INDEX idx_notif_logs_status ON notification_logs(status);

-- user_notification_preferences table
CREATE TABLE user_notification_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    channel VARCHAR(20) NOT NULL,
    enabled BOOLEAN DEFAULT true,
    quiet_hours_start TIME,
    quiet_hours_end TIME,
    notification_types JSONB, -- ["trip_updates", "promotions", "news"]
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(user_id, channel)
);
```

#### Notification Channels

**SMS Integration (Twilio)**
```go
type SMSProvider interface {
    SendSMS(to, message string) error
}

type TwilioProvider struct {
    accountSID string
    authToken  string
    fromNumber string
}

func (t *TwilioProvider) SendSMS(to, message string) error {
    // Twilio API integration
}
```

**Push Notifications**
- iOS: APNs (Apple Push Notification service)
- Android: FCM (Firebase Cloud Messaging)
- Huawei: HMS Push
- Xiaomi: MiPush

**Email Integration (SendGrid)**
```go
type EmailProvider interface {
    SendEmail(to, subject, body string) error
}
```

#### API Endpoints
```
POST   /api/v1/notifications/send          - Send notification
GET    /api/v1/notifications/preferences   - Get user preferences
PUT    /api/v1/notifications/preferences   - Update preferences
GET    /api/v1/notifications/history       - Get notification history
PUT    /api/v1/notifications/:id/read      - Mark as read
```

#### Notification Templates
```yaml
trip_accepted:
  sms: "Your driver {{driver_name}} is on the way! ETA: {{eta}} minutes"
  push:
    title: "Driver Assigned"
    body: "{{driver_name}} is coming to pick you up"
  email:
    subject: "Your Ride is Confirmed"
    body: "Driver {{driver_name}} has accepted your trip..."

driver_arrived:
  sms: "Your driver has arrived at the pickup location"
  push:
    title: "Driver Arrived"
    body: "Your driver is waiting for you"

trip_completed:
  sms: "Trip completed! Total fare: {{currency}}{{amount}}"
  push:
    title: "Trip Completed"
    body: "Thanks for riding with us!"
  email:
    subject: "Trip Receipt"
    body: "Your trip from {{pickup}} to {{dropoff}}..."
```

#### Tasks
- [ ] Implement Kafka consumer for notification events
- [ ] Integrate Twilio for SMS
- [ ] Integrate FCM/APNs for push notifications
- [ ] Integrate SendGrid for email
- [ ] Build template engine with variable substitution
- [ ] Implement notification scheduling
- [ ] Add do-not-disturb period handling
- [ ] Create notification deduplication logic
- [ ] Build retry mechanism for failed notifications
- [ ] Implement notification tracking and analytics
- [ ] Write comprehensive tests

#### Deliverables
- Working Notification Service
- All channels integrated
- Template management system
- Delivery tracking
- Tests passing
- Docker image

### 11.2 Pricing Service

#### Database Schema
```sql
-- rate_configurations table
CREATE TABLE rate_configurations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    city_code VARCHAR(10) NOT NULL,
    vehicle_type VARCHAR(20) NOT NULL,
    base_fare DECIMAL(10, 2) NOT NULL,
    minimum_fare DECIMAL(10, 2) NOT NULL,
    per_km_rate DECIMAL(10, 2) NOT NULL,
    per_minute_rate DECIMAL(10, 2) NOT NULL,
    currency VARCHAR(3) DEFAULT 'USD',
    effective_from TIMESTAMP NOT NULL,
    effective_until TIMESTAMP,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(city_code, vehicle_type, effective_from)
);

-- time_based_rates table
CREATE TABLE time_based_rates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rate_config_id UUID REFERENCES rate_configurations(id) ON DELETE CASCADE,
    start_hour INTEGER NOT NULL, -- 0-23
    end_hour INTEGER NOT NULL,
    multiplier DECIMAL(3, 2) NOT NULL, -- 1.0 = normal, 1.5 = 50% increase
    days_of_week INTEGER[], -- [1,2,3,4,5] for weekdays
    created_at TIMESTAMP DEFAULT NOW()
);

-- surge_rules table
CREATE TABLE surge_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    city_code VARCHAR(10) NOT NULL,
    condition_type VARCHAR(20) NOT NULL, -- demand, weather, event
    thresholds JSONB NOT NULL, -- {"demand_ratio": 2.0, "min_drivers": 5}
    multiplier_range JSONB NOT NULL, -- {"min": 1.2, "max": 3.0}
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW()
);

-- promotional_codes table
CREATE TABLE promotional_codes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(50) UNIQUE NOT NULL,
    type VARCHAR(20) NOT NULL, -- percentage, fixed, credit
    value DECIMAL(10, 2) NOT NULL,
    min_order_amount DECIMAL(10, 2),
    max_discount DECIMAL(10, 2),
    usage_limit INTEGER,
    user_usage_limit INTEGER DEFAULT 1,
    valid_from TIMESTAMP NOT NULL,
    valid_until TIMESTAMP NOT NULL,
    applicable_vehicle_types VARCHAR(20)[],
    applicable_cities VARCHAR(10)[],
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW()
);

-- promo_code_usage table
CREATE TABLE promo_code_usage (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    promo_code_id UUID REFERENCES promotional_codes(id),
    user_id UUID REFERENCES users(id),
    trip_id UUID REFERENCES trips(id),
    discount_amount DECIMAL(10, 2) NOT NULL,
    used_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_promo_usage_code ON promo_code_usage(promo_code_id);
CREATE INDEX idx_promo_usage_user ON promo_code_usage(user_id);
```

#### Pricing Algorithm
```go
type FareCalculation struct {
    BaseFare      float64
    DistanceFare  float64
    TimeFare      float64
    SurgeMultiplier float64
    Discount      float64
    TotalFare     float64
}

func (s *PricingService) CalculateFare(
    cityCode string,
    vehicleType string,
    distanceKm float64,
    durationMinutes int,
    timestamp time.Time,
    promoCode string,
) (*FareCalculation, error) {
    // 1. Get base rate configuration
    rate := s.getRateConfig(cityCode, vehicleType, timestamp)

    // 2. Calculate base components
    baseFare := rate.BaseFare
    distanceFare := distanceKm * rate.PerKmRate
    timeFare := float64(durationMinutes) * rate.PerMinuteRate

    // 3. Apply time-based multiplier
    timeMultiplier := s.getTimeMultiplier(rate.ID, timestamp)

    // 4. Calculate surge
    surgeMultiplier := s.calculateSurge(cityCode, timestamp)

    // 5. Calculate subtotal
    subtotal := (baseFare + distanceFare + timeFare) * timeMultiplier * surgeMultiplier

    // 6. Apply minimum fare
    if subtotal < rate.MinimumFare {
        subtotal = rate.MinimumFare
    }

    // 7. Apply promo code
    discount := s.applyPromoCode(promoCode, subtotal)

    // 8. Calculate final fare
    totalFare := subtotal - discount

    return &FareCalculation{
        BaseFare: baseFare,
        DistanceFare: distanceFare,
        TimeFare: timeFare,
        SurgeMultiplier: surgeMultiplier,
        Discount: discount,
        TotalFare: totalFare,
    }, nil
}

func (s *PricingService) calculateSurge(cityCode string, timestamp time.Time) float64 {
    // 1. Get available drivers count
    availableDrivers := s.getAvailableDriversCount(cityCode)

    // 2. Get pending trip requests count
    pendingRequests := s.getPendingRequestsCount(cityCode)

    // 3. Calculate demand ratio
    demandRatio := float64(pendingRequests) / float64(availableDrivers)

    // 4. Apply surge rules
    if demandRatio > 2.0 {
        return 2.0 // 2x surge
    } else if demandRatio > 1.5 {
        return 1.5 // 1.5x surge
    }

    return 1.0 // No surge
}
```

#### API Endpoints
```
POST   /api/v1/pricing/estimate           - Get fare estimate
POST   /api/v1/pricing/calculate          - Calculate actual fare
POST   /api/v1/pricing/validate-promo     - Validate promo code
GET    /api/v1/pricing/surge/:city        - Get current surge multiplier

# Admin endpoints
POST   /api/v1/admin/pricing/rates        - Create rate config
PUT    /api/v1/admin/pricing/rates/:id    - Update rate config
POST   /api/v1/admin/pricing/promos       - Create promo code
GET    /api/v1/admin/pricing/promos       - List promo codes
```

#### Tasks
- [ ] Implement rate configuration management
- [ ] Build fare calculation engine
- [ ] Create surge pricing algorithm
- [ ] Implement promo code system
- [ ] Add time-based pricing
- [ ] Build ML model for demand prediction (optional)
- [ ] Cache hot pricing data in Redis
- [ ] Create pricing analytics
- [ ] Write comprehensive tests
- [ ] Create gRPC interfaces

#### Deliverables
- Working Pricing Service
- Fare calculation engine
- Surge pricing
- Promo code system
- Tests passing
- Docker image

## Week 13-14: Rating & Review System

### 13.1 Rating Service

#### Database Schema
```sql
-- ratings table
CREATE TABLE ratings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id UUID REFERENCES trips(id) ON DELETE CASCADE,
    rater_id UUID REFERENCES users(id), -- Can be rider or driver
    ratee_id UUID REFERENCES users(id), -- Can be rider or driver
    rater_type VARCHAR(10) NOT NULL, -- rider, driver
    rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
    tags VARCHAR(50)[], -- ["friendly", "clean_car", "safe_driving"]
    comment TEXT,
    is_anonymous BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(trip_id, rater_id)
);

CREATE INDEX idx_ratings_ratee ON ratings(ratee_id);
CREATE INDEX idx_ratings_trip ON ratings(trip_id);

-- rating_tags table (predefined tags)
CREATE TABLE rating_tags (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tag_name VARCHAR(50) UNIQUE NOT NULL,
    tag_type VARCHAR(10) NOT NULL, -- positive, negative
    applicable_to VARCHAR(10) NOT NULL, -- rider, driver, both
    display_order INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT true
);

-- tips table
CREATE TABLE tips (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id UUID REFERENCES trips(id) ON DELETE CASCADE,
    rider_id UUID REFERENCES users(id),
    driver_id UUID REFERENCES drivers(id),
    amount DECIMAL(10, 2) NOT NULL,
    currency VARCHAR(3) DEFAULT 'USD',
    payment_status VARCHAR(20) DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_tips_driver ON tips(driver_id);
```

#### Rating Tags
```yaml
positive_driver_tags:
  - friendly
  - professional
  - clean_car
  - safe_driving
  - good_music
  - helped_with_luggage
  - great_conversation

negative_driver_tags:
  - rude
  - unsafe_driving
  - dirty_car
  - took_wrong_route
  - cancelled_trip
  - late_arrival

positive_rider_tags:
  - polite
  - on_time
  - respectful
  - good_tipper

negative_rider_tags:
  - rude
  - late
  - messy
  - wrong_location
```

#### API Endpoints
```
POST   /api/v1/ratings                    - Submit rating
GET    /api/v1/ratings/trip/:id           - Get trip ratings
GET    /api/v1/ratings/driver/:id/summary - Get driver rating summary
GET    /api/v1/ratings/rider/:id/summary  - Get rider rating summary
POST   /api/v1/tips                       - Add tip
GET    /api/v1/ratings/tags               - Get available tags
```

#### Rating Calculation
```go
func (s *RatingService) UpdateDriverRating(driverID uuid.UUID) error {
    // Get all ratings for driver
    ratings := s.repo.GetDriverRatings(driverID)

    // Calculate weighted average (recent ratings have more weight)
    totalWeight := 0.0
    weightedSum := 0.0

    for i, rating := range ratings {
        // More recent ratings get higher weight
        weight := 1.0 + (float64(i) * 0.1)
        weightedSum += float64(rating.Rating) * weight
        totalWeight += weight
    }

    averageRating := weightedSum / totalWeight

    // Update driver rating
    return s.repo.UpdateDriverRating(driverID, averageRating)
}
```

#### Tasks
- [ ] Implement rating submission
- [ ] Create rating calculation logic
- [ ] Build tag system
- [ ] Implement tip functionality
- [ ] Create rating analytics
- [ ] Add rating display in apps
- [ ] Implement rating reminders
- [ ] Write tests

#### Deliverables
- Working Rating Service
- Rating calculation
- Tag system
- Tip functionality
- Tests passing

## Week 15: Admin Dashboard

### 15.1 Admin Web Application

#### Features

**Dashboard Overview**
- Total users, drivers, trips (today, week, month)
- Revenue metrics (GMV, commission)
- Active trips map
- Real-time statistics
- Charts and graphs

**User Management**
- User list with search and filters
- User detail view
- Account status management (active, suspended, banned)
- Balance adjustment
- Trip history
- Payment history
- Support ticket management

**Driver Management**
- Driver list with filters
- Driver detail view
- Document verification
- Vehicle management
- Earnings overview
- Performance metrics
- Penalty management
- Rating history

**Trip Management**
- Trip list with real-time updates
- Trip detail view
- Trip monitoring map
- Abnormal trip detection
- Manual trip adjustment
- Refund processing
- Trip analytics

**Financial Management**
- Transaction list
- Reconciliation reports
- Refund management
- Withdrawal approvals
- Revenue reports
- Commission tracking
- Payout management

**System Configuration**
- Rate configuration
- Surge rules
- Promo code management
- Notification templates
- System settings
- Feature flags
- Blacklist management

**Reports & Analytics**
- Custom report builder
- Scheduled reports
- Data export (CSV, Excel)
- Business intelligence dashboards
- Trend analysis
- Geographic analysis

#### Tech Stack
```
Frontend:
- React 18 + TypeScript
- Vite (build tool)
- Ant Design Pro (UI components)
- React Query (data fetching)
- Zustand (state management)
- React Router v6 (routing)
- Recharts (charts)
- Mapbox GL JS (maps)

Backend:
- Node.js + NestJS
- PostgreSQL (read replicas)
- Redis (caching)
- JWT authentication
```

#### API Endpoints
```
# Dashboard
GET    /api/v1/admin/dashboard/stats      - Get dashboard statistics
GET    /api/v1/admin/dashboard/active-trips - Get active trips

# Users
GET    /api/v1/admin/users                - List users
GET    /api/v1/admin/users/:id            - Get user details
PUT    /api/v1/admin/users/:id/status     - Update user status
POST   /api/v1/admin/users/:id/balance    - Adjust balance

# Drivers
GET    /api/v1/admin/drivers              - List drivers
GET    /api/v1/admin/drivers/:id          - Get driver details
PUT    /api/v1/admin/drivers/:id/verify   - Verify driver documents
POST   /api/v1/admin/drivers/:id/penalty  - Add penalty

# Trips
GET    /api/v1/admin/trips                - List trips
GET    /api/v1/admin/trips/:id            - Get trip details
PUT    /api/v1/admin/trips/:id/adjust     - Adjust trip fare

# Financial
GET    /api/v1/admin/transactions         - List transactions
POST   /api/v1/admin/refunds              - Process refund
GET    /api/v1/admin/reports/revenue      - Revenue report

# Configuration
GET    /api/v1/admin/config/rates         - Get rate configs
POST   /api/v1/admin/config/rates         - Create rate config
GET    /api/v1/admin/config/promos        - Get promo codes
POST   /api/v1/admin/config/promos        - Create promo code
```

#### Tasks
- [ ] Set up React + TypeScript project
- [ ] Implement authentication and RBAC
- [ ] Build dashboard overview
- [ ] Create user management module
- [ ] Create driver management module
- [ ] Create trip management module
- [ ] Create financial module
- [ ] Create configuration module
- [ ] Create reports module
- [ ] Implement real-time updates (WebSocket)
- [ ] Add data visualization
- [ ] Implement export functionality
- [ ] Write tests

#### Deliverables
- Working Admin Dashboard
- All management modules
- Real-time monitoring
- Reports and analytics
- Tests passing
- Deployed to staging

## Week 16: Security & Testing

### 16.1 Security Hardening

#### Tasks
- [ ] Implement rate limiting on all endpoints
- [ ] Add request validation and sanitization
- [ ] Implement CSRF protection
- [ ] Add SQL injection prevention
- [ ] Implement XSS protection
- [ ] Add security headers
- [ ] Implement API key rotation
- [ ] Add audit logging
- [ ] Implement data encryption at rest
- [ ] Add PII data masking
- [ ] Implement GDPR compliance features
- [ ] Add PCI DSS compliance for payments
- [ ] Conduct security audit
- [ ] Fix identified vulnerabilities

### 16.2 Comprehensive Testing

#### Unit Tests
- [ ] Achieve 80%+ code coverage
- [ ] Test all business logic
- [ ] Test edge cases
- [ ] Test error handling

#### Integration Tests
- [ ] Test service-to-service communication
- [ ] Test database operations
- [ ] Test message queue integration
- [ ] Test external API integrations

#### End-to-End Tests
- [ ] Test complete user flows
- [ ] Test driver flows
- [ ] Test admin operations
- [ ] Test payment flows

#### Performance Tests
- [ ] Load testing (1000 concurrent users)
- [ ] Stress testing
- [ ] Spike testing
- [ ] Endurance testing

#### Security Tests
- [ ] Penetration testing
- [ ] Vulnerability scanning
- [ ] Authentication testing
- [ ] Authorization testing

## Phase 3 Acceptance Criteria

### Features
- ✅ Notifications working on all channels
- ✅ Dynamic pricing and surge active
- ✅ Rating system functional
- ✅ Admin dashboard operational
- ✅ All CRUD operations working

### Quality
- ✅ Unit test coverage > 80%
- ✅ All integration tests passing
- ✅ E2E tests covering critical flows
- ✅ No high/critical security issues
- ✅ Performance targets met

### Documentation
- ✅ API documentation complete
- ✅ Admin user guide
- ✅ Deployment guide
- ✅ Runbooks for operations

## Next Phase

After completing Phase 3, proceed to:
- [Phase 4: Scale & Optimize](phase-4-scale-optimize.md)
