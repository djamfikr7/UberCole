# Integrations

**Generated:** 2026-03-25
**Focus:** External Integrations

## Overview

RideX integrates with multiple third-party services for payments, communications, maps, and authentication. All integrations are currently mocked for development.

## Maps & Location Services

### OpenStreetMap (OSM)
- **Purpose**: Map tiles and base geography
- **Status**: Ready (free, no API key needed)
- **Usage**: React Native Maps with OSM tile provider

### OpenRouteService (ORS)
- **Purpose**: Routing, distance calculation, ETA
- **Status**: Requires API key
- **Endpoint**: `https://api.openrouteservice.org/v2/directions/driving-car`
- **Limits**: Free tier: 2000 requests/day

### Nominatim
- **Purpose**: Geocoding (address → coords) and reverse geocoding (coords → address)
- **Status**: Ready (free, rate-limited)
- **Endpoint**: `https://nominatim.openstreetmap.org`
- **Limits**: 1 request/second (need to cache results)

## Payment Services

### Stripe
- **Purpose**: Card payments, payouts to drivers
- **Status**: Mocked (test keys needed)
- **Features Used**:
  - Payment Intents for ride payments
  - Connect for driver payouts
  - Webhooks for payment events

### Implementation Needed
```typescript
// payment-service/src/services/stripe.service.ts
- createPaymentIntent()
- confirmPayment()
- createPayout()
- handleWebhook()
```

## Communication Services

### Twilio
- **Purpose**: SMS (OTP), Voice calls (driver-rider), Emergency calls
- **Status**: Mocked
- **Features**:
  - SMS for OTP verification
  - Voice for anonymous driver-rider calls
  - Emergency call recording

### Firebase Cloud Messaging (FCM)
- **Purpose**: Push notifications
- **Status**: Mocked
- **Features**:
  - Ride status updates
  - Driver arrival notifications
  - Promotional messages

### SendGrid
- **Purpose**: Transactional emails
- **Status**: Mocked
- **Features**:
  - Welcome emails
  - Receipt emails
  - Document verification status

## Authentication Services

### Google OAuth
- **Purpose**: Social login
- **Status**: Mocked
- **Features**:
  - One-tap sign in
  - Profile data retrieval

### Phone Authentication (Custom)
- **Purpose**: Primary auth method
- **Status**: Implemented with mock OTP
- **OTP**: Dev mode uses '123456'

## Object Storage

### MinIO (Local Development)
- **Purpose**: File storage (documents, photos)
- **Status**: Ready in Docker
- **Console**: http://localhost:9001
- **Credentials**: ridex_admin / ridex_secret_2024

### AWS S3 (Production)
- **Purpose**: Cloud file storage
- **Status**: Not configured
- **Migration**: MinIO is S3-compatible, minimal changes needed

## Analytics & Monitoring

### InfluxDB
- **Purpose**: Time-series metrics
- **Status**: Ready in Docker
- **Features**:
  - Ride metrics
  - Driver performance
  - Demand patterns

### Jaeger
- **Purpose**: Distributed tracing
- **Status**: Ready in Docker
- **Features**:
  - Request tracing across services
  - Performance analysis

### Prometheus + Grafana
- **Purpose**: Metrics & dashboards
- **Status**: Ready in Docker
- **Features**:
  - Service health monitoring
  - Custom dashboards

## Integration Status Summary

| Integration | Status | API Key Needed | Priority |
|-------------|--------|----------------|----------|
| OpenStreetMap | ✅ Ready | No | N/A |
| OpenRouteService | ⚠️ Key needed | Yes | High |
| Nominatim | ✅ Ready | No | N/A |
| Stripe | 🔴 Mock | Yes (test) | High |
| Twilio | 🔴 Mock | Yes | Medium |
| Firebase | 🔴 Mock | Yes | High |
| SendGrid | 🔴 Mock | Yes | Low |
| Google OAuth | 🔴 Mock | Yes | Medium |
| MinIO | ✅ Ready | No | N/A |

## Gaps & Recommendations

### Critical
1. **Get OpenRouteService API key** - Required for routing
2. **Set up Stripe test account** - Required for payments
3. **Configure Firebase project** - Required for push notifications

### Recommendations
1. Cache Nominatim results in Redis (1 req/sec limit)
2. Use Stripe test mode for development
3. Set up separate Firebase projects for dev/staging/prod
4. Configure Twilio with a test phone number
5. Implement retry logic with exponential backoff for all external APIs
