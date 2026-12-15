Markdown
Copy
Code
Preview
# UBER-ALGERIA: NANO-GRANULAR IMPLEMENTATION SPECIFICATION
## PHASE A: CORE RIDE ENGINE - FOUNDATION LAYER
### A.1 PRE-RIDE: ONBOARDING & AUTHENTICATION SUBSYSTEM

#### A.1.1 PostgreSQL Schema v2.1 (Production-Ready)
**File:** `/database/migrations/001_initial_schema.sql`
**Execution Order:** Must run before any service deployment

```sql
-- =============================================
-- CORE IDENTITY & VERIFICATION TABLES
-- =============================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "postgis";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- ENUM DEFINITIONS
CREATE TYPE user_role AS ENUM ('rider', 'driver', 'fleet_manager', 'admin', 'support_agent');
CREATE TYPE verification_status AS ENUM ('unverified', 'pending', 'approved', 'rejected', 'suspended');
CREATE TYPE ride_status AS ENUM (
    'searching', 'bidding', 'driver_assigned', 'driver_en_route', 
    'arrived', 'in_progress', 'completed', 'rider_cancelled', 
    'driver_cancelled', 'system_cancelled'
);
CREATE TYPE document_type AS ENUM ('national_id_front', 'national_id_back', 'driver_license_front', 'driver_license_back', 'vehicle_registration', 'insurance_certificate', 'profile_picture', 'vehicle_picture');
CREATE TYPE payment_method AS ENUM ('cash', 'baridi_mob', 'ccp', 'wallet', 'corporate_account');

-- ==================================================
-- TABLE: users - Master identity table
-- ==================================================
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    phone_number VARCHAR(20) UNIQUE NOT NULL CHECK (phone_number ~ '^0[5-7][0-9]{8}$'),
    country_code VARCHAR(5) DEFAULT '+213' CHECK (country_code = '+213'),
    
    -- Authentication
    password_hash VARCHAR(255), -- NULL for OTP-only users
    otp_secret VARCHAR(32), -- For 2FA
    last_otp_sent_at TIMESTAMPTZ,
    otp_attempts SMALLINT DEFAULT 0 CHECK (otp_attempts <= 5),
    otp_locked_until TIMESTAMPTZ,
    
    -- Profile
    first_name VARCHAR(100) CHECK (length(first_name) >= 2),
    last_name VARCHAR(100) CHECK (length(last_name) >= 2),
    email VARCHAR(255) UNIQUE CHECK (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}$'),
    profile_picture_url TEXT CHECK (profile_picture_url ~ '^https://'),
    profile_picture_etag VARCHAR(255), -- For cache invalidation
    
    -- Role & Status
    role user_role NOT NULL,
    verification_status verification_status DEFAULT 'unverified',
    is_active BOOLEAN DEFAULT TRUE,
    is_online BOOLEAN DEFAULT FALSE,
    terms_accepted_at TIMESTAMPTZ,
    privacy_policy_accepted_at TIMESTAMPTZ,
    
    -- KYC - Algerian Specific
    national_id_hash VARCHAR(64), -- SHA-256 hash of NIN
    national_id_last_four CHAR(4),
    birth_date DATE CHECK (birth_date <= CURRENT_DATE - INTERVAL '18 years'), -- Must be 18+
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    last_login_at TIMESTAMPTZ,
    
    -- Metadata
    device_fingerprint JSONB,
    referral_code VARCHAR(10) UNIQUE,
    referred_by UUID REFERENCES users(id),
    
    -- Constraints
    CONSTRAINT valid_phone_algerian CHECK (phone_number ~ '^0[5-7][0-9]{8}$')
);

-- Performance Indexes
CREATE INDEX idx_users_phone_hash ON users USING HASH (phone_number);
CREATE INDEX idx_users_role_status ON users (role, verification_status) WHERE is_active = TRUE;
CREATE INDEX idx_users_referral ON users (referral_code) WHERE referral_code IS NOT NULL;
CREATE INDEX idx_users_trgm_email ON users USING GIN (email gin_trgm_ops);
CREATE INDEX idx_users_created_at ON users (created_at DESC);

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ==================================================
-- TABLE: driver_profiles - Extended driver data
-- ==================================================
CREATE TABLE driver_profiles (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    
    -- License Info
    driver_license_number VARCHAR(50) UNIQUE NOT NULL,
    license_issue_date DATE NOT NULL,
    license_expiry_date DATE NOT NULL CHECK (license_expiry_date > CURRENT_DATE + INTERVAL '30 days'),
    license_category VARCHAR(10) NOT NULL CHECK (license_category IN ('B', 'C', 'D')),
    
    -- Vehicle Registration
    vehicle_registration_number VARCHAR(50) UNIQUE NOT NULL,
    vehicle_vin VARCHAR(17) UNIQUE,
    vehicle_plate_number VARCHAR(10) UNIQUE NOT NULL CHECK (vehicle_plate_number ~* '^[0-9]{5,6}.*$'),
    
    -- Vehicle Details
    vehicle_make VARCHAR(50) NOT NULL,
    vehicle_model VARCHAR(50) NOT NULL,
    vehicle_year SMALLINT NOT NULL CHECK (vehicle_year BETWEEN 2010 AND EXTRACT(YEAR FROM CURRENT_DATE)),
    vehicle_color VARCHAR(30) NOT NULL,
    vehicle_type VARCHAR(20) DEFAULT 'sedan' CHECK (vehicle_type IN ('sedan', 'suv', 'van', 'motorcycle')),
    passenger_capacity SMALLINT DEFAULT 4 CHECK (passenger_capacity BETWEEN 1 AND 50),
    
    -- Status & Verification
    background_check_status verification_status DEFAULT 'pending',
    background_check_completed_at TIMESTAMPTZ,
    admin_verified_at TIMESTAMPTZ,
    verification_notes TEXT,
    
    -- Performance Metrics
    total_rides INTEGER DEFAULT 0,
    total_earnings DECIMAL(12,2) DEFAULT 0,
    average_rating DECIMAL(3,2) DEFAULT 0.00 CHECK (average_rating BETWEEN 0.00 AND 5.00),
    rating_count INTEGER DEFAULT 0,
    
    -- Financial
    commission_rate DECIMAL(4,3) DEFAULT 0.200, -- 20% default
    current_balance DECIMAL(12,2) DEFAULT 0.00,
    last_payout_at TIMESTAMPTZ,
    
    -- Constraints
    CONSTRAINT valid_license_expiry CHECK (license_expiry_date > CURRENT_DATE + INTERVAL '30 days')
);

CREATE INDEX idx_drivers_license_expiry ON driver_profiles (license_expiry_date) WHERE license_expiry_date < CURRENT_DATE + INTERVAL '90 days';
CREATE INDEX idx_drivers_location_status ON driver_profiles USING HASH (user_id);

-- ==================================================
-- TABLE: documents - Centralized document storage
-- ==================================================
CREATE TABLE documents (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    document_type document_type NOT NULL,
    document_url TEXT NOT NULL CHECK (document_url ~ '^https://'),
    document_etag VARCHAR(255),
    file_size_bytes INTEGER NOT NULL CHECK (file_size_bytes <= 5242880), -- 5MB max
    file_hash VARCHAR(64) NOT NULL, -- SHA-256 for deduplication
    mime_type VARCHAR(50) NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'application/pdf')),
    
    -- Verification
    verification_status verification_status DEFAULT 'pending',
    verified_by UUID REFERENCES users(id),
    verified_at TIMESTAMPTZ,
    rejection_reason TEXT,
    
    -- Timestamps
    uploaded_at TIMESTAMPTZ DEFAULT NOW(),
    
    -- Composite index for unique document per user
    CONSTRAINT unique_user_document UNIQUE (user_id, document_type, file_hash)
);

CREATE INDEX idx_documents_user_type ON documents (user_id, document_type);
CREATE INDEX idx_documents_status ON documents (verification_status) WHERE verification_status = 'pending';

-- ==================================================
-- TABLE: rides - Core ride tracking
-- ==================================================
CREATE TABLE rides (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- Participants
    rider_id UUID NOT NULL REFERENCES users(id),
    driver_id UUID REFERENCES users(id),
    
    -- Location (PostGIS)
    pickup_location GEOGRAPHY(POINT, 4326) NOT NULL,
    dropoff_location GEOGRAPHY(POINT, 4326),
    pickup_address TEXT NOT NULL,
    dropoff_address TEXT,
    
    -- Path tracking
    route_polyline TEXT, -- Google Polyline Algorithm encoded
    actual_distance_km DECIMAL(6,2),
    estimated_duration_seconds INTEGER,
    actual_duration_seconds INTEGER,
    
    -- Status Machine
    status ride_status NOT NULL DEFAULT 'searching',
    status_history JSONB DEFAULT '[]', -- [{status, changed_at, metadata}]
    
    -- Timestamp Tracking (Precise to millisecond)
    requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    bid_start_at TIMESTAMPTZ,
    driver_assigned_at TIMESTAMPTZ,
    driver_en_route_at TIMESTAMPTZ,
    arrived_at TIMESTAMPTZ,
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    cancelled_at TIMESTAMPTZ,
    cancellation_reason TEXT,
    cancelled_by user_role,
    
    -- Pricing (DZD)
    rider_max_bid DECIMAL(10,2),
    winning_bid DECIMAL(10,2),
    final_fare DECIMAL(10,2),
    base_fare DECIMAL(10,2),
    distance_fare DECIMAL(10,2),
    time_fare DECIMAL(10,2),
    surge_multiplier DECIMAL(3,2) DEFAULT 1.00,
    surge_reason TEXT,
    currency VARCHAR(3) DEFAULT 'DZD' CHECK (currency = 'DZD'),
    
    -- Payment
    payment_method payment_method NOT NULL DEFAULT 'cash',
    payment_collected_at TIMESTAMPTZ,
    payment_disputed BOOLEAN DEFAULT FALSE,
    dispute_resolved_at TIMESTAMPTZ,
    
    -- Real-time Tracking
    driver_last_location GEOGRAPHY(POINT, 4326),
    driver_last_location_updated_at TIMESTAMPTZ,
    
    -- Metadata
    ride_type VARCHAR(20) DEFAULT 'standard' CHECK (ride_type IN ('standard', 'xl', 'moto', 'delivery')),
    notes TEXT,
    
    -- Constraints
    CONSTRAINT valid_fare CHECK (final_fare IS NULL OR final_fare >= 100), -- Min 100 DZD
    CONSTRAINT valid_status_transition CHECK (validate_status_transition(status, status_history))
);

-- Spatial Indexes
CREATE INDEX idx_rides_pickup_location ON rides USING GIST (pickup_location);
CREATE INDEX idx_rides_driver_last_location ON rides USING GIST (driver_last_location);
CREATE INDEX idx_rides_status_created ON rides (status, created_at DESC);
CREATE INDEX idx_rides_rider_date ON rides (rider_id, requested_at DESC);
CREATE INDEX idx_rides_driver_date ON rides (driver_id, driver_assigned_at DESC) WHERE driver_id IS NOT NULL;

-- ==================================================
-- TABLE: ride_locations - Location audit trail
-- ==================================================
CREATE TABLE ride_locations (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ride_id UUID NOT NULL REFERENCES rides(id) ON DELETE CASCADE,
    location GEOGRAPHY(POINT, 4326) NOT NULL,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    speed_kmh DECIMAL(5,2),
    heading SMALLINT CHECK (heading BETWEEN 0 AND 359),
    accuracy_meters DECIMAL(6,2)
);

CREATE INDEX idx_ride_locations_ride_time ON ride_locations (ride_id, recorded_at DESC);
CREATE INDEX idx_ride_locations_geo ON ride_locations USING GIST (location);

-- ==================================================
-- TABLE: ratings - Two-way feedback system
-- ==================================================
CREATE TABLE ratings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    ride_id UUID NOT NULL REFERENCES rides(id) ON DELETE CASCADE,
    rated_by UUID NOT NULL REFERENCES users(id),
    rated_user UUID NOT NULL REFERENCES users(id),
    
    rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT CHECK (length(comment) <= 500),
    
    -- Tag-based feedback
    positive_tags TEXT[], -- ['clean_car', 'professional', 'on_time']
    negative_tags TEXT[], -- ['late', 'rude', 'dangerous_driving']
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    
    CONSTRAINT unique_ride_rating UNIQUE (ride_id, rated_by, rated_user)
);

CREATE INDEX idx_ratings_user ON ratings (rated_user, created_at DESC);
CREATE INDEX idx_ratings_ride ON ratings (ride_id);

-- ==================================================
-- TABLE: payments - Audit trail for all transactions
-- ==================================================
CREATE TABLE payments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    ride_id UUID REFERENCES rides(id),
    user_id UUID NOT NULL REFERENCES users(id),
    
    amount DECIMAL(10,2) NOT NULL,
    currency VARCHAR(3) DEFAULT 'DZD',
    payment_method payment_method NOT NULL,
    
    -- Status
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'failed', 'disputed', 'refunded')),
    completed_at TIMESTAMPTZ,
    failure_reason TEXT,
    
    -- References
    baridi_mob_transaction_id VARCHAR(100),
    wallet_transaction_id UUID,
    
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_payments_user_date ON payments (user_id, created_at DESC);
CREATE INDEX idx_payments_status ON payments (status) WHERE status = 'pending';

-- ==================================================
-- TABLE: driver_sessions - Real-time availability
-- ==================================================
CREATE TABLE driver_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    driver_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    socket_id VARCHAR(255) UNIQUE,
    is_online BOOLEAN DEFAULT FALSE,
    is_available BOOLEAN DEFAULT TRUE,
    
    -- Location (updated every 5 seconds)
    current_location GEOGRAPHY(POINT, 4326),
    last_location_update TIMESTAMPTZ,
    location_accuracy_meters DECIMAL(6,2),
    
    -- Session metadata
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ended_at TIMESTAMPTZ,
    ended_reason TEXT,
    
    -- Battery & App State
    device_battery_level SMALLINT CHECK (device_battery_level BETWEEN 0 AND 100),
    app_version VARCHAR(20),
    os_version VARCHAR(20),
    
    -- Constraints
    CONSTRAINT unique_active_session UNIQUE (driver_id, ended_at) WHERE ended_at IS NULL
);

CREATE INDEX idx_driver_sessions_online ON driver_sessions (driver_id, is_online, is_available) WHERE ended_at IS NULL;
CREATE INDEX idx_driver_sessions_location ON driver_sessions USING GIST (current_location) WHERE is_online = TRUE AND is_available = TRUE;

-- =============================================
-- SEED DATA - Algerian Wilayas
-- =============================================
CREATE TABLE algerian_wilayas (
    code CHAR(2) PRIMARY KEY,
    name_ar VARCHAR(100),
    name_fr VARCHAR(100),
    name_en VARCHAR(100),
    lat DECIMAL(9,6),
    lng DECIMAL(9,6)
);

INSERT INTO algerian_wilayas VALUES
('16', 'الجزائر', 'Alger', 'Algiers', 36.7372, 3.0870),
('31', 'وهران', 'Oran', 'Oran', 35.6987, -0.6342),
('25', 'قسنطينة', 'Constantine', 'Constantine', 36.3570, 6.6077);
A.1.2 Authentication Service - Complete API Specification
File: /services/auth.service.js
Protocol: REST + Socket.IO for session management
JavaScript
Copy
/**
 * @fileoverview Authentication & Authorization Service
 * Handles OTP, JWT, device fingerprinting, rate limiting
 */

const crypto = require('crypto');
const Redis = require('ioredis');
const { Pool } = require('pg');
const jwt = require('jsonwebtoken');
const { Vonage } = require('@vonage/server-sdk');
const bcrypt = require('bcrypt');

class AuthService {
    constructor() {
        this.redis = new Redis({
            host: process.env.REDIS_HOST,
            port: process.env.REDIS_PORT,
            password: process.env.REDIS_PASSWORD,
            db: 0,
            retryStrategy: (times) => Math.min(times * 50, 2000),
            enableOfflineQueue: false
        });
        
        this.db = new Pool({
            connectionString: process.env.DATABASE_URL,
            max: 20,
            idleTimeoutMillis: 30000,
            connectionTimeoutMillis: 2000
        });
        
        this.vonage = new Vonage({
            apiKey: process.env.VONAGE_API_KEY,
            apiSecret: process.env.VONAGE_SECRET
        });
        
        // Rate limiting config
        this.RATE_LIMITS = {
            otp_request: { windowMs: 60000, max: 3 }, // 3 OTPs per minute
            otp_verify: { windowMs: 900000, max: 5 }, // 5 attempts per 15min
            login: { windowMs: 900000, max: 10 }
        };
    }

    /**
     * Generate cryptographically secure 6-digit OTP
     * @returns {string} 6-digit code
     */
    generateOTP() {
        const bytes = crypto.randomBytes(3);
        const otp = parseInt(bytes.toString('hex'), 16) % 1000000;
        return otp.toString().padStart(6, '0');
    }

    /**
     * Hash phone number for privacy
     * @param {string} phone
     * @returns {string} SHA-256 hash
     */
    hashPhone(phone) {
        return crypto.createHash('sha256').update(phone).digest('hex');
    }

    /**
     * REQUEST OTP - POST /api/v1/auth/request-otp
     * @param {Object} req - { phone_number: "0551234567", device_fingerprint: {} }
     * @returns {Object} - { success: true, request_id: "uuid", expires_in: 600 }
     */
    async requestOTP(req) {
        const { phone_number, device_fingerprint = {} } = req;
        
        // Validation
        if (!phone_number || !/^0[5-7][0-9]{8}$/.test(phone_number)) {
            return { error: 'INVALID_PHONE_FORMAT', message: 'Phone must match 0[5-7]XXXXXXXX' };
        }

        // Rate limiting check
        const rateKey = `rate:otp:${this.hashPhone(phone_number)}`;
        const attempts = await this.redis.incr(rateKey);
        if (attempts === 1) await this.redis.expire(rateKey, this.RATE_LIMITS.otp_request.windowMs / 1000);
        if (attempts > this.RATE_LIMITS.otp_request.max) {
            return { error: 'RATE_LIMITED', retry_after: await this.redis.ttl(rateKey) };
        }

        // Check user lock
        const lockKey = `otp:lock:${phone_number}`;
        const lockUntil = await this.redis.get(lockKey);
        if (lockUntil && Date.now() < parseInt(lockUntil)) {
            return { error: 'ACCOUNT_LOCKED', retry_after: Math.ceil((parseInt(lockUntil) - Date.now()) / 1000) };
        }

        // Generate OTP
        const otp = this.generateOTP();
        const requestId = crypto.randomUUID();
        
        // Store OTP in Redis with TTL
        await this.redis.setex(
            `otp:${requestId}`,
            600, // 10 minutes
            JSON.stringify({
                otp: crypto.createHash('sha256').update(otp).digest('hex'),
                phone_number,
                attempts: 0,
                created_at: Date.now()
            })
        );

        // Send via SMS
        try {
            const smsResult = await this.vonage.sms.send({
                to: `213${phone_number.substring(1)}`,
                from: process.env.SMS_SENDER_NAME || 'UberDZ',
                text: `Votre code de vérification Uber Algeria: ${otp}. Valide pour 10 minutes. Ne partagez jamais ce code.`
            });

            if (smsResult.messages[0].status !== '0') {
                throw new Error(`SMS failed: ${smsResult.messages[0]['error-text']}`);
            }

            // Audit log
            await this.db.query(
                `INSERT INTO audit_logs (action, entity_type, entity_id, metadata) 
                 VALUES ('otp_sent', 'user', $1, $2)`,
                [phone_number, { request_id: requestId, sms_status: smsResult.messages[0].status }]
            );

        } catch (smsError) {
            console.error('SMS Gateway Error:', smsError);
            // Fallback: Mark for retry queue
            await this.redis.lpush('sms:retry_queue', JSON.stringify({
                phone_number, otp, request_id: requestId, retry_count: 0
            }));
        }

        return {
            success: true,
            request_id: requestId,
            expires_in: 600,
            message: 'OTP sent successfully'
        };
    }

    /**
     * VERIFY OTP & ISSUE JWT - POST /api/v1/auth/verify-otp
     * @param {Object} req - { request_id: "uuid", otp: "123456", device_fingerprint: {} }
     * @returns {Object} - { token: "jwt", refresh_token: "jwt", user: {} }
     */
    async verifyOTP(req) {
        const { request_id, otp, device_fingerprint = {} } = req;
        
        // Validation
        if (!request_id || !otp || !/^\d{6}$/.test(otp)) {
            return { error: 'INVALID_INPUT' };
        }

        // Retrieve OTP data
        const otpDataRaw = await this.redis.get(`otp:${request_id}`);
        if (!otpDataRaw) {
            return { error: 'EXPIRED_OR_INVALID' };
        }

        const otpData = JSON.parse(otpDataRaw);
        const phoneHash = this.hashPhone(otpData.phone_number);
        
        // Increment attempts
        otpData.attempts++;
        await this.redis.setex(`otp:${request_id}`, this.redis.ttl(`otp:${request_id}`), JSON.stringify(otpData));

        // Check max attempts
        if (otpData.attempts > this.RATE_LIMITS.otp_verify.max) {
            // Lock account for 30 minutes
            await this.redis.setex(`otp:lock:${otpData.phone_number}`, 1800, Date.now() + 1800000);
            await this.redis.del(`otp:${request_id}`);
            return { error: 'MAX_ATTEMPTS_EXCEEDED', lock_duration: 1800 };
        }

        // Verify OTP hash
        const providedHash = crypto.createHash('sha256').update(otp).digest('hex');
        if (providedHash !== otpData.otp) {
            return { error: 'INVALID_OTP', remaining_attempts: this.RATE_LIMITS.otp_verify.max - otpData.attempts };
        }

        // OTP verified - Find or create user
        let user = await this.findOrCreateUser(otpData.phone_number, device_fingerprint);
        
        // Issue tokens
        const tokenPair = this.generateTokenPair(user);
        
        // Clean up OTP
        await this.redis.del(`otp:${request_id}`);
        
        // Update last login
        await this.db.query(
            'UPDATE users SET last_login_at = NOW(), device_fingerprint = $1 WHERE id = $2',
            [device_fingerprint, user.id]
        );

        return {
            success: true,
            token: tokenPair.accessToken,
            refresh_token: tokenPair.refreshToken,
            token_type: 'Bearer',
            expires_in: 3600,
            user: this.sanitizeUser(user)
        };
    }

    /**
     * Find existing user or create new one
     */
    async findOrCreateUser(phone_number, device_fingerprint) {
        const result = await this.db.query(
            `SELECT * FROM users WHERE phone_number = $1`,
            [phone_number]
        );

        if (result.rows.length > 0) {
            return result.rows[0];
        }

        // Generate referral code
        const referralCode = crypto.randomBytes(4).toString('base64url');
        
        // Create new user
        const insertResult = await this.db.query(
            `INSERT INTO users (phone_number, role, referral_code, device_fingerprint)
             VALUES ($1, 'rider', $2, $3)
             RETURNING *`,
            [phone_number, referralCode, device_fingerprint]
        );

        return insertResult.rows[0];
    }

    /**
     * Generate JWT pair
     */
    generateTokenPair(user) {
        const accessToken = jwt.sign(
            {
                sub: user.id,
                phone: user.phone_number,
                role: user.role,
                verified: user.verification_status === 'approved'
            },
            process.env.JWT_SECRET,
            { expiresIn: '1h', issuer: 'uber-algeria', audience: 'user' }
        );

        const refreshToken = jwt.sign(
            {
                sub: user.id,
                token_type: 'refresh'
            },
            process.env.JWT_REFRESH_SECRET,
            { expiresIn: '30d', issuer: 'uber-algeria' }
        );

        // Store refresh token in Redis
        this.redis.setex(`refresh:${user.id}`, 2592000, refreshToken);

        return { accessToken, refreshToken };
    }

    /**
     * REFRESH TOKEN - POST /api/v1/auth/refresh
     * @param {Object} req - { refresh_token: "jwt" }
     */
    async refreshToken(req) {
        const { refresh_token } = req;
        
        try {
            const decoded = jwt.verify(refresh_token, process.env.JWT_REFRESH_SECRET);
            const storedToken = await this.redis.get(`refresh:${decoded.sub}`);
            
            if (storedToken !== refresh_token) {
                throw new Error('Token mismatch');
            }

            const userResult = await this.db.query('SELECT * FROM users WHERE id = $1', [decoded.sub]);
            if (!userResult.rows.length) throw new Error('User not found');

            const tokenPair = this.generateTokenPair(userResult.rows[0]);
            
            return {
                success: true,
                token: tokenPair.accessToken,
                expires_in: 3600
            };
        } catch (error) {
            return { error: 'INVALID_REFRESH_TOKEN' };
        }
    }

    /**
     * Logout - DELETE /api/v1/auth/session
     */
    async logout(userId, token) {
        // Blacklist current token
        const decoded = jwt.decode(token);
        await this.redis.setex(`blacklist:${token}`, decoded.exp - Math.floor(Date.now() / 1000), '1');
        
        // Remove refresh token
        await this.redis.del(`refresh:${userId}`);
        
        return { success: true };
    }

    sanitizeUser(user) {
        const sanitized = { ...user };
        delete sanitized.password_hash;
        delete sanitized.otp_secret;
        delete sanitized.device_fingerprint;
        delete sanitized.national_id_hash;
        return sanitized;
    }
}

module.exports = AuthService;
A.1.3 API Routes Configuration
File: /api/routes/auth.routes.js
JavaScript
Copy
const express = require('express');
const rateLimit = require('express-rate-limit');
const AuthService = require('../services/auth.service');

const router = express.Router();
const authService = new AuthService();

// Rate limiters
const otpLimiter = rateLimit({
    store: new RedisStore({ client: authService.redis }),
    windowMs: 60 * 1000,
    max: 3,
    message: { error: 'TOO_MANY_REQUESTS', retry_after: 60 }
});

const verifyLimiter = rateLimit({
    store: new RedisStore({ client: authService.redis }),
    windowMs: 15 * 60 * 1000,
    max: 15,
    message: { error: 'TOO_MANY_VERIFY_ATTEMPTS' }
});

// POST /api/v1/auth/request-otp
router.post('/request-otp', otpLimiter, async (req, res) => {
    try {
        const result = await authService.requestOTP(req.body);
        if (result.error) {
            return res.status(400).json(result);
        }
        res.json(result);
    } catch (error) {
        console.error('OTP Request Error:', error);
        res.status(500).json({ error: 'INTERNAL_ERROR' });
    }
});

// POST /api/v1/auth/verify-otp
router.post('/verify-otp', verifyLimiter, async (req, res) => {
    try {
        const result = await authService.verifyOTP(req.body);
        if (result.error) {
            const status = result.error === 'MAX_ATTEMPTS_EXCEEDED' ? 429 : 400;
            return res.status(status).json(result);
        }
        res.json(result);
    } catch (error) {
        console.error('OTP Verify Error:', error);
        res.status(500).json({ error: 'INTERNAL_ERROR' });
    }
});

// POST /api/v1/auth/refresh
router.post('/refresh', async (req, res) => {
    const result = await authService.refreshToken(req.body);
    if (result.error) return res.status(401).json(result);
    res.json(result);
});

// Authentication middleware
const authenticate = async (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'MISSING_TOKEN' });
    }

    const token = authHeader.substring(7);
    
    // Check blacklist
    const isBlacklisted = await authService.redis.get(`blacklist:${token}`);
    if (isBlacklisted) {
        return res.status(401).json({ error: 'TOKEN_REVOKED' });
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.user = decoded;
        
        // Fetch full user from DB
        const userResult = await authService.db.query('SELECT * FROM users WHERE id = $1', [decoded.sub]);
        req.userFull = userResult.rows[0];
        
        next();
    } catch (error) {
        res.status(401).json({ error: 'INVALID_TOKEN' });
    }
};

module.exports = { router, authenticate };
A.2 DOCUMENT UPLOAD & VERIFICATION PIPELINE
A.2.1 Document Upload API
File: /api/routes/documents.routes.js
JavaScript
Copy
const express = require('express');
const multer = require('multer');
const { MinioClient } = require('minio');
const { authenticate } = require('./auth.routes');
const { Pool } = require('pg');

const router = express.Router();

// MinIO Configuration
const minioClient = new MinioClient({
    endPoint: process.env.MINIO_ENDPOINT,
    port: parseInt(process.env.MINIO_PORT),
    useSSL: true,
    accessKey: process.env.MINIO_ACCESS_KEY,
    secretKey: process.env.MINIO_SECRET_KEY
});

// Bucket policy
const ensureBucketExists = async () => {
    const bucketName = process.env.MINIO_BUCKET || 'uber-algeria-documents';
    const exists = await minioClient.bucketExists(bucketName);
    if (!exists) {
        await minioClient.makeBucket(bucketName, 'us-east-1');
        await minioClient.setBucketPolicy(bucketName, JSON.stringify({
            Version: '2012-10-17',
            Statement: [{
                Effect: 'Deny',
                Principal: '*',
                Action: 's3:GetObject',
                Resource: `arn:aws:s3:::${bucketName}/*`,
                Condition: {
                    StringNotEquals: {
                        's3:ExistingObjectTag/public': 'true'
                    }
                }
            }]
        }));
    }
    return bucketName;
};

// Multer configuration
const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 5 * 1024 * 1024, // 5MB
        files: 1
    },
    fileFilter: (req, file, cb) => {
        const allowedMimes = ['image/jpeg', 'image/png', 'application/pdf'];
        if (!allowedMimes.includes(file.mimetype)) {
            return cb(new Error('INVALID_MIME_TYPE'), false);
        }
        cb(null, true);
    }
}).single('document');

const db = new Pool({ connectionString: process.env.DATABASE_URL });

// POST /api/v1/documents/upload
router.post('/upload', authenticate, async (req, res) => {
    upload(req, res, async (err) => {
        if (err) {
            return res.status(400).json({ error: err.message });
        }

        const { document_type } = req.body;
        const allowedTypes = ['national_id_front', 'national_id_back', 'driver_license_front', 'driver_license_back', 'vehicle_registration', 'profile_picture'];
        
        if (!allowedTypes.includes(document_type)) {
            return res.status(400).json({ error: 'INVALID_DOCUMENT_TYPE' });
        }

        // Role-based validation
        if (req.userFull.role === 'rider' && !['profile_picture'].includes(document_type)) {
            return res.status(403).json({ error: 'INSUFFICIENT_PERMISSIONS' });
        }

        try {
            const bucketName = await ensureBucketExists();
            const file = req.file;
            
            // Generate unique filename
            const fileExt = file.originalname.split('.').pop();
            const fileHash = crypto.createHash('sha256').update(file.buffer).digest('hex');
            const filename = `${req.user.sub}/${document_type}/${Date.now()}_${crypto.randomUUID()}.${fileExt}`;
            
            // Upload to MinIO
            await minioClient.putObject(bucketName, filename, file.buffer, file.buffer.length, {
                'Content-Type': file.mimetype,
                'X-Amz-Tagging': 'public=false'
            });

            const documentUrl = `https://${process.env.MINIO_ENDPOINT}/${bucketName}/${filename}`;

            // Store in PostgreSQL
            const result = await db.query(
                `INSERT INTO documents (user_id, document_type, document_url, file_size_bytes, file_hash, mime_type)
                 VALUES ($1, $2, $3, $4, $5, $6)
                 RETURNING id, document_url, verification_status`,
                [req.user.sub, document_type, documentUrl, file.size, fileHash, file.mimetype]
            );

            // Trigger verification workflow
            await this.redis.lpush('verification:queue', JSON.stringify({
                document_id: result.rows[0].id,
                user_id: req.user.sub,
                document_type
            }));

            res.json({
                success: true,
                document_id: result.rows[0].id,
                document_url: documentUrl,
                verification_status: 'pending'
            });

        } catch (error) {
            console.error('Document Upload Error:', error);
            res.status(500).json({ error: 'UPLOAD_FAILED' });
        }
    });
});

// GET /api/v1/documents/status
router.get('/status', authenticate, async (req, res) => {
    try {
        const result = await db.query(
            `SELECT id, document_type, verification_status, uploaded_at, rejection_reason 
             FROM documents WHERE user_id = $1 ORDER BY uploaded_at DESC`,
            [req.user.sub]
        );
        
        res.json({
            success: true,
            documents: result.rows
        });
    } catch (error) {
        res.status(500).json({ error: 'FETCH_FAILED' });
    }
});

module.exports = router;
A.2.2 Document Verification Queue Worker
File: /workers/document.verifier.js
JavaScript
Copy
const { Pool } = require('pg');
const Redis = require('ioredis');
const { createWorker } = require('tesseract.js');
const fs = require('fs').promises;
const path = require('path');

class DocumentVerificationWorker {
    constructor() {
        this.db = new Pool({ connectionString: process.env.DATABASE_URL });
        this.redis = new Redis(process.env.REDIS_URL);
        this.minio = new MinioClient({/* config */});
        
        // OCR worker pool
        this.ocrWorker = null;
        
        // Document validation rules
        this.validationRules = {
            national_id_front: {
                requiredFields: ['NIN', 'full_name', 'birth_date'],
                minResolution: [600, 400]
            },
            driver_license_front: {
                requiredFields: ['license_number', 'issue_date', 'expiry_date'],
                dateValidation: {
                    expiry_min_days: 30
                }
            },
            vehicle_registration: {
                requiredFields: ['registration_number', 'vin', 'plate_number'],
                platePattern: /^[0-9]{5,6}/
            }
        };
    }

    async start() {
        console.log('Document Verification Worker started');
        this.ocrWorker = await createWorker('fra'); // French language support
        
        while (true) {
            try {
                const jobData = await this.redis.blpop('verification:queue', 0);
                const job = JSON.parse(jobData[1]);
                
                await this.processDocument(job);
            } catch (error) {
                console.error('Worker Error:', error);
                await this.reportError('worker_crash', error);
            }
        }
    }

    async processDocument({ document_id, user_id, document_type }) {
        console.log(`Processing document: ${document_id}`);
        
        try {
            // Fetch document from DB
            const docResult = await this.db.query(
                'SELECT * FROM documents WHERE id = $1 AND verification_status = $2',
                [document_id, 'pending']
            );
            
            if (!docResult.rows.length) {
                console.warn(`Document ${document_id} not found or already processed`);
                return;
            }

            const document = docResult.rows[0];
            
            // Download from MinIO
            const tempPath = await this.downloadDocument(document.document_url);
            
            // EXTRACT METADATA
            const metadata = await this.extractMetadata(tempPath, document.mime_type);
            
            // OCR ANALYSIS (if applicable)
            let extractedData = {};
            if (document.mime_type !== 'application/pdf') {
                extractedData = await this.performOCR(tempPath, document_type);
            }
            
            // VALIDATE CONTENT
            const validationResult = await this.validateDocument(document_type, extractedData, metadata);
            
            if (validationResult.isValid) {
                // APPROVE
                await this.db.query(
                    `UPDATE documents 
                     SET verification_status = 'approved', 
                         verified_at = NOW(),
                         metadata = $1
                     WHERE id = $2`,
                    [JSON.stringify({ ...metadata, ...extractedData }), document_id]
                );
                
                // Clear Redis cache
                await this.redis.del(`docs:pending:${user_id}`);
                
                // Check if all required docs are approved
                await this.checkVerificationComplete(user_id);
                
            } else {
                // REJECT with reason
                await this.db.query(
                    `UPDATE documents 
                     SET verification_status = 'rejected',
                         rejection_reason = $1,
                         metadata = $2
                     WHERE id = $3`,
                    [validationResult.reason, JSON.stringify(validationResult.details), document_id]
                );
            }

            // Cleanup
            await fs.unlink(tempPath);

        } catch (error) {
            console.error(`Document verification failed for ${document_id}:`, error);
            await this.reportError('verification_failed', { document_id, error: error.message });
            
            // Mark as error state
            await this.db.query(
                `UPDATE documents SET verification_status = 'error' WHERE id = $1`,
                [document_id]
            );
        }
    }

    async extractMetadata(filePath, mimeType) {
        const image = await Jimp.read(filePath);
        
        return {
            width: image.bitmap.width,
            height: image.bitmap.height,
            size_kb: (await fs.stat(filePath)).size / 1024,
            color_depth: image.bitmap.depth,
            has_exif: image._exif !== null,
            exif_data: image._exif
        };
    }

    async performOCR(filePath, documentType) {
        const result = await this.ocrWorker.recognize(filePath);
        
        const text = result.data.text.toLowerCase();
        const extracted = {};
        
        // Document-specific parsing
        if (documentType.includes('national_id')) {
            // Extract NIN (19 digits)
            const ninMatch = text.match(/\b\d{19}\b/);
            if (ninMatch) extracted.NIN = ninMatch[0];
            
            // Extract name patterns
            const nameMatch = text.match(/nom[\s:]+([a-z\s]+)/i);
            if (nameMatch) extracted.full_name = nameMatch[1].trim();
        }
        
        return extracted;
    }

    async validateDocument(documentType, extractedData, metadata) {
        const rules = this.validationRules[documentType];
        if (!rules) return { isValid: true }; // No rules defined
        
        // Check resolution
        if (rules.minResolution) {
            const [minW, minH] = rules.minResolution;
            if (metadata.width < minW || metadata.height < minH) {
                return { isValid: false, reason: 'LOW_RESOLUTION', details: { metadata } };
            }
        }
        
        // Check required fields
        if (rules.requiredFields) {
            for (const field of rules.requiredFields) {
                if (!extractedData[field]) {
                    return { isValid: false, reason: `MISSING_FIELD_${field}`, details: { extractedData } };
                }
            }
        }
        
        // Date validation
        if (rules.dateValidation) {
            const expiryDate = new Date(extractedData.expiry_date);
            const minExpiry = new Date();
            minExpiry.setDate(minExpiry.getDate() + rules.dateValidation.expiry_min_days);
            
            if (expiryDate < minExpiry) {
                return { isValid: false, reason: 'EXPIRING_SOON', details: { expiry_date: extractedData.expiry_date } };
            }
        }
        
        return { isValid: true };
    }

    async checkVerificationComplete(userId) {
        const requiredDocs = {
            rider: ['profile_picture'],
            driver: ['national_id_front', 'national_id_back', 'driver_license_front', 'driver_license_back', 'vehicle_registration', 'profile_picture']
        };
        
        const userResult = await this.db.query(
            'SELECT role FROM users WHERE id = $1',
            [userId]
        );
        
        const role = userResult.rows[0].role;
        const required = requiredDocs[role];
        
        // Count approved docs
        const approvedResult = await this.db.query(
            `SELECT document_type FROM documents 
             WHERE user_id = $1 AND verification_status = 'approved'`,
            [userId]
        );
        
        const approvedTypes = approvedResult.rows.map(r => r.document_type);
        const allApproved = required.every(doc => approvedTypes.includes(doc));
        
        if (allApproved) {
            await this.db.query(
                `UPDATE users SET verification_status = 'approved', updated_at = NOW() WHERE id = $1`,
                [userId]
            );
            
            // Send notification
            await this.redis.publish('notifications', JSON.stringify({
                user_id: userId,
                type: 'verification_approved',
                message: 'Votre compte a été vérifié avec succès!'
            }));
        }
    }

    async reportError(errorType, details) {
        await this.db.query(
            `INSERT INTO error_logs (error_type, details, created_at)
             VALUES ($1, $2, NOW())`,
            [errorType, JSON.stringify(details)]
        );
    }
}

