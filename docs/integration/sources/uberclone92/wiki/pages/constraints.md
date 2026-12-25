# Project Constraints

**Last Updated:** 2026-04-14

---

## Critical Architectural Rules

These constraints are **non-negotiable** and must be followed in all implementation decisions.

---

## 1. Zero Cloud Dependencies

### Rule
**NEVER** introduce external cloud services or APIs.

### Rationale
- Data sovereignty and privacy
- No vendor lock-in
- Predictable costs (no usage-based pricing)
- Works in air-gapped environments

### Prohibited Services
- ❌ AWS (S3, Lambda, RDS, etc.)
- ❌ Google Cloud Platform (GCP)
- ❌ Microsoft Azure
- ❌ Firebase / Firestore
- ❌ Google Maps API
- ❌ Twilio / SendGrid
- ❌ Auth0 / Okta
- ❌ Stripe / PayPal APIs
- ❌ Any SaaS service requiring internet connectivity

### Approved Alternatives

| Cloud Service | On-Premises Alternative |
|---------------|-------------------------|
| Google Maps | MapLibre + Martin (PostGIS tiles) |
| Google Geocoding | Nominatim (OSM-based) |
| Google Directions | Valhalla routing engine |
| AWS S3 | MinIO or local filesystem |
| Firebase Auth | JWT with local database |
| Twilio SMS | Local SMS gateway (planned) |
| SendGrid Email | Local SMTP server (planned) |
| Stripe Payments | Cash + local payment gateway |

---

## 2. On-Premises Deployment Only

### Rule
All services must run on local infrastructure (Docker Compose).

### Requirements
- Single `docker-compose.yml` orchestrates entire stack
- No Kubernetes (too complex for on-prem)
- No external load balancers (use Nginx)
- No managed databases (use PostgreSQL container)

### Deployment Targets
- ✅ Local development machine
- ✅ On-premises server (Linux)
- ✅ Private data center
- ❌ Cloud VMs (AWS EC2, GCP Compute, etc.)
- ❌ Managed Kubernetes (EKS, GKE, AKS)

---

## 3. Native Android Client

### Rule
Client must be **native Android** using Kotlin and Jetpack Compose.

### Prohibited Technologies
- ❌ React Native
- ❌ Flutter
- ❌ Ionic / Cordova
- ❌ Progressive Web App (PWA)
- ❌ Xamarin

### Required Stack
- ✅ Kotlin 1.9.22+
- ✅ Jetpack Compose (declarative UI)
- ✅ MapLibre SDK (not Google Maps)
- ✅ Retrofit + OkHttp (networking)
- ✅ Hilt (dependency injection)

### Rationale
- Best performance (no JS bridge)
- Full access to Android APIs
- Native foreground service for GPS
- Better battery optimization

---

## 4. JWT Authentication Only

### Rule
Use **stateless JWT** for authentication. No OAuth, no MFA.

### Requirements
- ✅ HMAC256 signing algorithm
- ✅ 15-minute access token expiry
- ✅ 7-day refresh token (planned)
- ✅ bcrypt or Argon2 password hashing

### Prohibited
- ❌ OAuth 2.0 / OpenID Connect
- ❌ SAML
- ❌ Multi-Factor Authentication (MFA)
- ❌ Social login (Google, Facebook, etc.)
- ❌ Biometric authentication (for now)

### Rationale
- Simplicity (no external auth provider)
- Stateless (scales horizontally)
- Works offline (token cached locally)

---

## 5. PostgreSQL + PostGIS for Spatial Data

### Rule
All location data must use **PostGIS** `GEOGRAPHY` type.

### Requirements
- ✅ PostgreSQL 15+
- ✅ PostGIS 3.4+
- ✅ `GEOGRAPHY(POINT, 4326)` for coordinates
- ✅ GIST indexes for spatial queries

