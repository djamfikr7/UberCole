# Database Schema Design

## Overview

This document provides comprehensive database schema design for all services in the Uber-like ride-sharing platform.

## Design Principles

1. **Database Per Service**: Each microservice owns its database schema
2. **Normalization**: 3NF for transactional data
3. **Denormalization**: Strategic denormalization for read-heavy operations
4. **Indexing**: Indexes on foreign keys and frequently queried columns
5. **Partitioning**: Time-based partitioning for large tables
6. **Soft Deletes**: Use status flags instead of hard deletes where appropriate

## User Service Database

### Schema: `user_service`

#### Table: `users`
```sql
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone_number VARCHAR(20) UNIQUE NOT NULL,
    phone_country_code VARCHAR(5) NOT NULL,
    email VARCHAR(255) UNIQUE,
    email_verified BOOLEAN DEFAULT false,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(255),
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    date_of_birth DATE,
    gender VARCHAR(20),
    profile_picture_url TEXT,
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'banned', 'deleted')),
    last_login_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    deleted_at TIMESTAMP
);

CREATE INDEX idx_users_phone ON users(phone_number) WHERE deleted_at IS NULL;
CREATE INDEX idx_users_email ON users(email) WHERE deleted_at IS NULL;
CREATE INDEX idx_users_status ON users(status);
CREATE INDEX idx_users_created ON users(created_at DESC);

COMMENT ON TABLE users IS 'Core user accounts for riders';
COMMENT ON COLUMN users.status IS 'active: normal user, suspended: temporary ban, banned: permanent ban, deleted: soft deleted';
```

#### Table: `user_addresses`
```sql
CREATE TABLE user_addresses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    address_type VARCHAR(20) NOT NULL CHECK (address_type IN ('home', 'work', 'other')),
    label VARCHAR(100), -- Custom label like "Mom's house"
    address_line TEXT NOT NULL,
    address_line2 TEXT,
    city VARCHAR(100) NOT NULL,
    state VARCHAR(100),
    country VARCHAR(100) NOT NULL,
    postal_code VARCHAR(20),
    latitude DECIMAL(10, 8) NOT NULL,
    longitude DECIMAL(11, 8) NOT NULL,
    is_default BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_addresses_user ON user_addresses(user_id);
CREATE INDEX idx_addresses_location ON user_addresses USING GIST(ST_MakePoint(longitude, latitude));
CREATE INDEX idx_addresses_default ON user_addresses(user_id, is_default) WHERE is_default = true;

COMMENT ON TABLE user_addresses IS 'Saved addresses for quick selection';
```

#### Table: `user_preferences`
```sql
CREATE TABLE user_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    preferred_language VARCHAR(10) DEFAULT 'en',
    preferred_currency VARCHAR(3) DEFAULT 'USD',
    notification_enabled BOOLEAN DEFAULT true,
    sms_enabled BOOLEAN DEFAULT true,
    email_enabled BOOLEAN DEFAULT true,
    push_enabled BOOLEAN DEFAULT true,
    marketing_consent BOOLEAN DEFAULT false,
    data_sharing_consent BOOLEAN DEFAULT false,
    accessibility_mode BOOLEAN DEFAULT false,
    theme VARCHAR(20) DEFAULT 'light' CHECK (theme IN ('light', 'dark', 'auto')),
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_preferences_user ON user_preferences(user_id);
```

#### Table: `user_sessions`
```sql
CREATE TABLE user_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    refresh_token_hash VARCHAR(255) NOT NULL,
    device_id VARCHAR(255),
    device_type VARCHAR(50), -- ios, android, web
    device_name VARCHAR(255),
    ip_address INET,
    user_agent TEXT,
    last_activity_at TIMESTAMP DEFAULT NOW(),
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_sessions_user ON user_sessions(user_id);
CREATE INDEX idx_sessions_token ON user_sessions(refresh_token_hash);
CREATE INDEX idx_sessions_expires ON user_sessions(expires_at);
```

