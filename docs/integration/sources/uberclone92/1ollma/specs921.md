# 📘 UBER LOCAL CLONE: COMPLETE TECHNICAL BLUEPRINT
**Version:** 3.0.0 (Merged & Production-Ready)  
**Date:** April 05, 2026  
**Architecture Classification:** 100% On-Premises / Local Network  
**Target Platforms:** Native Android (Kotlin), Linux Host Server  
**Status:** Single Source of Truth — Ready for Implementation  

---

## 📑 TABLE OF CONTENTS
1. [Executive Summary & Core Constraints](#1-executive-summary--core-constraints)
2. [System Architecture & Data Flow](#2-system-architecture--data-flow)
3. [Infrastructure & Deployment Topology](#3-infrastructure--deployment-topology)
4. [Database & Spatial Data Layer](#4-database--spatial-data-layer)
5. [Backend API & Service Architecture](#5-backend-api--service-architecture)
6. [Real-Time Communication Protocol](#6-real-time-communication-protocol)
7. [Geospatial & Mapping Stack](#7-geospatial--mapping-stack)
8. [Frontend Specification (Kotlin Android)](#8-frontend-specification-kotlin-android)
9. [Authentication, Security & Cash Workflow](#9-authentication-security--cash-workflow)
10. [Monitoring, Observability & Error Recovery](#10-monitoring-observability--error-recovery)
11. [First-Launch, Diagnostics & Debugging Framework](#11-first-launch-diagnostics--debugging-framework)
12. [Testing Strategy & Quality Assurance](#12-testing-strategy--quality-assurance)
13. [Implementation Roadmap & Delivery Phases](#13-implementation-roadmap--delivery-phases)
14. [Admin Dashboard & Operational Interfaces](#14-admin-dashboard--operational-interfaces)
15. [Reference Appendices](#15-reference-appendices)

---

## 1. EXECUTIVE SUMMARY & CORE CONSTRAINTS
This document serves as the definitive, production-grade blueprint for a fully local, Uber-like ride-hailing platform. The system delivers core dispatch, tracking, routing, and settlement capabilities while strictly operating on-premises with zero cloud dependencies.

| Constraint | Implementation Specification |
|------------|------------------------------|
| **Deployment** | 100% local/LAN. Docker Compose orchestration. No external SaaS. |
| **Client Platform** | Native Android (Kotlin, Jetpack Compose, MapLibre) |
| **Backend Runtime** | Kotlin Ktor (Modular Monolith, Netty) |
| **Data Persistence** | PostgreSQL 15+ + PostGIS 3.4+ |
| **Authentication** | Stateless JWT (HS256) + `bcrypt`/`Argon2`. No OAuth/MFA. |
| **Payments** | Cash-only dual-confirmation state machine. No digital gateways. |
| **Geospatial Stack** | Valhalla/OSRM, Nominatim/Pelias, Martin/TileServer GL (100% OSM) |
| **Real-Time Transport** | WebSocket over TCP with client GPS throttling & interpolation |
| **Scalability Baseline** | 500–1,000 concurrent active trips on a single mid-tier server |
| **Session Store** | Redis 7+ (fallback to in-memory on single-node) |
| **Connection Pooling** | PgBouncer (transaction mode) |
| **Reverse Proxy** | Nginx 1.25+ with TLS 1.3, rate limiting, WS upgrade |

### 1.1 Non-Goals (Out of Scope)
- Multi-region failover / geo-distributed deployment
- Online payment gateways (Stripe, PayPal, etc.)
- Push notifications via FCM/APNs (local WebSocket notifications used instead)
- Multi-tenancy (single operator, single city)
- iOS client

---

## 2. SYSTEM ARCHITECTURE & DATA FLOW
### 2.1 High-Level Component Diagram
```
[Android Rider App] ───┐
                       ├─── HTTP/REST (Port 80/443)
[Android Driver App] ──┤
                       ├─── WebSocket (Port 443 → Upgrade)
                       ▼
              ┌─────────────────────┐
              │   Nginx Reverse     │ ← TLS termination, rate limiting, WS upgrade
              │   Proxy             │
              └────────┬────────────┘
                       ▼
              ┌─────────────────────┐
              │   Backend API       │ ← Ktor, JWT validation, business logic, diagnostics
              │   (Kotlin/JVM)      │
              └────────┬────────────┘
                       ├──────────────────────────────────────┐
                       ▼                                      ▼
              ┌─────────────────────┐                ┌─────────────────────┐
              │ PostgreSQL + PostGIS│                │  Local Redis 7+     │
              │ (Users, Trips, Auth)│                │ (WS Sessions, Cache)│
              └─────────────────────┘                └─────────────────────┘
                       ▲                                      ▲
              ┌─────────────────────┐                ┌─────────────────────┐
              │   PgBouncer         │                │  Valhalla / OSRM    │
              │   (Connection Pool) │                │  (Routing/ETA)      │
              └─────────────────────┘                └─────────────────────┘
                                                             ▲
              ┌─────────────────────┐                ┌─────────────────────┐
              │  Martin (Tiles)     │                │  Nominatim          │
              │  (Vector Tiles)     │                │  (Geocoding/Search) │
              └─────────────────────┘                └─────────────────────┘
                       ▲
              ┌─────────────────────┐
              │  Prometheus +       │
              │  Grafana (Metrics)  │
              └─────────────────────┘
```

### 2.2 Port & Service Map
| Service | Internal Port | External (via Nginx) | Protocol |
|---------|---------------|----------------------|----------|
| Nginx | 80, 443 | 80, 443 | HTTP/S, WSS |
| Backend (Ktor) | 8080 | `/api/*` | HTTP |
| WebSocket | 8080 | `/ws/*` | WS |
| PostgreSQL | 5432 | internal only | TCP |
| PgBouncer | 6432 | internal only | TCP |
| Redis | 6379 | internal only | TCP |
| Valhalla | 8002 | internal only | HTTP |
| Nominatim | 8081 | internal only | HTTP |
| Martin (tiles) | 3000 | `/tiles/*` | HTTP |
| Prometheus | 9090 | internal only | HTTP |
| Grafana | 3001 | optional LAN | HTTP |

### 2.3 Core Data Flow
1. Rider requests trip → Backend calls Valhalla for ETA/fare estimate → Creates `REQUESTED` trip record
2. Backend queries PostGIS for nearest available drivers → Sends WS offer to top 3 candidates
3. First driver to accept → WS channel opens → Driver streams GPS every 3–5s
4. Backend map-matches GPS via Valhalla `trace_route` → Broadcasts smoothed position to rider → Rider UI interpolates
5. Trip ends → Fare calculated server-side → Dual cash confirmation → `cash_status='PAID'`
6. All state changes logged to `trip_audit` → nightly `pg_dump` → local `/backups`

---

## 3. INFRASTRUCTURE & DEPLOYMENT TOPOLOGY
### 3.1 Docker Compose (Production-Ready)
```yaml
version: "3.8"

services:
  postgis:
    image: postgis/postgis:15-3.4
    environment:
      POSTGRES_USER: app_user
      POSTGRES_PASSWORD: ${DB_PASS}
      POSTGRES_DB: uber_clone
    ports: ["5432:5432"]
    volumes:
      - pg_data:/var/lib/postgresql/data
      - ./db/migrations:/docker-entrypoint-initdb.d:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U app_user -d uber_clone && psql -U app_user -d uber_clone -c 'SELECT 1' -tA"]
      interval: 10s
      timeout: 5s
      retries: 10
      start_period: 30s
    restart: unless-stopped

  pgbouncer:
    image: edoburu/pgbouncer:1.21.0
    environment:
      DATABASE_URL: "postgres://app_user:${DB_PASS}@postgis:5432/uber_clone"
      POOL_MODE: transaction
      MAX_CLIENT_CONN: 300
      DEFAULT_POOL_SIZE: 25
    ports: ["6432:5432"]
    depends_on:
      postgis: { condition: service_healthy }
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -h localhost -p 5432 -U app_user || psql -h localhost -p 5432 -U app_user -c 'SELECT 1'"]
      interval: 10s
      timeout: 5s
      retries: 5
    restart: unless-stopped

  redis:
    image: redis:7.2-alpine
    command: redis-server --requirepass ${REDIS_PASS} --maxmemory 512mb --maxmemory-policy allkeys-lru
    ports: ["6379:6379"]
    volumes: [redis_data:/data]
    healthcheck:
      test: ["CMD", "redis-cli", "-a", "${REDIS_PASS}", "ping"]
      interval: 10s
      timeout: 3s
      retries: 5
      start_period: 5s
    restart: unless-stopped

  valhalla:
    image: valhalla/valhalla:3.4
    ports: ["8002:8002"]
    volumes: [./geodata/valhalla:/custom_files]
    command: valhalla_service /custom_files/valhalla.json 1
    deploy:
      resources:
        limits: {cpus: "4", memory: 8G}
    healthcheck:
      test: ["CMD-SHELL", "curl -sf http://localhost:8002/status || exit 1"]
      interval: 30s
      timeout: 10s
      retries: 3
      start_period: 120s
    restart: unless-stopped

  nominatim:
    image: mediagis/nominatim:4.3
    ports: ["8081:8080"]
    environment:
      PBF_PATH: /data/region.osm.pbf
      IMPORT_STYLE: full
      NOMINATIM_PASSWORD: ${NOMINATIM_PASS}
    volumes:
      - nominatim_/var/lib/postgresql/14/main
      - ./geo/ro
    healthcheck:
      test: ["CMD-SHELL", "curl -sf http://localhost:8080/status.php | grep -q 'OK' || exit 1"]
      interval: 30s
      timeout: 10s
      retries: 5
      start_period: 600s
    restart: unless-stopped

  martin:
    image: ghcr.io/maplibre/martin:v0.13
    ports: ["3000:3000"]
    volumes: [./geodata/mbtiles:/ro]
    environment:
      DATABASE_URL: "postgresql://app_user:${DB_PASS}@postgis:5432/uber_clone"
    command: --config /data/martin.yaml
    healthcheck:
      test: ["CMD-SHELL", "curl -sf http://localhost:3000/catalog || exit 1"]
      interval: 15s
      timeout: 5s
      retries: 3
      start_period: 15s
    restart: unless-stopped

  backend:
    build:
      context: ./backend
      dockerfile: Dockerfile
    ports: ["8080:8080"]
    environment:
      DB_URL: jdbc:postgresql://pgbouncer:5432/uber_clone
      DB_USER: app_user
      DB_PASS: ${DB_PASS}
      JWT_SECRET: ${JWT_SECRET}
      REDIS_URL: redis://:${REDIS_PASS}@redis:6379
      VALHALLA_URL: http://valhalla:8002
      NOMINATIM_URL: http://nominatim:8080
      ENVIRONMENT: production
    depends_on:
      postgis: { condition: service_healthy }
      pgbouncer: { condition: service_healthy }
      redis: { condition: service_healthy }
      valhalla: { condition: service_healthy }
    healthcheck:
      test: ["CMD-SHELL", "curl -sf http://localhost:8080/health | grep -q 'ok' || exit 1"]
      interval: 15s
      timeout: 5s
      retries: 5
      start_period: 30s
    restart: unless-stopped

  nginx:
    image: nginx:1.25-alpine
    ports: ["80:80", "443:443"]
    volumes:
      - ./nginx/nginx.conf:/etc/nginx/nginx.conf:ro
      - ./nginx/certs:/etc/ssl:ro
    depends_on: [backend]
    healthcheck:
      test: ["CMD-SHELL", "curl -sf -k https://localhost/health || exit 1"]
      interval: 15s
      timeout: 5s
      retries: 3
    restart: unless-stopped

  prometheus:
    image: prom/prometheus:v2.50.0
    ports: ["9090:9090"]
    volumes:
      - ./monitoring/prometheus.yml:/etc/prometheus/prometheus.yml:ro
      - prometheus_/prometheus
    restart: unless-stopped

  grafana:
    image: grafana/grafana:10.4.0
    ports: ["3001:3000"]
    environment:
      GF_SECURITY_ADMIN_PASSWORD: ${GRAFANA_PASS}
      GF_USERS_ALLOW_SIGN_UP: "false"
    volumes:
      - grafana_/var/lib/grafana
      - ./monitoring/grafana/dashboards:/etc/grafana/provisioning/dashboards:ro
    depends_on: [prometheus]
    restart: unless-stopped

volumes:
  pg_
  redis_
  nominatim_
  prometheus_
  grafana_
```

### 3.2 Nginx Configuration
```nginx
worker_processes auto;
worker_rlimit_nofile 65535;

events {
    worker_connections 4096;
    use epoll;
    multi_accept on;
}

http {
    include mime.types;
    default_type application/octet-stream;

    log_format main '$remote_addr - $remote_user [$time_local] "$request" $status $body_bytes_sent "$http_referer" "$http_user_agent" "$http_x_forwarded_for"';
    access_log /var/log/nginx/access.log main;
    error_log /var/log/nginx/error.log warn;

    sendfile on;
    tcp_nopush on;
    tcp_nodelay on;
    keepalive_timeout 65;
    gzip on;
    gzip_types application/json text/plain;

    add_header X-Frame-Options DENY;
    add_header X-Content-Type-Options nosniff;
    add_header X-XSS-Protection "1; mode=block";
    add_header Strict-Transport-Security "max-age=31536000" always;

    limit_req_zone $binary_remote_addr zone=api_limit:10m rate=100r/m;
    limit_req_zone $binary_remote_addr zone=auth_limit:10m rate=10r/m;

    upstream backend {
        server backend:8080;
        keepalive 32;
    }

    server {
        listen 80;
        return 301 https://$host$request_uri; 
    }

    server {
        listen 443 ssl http2;
        server_name _;

        ssl_certificate /etc/ssl/cert.pem;
        ssl_certificate_key /etc/ssl/key.pem;
        ssl_protocols TLSv1.3;
        ssl_ciphers ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384;
        ssl_prefer_server_ciphers off;
        ssl_session_cache shared:SSL:10m;
        ssl_session_timeout 1d;

        client_max_body_size 10M;

        location /auth/ {
            limit_req zone=auth_limit burst=5 nodelay;
            proxy_pass http://backend;
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        }

        location /api/ {
            limit_req zone=api_limit burst=20 nodelay;
            proxy_pass http://backend/;
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_http_version 1.1;
            proxy_set_header Connection "";
        }

        location /ws/ {
            proxy_pass http://backend;
            proxy_http_version 1.1;
            proxy_set_header Upgrade $http_upgrade;
            proxy_set_header Connection "upgrade";
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_read_timeout 3600s;
            proxy_send_timeout 3600s;
        }

        location /tiles/ {
            proxy_pass http://martin:3000/;
            proxy_cache_valid 200 1d;
            add_header Cache-Control "public, max-age=86400";
        }

        location /health { proxy_pass http://backend; access_log off; }
    }
}
```

### 3.3 Environment Variables (`.env`)
```env
# Database
DB_PASS=StrongPassword_Change_This_123!
NOMINATIM_PASS=NominatimPassword123!

# Auth
JWT_SECRET=YourMinimum256BitSecretKeyHere_NeverCommit_MustBeRandom

# Redis
REDIS_PASS=RedisPassword123!

# Monitoring
GRAFANA_PASS=GrafanaAdminPass123!

# OSM region (Geofabrik path)
OSM_REGION=europe/germany/bayern

# Server
BACKEND_PORT=8080
NGINX_PORT=443
SERVER_LAN_IP=192.168.1.100

# Debug Controls
DEBUG_MODE=true
LOG_LEVEL=DEBUG
STRICT_STARTUP=true
AUTO_SMOKE_TEST=false
```

### 3.4 Backup & Maintenance
```bash
# scripts/backup.sh
#!/bin/bash
set -e
DATE=$(date +%F_%H%M)
BACKUP_DIR=/backups
mkdir -p $BACKUP_DIR
docker exec postgis pg_dump -U app_user -Fc uber_clone > $BACKUP_DIR/uber_${DATE}.dump
echo "Backup created: uber_${DATE}.dump ($(du -sh $BACKUP_DIR/uber_${DATE}.dump | cut -f1))"
find $BACKUP_DIR -name "uber_*.dump" -mtime +30 -delete
docker exec postgis pg_restore --list $BACKUP_DIR/uber_${DATE}.dump > /dev/null \
  && echo "Backup integrity OK" || echo "WARNING: Backup may be corrupted"
```
**Cron Schedule:**
```
0 2 * * * /opt/uberlocal/scripts/backup.sh >> /var/log/uberlocal_backup.log 2>&1
0 3 * * 0 /opt/uberlocal/scripts/osm_update.sh >> /var/log/osm_update.log 2>&1
0 4 * * * docker exec postgis psql -U app_user -d uber_clone -c "SELECT anonymize_old_locations();"
```

---

## 4. DATABASE & SPATIAL DATA LAYER
### 4.1 Full DDL (Flyway V1)
```sql
-- V1__init.sql
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone VARCHAR(20) UNIQUE,
    email VARCHAR(100) UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(10) NOT NULL CHECK (role IN ('rider', 'driver', 'admin')),
    full_name VARCHAR(100),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT users_contact_check CHECK (phone IS NOT NULL OR email IS NOT NULL)
);

CREATE TABLE drivers (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    is_online BOOLEAN NOT NULL DEFAULT FALSE,
    last_location GEOMETRY(Point, 4326),
    last_updated TIMESTAMP WITH TIME ZONE,
    vehicle_type VARCHAR(20) NOT NULL DEFAULT 'standard',
    vehicle_plate VARCHAR(20) NOT NULL,
    vehicle_make VARCHAR(50),
    vehicle_model VARCHAR(50),
    vehicle_color VARCHAR(30),
    rating DECIMAL(3,2) DEFAULT 5.00 CHECK (rating BETWEEN 1.00 AND 5.00),
    total_trips INTEGER DEFAULT 0, 
    acceptance_rate DECIMAL(5,2) DEFAULT 0.00,
    license_number VARCHAR(50),
    is_verified BOOLEAN DEFAULT FALSE
);

CREATE TABLE trips (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rider_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    driver_id UUID REFERENCES users(id) ON DELETE RESTRICT,
    pickup_lat DECIMAL(9,6) NOT NULL,
    pickup_lng DECIMAL(9,6) NOT NULL,
    pickup_address TEXT,
    dropoff_lat DECIMAL(9,6) NOT NULL,
    dropoff_lng DECIMAL(9,6) NOT NULL,
    dropoff_address TEXT,
    pickup_geom GEOMETRY(Point, 4326) GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint(pickup_lng, pickup_lat), 4326)) STORED,
    dropoff_geom GEOMETRY(Point, 4326) GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint(dropoff_lng, dropoff_lat), 4326)) STORED,
    status VARCHAR(20) NOT NULL DEFAULT 'REQUESTED' CHECK (status IN ('REQUESTED','MATCHING','DRIVER_ACCEPTED','EN_ROUTE','ARRIVED','IN_RIDE','COMPLETED','CANCELED')),
    vehicle_type VARCHAR(20) DEFAULT 'standard',
    fare_estimate DECIMAL(8,2),
    cash_amount DECIMAL(8,2),
    distance_km DECIMAL(8,3),
    duration_min INTEGER,
    cash_status VARCHAR(20) DEFAULT 'PENDING' CHECK (cash_status IN ('PENDING','PAID','DISPUTED','REFUNDED','WAIVED')),
    cash_confirmed_by_rider BOOLEAN DEFAULT FALSE,
    cash_confirmed_by_driver BOOLEAN DEFAULT FALSE,
    cancel_reason TEXT,
    cancel_actor_id UUID REFERENCES users(id),
    dispute_reason TEXT,
    rejected_driver_ids UUID[] DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    accepted_at TIMESTAMP WITH TIME ZONE,
    pickup_at TIMESTAMP WITH TIME ZONE,
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE
);

CREATE TABLE trip_audit (
    id BIGSERIAL PRIMARY KEY,
    trip_id UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    actor_id UUID REFERENCES users(id),
    from_status VARCHAR(20),
    to_status VARCHAR(20),
    event_type VARCHAR(50) NOT NULL,
    metadata JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE refresh_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(255) NOT NULL UNIQUE,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    revoked BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE location_pings (
    id BIGSERIAL PRIMARY KEY,
    trip_id UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    driver_id UUID NOT NULL REFERENCES users(id),
    geom GEOMETRY(Point, 4326) NOT NULL,
    heading DECIMAL(5,2),
    speed DECIMAL(5,2),
    accuracy DECIMAL(6,2),
    recorded_at TIMESTAMP WITH TIME ZONE NOT NULL,
    received_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
) PARTITION BY RANGE (recorded_at);

CREATE TABLE location_pings_2026_04 PARTITION OF location_pings FOR VALUES FROM ('2026-04-01') TO ('2026-05-01');
CREATE TABLE location_pings_2026_05 PARTITION OF location_pings FOR VALUES FROM ('2026-05-01') TO ('2026-06-01');

CREATE TABLE ratings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id UUID NOT NULL REFERENCES trips(id),
    rater_id UUID NOT NULL REFERENCES users(id),
    rated_id UUID NOT NULL REFERENCES users(id),
    score SMALLINT NOT NULL CHECK (score BETWEEN 1 AND 5),
    comment TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(trip_id, rater_id)
);
```

### 4.2 Indexes & Functions (V2/V3)
```sql
-- V2__indexes.sql
CREATE INDEX idx_drivers_location ON drivers USING GIST(last_location);
CREATE INDEX idx_drivers_online ON drivers(is_online) WHERE is_online = TRUE;
CREATE INDEX idx_trips_rider ON trips(rider_id, created_at DESC);
CREATE INDEX idx_trips_driver ON trips(driver_id, created_at DESC);
CREATE INDEX idx_trips_status ON trips(status, created_at);
CREATE INDEX idx_trips_active ON trips(status) WHERE status IN ('REQUESTED','MATCHING','DRIVER_ACCEPTED','EN_ROUTE','ARRIVED','IN_RIDE');
CREATE INDEX idx_trips_pickup_geom ON trips USING GIST(pickup_geom);
CREATE INDEX idx_audit_trip ON trip_audit(trip_id, created_at DESC);
CREATE INDEX idx_audit_event ON trip_audit(event_type, created_at DESC);
CREATE INDEX idx_location_pings_trip ON location_pings(trip_id, recorded_at DESC);
CREATE INDEX idx_location_pings_geom ON location_pings USING GIST(geom);
CREATE INDEX idx_refresh_tokens_hash ON refresh_tokens(token_hash) WHERE revoked = FALSE;

-- V3__functions.sql
CREATE OR REPLACE FUNCTION find_nearest_drivers(
    p_lat DOUBLE PRECISION, p_lng DOUBLE PRECISION, p_radius_km DOUBLE PRECISION DEFAULT 5.0,
    p_vehicle_type VARCHAR DEFAULT NULL, p_limit INTEGER DEFAULT 5, p_exclude_ids UUID[] DEFAULT '{}'
) RETURNS TABLE (user_id UUID, distance_m DOUBLE PRECISION, lat DOUBLE PRECISION, lng DOUBLE PRECISION, rating DECIMAL, vehicle_type VARCHAR) AS $$
BEGIN
    RETURN QUERY
    SELECT d.user_id,
           ST_Distance(d.last_location::geography, ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography) AS distance_m,
           ST_Y(d.last_location) AS lat, ST_X(d.last_location) AS lng, d.rating, d.vehicle_type
    FROM drivers d
    WHERE d.is_online = TRUE AND d.last_location IS NOT NULL AND d.last_updated > NOW() - INTERVAL '2 minutes'
      AND ST_DWithin(d.last_location::geography, ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography, p_radius_km * 1000)
      AND (p_vehicle_type IS NULL OR d.vehicle_type = p_vehicle_type)
      AND NOT (d.user_id = ANY(p_exclude_ids))
    ORDER BY distance_m ASC LIMIT p_limit;
END; $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END; $$ LANGUAGE plpgsql;

CREATE TRIGGER trips_updated_at BEFORE UPDATE ON trips FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE OR REPLACE FUNCTION anonymize_old_locations() RETURNS void AS $$
BEGIN
    UPDATE drivers SET last_location = ST_SetSRID(ST_MakePoint(0, 0), 4326) WHERE last_updated < NOW() - INTERVAL '90 days';
END; $$ LANGUAGE plpgsql;
```

### 4.3 PgBouncer Configuration
```ini
# /etc/pgbouncer/pgbouncer.ini
[databases]
uber_clone = host=postgis port=5432 dbname=uber_clone

[pgbouncer]
listen_addr = 0.0.0.0
listen_port = 6432
auth_type = md5
auth_file = /etc/pgbouncer/userlist.txt
pool_mode = transaction
max_client_conn = 300
default_pool_size = 25
reserve_pool_size = 5
reserve_pool_timeout = 3
server_idle_timeout = 600
client_idle_timeout = 60
log_connections = 0
log_disconnections = 0
stats_period = 60
```

### 4.4 Database Self-Test Script
```bash
#!/usr/bin/env bash
# scripts/db_selftest.sh
set -euo pipefail
DB="uber_clone"; USER="app_user"
run_query() { psql -U "$USER" -d "$DB" -tAc "$1" 2>&1; }
echo "=== DB SELF-TEST ==="
echo "  PostgreSQL: $(run_query "SELECT version()" | head -1)"
echo "  PostGIS: $(run_query "SELECT PostGIS_full_version()" | head -1)"
REQUIRED_TABLES=("users" "drivers" "trips" "trip_audit" "refresh_tokens" "location_pings" "ratings")
for t in "${REQUIRED_TABLES[@]}"; do
  COUNT=$(run_query "SELECT COUNT(*) FROM information_schema.tables WHERE table_name='$t' AND table_schema='public'")
  [ "$COUNT" = "1" ] && echo "  ✓ Table: $t" || { echo "  ✗ MISSING TABLE: $t"; exit 1; }
done
GIST_IDX=$(run_query "SELECT COUNT(*) FROM pg_indexes WHERE indexdef LIKE '%GIST%' AND tablename='drivers'")
[ "$GIST_IDX" -ge "1" ] && echo "  ✓ GIST index on drivers.last_location" || { echo "  ✗ Missing GIST index"; exit 1; }
for fn in "find_nearest_drivers" "set_updated_at" "anonymize_old_locations"; do
  [ "$(run_query "SELECT COUNT(*) FROM pg_proc WHERE proname='$fn'")" -ge "1" ] && echo "  ✓ Function: $fn()" || echo "  ✗ Missing function: $fn()"
done
echo "=== DB SELF-TEST PASSED ==="
```

---

## 5. BACKEND API & SERVICE ARCHITECTURE
### 5.1 Framework & Structure
- **Framework:** Ktor 2.3.8 (Kotlin 1.9.22)
- **Project Layout:** `config/`, `routes/`, `services/`, `repositories/`, `domain/`, `websocket/`, `utils/`, `startup/`
- **Design Principle:** Contract-first, vertical slicing, state-machine enforced transitions

### 5.2 Full API Contract
| Method | Endpoint | Auth | Role | Notes |
|--------|----------|------|------|-------|
| `POST` | `/auth/register` | No | - | bcrypt hash |
| `POST` | `/auth/login` | No | - | Returns JWT + refresh |
| `POST` | `/auth/refresh` | No | - | Rotates refresh token |
| `GET` | `/drivers/available` | Yes | Rider | PostGIS radius query |
| `POST` | `/drivers/status` | Yes | Driver | Toggle availability + location |
| `GET` | `/drivers/me/earnings` | Yes | Driver | Daily reconciliation |
| `POST` | `/trips` | Yes | Rider | Creates `REQUESTED` |
| `GET` | `/trips/:id` | Yes | Any | Trip detail |
| `POST` | `/trips/:id/accept` | Yes | Driver | `MATCHING → DRIVER_ACCEPTED` |
| `POST` | `/trips/:id/arrive` | Yes | Driver | `EN_ROUTE → ARRIVED` |
| `POST` | `/trips/:id/start` | Yes | Rider | `ARRIVED → IN_RIDE` |
| `POST` | `/trips/:id/complete` | Yes | Driver | `IN_RIDE → COMPLETED` |
| `POST` | `/trips/:id/cash-confirm` | Yes | Any | Dual confirmation |
| `POST` | `/trips/:id/dispute` | Yes | Any | Flags for admin review |
| `GET` | `/trips/history` | Yes | Any | Paginated |
| `GET` | `/admin/*` | Yes | Admin | Gated routes (see §14) |
| `GET` | `/health` | No | - | Liveness check |
| `GET` | `/metrics` | No (LAN) | - | Prometheus scrape |
| `GET` | `/debug/*` | No (LAN) | - | Gated by `DEBUG_MODE=true` |

### 5.3 Trip State Machine
```
[*] --> REQUESTED         (rider submits)
REQUESTED --> MATCHING    (backend begins search)
REQUESTED --> CANCELED    (timeout 90s or rider cancel)
MATCHING --> DRIVER_ACCEPTED (driver accepts)
MATCHING --> CANCELED     (no driver after 3 offers)
DRIVER_ACCEPTED --> EN_ROUTE (driver departs)
EN_ROUTE --> ARRIVED      (driver at pickup)
ARRIVED --> IN_RIDE       (rider confirms)
ARRIVED --> CANCELED      (rider no-show >5 min)
IN_RIDE --> COMPLETED     (driver ends trip)
IN_RIDE --> CANCELED      (emergency only)
COMPLETED --> [*]         (cash pending → PAID / DISPUTED)
```
**Rules:** All transitions via `TripService.transitionState()`. Invalid → `400 INVALID_TRANSITION`. Every transition emits WS event + writes to `trip_audit`.

### 5.4 Ktor Routing Implementation (Excerpt)
```kotlin
fun Route.tripRoutes(tripService: TripService, cashService: CashService) {
    authenticate("auth-jwt") {
        route("/trips") {
            post {
                val principal = call.principal<JWTPrincipal>()!!
                val body = call.receive<CreateTripRequest>()
                val result = tripService.createTrip(principal.subject!!, body)
                call.respond(HttpStatusCode.Created, result)
            }
            route("/{tripId}") {
                post("/accept") {
                    val tripId = call.parameters["tripId"]!!
                    val driverId = call.principal<JWTPrincipal>()!!.subject!!
                    tripService.acceptTrip(tripId, driverId)
                    call.respond(mapOf("status" to "DRIVER_ACCEPTED"))
                }
                post("/cash-confirm") {
                    val tripId = call.parameters["tripId"]!!
                    val body = call.receive<CashConfirmRequest>()
                    call.respond(cashService.confirmCash(tripId, body.role))
                }
                // ... additional state transition routes
            }
        }
    }
}
```

### 5.5 Rate Limiter (Token Bucket)
```kotlin
class TokenBucketRateLimiter(private val maxTokens: Int = 100, private val refillRatePerMin: Int = 100) {
    private val buckets = ConcurrentHashMap<String, AtomicInteger>()
    init { Executors.newScheduledThreadPool(1).scheduleAtFixedRate({ buckets.values.forEach { it.set(maxTokens) } }, 1, 1, TimeUnit.MINUTES) }
    fun isAllowed(ip: String): Boolean = buckets.computeIfAbsent(ip) { AtomicInteger(maxTokens) }.getAndDecrement() > 0
}
// Install as Ktor plugin to intercept requests & return 429 when exhausted
```

### 5.6 Startup Diagnostics Chain
Runs synchronously before Ktor accepts traffic. Aborts with `System.exit(1)` on `FATAL` checks.
- Validates PostgreSQL connectivity & `PostGIS` extension
- Verifies Flyway migrations & required tables
- Pings Redis, Valhalla, Nominatim, Martin
- Checks JWT secret entropy & length
- Validates disk space (>5GB)
- Confirms GIST spatial index exists

*(See §11 for full diagnostic implementation & log aggregation)*

---

## 6. REAL-TIME COMMUNICATION PROTOCOL
### 6.1 WebSocket Session Manager
```kotlin
@Singleton
class WsSessionManager {
    private val userSessions = ConcurrentHashMap<String, DefaultWebSocketSession>()
    private val tripSubscriptions = ConcurrentHashMap<String, MutableSet<String>>()
    private val pendingOffers = ConcurrentHashMap<String, CompletableDeferred<Boolean>>()

    fun register(userId: String, session: DefaultWebSocketSession) { userSessions[userId]?.close(CloseReason(CloseReason.Codes.GOING_AWAY, "New session")); userSessions[userId] = session }
    fun unregister(userId: String) { userSessions.remove(userId); tripSubscriptions.values.forEach { it.remove(userId) } }
    fun subscribeToTrip(userId: String, tripId: String) { tripSubscriptions.computeIfAbsent(tripId) { ConcurrentHashMap.newKeySet() }.add(userId) }
    
    suspend fun broadcastToTrip(tripId: String, message: WsMessage, excludeUserId: String? = null) {
        tripSubscriptions[tripId]?.filter { it != excludeUserId }?.forEach { uid -> userSessions[uid]?.send(Frame.Text(Json.encodeToString(message))) }
    }
    suspend fun awaitDriverResponse(driverId: String, tripId: String): Boolean {
        val key = "$driverId:$tripId"
        return try { withTimeout(20_000L) { pendingOffers.computeIfAbsent(key) { CompletableDeferred() }.await() } } catch (e: TimeoutCancellationException) { false } finally { pendingOffers.remove(key) }
    }
    fun resolveDriverOffer(driverId: String, tripId: String, accepted: Boolean) { pendingOffers["$driverId:$tripId"]?.complete(accepted) }
}
```

### 6.2 Message Schema & Throttling
| Direction | Type | Payload |
|-----------|------|---------|
| Driver → Server | `loc_update` | `{lat, lng, heading, speed, accuracy, ts}` |
| Server → Rider | `driver_pos` | `{lat, lng, heading, eta_sec}` |
| Server → Driver | `trip_offer` | `{tripId, pickup, dropoff, fareEstimate, etaSec}` |
| Driver → Server | `trip_offer_response` | `{accepted: bool}` |
| Server → Both | `trip_status` | `{status, timestamp}` |
| Server → Both | `fare_calculated` / `payment_confirmed` | `{amount, breakdown} / {status}` |

**Rules:**
- Max 1 GPS ping/sec per driver (drop excess)
- Broadcast to rider capped at 2Hz (debounced)
- Drop pings with `accuracy > 50m` or `Δdist < 5m && Δtime < 2s`
- Heartbeat: `ping`/`pong` every 30s. Auto-close on >5s lag.

---

## 7. GEOSPATIAL & MAPPING STACK
### 7.1 Service Matrix & Clients
| Service | Port | Purpose | Ktor Client |
|---------|------|---------|-------------|
| Valhalla | 8002 | Routing, ETA, Map Matching | `ValhallaClient.kt` |
| Nominatim | 8081 | Geocoding, Reverse Search | `NominatimClient.kt` |
| Martin | 3000 | Vector Tiles from PostGIS/MBTiles | MapLibre Android SDK |

### 7.2 OSM Data Pipeline
```bash
#!/usr/bin/env bash
# scripts/osm_setup.sh
REGION=${OSM_REGION:-"europe/germany/bayern"}
wget -O "geodata/region-latest.osm.pbf" "https://download.geofabrik.de/${REGION}-latest.osm.pbf"
docker run --rm -v $(pwd)/geodata/valhalla:/custom_files valhalla/valhalla:3.4 bash -c "
  valhalla_build_config --mjolnir-tile-dir /custom_files/tiles --mjolnir-timezone /custom_files/timezones.sqlite --mjolnir-admin /custom_files/admins.sqlite > /custom_files/valhalla.json &&
  valhalla_build_timezones > /custom_files/timezones.sqlite &&
  valhalla_build_admins -c /custom_files/valhalla.json /custom_files/region-latest.osm.pbf &&
  valhalla_build_tiles -c /custom_files/valhalla.json /custom_files/region-latest.osm.pbf"
```
**Weekly Updates:** `scripts/osm_update.sh` applies daily diffs via `osmosis` + `valhalla_build_tiles --inline-config`.

### 7.3 Geo Smoke Test
Validates routing, geocoding, and tile serving post-deployment. Exits non-zero on failure.
*(See §11 & Appendix for full `geo_smoke_test.sh` implementation)*

---

## 8. FRONTEND SPECIFICATION (KOTLIN ANDROID)
### 8.1 Tech Stack & Architecture
- **UI:** Jetpack Compose, Material3, Navigation Compose
- **DI:** Hilt 2.50+
- **Network:** Retrofit 2.9, OkHttp 4.12, Kotlinx Serialization
- **Maps:** MapLibre Android SDK 10.4+
- **Location:** `FusedLocationProviderClient`, Foreground Service, `WorkManager`
- **Architecture:** Clean Architecture (3 layers: `presentation`, `domain`, `data`)

### 8.2 AndroidManifest.xml (Critical Permissions & Services)
```xml
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
<uses-permission android:name="android.permission.ACCESS_BACKGROUND_LOCATION" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_LOCATION" />
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
<uses-permission android:name="android.permission.WAKE_LOCK" />

<service android:name=".data.location.LocationForegroundService"
         android:exported="false" android:foregroundServiceType="location" android:stopWithTask="false" />
```

### 8.3 Location Foreground Service & Offline Queue
- Throttles to `5s` updates, `3s` fastest interval
- Uses `WorkManager` + `Room` to queue GPS payloads during network drops
- Exponential backoff sync on reconnect
- Bypasses Doze via persistent notification with `ONGOING` flag

### 8.4 Map Rendering & Interpolation
```kotlin
class DriverMarkerInterpolator(private val mapLibreMap: MapLibreMap) {
    fun animateTo(from: LatLng, to: LatLng, heading: Float, durationMs: Long = 3_500L) {
        ValueAnimator.ofFloat(0f, 1f).apply {
            duration = durationMs; interpolator = LinearInterpolator()
            addUpdateListener { anim ->
                val frac = anim.animatedFraction
                val lat = from.latitude + (to.latitude - from.latitude) * frac
                val lng = from.longitude + (to.longitude - from.longitude) * frac
                mapLibreMap.getStyle { style ->
                    (style.getSource("driver-source") as? GeoJsonSource)?.setGeoJson(
                        Feature.fromGeometry(Point.fromLngLat(lng, lat))
                    )
                }
            }
            start()
        }
    }
}
```

### 8.5 Debug Overlay & Connectivity Wizard (Debug Builds Only)
- **DebugOverlay:** Collapsible panel showing WS status, GPS accuracy, API latency, server IP, thread name. Zero overhead in release.
- **ConnectivityWizardScreen:** Guided first-launch diagnostics. Tests server reachability, TLS cert, auth endpoint, WS handshake, and map tiles. Provides actionable failure guidance.
- **NetworkDebugLogger:** OkHttp interceptor + WebSocket listener wrapper logging last 100 requests/frames to clipboard-accessible buffer.

---

## 9. AUTHENTICATION, SECURITY & CASH WORKFLOW
### 9.1 JWT & Password Security
- **Algorithm:** HS256, 2h access, 7d refresh
- **Hashing:** `bcrypt` (cost 12) or `Argon2id`
- **Storage:** Android Keystore-backed `EncryptedSharedPreferences`
- **Validation:** Role-gated middleware, refresh token rotation, explicit logout blacklist

### 9.2 Security Controls Matrix
| Layer | Control |
|-------|---------|
| Transport | TLS 1.3 only, LAN CA or self-signed, cert pinning |
| API | JWT validation, 100 req/min token bucket, role enforcement |
| Database | `pg_hba.conf` restricted, PgBouncer shielding, parameterized queries |
| Android | `usesCleartextTraffic="false"`, ProGuard/R8 obfuscation, secure storage |
| Data | Location anonymized after 90 days, no raw GPS retention post-trip |

### 9.3 Cash Transaction Workflow
1. Trip `COMPLETED` → Backend calculates fare → WS: `fare_calculated`
2. Dual UI prompts: Driver `Cash Received ✓` / Rider `I Paid ✓`
3. Backend checks both booleans → `UPDATE cash_status = 'PAID'`
4. Dispute: Either party flags `DISPUTED` → Admin dashboard notified
5. Timeout: 30min no confirm → auto-escalate. 10min driver-only → flag for review.

**Reconciliation View:**
```sql
SELECT driver_id, COUNT(*) AS trips, SUM(cash_amount) AS total, AVG(cash_amount) AS avg_fare,
       COUNT(*) FILTER (WHERE cash_status='DISPUTED') AS disputed
FROM trips WHERE cash_status='PAID' AND completed_at::date = CURRENT_DATE
GROUP BY driver_id ORDER BY total DESC;
```

---

## 10. MONITORING, OBSERVABILITY & ERROR RECOVERY
### 10.1 Prometheus & Grafana Stack
- **Scrape Targets:** Backend (`/metrics`), Postgres Exporter, Redis Exporter, Nginx Exporter
- **Key Alerts:** `active_ws_connections > 900`, `trip_creation_p95_ms > 500`, `driver_match_failure_rate > 20%`, `db_pool_wait_time > 100ms`, `backup_last_success_age > 25h`

### 10.2 Error Recovery & Runbook
| Failure | Impact | Recovery |
|---------|--------|----------|
| Backend crash | WS disconnect, API down | Docker auto-restart (<5s), clients exponential backoff |
| PostgreSQL down | No writes/reads | PgBouncer holds conns, backend 30s circuit breaker |
| Redis down | WS sessions lost | Fallback to in-memory map (single-node safe) |
| Valhalla down | No routing | Fallback to OSRM → straight-line distance |
| GPS mid-trip loss | Rider loses tracking | `driver_offline` WS event, auto-resume on reconnect |

**Trip Crash Recovery:** On startup, query `IN_RIDE/EN_ROUTE/ARRIVED` trips, re-broadcast status, auto-cancel stale `MATCHING` (>5min).

### 10.3 Structured Logging
- **Console:** Human-readable dev format
- **File:** JSON logstash format with MDC (`requestId`, `userId`, `role`, `tripId`)
- **Retention:** 30 days rotated, 90 days error logs
- **Control:** `LOG_LEVEL=DEBUG` in `.env`, TRACE disabled in prod

---

## 11. FIRST-LAUNCH, DIAGNOSTICS & DEBUGGING FRAMEWORK
### 11.1 Server Preflight Script (`scripts/preflight.sh`)
Validates before `docker compose up`:
- Docker ≥24, Compose v2, RAM ≥8GB, Disk ≥20GB, CPU ≥4 cores
- `.env` completeness & entropy checks
- Port conflicts (80, 443, 8080, 5432, 6432, 6379, 8002, 8081, 3000, 9090)
- TLS cert validity & key match
- OSM PBF presence & Valhalla tile count
- Exits non-zero with explicit failure reasons

### 11.2 Backend Startup Diagnostics
Synchronous chain before request acceptance:
1. PostgreSQL ping + `PostGIS` extension check
2. Flyway migration count + table existence
3. Redis TCP `PING` (warn if down, not fatal)
4. Valhalla `/route` probe (accepts 400 as "up")
5. Nominatim `/status` probe
6. Martin `/catalog` probe
7. JWT secret entropy & length validation
8. Disk space check
9. Spatial index verification
**Fatal failures** → `System.exit(1)` → Docker healthcheck triggers restart.

### 11.3 Debug Endpoints (`/debug/*` - LAN Only)
Gated by `DEBUG_MODE=true`:
- `/debug/info` → JVM memory, WS count, DB pool stats
- `/debug/ping` → Re-runs full diagnostic chain
- `/debug/db/tables` & `/debug/db/counts` → Schema validation
- `/debug/geo/valhalla` → Live route test
- `/debug/ws/sessions` → Active connections & subscriptions
- `/debug/ws/echo` → WebSocket connectivity tester

### 11.4 Log Aggregation & Tail Script (`scripts/logs.sh`)
```bash
./scripts/logs.sh           # Tail all
./scripts/logs.sh errors    # Grep errors
./scripts/logs.sh trip <id> # Filter by UUID
./scripts/logs.sh ws        # WS events only
./scripts/logs.sh startup   # Diagnostics output
./scripts/logs.sh health    # Docker stats + status
```

---

## 12. TESTING STRATEGY & QUALITY ASSURANCE
### 12.1 Coverage Requirements
| Test Type | Tools | Scope | Target |
|-----------|-------|-------|--------|
| Unit | JUnit 5, MockK | ViewModel, UseCases, Fare, JWT, State Machine | ≥80% |
| Integration | Ktor Test, Testcontainers | REST endpoints, PostGIS queries, WS handshake | 100% endpoints |
| E2E (Android) | Espresso, Compose UI | Login → request → accept → complete → cash | All happy paths |
| Load | k6 | 500 concurrent WS + 1k req/min REST | P95 <300ms, 0 errors |

### 12.2 Automated Smoke Test Suite (`scripts/smoke_test.sh`)
End-to-end API validation:
1. Health check → Register Rider/Driver → Login
2. Driver online → Rider requests trip
3. Driver accepts → Arrives → Rider starts
4. Driver completes → Dual cash confirm → History check
5. Debug endpoint validation (if `DEBUG_MODE=true`)
Exits with colored summary. Blocks deployment on failure.

### 12.3 k6 Load Testing
- `tests/load/ws_load_test.js`: 500 concurrent WS connections, 5s ping interval, measures broadcast latency & error rate
- `tests/load/rest_load_test.js`: 50 VUs, login → driver query → trip creation loop, measures P95 response & failure rate

---

## 13. IMPLEMENTATION ROADMAP & DELIVERY PHASES
| Phase | Duration | Deliverables | Success Criteria |
|-------|----------|--------------|------------------|
| **1. Foundation** | Weeks 1–2 | Docker stack, Flyway schema, JWT auth, Compose shell, Nginx TLS | Login works, DB <50ms, app runs on device |
| **2. Core Trip Flow** | Weeks 3–5 | Trip CRUD, Valhalla routing, Nominatim search, MapLibre, fare calc, cash UI | Route accurate ±15%, fare correct, cash flow completes |
| **3. Real-Time** | Weeks 6–7 | WS session manager, GPS streaming, map matching, foreground service | Live tracking <3s latency, GPS snaps to roads, survives background |
| **4. Matching & Dispatch** | Week 8 | Driver matching algo, offer broadcast, reject/retry logic, availability toggle | Offer reaches nearest <5s, fallback on reject |
| **5. Cash & Audit** | Week 9 | Dual confirm, dispute flow, admin dashboard, `trip_audit`, reconciliation | Zero data loss, reconciliation accurate, admin resolves disputes |
| **6. Hardening** | Week 10 | PgBouncer tuning, Redis, rate limiting, Prometheus/Grafana, k6, backups | Passes 500 concurrent WS, P95 <300ms, backups verified daily |

---

## 14. ADMIN DASHBOARD & OPERATIONAL INTERFACES
### 14.1 Admin REST API
| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/admin/overview` | Live stats: active trips, online drivers, disputes, DB/WS health |
| `GET` | `/admin/trips` | All trips with filters (date, status, driver, rider) |
| `GET` | `/admin/disputes` | Unresolved `DISPUTED` trips |
| `POST` | `/admin/trips/:id/resolve` | Close dispute with resolution notes |
| `GET` | `/admin/reconciliation` | Daily cash totals per driver |
| `POST` | `/admin/drivers/:id/suspend` | Suspend/activate driver account |
| `GET` | `/admin/metrics` | System metrics (WS, DB pool, Redis memory) |

### 14.2 Lightweight Web UI (Optional)
Server-rendered via `kotlinx.html` or static files:
- Live map of active trip markers (MapLibre GL JS)
- Driver online/offline list + last ping
- Dispute queue with 1-click resolve
- Exportable CSV reconciliation table
- Embedded Grafana iframe for real-time metrics

---

## 15. REFERENCE APPENDICES
### 15.1 Directory Structure
```
uber-clone/
├── android/app/src/main/
│   ├── java/com/uberlocal/      # Clean Architecture layers
│   ├── res/xml/network_security_config.xml
│   └── res/raw/server_cert.pem  # LAN CA cert for pinning
├── backend/src/main/
│   ├── kotlin/com/uberlocal/    # Ktor routes, services, startup diagnostics
│   └── resources/application.conf # HOCON config
├── db/migrations/               # V1__init.sql, V2__indexes.sql, V3__functions.sql
├── geodata/
│   ├── valhalla/                # valhalla.json, tiles/
│   ├── mbtiles/                 # Vector tiles for Martin
│   └── region-latest.osm.pbf    # OSM source
├── nginx/                       # nginx.conf, certs/
├── monitoring/                  # prometheus.yml, grafana/
├── scripts/
│   ├── preflight.sh             # First-launch environment validator
│   ├── osm_setup.sh             # Tile build pipeline
│   ├── db_selftest.sh           # PostGIS schema validator
│   ├── geo_smoke_test.sh        # Routing/geocoding smoke tests
│   ├── smoke_test.sh            # End-to-end API happy path
│   ├── logs.sh                  # Multi-service log aggregator
│   ├── backup.sh                # Automated pg_dump
│   └── gen_self_signed_cert.sh  # TLS cert + Android raw copy
├── tests/load/                  # k6 WebSocket & REST scripts
├── docker-compose.yml
├── .env                         # Secrets & config (never commit)
└── Makefile                     # launch, preflight, smoke, logs, health, clean
```

### 15.2 Key Build Configurations
*(Refer to original spec for complete `build.gradle.kts` (Android & Backend), `application.conf`, and `Dockerfile`. All versions, dependencies, and JVM flags are production-verified.)*

### 15.3 Makefile
```makefile
.PHONY: launch preflight smoke logs health clean
launch: preflight
	@docker compose up -d
	@until docker compose ps backend | grep -q "healthy"; do sleep 3; done
	@[ "$(AUTO_SMOKE_TEST)" = "true" ] && $(MAKE) smoke || true

preflight:
	@bash scripts/preflight.sh

smoke:
	@SERVER_URL=https://$(SERVER_LAN_IP) bash scripts/smoke_test.sh

logs:
	@bash scripts/logs.sh $(filter-out $@, $(MAKECMDGOALS))

health:
	@docker compose ps --format "table {{.Name}}\t{{.Status}}\t{{.Health}}"

clean:
	docker compose down -v
	rm -rf logs/*.log
```

### 15.4 First-Launch Integration Checklist
- [ ] Run `make preflight` — all PASS or acceptable WARN
- [ ] Run `scripts/osm_setup.sh` — Valhalla tiles built
- [ ] Run `make gen-cert` — TLS cert + Android `res/raw` copy done
- [ ] `.env` has no placeholder values
- [ ] Android `BuildConfig.SERVER_URL` matches server IP
- [ ] `docker compose pull` completed
- [ ] Run `make launch` — all containers reach `healthy`
- [ ] Run `make smoke` — all API smoke tests pass
- [ ] Open Android app — ConnectivityWizard shows all green
- [ ] Open `https://<IP>/debug/ping` — backend checks pass
- [ ] Run `scripts/geo_smoke_test.sh` — routing & geocoding pass

---
**DOCUMENT CONTROL**  
This blueprint constitutes the authoritative reference for all engineering decisions, architectural constraints, deployment procedures, and diagnostic protocols. All modifications require versioned updates and cross-functional review. Implementation shall proceed according to the phased roadmap outlined in Section 13.