### Prohibited
- ❌ MySQL (no proper spatial support)
- ❌ MongoDB (not ACID-compliant)
- ❌ Cassandra (overkill for this scale)
- ❌ Storing lat/lng as separate FLOAT columns

### Rationale
- Industry-standard spatial database
- Accurate spherical distance calculations
- ACID transactions for trip state
- Proven at scale (Uber, Lyft use PostGIS)

---

## 6. Modular Monolith Backend

### Rule
Backend is a **single Ktor application** with plugin-based architecture.

### Requirements
- ✅ Kotlin + Ktor framework
- ✅ Netty server engine
- ✅ Plugin-based modularity (Routes, Auth, Sockets, etc.)
- ✅ Exposed ORM for database access

### Prohibited (for now)
- ❌ Microservices (premature optimization)
- ❌ Spring Boot (too heavyweight)
- ❌ Node.js / Express (prefer type safety)
- ❌ GraphQL (REST + WebSocket is sufficient)

### Future Migration Path
If needed, plugins can be extracted into separate services:
- `Routes.kt` → Trip Service
- `Sockets.kt` → WebSocket Gateway
- `GeocodingService.kt` → Geocoding Service

---

## 7. Cash-First Payment Model

### Rule
Primary payment method is **cash**. Digital payments are secondary.

### Requirements
- ✅ Cash settlement at trip end
- ✅ No credit card processing (for now)
- ✅ Driver earnings tracked in database
- ✅ Manual reconciliation (admin dashboard)

### Prohibited
- ❌ Stripe / PayPal integration
- ❌ Real-time payment processing
- ❌ Automatic bank transfers

### Rationale
- Simplifies MVP (no PCI compliance)
- Common in emerging markets
- No transaction fees
- Works without internet

---

## 8. MapLibre for Maps (Not Google Maps)

### Rule
Use **MapLibre SDK** with self-hosted vector tiles.

### Requirements
- ✅ MapLibre SDK 10.0.0+
- ✅ Martin tile server (PostGIS → vector tiles)
- ✅ OSM data for base map
- ✅ Custom styling (JSON style spec)

### Prohibited
- ❌ Google Maps SDK (requires API key + billing)
- ❌ Mapbox SDK (requires cloud account)
- ❌ Apple Maps (iOS only)

### Rationale
- Open-source (no vendor lock-in)
- Self-hosted tiles (no external requests)
- Full customization
- Works offline (cached tiles)

---

## 9. WebSocket for Real-Time Updates

### Rule
Use **WebSocket** for high-frequency location streaming.

### Requirements
- ✅ WSS (WebSocket Secure) via Nginx
- ✅ JSON message format with type discriminator
- ✅ Exponential backoff for reconnection
- ✅ Heartbeat/ping every 15 seconds

### Prohibited
- ❌ Server-Sent Events (SSE) — one-way only
- ❌ Long polling — inefficient
- ❌ Firebase Realtime Database — cloud dependency
- ❌ Socket.io — unnecessary abstraction

### Rationale
- Bidirectional communication
- Low latency (< 100ms)
- Native browser/Android support
- Efficient for high-frequency updates

---

## 10. Specification-Driven Development

### Rule
[specs92.md](../../specs92.md) is the **single source of truth**.

### Requirements
- ✅ Read specs before implementing features
- ✅ Code implements spec, not the other way around
- ✅ Deviations must be documented and justified
- ✅ Specs updated when requirements change

### Workflow
1. Read relevant section of `specs92.md`
2. Plan implementation (GSD workflow)
3. Write code that matches spec
4. Verify against spec requirements
5. Update spec if requirements evolved

### Rationale
- Prevents scope creep
- Ensures consistency across team
- Documentation stays up-to-date
- Clear acceptance criteria

---

## 11. GSD Workflow for Task Management

### Rule
Use **GSD (Goal-Driven Delivery)** for all non-trivial features.

### Workflow
```
/gsd:discuss-phase → /gsd:plan-phase → /gsd:execute-phase → /gsd:verify-work
```

