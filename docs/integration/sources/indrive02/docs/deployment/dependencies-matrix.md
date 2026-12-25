# InDrive02 - Dependencies & Critical Path Analysis

## 1. Service Dependency Graph

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         SERVICE DEPENDENCY GRAPH                             │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│                                    ┌──────────┐                             │
│                                    │  Client  │                             │
│                                    │  Apps    │                             │
│                                    └────┬─────┘                             │
│                                         │                                    │
│                                         ▼                                    │
│                              ┌──────────────────┐                           │
│                              │   API Gateway    │                           │
│                              │    (Port 3000)   │                           │
│                              └────────┬─────────┘                           │
│                                       │                                      │
│          ┌────────────────────────────┼────────────────────────────┐        │
│          │                            │                            │        │
│          ▼                            ▼                            ▼        │
│   ┌──────────────┐          ┌──────────────┐          ┌──────────────┐     │
│   │Auth Service  │          │Ride Service  │          │  Geo Service │     │
│   │(Port 3001)   │          │(Port 3002)   │          │ (Port 3003)  │     │
│   └──────┬───────┘          └──────┬───────┘          └──────┬───────┘     │
│          │                         │                         │             │
│          │                         │                         │             │
│          ▼                         ▼                         ▼             │
│   ┌──────────────┐          ┌──────────────┐          ┌──────────────┐     │
│   │  PostgreSQL  │          │  PostgreSQL  │          │  PostgreSQL  │     │
│   │   (Auth DB)  │          │  (Ride DB)   │          │   (Geo DB)   │     │
│   └──────────────┘          └──────────────┘          └──────────────┘     │
│          │                         │                         │             │
│          └─────────────────────────┼─────────────────────────┘             │
│                                    │                                        │
│                                    ▼                                        │
│                           ┌──────────────┐                                 │
│                           │Redis Streams │                                 │
│                           │  (Event Bus) │                                 │
│                           └──────┬───────┘                                 │
│                                  │                                          │
│          ┌───────────────────────┼───────────────────────┐                 │
│          │                       │                       │                 │
│          ▼                       ▼                       ▼                 │
│   ┌──────────────┐      ┌──────────────┐      ┌──────────────┐            │
│   │   Wallet     │      │Notification  │      │Trust & Safety│            │
│   │  Service     │      │  Service     │      │   Service    │            │
│   │(Port 3004)   │      │(Port 3005)   │      │(Port 3007)   │            │
│   └──────┬───────┘      └──────┬───────┘      └──────┬───────┘            │
│          │                     │                     │                    │
│          ▼                     ▼                     ▼                    │
│   ┌──────────────┐      ┌──────────────┐      ┌──────────────┐            │
│   │  PostgreSQL  │      │   Firebase   │      │  PostgreSQL  │            │
│   │ (Wallet DB)  │      │    FCM       │      │ (Safety DB)  │            │
│   └──────────────┘      └──────────────┘      └──────────────┘            │
│                                  │                                          │
│                                  ▼                                          │
│                           ┌──────────────┐                                 │
│                           │Memory Agent  │                                 │
│                           │  (Python)    │                                 │
│                           └──────┬───────┘                                 │
│                                  │                                          │
│                                  ▼                                          │
│                           ┌──────────────┐                                 │
│                           │   Qdrant     │                                 │
│                           │(Vector DB)   │                                 │
│                           └──────────────┘                                 │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## 2. Critical Path Analysis

### 2.1 Critical Path for Ride Booking (P0 - Must Have)

```yaml
Path: Rider App → API Gateway → Auth Service → Ride Service → Geo Service

Latency Budget:
  - Rider App to API Gateway: 50ms
  - API Gateway to Auth Service: 30ms
  - Auth validation: 20ms
  - API Gateway to Ride Service: 30ms
  - Ride creation: 50ms
  - Ride Service to Geo Service: 30ms
  - Driver search: 100ms
  - Broadcast to drivers: 50ms
  Total Critical Path: 360ms (Target: < 500ms)

Failure Points:
  1. Auth Service down → Cannot authenticate → System unavailable
  2. Ride Service down → Cannot create rides → Core feature broken
  3. Geo Service down → Cannot find drivers → No matching possible
  4. PostgreSQL down → Cannot persist data → All services affected
  5. Redis down → Event bus broken → Async processing fails
```

