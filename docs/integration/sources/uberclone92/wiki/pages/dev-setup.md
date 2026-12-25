# Development Setup

**Last Updated:** 2026-04-14

---

## Prerequisites

### Required Software

| Tool | Version | Purpose |
|------|---------|---------|
| **Docker** | 20.10+ | Container runtime |
| **Docker Compose** | 2.0+ | Multi-container orchestration |
| **Git** | 2.30+ | Version control |
| **JDK** | 17+ | Kotlin compilation |
| **Gradle** | 8.0+ | Build tool (wrapper included) |
| **Android Studio** | Hedgehog+ | Android development |

### Optional Tools

| Tool | Purpose |
|------|---------|
| **IntelliJ IDEA** | Backend development (Kotlin) |
| **Postman** | API testing |
| **pgAdmin** | PostgreSQL GUI |
| **Redis Commander** | Redis GUI |

---

## Initial Setup

### 1. Clone Repository

```bash
git clone https://github.com/yourusername/UberClone92.git
cd UberClone92
```

---

### 2. Environment Configuration

Create `.env` file in project root:

```bash
cat > .env << 'EOF'
# Database
DB_USER=admin
DB_PASSWORD=uber92pass

# JWT
JWT_SECRET=your-super-secret-jwt-key-change-in-production

# Redis
REDIS_URL=redis://redis:6379
EOF
```

**Security:** Add `.env` to `.gitignore`

---

### 3. Generate SSL Certificates (Development)

```bash
mkdir -p infra/nginx/ssl
openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
  -keyout infra/nginx/ssl/server.key \
  -out infra/nginx/ssl/server.crt \
  -subj "/CN=localhost"
```

---

### 4. Start Infrastructure Services

```bash
# Start all services
docker-compose up -d

# Check status
docker-compose ps

# View logs
docker-compose logs -f
```

**Expected Output:**
```
✔ Container uber_db_postgis   Started
✔ Container uber_redis        Started
✔ Container uber_valhalla     Started
✔ Container uber_nominatim    Started
✔ Container uber_martin       Started
✔ Container uber_backend      Started
✔ Container uber_nginx        Started
✔ Container uber_prometheus   Started
✔ Container uber_grafana      Started
```

---

### 5. Verify Services

#### Backend API
```bash
curl -k https://localhost/api/v1/geocoding/reverse?lat=-1.2833\&lng=36.8167
```

**Expected:** `{"address":"..."}`

#### PostgreSQL
```bash
docker exec uber_db_postgis psql -U admin -d uber_clone -c "SELECT PostGIS_Version();"
```

**Expected:** PostGIS version info

#### Redis
```bash
docker exec uber_redis redis-cli PING
```

**Expected:** `PONG`

---

## Backend Development

### Project Structure

```
backend/
├── build.gradle.kts              # Dependencies
├── settings.gradle.kts           # Project settings
├── gradle.properties             # Gradle config
├── src/
│   ├── main/
│   │   ├── kotlin/com/uberclone92/
│   │   │   ├── Application.kt
│   │   │   ├── database/
│   │   │   ├── plugins/
│   │   │   └── service/
│   │   └── resources/
│   │       ├── application.conf
│   │       └── migrations/
│   └── test/
└── Dockerfile
```

---

### Build Backend

```bash
cd backend

# Build JAR
./gradlew build

# Run tests
./gradlew test

# Run locally (without Docker)
./gradlew run
```

---

### Hot Reload (Development)

Use Ktor's auto-reload feature:

```bash
# In backend/build.gradle.kts, add:
ktor {
    development {
        autoreload = true
        watchPaths = listOf("classes", "resources")
    }
}

# Run with auto-reload
./gradlew run --continuous
```

**Changes to `.kt` files trigger automatic recompilation.**

---

### IntelliJ IDEA Setup

1. **Open Project:** `File → Open → backend/`
2. **Import Gradle:** IntelliJ auto-detects `build.gradle.kts`
3. **Set JDK:** `File → Project Structure → SDK → 17`
4. **Run Configuration:**
   - Main class: `com.uberclone92.ApplicationKt`
   - VM options: `-Dio.ktor.development=true`
   - Environment variables: Load from `.env`

---

### Database Migrations

#### Manual Migration

```bash
# Connect to PostgreSQL
docker exec -it uber_db_postgis psql -U admin -d uber_clone

# Run migration SQL
\i /path/to/migration.sql

# Verify tables
\dt
```

#### Automated Migration (Planned)

Use Flyway or Liquibase:

```kotlin
// build.gradle.kts
plugins {
    id("org.flywaydb.flyway") version "9.16.0"
}

flyway {
    url = "jdbc:postgresql://localhost:5432/uber_clone"
    user = "admin"
    password = "uber92pass"
}
```

```bash
./gradlew flywayMigrate
```

