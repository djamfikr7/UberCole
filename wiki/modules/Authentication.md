---
title: Authentication
status: implemented
last_updated: 2026-07-29
parent_module: Authentication
---

# Authentication

Local JWT authentication with Argon2 password hashing, access + refresh token rotation, and role-based authorization.

---

## Overview

The Authentication module provides local-first user registration and login (no third-party OAuth). Users authenticate with email or phone + password. Access tokens are short-lived JWTs (15 min); refresh tokens are opaque 48-byte hex strings stored in the database (7-day expiry, single-use rotation). Passwords are hashed with Argon2id. It is owned by the Authentication team.

References: [[../../Vision]] · [[../../TechStack]] · [[../../Architecture]] · [[../../Security]]

## Requirements

- Functional: see [[../../FunctionalRequirements]]
- Non-functional: see [[../../NonFunctionalRequirements]]
- Performance: see [[../../PerformanceTargets]]

## Business Rules

Specific rules this module enforces:

- Registration requires either a valid email or phone number (at least one)
- Passwords must be 8–128 characters; hashed with Argon2id (memoryCost=65536, timeCost=3, parallelism=4)
- Access tokens expire in 15 minutes; refresh tokens expire in 7 days
- Refresh tokens are single-use: each rotation revokes the old token and creates a new one
- Changing password revokes all active refresh tokens (force re-login on all devices)
- Suspended users (status `SUSPENDED`) cannot log in
- Role-based authorization: `RIDER`, `DRIVER`, `ADMIN`, `DISPATCHER`
- Referral codes can be applied during registration or post-registration (one per rider)
- Auth endpoints have a stricter rate limit (10/min production, 200/min development)
- MVP: all users are auto-verified on registration (`isVerified: true`)

## Architecture

Pattern: Route plugin registered on Fastify prefix `/api/v1/auth`.

```
src/
  routes/auth.routes.ts   # HTTP handlers + Zod validation
  services/referral.service.ts  # Referral code generation + application
  utils/logger.ts          # Pino structured logging
```

## Database

Prisma models: `apps/backend/prisma/schema.prisma` — relevant models: `User`, `RefreshToken`, `RiderProfile`, `DriverProfile`.

**User** — core account. Fields: `email` (unique, optional), `phone` (unique, optional), `passwordHash`, `fullName`, `avatarUrl`, `role` (UserRole enum), `status` (UserStatus enum), `isVerified`, `emailVerified`, `phoneVerified`, `referralCode` (unique, optional).

**RefreshToken** — opaque token storage. Fields: `token` (unique, 48-byte hex), `userId` (FK → User), `expiresAt`, `revoked` (boolean). Cascade-deleted when user is deleted.

**RiderProfile** — auto-created on RIDER registration. Fields: `referredBy`, `preferredVehicleType`, stats (`totalTrips`, `totalSpent`, `ratingAvg`).

**DriverProfile** — auto-created on DRIVER registration. Fields: `status` (DriverStatus), `vehicles`, `documents`, location, stats, suspension tracking.

## API

REST endpoints (versioned `/api/v1/auth/...`):

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | /api/v1/auth/register | Public | Register new user (email or phone + password) |
| POST | /api/v1/auth/login | Public | Log in with email or phone + password |
| POST | /api/v1/auth/refresh | Public | Rotate refresh token, get new access token |
| POST | /api/v1/auth/logout | Bearer | Revoke a specific refresh token |
| GET | /api/v1/auth/me | Bearer | Get current user with profile details |
| POST | /api/v1/auth/apply-referral | Bearer | Apply a referral code post-registration |

### POST /auth/register

**Body (Zod validated):**
```json
{
  "email": "rider@example.com",   // optional, one of email/phone required
  "phone": "+1234567890",         // optional
  "password": "securepassword",   // 8-128 chars
  "fullName": "Jane Doe",         // 2-100 chars
  "role": "RIDER",                // RIDER or DRIVER (default RIDER)
  "referralCode": "ABC123"        // optional
}
```

**Response (201):** `{ user, accessToken, refreshToken, referral? }`