### Requirements
- ✅ Plan before coding (no cowboy coding)
- ✅ Vertical slice delivery (E2E feature completion)
- ✅ Atomic commits per task
- ✅ Verification before moving to next phase

### Prohibited
- ❌ Starting implementation without a plan
- ❌ Horizontal slicing (all backend, then all frontend)
- ❌ Skipping verification step

### Rationale
- Reduces rework
- Ensures alignment with requirements
- Systematic progress tracking
- Quality gates at each phase

---

## 12. No Premature Optimization

### Rule
Optimize only when **measured performance** is insufficient.

### Guidelines
- ✅ Write clear, simple code first
- ✅ Profile before optimizing
- ✅ Optimize hot paths only
- ✅ Document optimization rationale

### Prohibited
- ❌ Caching without measuring cache hit rate
- ❌ Microservices before monolith proves insufficient
- ❌ NoSQL databases "for scale" without load testing
- ❌ Complex abstractions for hypothetical future needs

### Rationale
- Premature optimization is the root of all evil
- Simple code is maintainable code
- Measure twice, optimize once

---

## 13. Security Best Practices

### Rule
Follow **OWASP Top 10** guidelines.

### Requirements
- ✅ Parameterized SQL queries (no string concatenation)
- ✅ Input validation on all endpoints
- ✅ JWT signature verification
- ✅ HTTPS/WSS only (no plain HTTP)
- ✅ Rate limiting (planned)
- ✅ CORS restricted to local network

### Prohibited
- ❌ SQL injection vulnerabilities
- ❌ XSS (cross-site scripting)
- ❌ Storing passwords in plaintext
- ❌ Exposing sensitive data in logs
- ❌ Skipping authentication checks

---

## 14. Minimal Dependencies

### Rule
Add dependencies only when **absolutely necessary**.

### Guidelines
- ✅ Prefer standard library over third-party libs
- ✅ Evaluate alternatives before adding dependency
- ✅ Check dependency security (CVEs)
- ✅ Avoid dependencies with cloud requirements

### Prohibited
- ❌ Adding libraries "just in case"
- ❌ Using heavyweight frameworks for simple tasks
- ❌ Dependencies with telemetry/analytics

### Current Dependencies (Backend)
- Ktor (framework)
- Exposed (ORM)
- Redisson (Redis client)
- PostgreSQL driver
- Logback (logging)

**Total:** 5 core dependencies (intentionally minimal)

---

## 15. English for Code, User Language for UI

### Rule
Code and documentation in **English**. UI in user's language.

### Requirements
- ✅ Variable/function names in English
- ✅ Comments in English
- ✅ Git commits in English
- ✅ API responses in English (or i18n keys)
- ✅ UI strings externalized (strings.xml)

### Rationale
- International collaboration
- Easier to search for solutions
- Standard practice in software industry

---

## Constraint Violation Protocol

### If You Must Break a Constraint

1. **Document the reason** — Why is this constraint blocking progress?
2. **Propose an alternative** — What's the minimal deviation?
3. **Get approval** — Discuss with team/stakeholders
4. **Update this document** — Record the exception

### Example Exception

> **Constraint:** No cloud dependencies  
> **Violation:** Using Cloudflare for DDoS protection  
> **Rationale:** On-prem server under attack, business continuity at risk  
> **Approval:** Stakeholder sign-off on 2026-04-15  
> **Mitigation:** Cloudflare in proxy-only mode, no data stored in cloud

---

## Related Documentation

- [System Overview](./system-overview.md)
- [specs92.md](../../specs92.md) — Full technical specification
- [CLAUDE.md](../../CLAUDE.md) — Project instructions for AI agents

---

## Enforcement

These constraints are enforced through:

1. **Code Review** — Manual verification
2. **CI/CD Checks** — Automated dependency scanning
3. **GSD Workflow** — Plan verification before execution
4. **Documentation** — This wiki as reference

**Violations are treated as bugs and must be fixed immediately.**