#### Table: `user_verification_codes`
```sql
CREATE TABLE user_verification_codes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone_number VARCHAR(20) NOT NULL,
    code VARCHAR(6) NOT NULL,
    code_hash VARCHAR(255) NOT NULL,
    purpose VARCHAR(50) NOT NULL CHECK (purpose IN ('registration', 'login', 'password_reset', 'phone_verification')),
    attempts INTEGER DEFAULT 0,
    verified BOOLEAN DEFAULT false,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_verification_phone ON user_verification_codes(phone_number, purpose);
CREATE INDEX idx_verification_expires ON user_verification_codes(expires_at);
```

## Driver Service Database

### Schema: `driver_service`

#### Table: `drivers`
```sql
CREATE TABLE drivers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    license_number VARCHAR(50) UNIQUE NOT NULL,
    license_expiry_date DATE NOT NULL,
    license_front_image_url TEXT,
    license_back_image_url TEXT,
    license_country VARCHAR(3) NOT NULL,
    license_state VARCHAR(50),
    background_check_status VARCHAR(20) DEFAULT 'pending' CHECK (background_check_status IN ('pending', 'in_progress', 'approved', 'rejected')),
    background_check_date TIMESTAMP,
    background_check_provider VARCHAR(100),
    background_check_report_url TEXT,
    rating DECIMAL(3, 2) DEFAULT 5.0 CHECK (rating >= 0 AND rating <= 5),
    total_trips INTEGER DEFAULT 0,
    completed_trips INTEGER DEFAULT 0,
    cancelled_trips INTEGER DEFAULT 0,
    acceptance_rate DECIMAL(5, 2) DEFAULT 100.0,
    cancellation_rate DECIMAL(5, 2) DEFAULT 0.0,
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'suspended', 'banned', 'inactive')),
    approval_date TIMESTAMP,
    approved_by UUID,
    rejection_reason TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_drivers_user ON drivers(user_id);
CREATE INDEX idx_drivers_status ON drivers(status);
CREATE INDEX idx_drivers_rating ON drivers(rating DESC);
CREATE INDEX idx_drivers_license ON drivers(license_number);
```

#### Table: `vehicles`
```sql
CREATE TABLE vehicles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
    license_plate VARCHAR(20) UNIQUE NOT NULL,
    vehicle_make VARCHAR(50) NOT NULL,
    vehicle_model VARCHAR(50) NOT NULL,
    vehicle_year INTEGER NOT NULL CHECK (vehicle_year >= 2010 AND vehicle_year <= EXTRACT(YEAR FROM NOW()) + 1),
    vehicle_color VARCHAR(30) NOT NULL,
    vehicle_type VARCHAR(20) NOT NULL CHECK (vehicle_type IN ('economy', 'comfort', 'premium', 'suv', 'van', 'luxury')),
    capacity INTEGER DEFAULT 4 CHECK (capacity >= 1 AND capacity <= 8),
    registration_number VARCHAR(50),
    registration_expiry_date DATE NOT NULL,
    insurance_policy_number VARCHAR(100),
    insurance_provider VARCHAR(100),
    insurance_expiry_date DATE NOT NULL,
    vehicle_front_image_url TEXT,
    vehicle_back_image_url TEXT,
    vehicle_interior_image_url TEXT,
    vehicle_side_image_url TEXT,
    vin VARCHAR(17), -- Vehicle Identification Number
    features JSONB, -- {"ac": true, "bluetooth": true, "usb_charging": true}
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'maintenance', 'inactive', 'retired')),
    is_primary BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_vehicles_driver ON vehicles(driver_id);
CREATE INDEX idx_vehicles_plate ON vehicles(license_plate);
CREATE INDEX idx_vehicles_type ON vehicles(vehicle_type);
CREATE INDEX idx_vehicles_status ON vehicles(status);
CREATE UNIQUE INDEX idx_vehicles_primary ON vehicles(driver_id) WHERE is_primary = true;
```

