# Service: Auth Service

**From Architecture**: docs/architecture/architecture.md
**Service ID**: S2
**Version**: 1.0
**Status**: Draft

---

## Service Overview

The Auth Service handles user authentication, registration, password management, and JWT token generation. It's the foundation for all protected operations across the platform.

---

## Tech Stack

- **Runtime**: Node.js 20+
- **Framework**: Express.js 4.18+
- **Language**: TypeScript 5.3
- **ORM**: Prisma 5.8+
- **Database**: PostgreSQL 15
- **Cache**: Redis 7 (sessions, rate limiting)
- **Email**: AWS SES
- **Secrets**: AWS Secrets Manager (JWT signing key)

---

## Database Schema

**Tables**:
- `User` (id, email, password, phone, role, createdAt, updatedAt, lastLoginAt)
- `UserProfile` (id, userId, firstName, lastName, avatar, preferredLanguage, notificationPreferences)

**Relations**:
- User 1:1 UserProfile (cascade delete)

---

## API Endpoints

### Authentication

- `POST /auth/register`
  - Request: { email, password, firstName, lastName, phone, role }
  - Response: { userId, email, role, accessToken, refreshToken }
  - Validates: Email uniqueness, password complexity
  - Sends: Verification email

- `POST /auth/login`
  - Request: { email, password }
  - Response: { userId, email, role, accessToken, refreshToken }
  - Validates: Email exists, password correct
  - Rate limited: 5 attempts / 15 minutes
  - Device fingerprinting: Canvas + IP reputation

- `POST /auth/refresh`
  - Request: { refreshToken }
  - Response: { userId, email, role, accessToken, refreshToken }
  - Validates: Refresh token not expired

- `POST /auth/logout`
  - Request: { Authorization: Bearer {accessToken} }
  - Response: { message: "Logged out successfully" }
  - Action: Update lastLoginAt timestamp

- `POST /auth/forgot-password`
  - Request: { email }
  - Response: { message: "Password reset email sent" }
  - Action: Send reset link (6-hour expiry)

- `POST /auth/reset-password`
  - Request: { token, newPassword }
  - Response: { message: "Password reset successfully" }
  - Validates: Token valid, password complexity

- `GET /auth/verify-email/{token}`
  - Request: Token from email
  - Response: { message: "Email verified" }
  - Action: Activate user account

---

## JWT Structure

```json
{
  "userId": "uuid",
  "userRole": "PASSENGER|DRIVER|ADMIN",
  "iat": 1234567890,
  "exp": 12346542900
}
```

**Lifetimes**:
- Access token: 24 hours
- Refresh token: 7 days

---

## Security

- **Password Hashing**: bcrypt (salt rounds: 10)
- **JWT Signing**: HS256 with secret from AWS Secrets Manager
- **Device Fingerprinting**:
  - Canvas fingerprint (browser)
  - IP reputation (check if IP is known for fraud)
- **Rate Limiting**: Redis-based sliding window
  - 5 login attempts per 15 minutes
- **Email Verification**: Required before account activation
- **Password Complexity**: 8+ chars, mixed case, numbers
- **Secret Rotation**: JWT secret rotates every 90 days

---

## Events Produced

| Event Type | Payload | Trigger |
|-------------|---------|----------|
| `USER_REGISTERED` | { userId, email, role, timestamp } | User registration |
| `USER_LOGGED_IN` | { userId, email, role, deviceFingerprint, timestamp } | User login |
| `PASSWORD_RESET` | { userId, email, timestamp } | Password reset |

**Events Consumed**:
- `USER_DELETED` (cleanup sessions, audit logs)

---

## Cache Strategy (Redis)

**Keys**:
- `session:{userId}` - JWT token and expiry (TTL: 24h)
- `rate_limit:login:{ip}` - Login attempts (TTL: 15min)
- `password_reset:{token}` - Password reset token (TTL: 6h)

**Usage**:
- Check session before protected endpoint
- Increment rate limit counter on failed login
- Store password reset token for verification

---

## Error Codes

| Code | Message | HTTP Status |
|-------|---------|-------------|
| `AUTH_INVALID_CREDENTIALS` | Invalid email or password | 401 |
| `AUTH_USER_NOT_FOUND` | User not found | 404 |
| `AUTH_EMAIL_EXISTS` | Email already registered | 409 |
| `AUTH_RATE_LIMITED` | Too many login attempts | 429 |
| `AUTH_INVALID_TOKEN` | Invalid or expired token | 403 |
| `AUTH_PASSWORD_WEAK` | Password does not meet complexity requirements | 400 |
| `AUTH_TOKEN_EXPIRED` | Refresh token expired | 401 |

---

## Monitoring

**Metrics**:
- `auth_login_total`
- `auth_registration_total`
- `auth_failed_login_total`
- `auth_password_reset_total`
- `auth_token_generation_duration_seconds`
- `auth_cache_hit_rate`

**Logs**:
- All authentication attempts (success + failure)
- Device fingerprinting results
- Rate limit violations
- Token generation/refresh events

---

## Deployment

**Environment**: AWS EKS
**Scaling**: HPA based on CPU (target 70%)
**Replicas**: 2 minimum
**Secrets**: JWT_SECRET managed by AWS Secrets Manager
**Database**: RDS PostgreSQL (Multi-AZ)

---

## Dependencies

**Upstream**: None
**Downstream**: User Service (User record on registration), All services (require JWT validation)

---

**Status**: Draft - Ready for Implementation
