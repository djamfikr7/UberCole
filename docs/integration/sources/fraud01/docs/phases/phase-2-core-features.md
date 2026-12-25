# Phase 2: Core Features (MVP)

## Overview
**Duration**: 6 weeks (Weeks 5-10)
**Goal**: Build minimum viable product with end-to-end ride booking functionality

## Prerequisites
- Phase 1 completed
- Infrastructure running
- CI/CD pipeline operational

## Week 5-6: User & Driver Services

### 5.1 User Service Implementation

#### Database Schema
```sql
-- users table
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone_number VARCHAR(20) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(255),
    profile_picture_url TEXT,
    status VARCHAR(20) DEFAULT 'active',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_users_phone ON users(phone_number);
CREATE INDEX idx_users_email ON users(email);

-- user_addresses table
CREATE TABLE user_addresses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    address_type VARCHAR(20), -- home, work, other
    address_line TEXT NOT NULL,
    city VARCHAR(100),
    state VARCHAR(100),
    country VARCHAR(100),
    postal_code VARCHAR(20),
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    is_default BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_addresses_user ON user_addresses(user_id);

-- user_preferences table
CREATE TABLE user_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    preferred_language VARCHAR(10) DEFAULT 'en',
    preferred_currency VARCHAR(3) DEFAULT 'USD',
    notification_enabled BOOLEAN DEFAULT true,
    marketing_consent BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
```

#### API Endpoints
```
POST   /api/v1/auth/register          - Register new user
POST   /api/v1/auth/login             - Login with phone/password
POST   /api/v1/auth/verify-code       - Verify SMS code
POST   /api/v1/auth/refresh-token     - Refresh access token
GET    /api/v1/users/me               - Get current user profile
PUT    /api/v1/users/me               - Update user profile
POST   /api/v1/users/me/avatar        - Upload avatar
GET    /api/v1/users/me/addresses     - List user addresses
POST   /api/v1/users/me/addresses     - Add new address
PUT    /api/v1/users/me/addresses/:id - Update address
DELETE /api/v1/users/me/addresses/:id - Delete address
```

#### Tasks
- [ ] Implement user registration with phone verification
- [ ] Implement JWT authentication (RS256)
- [ ] Implement password hashing (bcrypt)
- [ ] Create user profile CRUD operations
- [ ] Implement address management
- [ ] Add Redis caching for user sessions
- [ ] Write unit tests (80% coverage)
- [ ] Create gRPC service definitions
- [ ] Implement rate limiting for auth endpoints

#### Deliverables
- Working User Service
- API documentation (OpenAPI/Swagger)
- Unit tests passing
- Integration tests
- Docker image

### 5.2 Driver Service Implementation

#### Database Schema
```sql
-- drivers table
CREATE TABLE drivers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    license_number VARCHAR(50) UNIQUE NOT NULL,
    license_expiry_date DATE NOT NULL,
    license_front_image_url TEXT,
    license_back_image_url TEXT,
    background_check_status VARCHAR(20) DEFAULT 'pending',
    background_check_date TIMESTAMP,
    rating DECIMAL(3, 2) DEFAULT 5.0,
    total_trips INTEGER DEFAULT 0,
    status VARCHAR(20) DEFAULT 'pending', -- pending, approved, suspended
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_drivers_user ON drivers(user_id);
CREATE INDEX idx_drivers_status ON drivers(status);

-- vehicles table
CREATE TABLE vehicles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    driver_id UUID REFERENCES drivers(id) ON DELETE CASCADE,
    license_plate VARCHAR(20) UNIQUE NOT NULL,
    vehicle_make VARCHAR(50) NOT NULL,
    vehicle_model VARCHAR(50) NOT NULL,
    vehicle_year INTEGER NOT NULL,
    vehicle_color VARCHAR(30),
    vehicle_type VARCHAR(20) NOT NULL, -- economy, comfort, suv, van
    capacity INTEGER DEFAULT 4,
    registration_expiry_date DATE,
    insurance_expiry_date DATE,
    vehicle_front_image_url TEXT,
    vehicle_back_image_url TEXT,
    vehicle_interior_image_url TEXT,
    status VARCHAR(20) DEFAULT 'active',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_vehicles_driver ON vehicles(driver_id);
CREATE INDEX idx_vehicles_plate ON vehicles(license_plate);

-- driver_locations (Redis-backed, PostgreSQL for history)
CREATE TABLE driver_location_history (
    id BIGSERIAL PRIMARY KEY,
    driver_id UUID REFERENCES drivers(id),
    latitude DECIMAL(10, 8) NOT NULL,
    longitude DECIMAL(11, 8) NOT NULL,
    heading INTEGER, -- 0-359 degrees
    speed DECIMAL(5, 2), -- km/h
    accuracy DECIMAL(6, 2), -- meters
    timestamp TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_location_driver_time ON driver_location_history(driver_id, timestamp DESC);
```