### 2.2 Secondary Path (P1 - Important but Degraded Mode Possible)

```yaml
Path: Ride Completion → Wallet Service → Notification Service

Degraded Mode:
  If Wallet Service down:
    - Queue payments for later processing
    - Don't block ride completion
    - Manual reconciliation later
  
  If Notification Service down:
    - Ride still completes
    - Notifications queued
    - Users see updates in app
```

### 2.3 Tertiary Path (P2 - Nice to Have)

```yaml
Path: Ride Events → Memory Agent → Qdrant

Impact if Down:
  - No behavioral learning
  - No personalized recommendations
  - System still functions
  - Queue events for later processing
```

## 3. Dependency Matrix

### 3.1 Hard Dependencies (Service Won't Start Without)

| Service | Hard Dependencies | Startup Order |
|---------|------------------|---------------|
| API Gateway | Redis | 3 |
| Auth Service | PostgreSQL, Redis | 2 |
| Ride Service | PostgreSQL, Redis | 2 |
| Geo Service | PostgreSQL, Redis | 2 |
| Wallet Service | PostgreSQL, Redis | 4 |
| Notification Service | Redis | 4 |
| Trust & Safety | PostgreSQL, Redis | 4 |
| Memory Agent | Redis, Qdrant | 5 |

### 3.2 Soft Dependencies (Service Starts, Features Degraded)

| Service | Soft Dependencies | Degraded Behavior |
|---------|------------------|-------------------|
| API Gateway | All backend services | Returns 503 for unavailable services |
| Ride Service | Geo Service | Cannot match drivers |
| Ride Service | Wallet Service | Cannot process payments (queue) |
| Ride Service | Notification Service | No notifications (queue) |
| Driver App | Geo Service | Cannot update location |

### 3.3 Circular Dependencies (AVOID)

```yaml
Current Status: ✅ No circular dependencies detected

Potential Risk Areas:
  - Ride Service → Notification Service → Ride Service (via events)
    Mitigation: Event-driven, not direct calls
  
  - Wallet Service → Trust & Safety → Wallet Service (via events)
    Mitigation: Event-driven, async processing
```

## 4. Infrastructure Dependencies

### 4.1 Database Dependencies

```yaml
PostgreSQL (Primary):
  Databases:
    - indrive02_auth
    - indrive02_rides
    - indrive02_geo
    - indrive02_wallet
    - indrive02_safety
  
  Extensions Required:
    - postgis (for geo queries)
    - uuid-ossp (for UUID generation)
    - pg_trgm (for text search)
  
  Connection Pools:
    - Auth Service: 10 connections
    - Ride Service: 20 connections
    - Geo Service: 15 connections
    - Wallet Service: 10 connections
    - Trust & Safety: 10 connections
    Total: 65 connections (Pool size: 100)

Redis:
  Uses:
    - Session storage (Auth)
    - Event bus (All services)
    - Caching (Geo, frequent queries)
    - Rate limiting (API Gateway)
  
  Memory Requirements:
    - Minimum: 512MB
    - Recommended: 2GB
    - Maxmemory policy: allkeys-lru

Qdrant (Vector DB):
  Uses:
    - Behavioral memory storage
    - Similarity search
  
  Memory Requirements:
    - Minimum: 1GB
    - Recommended: 4GB
    - Depends on user count
```

### 4.2 External Service Dependencies

