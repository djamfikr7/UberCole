# Infrastructure Guide

**Last Updated:** 2026-04-14  
**Deployment:** Docker Compose  
**Environment:** On-Premises

---

## Overview

The entire UberClone92 stack runs on Docker Compose with **zero cloud dependencies**. All services are containerized and orchestrated locally.

---

## Docker Compose Architecture

### Service Topology

```
┌─────────────────────────────────────────────────────────┐
│                     Docker Network                       │
│                                                          │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐             │
│  │  Nginx   │  │ Backend  │  │PostgreSQL│             │
│  │  :80/443 │◄─┤  :8080   │◄─┤  :5432   │             │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘             │
│       │             │              │                    │
│       │        ┌────┴─────┐   ┌───┴────┐               │
│       │        │  Redis   │   │ Martin │               │
│       │        │  :6379   │   │ :3000  │               │
│       │        └──────────┘   └────────┘               │
│       │                                                 │
│       │        ┌──────────┐   ┌──────────┐             │
│       │        │ Valhalla │   │Nominatim │             │
│       │        │  :8002   │   │  :8081   │             │
│       │        └──────────┘   └──────────┘             │
│       │                                                 │
│       │        ┌──────────┐   ┌──────────┐             │
│       └────────┤Prometheus│   │ Grafana  │             │
│                │  :9090   │   │  :3001   │             │
│                └──────────┘   └──────────┘             │
└─────────────────────────────────────────────────────────┘
```

---

## Service Definitions

### PostgreSQL + PostGIS

**Image:** `postgis/postgis:15-3.4`  
**Container:** `uber_db_postgis`  
**Port:** 5432

```yaml
db-postgis:
  image: postgis/postgis:15-3.4
  container_name: uber_db_postgis
  environment:
    POSTGRES_DB: uber_clone
    POSTGRES_USER: ${DB_USER:-admin}
    POSTGRES_PASSWORD: ${DB_PASSWORD:-uber92pass}
  ports:
    - "5432:5432"
  volumes:
    - pgdata:/var/lib/postgresql/data
  healthcheck:
    test: ["CMD-SHELL", "pg_isready -U ${DB_USER:-admin} -d uber_clone"]
    interval: 10s
    timeout: 5s
    retries: 5
```

**Purpose:** Spatial database with PostGIS extension  
**Data Persistence:** Named volume `pgdata`  
**Health Check:** `pg_isready` every 10 seconds

---

### Redis

**Image:** `redis:7-alpine`  
**Container:** `uber_redis`  
**Port:** 6379

```yaml
redis:
  image: redis:7-alpine
  container_name: uber_redis
  ports:
    - "6379:6379"
```

**Purpose:** Distributed locks, caching  
**Persistence:** None (in-memory only)  
**Planned:** AOF persistence for production

---

### Valhalla (Routing Engine)

**Image:** `ghcr.io/gis-ops/docker-valhalla:latest`  
**Container:** `uber_valhalla`  
**Port:** 8002

```yaml
valhalla:
  image: ghcr.io/gis-ops/docker-valhalla:latest
  container_name: uber_valhalla
  ports:
    - "8002:8002"
  volumes:
    - ./infra/valhalla_data:/custom_files
```

**Purpose:** Turn-by-turn routing, ETA calculation  
**Data:** OSM map data in `./infra/valhalla_data`  
**Setup:** Download OSM PBF file and place in volume

---

### Nominatim (Geocoding)

**Image:** `mediagis/nominatim:4.2`  
**Container:** `uber_nominatim`  
**Port:** 8081

```yaml
nominatim:
  image: mediagis/nominatim:4.2
  container_name: uber_nominatim
  ports:
    - "8081:8080"
  volumes:
    - ./infra/nominatim_data:/var/lib/postgresql/data
  environment:
    - NOMINATIM_PASSWORD=uber92pass
```

**Purpose:** Address ↔ Coordinates conversion  
**Data:** OSM data in `./infra/nominatim_data`  
**Initial Import:** Takes 1-2 hours for city-level data

---