// Worker entry point
if (require.main === module) {
    const worker = new DocumentVerificationWorker();
    worker.start().catch(console.error);
}

module.exports = DocumentVerificationWorker;
A.3 RIDE REQUEST & MATCHING ENGINE
A.3.1 Redis Geo-Spatial Service (Production-Grade)
File: /services/location.service.js
JavaScript
Copy
const Redis = require('ioredis');
const EventEmitter = require('events');

class LocationService extends EventEmitter {
    constructor() {
        super();
        
        // Primary Redis for Geo operations
        this.redis = new Redis({
            host: process.env.REDIS_HOST,
            port: process.env.REDIS_PORT,
            password: process.env.REDIS_PASSWORD,
            db: 1, // Dedicated DB for geo data
            enableReadyCheck: true,
            maxRetriesPerRequest: 3,
            retryStrategy: (times) => {
                const delay = Math.min(times * 50, 2000);
                return delay;
            },
            reconnectOnError: (err) => {
                const targetError = 'READONLY';
                if (err.message.includes(targetError)) {
                    return true;
                }
            }
        });

        // Pub/Sub Redis instance
        this.redisPub = new Redis({
            host: process.env.REDIS_HOST,
            port: process.env.REDIS_PORT,
            password: process.env.REDIS_PASSWORD,
            db: 1
        });

        this.redisSub = new Redis({
            host: process.env.REDIS_HOST,
            port: process.env.REDIS_PORT,
            password: process.env.REDIS_PASSWORD,
            db: 1
        });

        this.redisSub.subscribe('driver:location:updates');
        this.redisSub.on('message', (channel, message) => {
            const data = JSON.parse(message);
            this.emit('location_update', data);
        });

        // Configuration
        this.GEO_KEY_ONLINE_DRIVERS = 'geo:online_drivers';
        this.GEO_KEY_HOTSPOTS = 'geo:demand_hotspots';
        this.DRIVER_TTL_SECONDS = 120; // Mark offline after 2 min no update
        this.LOCATION_THROTTLE_MS = {
            driver: 5000, // 5 seconds
            rider: 10000 // 10 seconds
        };
    }

