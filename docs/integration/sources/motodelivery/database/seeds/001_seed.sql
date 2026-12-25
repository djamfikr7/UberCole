-- Seed data for Velocity platform

-- Admin user (password: admin123)
INSERT INTO users (id, phone, email, password_hash, role, status, full_name)
VALUES (
    '11111111-1111-1111-1111-111111111111',
    '+255700000001',
    'admin@velocity.app',
    '$2b$10$YourHashedPasswordHere', -- bcrypt hash placeholder
    'super_admin',
    'active',
    'System Administrator'
);

-- Sample merchants
INSERT INTO users (id, phone, email, password_hash, role, status, full_name)
VALUES 
    ('22222222-2222-2222-2222-222222222222', '+255711111111', 'merchant1@velocity.app', '$2b$10$hash', 'merchant', 'active', 'Burger King Dar'),
    ('22222222-2222-2222-2222-222222222223', '+255711111112', 'merchant2@velocity.app', '$2b$10$hash', 'merchant', 'active', 'Pizza Hut DSM'),
    ('22222222-2222-2222-2222-222222222224', '+255711111113', 'merchant3@velocity.app', '$2b$10$hash', 'merchant', 'active', 'Supermarket Plus');

INSERT INTO merchant_profiles (user_id, business_name, business_type, commission_tier, commission_rate, address, location, operating_hours, is_verified, rating)
VALUES
    ('22222222-2222-2222-2222-222222222222', 'Burger King Dar', 'restaurant', 'plus', 0.22, 'Msasani, Dar es Salaam', ST_SetSRID(ST_MakePoint(39.2804, -6.7699), 4326), '{"mon":{"open":"09:00","close":"22:00"},"tue":{"open":"09:00","close":"22:00"},"wed":{"open":"09:00","close":"22:00"},"thu":{"open":"09:00","close":"22:00"},"fri":{"open":"09:00","close":"23:00"},"sat":{"open":"10:00","close":"23:00"},"sun":{"open":"10:00","close":"21:00"}}', TRUE, 4.5),
    ('22222222-2222-2222-2222-222222222223', 'Pizza Hut DSM', 'restaurant', 'basic', 0.15, 'City Center, Dar es Salaam', ST_SetSRID(ST_MakePoint(39.2756, -6.8163), 4326), '{"mon":{"open":"10:00","close":"22:00"},"tue":{"open":"10:00","close":"22:00"},"wed":{"open":"10:00","close":"22:00"},"thu":{"open":"10:00","close":"22:00"},"fri":{"open":"10:00","close":"23:00"},"sat":{"open":"11:00","close":"23:00"},"sun":{"open":"11:00","close":"21:00"}}', TRUE, 4.2),
    ('22222222-2222-2222-2222-222222222224', 'Supermarket Plus', 'grocery', 'premier', 0.30, 'Kariakoo, Dar es Salaam', ST_SetSRID(ST_MakePoint(39.2692, -6.8229), 4326), '{"mon":{"open":"07:00","close":"21:00"},"tue":{"open":"07:00","close":"21:00"},"wed":{"open":"07:00","close":"21:00"},"thu":{"open":"07:00","close":"21:00"},"fri":{"open":"07:00","close":"21:00"},"sat":{"open":"07:00","close":"21:00"},"sun":{"open":"08:00","close":"20:00"}}', TRUE, 4.7);

-- Sample deliverers
INSERT INTO users (id, phone, email, password_hash, role, status, full_name)
VALUES 
    ('33333333-3333-3333-3333-333333333333', '+255722222221', 'rider1@velocity.app', '$2b$10$hash', 'deliverer', 'active', 'John Mwamba'),
    ('33333333-3333-3333-3333-333333333334', '+255722222222', 'rider2@velocity.app', '$2b$10$hash', 'deliverer', 'active', 'Grace Omondi'),
    ('33333333-3333-3333-3333-333333333335', '+255722222223', 'rider3@velocity.app', '$2b$10$hash', 'deliverer', 'active', 'Peter Kimaro');

INSERT INTO deliverer_profiles (user_id, vehicle_type, vehicle_registration, license_number, current_location, is_online, rating, total_deliveries, total_earnings, tier, documents_verified, completion_rate)
VALUES
    ('33333333-3333-3333-3333-333333333333', 'motorbike', 'T123 ABC', 'DL-001-2020', ST_SetSRID(ST_MakePoint(39.2804, -6.7699), 4326), TRUE, 4.8, 342, 125000.00, 'gold', TRUE, 98.5),
    ('33333333-3333-3333-3333-333333333334', 'motorbike', 'T456 DEF', 'DL-002-2021', ST_SetSRID(ST_MakePoint(39.2756, -6.8163), 4326), TRUE, 4.5, 189, 68000.00, 'silver', TRUE, 96.0),
    ('33333333-3333-3333-3333-333333333335', 'scooter', 'T789 GHI', 'DL-003-2022', ST_SetSRID(ST_MakePoint(39.2692, -6.8229), 4326), FALSE, 4.2, 56, 18500.00, 'bronze', TRUE, 92.0);

-- Sample products
INSERT INTO products (id, merchant_id, name, description, price, category, is_available, preparation_time)
VALUES
    ('44444444-4444-4444-4444-444444444441', '22222222-2222-2222-2222-222222222222', 'Classic Burger', 'Beef patty, lettuce, tomato, cheese', 8500.00, 'Burgers', TRUE, 12),
    ('44444444-4444-4444-4444-444444444442', '22222222-2222-2222-2222-222222222222', 'Chicken Wings', 'Spicy buffalo wings, 6 pieces', 12000.00, 'Sides', TRUE, 15),
    ('44444444-4444-4444-4444-444444444443', '22222222-2222-2222-2222-222222222222', 'Fries Large', 'Crispy golden fries', 4500.00, 'Sides', TRUE, 5),
    ('44444444-4444-4444-4444-444444444444', '22222222-2222-2222-2222-222222222223', 'Pepperoni Pizza', 'Large pepperoni pizza', 18000.00, 'Pizza', TRUE, 20),
    ('44444444-4444-4444-4444-444444444445', '22222222-2222-2222-2222-222222222223', 'Margherita Pizza', 'Classic tomato and mozzarella', 15000.00, 'Pizza', TRUE, 18),
    ('44444444-4444-4444-4444-444444444446', '22222222-2222-2222-2222-222222222224', 'Milk 1L', 'Fresh whole milk', 3500.00, 'Dairy', TRUE, 2),
    ('44444444-4444-4444-4444-444444444447', '22222222-2222-2222-2222-222222222224', 'Bread Loaf', 'Fresh baked white bread', 2500.00, 'Bakery', TRUE, 3);

-- Sample customers
INSERT INTO users (id, phone, email, password_hash, role, status, full_name)
VALUES 
    ('55555555-5555-5555-5555-555555555555', '+255733333331', 'customer1@velocity.app', '$2b$10$hash', 'customer', 'active', 'Alice Joseph'),
    ('55555555-5555-5555-5555-555555555556', '+255733333332', 'customer2@velocity.app', '$2b$10$hash', 'customer', 'active', 'Bob Thomas');