#### Table: `driver_documents`
```sql
CREATE TABLE driver_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
    document_type VARCHAR(50) NOT NULL CHECK (document_type IN ('license', 'insurance', 'registration', 'background_check', 'profile_photo', 'vehicle_inspection', 'other')),
    document_url TEXT NOT NULL,
    document_number VARCHAR(100),
    expiry_date DATE,
    verification_status VARCHAR(20) DEFAULT 'pending' CHECK (verification_status IN ('pending', 'approved', 'rejected')),
    verified_at TIMESTAMP,
    verified_by UUID,
    rejection_reason TEXT,
    ocr_data JSONB, -- Extracted data from OCR
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_documents_driver ON driver_documents(driver_id);
CREATE INDEX idx_documents_type ON driver_documents(document_type);
CREATE INDEX idx_documents_status ON driver_documents(verification_status);
CREATE INDEX idx_documents_expiry ON driver_documents(expiry_date) WHERE expiry_date IS NOT NULL;
```

#### Table: `driver_earnings`
```sql
CREATE TABLE driver_earnings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
    period_start DATE NOT NULL,
    period_end DATE NOT NULL,
    total_trips INTEGER DEFAULT 0,
    total_distance_km DECIMAL(10, 2) DEFAULT 0,
    total_duration_minutes INTEGER DEFAULT 0,
    gross_earnings DECIMAL(10, 2) DEFAULT 0,
    platform_commission DECIMAL(10, 2) DEFAULT 0,
    commission_rate DECIMAL(5, 2) DEFAULT 20.0,
    bonuses DECIMAL(10, 2) DEFAULT 0,
    tips DECIMAL(10, 2) DEFAULT 0,
    penalties DECIMAL(10, 2) DEFAULT 0,
    adjustments DECIMAL(10, 2) DEFAULT 0,
    net_earnings DECIMAL(10, 2) DEFAULT 0,
    payout_status VARCHAR(20) DEFAULT 'pending' CHECK (payout_status IN ('pending', 'processing', 'paid', 'failed')),
    payout_date TIMESTAMP,
    payout_method VARCHAR(50),
    payout_reference VARCHAR(255),
    currency VARCHAR(3) DEFAULT 'USD',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(driver_id, period_start, period_end)
);

CREATE INDEX idx_earnings_driver ON driver_earnings(driver_id);
CREATE INDEX idx_earnings_period ON driver_earnings(period_start, period_end);
CREATE INDEX idx_earnings_status ON driver_earnings(payout_status);
```

#### Table: `driver_locations` (Current location - Redis primary, PostgreSQL backup)
```sql
CREATE TABLE driver_locations (
    driver_id UUID PRIMARY KEY REFERENCES drivers(id) ON DELETE CASCADE,
    latitude DECIMAL(10, 8) NOT NULL,
    longitude DECIMAL(11, 8) NOT NULL,
    heading INTEGER CHECK (heading >= 0 AND heading < 360), -- Direction in degrees
    speed DECIMAL(5, 2), -- km/h
    accuracy DECIMAL(6, 2), -- meters
    altitude DECIMAL(8, 2), -- meters
    is_online BOOLEAN DEFAULT false,
    is_available BOOLEAN DEFAULT false, -- Available for new trips
    current_trip_id UUID,
    last_updated_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_driver_locations_spatial ON driver_locations USING GIST(ST_MakePoint(longitude, latitude));
CREATE INDEX idx_driver_locations_online ON driver_locations(is_online, is_available) WHERE is_online = true;
```