```yaml
Required for MVP:
  Google Maps Platform:
    - Maps JavaScript API (Web)
    - Maps SDK for Android/iOS
    - Directions API (route calculation)
    - Distance Matrix API (ETA calculation)
    - Places API (location search)
    - Geocoding API (address to coordinates)
  
  Firebase:
    - Cloud Messaging (push notifications)
    - Authentication (optional, for social login)

Required for Production:
  Twilio:
    - SMS API (OTP, notifications)
    - Verify API (phone verification)
  
  SendGrid / AWS SES:
    - Email delivery (receipts, alerts)
  
  Stripe / PayPal:
    - Payment processing
    - PCI compliance
  
  Cloudflare:
    - CDN (static assets)
    - DDoS protection
    - WAF (Web Application Firewall)

Optional:
  Mixpanel / Amplitude:
    - Analytics
    - Event tracking
  
  Sentry:
    - Error tracking
    - Performance monitoring
```

## 5. Startup Sequence

### 5.1 Docker Compose Startup

```bash
#!/bin/bash
# start-infrastructure.sh

echo "Starting InDrive02 Infrastructure..."

# Phase 1: Databases (30 seconds)
echo "[1/5] Starting databases..."
docker-compose up -d postgres redis qdrant
sleep 10

# Wait for PostgreSQL
until docker-compose exec -T postgres pg_isready -U postgres; do
  echo "Waiting for PostgreSQL..."
  sleep 2
done

# Wait for Redis
until docker-compose exec -T redis redis-cli ping | grep PONG; do
  echo "Waiting for Redis..."
  sleep 2
done

echo "✓ Databases ready"

# Phase 2: Core Services (60 seconds)
echo "[2/5] Starting core services..."
docker-compose up -d auth-service ride-service geo-service
sleep 15

# Health checks
curl -f http://localhost:3001/health || exit 1
curl -f http://localhost:3002/health || exit 1
curl -f http://localhost:3003/health || exit 1

echo "✓ Core services ready"

# Phase 3: API Gateway (10 seconds)
echo "[3/5] Starting API Gateway..."
docker-compose up -d api-gateway
sleep 5
curl -f http://localhost:3000/health || exit 1
echo "✓ API Gateway ready"

# Phase 4: Supporting Services (30 seconds)
echo "[4/5] Starting supporting services..."
docker-compose up -d wallet-service notification-service trust-safety-service
sleep 10
echo "✓ Supporting services ready"

# Phase 5: AI Agents (20 seconds)
echo "[5/5] Starting AI agents..."
docker-compose up -d memory-agent
sleep 5
echo "✓ AI agents ready"

echo ""
echo "🚀 InDrive02 is running!"
echo "API Gateway: http://localhost:3000"
echo "Admin Dashboard: http://localhost:3001"
```

### 5.2 Kubernetes Startup

```yaml
# startup-job.yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: db-migrations
spec:
  template:
    spec:
      initContainers:
        # Wait for databases
        - name: wait-for-postgres
          image: busybox
          command: ['sh', '-c', 'until nc -z postgres 5432; do sleep 2; done']
        - name: wait-for-redis
          image: busybox
          command: ['sh', '-c', 'until nc -z redis 6379; do sleep 2; done']
      containers:
        # Run migrations
        - name: migrate-auth
          image: indrive02/auth-service:latest
          command: ['npm', 'run', 'migrate']
        - name: migrate-rides
          image: indrive02/ride-service:latest
          command: ['npm', 'run', 'migrate']
        # ... other migrations
      restartPolicy: Never
```

## 6. Failure Scenarios & Mitigation

### 6.1 Single Point of Failure Analysis

```yaml
Redis (Event Bus):
  Risk: HIGH
  Impact: All async communication stops
  Mitigation:
    - Redis Sentinel (HA setup)
    - Redis Cluster (sharding)
    - Fallback to direct HTTP calls (degraded)
    - Event persistence in PostgreSQL

PostgreSQL:
  Risk: HIGH
  Impact: Cannot persist data
  Mitigation:
    - Primary-Replica setup
    - Automated failover
    - Read replicas for queries
    - Connection pooling (PgBouncer)

API Gateway:
  Risk: MEDIUM
  Impact: Cannot access services
  Mitigation:
    - Multiple instances (3+)
    - Load balancer (ALB/NLB)
    - Health checks
    - Auto-restart on failure
```

