# Trippo Platform - Scripts

This directory contains utility scripts for the Trippo platform.

## Health Check Script

The `health_check.ts` script verifies that the backend is properly configured and functional by:

1. **Connecting to PostgreSQL database**
2. **Creating a dummy user** with proper authentication
3. **Creating a dummy ride request** with valid data
4. **Verifying data integrity** across all tables
5. **Printing SUCCESS or specific error messages**

### Prerequisites

Before running the health check, ensure:

1. **PostgreSQL is running**
   ```bash
   docker ps | grep postgres
   ```

2. **Database is initialized**
   ```bash
   docker-compose exec postgres psql -U trippo -d trippo -c "\dt"
   ```

3. **Environment variables are configured**
   - Copy `.env.example` to `.env`
   - Update database credentials if needed

4. **Required npm packages are installed**
   ```bash
   cd scripts
   npm install
   ```

### Usage

#### Option 1: Using npm script (Recommended)
```bash
cd scripts
npm run health-check
```

#### Option 2: Using ts-node directly
```bash
cd scripts
npx ts-node health_check.ts
```

#### Option 3: With environment override
```bash
cd scripts
POSTGRES_HOST=localhost POSTGRES_PORT=5432 npm run health-check
```

### Expected Output

#### Success Case
```
============================================================
TRIPPO PLATFORM - HEALTH CHECK
============================================================
Database: trippo @ localhost:5432
Timestamp: 2026-01-02T18:00:00.000Z

[1] Connecting to PostgreSQL database...
✓ Connected to database: trippo at localhost:5432
Available tables: users, roles, user_roles, service_requests, ...
✓ All critical tables exist

[2] Creating dummy user...
✓ Created user: health_check_1704246400000@trippo.test (Health Check)
✓ Assigned rider role to user
✓ Created loyalty program entry

[3] Creating dummy ride request...
✓ Created ride request: TR20260102123456ABC
  - Request ID: 550e8400-e29b-41d4-a716-446655440123
  - Status: completed
  - Estimated Price: $15.50
  - Distance: 1.2 km
  - Duration: 5 min
✓ Added customer rating

[4] Verifying data integrity...
✓ User verified: health_check_1704246400000@trippo.test
✓ User roles: rider
✓ Loyalty program entry verified
✓ Ride request verified: TR20260102123456ABC

--- Database Statistics ---
Total Users: 123
Total Requests: 456
Total Drivers: 78
Total Roles: 6

============================================================
SUCCESS

All health checks passed!
The backend is properly configured and functional.
============================================================
```

#### Failure Cases

##### Database Connection Failed
```
[1] Connecting to PostgreSQL database...
✗ Database connection failed: connect ECONNREFUSED 127.0.0.1:5432

Troubleshooting:
1. Check if PostgreSQL is running: docker ps | grep postgres
2. Check database credentials in .env file
3. Verify database is initialized: docker-compose exec postgres psql -U trippo -d trippo -c "\dt"
```

##### Missing Tables
```
[1] Connecting to PostgreSQL database...
✓ Connected to database: trippo at localhost:5432
Available tables: users, roles
✗ Missing critical tables: service_requests, driver_profiles
```

##### Role Not Found
```
[2] Creating dummy user...
✓ Created user: health_check_1704246400000@trippo.test
✗ Failed to create dummy user: Role 'rider' not found in database

Troubleshooting:
1. Check if roles table has data: docker-compose exec postgres psql -U trippo -d trippo -c "SELECT * FROM roles;"
2. Verify role names match exactly: rider, driver, restaurant, merchant, admin, support
```

##### PostGIS Extension Missing
```
[3] Creating dummy ride request...
✗ Failed to create dummy ride request: function st_geomfromtext(unknown, integer) does not exist

Troubleshooting:
1. Verify PostGIS extension is enabled: docker-compose exec postgres psql -U trippo -d trippo -c "SELECT * FROM pg_extension WHERE extname = 'postgis';"
2. If not enabled, run: CREATE EXTENSION IF NOT EXISTS "postgis";
```

### What the Script Tests

1. **Database Connectivity**
   - Connection pool creation
   - Connection timeout handling
   - Connection release

2. **User Creation Flow**
   - UUID generation
   - Password hashing with bcrypt
   - User insertion with all required fields
   - Role assignment (rider)
   - Loyalty program entry creation
   - Transaction rollback on error

3. **Ride Request Creation Flow**
   - Request number generation
   - PostGIS geometry point creation
   - Service request insertion
   - Status management
   - Rating assignment
   - Transaction rollback on error

4. **Data Integrity Verification**
   - User existence check
   - Role assignment verification
   - Loyalty program entry verification
   - Ride request existence check
   - Database statistics

5. **Cleanup** (Optional)
   - Removes all dummy data created
   - Maintains database cleanliness

### Exit Codes

- **0**: Success - All health checks passed
- **1**: Failure - One or more health checks failed

### Environment Variables

The script uses the following environment variables (with defaults):

| Variable | Default | Description |
|----------|---------|-------------|
| `POSTGRES_HOST` | `localhost` | PostgreSQL host |
| `POSTGRES_PORT` | `5432` | PostgreSQL port |
| `POSTGRES_DB` | `trippo` | Database name |
| `POSTGRES_USER` | `trippo` | Database user |
| `POSTGRES_PASSWORD` | `trippo_password` | Database password |

### Troubleshooting Guide

#### Issue: "Cannot find module 'pg'"

**Solution:**
```bash
cd scripts
npm install
```

#### Issue: "Database connection failed"

**Solutions:**
1. Start PostgreSQL: `docker-compose up -d postgres`
2. Check logs: `docker-compose logs postgres`
3. Verify credentials in `.env` file

#### Issue: "Missing critical tables"

**Solutions:**
1. Run database initialization:
   ```bash
   docker-compose exec postgres psql -U trippo -d trippo -f /docker-entrypoint-initdb.d/init.sql
   ```
2. Verify tables: `docker-compose exec postgres psql -U trippo -d trippo -c "\dt"`

#### Issue: "PostGIS extension not enabled"

**Solutions:**
1. Connect to database:
   ```bash
   docker-compose exec postgres psql -U trippo -d trippo
   ```
2. Enable extension:
   ```sql
   CREATE EXTENSION IF NOT EXISTS "postgis";
   CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
   ```

#### Issue: "Role 'rider' not found"

**Solutions:**
1. Check roles table:
   ```bash
   docker-compose exec postgres psql -U trippo -d trippo -c "SELECT * FROM roles;"
   ```
2. Insert missing roles if needed (should be in init.sql)

### Integration with CI/CD

Add to your CI/CD pipeline:

```yaml
# Example GitHub Actions
- name: Run Health Check
  run: |
    cd scripts
    npm install
    npm run health-check
  env:
    POSTGRES_HOST: ${{ secrets.DB_HOST }}
    POSTGRES_PASSWORD: ${{ secrets.DB_PASSWORD }}
```

### Notes

- The script creates **dummy data** that can be optionally cleaned up
- Uncomment the `cleanupDummyData()` call in `main()` to remove dummy data after verification
- The script uses **transactions** to ensure data consistency
- All database operations use **parameterized queries** to prevent SQL injection
- The script is **idempotent** - can be run multiple times safely

### Support

For issues or questions:
1. Check the error message for specific guidance
2. Review the troubleshooting section above
3. Check database logs: `docker-compose logs postgres`
4. Verify all backend services are running: `docker-compose ps`