#### API Endpoints
```
POST   /api/v1/drivers/register        - Register as driver
POST   /api/v1/drivers/documents       - Upload documents
GET    /api/v1/drivers/me              - Get driver profile
PUT    /api/v1/drivers/me              - Update driver profile
POST   /api/v1/drivers/me/vehicles     - Add vehicle
PUT    /api/v1/drivers/me/vehicles/:id - Update vehicle
GET    /api/v1/drivers/me/earnings     - Get earnings summary
POST   /api/v1/drivers/me/location     - Update location (WebSocket)
PUT    /api/v1/drivers/me/status       - Toggle online/offline
```

#### Tasks
- [ ] Implement driver registration flow
- [ ] Create document upload to S3/MinIO
- [ ] Implement OCR for license extraction
- [ ] Build vehicle management CRUD
- [ ] Create WebSocket server for location updates
- [ ] Implement Redis GEO for driver locations
- [ ] Build earnings calculation logic
- [ ] Write unit and integration tests
- [ ] Create gRPC interfaces

#### Deliverables
- Working Driver Service
- WebSocket location tracking
- Document upload system
- API documentation
- Tests passing
- Docker image

## Week 7-8: Trip Service

### 7.1 Trip Service Core

#### Database Schema
```sql
-- trips table
CREATE TABLE trips (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rider_id UUID NOT NULL REFERENCES users(id),
    driver_id UUID REFERENCES drivers(id),
    pickup_location GEOGRAPHY(POINT, 4326) NOT NULL,
    dropoff_location GEOGRAPHY(POINT, 4326) NOT NULL,
    pickup_address TEXT NOT NULL,
    dropoff_address TEXT NOT NULL,
    requested_vehicle_type VARCHAR(20) NOT NULL,
    assigned_vehicle_type VARCHAR(20),
    status VARCHAR(20) NOT NULL DEFAULT 'requested',
    -- Status: requested, confirmed, in_progress, completed, cancelled
    created_at TIMESTAMP DEFAULT NOW(),
    started_at TIMESTAMP,
    completed_at TIMESTAMP,
    estimated_pickup_time TIMESTAMP,
    estimated_arrival_time TIMESTAMP,
    actual_pickup_time TIMESTAMP,
    actual_dropoff_time TIMESTAMP,
    distance_km DECIMAL(8, 2),
    duration_minutes INTEGER,
    cancel_reason TEXT,
    cancel_fee DECIMAL(10, 2),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_trips_rider ON trips(rider_id);
CREATE INDEX idx_trips_driver ON trips(driver_id);
CREATE INDEX idx_trips_status ON trips(status);
CREATE INDEX idx_trips_created ON trips(created_at DESC);

-- trip_quotes table
CREATE TABLE trip_quotes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id UUID REFERENCES trips(id) ON DELETE CASCADE,
    base_fare DECIMAL(10, 2) NOT NULL,
    distance_fare DECIMAL(10, 2) NOT NULL,
    time_fare DECIMAL(10, 2) NOT NULL,
    surge_multiplier DECIMAL(3, 2) DEFAULT 1.0,
    discount DECIMAL(10, 2) DEFAULT 0,
    total_fare DECIMAL(10, 2) NOT NULL,
    currency VARCHAR(3) DEFAULT 'USD',
    created_at TIMESTAMP DEFAULT NOW()
);

-- trip_routes table
CREATE TABLE trip_routes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id UUID REFERENCES trips(id) ON DELETE CASCADE,
    waypoints JSONB, -- Array of {lat, lng, timestamp}
    polyline TEXT, -- Encoded polyline
    traffic_condition VARCHAR(20),
    created_at TIMESTAMP DEFAULT NOW()
);

-- trip_status_history table
CREATE TABLE trip_status_history (
    id BIGSERIAL PRIMARY KEY,
    trip_id UUID REFERENCES trips(id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL,
    location GEOGRAPHY(POINT, 4326),
    note TEXT,
    timestamp TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_status_history_trip ON trip_status_history(trip_id, timestamp DESC);
```

