# Service: API Gateway

**From Architecture**: docs/architecture/architecture.md
**Service ID**: S1
**Version**: 1.0
**Status**: Draft

---

## Service Overview

The API Gateway is the single entry point for all client requests (mobile apps, web admin). It handles authentication, rate limiting, request routing, and provides unified access to all backend microservices.

---

## Tech Stack

- **Runtime**: Node.js 20+
- **Framework**: Express.js 4.18+
- **Language**: TypeScript 5.3
- **Middleware**: CORS, Helmet, Morgan (logging)
- **Rate Limiting**: Redis-based
- **API Documentation**: Swagger/OpenAPI 3.0

---

## Responsibilities

1. **Request Routing**: Route requests to microservices based on path prefix
2. **Authentication**: Validate JWT tokens (from Auth Service)
3. **Rate Limiting**: Enforce rate limits per endpoint (100 rpm default)
4. **Logging**: Request/response logging (structured JSON)
5. **Error Handling**: Unified error response format
6. **Health Checks**: Health check endpoints for all services
7. **CORS Configuration**: Whitelist frontend domains

---

## API Routes

| Route Prefix | Target Service | Endpoints |
|-------------|----------------|-----------|
| `/api/v1/auth/*` | auth-service | All auth endpoints |
| `/api/v1/users/*` | user-service | All user endpoints |
| `/api/v1/drivers/*` | user-service | All driver endpoints |
| `/api/v1/rides/*` | ride-service | All ride endpoints |
| `/api/v1/matching/*` | matching-service | All matching endpoints |
| `/api/v1/payments/*` | payment-service | All payment endpoints |
| `/api/v1/notifications/*` | notification-service | All notification endpoints |
| `/api/v1/fraud/*` | fraud-service | All fraud endpoints |
| `/api/v1/analytics/*` | analytics-service | All analytics endpoints |

---

## Rate Limiting Configuration

```yaml
default:
  rpm: 100
  burst: 200

rides/create:
  rpm: 5
  burst: 10

auth/login:
  rpm: 10
  burst: 20
```

---

## Security

- **CORS**: Allow-list frontend domains only
- **WAF**: AWS WAF integration (via CloudFront)
- **Authentication**: Validate JWT on all protected routes
- **Input Validation**: Zod schemas on request bodies
- **Rate Limiting**: Redis-based sliding window
- **Secrets**: JWT secret from AWS Secrets Manager

---

## Error Response Format

```json
{
  "success": false,
  "error": {
    "message": "Error message",
    "code": "ERROR_CODE"
  }
}
```

---

## Health Check

**Endpoint**: `/health`
**Response**:
```json
{
  "status": "ok",
  "service": "api-gateway",
  "version": "1.0.0",
  "timestamp": "ISO-8601"
}
```

---

## Monitoring

**Metrics**:
- `http_requests_total` (per route)
- `http_request_duration_seconds` (p50, p95, p99)
- `http_requests_rate_limited_total`
- `http_errors_total` (4xx, 5xx)

**Logs**:
- All requests with correlation ID
- All error responses
- Rate limit violations

---

## Deployment

**Environment**: AWS EKS
**Scaling**: Horizontal pod autoscaler (HPA)
**Replicas**: 2 minimum (for high availability)
**Ingress**: AWS ALB + CloudFront (WAF)

---

**Status**: Draft - Ready for Implementation
