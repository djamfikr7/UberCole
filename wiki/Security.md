---
title: Security Architecture
status: draft
last_updated: 2026-07-11
---

# Security Architecture

Defense-in-depth across the platform. Aligned with [[NonFunctionalRequirements]] security table.

---

## Authentication Flow

### Login + JWT Issue

```mermaid
sequenceDiagram
    participant App
    participant API
    participant DB
    App->>API: POST /auth/login {email, password}
    API->>DB: get user by email or phone
    API->>API: argon2.verify(passwordHash, password)
    API->>API: sign JWT (userId, role) — 15 min
    API->>API: generate refresh token — 7 days
    API->>DB: store refresh token
    API-->>App: 200 {accessToken, refreshToken, user}
```

### Refresh Token Rotation

```mermaid
sequenceDiagram
    participant App
    participant API
    participant DB
    App->>API: POST /auth/refresh {refreshToken}
    API->>DB: lookup by token
    API->>DB: revoke old token (rotation)
    API->>API: issue new access + refresh tokens
    API->>DB: store new refresh token
    API-->>App: 200 {new access, new refresh}
```

### Logout

```
POST /auth/logout {refreshToken}
  → DB: mark token revoked
  → 200 OK
```

## Password Hashing

| Setting | Value |
|---------|-------|
| Algorithm | **Argon2id** |
| Memory cost | 64 MiB (`memoryCost: 65536` KiB) |
| Time cost | 3 iterations (`timeCost: 3`) |
| Parallelism | 4 threads (`parallelism: 4`) |
| Salt | Per-password random (auto) |

Alternative considered: bcrypt. Rejected because Argon2 memory-hard is GPU-attack resistant.

```typescript
import argon2 from 'argon2';
const hash = await argon2.hash(password, {
  type: argon2.argon2id,
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 4,
});
```

## Authorization — RBAC

Each route declares its required roles:

```typescript
fastify.post('/admin/...', { preHandler: [fastify.authorize(['ADMIN'])] }, handler);
fastify.post('/dispatcher/...', { preHandler: [fastify.authorize(['ADMIN', 'DISPATCHER'])] }, handler);
fastify.post('/trips', { preHandler: [fastify.authorize(['RIDER'])] }, handler);
```

Resources are also owner-checked (e.g., rider can only see own trips):

```typescript
if (role === 'RIDER' && trip.riderId !== userId) {
  return reply.status(403).send({ error: 'FORBIDDEN' });
}
```

## Token Management

| Token | Lifetime | Storage | Rotation |
|-------|----------|---------|----------|
| Access (JWT) | 15 min | Memory only (React Native keychain) | On every refresh |
| Refresh | 7 days | Secure storage | Each refresh issues a new one, revokes old |

JWT claims:
```json
{
  "userId": "ckl...", 
  "role": "RIDER", 
  "iat": 1700000000, 
  "exp": 1700000900
}
```

## Input Validation

All endpoints validate requests with **Zod** schemas anchored in route handlers:

```typescript
const createTripSchema = z.object({
  pickupLat: z.number().min(-90).max(90),
  // ...
});
const data = createTripSchema.parse(request.body);
```

Returns `400 VALIDATION_ERROR` with field details if validation fails.

## Rate Limiting

| Scope | Limit |
|-------|-------|
| Global per IP | 100 req/min |
| Per user (auth) | 1000 req/min |
| Login | 5 / minute / IP |
| Trip request | 10 / minute / user |

Implemented with `@fastify/rate-limit` backed by Redis (multi-instance safe).

## HTTP Security Headers

`@fastify/helmet` enables:

| Header | Value |
|--------|-------|
| HSTS | max-age=31536000; includeSubDomains |
| CSP | strict, no inline scripts; nonce-based |
| X-Content-Type-Options | nosniff |
| X-Frame-Options | DENY |
| Referrer-Policy | strict-origin-when-cross-origin |
| Permissions-Policy | geolocation=(self), camera=(self) |

## SQL Injection Prevention

- ORM: Prisma with parameterized queries — raw SQL escaped/locked
- No string concatenation into SQL anywhere
- All admin queries that use raw SQL require `prisma.$queryRaw` with tagged template literals

## XSS Prevention

- All user-provided strings rendered through React (auto-escaped)
- Backend returns raw HTML only if explicitly requested (never in MVP scope)
- CSP level: `default-src 'self'`

## CSRF

- Auth is JWT bearer-token only, never cookies
- If frontend uses cookies for anything except the JWT, set `SameSite=Strict`
- Mobile apps cannot perform CSRF (no cookie jar)

## PII Handling

| Item | Storage |
|------|---------|
| Profile PII (email, phone, name) | Postgres encrypted at rest by DB-level encryption |
| Payment card data | Sent directly to Stripe (never stored) |
| Driver docs | MinIO encrypted at rest, scoped RBAC |
| Audit logs | Append-only Postgres table + tamper-evident hash chain |

## Secrets Management

| Env | Method |
|-----|--------|
| Local dev | `.env` (gitignored) + `.env.example` template |
| Production | Docker secrets + k8s secrets (encrypted) |

HMAC secrets are rotatable without downtime (next token issuance uses new secret; old tokens verified by old key for grace period).

## Auditor Access

- Every admin action logged to `audit_log` table
- Auth events (login/logout/failed login) logged
- All API access logged at INFO with masked PII

## Threat Model Summary

| Threat | Mitigation |
|--------|------------|
| Brute force password | Argon2 + rate limit + lockouts |
| Stolen JWT | Short life + refresh rotation + device fingerprint (V2) |
| Stolen refresh token | Rotation + revocation list |
| MITM | TLS 1.3 + HSTS |
| SQL injection | Parameterized Prisma queries |
| Server compromise | Encrypted PII + minimal blast radius |
| DoS | Rate limit + CDN + auto-scale |
| Insider threat | Audit log + least-privilege RBAC |

## Compliance Notes

| Standard | Approach |
|----------|---------|
| GDPR | Right to be forgotten → soft-delete + crypto-shred |
| CCPA | Privacy disclosures; opt-out |
| PCI-DSS | Stripe handles — SAQ-A eligible |

## Related

- [[Authentication]]
- [[CodingStandards]]
- [[APIStandards]]
- [[IncidentResponse]]
