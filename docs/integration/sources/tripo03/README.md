# Trippo Platform - Quick Start Guide

## Prerequisites

- Docker & Docker Compose
- Node.js 18+ (for local development)
- Flutter 3.16+ (for mobile apps)

## Quick Start with Docker

### 1. Clone and Setup

```bash
git clone <repository-url>
cd Tripo03
cp .env.example .env
```

### 2. Start All Services

```bash
docker-compose up -d
```

This will start:
- PostgreSQL (port 5432)
- Redis (port 6379)
- RabbitMQ (port 5672, management: 15672)
- All backend services (ports 3001-3007)
- AI services (DeepFace, LibreTranslate)
- Monitoring (Prometheus: 9090, Grafana: 3000)

### 3. Initialize Database

```bash
docker-compose exec postgres psql -U trippo -d trippo -f /docker-entrypoint-initdb.d/init.sql
```

### 4. Access Services

- **Auth Service**: http://localhost:3001
- **Booking Service**: http://localhost:3002
- **Notification Service**: http://localhost:3003
- **Matching Service**: http://localhost:3004
- **Chat Service**: http://localhost:3006
- **AI Service**: http://localhost:3007
- **RabbitMQ Management**: http://localhost:15672 (trippo/trippo_secret)
- **Prometheus**: http://localhost:9090
- **Grafana**: http://localhost:3000 (admin/admin)

## Local Development

### Backend Services

```bash
cd backend/auth-service
npm install
npm run dev
```

### Flutter Apps

```bash
cd apps/rider_app
flutter pub get
flutter run
```

## Environment Variables

Create `.env` file:

```env
# Database
DATABASE_URL=postgresql://trippo:trippo_secret@localhost:5432/trippo

# Redis
REDIS_URL=redis://localhost:6379

# RabbitMQ
RABBITMQ_URL=amqp://trippo:trippo_secret@localhost:5672

# JWT
JWT_SECRET=your-super-secret-jwt-key

# SMTP (optional)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password

# Twilio (optional)
TWILIO_ACCOUNT_SID=your-account-sid
TWILIO_AUTH_TOKEN=your-auth-token
TWILIO_PHONE_NUMBER=+1234567890

# AI Services
DEEPFACE_URL=http://localhost:5001
LIBRETRANSLATE_URL=http://localhost:5000
```

## Testing

### Run All Tests

```bash
# Backend
npm test

# Flutter
flutter test
```

### API Testing

Use the provided Postman collection:
```bash
postman/Trippo-API.postman_collection.json
```

## Monitoring

### Grafana Dashboards

1. Open http://localhost:3000
2. Login: admin/admin
3. Navigate to Dashboards
4. Import dashboards from `infrastructure/monitoring/grafana/dashboards/`

### Prometheus Metrics

- Service health: http://localhost:9090/targets
- Metrics explorer: http://localhost:9090/graph

## Troubleshooting

### Services not starting

```bash
# Check logs
docker-compose logs -f <service-name>

# Restart specific service
docker-compose restart <service-name>
```

### Database connection issues

```bash
# Check PostgreSQL
docker-compose exec postgres pg_isready -U trippo

# Reset database
docker-compose down -v
docker-compose up -d postgres
```

### Clear all data

```bash
docker-compose down -v
docker-compose up -d
```

## Production Deployment

See `docs/DEPLOYMENT.md` for production deployment guide.

## Architecture

```
┌─────────────────┐
│  Flutter Apps   │
│  (Rider/Driver) │
└────────┬────────┘
         │
    ┌────▼────┐
    │   API   │
    │ Gateway │
    └────┬────┘
         │
    ┌────▼──────────────────────────┐
    │     Backend Services          │
    ├───────────────────────────────┤
    │ Auth │ Booking │ Matching     │
    │ Chat │ Notify  │ AI           │
    └────┬──────────────────────────┘
         │
    ┌────▼──────────────────────────┐
    │   Infrastructure              │
    ├───────────────────────────────┤
    │ PostgreSQL │ Redis │ RabbitMQ │
    │ Prometheus │ Grafana          │
    └───────────────────────────────┘
```

## Support

For issues and questions, please open a GitHub issue.