### 6.2 Cascading Failure Prevention

```yaml
Circuit Breaker Pattern:
  Implementation: Opossum (npm package)
  
  Configuration:
    timeout: 3000ms
    errorThresholdPercentage: 50
    resetTimeout: 30000ms
  
  Services Protected:
    - API Gateway → All backend services
    - Ride Service → Geo Service
    - Ride Service → Wallet Service

Bulkhead Pattern:
  Implementation: Separate connection pools
  
  Configuration:
    - Critical operations: 70% of resources
    - Background jobs: 30% of resources

Retry Strategy:
  Implementation: Exponential backoff
  
  Configuration:
    maxRetries: 3
    initialDelay: 100ms
    maxDelay: 5000ms
    retryableErrors: [ECONNRESET, ETIMEDOUT, 503]
```

## 7. Resource Requirements

### 7.1 Compute Resources

```yaml
Development (Docker Compose):
  Minimum:
    CPU: 4 cores
    RAM: 8 GB
    Disk: 50 GB
  
  Recommended:
    CPU: 8 cores
    RAM: 16 GB
    Disk: 100 GB

Staging (AWS ECS):
  Services:
    - API Gateway: 0.5 vCPU, 512 MB
    - Auth Service: 0.5 vCPU, 512 MB
    - Ride Service: 1 vCPU, 1 GB
    - Geo Service: 0.5 vCPU, 512 MB
    - Wallet Service: 0.5 vCPU, 512 MB
    - Notification Service: 0.5 vCPU, 512 MB
    - Trust & Safety: 0.5 vCPU, 512 MB
    - Memory Agent: 0.5 vCPU, 1 GB
  
  Total: 4.5 vCPU, 5.5 GB RAM

Production (AWS EKS):
  Node Pool:
    Instance: m5.xlarge (4 vCPU, 16 GB)
    Count: 3 (minimum)
    Auto-scaling: 3-10 nodes
  
  Per Service (per pod):
    - API Gateway: 0.5 vCPU, 512 MB, 3 replicas
    - Auth Service: 0.5 vCPU, 512 MB, 3 replicas
    - Ride Service: 1 vCPU, 1 GB, 5 replicas
    - Geo Service: 0.5 vCPU, 512 MB, 3 replicas
    - Wallet Service: 0.5 vCPU, 512 MB, 3 replicas
    - Notification Service: 0.5 vCPU, 512 MB, 3 replicas
    - Trust & Safety: 0.5 vCPU, 512 MB, 2 replicas
    - Memory Agent: 0.5 vCPU, 1 GB, 2 replicas
```

### 7.2 Storage Requirements

```yaml
PostgreSQL:
  Initial: 50 GB
  Growth: 10 GB/month (with 1000 rides/day)
  Backup: Daily snapshots, 30-day retention

Redis:
  Memory: 2 GB
  Persistence: AOF + RDB
  Backup: Hourly snapshots

Qdrant:
  Initial: 10 GB
  Growth: 5 GB/month
  Backup: Daily snapshots

Object Storage (S3):
  Profile photos: 5 MB × 10,000 users = 50 GB
  Receipts: 100 KB × 1000 rides/day × 365 = 36.5 GB/year
  Documents: 1 MB × 1000 drivers = 1 GB
```

### 7.3 Network Requirements

```yaml
Bandwidth:
  API Gateway: 100 Mbps
  Internal Services: 1 Gbps (VPC)
  Database: 10 Gbps (provisioned IOPS)

Latency:
  Inter-service: < 5ms (same AZ)
  Database: < 2ms
  Redis: < 1ms

External APIs:
  Google Maps: 1000 requests/second quota
  Firebase FCM: 500 messages/second
  Twilio: Rate limited per account
```

## 8. Monitoring Dependencies

### 8.1 Health Check Endpoints