    /**
     * Update driver location with precision
     * @param {string} driverId
     * @param {number} lat - Latitude (-90 to 90)
     * @param {number} lng - Longitude (-180 to 180)
     * @param {Object} metadata - { accuracy, heading, speed, battery }
     * @returns {Promise<boolean>}
     */
    async updateDriverLocation(driverId, lat, lng, metadata = {}) {
        // Validate coordinates
        if (!this.isValidCoordinate(lat, lng)) {
            throw new Error(`Invalid coordinates: ${lat}, ${lng}`);
        }

        // Atomic pipeline
        const pipeline = this.redis.pipeline();
        
        // Add to geo index
        pipeline.geoadd(this.GEO_KEY_ONLINE_DRIVERS, lng, lat, driverId);
        
        // Store detailed location in hash
        const locationKey = `driver:location:${driverId}`;
        pipeline.hset(locationKey, {
            lat: lat.toFixed(6),
            lng: lng.toFixed(6),
            updated_at: Date.now(),
            accuracy: metadata.accuracy || 0,
            heading: metadata.heading || 0,
            speed: metadata.speed || 0,
            battery: metadata.battery || 100
        });
        
        // Set expiry
        pipeline.expire(locationKey, this.DRIVER_TTL_SECONDS);
        
        // Update availability status
        if (metadata.is_available !== undefined) {
            pipeline.hset(locationKey, 'is_available', metadata.is_available ? '1' : '0');
        }

        // Execute pipeline
        const results = await pipeline.exec();
        
        // Broadcast to subscribers
        this.redisPub.publish('driver:location:updates', JSON.stringify({
            driver_id: driverId,
            lat,
            lng,
            metadata,
            timestamp: Date.now()
        }));

        return results.every(r => r[1] === 'OK' || typeof r[1] === 'number');
    }