#### API Endpoints
```
POST   /api/v1/trips/request           - Request a trip
GET    /api/v1/trips/:id               - Get trip details
PUT    /api/v1/trips/:id/cancel        - Cancel trip
GET    /api/v1/trips/active            - Get active trip
GET    /api/v1/trips/history           - Get trip history

# Driver endpoints
GET    /api/v1/trips/available         - Get available trips (for driver)
POST   /api/v1/trips/:id/accept        - Accept trip
POST   /api/v1/trips/:id/arrive        - Mark arrived at pickup
POST   /api/v1/trips/:id/start         - Start trip
POST   /api/v1/trips/:id/complete      - Complete trip

# Real-time tracking (WebSocket)
WS     /api/v1/trips/:id/track         - Real-time location updates
```

#### Matching Algorithm
```go
type MatchingCriteria struct {
    DistanceWeight     float64 // 40%
    RatingWeight       float64 // 30%
    WaitTimeWeight     float64 // 20%
    PreferenceWeight   float64 // 10%
}

func (s *TripService) FindBestDriver(
    pickupLat, pickupLng float64,
    vehicleType string,
) (*Driver, error) {
    // 1. Query available drivers within 5km radius using Redis GEO
    // 2. Filter by vehicle type
    // 3. Calculate score for each driver
    // 4. Return top driver
    // 5. Send dispatch notification
    // 6. Wait 15 seconds for acceptance
    // 7. If timeout, try next driver
}
```

#### Tasks
- [ ] Implement trip request flow
- [ ] Build intelligent matching algorithm
- [ ] Create state machine for trip status
- [ ] Implement WebSocket for real-time tracking
- [ ] Build ETA calculation (integrate with Map Service)
- [ ] Implement fare calculation
- [ ] Create cancellation logic with fees
- [ ] Publish events to Kafka
- [ ] Write comprehensive tests
- [ ] Create gRPC interfaces

#### Deliverables
- Working Trip Service
- Matching algorithm
- Real-time tracking
- State machine implementation
- API documentation
- Tests passing
- Docker image

## Week 9: Payment & Map Services

### 9.1 Payment Service (Basic)

#### Database Schema
```sql
-- payment_methods table
CREATE TABLE payment_methods (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    type VARCHAR(20) NOT NULL, -- card, wallet, paypal
    provider VARCHAR(50), -- visa, mastercard, amex
    last_four_digits VARCHAR(4),
    expiry_month INTEGER,
    expiry_year INTEGER,
    is_default BOOLEAN DEFAULT false,
    billing_address TEXT,
    created_at TIMESTAMP DEFAULT NOW()
);

-- transactions table
CREATE TABLE transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id),
    trip_id UUID REFERENCES trips(id),
    amount DECIMAL(10, 2) NOT NULL,
    currency VARCHAR(3) DEFAULT 'USD',
    status VARCHAR(20) NOT NULL, -- pending, completed, failed, refunded
    payment_method_id UUID REFERENCES payment_methods(id),
    provider_transaction_id VARCHAR(255),
    failure_reason TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    processed_at TIMESTAMP
);

CREATE INDEX idx_transactions_user ON transactions(user_id);
CREATE INDEX idx_transactions_trip ON transactions(trip_id);
```

#### API Endpoints
```
POST   /api/v1/payment/methods         - Add payment method
GET    /api/v1/payment/methods         - List payment methods
DELETE /api/v1/payment/methods/:id     - Remove payment method
POST   /api/v1/payment/charge          - Process payment
POST   /api/v1/payment/refund          - Process refund
GET    /api/v1/payment/transactions    - Get transaction history
```

