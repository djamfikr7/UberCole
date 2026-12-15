---
title: Non-Functional Requirements
status: draft
last_updated: 2026-07-11
---

# Non-Functional Requirements

Platform-wide quality attributes and constraints.

---

## Performance

| Metric | Target | Measurement |
|--------|--------|-------------|
| API response time (p50) | < 100ms | All REST endpoints |
| API response time (p95) | < 250ms | All REST endpoints |
| API response time (p99) | < 500ms | All REST endpoints |
| Trip request → first offer (p95) | < 8s | Matching engine |
| WebSocket location update latency | < 200ms | Rider/driver UI |
| Map initial render | < 1.5s | Mobile + Web |
| Map pan/zoom frame rate | 60fps | Mobile + Web |
| Search-as-you-type delay | < 250ms | Photon geocoding |
| Database query (p95) | < 50ms | Hot queries |
| Cold start (backend) | < 5s | Server boot |

## Scalability

| Capacity | Target | Notes |
|----------|--------|-------|
| Concurrent riders online | 100k | |
| Concurrent drivers online | 20k | |
| Trips per minute (peak) | 2,000 | |
| Daily active users (DAU) | 1M+ | |
| Database size | 1 TB primary, 10 TB cold | Partitioned by region/date |
| Total file storage (MinIO) | 50 TB | Driver docs, avatars, receipt PDFs |
| Realtime connections | 200k simultaneous sockets | |

### Scaling Strategy

- **Horizontal**: stateless API servers behind load balancer
- **Database**: PostgreSQL primary + streaming replicas; pgBouncer for connection pooling
- **Cache**: Redis cluster for hot data + sessions + geo queries
- **Queue**: BullMQ on Redis for matching, notifications, billing jobs
- **Realtime**: Socket.IO cluster using redis adapter

## Availability

| Service | Target SLA |
|---------|-----------|
| API (overall) | 99.95% |
| Rider-facing endpoints | 99.99% |
| WebSocket realtime | 99.5% per session |
| Matching engine | 99.9% |

- Multi-region failover (planned for V2)
- Health checks at every external dependency
- Graceful degradation: cash-only mode if payments down; offline maps if routing engine down

## Security

| Requirement | Standard |
|-------------|----------|
| Password storage | Argon2id (memory 64MB, time 3, parallelism 4) |
| Token signing | HMAC-SHA256 (HS256) with secret rotation support |
| TLS everywhere | TLS 1.3 minimum |
| HSTS | Enabled, 1 year |
| CSP | Strict CSP headers, no inline scripts |
| SQL injection | Parameterized queries ONLY (Prisma) |
| XSS | All user content sanitized, CSP enforced |
| CSRF | Token-based auth, SameSite=Strict cookies if used |
| Rate limiting | 100 req/min/IP, 1000 req/min/user |
| Input validation | Zod schemas on all endpoints |
| Audit log | All admin actions + auth events |
| PII at rest | Encrypted with KMS-managed keys |
| Session timeouts | 15min access, 7d refresh, rotate on every refresh |

## Compliance

| Standard | Status |
|----------|--------|
| GDPR | Privacy by design; data export/delete |
| CCPA | Privacy disclosures; opt-out of data sale |
| PCI-DSS | Card data via Stripe (vault), never stored locally |
| SOC 2 Type II | Target — Q4 V2 |
| Local data residency | Region-selectable |

## Accessibility

| Requirement | Standard |
|-------------|----------|
| WCAG version | 2.1 AA |
| Keyboard navigation | All flows completable without mouse |
| Screen reader (mobile) | VoiceOver + TalkBack tested |
| Color contrast | 4.5:1 text, 3:1 UI elements |
| Touch targets | Min 44px × 44px |
| Font scaling | Up to 200% without breakage |
| Form labels | All inputs labeled |
| Error messages | Descriptive, accessible by AT |

## Localization & Internationalization

| Requirement | Support |
|-------------|---------|
| Languages v1 (MVP+1) | English (default), Arabic, French, Spanish, Indonesian |
| RTL support | Arabic (full layout mirroring) |
| Currency | USD, EUR, AED, SAR, IDR, EGP, DZD |
| Date/time | local + timezone-aware |
| Number formatting | locale-aware decimals & thousands |
| Geo | region-pinned pricing + surge zones |

## Observability

| Metric | Target |
|--------|--------|
| Logs centralized | All services → centralized log aggregator |
| Metrics | Prometheus-style metrics |
| Traces | Distributed tracing (OpenTelemetry) |
| Health check response | < 100ms |
| Alert: API p99 degraded | Alert within 2 minutes |
| Alert: WebSocket disconnect spike | Alert within 2 minutes |
| Alert: Matching queue backpressure | Alert within 1 minute |

## Disaster Recovery

| Item | Target |
|------|--------|
| RTO (recovery time) | < 30 min |
| RPO (recovery point) | < 5 min |
| Backup frequency | Continuous WAL + daily snapshot |
| Backup retention | 90 days for hot, 7 years for cold |
| DR run-book drill | Quarterly |

## Maintainability

| Item | Target |
|------|--------|
| Code coverage (lines) | ≥ 80% for `apps/backend` |
| Type coverage | 100% (strict TS) |
| Lint violations | 0 (CI gating) |
| Module dependency cycles | 0 |
| Build time (cold) | < 60s |
| Deploy time (single service) | < 3 min |

## Usability

| Metric | Target |
|--------|--------|
| Rider: time to request ride | < 6s from map open |
| Driver: time to accept/decline offer | < 5s from notification |
| Trip cancellation rate (rider) | < 8% |
| Trip completion rate | > 92% |
| Support ticket per 1000 trips | < 5 |

## Related

- [[Architecture]]
- [[Security]]
- [[TechStack]]
- [[PerformanceTargets]]
- [[Scalability]]
