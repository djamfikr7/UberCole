---
title: API Standards
status: draft
last_updated: 2026-07-11
---

# API Standards

REST conventions, error format, pagination, versioning, OpenAPI spec.

---

## REST Conventions

### URL Patterns

| Pattern | Example | Notes |
|---------|---------|-------|
| Resource collection | `GET /api/v1/trips` | List (paginated) |
| Resource single | `GET /api/v1/trips/:id` | Detail |
| Resource action | `POST /api/v1/trips/:id/cancel` | Action verbs on resource |
| Resource nested | `GET /api/v1/users/:id/trips` | Sub-collection |
| Search | `GET /api/v1/trips?status=active&q=` | Query params |

### Verb Usage

| Verb | Purpose |
|------|---------|
| GET | Read (idempotent) |
| POST | Create resource OR trigger action |
| PATCH | Partial update |
| PUT | Full replace (rare; use PATCH unless required) |
| DELETE | Remove |

### URL Versioning

- Prefix `/api/v{n}/`
- Bump major for breaking changes
- Old versions supported for 6 months
- Sunset header announces deprecation

## Response Format

### Success

```json
{
  "data": { /* payload */ },
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 137,
    "pages": 7
  }
}
```

### Error

```json
{
  "error": {
    "code": "TRIP_NOT_FOUND",
    "message": "No trip found with the given ID",
    "details": { "id": "ckl_abcd1234" }
  }
}
```

### Pagination

Cursor-based for trips, offset-based for simple lists:

```
GET /api/v1/trips?limit=20&cursor=<id>
GET /api/v1/users?page=2&limit=50
```

Response includes `next_cursor` or `next_page` in meta.

## HTTP Status Codes

| Code | Use |
|------|-----|
| 200 | OK (GET, PATCH success) |
| 201 | Created (POST) |
| 204 | No Content (DELETE) |
| 400 | Validation error |
| 401 | Missing/invalid auth |
| 403 | Authenticated but not allowed |
| 404 | Resource not found |
| 409 | Conflict (duplicate, state machine) |
| 422 | Business rule violation |
| 429 | Rate limited |
| 500 | Server error |
| 502/503/504 | Backend/dependency unavailable |

## Error Codes (Standard)

| Code | Meaning |
|------|---------|
| `VALIDATION_ERROR` | Schema validation failed |
| `UNAUTHORIZED` | Token missing/invalid/expired |
| `FORBIDDEN` | Auth OK but permission denied |
| `NOT_FOUND` | Resource not found |
| `CONFLICT` | Conflict with current state |
| `RATE_LIMITED` | Too many requests |
| `INTERNAL_ERROR` | Unexpected server error |

Module-specific codes applied per [[ErrorHandling]]:

- `trip-not-found`, `trip-not-cancellable`, `trip-active-exists`
- `driver-offline`, `document-expired`, `rating-too-low`, etc.

## Versioning & Deprecation

- Add `Sunset` header for deprecated routes
- New version endpoints live side-by-side with old
- Migration guide published

```
GET /api/v1/trips
Sunset: 2026-12-31
Deprecation: true
Link: </api/v2/trips>; rel="successor-version"
```

## OpenAPI Spec

Backend auto-generates OpenAPI via `@fastify/swagger` and serves at `/docs` (Swagger UI) and `/openapi.json`.

Spec is the contract source for:
- Frontend type generation (run `npm run types:gen`)
- Postman collection for manual testing
- Contract testing (Pact providers/consumers)

## Rate Limiting

| Layer | Limit |
|-------|-------|
| IP | 100 req/min |
| User (authenticated) | 1000 req/min |
| Login | 5/min/IP |
| Trip creation | 10/min/user |

Headers:

```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 47
X-RateLimit-Reset: 1700000900
```

When exceeded: `429 Too Many Requests` with `Retry-After`.

## Multi-Tenant Reserved

Reserved for future V2 (multi-region, multi-brand). Endpoints will gain brandId path segment.

## Idempotency

For POST endpoints that mutate state, accept `Idempotency-Key` header:

```
POST /api/v1/payments
Idempotency-Key: <client-generated-uuid>
```

Backend caches response for 24h by key. Replay returns same response without re-executing.

## CORS

Allowlist:

```
http://localhost:3000   (admin-web)
http://localhost:3003   (dispatcher-web)
http://localhost:8081   (rider-mobile expo)
http://localhost:8082   (driver-mobile expo)
```

Production: exact domains only (no wildcards).

## Request Tracing

Every response includes:

```
X-Request-Id: <uuid>
```

Logs and traces correlate by this ID.

## Related

- [[Backend]]
- [[ErrorHandling]]
- [[TestingStrategy]]
- [[Security]]