#### Tasks
- [ ] Implement Stripe integration
- [ ] Create payment method management
- [ ] Build charge processing
- [ ] Implement refund logic
- [ ] Add webhook handling
- [ ] Implement idempotency
- [ ] Write tests
- [ ] Create gRPC interfaces

### 9.2 Map Service (Basic)

#### Tasks
- [ ] Deploy Nominatim for geocoding
- [ ] Deploy OSRM for routing
- [ ] Implement forward geocoding API
- [ ] Implement reverse geocoding API
- [ ] Build route planning API
- [ ] Create ETA calculation
- [ ] Add caching layer (Redis)
- [ ] Write tests

#### API Endpoints
```
POST   /api/v1/map/geocode             - Address to coordinates
POST   /api/v1/map/reverse-geocode     - Coordinates to address
POST   /api/v1/map/route               - Calculate route
POST   /api/v1/map/eta                 - Calculate ETA
POST   /api/v1/map/search              - Search places
```

#### Deliverables
- Working Payment Service (basic)
- Working Map Service (basic)
- API documentation
- Tests passing
- Docker images

## Week 10: Mobile Apps (MVP)

### 10.1 Rider iOS App

#### Features
- [ ] User registration and login
- [ ] Home screen with map
- [ ] Location selection (pickup/dropoff)
- [ ] Vehicle type selection
- [ ] Fare estimate display
- [ ] Trip request
- [ ] Real-time driver tracking
- [ ] Trip completion and payment
- [ ] Trip history

#### Tech Stack
- Swift + SwiftUI
- Combine for reactive programming
- MapKit for maps
- WebSocket for real-time updates

### 10.2 Rider Android App

#### Features
- Same as iOS app

#### Tech Stack
- Kotlin + Jetpack Compose
- Coroutines + Flow
- Google Maps SDK
- WebSocket for real-time updates

### 10.3 Driver iOS/Android Apps

#### Features
- [ ] Driver registration
- [ ] Document upload
- [ ] Online/offline toggle
- [ ] Trip notifications
- [ ] Accept/reject trips
- [ ] Navigation to pickup
- [ ] Start/complete trip
- [ ] Earnings display

#### Deliverables
- Rider iOS app (MVP)
- Rider Android app (MVP)
- Driver iOS app (MVP)
- Driver Android app (MVP)
- App store assets prepared

## Phase 2 Acceptance Criteria

### End-to-End Flow
- ✅ User can register and login
- ✅ User can request a trip
- ✅ Driver receives trip notification
- ✅ Driver can accept trip
- ✅ Real-time tracking works
- ✅ Trip can be completed
- ✅ Payment processes successfully
- ✅ Both apps work on real devices

### Performance
- ✅ Trip matching < 3 seconds (P99)
- ✅ API response time < 200ms (P99)
- ✅ Location updates < 500ms latency
- ✅ Payment processing < 2 seconds

### Quality
- ✅ Unit test coverage > 80%
- ✅ Integration tests passing
- ✅ No critical security issues
- ✅ API documentation complete

## Risks & Mitigation

| Risk | Impact | Mitigation |
|------|--------|------------|
| Matching algorithm too slow | High | Pre-compute driver availability, optimize queries |
| Real-time tracking unreliable | High | Implement retry logic, fallback to polling |
| Payment integration delays | Medium | Start integration early, use sandbox |
| Mobile app complexity | Medium | Focus on core flow only, defer nice-to-haves |

## Team Structure

### Required Roles
- **Backend Engineers** (3): Services implementation
- **iOS Developer** (1): Rider + Driver apps
- **Android Developer** (1): Rider + Driver apps
- **QA Engineers** (2): Testing all components
- **DevOps Engineer** (1): Deployment support

## Next Phase

After completing Phase 2, proceed to:
- [Phase 3: Enhanced Features](phase-3-enhanced-features.md)

## Demo Preparation

### Demo Script
1. User registration on mobile app
2. Request a trip with fare estimate
3. Driver accepts trip
4. Show real-time tracking
5. Complete trip
6. Process payment
7. Show trip history

### Demo Environment
- Staging environment deployed
- Test accounts created
- Sample data loaded
- Monitoring dashboards ready
