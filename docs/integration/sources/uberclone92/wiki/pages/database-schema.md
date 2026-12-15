# Database Schema

**Last Updated:** 2026-04-14  
**Database:** PostgreSQL 15 + PostGIS 3.4  
**ORM:** Exposed (Kotlin)

---

## Schema Overview

The database uses **PostGIS** for spatial data types and queries. All location columns use `GEOGRAPHY(POINT, 4326)` for accurate spherical distance calculations.

---

## Tables

### `drivers`

Stores driver profiles and real-time location.

```sql
CREATE TABLE drivers (
    id UUID PRIMARY KEY,
    name TEXT NOT NULL,
    current_location GEOGRAPHY(POINT, 4326),
    status TEXT DEFAULT 'IDLE',
    last_updated TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_drivers_location ON drivers USING GIST(current_location);
```

**Columns:**

| Column | Type | Nullable | Description |
|--------|------|----------|-------------|
| `id` | UUID | NO | Primary key |
| `name` | TEXT | NO | Driver full name |
| `current_location` | GEOGRAPHY(POINT, 4326) | YES | Current GPS coordinates |
| `status` | TEXT | NO | Driver availability status |
| `last_updated` | TIMESTAMPTZ | NO | Last location update timestamp |

**Status Values:**
- `IDLE` — Available for assignment
- `ASSIGNED` — Trip assigned, not yet started
- `BUSY` — Currently on a trip
- `OFFLINE` — Not accepting trips

**Indexes:**
- `PRIMARY KEY (id)`
- `GIST (current_location)` — For spatial proximity queries

**Exposed Definition:**
```kotlin
object Drivers : Table("drivers") {
    val id = uuid("id")
    val name = text("name")
    val status = text("status").default("IDLE")
    val lastUpdated = timestampWithTimeZone("last_updated")
    // current_location managed via raw SQL
    override val primaryKey = PrimaryKey(id)
}
```

---

### `riders`

Stores passenger profiles.

```sql
CREATE TABLE riders (
    id UUID PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL
);
```

**Columns:**

| Column | Type | Nullable | Description |
|--------|------|----------|-------------|
| `id` | UUID | NO | Primary key |
| `name` | TEXT | NO | Passenger full name |
| `email` | TEXT | NO | Unique email address |

**Indexes:**
- `PRIMARY KEY (id)`
- `UNIQUE (email)`

**Exposed Definition:**
```kotlin
object Riders : Table("riders") {
    val id = uuid("id")
    val name = text("name")
    val email = text("email").uniqueIndex()
    override val primaryKey = PrimaryKey(id)
}
```

---

### `trips`

Stores trip records with pickup/destination locations.

```sql
CREATE TABLE trips (
    id UUID PRIMARY KEY,
    rider_id UUID REFERENCES riders(id),
    driver_id UUID REFERENCES drivers(id),
    pickup_location GEOGRAPHY(POINT, 4326) NOT NULL,
    destination_location GEOGRAPHY(POINT, 4326) NOT NULL,
    fare_estimate NUMERIC(10, 2),
    state TEXT DEFAULT 'REQUESTED',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
```

**Columns:**

| Column | Type | Nullable | Description |
|--------|------|----------|-------------|
| `id` | UUID | NO | Primary key |
| `rider_id` | UUID | NO | Foreign key to `riders.id` |
| `driver_id` | UUID | YES | Foreign key to `drivers.id` (null until assigned) |
| `pickup_location` | GEOGRAPHY(POINT, 4326) | NO | Pickup coordinates |
| `destination_location` | GEOGRAPHY(POINT, 4326) | NO | Destination coordinates |
| `fare_estimate` | NUMERIC(10, 2) | YES | Estimated fare in local currency |
| `state` | TEXT | NO | Current trip state |
| `created_at` | TIMESTAMPTZ | NO | Trip creation timestamp |

**State Values:**
- `REQUESTED` — Passenger requested, no driver assigned
- `ASSIGNED` — Driver assigned, not yet moving
- `EN_ROUTE_TO_PICKUP` — Driver heading to pickup location
- `ARRIVED` — Driver arrived at pickup
- `IN_PROGRESS` — Trip in progress (passenger onboard)
- `COMPLETED` — Trip finished successfully
- `CANCELLED` — Trip cancelled by passenger or driver

**Indexes:**
- `PRIMARY KEY (id)`
- Foreign keys on `rider_id` and `driver_id`

**Exposed Definition:**
```kotlin
object Trips : Table("trips") {
    val id = uuid("id")
    val riderId = uuid("rider_id").references(Riders.id)
    val driverId = uuid("driver_id").references(Drivers.id).nullable()
    val fareEstimate = decimal("fare_estimate", 10, 2).nullable()
    val state = text("state").default("REQUESTED")
    val createdAt = timestampWithTimeZone("created_at")
    // pickup_location / destination_location managed via raw SQL
    override val primaryKey = PrimaryKey(id)
}
```

---

## Spatial Queries

### Find Nearby Drivers

Uses `ST_DWithin` for efficient radius search with GIST index.

```sql
SELECT 
    id, 
    name, 
    ST_Distance(current_location, ST_MakePoint($lng, $lat)::geography) as distance
FROM drivers
WHERE status = 'IDLE' 
AND ST_DWithin(current_location, ST_MakePoint($lng, $lat)::geography, $radiusMeters)
ORDER BY distance ASC
LIMIT 10;
```

**Parameters:**
- `$lat` — Passenger latitude
- `$lng` — Passenger longitude
- `$radiusMeters` — Search radius (default: 5000)

**Performance:**
- Uses GIST index on `current_location`
- Typical query time: <10ms for 10k drivers

