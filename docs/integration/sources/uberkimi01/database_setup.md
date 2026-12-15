# Local Postgres Database Setup (No Docker)

## Installation

### macOS (using Homebrew)
```bash
# Install Postgres
brew install postgresql@15

# Start Postgres service
brew services start postgresql@15

# Verify installation
psql --version
```

### Windows (using Chocolatey)
```bash
# Install Postgres
choco install postgresql15

# Start Postgres service
# Use Services.msc to start PostgreSQL service

# Verify installation
psql --version
```

### Linux (Ubuntu/Debian)
```bash
# Install Postgres
sudo apt update
sudo apt install postgresql postgresql-contrib

# Start Postgres service
sudo service postgresql start

# Verify installation
psql --version
```

## Database Setup

### Create Databases
```bash
# Connect to Postgres
psql -U postgres

# Create databases for each service
CREATE DATABASE uber_rider_local;
CREATE DATABASE uber_driver_local;
CREATE DATABASE uber_admin_local;
CREATE DATABASE uber_payment_local;

# Create user (optional, use your system user for local dev)
CREATE USER uber_user WITH PASSWORD 'uber_password';

# Grant permissions
GRANT ALL PRIVILEGES ON DATABASE uber_rider_local TO uber_user;
GRANT ALL PRIVILEGES ON DATABASE uber_driver_local TO uber_user;
GRANT ALL PRIVILEGES ON DATABASE uber_admin_local TO uber_user;
GRANT ALL PRIVILEGES ON DATABASE uber_payment_local TO uber_user;
```

### Connection Configuration

Add to each service's `.env.local` file:
```env
# Rider Service
DATABASE_URL=postgres://uber_user:uber_password@localhost:5432/uber_rider_local

# Driver Service
DATABASE_URL=postgres://uber_user:uber_password@localhost:5432/uber_driver_local

# Admin Service
DATABASE_URL=postgres://uber_user:uber_password@localhost:5432/uber_admin_local

# Payment Service
DATABASE_URL=postgres://uber_user:uber_password@localhost:5432/uber_payment_local
```

## Database Schema

### Core Tables

```sql
-- Users (Riders)
CREATE TABLE users (
    id UUID PRIMARY KEY,
    phone_number VARCHAR(20) UNIQUE NOT NULL,
    country_code VARCHAR(2) NOT NULL,
    email VARCHAR(255),
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    profile_photo_url TEXT,
    default_payment_method_id UUID,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Drivers
CREATE TABLE drivers (
    id UUID PRIMARY KEY,
    user_id UUID REFERENCES users(id),
    license_number VARCHAR(50) UNIQUE NOT NULL,
    license_expiry DATE NOT NULL,
    vehicle_id UUID REFERENCES vehicles(id),
    is_verified BOOLEAN DEFAULT false,
    is_online BOOLEAN DEFAULT false,
    current_lat DOUBLE PRECISION,
    current_lng DOUBLE PRECISION,
    last_seen_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Vehicles
CREATE TABLE vehicles (
    id UUID PRIMARY KEY,
    driver_id UUID REFERENCES drivers(id),
    make VARCHAR(100) NOT NULL,
    model VARCHAR(100) NOT NULL,
    year INTEGER NOT NULL,
    color VARCHAR(50),
    license_plate VARCHAR(20) UNIQUE NOT NULL,
    insurance_expiry DATE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Rides
CREATE TABLE rides (
    id UUID PRIMARY KEY,
    rider_id UUID REFERENCES users(id),
    driver_id UUID REFERENCES drivers(id),
    vehicle_id UUID REFERENCES vehicles(id),
    status VARCHAR(20) NOT NULL, -- requested, searching, accepted, en_route, completed, cancelled
    pickup_address TEXT NOT NULL,
    pickup_lat DOUBLE PRECISION NOT NULL,
    pickup_lng DOUBLE PRECISION NOT NULL,
    destination_address TEXT NOT NULL,
    destination_lat DOUBLE PRECISION NOT NULL,
    destination_lng DOUBLE PRECISION NOT NULL,
    vehicle_type VARCHAR(20) NOT NULL,
    base_fare DECIMAL(10,2) NOT NULL,
    surge_multiplier DECIMAL(3,2) DEFAULT 1.0,
    final_fare DECIMAL(10,2),
    driver_rating INTEGER,
    rider_rating INTEGER,
    tip_amount DECIMAL(10,2) DEFAULT 0.00,
    cancelled_by VARCHAR(20),
    cancellation_reason TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    completed_at TIMESTAMPTZ
);

-- Payments
CREATE TABLE payments (
    id UUID PRIMARY KEY,
    ride_id UUID REFERENCES rides(id),
    user_id UUID REFERENCES users(id),
    amount DECIMAL(10,2) NOT NULL,
    currency VARCHAR(3) DEFAULT 'USD',
    status VARCHAR(20) NOT NULL, -- pending, succeeded, failed
    payment_method_id UUID,
    stripe_charge_id VARCHAR(100),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Driver Performance
CREATE TABLE driver_performance (
    driver_id UUID PRIMARY KEY REFERENCES drivers(id),
    acceptance_rate DECIMAL(5,2), -- 85.50 = 85.50%
    completion_rate DECIMAL(5,2),
    average_rating DECIMAL(3,2),
    total_trips INTEGER DEFAULT 0,
    total_earnings DECIMAL(12,2) DEFAULT 0.00,
    week_earnings DECIMAL(12,2) DEFAULT 0.00,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Surge Zones
CREATE TABLE surge_zones (
    id UUID PRIMARY KEY,
    name VARCHAR(100),
    polygon GEOMETRY(Polygon, 4326),
    multiplier DECIMAL(3,2) NOT NULL,
    is_active BOOLEAN DEFAULT true,
    expires_at TIMESTAMPTZ
);
```

