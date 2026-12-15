# Phase 1: Infrastructure Setup

## Overview
**Duration**: 4 weeks
**Goal**: Establish development environment, CI/CD pipeline, and foundational infrastructure

## Week 1: Development Environment Setup

### 1.1 Local Development Environment

#### Tasks
- [ ] Install Docker Desktop 24.0+ and Docker Compose 2.20+
- [ ] Install Go 1.21+ for backend development
- [ ] Install Node.js 18 LTS and npm 10+
- [ ] Install Python 3.11+ for scripting
- [ ] Configure Git LFS for large files
- [ ] Set up code editors (VSCode/GoLand) with extensions

#### Deliverables
- Development toolchain documentation
- Editor configuration files (.editorconfig, .vscode/)
- Installation verification script

### 1.2 Git Repository Structure

#### Tasks
- [ ] Initialize monorepo structure
- [ ] Create .gitignore for all languages
- [ ] Set up branch strategy (main, develop, feature/*)
- [ ] Configure Git hooks (pre-commit, commit-msg)
- [ ] Create README.md and CONTRIBUTING.md

#### Repository Structure
```
uber-clone/
├── services/
│   ├── user-service/
│   ├── driver-service/
│   ├── trip-service/
│   ├── payment-service/
│   ├── map-service/
│   ├── notification-service/
│   ├── pricing-service/
│   └── admin-service/
├── apps/
│   ├── rider-ios/
│   ├── rider-android/
│   ├── driver-ios/
│   ├── driver-android/
│   └── admin-web/
├── infrastructure/
│   ├── docker/
│   ├── kubernetes/
│   ├── terraform/
│   └── helm/
├── docs/
├── scripts/
└── docker-compose.yml
```

#### Deliverables
- Complete repository structure
- Git hooks configured
- Branch protection rules

### 1.3 Docker Compose Environment

#### Tasks
- [ ] Create docker-compose.yml for local services
- [ ] Configure PostgreSQL 16 container
- [ ] Configure Redis 7 container
- [ ] Configure MongoDB 7 container
- [ ] Configure Kafka 3.6+ container
- [ ] Set up network isolation
- [ ] Create database initialization scripts
- [ ] Configure volume persistence

#### docker-compose.yml Services
```yaml
services:
  postgres:
    image: postgres:16
    environment:
      POSTGRES_PASSWORD: dev_password
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
      - ./scripts/init-db.sql:/docker-entrypoint-initdb.d/init.sql

  redis:
    image: redis:7
    ports:
      - "6379:6379"

  mongodb:
    image: mongo:7
    ports:
      - "27017:27017"

  kafka:
    image: confluentinc/cp-kafka:7.5.0
    ports:
      - "9092:9092"
```

#### Deliverables
- Working docker-compose.yml
- Database initialization scripts
- Service health check scripts
- Quick start guide

## Week 2: CI/CD Pipeline

### 2.1 GitHub Actions Workflows

#### Tasks
- [ ] Create ci.yml workflow (lint, test)
- [ ] Create build.yml workflow (Docker images)
- [ ] Create deploy-staging.yml workflow
- [ ] Create deploy-production.yml workflow
- [ ] Configure workflow secrets
- [ ] Set up matrix builds for multiple versions

#### CI Workflow (.github/workflows/ci.yml)
```yaml
name: CI

on:
  push:
    branches: [ develop, main ]
  pull_request:
    branches: [ develop, main ]

jobs:
  test-go-services:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        go-version: [1.21, 1.22]
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-go@v4
        with:
          go-version: ${{ matrix.go-version }}
      - run: make test-services

  test-frontend:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 18
      - run: npm ci
      - run: npm test
```

#### Deliverables
- Complete CI/CD workflows
- Automated testing pipeline
- Docker image building
- Deployment automation

### 2.2 Security Scanning

#### Tasks
- [ ] Configure Gosec for Go code
- [ ] Configure ESLint Security Plugin
- [ ] Set up Snyk for dependency scanning
- [ ] Configure Trivy for container scanning
- [ ] Set up Trufflehog for secret detection
- [ ] Define security gates

#### Deliverables
- Automated security scanning
- Security reports
- Blocking policies for critical issues

## Week 3: API Gateway & Service Mesh

### 3.1 Kong API Gateway

#### Tasks
- [ ] Deploy Kong using Docker
- [ ] Create kong.yml declarative config
- [ ] Configure JWT authentication plugin
- [ ] Configure rate limiting plugin
- [ ] Configure CORS plugin
- [ ] Configure request logging
- [ ] Set up SSL/TLS termination
- [ ] Configure upstream services

#### Kong Configuration (kong.yml)
```yaml
_format_version: "3.0"

services:
  - name: user-service
    url: http://user-service:8080
    routes:
      - name: user-routes
        paths:
          - /api/v1/users
        methods:
          - GET
          - POST
          - PUT
          - DELETE
    plugins:
      - name: jwt
      - name: rate-limiting
        config:
          minute: 100
          policy: local

  - name: trip-service
    url: http://trip-service:8080
    routes:
      - name: trip-routes
        paths:
          - /api/v1/trips
```

#### Deliverables
- Running Kong gateway
- Complete route configuration
- Authentication working
- Rate limiting active

### 3.2 Service Mesh (Istio)

#### Tasks
- [ ] Install Istio 1.19+ on local Kubernetes
- [ ] Configure namespace sidecar injection
- [ ] Set up Virtual Services
- [ ] Configure Destination Rules
- [ ] Enable mTLS (STRICT mode)
- [ ] Create Authorization Policies
- [ ] Configure Egress Gateway

#### Istio Configuration
```yaml
apiVersion: security.istio.io/v1beta1
kind: PeerAuthentication
metadata:
  name: default
  namespace: uber-clone
spec:
  mtls:
    mode: STRICT

---
apiVersion: security.istio.io/v1beta1
kind: AuthorizationPolicy
metadata:
  name: user-service-authz
  namespace: uber-clone
spec:
  selector:
    matchLabels:
      app: user-service
  rules:
    - from:
        - source:
            principals: ["cluster.local/ns/uber-clone/sa/trip-service"]
      to:
        - operation:
            methods: ["GET"]
            paths: ["/api/v1/users/*"]
```

#### Deliverables
- Istio installed and configured
- mTLS enabled between services
- Authorization policies active
- Service mesh observability

## Week 4: Message Queue & Monitoring

### 4.1 Kafka Setup

#### Tasks
- [ ] Deploy Kafka cluster (3 brokers)
- [ ] Create core topics with partitions
- [ ] Configure retention policies
- [ ] Set up Schema Registry (Avro)
- [ ] Configure Kafka Connect
- [ ] Create consumer groups
- [ ] Implement producer/consumer libraries

#### Kafka Topics
```bash
# User events
kafka-topics --create --topic user-events \
  --partitions 3 --replication-factor 2

# Driver events
kafka-topics --create --topic driver-events \
  --partitions 3 --replication-factor 2

# Trip events
kafka-topics --create --topic trip-events \
  --partitions 6 --replication-factor 2

# Payment events
kafka-topics --create --topic payment-events \
  --partitions 3 --replication-factor 2

# Notification events
kafka-topics --create --topic notification-events \
  --partitions 3 --replication-factor 2
```

#### Deliverables
- Running Kafka cluster
- Topics created and configured
- Producer/consumer test code
- Event schema definitions

### 4.2 Monitoring Stack

#### Tasks
- [ ] Deploy Prometheus Operator
- [ ] Configure service metrics endpoints
- [ ] Set up Grafana dashboards
- [ ] Deploy Loki for logging
- [ ] Configure Fluent Bit log collection
- [ ] Deploy Jaeger for tracing
- [ ] Configure AlertManager
- [ ] Create alert rules

#### Prometheus Configuration
```yaml
apiVersion: monitoring.coreos.com/v1
kind: ServiceMonitor
metadata:
  name: user-service-monitor
spec:
  selector:
    matchLabels:
      app: user-service
  endpoints:
    - port: metrics
      interval: 30s
```

#### Grafana Dashboards
- System Overview (CPU, Memory, Network)
- Service Health (Request rate, Error rate, Duration)
- Database Performance (Connections, Query time)
- Kafka Metrics (Lag, Throughput)

#### Deliverables
- Complete monitoring stack
- Pre-configured dashboards
- Alert rules defined
- Log aggregation working

## Phase 1 Acceptance Criteria

### Infrastructure
- ✅ All developers can run `docker-compose up` successfully
- ✅ All infrastructure services start within 2 minutes
- ✅ Database connections verified
- ✅ Kafka topics created and accessible

### CI/CD
- ✅ CI pipeline runs on every commit
- ✅ All tests pass
- ✅ Security scans complete
- ✅ Docker images build successfully

### API Gateway
- ✅ Kong routes requests correctly
- ✅ JWT authentication works
- ✅ Rate limiting enforced
- ✅ 401 returned for unauthorized requests

### Service Mesh
- ✅ mTLS enabled between services
- ✅ Authorization policies enforced
- ✅ Service-to-service communication encrypted

### Monitoring
- ✅ Metrics collected from all services
- ✅ Logs aggregated in Loki
- ✅ Traces visible in Jaeger
- ✅ Alerts configured and tested

## Risks & Mitigation

| Risk | Impact | Mitigation |
|------|--------|------------|
| Docker performance issues on local machines | High | Provide cloud dev environments |
| Kafka complexity for developers | Medium | Create abstraction libraries |
| Istio learning curve | Medium | Provide training and documentation |
| CI/CD pipeline too slow | Medium | Optimize with caching and parallelization |

## Team Structure

### Required Roles
- **DevOps Engineer** (1): Infrastructure setup
- **Backend Engineer** (2): Service scaffolding
- **Frontend Engineer** (1): Development environment
- **QA Engineer** (1): Testing infrastructure

## Next Phase

After completing Phase 1, proceed to:
- [Phase 2: Core Features](phase-2-core-features.md)

## Resources

- [Docker Compose Documentation](https://docs.docker.com/compose/)
- [Kong Gateway Documentation](https://docs.konghq.com/)
- [Istio Documentation](https://istio.io/latest/docs/)
- [Kafka Documentation](https://kafka.apache.org/documentation/)
- [Prometheus Documentation](https://prometheus.io/docs/)
