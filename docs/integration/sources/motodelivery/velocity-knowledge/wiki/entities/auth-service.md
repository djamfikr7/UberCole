---
tags: [auth, jwt, authentication, backend-service]
sources: [MotoBike Delivery App Bis.md, IMPLEMENTATION_STATUS.md, takeover-audit-2026-04-30]
created: 2026-04-29
updated: 2026-04-30
---

# Auth Service

Phone-first JWT authentication with RS256 signing, OTP verification, and token refresh.

## Features
- `register()` — create user + profile (deliverer/merchant), bcrypt hashing (12 rounds)
- `login()` — validate credentials, update last_login_at
- `refreshAccessToken()` — verify refresh token type, issue new pair
- `sendOTP()` — generate 6-digit code, store in Redis with 5-min TTL
- `verifyOTP()` — validate and delete OTP from Redis
- `getMe()` — fetch user profile (password_hash sanitized)
- `sanitizeUser()` — removes password_hash from response

## Token Configuration
- Access token: RS256, 15 min expiry
- Refresh token: RS256, 7 day expiry
- RSA 2048-bit key pair in `backend/keys/`

## RS256 Status: ALREADY IMPLEMENTED

**CONTRADICTION RESOLVED:** The [[Implementation Status Audit]] §8 listed "JWT HS256→RS256" as a gap, but the code at `backend/src/middleware/jwt.js` already reads from `backend/keys/private.pem` and `backend/keys/public.pem` with RS256 algorithm. The IMPLEMENTATION_STATUS.md document is stale on this point. See [[Takeover Audit 2026-04-30]] finding #1.

## Known Bug: OTP Double-Generation

**CRITICAL BUG** (found 2026-04-30): In `backend/src/routes/auth.js` lines 60-61, the OTP send endpoint calls `authService.sendOTP()` AND THEN directly sets a NEW random OTP in Redis, overwriting the one authService just stored. This means the OTP stored in Redis is NOT the one sent to the user. Verification will fail for the code the user actually received. See [[Takeover Audit 2026-04-30]] finding #2.

## Route
`POST/GET /api/v1/auth/*` at `backend/src/routes/auth.js`