### Indexes

```sql
-- Users
CREATE INDEX idx_users_phone ON users(phone_number);

-- Drivers
CREATE INDEX idx_drivers_user ON drivers(user_id);
CREATE INDEX idx_drivers_online ON drivers(is_online) WHERE is_online = true;

-- Rides
CREATE INDEX idx_rides_rider_status ON rides(rider_id, status);
CREATE INDEX idx_rides_driver_status ON rides(driver_id, status);
CREATE INDEX idx_rides_created_at ON rides(created_at);

-- Payments
CREATE INDEX idx_payments_ride ON payments(ride_id);
CREATE INDEX idx_payments_user ON payments(user_id);
CREATE INDEX idx_payments_status ON payments(status);

-- Vehicles (PostGIS)
CREATE INDEX idx_vehicles_location ON vehicles USING GIST (ST_Point(current_lng, current_lat));
```

## Database Management

### Using psql CLI
```bash
# Connect to specific database
psql -U uber_user -d uber_rider_local

# List tables
\dt

# Describe table
\d+ users

# Run SQL file
psql -U uber_user -d uber_rider_local -f schema.sql
```

### Using GUI Tools

**Recommended free tools:**
- **DBeaver**: Cross-platform, free, supports Postgres
- **pgAdmin**: Official Postgres admin tool
- **TablePlus**: Modern GUI (free for personal use)

## Migrations

### Using dbmate (simple, no Docker)
```bash
# Install dbmate
brew install dbmate

# Initialize
cd services/auth-service
dbmate init

# Create migration
 dbmate new create_users_table

# Run migrations
dbmate up

# Rollback
dbmate down
```

### Migration File Example
```sql
-- services/auth-service/migrations/20251124100000_create_users_table.sql
-- migrate:up
CREATE TABLE users (
    id UUID PRIMARY KEY,
    phone_number VARCHAR(20) UNIQUE NOT NULL,
    country_code VARCHAR(2) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- migrate:down
DROP TABLE users;
```

## Backup & Restore

```bash
# Backup
pg_dump -U uber_user -d uber_rider_local > backup.sql

# Restore
psql -U uber_user -d uber_rider_local < backup.sql
```

## Troubleshooting

### Common Issues

1. **Connection refused**: Make sure Postgres service is running
   ```bash
   # macOS
   brew services restart postgresql@15
   
   # Linux
   sudo service postgresql restart
   ```

2. **Authentication failed**: Check your credentials
   ```bash
   # Edit pg_hba.conf
   sudo nano /usr/local/var/postgres/pg_hba.conf
   
   # Change to trust for local development
   local   all             all                                     trust
   host    all             all             127.0.0.1/32            trust
   ```

3. **Database doesn't exist**: Create it manually
   ```bash
   createdb -U postgres uber_rider_local
   ```

## Next Steps

- [ ] Set up database connection in each microservice
- [ ] Create initial migrations for each service
- [ ] Implement repository layer with real database queries
- [ ] Add connection pooling for production