---

## Android Development

### Android Studio Setup

1. **Open Project:** `File → Open → android/`
2. **Sync Gradle:** Click "Sync Now" when prompted
3. **SDK Setup:** `Tools → SDK Manager`
   - Install Android SDK 34
   - Install Android SDK Build-Tools 34.0.0
4. **Emulator:** `Tools → AVD Manager → Create Virtual Device`
   - Device: Pixel 6
   - System Image: Android 14 (API 34)
   - Enable GPS

---

### Build Android App

```bash
cd android

# Build debug APK
./gradlew assembleDebug

# Install on device
./gradlew installDebug

# Run tests
./gradlew test
```

**Output:** `android/build/outputs/apk/debug/android-debug.apk`

---

### Run on Emulator

```bash
# Start emulator
emulator -avd Pixel_6_API_34

# Install and launch
adb install android/build/outputs/apk/debug/android-debug.apk
adb shell am start -n com.uberclone92/.MainActivity
```

---

### Simulate GPS Location

```bash
# Set location (emulator)
adb emu geo fix 36.8167 -1.2833

# Or use Android Studio:
# Tools → Device Manager → Extended Controls → Location
```

---

### Connect to Local Backend

Update `ApiService.kt` base URL:

```kotlin
// For emulator (10.0.2.2 maps to host machine)
.baseUrl("https://10.0.2.2/")

// For physical device (use host IP)
.baseUrl("https://192.168.1.100/")
```

**Trust self-signed certificate:**

```kotlin
// OkHttpClient with trust manager (dev only)
val trustManager = object : X509TrustManager {
    override fun checkClientTrusted(chain: Array<X509Certificate>, authType: String) {}
    override fun checkServerTrusted(chain: Array<X509Certificate>, authType: String) {}
    override fun getAcceptedIssuers(): Array<X509Certificate> = arrayOf()
}

val sslContext = SSLContext.getInstance("TLS")
sslContext.init(null, arrayOf(trustManager), SecureRandom())

val client = OkHttpClient.Builder()
    .sslSocketFactory(sslContext.socketFactory, trustManager)
    .hostnameVerifier { _, _ -> true }
    .build()
```

---

## Testing

### Backend Unit Tests

```bash
cd backend

# Run all tests
./gradlew test

# Run specific test
./gradlew test --tests "TripServiceTest"

# Generate coverage report
./gradlew jacocoTestReport
```

**Coverage Report:** `backend/build/reports/jacoco/test/html/index.html`

---

### Backend Integration Tests

```kotlin
// src/test/kotlin/com/uberclone92/TripServiceIntegrationTest.kt
@Test
fun `findNearbyDrivers returns drivers within radius`() {
    // Setup: Insert test drivers
    transaction {
        Drivers.insert {
            it[id] = UUID.randomUUID()
            it[name] = "Test Driver"
            it[status] = "IDLE"
        }
        exec("UPDATE drivers SET current_location = ST_SetSRID(ST_Point(36.8167, -1.2833), 4326)::geography")
    }
    
    // Execute
    val result = tripService.findNearbyDrivers(-1.2833, 36.8167, 5000)
    
    // Verify
    assertTrue(result.isNotEmpty())
}
```

---

### Android Unit Tests

```bash
cd android

# Run unit tests
./gradlew test

# Run instrumentation tests (requires emulator)
./gradlew connectedAndroidTest
```

---

### API Testing with Postman

#### Import Collection

Create `postman_collection.json`:

```json
{
  "info": {
    "name": "UberClone92 API",
    "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"
  },
  "item": [
    {
      "name": "Login",
      "request": {
        "method": "POST",
        "url": "https://localhost/api/v1/auth/login",
        "body": {
          "mode": "raw",
          "raw": "{\"email\":\"driver@example.com\",\"password\":\"password\"}"
        }
      }
    },
    {
      "name": "Nearby Drivers",
      "request": {
        "method": "GET",
        "url": "https://localhost/api/v1/drivers/nearby?lat=-1.2833&lng=36.8167",
        "header": [
          {
            "key": "Authorization",
            "value": "Bearer {{jwt_token}}"
          }
        ]
      }
    }
  ]
}
```

**Import:** Postman → Import → Upload `postman_collection.json`

---

## Debugging

### Backend Debugging (IntelliJ)

1. **Set Breakpoint:** Click left gutter in code editor
2. **Debug Configuration:** Run → Debug 'Application'
3. **Attach Debugger:** Debugger connects on port 5005

**Remote Debugging (Docker):**

```yaml
# docker-compose.yml
backend:
  environment:
    JAVA_OPTS: "-agentlib:jdwp=transport=dt_socket,server=y,suspend=n,address=*:5005"
  ports:
    - "5005:5005"
```

**IntelliJ:** Run → Edit Configurations → Add Remote JVM Debug → Port 5005