```yaml
All Services:
  Endpoint: GET /health
  Response:
    {
      "status": "healthy",
      "service": "auth-service",
      "version": "1.0.0",
      "timestamp": "2026-01-29T12:00:00Z",
      "dependencies": {
        "database": "connected",
        "redis": "connected"
      }
    }
  
  Checks:
    - HTTP 200 = Healthy
    - HTTP 503 = Unhealthy (dependency down)
    - Timeout > 5s = Unhealthy

Readiness Probe:
  Endpoint: GET /ready
  Purpose: Kubernetes readiness check
  
Liveness Probe:
  Endpoint: GET /live
  Purpose: Kubernetes liveness check
```

### 8.2 Dependency Monitoring

```yaml
Tools:
  - Prometheus (metrics)
  - Grafana (visualization)
  - Jaeger (distributed tracing)
  - PagerDuty (alerting)

Key Metrics:
  - Dependency availability (%)
  - Dependency latency (p50, p95, p99)
  - Dependency error rate
  - Circuit breaker state
  - Retry attempts
  - Queue depth (Redis streams)

Alerts:
  - Dependency down > 1 minute
  - Error rate > 5%
  - Latency p95 > 500ms
  - Queue depth > 1000 messages
```

## 9. Scaling Considerations

### 9.1 Horizontal Scaling

```yaml
Stateless Services (Easy to scale):
  - API Gateway
  - Auth Service
  - Ride Service
  - Geo Service
  - Notification Service
  
  Scaling Trigger:
    - CPU > 70%
    - Memory > 80%
    - Request latency > 200ms
    - Queue depth > 100

Stateful Services (Requires care):
  - Wallet Service (transaction consistency)
  - Trust & Safety (risk calculation consistency)
  
  Strategy:
    - Partition by user_id hash
    - Sticky sessions
    - Distributed locks for critical operations

Database Scaling:
  Read Replicas:
    - 3 replicas for read-heavy queries
    - Route read traffic to replicas
    - Write to primary only
  
  Sharding:
    - Shard by user_id or region
    - Consider when > 1M users
```

### 9.2 Vertical Scaling

```yaml
When to Scale Up:
  - Memory constraints (OOM errors)
  - CPU throttling
  - Garbage collection pauses
  - Connection pool exhaustion

Services Likely to Need Vertical Scaling:
  - Memory Agent (AI/ML workloads)
  - Geo Service (spatial calculations)
  - Ride Service (state machine processing)
```

## 10. Disaster Recovery

### 10.1 Backup Strategy

```yaml
PostgreSQL:
  - Continuous WAL archiving
  - Daily full backups
  - Point-in-time recovery (PITR)
  - Cross-region replication

Redis:
  - RDB snapshots every hour
  - AOF persistence
  - Replica in different AZ

Qdrant:
  - Daily snapshots
  - Replicate to S3

Configuration:
  - Infrastructure as Code (Terraform)
  - Version controlled
  - Documented runbooks
```

### 10.2 Recovery Objectives

```yaml
RPO (Recovery Point Objective):
  - Database: 5 minutes (WAL archiving)
  - Redis: 1 hour (RDB snapshots)
  - Files: 24 hours (daily backups)

RTO (Recovery Time Objective):
  - Single service: 5 minutes
  - Single AZ: 15 minutes
  - Full region: 4 hours

DR Testing:
  - Quarterly failover drills
  - Documented procedures
  - Automated where possible
```

## Summary

| Component | Criticality | Scaling | HA Required |
|-----------|-------------|---------|-------------|
| API Gateway | Critical | Horizontal | Yes |
| Auth Service | Critical | Horizontal | Yes |
| Ride Service | Critical | Horizontal | Yes |
| Geo Service | Critical | Horizontal | Yes |
| Wallet Service | High | Horizontal | Yes |
| Notification Service | Medium | Horizontal | No |
| Trust & Safety | Medium | Horizontal | No |
| Memory Agent | Low | Vertical | No |
| PostgreSQL | Critical | Read replicas | Yes |
| Redis | Critical | Sentinel/Cluster | Yes |
| Qdrant | Low | Single instance | No |