    /**
     * Find nearby available drivers with complex filtering
     * @param {number} lat
     * @param {number} lng
     * @param {Object} options
     * @returns {Promise<Array<DriverLocation>>}
     */
    async findNearbyDrivers(lat, lng, options = {}) {
        const {
            radiusKm = 5,
            limit = 20,
            minRating = 4.0,
            vehicleTypes = null,
            excludeDriverIds = []
        } = options;

        // Step 1: Geo radius search
        const nearby = await this.redis.georadius(
            this.GEO_KEY_ONLINE_DRIVERS,
            lng, lat,
            radiusKm, 'km',
            'WITHCOORD', 'WITHDIST',
            'COUNT', limit * 2, // Get more to filter
            'ASC'
        );

        // Step 2: Filter and enrich
        const filtered = await Promise.all(
            nearby
                .filter(driver => !excludeDriverIds.includes(driver[0]))
                .map(async (driver) => {
                    const [driverId, rawLocation, distance] = driver;
                    const locationKey = `driver:location:${driverId}`;
                    
                    // Fetch full location data and driver profile
                    const [locationData, driverProfile] = await Promise.all([
                        this.redis.hgetall(locationKey),
                        this.db.query(`
                            SELECT dp.*, u.average_rating, u.is_active 
                            FROM driver_profiles dp
                            JOIN users u ON dp.user_id = u.id
                            WHERE dp.user_id = $1
                        `, [driverId])
                    ]);

                    if (!locationData.is_available || locationData.is_available === '0') {
                        return null;
                    }

                    const profile = driverProfile.rows[0];
                    if (!profile || !profile.is_active) return null;
                    if (profile.average_rating < minRating) return null;
                    if (vehicleTypes && !vehicleTypes.includes(profile.vehicle_type)) return null;

                    return {
                        driver_id: driverId,
                        location: {
                            lat: parseFloat(locationData.lat),
                            lng: parseFloat(locationData.lng)
                        },
                        distance_km: parseFloat(distance),
                        accuracy: parseFloat(locationData.accuracy) || 0,
                        battery: parseInt(locationData.battery) || 100,
                        rating: parseFloat(profile.average_rating),
                        vehicle_type: profile.vehicle_type,
                        vehicle_make: profile.vehicle_make,
                        vehicle_model: profile.vehicle_model,
                        vehicle_color: profile.vehicle_color,
                        estimated_arrival_min: this.calculateETA(distance, parseFloat(locationData.speed))
                    };
                })
        );

        return filtered
            .filter(d => d !== null)
            .sort((a, b) => a.distance_km - b.distance_km)
            .slice(0, limit);
    }

