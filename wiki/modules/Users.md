---
title: Users
status: implemented
last_updated: 2026-07-29
parent_module: Users
---

# Users

User account management, profile CRUD, password change, and saved places for riders.

---

## Overview

The Users module provides profile management for all user roles. Riders can update their profile, change passwords (with forced re-login), and manage saved places (Home, Work, etc.). It is owned by the Users team.

References: [[../../Vision]] · [[../../TechStack]] · [[../../Architecture]] · [[Authentication]]

## Requirements

- Functional: see [[../../FunctionalRequirements]]
- Non-functional: see [[../../NonFunctionalRequirements]]
- Performance: see [[../../PerformanceTargets]]

## Business Rules

Specific rules this module enforces:

- All entities validate input via Zod schemas
- Profile updates are limited to `fullName` (2–100 chars) and `avatarUrl` (valid URL)
- Password change requires current password verification (Argon2 verify)
- Changing password revokes all active refresh tokens (force re-login on all devices)
- New password must be 8–128 characters, hashed with Argon2id
- Saved places are rider-only; role check enforced
- Saved place deletion uses `deleteMany` scoped to the rider's profile (prevents cross-user access)

## Architecture

Pattern: Route plugin registered on Fastify prefix `/api/v1/users`.

```
src/
  routes/user.routes.ts  # HTTP handlers + Zod validation
```

## Database

Prisma models: `apps/backend/prisma/schema.prisma` — relevant models: `User`, `RiderProfile`, `SavedPlace`.

**User** — core account (see [[Authentication]]). Profile endpoints return user with `riderProfile` (including `savedPlaces`) or `driverProfile` (including `activeVehicle`, `vehicles`).

**SavedPlace** — rider bookmarked locations. Fields: `riderId` (FK → RiderProfile), `label` (Home, Work, etc.), `address`, `lat`, `lng`.

## API

REST endpoints (versioned `/api/v1/users/...`):

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /api/v1/users/me | Bearer | Get full user profile with role-specific details |
| PATCH | /api/v1/users/me | Bearer | Update fullName and/or avatarUrl |
| POST | /api/v1/users/me/change-password | Bearer | Change password (verifies current, revokes all sessions) |
| GET | /api/v1/users/me/saved-places | Bearer | List rider's saved places |
| POST | /api/v1/users/me/saved-places | Bearer (Rider) | Add a saved place |
| DELETE | /api/v1/users/me/saved-places/:id | Bearer | Remove a saved place |

### PATCH /users/me

**Body:**
```json
{
  "fullName": "Updated Name",
  "avatarUrl": "https://example.com/avatar.jpg"
}
```

### POST /users/me/change-password

**Body:**
```json
{
  "currentPassword": "oldpass",
  "newPassword": "new-secure-password"
}
```

Revokes all refresh tokens for the user after updating the password hash.

### POST /users/me/saved-places

**Body (Rider only):**
```json
{
  "label": "Home",
  "address": "123 Main St, City",
  "lat": 40.7128,
  "lng": -74.006
}
```

**Response (201):** `{ savedPlace }`

Errors follow [[../../APIStandards#error-format]].

## Error Cases

| Error | When | Recovery |
|-------|------|----------|
| `NOT_FOUND` | User not found in DB | Re-authenticate |
| `VALIDATION_ERROR` | Input fails Zod schema | Highlight fields |
| `INVALID_CREDENTIALS` | Current password wrong on change-password | Retry with correct password |
| `RIDER_PROFILE_NOT_FOUND` | Non-rider accessing saved places | Use correct role |
| `FORBIDDEN` | Non-rider trying to create saved places | Show 403 |

## State Machine

User account lifecycle is managed by [[Authentication]] and Admin modules. This module only mutates profile fields.

## Testing

- Integration: ephemeral DB with Fastify inject
- Coverage threshold: ≥80% line coverage

## Known Risks

See [[../../RiskRegister]] — entity-specific risks documented inline.

| Risk | Mitigation |
|------|-----------|
| Password brute force on change-password | Requires current password + Argon2 verify |
| Cross-user saved place deletion | Scoped deleteMany with rider profile check |

## Future Improvements

- V2: Email/phone verification on update
- V2: Avatar upload to MinIO (currently URL-only)
- V2: Profile visibility settings

## Related

- [[../../Architecture]]
- [[../../APIStandards]]
- [[../../Security]]
- [[Authentication]]
- [[Drivers]]
