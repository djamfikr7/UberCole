---
tags: [api, endpoints, routes, spec]
sources: [API_SPEC.md]
created: 2026-04-29
updated: 2026-04-29
---

# API Specification

**Source:** API_SPEC.md (64 lines)
**Date ingested:** 2026-04-29
**Type:** API endpoint inventory

## Summary

Defines the REST API surface for Velocity platform at `http://localhost:3000/api/v1`. All endpoints (except /auth/*) require Bearer token authentication.

## Endpoint Groups

| Group | Endpoints |
|---|---|
| Auth | POST register, login, otp/send, otp/verify, refresh; GET me |
| Users | GET /:id, PUT /:id, POST /:id/kyc |
| Orders | POST /, GET /, GET /:id, PUT /:id/status, PUT /:id/assign, POST /:id/cancel, POST /:id/rate |
| Deliverers | GET /nearby, PUT /location, PUT /status, GET /earnings, GET /settlements, POST /settlements/:id/clear |
| Merchants | GET /, GET /:id, GET /:id/analytics |
| Admin | GET /dashboard, /settlements, /audit-log, /deliverers; POST /settlements/bulk-clear; PUT /deliverers/:id/suspend |
| Maps | GET /route, /geocode, /reverse |
| Real-time | WebSocket: connection, subscribe:order, location:update, order:update, order:new |

Note: Since this spec was written, 4 additional route groups were added: payments, subscriptions, incentives, fraud.