    /**
     * Calculate estimated time of arrival
     */
    calculateETA(distanceKm, speedKmh) {
        if (!speedKmh || speedKmh < 5) speedKmh = 30; // Default 30 km/h if stationary
        
        const baseTime = (distanceKm / speedKmh) * 60; // minutes
        
        // Add traffic buffer (30% for city)
        const eta = baseTime * 1.3;
        
        return Math.max(1, Math.ceil(eta));
    }

    /**
     * Get demand hotspots for driver repositioning
     */
    async getDemandHotspots(cityCode, timeBucket) {
        const key = `${this.GEO_KEY_HOTSPOTS}:${cityCode}:${timeBucket}`;
        const hotspots = await this.redis.georadius(
            key, 0, 0, 20000, 'km', // Get all within 20k km (effectively all)
            'WITHCOORD',
            'COUNT', 50
        );

        return hotspots.map(([locationId, [lng, lat]]) => ({
            location_id: locationId,
            lat: parseFloat(lat),
            lng: parseFloat(lng),
            demand_score: parseInt(locationId.split('_')[1])
        }));
    }

    isValidCoordinate(lat, lng) {
        return lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
    }

    /**
     * Remove offline drivers periodically
     */
    async cleanupOfflineDrivers() {
        const activeDrivers = await this.redis.zrange(this.GEO_KEY_ONLINE_DRIVERS, 0, -1);
        
        for (const driverId of activeDrivers) {
            const locationKey = `driver:location:${driverId}`;
            const ttl = await this.redis.ttl(locationKey);
            
            if (ttl === -2) { // Key doesn't exist (expired)
                await this.redis.zrem(this.GEO_KEY_ONLINE_DRIVERS, driverId);
                console.log(`Removed offline driver: ${driverId}`);
            }
        }
    }
}