### Martin (Vector Tiles)

**Image:** `maplibre/martin`  
**Container:** `uber_martin`  
**Port:** 3000

```yaml
martin:
  image: maplibre/martin
  container_name: uber_martin
  ports:
    - "3000:3000"
  environment:
    - WATCH_POSTGIS_DSN=postgresql://${DB_USER:-admin}:${DB_PASSWORD:-uber92pass}@db-postgis:5432/uber_clone
  depends_on:
    db-postgis:
      condition: service_healthy
```

**Purpose:** Serve PostGIS data as vector tiles  
**Source:** Connects directly to PostgreSQL  
**Endpoint:** `http://localhost:3000/tiles/{z}/{x}/{y}.pbf`

---

### Backend (Ktor)

**Build Context:** `./backend`  
**Container:** `uber_backend`  
**Port:** 8080

```yaml
backend:
  build: 
    context: ./backend
    dockerfile: Dockerfile
  container_name: uber_backend
  environment:
    JWT_SECRET: ${JWT_SECRET:-supersecretkey}
    DB_URL: jdbc:postgresql://db-postgis:5432/uber_clone
    DB_USER: ${DB_USER:-admin}
    DB_PASSWORD: ${DB_PASSWORD:-uber92pass}
    REDIS_URL: redis://redis:6379
  depends_on:
    db-postgis:
      condition: service_healthy
  ports:
    - "8080:8080"
```

**Purpose:** REST API + WebSocket server  
**Dependencies:** PostgreSQL (healthy), Redis  
**Dockerfile:** Located at `backend/Dockerfile`

---

### Nginx (Reverse Proxy)

**Image:** `nginx:alpine`  
**Container:** `uber_nginx`  
**Ports:** 80 (HTTP), 443 (HTTPS)

```yaml
nginx:
  image: nginx:alpine
  container_name: uber_nginx
  volumes:
    - ./infra/nginx/nginx.conf:/etc/nginx/nginx.conf:ro
    - ./infra/nginx/ssl:/etc/nginx/ssl:ro
  ports:
    - "80:80"
    - "443:443"
  depends_on:
    - backend
```

**Purpose:** SSL termination, WebSocket proxy  
**Config:** `./infra/nginx/nginx.conf`  
**SSL Certs:** `./infra/nginx/ssl/` (self-signed for dev)

---

### Prometheus (Metrics)

**Image:** `prom/prometheus`  
**Container:** `uber_prometheus`  
**Port:** 9090

```yaml
prometheus:
  image: prom/prometheus
  container_name: uber_prometheus
  volumes:
    - ./infra/prometheus/prometheus.yml:/etc/prometheus/prometheus.yml
  ports:
    - "9090:9090"
```

**Purpose:** Metrics collection from backend  
**Config:** `./infra/prometheus/prometheus.yml`  
**Scrape Interval:** 15 seconds

---

### Grafana (Dashboards)

**Image:** `grafana/grafana`  
**Container:** `uber_grafana`  
**Port:** 3001

```yaml
grafana:
  image: grafana/grafana
  container_name: uber_grafana
  ports:
    - "3001:3000"
  depends_on:
    - prometheus
```

**Purpose:** Visualization dashboards  
**Default Login:** admin/admin  
**Data Source:** Prometheus at `http://prometheus:9090`

---

## Nginx Configuration

Located at: `infra/nginx/nginx.conf`

```nginx
events {
    worker_connections 1024;
}

http {
    include       mime.types;
    default_type  application/octet-stream;

    sendfile        on;
    keepalive_timeout  65;

    # HTTP to HTTPS redirect
    server {
        listen 80;
        server_name localhost;
        return 301 https://${host}${request_uri};
    }

    server {
        listen 443 ssl;
        server_name localhost;

        ssl_certificate /etc/nginx/ssl/server.crt;
        ssl_certificate_key /etc/nginx/ssl/server.key;

        # REST API Proxy
        location /api/ {
            proxy_pass http://backend:8080/;
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;
        }

        # WebSocket Proxy
        location /ws/ {
            proxy_pass http://backend:8080/ws/;
            proxy_http_version 1.1;
            proxy_set_header Upgrade $http_upgrade;
            proxy_set_header Connection "Upgrade";
            proxy_set_header Host $host;
        }

        location / {
            return 200 "UberClone92 Secure Gateway Active\n";
            add_header Content-Type text/plain;
        }
    }
}
```