**Errors:** `400 VALIDATION_ERROR`, `409 USER_EXISTS`

### POST /auth/login

**Body:** `{ email?, phone?, password }`

**Response:** `{ user, accessToken, refreshToken }`

**Errors:** `400 VALIDATION_ERROR`, `401 INVALID_CREDENTIALS`, `403 ACCOUNT_SUSPENDED`

### POST /auth/refresh

**Body:** `{ refreshToken }`

**Response:** `{ accessToken, refreshToken }` — old token revoked, new pair issued.

**Errors:** `400 VALIDATION_ERROR`, `401 INVALID_REFRESH_TOKEN`

### POST /auth/logout

**Body:** `{ refreshToken? }` — revokes the specified token for the current user.

### GET /auth/me

Returns full user object with `riderProfile` or `driverProfile` (including active vehicle).

### POST /auth/apply-referral

**Body:** `{ referralCode }` — applies a referral code after registration. Only one referral per rider.

**Errors:** `409 ALREADY_REFERRED`

Errors follow [[../../APIStandards#error-format]].

## Security

- **Password hashing:** Argon2id with high memory cost (64 MB), 3 iterations, 4 parallelism lanes
- **JWT:** Short-lived access tokens (15 min) signed with `JWT_SECRET`; separate `JWT_REFRESH_SECRET` for refresh tokens
- **Rate limiting:** Auth endpoints limited to 10 req/min (production) to prevent brute-force
- **Refresh token rotation:** Each use revokes the old token; stolen tokens become useless after one rotation
- **Password change:** Revokes all active refresh tokens, forcing re-authentication on all devices

## State Machine

User lifecycle:

```
ACTIVE ──→ SUSPENDED  (admin action)
   │
   └────→ DELETED     (soft delete)
```

Refresh token lifecycle:

```
ACTIVE ──→ REVOKED    (rotation, logout, or password change)
   │
   └────→ EXPIRED     (7-day TTL elapsed)
```

## Error Cases

| Error | When | Recovery |
|-------|------|----------|
| `VALIDATION_ERROR` | Input fails Zod schema | Highlight fields |
| `USER_EXISTS` | Email or phone already registered | Prompt login or different credentials |
| `INVALID_CREDENTIALS` | Wrong password or user not found | Retry with correct credentials |
| `ACCOUNT_SUSPENDED` | User status is SUSPENDED | Contact support |
| `INVALID_REFRESH_TOKEN` | Token expired, revoked, or not found | Re-authenticate |
| `ALREADY_REFERRED` | Rider already has a referral | No action needed |

## Sequence Diagrams

```mermaid
sequenceDiagram
    participant Client
    participant Fastify
    participant DB
    Client->>Fastify: POST /auth/register {email, password, role}
    Fastify->>Fastify: Zod validate + Argon2 hash
    Fastify->>DB: CREATE User + Profile
    Fastify->>DB: CREATE RefreshToken
    DB-->>Fastify: User + Profile
    Fastify-->>Client: { user, accessToken, refreshToken }
```

## Testing

- Unit: Vitest with mocked Prisma
- Integration: `auth.routes.test.ts` — ephemeral DB, Fastify inject for register/login/refresh/logout
- Coverage threshold: ≥80% line coverage

## Known Risks

See [[../../RiskRegister]] — entity-specific risks documented inline.

| Risk | Mitigation |
|------|-----------|
| Brute-force login attempts | Rate limiting (10/min production) |
| Refresh token theft | Single-use rotation; password change revokes all |
| Argon2 memory pressure | Tuned for server environment (64 MB per hash) |

## Future Improvements

- V2: Email/phone verification flow (currently auto-verified for MVP)
- V2: OAuth/social login providers
- V2: Multi-factor authentication
- Session management API implemented 2026-12-14 (`GET/DELETE /auth/sessions`, `revoke-others`, `revoke-all` in `auth.routes.ts`); client dashboard UI still pending. Access tokens remain valid up to 15 min after revoke (stateless JWT)

## Related

- [[../../Architecture]]
- [[../../APIStandards]]
- [[../../Security]]
- [[Users]]
- [[Drivers]]