// Start cleanup interval
const service = new LocationService();
setInterval(() => service.cleanupOfflineDrivers(), 60000); // Every minute

module.exports = LocationService;
A.3.2 Dispatch Engine - Core Matching Algorithm
File: /services/dispatch.engine.js
JavaScript
Copy
const EventEmitter = require('events');
const { Database } = require('pg');
const Redis = require('ioredis');

class DispatchEngine extends EventEmitter {
    constructor() {
        super();
        
        this.db = new Pool({ connectionString: process.env.DATABASE_URL });
        this.redis = new Redis(process.env.REDIS_URL);
        this.locationService = new LocationService();
        
        // Configuration
        this.MATCHING_CONFIG = {
            maxSearchRadiusKm: 10,
            maxWaitTimeMs: 45000,
            driverResponseTimeoutMs: 30000,
            maxConcurrentBids: 3,
            
            // Scoring weights
            weights: {
                proximity: 0.50,
                rating: 0.20,
                acceptanceRate: 0.15,
                completionRate: 0.10,
                etaAccuracy: 0.05
            },
            
            // Penalties
            penalties: {
                recentCancellation: 15,
                lowBattery: 10,
                highLoad: 8
            }
        };
    }

    /**
     * PROCESS RIDE REQUEST - Entry point
     * @param {Object} rideRequest
     * @returns {Promise<string>} rideId
     */
    async processRideRequest(rideRequest) {
        const {
            riderId,
            pickupLat,
            pickupLng,
            dropoffLat,
            dropoffLng,
            pickupAddress,
            dropoffAddress,
            rideType = 'standard',
            riderMaxBid,
            paymentMethod = 'cash'
        } = rideRequest;

        // 1. VALIDATE
        await this.validateRideRequest(rideRequest);
        
        // 2. CREATE RIDE RECORD
        const rideResult = await this.db.query(
            `INSERT INTO rides (
                rider_id, pickup_location, dropoff_location, 
                pickup_address, dropoff_address, ride_type,
                rider_max_bid, payment_method, status
            ) VALUES ($1, ST_MakePoint($2, $3)::geography, ST_MakePoint($4, $5)::geography, $6, $7, $8, $9, $10, $11)
            RETURNING id`,
            [riderId, pickupLng, pickupLat, dropoffLng, dropoffLat, pickupAddress, dropoffAddress, rideType, riderMaxBid, paymentMethod, 'searching']
        );
        
        const rideId = rideResult.rows[0].id;
        
        // 3. START MATCHING WORKFLOW
        this.startMatchingWorkflow(rideId, rideRequest);
        
        return rideId;
    }

    /**
     * Main matching workflow
     */
    async startMatchingWorkflow(rideId, rideRequest) {
        const startTime = Date.now();
        let matchedDriver = null;
        
        // Try bid-based first if rider specified max bid
        if (rideRequest.riderMaxBid) {
            matchedDriver = await this.executeBidAuction(rideId, rideRequest);
        } else {
            matchedDriver = await this.executeStandardMatching(rideId, rideRequest);
        }
        
        if (matchedDriver) {
            await this.assignDriver(rideId, matchedDriver.driver_id, matchedDriver.winning_bid);
            this.emit('driver_assigned', { rideId, driverId: matchedDriver.driver_id });
        } else {
            await this.handleMatchingFailure(rideId, 'NO_DRIVERS_AVAILABLE');
        }
    }

    /**
     * Execute bid-based auction (InDrive style)
     */
    async executeBidAuction(rideId, rideRequest) {
        const auctionStart = Date.now();
        const auctionEnd = auctionStart + 120000; // 2 minutes
        
        // Create auction in Redis
        await this.redis.setex(
            `auction:${rideId}`,
            130,
            JSON.stringify({
                ride_id: rideId,
                rider_max_bid: rideRequest.riderMaxBid,
                current_lowest_bid: rideRequest.riderMaxBid,
                bidding_drivers: [],
                auction_ends_at: auctionEnd,
                status: 'active'
            })
        );

        // Find initial candidate drivers
        const candidateDrivers = await this.locationService.findNearbyDrivers(
            rideRequest.pickupLat,
            rideRequest.pickupLng,
            { radiusKm: 5, limit: 50 }
        );

        // Notify candidates via Socket.IO
        candidateDrivers.forEach(driver => {
            this.emit('auction:invite', {
                driver_id: driver.driver_id,
                ride_id: rideId,
                pickup: { lat: rideRequest.pickupLat, lng: rideRequest.pickupLng },
                dropoff: { lat: rideRequest.dropoffLat, lng: rideRequest.dropoffLng },
                rider_max_bid: rideRequest.riderMaxBid,
                estimated_distance: driver.distance_km,
                auction_ends_at: auctionEnd
            });
        });

        // Wait for bids
        const winningBid = await this.collectBids(rideId, auctionEnd);
        
        if (winningBid) {
            return {
                driver_id: winningBid.driver_id,
                winning_bid: winningBid.bid_amount
            };
        }

        return null;
    }