---

### Android Debugging

1. **Enable USB Debugging:** Settings → Developer Options → USB Debugging
2. **Connect Device:** `adb devices`
3. **Run → Debug 'app':** Android Studio attaches debugger
4. **Logcat:** View → Tool Windows → Logcat

**Filter Logcat:**
```
tag:UberClone92
```

---

### Database Debugging

#### pgAdmin Setup

1. **Open:** http://localhost:5050 (if running pgAdmin container)
2. **Add Server:**
   - Host: `localhost`
   - Port: `5432`
   - Database: `uber_clone`
   - Username: `admin`
   - Password: `uber92pass`

#### Query Debugging

```sql
-- Check driver locations
SELECT id, name, ST_AsText(current_location), status FROM drivers;

-- Check trip states
SELECT id, state, created_at FROM trips ORDER BY created_at DESC LIMIT 10;

-- Spatial query test
SELECT 
    id, 
    name, 
    ST_Distance(
        current_location, 
        ST_SetSRID(ST_Point(36.8167, -1.2833), 4326)::geography
    ) as distance
FROM drivers
WHERE ST_DWithin(
    current_location, 
    ST_SetSRID(ST_Point(36.8167, -1.2833), 4326)::geography, 
    5000
);
```

---

## Common Issues

### Issue: Backend Won't Start

**Symptom:** `docker-compose up` fails for backend

**Solution:**
```bash
# Check database health
docker-compose ps db-postgis

# Wait for health check
docker-compose logs db-postgis | grep "ready to accept connections"

# Restart backend
docker-compose restart backend
```

---

### Issue: Android App Can't Connect

**Symptom:** Network error in Android app

**Solutions:**

1. **Check backend is running:**
   ```bash
   curl -k https://localhost/api/v1/geocoding/reverse?lat=-1.2833\&lng=36.8167
   ```

2. **Use correct IP for emulator:**
   - Emulator: `10.0.2.2`
   - Physical device: Host machine IP (e.g., `192.168.1.100`)

3. **Trust self-signed certificate** (see Android setup above)

4. **Check firewall:**
   ```bash
   sudo ufw allow 8080
   sudo ufw allow 443
   ```

---

### Issue: PostGIS Extension Not Found

**Symptom:** `ERROR: type "geography" does not exist`

**Solution:**
```bash
docker exec -it uber_db_postgis psql -U admin -d uber_clone -c "CREATE EXTENSION IF NOT EXISTS postgis;"
```

---

### Issue: Redis Connection Refused

**Symptom:** `Unable to connect to Redis`

**Solution:**
```bash
# Check Redis is running
docker-compose ps redis

# Test connection
docker exec uber_redis redis-cli PING

# Restart Redis
docker-compose restart redis
```

---

## Development Workflow

### Daily Workflow

1. **Start services:**
   ```bash
   docker-compose up -d
   ```

2. **Check logs:**
   ```bash
   docker-compose logs -f backend
   ```

3. **Make changes** in IntelliJ/Android Studio

4. **Test changes:**
   ```bash
   # Backend
   cd backend && ./gradlew test
   
   # Android
   cd android && ./gradlew test
   ```

5. **Commit:**
   ```bash
   git add .
   git commit -m "feat: add trip cancellation logic"
   git push
   ```

6. **Stop services:**
   ```bash
   docker-compose stop
   ```

---

### Feature Development (GSD Workflow)

```bash
# 1. Discuss phase requirements
/gsd:discuss-phase "Implement trip cancellation"

# 2. Create plan
/gsd:plan-phase

# 3. Execute plan
/gsd:execute-phase

# 4. Verify implementation
/gsd:verify-work
```

---

## Performance Profiling

### Backend Profiling

Use VisualVM or JProfiler:

```bash
# Enable JMX
export JAVA_OPTS="-Dcom.sun.management.jmxremote \
  -Dcom.sun.management.jmxremote.port=9010 \
  -Dcom.sun.management.jmxremote.authenticate=false \
  -Dcom.sun.management.jmxremote.ssl=false"

./gradlew run
```

**Connect VisualVM:** `localhost:9010`

---

### Android Profiling

Android Studio → Run → Profile 'app'

**Metrics:**
- CPU usage
- Memory allocation
- Network activity
- Battery consumption

---

## Code Quality

### Linting (Backend)

```bash
# Kotlin linter
./gradlew ktlintCheck

# Auto-fix
./gradlew ktlintFormat
```

---

### Linting (Android)

```bash
# Android Lint
./gradlew lint

# Report: android/build/reports/lint-results.html
```

---

## Related Documentation

- [Infrastructure Guide](./infrastructure.md)
- [Backend API Reference](./backend-api.md)
- [Android Client Guide](./android-client.md)
- [Testing Strategy](./testing.md)