#### Table: `driver_location_history` (Partitioned by month)
```sql
CREATE TABLE driver_location_history (
    id BIGSERIAL,
    driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
    latitude DECIMAL(10, 8) NOT NULL,
    longitude DECIMAL(11, 8) NOT NULL,
    heading INTEGER,
    speed DECIMAL(5, 2),
    accuracy DECIMAL(6, 2),
    timestamp TIMESTAMP NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id, timestamp)
) PARTITION BY RANGE (timestamp);

-- Create partitions for each month
CREATE TABLE driver_location_history_2026_03 PARTITION OF driver_location_history
    FOR VALUES FROM ('2026-03-01') TO ('2026-04-01');

CREATE TABLE driver_location_history_2026_04 PARTITION OF driver_location_history
    FOR VALUES FROM ('2026-04-01') TO ('2026-05-01');

CREATE INDEX idx_location_history_driver_time ON driver_location_history(driver_id, timestamp DESC);
CREATE INDEX idx_location_history_spatial ON driver_location_history USING GIST(ST_MakePoint(longitude, latitude));
```

#### Table: `driver_work_sessions`
```sql
CREATE TABLE driver_work_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
    started_at TIMESTAMP NOT NULL DEFAULT NOW(),
    ended_at TIMESTAMP,
    duration_minutes INTEGER,
    total_trips INTEGER DEFAULT 0,
    total_earnings DECIMAL(10, 2) DEFAULT 0,
    total_distance_km DECIMAL(10, 2) DEFAULT 0,
    start_location GEOGRAPHY(POINT, 4326),
    end_location GEOGRAPHY(POINT, 4326),
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_work_sessions_driver ON driver_work_sessions(driver_id);
CREATE INDEX idx_work_sessions_started ON driver_work_sessions(started_at DESC);
```

## Trip Service Database

### Schema: `trip_service`

#### Table: `trips` (Partitioned by created_at)
```sql
CREATE TABLE trips (
    id UUID,
    rider_id UUID NOT NULL,
    driver_id UUID,
    pickup_location GEOGRAPHY(POINT, 4326) NOT NULL,
    dropoff_location GEOGRAPHY(POINT, 4326) NOT NULL,
    pickup_address TEXT NOT NULL,
    pickup_address_details JSONB, -- {street, city, state, country, postal_code}
    dropoff_address TEXT NOT NULL,
    dropoff_address_details JSONB,
    requested_vehicle_type VARCHAR(20) NOT NULL,
    assigned_vehicle_type VARCHAR(20),
    vehicle_id UUID,
    status VARCHAR(20) NOT NULL DEFAULT 'requested' CHECK (status IN (
        'requested', 'searching', 'driver_assigned', 'driver_arrived',
        'in_progress', 'completed', 'cancelled_by_rider', 'cancelled_by_driver',
        'cancelled_by_system', 'no_driver_available'
    )),
    cancellation_reason TEXT,
    cancellation_fee DECIMAL(10, 2) DEFAULT 0,
    cancelled_by UUID,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    accepted_at TIMESTAMP,
    driver_arrived_at TIMESTAMP,
    started_at TIMESTAMP,
    completed_at TIMESTAMP,
    cancelled_at TIMESTAMP,
    estimated_pickup_time TIMESTAMP,
    estimated_arrival_time TIMESTAMP,
    estimated_distance_km DECIMAL(8, 2),
    estimated_duration_minutes INTEGER,
    actual_distance_km DECIMAL(8, 2),
    actual_duration_minutes INTEGER,
    wait_time_minutes INTEGER, -- Time between driver arrival and trip start
    rating_by_rider INTEGER CHECK (rating_by_rider >= 1 AND rating_by_rider <= 5),
    rating_by_driver INTEGER CHECK (rating_by_driver >= 1 AND rating_by_driver <= 5),
    special_requests TEXT,
    notes TEXT,
    updated_at TIMESTAMP DEFAULT NOW(),
    PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (created_at);

-- Create partitions
CREATE TABLE trips_2026_q1 PARTITION OF trips
    FOR VALUES FROM ('2026-01-01') TO ('2026-04-01');

CREATE TABLE trips_2026_q2 PARTITION OF trips
    FOR VALUES FROM ('2026-04-01') TO ('2026-07-01');

CREATE INDEX idx_trips_rider ON trips(rider_id, created_at DESC);
CREATE INDEX idx_trips_driver ON trips(driver_id, created_at DESC);
CREATE INDEX idx_trips_status ON trips(status, created_at DESC);
CREATE INDEX idx_trips_pickup_location ON trips USING GIST(pickup_location);
CREATE INDEX idx_trips_dropoff_location ON trips USING GIST(dropoff_location);
```