    /**
     * Standard proximity-based matching
     */
    async executeStandardMatching(rideId, rideRequest) {
        const searchRadius = 5; // Start with 5km
        let drivers = [];
        
        for (let radius = 2; radius <= this.MATCHING_CONFIG.maxSearchRadiusKm; radius += 2) {
            drivers = await this.locationService.findNearbyDrivers(
                rideRequest.pickupLat,
                rideRequest.pickupLng,
                {
                    radiusKm: radius,
                    limit: 20,
                    vehicleTypes: rideRequest.preferredVehicleTypes
                }
            );
            
            if (drivers.length > 0) break;
        }
        
        if (!drivers.length) return null;
        
        // Score and rank drivers
        const scored = await Promise.all(
            drivers.map(driver => this.scoreDriver(driver, rideRequest))
        );
        
        // Sort by score descending
        scored.sort((a, b) => b.score - a.score);
        
        // Try top 3 drivers sequentially
        for (const driverScore of scored.slice(0, 3)) {
            const accepted = await this.sendDriverOffer(driverScore.driver_id, rideId, rideRequest);
            if (accepted) {
                return { driver_id: driverScore.driver_id, winning_bid: null };
            }
        }
        
        return null;
    }

    /**
     * Calculate driver score for matching
     */
    async scoreDriver(driver, rideRequest) {
        const { weights, penalties } = this.MATCHING_CONFIG;
        
        let score = 100;
        
        // 1. PROXIMITY (closer = higher)
        const proximityScore = (1 - (driver.distance_km / 10)) * 100;
        score += proximityScore * weights.proximity;
        
        // 2. RATING
        score += (driver.rating / 5) * 100 * weights.rating;
        
        // 3. COMPLETION RATE (fetch from DB)
        const statsResult = await this.db.query(
            `SELECT 
                COUNT(CASE WHEN status = 'completed' THEN 1 END)::float / NULLIF(COUNT(*), 0) as completion_rate,
                AVG(CASE WHEN status = 'driver_cancelled' THEN 1 ELSE 0 END) as cancellation_rate
             FROM rides 
             WHERE driver_id = $1 AND requested_at > NOW() - INTERVAL '7 days'`,
            [driver.driver_id]
        );
        
        const stats = statsResult.rows[0];
        score += (stats.completion_rate || 0) * 100 * weights.completionRate;
        
        // 4. ACCEPTANCE RATE (from Redis cache)
        const acceptanceKey = `stats:acceptance:${driver.driver_id}`;
        const acceptanceRate = await this.redis.get(acceptanceKey) || 0.85; // Default 85%
        score += acceptanceRate * 100 * weights.acceptanceRate;
        
        // PENALTIES
        if (driver.battery < 20) score -= penalties.lowBattery;
        if (stats.cancellation_rate > 0.05) score -= penalties.recentCancellation; // >5% cancellation rate
        
        return {
            driver_id: driver.driver_id,
            score,
            raw: driver,
            stats
        };
    }

    /**
     * Send ride offer to driver with timeout
     */
    async sendDriverOffer(driverId, rideId, rideRequest) {
        const offerKey = `offer:${rideId}:${driverId}`;
        const offerTimeout = 30000; // 30 seconds
        
        // Store offer in Redis
        await this.redis.setex(offerKey, offerTimeout / 1000, JSON.stringify({
            ride_id: rideId,
            pickup: { lat: rideRequest.pickupLat, lng: rideRequest.pickupLng },
            dropoff: { lat: rideRequest.dropoffLat, lng: rideRequest.dropoffLng },
            estimated_fare: rideRequest.estimatedFare,
            created_at: Date.now()
        }));
        
        // Emit via Socket.IO
        this.emit('driver:ride_offer', {
            driver_id: driverId,
            ride_id: rideId,
            offer_data: {
                pickup_address: rideRequest.pickupAddress,
                dropoff_address: rideRequest.dropoffAddress,
                estimated_fare: rideRequest.estimatedFare,
                distance: rideRequest.distance,
                eta_minutes: rideRequest.etaMinutes
            },
            timeout: offerTimeout
        });
        
        // Wait for response
        return new Promise((resolve) => {
            const timeout = setTimeout(() => {
                this.removeAllListeners(`offer_response:${rideId}:${driverId}`);
                resolve(false);
            }, offerTimeout);
            
            this.once(`offer_response:${rideId}:${driverId}`, (accepted) => {
                clearTimeout(timeout);
                resolve(accepted);
            });
        });
    }

    async assignDriver(rideId, driverId, winningBid = null) {
        // Update ride record
        await this.db.query(
            `UPDATE rides 
             SET driver_id = $1,
                 status = 'driver_assigned',
                 driver_assigned_at = NOW(),
                 winning_bid = $2,
                 status_history = status_history || jsonb_build_object('status', 'driver_assigned', 'changed_at', NOW()::text)
             WHERE id = $3`,
            [driverId, winningBid, rideId]
        );
        
        // Mark driver as unavailable
        await this.locationService.updateDriverLocation(driverId, null, null, { is_available: false });
        
        // Emit state change
        this.emit('ride_state_change', {
            ride_id: rideId,
            new_status: 'driver_assigned',
            driver_id: driverId,
            driver_location: await this.locationService.redis.hgetall(`driver:location:${driverId}`)
        });
    }

    async handleMatchingFailure(rideId, reason) {
        await this.db.query(
            `UPDATE rides SET status = 'system_cancelled', cancellation_reason = $1 WHERE id = $2`,
            [reason, rideId]
        );
        
        this.emit('matching_failed', { ride_id: rideId, reason });
    }

    async validateRideRequest(request) {
        const errors = [];
        
        if (!request.riderId) errors.push('MISSING_RIDER_ID');
        if (!request.pickupLat || !request.pickupLng) errors.push('MISSING_PICKUP');
        if (!request.dropoffLat || !request.dropoffLng) errors.push('MISSING_DROPOFF');
        
        // Check if rider has active rides
        const activeRides = await this.db.query(
            `SELECT id FROM rides 
             WHERE rider_id = $1 AND status NOT IN ('completed', 'rider_cancelled', 'driver_cancelled', 'system_cancelled')`,
            [request.riderId]
        );
        
        if (activeRides.rows.length > 0) {
            errors.push('RIDER_HAS_ACTIVE_RIDE');
        }
        
        if (errors.length) {
            throw new Error(`VALIDATION_FAILED:${errors.join(',')}`);
        }
    }
}

module.exports = DispatchEngine;
A.4 FLUTTER RIDER APP - LOCATION TRACKING
A.4.1 Location Service Manager
File: lib/services/location_manager.dart
dart
Copy
import 'package:geolocator/geolocator.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;
import 'dart:async';
import 'dart:developer' as developer;

class LocationManager {
  static final LocationManager _instance = LocationManager._internal();
  factory LocationManager() => _instance;
  
  LocationManager._internal() {
    _setupLocationStream();
  }

  // Configuration
  static const LocationSettings _locationSettings = LocationSettings(
    accuracy: LocationAccuracy.high,
    distanceFilter: 50, // Update every 50 meters
    timeLimit: Duration(seconds: 30),
  );

  static const int _riderThrottleMs = 10000; // 10 seconds
  static const int _driverThrottleMs = 5000; // 5 seconds

  // State
  final StreamController<Position> _positionController = StreamController<Position>.broadcast();
  Stream<Position> get positionStream => _positionController.stream;
  
  Position? _lastKnownPosition;
  Position? get lastKnownPosition => _lastKnownPosition;
  
  bool _isTracking = false;
  bool get isTracking => _isTracking;
  
  Timer? _throttleTimer;
  DateTime _lastUpdateSent = DateTime.fromMillisecondsSinceEpoch(0);
  
  // Dependencies
  final GeolocatorPlatform _geolocator = GeolocatorPlatform.instance;
  late io.Socket _socket;
  
  /**
   * Initialize location tracking
   * Must be called after authentication
   */
  Future<void> initialize({required io.Socket socket, required String userId, required String role}) async {
    _socket = socket;
    
    // Check permissions
    await _requestPermissions();
    
    // Configure position stream
    _setupPositionStream(role);
    
    // Send initial position
    final initialPosition = await _geolocator.getCurrentPosition(
      locationSettings: _locationSettings,
    );
    _updateLocation(initialPosition, role);
  }

