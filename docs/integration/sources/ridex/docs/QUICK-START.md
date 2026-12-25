# RideX Platform - Quick Start Guide

Get the RideX platform running locally in under 10 minutes.

---

## Prerequisites

- **Node.js** 18+ (check: `node --version`)
- **Docker** & Docker Compose (check: `docker --version`)
- **npm** 9+ (check: `npm --version`)
- **Git** (check: `git --version`)

---

## Step 1: Clone & Install

```bash
# Navigate to project directory
cd /media/fi/NewVolume8/project01/UberCone091/ridex

# Install all dependencies (monorepo)
npm install

# This installs dependencies for:
# - All 16 microservices
# - All 4 mobile/web apps
# - All 7 shared packages
```

---

## Step 2: Environment Setup

```bash
# Copy example environment file
cp .env.example .env

# Edit .env with your configuration (optional for local dev)
# Default values work for local development
```

### Key Environment Variables (Development)

```env
# Database
DATABASE_URL="postgresql://ridex:ridex_secret_2024@localhost:5432/ridex"
MONGODB_URI="mongodb://ridex:ridex_secret_2024@localhost:27017/ridex"
REDIS_URL="redis://localhost:6379"

# Kafka
KAFKA_BROKERS="localhost:9092"

# JWT
JWT_SECRET="your-super-secret-jwt-key-change-in-production"

# External APIs (mock keys for development)
STRIPE_SECRET_KEY="sk_test_..."
TWILIO_ACCOUNT_SID="AC..."
TWILIO_AUTH_TOKEN="..."
FIREBASE_SERVER_KEY="..."
```

---

## Step 3: Start Infrastructure

Start all infrastructure services (PostgreSQL, MongoDB, Redis, Kafka, etc.):

```bash
# Option 1: Using Make
make infra

# Option 2: Using npm script
npm run docker:infra

# Option 3: Using docker-compose directly
docker-compose -f docker-compose.full.yml up -d postgres mongodb redis zookeeper kafka minio influxdb jaeger prometheus grafana
```

**Wait 30 seconds** for all services to be healthy.

### Verify Infrastructure

```bash
# Check all containers are running
docker ps

# You should see:
# - ridex-postgres (port 5432)
# - ridex-mongodb (port 27017)
# - ridex-redis (port 6379)
# - ridex-kafka (port 9092)
# - ridex-zookeeper (port 2181)
# - ridex-minio (port 9000)
# - ridex-influxdb (port 8086)
# - ridex-jaeger (port 16686)
# - ridex-prometheus (port 9090)
# - ridex-grafana (port 3001)
```

---

## Step 4: Database Setup

```bash
# Run Prisma migrations
npm run db:migrate

# Seed database with test data
npm run db:seed

# This creates:
# - Vehicle types (Sedan, SUV, Premium)
# - Test users (riders and drivers)
# - Sample pricing configurations
```

---

## Step 5: Start Services

### Option A: All Services in Docker (Recommended for Testing)

```bash
# Start all 16 microservices in Docker
make services

# Or
npm run docker:services
```

### Option B: Services Locally (Recommended for Development)

```bash
# Start all services in development mode with hot reload
npm run dev

# This starts:
# - API Gateway (port 9000)
# - Auth Service (port 3001)
# - User Service (port 3002)
# - Ride Service (port 3003)
# - Driver Service (port 3004)
# - Location Service (port 3005)
# - Matching Service (port 3006)
# - Payment Service (port 3007)
# - Notification Service (port 3008)
# - Chat Service (port 3009)
# - Map Service (port 3010)
# - Surge Service (port 3011)
# - Analytics Service (port 3012)
# - Admin Service (port 3013)
# - Scheduler Service (port 3014)
# - Safety Service (port 3015)
```

---

## Step 6: Verify Services

```bash
# Check API Gateway health
curl http://localhost:9000/health

# Expected response:
# {"status":"ok","timestamp":"2026-03-29T..."}

# Check all services via gateway
curl http://localhost:9000/api/auth/health
curl http://localhost:9000/api/rides/health
curl http://localhost:9000/api/drivers/health
# ... etc
```

---

## Step 7: Run Tests (Optional)

```bash
# Run all unit tests
npm run test

# Run integration tests
npm run test:integration

# Run E2E tests
npm run test:e2e

# Run multi-agent test harness
cd tests/multi-agent
npm install
npm start
```

---

## Step 8: Access Dashboards

### Monitoring & Observability

- **Grafana:** http://localhost:3001 (admin/admin)
- **Prometheus:** http://localhost:9090
- **Jaeger:** http://localhost:16686
- **MinIO:** http://localhost:9001 (minioadmin/minioadmin)

### Admin Web Dashboard

```bash
cd apps/admin-web
npm install
npm run dev

# Access at: http://localhost:3000
```

---

## Step 9: Start Mobile Apps (Optional)

### Rider App

```bash
cd apps/rider-app
npm install

# iOS
npm run ios

# Android
npm run android
```

### Driver App

```bash
cd apps/driver-app
npm install

# iOS
npm run ios

# Android
npm run android
```

---

## Common Commands

### Development

```bash
# Start everything
make all

# Stop everything
make down

# View logs
make logs

# Clean everything (removes volumes)
make clean

# Restart infrastructure
make infra
```

### Database

```bash
# Run migrations
npm run db:migrate

# Seed data
npm run db:seed

# Reset database (migrate + seed)
npm run db:reset

# Open Prisma Studio
npm run db:studio
```

### Testing

```bash
# Unit tests
npm run test

# Watch mode
npm run test:watch

# Coverage
npm run test:coverage

# Integration tests
npm run test:integration

# E2E tests
npm run test:e2e
```

---

## Troubleshooting

### Port Already in Use

```bash
# Find process using port
lsof -i :9000

# Kill process
kill -9 <PID>
```

### Docker Issues

```bash
# Remove all containers
docker-compose -f docker-compose.full.yml down

# Remove volumes
docker-compose -f docker-compose.full.yml down -v

# Rebuild images
docker-compose -f docker-compose.full.yml build --no-cache
```

### Database Connection Issues

```bash
# Check PostgreSQL is running
docker logs ridex-postgres

# Check MongoDB is running
docker logs ridex-mongodb

# Reset database
npm run db:reset
```

### Kafka Issues

```bash
# Check Kafka is running
docker logs ridex-kafka

# Check Zookeeper is running
docker logs ridex-zookeeper

# Restart Kafka
docker restart ridex-kafka ridex-zookeeper
```

---

## Development Workflow

### Making Changes

1. **Edit code** in your IDE
2. **Services auto-reload** (if using `npm run dev`)
3. **Run tests** to verify changes
4. **Commit changes** with descriptive message

### Adding a New Service

1. Create service directory in `/services/`
2. Copy `package.json` from existing service
3. Implement service logic
4. Add to `docker-compose.full.yml`
5. Add to root `package.json` scripts
6. Write tests

### Adding a New Feature

1. Update Prisma schema if needed
2. Run migrations: `npm run db:migrate`
3. Implement feature in service
4. Add Kafka events if needed
5. Update API Gateway routes
6. Write tests
7. Update documentation

---

## Next Steps

- Read [Architecture Documentation](./ARCHITECTURE.md)
- Review [API Documentation](./API.md)
- Check [Deployment Guide](./DEPLOYMENT.md)
- See [Project Status](./PROJECT-STATUS.md)

---

## Support

- **Issues:** Check logs in `/logs/` directory
- **Documentation:** `/docs/` directory
- **Planning:** `/.planning/` directory
- **Tests:** `/tests/` directory

---

**Happy Coding! 🚀**