**Kotlin Implementation:**
```kotlin
fun findNearbyDrivers(lat: Double, lng: Double, radiusInMeters: Int = 5000): List<NearbyDriver> {
    return transaction {
        val ridersPoint = "ST_SetSRID(ST_Point($lng, $lat), 4326)"
        val query = """
            SELECT id, name, ST_Distance(current_location, $ridersPoint::geography) as distance
            FROM drivers
            WHERE status = 'IDLE' 
            AND ST_DWithin(current_location, $ridersPoint::geography, $radiusInMeters)
            ORDER BY distance ASC
            LIMIT 10
        """.trimIndent()

        val result = mutableListOf<NearbyDriver>()
        exec(query) { rs ->
            while (rs.next()) {
                result.add(
                    NearbyDriver(
                        UUID.fromString(rs.getString("id")),
                        rs.getString("name"),
                        rs.getDouble("distance")
                    )
                )
            }
        }
        result
    }
}
```

---

### Calculate Trip Distance

```sql
SELECT ST_Distance(
    ST_MakePoint($pickupLng, $pickupLat)::geography,
    ST_MakePoint($destLng, $destLat)::geography
) as distance_meters;
```

**Returns:** Distance in meters (straight-line, not road distance)

---

### Update Driver Location

```sql
UPDATE drivers
SET 
    current_location = ST_SetSRID(ST_Point($lng, $lat), 4326)::geography,
    last_updated = CURRENT_TIMESTAMP
WHERE id = $driverId;
```

**Frequency:** Every 2-5 seconds during active trips

---

## Migrations

### V1__Initial_Schema.sql

Located at: `backend/src/main/resources/migrations/V1__Initial_Schema.sql`

```sql
-- Enable PostGIS extension
CREATE EXTENSION IF NOT EXISTS postgis;

-- Drivers Table
CREATE TABLE IF NOT EXISTS drivers (
    id UUID PRIMARY KEY,
    name TEXT NOT NULL,
    current_location GEOGRAPHY(POINT, 4326),
    status TEXT DEFAULT 'IDLE',
    last_updated TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Riders Table
CREATE TABLE IF NOT EXISTS riders (
    id UUID PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL
);

-- Trips Table
CREATE TABLE IF NOT EXISTS trips (
    id UUID PRIMARY KEY,
    rider_id UUID REFERENCES riders(id),
    driver_id UUID REFERENCES drivers(id),
    pickup_location GEOGRAPHY(POINT, 4326) NOT NULL,
    destination_location GEOGRAPHY(POINT, 4326) NOT NULL,
    fare_estimate NUMERIC(10, 2),
    state TEXT DEFAULT 'REQUESTED',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Index for spatial proximity queries
CREATE INDEX IF NOT EXISTS idx_drivers_location ON drivers USING GIST(current_location);
```

**Migration Tool:** Manual execution (Flyway/Liquibase planned)

---

## Database Initialization

Handled in `Database.kt`:

```kotlin
object DatabaseFactory {
    fun Application.init() {
        val url = environment.config.property("db.url").getString()
        val user = environment.config.property("db.user").getString()
        val password = environment.config.property("db.password").getString()

        Database.connect(
            url = url,
            driver = "org.postgresql.Driver",
            user = user,
            password = password
        )

        transaction {
            // PostGIS extension (must exist before spatial columns)
            exec("CREATE EXTENSION IF NOT EXISTS postgis")

            // Create tables (spatial columns managed via raw SQL migration)
            SchemaUtils.createMissingTablesAndColumns(Drivers, Riders, Trips)
        }
    }
}
```

---

## Connection Configuration

From `application.conf`:

```hocon
db {
    url = "jdbc:postgresql://db-postgis:5432/uber_clone"
    url = ${?DB_URL}
    user = "admin"
    user = ${?DB_USER}
    password = "uber92pass"
    password = ${?DB_PASSWORD}
}
```

**Environment Variables:**
- `DB_URL` — JDBC connection string
- `DB_USER` — Database username
- `DB_PASSWORD` — Database password

---

## Performance Considerations

### Indexes
- **GIST on `drivers.current_location`** — Critical for proximity queries
- **UNIQUE on `riders.email`** — Fast login lookups
- **Foreign keys** — Automatic indexes on `rider_id`, `driver_id`

### Query Optimization
- Use `ST_DWithin` instead of `ST_Distance < X` (uses index)
- Limit result sets (e.g., `LIMIT 10` for nearby drivers)
- Use `GEOGRAPHY` type for accurate distance (not `GEOMETRY`)

### Connection Pooling
- **Status:** 🔴 Not configured
- **Planned:** HikariCP with 10-20 connections

---

## Backup Strategy

**Status:** 🔴 Not implemented

**Planned:**
- Daily `pg_dump` to `/infra/db/backups/`
- 7-day retention
- Point-in-time recovery with WAL archiving

---

## Future Schema Changes

### Planned Tables
- `users` — Unified auth table (drivers + riders)
- `payments` — Transaction records
- `ratings` — Trip ratings and reviews
- `driver_earnings` — Financial tracking

### Planned Columns
- `trips.actual_fare` — Final fare after trip completion
- `trips.route_polyline` — Encoded route path
- `drivers.rating` — Average driver rating
- `drivers.vehicle_info` — Car model, plate number

---

## Related Documentation

- [Backend API Reference](./backend-api.md)
- [Trip State Machine](./trip-state-machine.md)
- [Geospatial Services](./geospatial-services.md)

---

## Implementation Files

- [Database.kt](../../backend/src/main/kotlin/com/uberclone92/database/Database.kt)
- [V1__Initial_Schema.sql](../../backend/src/main/resources/migrations/V1__Initial_Schema.sql)
- [TripService.kt](../../backend/src/main/kotlin/com/uberclone92/service/TripService.kt)
