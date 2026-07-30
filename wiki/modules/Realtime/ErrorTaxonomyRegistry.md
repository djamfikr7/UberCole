# Error Taxonomy Registry

**Status:** implemented  
**Last updated:** 2026-07-25  
**Module:** Architecture (cross-cutting)

## Overview

All API errors follow the envelope: `{ error: CODE, message: string, details?: object }`. This registry catalogs every error code used across the platform.

## Cross-Cutting Codes

| Code | HTTP | Description | Retryable |
|------|------|-------------|-----------|
| `INTERNAL_ERROR` | 500 | Unexpected server failure | Yes (backoff) |
| `VALIDATION_ERROR` | 400 | Zod schema validation failed | No |
| `UNAUTHORIZED` | 401 | Missing/invalid/expired JWT | No (re-auth) |
| `FORBIDDEN` | 403 | Insufficient role permissions | No |
| `NOT_FOUND` | 404 | Resource does not exist | No |
| `CONFLICT` | 409 | Duplicate or in-progress operation | Yes (short delay) |
| `RATE_LIMITED` | 429 | Too many requests | Yes (Retry-After) |
| `UPSTREAM_UNAVAILABLE` | 502 | External service down | Yes (backoff) |
| `UPSTREAM_TIMEOUT` | 504 | External service timeout | Yes (backoff) |

## Authentication Module

| Code | HTTP | Description |
|------|------|-------------|
| `INVALID_CREDENTIALS` | 401 | Wrong email/password |
| `USER_EXISTS` | 409 | Email/phone already registered |
| `ACCOUNT_SUSPENDED` | 403 | User account is suspended |
| `INVALID_REFRESH_TOKEN` | 401 | Refresh token expired/revoked |
| `TOKEN_EXPIRED` | 401 | Access token expired |

## Trips Module

| Code | HTTP | Description |
|------|------|-------------|
| `TRIP_NOT_FOUND` | 404 | Trip ID does not exist |
| `ACTIVE_TRIP_EXISTS` | 409 | Rider/driver already has active trip |
| `INVALID_TRANSITION` | 422 | FSM transition not allowed |
| `NO_DRIVER_FOUND` | 404 | Matching exhausted all candidates |
| `TRIP_ALREADY_CANCELLED` | 409 | Trip already in terminal state |
| `CANCELLATION_FEE_APPLIED` | 200 | Info: fee charged (in response body) |

## Drivers Module

| Code | HTTP | Description |
|------|------|-------------|
| `DRIVER_NOT_FOUND` | 404 | No driver profile for user |
| `DRIVER_OFFLINE` | 422 | Driver not available for trips |
| `DOCUMENT_NOT_FOUND` | 404 | Verification document missing |
| `ALREADY_APPROVED` | 409 | Document already approved |
| `DRIVER_SUSPENDED` | 403 | Driver under suspension |
| `NOT_VERIFIED` | 403 | KYC documents not all approved |

## Payments & Wallet Module

| Code | HTTP | Description |
|------|------|-------------|
| `INSUFFICIENT_FUNDS` | 422 | Wallet balance too low |
| `PAYMENT_NOT_FOUND` | 404 | Payment record missing |
| `PAYMENT_ALREADY_PROCESSED` | 409 | Duplicate payment confirmation |
| `WALLET_NOT_FOUND` | 404 | No wallet for user |
| `TOPUP_PENDING` | 409 | Top-up request awaiting approval |

## Promotions Module

| Code | HTTP | Description |
|------|------|-------------|
| `PROMO_NOT_FOUND` | 404 | Code does not exist |
| `PROMO_EXPIRED` | 422 | Past expiry date |
| `PROMO_EXHAUSTED` | 422 | Max redemptions reached |
| `PROMO_ALREADY_USED` | 409 | User already redeemed this code |
| `PROMO_MIN_FARE` | 422 | Trip fare below promo minimum |

## Support Module

| Code | HTTP | Description |
|------|------|-------------|
| `TICKET_NOT_FOUND` | 404 | Support ticket missing |
| `NOT_YOUR_TICKET` | 403 | User doesn't own this ticket |

## Circuit Breaker Errors

| Pattern | Description |
|---------|-------------|
| `CircuitBreaker[photon]: circuit OPEN` | Photon geocoding unavailable |
| `CircuitBreaker[osrm]: circuit OPEN` | OSRM routing unavailable |
| `CircuitBreaker[*]: timeout after Nms` | External call exceeded timeout |

## Client Handling Rules

| HTTP Status | Client Action |
|-------------|--------------|
| 401 | Attempt token refresh → retry once → redirect to login |
| 403 | Show permission error; no retry |
| 404 | Show not-found state |
| 409 | Show conflict message; user action required |
| 422 | Show business rule violation; user action required |
| 429 | Wait `Retry-After` seconds → retry |
| 500/502/504 | Exponential backoff (3 attempts) → show error |

## Logging Levels

| Severity | When | Fields |
|----------|------|--------|
| ERROR | 5xx, unexpected exceptions | requestId, stack, userId |
| WARN | 4xx, rate-limited, validation | requestId, code, path |
| INFO | Lifecycle (startup, shutdown) | service, version |
| DEBUG | Verbose (dev only) | full request/response |