**Key Features:**
- HTTP → HTTPS redirect
- WebSocket upgrade handling
- Reverse proxy to backend
- SSL termination

---

## Prometheus Configuration

Located at: `infra/prometheus/prometheus.yml`

```yaml
global:
  scrape_interval: 15s
  evaluation_interval: 15s

scrape_configs:
  - job_name: "uber_backend"
    metrics_path: "/metrics"
    static_configs:
      - targets: ["backend:8080"]

  - job_name: "prometheus"
    static_configs:
      - targets: ["localhost:9090"]
```

**Metrics Collected:**
- HTTP request rate/latency
- WebSocket connection count
- Database query duration
- JVM metrics (heap, GC)

---

## Environment Variables

Create `.env` file in project root:

```bash
# Database
DB_USER=admin
DB_PASSWORD=uber92pass

# JWT
JWT_SECRET=your-super-secret-jwt-key-change-in-production

# Redis
REDIS_URL=redis://redis:6379
```

**Security:** Never commit `.env` to version control

---

## Deployment Commands

### Start All Services

```bash
docker-compose up -d
```

**Output:**
```
Creating network "uberclone92_default" with the default driver
Creating volume "uberclone92_pgdata" with default driver
Creating uber_db_postgis ... done
Creating uber_redis      ... done
Creating uber_valhalla   ... done
Creating uber_nominatim  ... done
Creating uber_martin     ... done
Creating uber_backend    ... done
Creating uber_nginx      ... done
Creating uber_prometheus ... done
Creating uber_grafana    ... done
```

---

### Check Service Status

```bash
docker-compose ps
```

**Expected Output:**
```
NAME              STATUS    PORTS
uber_backend      Up        0.0.0.0:8080->8080/tcp
uber_db_postgis   Up        0.0.0.0:5432->5432/tcp
uber_grafana      Up        0.0.0.0:3001->3000/tcp
uber_martin       Up        0.0.0.0:3000->3000/tcp
uber_nginx        Up        0.0.0.0:80->80/tcp, 0.0.0.0:443->443/tcp
uber_nominatim    Up        0.0.0.0:8081->8080/tcp
uber_prometheus   Up        0.0.0.0:9090->9090/tcp
uber_redis        Up        0.0.0.0:6379->6379/tcp
uber_valhalla     Up        0.0.0.0:8002->8002/tcp
```

---

### View Logs

```bash
# All services
docker-compose logs -f

# Specific service
docker-compose logs -f backend

# Last 100 lines
docker-compose logs --tail=100 backend
```

---

### Stop Services

```bash
# Stop (preserves data)
docker-compose stop

# Stop and remove containers (preserves volumes)
docker-compose down

# Stop and remove everything (including volumes)
docker-compose down -v
```

---

### Rebuild Backend

```bash
docker-compose build backend
docker-compose up -d backend
```

---

## Data Initialization

### PostgreSQL Schema

Automatically created on first backend startup via `Database.kt`:

```bash
docker-compose logs backend | grep "CREATE TABLE"
```

---

### Valhalla Map Data

Download OSM extract and build routing graph:

```bash
# Download OSM PBF (example: Kenya)
wget https://download.geofabrik.de/africa/kenya-latest.osm.pbf \
  -O infra/valhalla_data/kenya.osm.pbf

# Restart Valhalla to build graph
docker-compose restart valhalla

# Check logs
docker-compose logs -f valhalla
```

---

### Nominatim Import

Initial import takes 1-2 hours:

```bash
# Check import progress
docker-compose logs -f nominatim

# Test geocoding
curl "http://localhost:8081/reverse?format=json&lat=-1.2833&lon=36.8167"
```

---

## Health Checks

