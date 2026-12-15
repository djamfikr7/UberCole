# RideX Cloud Migration Guide

This document outlines the migration path from local development services to cloud-based production infrastructure.

## Overview

| Service | Development | Production (Cloud) |
|---------|-------------|-------------------|
| Database (PostgreSQL) | Local Docker | AWS RDS / Supabase / Neon |
| Database (MongoDB) | Local Docker | MongoDB Atlas |
| Cache (Redis) | Local Docker | AWS ElastiCache / Upstash |
| Event Bus (Kafka) | Local Docker | AWS MSK / Confluent Cloud |
| Object Storage (MinIO) | Local Docker | AWS S3 / Cloudflare R2 |
| Time-Series (InfluxDB) | Local Docker | InfluxDB Cloud |
| Maps (Self-hosted) | Nominatim/ORS | Mapbox / Google Maps API |
| Authentication | Local JWT | Auth0 / Firebase Auth |
| Push Notifications | Firebase (mock) | Firebase FCM |
| SMS | Twilio (mock) | Twilio |

---

## Phase 1: Database Migration

### PostgreSQL → AWS RDS / Supabase

```bash
# 1. Create RDS instance or Supabase project

# 2. Export local database
pg_dump -h localhost -U ridex -d ridex > ridex_backup.sql

# 3. Import to cloud
psql -h <cloud-host> -U <username> -d ridex < ridex_backup.sql

# 4. Update environment variables
DATABASE_URL=postgresql://<user>:<password>@<cloud-host>:5432/ridex
```

### MongoDB → MongoDB Atlas

```bash
# 1. Create Atlas cluster

# 2. Export local data
mongodump --uri="mongodb://localhost:27017/ridex" --out=./mongo_backup

# 3. Import to Atlas
mongorestore --uri="mongodb+srv://<user>:<password>@cluster.mongodb.net/ridex" ./mongo_backup/ridex

# 4. Update environment variables
MONGODB_URI=mongodb+srv://<user>:<password>@cluster.mongodb.net/ridex
```

### Redis → AWS ElastiCache / Upstash

```bash
# Update environment variables
REDIS_URL=redis://:<password>@<elasticache-endpoint>:6379
# or for Upstash
REDIS_URL=rediss://:<password>@<upstash-endpoint>:6379
```

---

## Phase 2: Event Bus Migration

### Kafka → AWS MSK / Confluent Cloud

```bash
# 1. Create MSK cluster or Confluent Cloud environment

# 2. Update environment variables
KAFKA_BROKERS=b-1.cluster.amazonaws.com:9092,b-2.cluster.amazonaws.com:9092

# 3. Create topics
./infrastructure/kafka/create-topics.sh
```

---

## Phase 3: Storage Migration

### MinIO → AWS S3

```javascript
// Update storage configuration
const storageConfig = {
  endpoint: 'https://s3.amazonaws.com',
  accessKey: process.env.AWS_ACCESS_KEY_ID,
  secretKey: process.env.AWS_SECRET_ACCESS_KEY,
  bucket: 'ridex-uploads',
  region: 'us-east-1',
};

// Migration script
aws s3 sync ./local-uploads s3://ridex-uploads/
```

---

## Phase 4: Maps Migration

### OpenStreetMap → Mapbox / Google Maps

```javascript
// Update map configuration
const MAP_CONFIG = {
  provider: 'mapbox', // or 'google'
  apiKey: process.env.MAPBOX_ACCESS_TOKEN,
  // For routing
  geocodeUrl: 'https://api.mapbox.com/geocoding/v5',
  directionsUrl: 'https://api.mapbox.com/directions/v5',
};
```

---

## Phase 5: Authentication Migration

### Local JWT → Auth0 / Firebase Auth

```javascript
// Option 1: Auth0
import { Auth0Client } from '@auth0/auth0-react-native';

const auth0 = new Auth0Client({
  domain: process.env.AUTH0_DOMAIN,
  clientId: process.env.AUTH0_CLIENT_ID,
});

// Option 2: Firebase Auth
import auth from '@react-native-firebase/auth';

// Keep local JWT as fallback for offline support
```

---

## Environment Variables Template

```bash
# Production Environment Variables

# Database
DATABASE_URL=postgresql://<user>:<password>@<rds-host>:5432/ridex
MONGODB_URI=mongodb+srv://<user>:<password>@cluster.mongodb.net/ridex

# Cache
REDIS_URL=rediss://:<password>@<upstash-host>:6379

# Kafka
KAFKA_BROKERS=<msk-broker-1>:9092,<msk-broker-2>:9092

# Storage
AWS_ACCESS_KEY_ID=<access-key>
AWS_SECRET_ACCESS_KEY=<secret-key>
S3_BUCKET=ridex-uploads

# Maps
MAPBOX_ACCESS_TOKEN=<mapbox-token>
# or
GOOGLE_MAPS_API_KEY=<google-api-key>

# Auth
AUTH0_DOMAIN=<tenant>.auth0.com
AUTH0_CLIENT_ID=<client-id>

# Payment
STRIPE_SECRET_KEY=sk_live_xxx
STRIPE_WEBHOOK_SECRET=whsec_xxx

# Notifications
FCM_SERVER_KEY=<fcm-server-key>
TWILIO_ACCOUNT_SID=<account-sid>
TWILIO_AUTH_TOKEN=<auth-token>

# Monitoring
SENTRY_DSN=<sentry-dsn>
```

---

## Deployment Checklist

- [ ] Provision cloud database instances
- [ ] Configure VPC and security groups
- [ ] Set up SSL/TLS certificates
- [ ] Configure environment variables in production
- [ ] Run database migrations
- [ ] Test authentication flow
- [ ] Verify payment integration
- [ ] Test push notifications
- [ ] Set up monitoring and alerts
- [ ] Configure CDN for static assets
- [ ] Set up backup schedules
- [ ] Document runbooks for operations

---

## Estimated Costs (Monthly)

| Service | Provider | Estimated Cost |
|---------|----------|----------------|
| PostgreSQL | AWS RDS | $50-100 |
| MongoDB | Atlas | $50-100 |
| Redis | Upstash | $10-30 |
| Kafka | Confluent | $50-100 |
| Storage | AWS S3 | $10-50 |
| Maps | Mapbox | $50-200 |
| Auth | Auth0 | $0-100 |
| **Total** | | **$220-680/mo** |

---

## Rollback Plan

1. Keep local development environment running
2. Maintain database backups every 6 hours
3. Document all configuration changes
4. Test rollback procedure before going live
5. Have on-call engineer available during migration