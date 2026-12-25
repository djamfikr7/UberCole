# Quick Reference

**Last Updated:** 2026-04-14

---

## Essential Commands

### Docker Compose

```bash
# Start all services
docker-compose up -d

# Stop all services
docker-compose stop

# View logs
docker-compose logs -f backend

# Restart service
docker-compose restart backend

# Rebuild service
docker-compose build backend && docker-compose up -d backend

# Remove everything
docker-compose down -v
```

---

## API Endpoints

### Base URL
```
https://localhost/api/v1
```

### Authentication
```bash
# Login
curl -X POST https://localhost/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"driver@example.com","password":"password"}'
```

### Geocoding
```bash
# Reverse geocode
curl "https://localhost/api/v1/geocoding/reverse?lat=-1.2833&lng=36.8167"
```

### Drivers
```bash
# Find nearby drivers
curl -H "Authorization: Bearer <token>" \
  "https://localhost/api/v1/drivers/nearby?lat=-1.2833&lng=36.8167"
```

### Trips
```bash
# Request trip
curl -X POST https://localhost/api/v1/trips/request \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"pickupLat":-1.2833,"pickupLng":36.8167,"destinationLat":-1.2921,"destinationLng":36.8219}'

# Get trip details
curl -H "Authorization: Bearer <token>" \
  "https://localhost/api/v1/trips/{trip-id}"

# Update trip state
curl -X PATCH https://localhost/api/v1/trips/{trip-id}/state \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"newState":"EN_ROUTE_TO_PICKUP"}'
```

---

## Database Queries

### Connect to PostgreSQL
```bash
docker exec -it uber_db_postgis psql -U admin -d uber_clone
```

### Common Queries
```sql
-- List all drivers
SELECT id, name, status, last_updated FROM drivers;

-- Find nearby drivers (spatial query)
SELECT 
    id, 
    name, 
    ST_Distance(
        current_location, 
        ST_SetSRID(ST_Point(36.8167, -1.2833), 4326)::geography
    ) as distance_meters
FROM drivers
WHERE ST_DWithin(
    current_location, 
    ST_SetSRID(ST_Point(36.8167, -1.2833), 4326)::geography, 
    5000
)
ORDER BY distance_meters;

-- List recent trips
SELECT id, state, created_at FROM trips ORDER BY created_at DESC LIMIT 10;

-- Check PostGIS version
SELECT PostGIS_Version();
```

---

## Redis Commands

### Connect to Redis
```bash
docker exec -it uber_redis redis-cli
```

### Common Commands
```redis
# Test connection
PING

# List all keys
KEYS *

# Get lock status
GET assign:driver:{driver-id}

# Check lock TTL
TTL assign:driver:{driver-id}

# Delete key
DEL assign:driver:{driver-id}

# Flush all data (DANGER!)
FLUSHALL
```

---

## Android Development

### Build & Install
```bash
cd android

# Build debug APK
./gradlew assembleDebug

# Install on device
./gradlew installDebug

# Run tests
./gradlew test
```

### ADB Commands
```bash
# List devices
adb devices

# Install APK
adb install app-debug.apk

# Launch app
adb shell am start -n com.uberclone92/.MainActivity

# View logs
adb logcat | grep UberClone92

# Simulate GPS
adb emu geo fix 36.8167 -1.2833

# Clear app data
adb shell pm clear com.uberclone92
```

---

## Backend Development

### Gradle Commands
```bash
cd backend

# Build
./gradlew build

# Run locally
./gradlew run

# Run tests
./gradlew test

# Generate coverage report
./gradlew jacocoTestReport

# Lint
./gradlew ktlintCheck
```

---

## Monitoring

### Service URLs

| Service | URL | Credentials |
|---------|-----|-------------|
| Backend API | https://localhost/api/v1 | JWT token |
| Prometheus | http://localhost:9090 | None |
| Grafana | http://localhost:3001 | admin/admin |
| Martin Tiles | http://localhost:3000 | None |
| Nominatim | http://localhost:8081 | None |
| Valhalla | http://localhost:8002 | None |

### Health Checks
```bash
# Backend
curl -k https://localhost/

# PostgreSQL
docker exec uber_db_postgis pg_isready -U admin

# Redis
docker exec uber_redis redis-cli PING

# Prometheus
curl http://localhost:9090/-/healthy
```

---

## Trip State Machine

```
REQUESTED → ASSIGNED → EN_ROUTE_TO_PICKUP → ARRIVED → IN_PROGRESS → COMPLETED
                                                                    ↓
                                                                CANCELLED
```

**Valid Transitions:**
- `REQUESTED` → `ASSIGNED`, `CANCELLED`
- `ASSIGNED` → `EN_ROUTE_TO_PICKUP`, `CANCELLED`
- `EN_ROUTE_TO_PICKUP` → `ARRIVED`, `CANCELLED`
- `ARRIVED` → `IN_PROGRESS`, `CANCELLED`
- `IN_PROGRESS` → `COMPLETED`, `CANCELLED`

---

## Environment Variables

### .env File
```bash
# Database
DB_USER=admin
DB_PASSWORD=uber92pass

# JWT
JWT_SECRET=your-super-secret-jwt-key

# Redis
REDIS_URL=redis://redis:6379
```

---

## File Locations

### Configuration
- Backend config: `backend/src/main/resources/application.conf`
- Nginx config: `infra/nginx/nginx.conf`
- Prometheus config: `infra/prometheus/prometheus.yml`
- Docker Compose: `docker-compose.yml`

### Source Code
- Backend: `backend/src/main/kotlin/com/uberclone92/`
- Android: `android/src/main/kotlin/com/uberclone92/`

### Documentation
- Specs: `specs92.md`
- Project instructions: `CLAUDE.md`
- Wiki: `wiki/`

---

## Troubleshooting

### Backend won't start
```bash
docker-compose logs backend
docker-compose restart db-postgis
docker-compose restart backend
```

### Database connection error
```bash
docker exec uber_db_postgis pg_isready -U admin
docker-compose restart db-postgis
```

### Android can't connect
- Emulator: Use `10.0.2.2` instead of `localhost`
- Physical device: Use host machine IP
- Trust self-signed certificate in OkHttpClient

### PostGIS not found
```bash
docker exec -it uber_db_postgis psql -U admin -d uber_clone \
  -c "CREATE EXTENSION IF NOT EXISTS postgis;"
```

---

## Git Workflow

```bash
# Create feature branch
git checkout -b feature/trip-cancellation

# Make changes and commit
git add .
git commit -m "feat: add trip cancellation logic"

# Push to remote
git push origin feature/trip-cancellation

# Create PR (via GitHub UI)
```

---

## Related Documentation

- [System Overview](./system-overview.md)
- [Backend API Reference](./backend-api.md)
- [Development Setup](./dev-setup.md)
- [Infrastructure Guide](./infrastructure.md)