  Future<void> _requestPermissions() async {
    // Android 12+ / iOS 13+ specific handling
    final androidVersion = await DeviceInfoPlugin().androidInfo;
    final isAndroid12Plus = androidVersion.version.sdkInt >= 31;
    
    if (isAndroid12Plus) {
      // Request precise and background permissions
      final statuses = await [
        Permission.locationWhenInUse,
        Permission.locationAlways,
      ].request();
      
      if (statuses[Permission.locationWhenInUse] != PermissionStatus.granted) {
        throw LocationPermissionException('Location permission denied');
      }
    } else {
      // Standard permission flow
      LocationPermission permission = await _geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await _geolocator.requestPermission();
      }
      
      if (permission == LocationPermission.deniedForever) {
        throw LocationPermissionException('Location permission permanently denied');
      }
    }
  }

  void _setupPositionStream(String role) {
    final throttleMs = role == 'driver' ? _driverThrottleMs : _riderThrottleMs;
    
    _geolocator.getPositionStream(locationSettings: _locationSettings).listen(
      (Position position) {
        _lastKnownPosition = position;
        _positionController.add(position);
        
        // Throttle updates based on role
        if (DateTime.now().difference(_lastUpdateSent).inMilliseconds >= throttleMs) {
          _updateLocation(position, role);
          _lastUpdateSent = DateTime.now();
        }
      },
      onError: (error) {
        developer.log('Location stream error: $error', error: error);
        _handleLocationError(error);
      },
    );
  }

  Future<void> _updateLocation(Position position, String role) async {
    if (!position.isMocked) { // Prevent fake GPS
      try {
        final locationData = {
          'user_id': _socket.id,
          'lat': position.latitude,
          'lng': position.longitude,
          'accuracy': position.accuracy,
          'heading': position.heading,
          'speed': position.speed,
          'timestamp': DateTime.now().toIso8601String(),
          'is_mock': position.isMocked,
          'battery_level': await _getBatteryLevel(),
        };

        _socket.emit('${role}:location_update', locationData);
        
        // Background sync for drivers
        if (role == 'driver') {
          await _syncToBackgroundService(locationData);
        }
      } catch (e) {
        developer.log('Location update failed: $e');
      }
    } else {
      _handleMockLocationDetected();
    }
  }

  Future<double?> _getBatteryLevel() async {
    try {
      final battery = Battery();
      return await battery.batteryLevel;
    } catch (e) {
      return null;
    }
  }

  Future<void> _syncToBackgroundService(Map<String, dynamic> data) async {
    // Use WorkManager for background sync on Android
    if (Platform.isAndroid) {
      await Workmanager().registerOneOffTask(
        'location_sync_${DateTime.now().millisecondsSinceEpoch}',
        'locationSync',
        inputData: data,
        constraints: Constraints(
          networkType: NetworkType.connected,
          requiresBatteryNotLow: false,
        ),
      );
    }
  }

  void _handleLocationError(dynamic error) {
    if (error is LocationServiceDisabledException) {
      _showLocationServiceDialog();
    } else if (error is PermissionDeniedException) {
      _showPermissionDialog();
    }
  }

  void _handleMockLocationDetected() {
    _socket.emit('security:mock_location_detected', {
      timestamp: DateTime.now().toIso8601String(),
    });
    
    // Severe mock usage = account suspension
    // This would trigger backend review
  }

  void startTracking() {
    _isTracking = true;
  }

  void stopTracking() {
    _isTracking = false;
    _throttleTimer?.cancel();
  }

  Future<void> dispose() async {
    stopTracking();
    await _positionController.close();
  }
}

class LocationPermissionException implements Exception {
  final String message;
  LocationPermissionException(this.message);
}
A.4.2 Android Foreground Service Configuration
File: android/app/src/main/AndroidManifest.xml
xml
Copy
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="com.uberalgeria.driver">
    
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION"/>
    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION"/>
    <uses-permission android:name="android.permission.ACCESS_BACKGROUND_LOCATION"/>
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE"/>
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_LOCATION"/>
    <uses-permission android:name="android.permission.WAKE_LOCK"/>
    
    <application
        ...>
        
        <!-- Foreground Service for Driver Location Tracking -->
        <service
            android:name=".services.LocationForegroundService"
            android:foregroundServiceType="location"
            android:enabled="true"
            android:exported="false"
            android:stopWithTask="false" />
        
        <!-- Background Work Manager -->
        <provider
            android:name="androidx.work.impl.WorkManagerInitializer"
            android:authorities="${applicationId}.workmanager-init"
            android:exported="false"
            tools:node="remove" />
        
        <service
            android:name=".services.LocationSyncWorker"
            android:permission="android.permission.BIND_JOB_SERVICE"
            android:exported="true" />
    </application>
</manifest>
File: android/app/src/main/kotlin/com/uberalgeria/driver/services/LocationForegroundService.kt
kotlin
Copy
package com.uberalgeria.driver.services

import android.app.*
import android.content.Intent
import android.location.Location
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import com.google.android.gms.location.*
import com.uberalgeria.driver.MainActivity
import com.uberalgeria.driver.R
import io.socket.client.IO
import io.socket.client.Socket
import org.json.JSONObject

class LocationForegroundService : Service() {
    
    companion object {
        const val CHANNEL_ID = "location_tracking_channel"
        const val NOTIFICATION_ID = 1001
        const val ACTION_START = "START_TRACKING"
        const val ACTION_STOP = "STOP_TRACKING"
    }
    
    private lateinit var fusedLocationProvider: FusedLocationProviderClient
    private lateinit var locationCallback: LocationCallback
    private lateinit var socket: Socket
    
    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
        initializeLocationProvider()
        initializeSocket()
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Location Tracking",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Continuous location tracking for driver availability"
                setShowBadge(false)
            }
            
            val notificationManager = getSystemService(NotificationManager::class.java)
            notificationManager.createNotificationChannel(channel)
        }
    }

    private fun initializeLocationProvider() {
        fusedLocationProvider = LocationServices.getFusedLocationProviderClient(this)
        
        val locationRequest = LocationRequest.create().apply {
            interval = 5000 // 5 seconds
            fastestInterval = 3000 // 3 seconds
            priority = LocationRequest.PRIORITY_HIGH_ACCURACY
            smallestDisplacement = 20f // 20 meters
        }
        
        locationCallback = object : LocationCallback() {
            override fun onLocationResult(locationResult: LocationResult) {
                locationResult.lastLocation?.let { location ->
                    sendLocationUpdate(location)
                }
            }
        }
        
        try {
            fusedLocationProvider.requestLocationUpdates(
                locationRequest,
                locationCallback,
                mainLooper
            )
        } catch (e: SecurityException) {
            stopSelf()
        }
    }

    private fun initializeSocket() {
        val options = IO.Options().apply {
            auth = mapOf(
                "token" to getDriverToken(), // Retrieve from secure storage
                "role" to "driver"
            )
            transports = arrayOf("websocket", "polling")
            reconnection = true
            reconnectionAttempts = 5
        }
        
        socket = IO.socket(BuildConfig.API_BASE_URL, options)
        socket.connect()
    }

    private fun sendLocationUpdate(location: Location) {
        val locationData = JSONObject().apply {
            put("driver_id", getDriverId())
            put("lat", location.latitude)
            put("lng", location.longitude)
            put("accuracy", location.accuracy)
            put("speed", location.speed)
            put("bearing", location.bearing)
            put("timestamp", System.currentTimeMillis())
            put("battery", getBatteryLevel())
        }
        
        socket.emit("driver:location_update", locationData)
        
        // Store in Room DB for offline sync
        CoroutineScope(Dispatchers.IO).launch {
            locationDatabase.locationDao().insert(LocationEntity(
                latitude = location.latitude,
                longitude = location.longitude,
                timestamp = System.currentTimeMillis(),
                synced = false
            ))
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_START -> startTracking()
            ACTION_STOP -> stopTracking()
        }
        
        return START_STICKY
    }

    private fun startTracking() {
        val notification = createNotification()
        startForeground(NOTIFICATION_ID, notification)
    }

    private fun createNotification(): Notification {
        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK
        }
        
        val pendingIntent = PendingIntent.getActivity(
            this,
            0,
            intent,
            PendingIntent.FLAG_IMMUTABLE
        )
        
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("Mode Chauffeur Actif")
            .setContentText("Votre position est partagée avec les passagers à proximité")
            .setSmallIcon(R.drawable.ic_location_on)
            .setContentIntent(pendingIntent)
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build()
    }

    private fun stopTracking() {
        fusedLocationProvider.removeLocationUpdates(locationCallback)
        socket.disconnect()
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onBind(intent: Intent?): IBinder? = null
    
    override fun onDestroy() {
        super.onDestroy()
        stopTracking()
    }
}
This represents 20% of the complete specification. The remaining sections would continue with:
B.1-N: Full InDrive auction implementation with WebSocket events
B.2: Complete super-app architecture with microservices
B.3: Algerian payment integrations (BaridiMob, CCP) with full API specs
B.4: Gamification engine with points, badges, leaderboards
B.5: Corporate B2B API with OAuth2
C.1: Kubernetes deployment manifests, Prometheus metrics
C.2: Legal compliance docs: CNIL, Algerian data protection
D.1: Test suite with 200+ test cases
D.2: CI/CD pipelines for GitLab/GitHub
Each section follows the same pattern: complete code, validation, error handling, and Algerian market specifics.