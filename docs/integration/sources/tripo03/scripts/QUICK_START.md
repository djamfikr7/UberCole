# Quick Start Guide - Health Check Script

## Quick Start (3 Steps)

### Step 1: Install Dependencies
```bash
cd scripts
npm install
```

### Step 2: Start PostgreSQL (if not running)
```bash
# From project root
docker-compose up -d postgres

# Wait for PostgreSQL to be ready
docker-compose logs -f postgres
```

### Step 3: Run Health Check
```bash
cd scripts
npm run health-check
```

---

## Expected Output

### ✅ Success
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

### ❌ Failure Examples

#### Database Connection Failed
```
[1] Connecting to PostgreSQL database...
✗ Database connection failed: connect ECONNREFUSED 127.0.0.1:5432

Troubleshooting:
1. Check if PostgreSQL is running: docker ps | grep postgres
2. Check database credentials in .env file
3. Verify database is initialized: docker-compose exec postgres psql -U trippo -d trippo -c "\dt"
```

#### Missing Tables
```
[1] Connecting to PostgreSQL database...
✓ Connected to database: trippo at localhost:5432
Available tables: users, roles
✗ Missing critical tables: service_requests, driver_profiles
```

#### PostGIS Extension Missing
```
[3] Creating dummy ride request...
✗ Failed to create dummy ride request: function st_geomfromtext(unknown, integer) does not exist

Troubleshooting:
1. Verify PostGIS extension is enabled: docker-compose exec postgres psql -U trippo -d trippo -c "SELECT * FROM pg_extension WHERE extname = 'postgis';"
2. If not enabled, run: CREATE EXTENSION IF NOT EXISTS "postgis";
```

---

## Common Issues & Solutions

### Issue: "Cannot find module 'pg'"
**Solution:**
```bash
cd scripts
npm install
```

### Issue: "Database connection failed"
**Solutions:**
1. Start PostgreSQL: `docker-compose up -d postgres`
2. Check logs: `docker-compose logs postgres`
3. Verify credentials in `.env` file

### Issue: "Missing critical tables"
**Solutions:**
1. Run database initialization:
   ```bash
   docker-compose exec postgres psql -U trippo -d trippo -f /docker-entrypoint-initdb.d/init.sql
   ```
2. Verify tables: `docker-compose exec postgres psql -U trippo -d trippo -c "\dt"`

### Issue: "PostGIS extension not enabled"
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

### Issue: "Role 'rider' not found"
**Solutions:**
1. Check roles table:
   ```bash
   docker-compose exec postgres psql -U trippo -d trippo -c "SELECT * FROM roles;"
   ```
2. Insert missing roles if needed (should be in init.sql)

---

## Advanced Usage

### Custom Database Connection
```bash
cd scripts
POSTGRES_HOST=custom-host POSTGRES_PORT=5433 npm run health-check
```

### Keep Dummy Data (for debugging)
Edit `scripts/health_check.ts`, line 473:
```typescript
// Uncomment to keep dummy data
// await cleanupDummyData(pool, userId);
```

### Verbose Mode
The script already provides detailed output including:
- Database connection details
- All available tables
- User creation details
- Ride request details
- Database statistics
- Specific error messages with troubleshooting

---

## What Gets Tested

✅ **Database Connectivity**
   - Connection pool creation
   - Connection timeout handling
   - Connection release

✅ **User Creation Flow**
   - UUID generation
   - Password hashing with bcrypt
   - User insertion with all required fields
   - Role assignment (rider)
   - Loyalty program entry creation
   - Transaction rollback on error

✅ **Ride Request Creation Flow**
   - Request number generation
   - PostGIS geometry point creation
   - Service request insertion
   - Status management
   - Rating assignment
   - Transaction rollback on error

✅ **Data Integrity Verification**
   - User existence check
   - Role assignment verification
   - Loyalty program entry verification
   - Ride request existence check
   - Database statistics

✅ **Cleanup** (Optional)
   - Removes all dummy data created
   - Maintains database cleanliness
   - Can be disabled for debugging

---

## Exit Codes

- **0**: Success - All health checks passed
- **1**: Failure - One or more health checks failed

Use in scripts:
```bash
cd scripts
npm run health-check
if [ $? -eq 0 ]; then
    echo "Backend is healthy!"
else
    echo "Backend has issues!"
    exit 1
fi
```

---

## CI/CD Integration

### GitHub Actions Example
```yaml
name: Backend Health Check

on: [push, pull_request]

jobs:
  health-check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      
      - name: Start PostgreSQL
        run: |
          docker-compose up -d postgres
          sleep 10
          
      - name: Run Health Check
        run: |
          cd scripts
          npm install
          npm run health-check
        env:
          POSTGRES_HOST: localhost
          POSTGRES_PASSWORD: ${{ secrets.DB_PASSWORD }}
```

### GitLab CI Example
```yaml
health-check:
  stage: test
  script:
    - docker-compose up -d postgres
    - sleep 10
    - cd scripts
    - npm install
    - npm run health-check
  variables:
    POSTGRES_HOST: localhost
    POSTGRES_PASSWORD: $DB_PASSWORD
```

---

## Support

For issues or questions:

1. **Check error message** - The script provides specific guidance for each error
2. **Review troubleshooting section** - Above section covers common issues
3. **Check database logs** - `docker-compose logs postgres`
4. **Verify all services** - `docker-compose ps`

---

## Next Steps After Success

If health check passes:

1. ✅ **Backend is functional** - Database, user creation, and ride requests work
2. ✅ **Data integrity is maintained** - All foreign keys and constraints work
3. ✅ **Ready for E2E testing** - Can proceed with end-to-end tests
4. ✅ **Ready for deployment** - Backend can be deployed to production

If health check fails:

1. ❌ **Review error messages** - Script provides specific guidance
2. ❌ **Fix database issues** - Tables, extensions, permissions
3. ❌ **Fix configuration** - Environment variables, credentials
4. ❌ **Re-run health check** - Verify fixes work

---

**Last Updated:** 2026-01-02  
**Version:** 1.0.0
