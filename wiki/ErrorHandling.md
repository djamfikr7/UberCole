---
title: Error Handling
status: draft
last_updated: 2026-08-25
---

# Error Handling

Error taxonomy, codes, recovery, and user-facing messages.

---

## Error Taxonomy

### Class Hierarchy

```ts
class AppError extends Error {
  code: string;             // machine-readable
  statusCode: number;       // HTTP status
  details?: Record<string, any>;
  recoverable: boolean;
}

class ValidationError extends AppError    // 400
class AuthError extends AppError          // 401
class ForbiddenError extends AppError      // 403
class NotFoundError extends AppError      // 404
class ConflictError extends AppError      // 409
class BusinessRuleError extends AppError  // 422
class RateLimitError extends AppError     // 429
class UpstreamError extends AppError      // 502/503/504
class InternalError extends AppError      // 500
```

### Example

```ts
throw new BusinessRuleError('TRIP_ALREADY_ACTIVE', {
  message: 'You already have an active trip',
  activeTripId: existing.id,
});
```

## Error Codes — Cross-Cutting

| Code | HTTP | Use |
|------|------|-----|
| INTERNAL_ERROR | 500 | Unhandled server error |
| VALIDATION_ERROR | 400 | Input failed Zod schema |
| UNAUTHORIZED | 401 | Token missing/invalid/expired |
| FORBIDDEN | 403 | Auth OK but no permission |
| NOT_FOUND | 404 | Resource not found |
| CONFLICT | 409 | State machine conflict |
| RATE_LIMITED | 429 | Throttled |
| UPSTREAM_UNAVAILABLE | 502/503 | Map service, payment gateway down |
| UPSTREAM_TIMEOUT | 504 | Map/payment timed out |

## Module-Specific Codes

### Auth

| Code | Description |
|------|-------------|
| INVALID_CREDENTIALS | Wrong email/phone or password |
| USER_EXISTS | Registration conflict |
| ACCOUNT_SUSPENDED | User status SUSPENDED |
| INVALID_REFRESH_TOKEN | Refresh token revoked or expired |

### Trips

| Code | Description |
|------|-------------|
| TRIP_NOT_FOUND | Trip ID unknown |
| ACTIVE_TRIP_EXISTS | Rider already on a trip |
| TRIP_NOT_CANCELABLE | Status doesn't permit cancel |
| TRIP_NOT_COMPLETED | Can't rate an incomplete trip |
| ALREADY_RATED | Already submitted rating |
| NO_DRIVER_FOUND | Matching timed out |
| **NO_DRIVERS_WRONG_VEHICLE** (2026-08-25) | Drivers nearby but none match requested vehicle type — rider should try different category |

### Drivers

| Code | Description |
|------|-------------|
| DRIVER_OFFLINE | Driver can't be matched |
| DOCUMENT_PENDING | Documents awaiting approval |
| DOCUMENT_EXPIRED | Re-upload required |
| RATING_TOO_LOW | Driver below threshold |
| VEHICLE_INACTIVE | Active vehicle not set |

### Payments

| Code | Description |
|------|-------------|
| INSUFFICIENT_FUNDS | Wallet below fare |
| PAYMENT_FAILED | External provider rejected |
| ALREADY_REFUNDED | Refund issued already |
| PROMO_INVALID | Code expired / max uses |
| PROMO_NOT_APPLICABLE | Doesn't apply to this trip |

## Recovery Strategies

### Auto-recovery (system)

| Error | Recovery |
|-------|----------|
| UPSTREAM_UNAVAILABLE (map) | Fall back to cached route |
| UPSTREAM_UNAVAILABLE (geo) | Use last known user location |
| **UPSTREAM_UNAVAILABLE (OSRM route geometry)** (2026-08-25) | Trip creation succeeds with `routeEncoded: null`; geometry fetched best-effort before persist |
| PAYMENT_FAILED | Retry once, then notify |
| DATABASE_CONNECTION_LOST | Reconnect pool; queue write |
| SOCKET_DISCONNECTED | Client auto-reconnect with backoff |
| **SOCKET_DISCONNECTED (driver, 2026-08-25)** | 10-second grace period before marking OFFLINE; active trips protected |

### User-facing recovery

| Error | User Action |
|-------|-------------|
| INSUFFICIENT_FUNDS | "Top up wallet" button |
| ACTIVE_TRIP_EXISTS | "View active trip" button |
| DOCUMENT_EXPIRED | "Re-upload" CTA |
| NO_DRIVER_FOUND | "Try again" + adjust filters |
| **NO_DRIVERS_WRONG_VEHICLE** (2026-08-25) | "Try a different vehicle category" prompt |

## User-Facing Messages

Each error code has a corresponding human message in user's locale + i18n key:

```json
{
  "errors": {
    "TRIP_ALREADY_ACTIVE": "You're already on a trip. View it to continue.",
    "INSUFFICIENT_FUNDS": "Your wallet has insufficient balance. Top up to continue.",
    "NO_DRIVER_FOUND": "No drivers available right now. Please try again in a moment.",
    "NO_DRIVERS_WRONG_VEHICLE": "Drivers are nearby but none have the requested vehicle type. Please try a different category.",
    "PAYMENT_FAILED": "We couldn't process your payment. Please update your method or try again."
  }
}
```

## Error Format (Response Body)

Always JSON:

```json
{
  "error": {
    "code": "CODE_STRING",
    "message": "Human-readable",
    "details": { "field": "value" }
  }
}
```

## Logging

| Log level | When |
|-----------|------|
| ERROR | 5xx errors + unexpected; logged with stack + requestId |
| WARN | 4xx errors (rate-limited, validation); logged with requestId |
| INFO | Normal lifecycle; structured fields |
| DEBUG | Debug mode only; payload-level data |

Pino processor redacts PII automatically (`password`, `token`, `authorization`).

## Frontend Handling

```ts
// apps/rider-mobile/lib/api-client.ts
const api = {
  baseUrl: process.env.EXPO_PUBLIC_API_URL,
  token: () => SecureStore.getItem('access_token'),
  async request(method, path, body) {
    const res = await fetch(`${this.baseUrl}${path}`, { method, body, headers: {...} });
    if (!res.ok) {
      const err = await res.json();
      throw new ApiError(err.error.code, err.error.message, res.status, err.error.details);
    }
    return res.json();
  },
};
```

UI pattern: errors with `recoverable: true` → snackbar/toast. With `code` referring to specific recovery → navigate.

## Retry Policy

| Condition | Retry? | Backoff |
|-----------|--------|---------|
| 5xx | Yes (3 attempts) | exponential + jitter |
| 429 | Yes (per Retry-After) | per header |
| 4xx (not 429) | No | — |
| Network error | Yes (3 attempts) | exponential |

Mobile: store-and-forward for trip requests when offline.

## Escalation

When `INTERNAL_ERROR` recurs:

1. Auto-trace + send to Sentry
2. Capture requestId + path + user agent
3. On-call gets PagerDuty page if rate > 5/min

## Related

- [[APIStandards]]
- [[Security]]
- [[TestingStrategy]]
- [[IncidentResponse]]