### Backend API

```bash
curl https://localhost/api/v1/geocoding/reverse?lat=-1.2833&lng=36.8167
```

**Expected:** `{"address":"..."}`

---

### PostgreSQL

```bash
docker exec uber_db_postgis psql -U admin -d uber_clone -c "SELECT PostGIS_Version();"
```

**Expected:** PostGIS version info

---

### Redis

```bash
docker exec uber_redis redis-cli PING
```

**Expected:** `PONG`

---

### Prometheus

```bash
curl http://localhost:9090/-/healthy
```

**Expected:** `Prometheus is Healthy.`

---

## Monitoring

### Grafana Dashboards

1. Open http://localhost:3001
2. Login: `admin` / `admin`
3. Add Prometheus data source: `http://prometheus:9090`
4. Import dashboard for Ktor metrics

**Key Metrics:**
- Request rate (req/s)
- Response time (p50, p95, p99)
- Error rate (%)
- Active WebSocket connections

---

### Prometheus Queries

```promql
# Request rate
rate(http_requests_total[5m])

# Average response time
rate(http_request_duration_seconds_sum[5m]) / rate(http_request_duration_seconds_count[5m])

# Error rate
rate(http_requests_total{status=~"5.."}[5m])
```

---

## Backup & Restore

### PostgreSQL Backup

```bash
docker exec uber_db_postgis pg_dump -U admin uber_clone > backup.sql
```

### PostgreSQL Restore

```bash
cat backup.sql | docker exec -i uber_db_postgis psql -U admin uber_clone
```

---

## SSL Certificates

### Generate Self-Signed (Development)

```bash
mkdir -p infra/nginx/ssl
openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
  -keyout infra/nginx/ssl/server.key \
  -out infra/nginx/ssl/server.crt \
  -subj "/CN=localhost"
```

### Production Certificates

Use Let's Encrypt with Certbot:

```bash
certbot certonly --standalone -d yourdomain.com
cp /etc/letsencrypt/live/yourdomain.com/fullchain.pem infra/nginx/ssl/server.crt
cp /etc/letsencrypt/live/yourdomain.com/privkey.pem infra/nginx/ssl/server.key
```

---

## Troubleshooting

### Backend Won't Start

```bash
# Check database health
docker-compose ps db-postgis

# Check backend logs
docker-compose logs backend

# Common issue: Database not ready
# Solution: Wait for health check to pass
```

---

### WebSocket Connection Fails

```bash
# Check Nginx logs
docker-compose logs nginx

# Verify WebSocket upgrade headers
curl -i -N -H "Connection: Upgrade" -H "Upgrade: websocket" \
  https://localhost/ws/test-user-id
```

---

### High Memory Usage

```bash
# Check resource usage
docker stats

# Limit container memory
# Add to docker-compose.yml:
services:
  backend:
    mem_limit: 512m
```

---

## Production Hardening

### Security Checklist

- [ ] Change default passwords in `.env`
- [ ] Use real SSL certificates (not self-signed)
- [ ] Enable Redis AOF persistence
- [ ] Configure PostgreSQL connection pooling
- [ ] Set up log rotation
- [ ] Enable Nginx rate limiting
- [ ] Restrict CORS to specific origins
- [ ] Set up firewall rules (only expose 80/443)

### Performance Tuning

- [ ] Increase Nginx worker connections
- [ ] Tune PostgreSQL `shared_buffers` and `work_mem`
- [ ] Enable Redis persistence (RDB + AOF)
- [ ] Set up PostgreSQL read replicas
- [ ] Configure backend connection pool size
- [ ] Enable HTTP/2 in Nginx

---

## Related Documentation

- [System Overview](./system-overview.md)
- [Backend API Reference](./backend-api.md)
- [Database Schema](./database-schema.md)
- [Deployment Guide](./deployment.md)

---

## Implementation Files

- [docker-compose.yml](../../docker-compose.yml)
- [nginx.conf](../../infra/nginx/nginx.conf)
- [prometheus.yml](../../infra/prometheus/prometheus.yml)