#### Table: `trip_quotes`
```sql
CREATE TABLE trip_quotes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id UUID NOT NULL,
    vehicle_type VARCHAR(20) NOT NULL,
    base_fare DECIMAL(10, 2) NOT NULL,
    distance_fare DECIMAL(10, 2) NOT NULL,
    time_fare DECIMAL(10, 2) NOT NULL,
    surge_multiplier DECIMAL(3, 2) DEFAULT 1.0,
    time_multiplier DECIMAL(3, 2) DEFAULT 1.0,
    service_fee DECIMAL(10, 2) DEFAULT 0,
    booking_fee DECIMAL(10, 2) DEFAULT 0,
    subtotal DECIMAL(10, 2) NOT NULL,
    discount DECIMAL(10, 2) DEFAULT 0,
    promo_code VARCHAR(50),
    tax DECIMAL(10, 2) DEFAULT 0,
    total_fare DECIMAL(10, 2) NOT NULL,
    currency VARCHAR(3) DEFAULT 'USD',
    valid_until TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_quotes_trip ON trip_quotes(trip_id);
CREATE INDEX idx_quotes_valid ON trip_quotes(valid_until);
```

#### Table: `trip_routes`
```sql
CREATE TABLE trip_routes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id UUID NOT NULL,
    route_type VARCHAR(20) NOT NULL CHECK (route_type IN ('estimated', 'actual')),
    waypoints JSONB NOT NULL, -- [{lat, lng, timestamp, speed}]
    polyline TEXT NOT NULL, -- Encoded polyline for efficient storage
    distance_km DECIMAL(8, 2) NOT NULL,
    duration_minutes INTEGER NOT NULL,
    traffic_condition VARCHAR(20), -- light, moderate, heavy
    alternative_routes JSONB, -- Array of alternative route options
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_routes_trip ON trip_routes(trip_id, route_type);
```

#### Table: `trip_status_history`
```sql
CREATE TABLE trip_status_history (
    id BIGSERIAL PRIMARY KEY,
    trip_id UUID NOT NULL,
    from_status VARCHAR(20),
    to_status VARCHAR(20) NOT NULL,
    location GEOGRAPHY(POINT, 4326),
    changed_by UUID, -- User ID who triggered the change
    actor_type VARCHAR(20), -- rider, driver, system, admin
    note TEXT,
    metadata JSONB, -- Additional context
    timestamp TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_status_history_trip ON trip_status_history(trip_id, timestamp DESC);
CREATE INDEX idx_status_history_status ON trip_status_history(to_status, timestamp DESC);
```

#### Table: `trip_matching_attempts`
```sql
CREATE TABLE trip_matching_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id UUID NOT NULL,
    driver_id UUID NOT NULL,
    attempt_number INTEGER NOT NULL,
    distance_km DECIMAL(8, 2),
    eta_minutes INTEGER,
    match_score DECIMAL(5, 2), -- Algorithm score
    notification_sent_at TIMESTAMP,
    response VARCHAR(20), -- accepted, rejected, timeout, no_response
    responded_at TIMESTAMP,
    rejection_reason TEXT,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_matching_trip ON trip_matching_attempts(trip_id, attempt_number);
CREATE INDEX idx_matching_driver ON trip_matching_attempts(driver_id, created_at DESC);
```

## Continued in next file...
