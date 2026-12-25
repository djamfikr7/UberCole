-- Seed data specifically for genetic simulation testing
-- Creates dedicated test accounts that match simulation actors

-- Create helper tables if they don't exist
CREATE TABLE IF NOT EXISTS categories (
    id UUID PRIMARY KEY DEFAULT GEN_RANDOM_UUID(),
    name VARCHAR(100) UNIQUE NOT NULL,
    description TEXT,
    image_url TEXT,
    display_order INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS addresses (
    id UUID PRIMARY KEY DEFAULT GEN_RANDOM_UUID(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    label VARCHAR(50) DEFAULT 'Home',
    address TEXT NOT NULL,
    latitude DECIMAL(10,8),
    longitude DECIMAL(11,8),
    is_default BOOLEAN DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS wallets (
    id UUID PRIMARY KEY DEFAULT GEN_RANDOM_UUID(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE UNIQUE,
    balance DECIMAL(12,2) DEFAULT 0.00,
    currency VARCHAR(3) DEFAULT 'DZD',
    is_active BOOLEAN DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS subscriptions (
    id UUID PRIMARY KEY DEFAULT GEN_RANDOM_UUID(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    plan VARCHAR(50) NOT NULL,
    status VARCHAR(20) DEFAULT 'active',
    start_date TIMESTAMPTZ DEFAULT NOW(),
    end_date TIMESTAMPTZ,
    auto_renew BOOLEAN DEFAULT TRUE,
    UNIQUE(user_id, plan)
);

-- Simulation test customers
INSERT INTO users (id, phone, email, password_hash, role, status, full_name)
VALUES 
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', '+981000001', 'sim_customer1@velocity.test', '$2b$10$hash', 'customer', 'active', 'Sim Customer One'),
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', '+981000002', 'sim_customer2@velocity.test', '$2b$10$hash', 'customer', 'active', 'Sim Customer Two'),
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3', '+981000003', 'sim_customer_guest@velocity.test', '$2b$10$hash', 'customer', 'active', 'Sim Customer Guest')
ON CONFLICT (phone) DO NOTHING;

-- Simulation test deliverers (drivers)
INSERT INTO users (id, phone, email, password_hash, role, status, full_name)
VALUES 
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1', '+991777731450', 'sim_driver1@velocity.test', '$2b$10$hash', 'deliverer', 'active', 'Sim Driver One'),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2', '+991777731451', 'sim_driver2@velocity.test', '$2b$10$hash', 'deliverer', 'active', 'Sim Driver Two'),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb3', '+991777731452', 'sim_driver3@velocity.test', '$2b$10$hash', 'deliverer', 'active', 'Sim Driver Three')
ON CONFLICT (phone) DO NOTHING;

-- Simulation test merchants
INSERT INTO users (id, phone, email, password_hash, role, status, full_name)
VALUES 
    ('cccccccc-cccc-cccc-cccc-ccccccccccc1', '+98700000001', 'sim_merchant1@velocity.test', '$2b$10$hash', 'merchant', 'active', 'Sim Merchant One'),
    ('cccccccc-cccc-cccc-cccc-ccccccccccc2', '+98700000002', 'sim_merchant2@velocity.test', '$2b$10$hash', 'merchant', 'active', 'Sim Merchant Two'),
    ('cccccccc-cccc-cccc-cccc-ccccccccccc3', '+98700000003', 'sim_merchant3@velocity.test', '$2b$10$hash', 'merchant', 'active', 'Sim Merchant Three')
ON CONFLICT (phone) DO NOTHING;

-- Simulation test admins
INSERT INTO users (id, phone, email, password_hash, role, status, full_name)
VALUES 
    ('dddddddd-dddd-dddd-dddd-dddddddddddd', '+984400001', 'sim_admin1@velocity.test', '$2b$10$hash', 'super_admin', 'active', 'Sim Admin One'),
    ('dddddddd-dddd-dddd-dddd-ddddddddddde', '+984400002', 'sim_admin2@velocity.test', '$2b$10$hash', 'admin', 'active', 'Sim Admin Two')
ON CONFLICT (phone) DO NOTHING;

-- Create deliverer profiles for simulations
INSERT INTO deliverer_profiles (user_id, vehicle_type, vehicle_registration, license_number, current_location, is_online, rating, total_deliveries, total_earnings, tier, documents_verified, completion_rate)
SELECT 
    u.id,
    'motorbike',
    'SIM-' || ROW_NUMBER() OVER (),
    'SIM-LIC-' || ROW_NUMBER() OVER (),
    ST_SetSRID(ST_MakePoint(3.0588 + (ROW_NUMBER() OVER () * 0.001), 36.7538 + (ROW_NUMBER() OVER () * 0.001)), 4326),
    TRUE,
    4.8,
    0,
    0.00,
    CASE WHEN ROW_NUMBER() OVER () = 1 THEN 'gold'::deliverer_tier ELSE 'silver'::deliverer_tier END,
    TRUE,
    100.00
FROM users u
WHERE u.email LIKE 'sim_driver%' AND NOT EXISTS (
    SELECT 1 FROM deliverer_profiles dp WHERE dp.user_id = u.id
);

-- Create merchant profiles for simulations
INSERT INTO merchant_profiles (user_id, business_name, business_type, commission_tier, commission_rate, address, location, operating_hours, is_verified, rating)
SELECT 
    u.id,
    'Sim Restaurant ' || ROW_NUMBER() OVER (),
    'restaurant',
    CASE WHEN ROW_NUMBER() OVER () = 1 THEN 'plus'::commission_tier ELSE 'basic'::commission_tier END,
    CASE WHEN ROW_NUMBER() OVER () = 1 THEN 0.22 ELSE 0.15 END,
    'Simulation District, Algiers',
    ST_SetSRID(ST_MakePoint(3.0588 + (ROW_NUMBER() OVER () * 0.002), 36.7538 + (ROW_NUMBER() OVER () * 0.002)), 4326),
    '{"mon":{"open":"08:00","close":"23:00"},"tue":{"open":"08:00","close":"23:00"},"wed":{"open":"08:00","close":"23:00"},"thu":{"open":"08:00","close":"23:00"},"fri":{"open":"08:00","close":"24:00"},"sat":{"open":"09:00","close":"24:00"},"sun":{"open":"09:00","close":"22:00"}}',
    TRUE,
    4.5 + (ROW_NUMBER() OVER () * 0.1)
FROM users u
WHERE u.email LIKE 'sim_merchant%' AND NOT EXISTS (
    SELECT 1 FROM merchant_profiles mp WHERE mp.user_id = u.id
);

-- Create simulation products for each merchant that has a profile
INSERT INTO products (id, merchant_id, name, description, price, category, is_available, preparation_time)
WITH sim_merchants AS (SELECT id FROM users WHERE email LIKE 'sim_merchant%')
SELECT 
    GEN_RANDOM_UUID(),
    sm.id,
    CASE 
        WHEN (ROW_NUMBER() OVER () % 3) = 1 THEN 'Sim Pizza Special'
        WHEN (ROW_NUMBER() OVER () % 3) = 2 THEN 'Sim Burger Deluxe'
        ELSE 'Sim Noodle Bowl'
    END,
    'Simulation product for genetic testing',
    CASE 
        WHEN (ROW_NUMBER() OVER () % 5) = 1 THEN 8500.00
        WHEN (ROW_NUMBER() OVER () % 5) = 2 THEN 12000.00
        WHEN (ROW_NUMBER() OVER () % 5) = 3 THEN 6500.00
        WHEN (ROW_NUMBER() OVER () % 5) = 4 THEN 15000.00
        ELSE 5000.00
    END,
    CASE 
        WHEN (ROW_NUMBER() OVER () % 4) = 1 THEN 'Pizza'
        WHEN (ROW_NUMBER() OVER () % 4) = 2 THEN 'Burgers'
        WHEN (ROW_NUMBER() OVER () % 4) = 3 THEN 'Noodles'
        ELSE 'Sides'
    END,
    TRUE,
    CASE 
        WHEN (ROW_NUMBER() OVER () % 4) = 1 THEN 20
        WHEN (ROW_NUMBER() OVER () % 4) = 2 THEN 15
        WHEN (ROW_NUMBER() OVER () % 4) = 3 THEN 12
        ELSE 8
    END
FROM sim_merchants sm
WHERE NOT EXISTS (
    SELECT 1 FROM products p WHERE p.merchant_id = sm.id
);

-- Create simulation categories
INSERT INTO categories (id, name, description, image_url, display_order)
VALUES 
    (GEN_RANDOM_UUID(), 'Simulation Pizza', 'Test pizza category', '/images/pizza.png', 1),
    (GEN_RANDOM_UUID(), 'Simulation Burgers', 'Test burger category', '/images/burger.png', 2),
    (GEN_RANDOM_UUID(), 'Simulation Noodles', 'Test noodle category', '/images/noodle.png', 3)
ON CONFLICT (name) DO NOTHING;

-- Create simulation addresses for customers
INSERT INTO addresses (id, user_id, label, address, latitude, longitude, is_default)
SELECT 
    GEN_RANDOM_UUID(),
    u.id,
    'Home',
    '123 Simulation Blvd, Algiers, Algeria',
    36.7538,
    3.0588,
    TRUE
FROM users u
WHERE u.role = 'customer' AND u.email LIKE 'sim_%'
AND NOT EXISTS (SELECT 1 FROM addresses a WHERE a.user_id = u.id LIMIT 1);

-- Create simulation wallet for customers
INSERT INTO wallets (user_id, balance, currency, is_active)
SELECT 
    u.id,
    50000.00,
    'DZD',
    TRUE
FROM users u
WHERE u.role = 'customer' AND u.email LIKE 'sim_%'
AND NOT EXISTS (SELECT 1 FROM wallets w WHERE w.user_id = u.id);

-- Create simulation subscription for merchants
INSERT INTO subscriptions (user_id, plan, status, start_date, end_date, auto_renew)
SELECT 
    u.id,
    'basic',
    'active',
    NOW() - INTERVAL '30 days',
    NOW() + INTERVAL '365 days',
    TRUE
FROM users u
WHERE u.role = 'merchant' AND u.email LIKE 'sim_%'
AND NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.user_id = u.id);
