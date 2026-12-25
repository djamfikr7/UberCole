# Frequently Asked Questions (FAQ)

**Last Updated:** 2026-04-14

---

## General Questions

### What is UberClone92?

UberClone92 is a production-grade, fully on-premises ride-hailing platform with **zero cloud dependencies**. It provides core ride-hailing functionality including real-time driver tracking, spatial matching, dynamic routing, and trip lifecycle management.

### Why "on-premises only"?

- **Data Sovereignty:** All user data stays within local network boundaries
- **Cost Predictability:** No usage-based cloud billing
- **Vendor Independence:** No lock-in to AWS/GCP/Azure
- **Compliance:** Easier to meet local data protection regulations
- **Air-Gap Capability:** Works in isolated networks

### Is this production-ready?

**Not yet.** The project is currently at 30% completion (early development phase). See [Implementation Status](./implementation-status.md) for details.

### What's the license?

MIT License. See [LICENSE](../../LICENSE) for details.

---

## Technical Questions

### Why Kotlin instead of Java?

- **Type Safety:** Kotlin's strong type system prevents runtime errors
- **Coroutines:** Native async/await for high concurrency
- **Null Safety:** Eliminates NullPointerExceptions
- **Concise:** Less boilerplate than Java
- **Interoperability:** 100% compatible with Java libraries
- **Shared Language:** Same as Android client

### Why Ktor instead of Spring Boot?

- **Lightweight:** Minimal memory footprint (~50MB vs ~200MB)
- **Fast Startup:** < 1 second vs 5-10 seconds
- **Coroutine-First:** Built for Kotlin coroutines
- **Modular:** Plugin-based architecture
- **Simple:** Less magic, easier to understand

See [ADR-002](./architecture-decisions.md#adr-002-kotlin--ktor-for-backend) for full rationale.

### Why PostgreSQL instead of MongoDB?

- **ACID Transactions:** Critical for trip state transitions
- **PostGIS:** Industry-standard spatial database
- **Mature:** 30+ years of development
- **Reliable:** Used by Uber, Lyft for spatial queries
- **SQL:** Powerful query language

MongoDB lacks ACID transactions and has inferior spatial support.

### Why MapLibre instead of Google Maps?

- **Open Source:** No vendor lock-in
- **Self-Hosted:** No external API calls
- **No API Key:** No billing or rate limits
- **Customizable:** Full control over styling
- **Offline Support:** Tiles can be cached locally

Google Maps requires cloud account and has usage costs.

### Can I use this with AWS/GCP/Azure?

**No.** Zero cloud dependencies is a core constraint. The entire stack must run on-premises. See [Project Constraints](./constraints.md).

### Why no microservices?

We start with a modular monolith for simplicity. Microservices add operational complexity that's not justified at this scale. If needed, we can extract services later.

See [ADR-007](./architecture-decisions.md#adr-007-modular-monolith-not-microservices).

### Why no Kubernetes?

Docker Compose is sufficient for single-server on-premises deployment. Kubernetes adds unnecessary complexity. If multi-server clustering is needed later, we can migrate.

---

## Development Questions

### How do I get started?

1. Read [specs92.md](../../specs92.md)
2. Review [Project Constraints](./constraints.md)
3. Follow [Development Setup](./dev-setup.md)
4. Check [Quick Reference](./quick-reference.md)

### What's the development workflow?

We use **GSD (Goal-Driven Delivery)**:

```bash
/gsd:discuss-phase → /gsd:plan-phase → /gsd:execute-phase → /gsd:verify-work
```

See [CONTRIBUTING.md](../../CONTRIBUTING.md) for details.

### How do I run the project locally?

```bash
git clone https://github.com/yourusername/UberClone92.git
cd UberClone92
cp .env.example .env
docker-compose up -d
```

See [Development Setup](./dev-setup.md) for complete instructions.

### What are the system requirements?

**Minimum:**
- Docker 20.10+
- Docker Compose 2.0+
- 4 CPU cores
- 8 GB RAM
- 50 GB storage

**Recommended:**
- 8 CPU cores
- 16 GB RAM
- 100 GB SSD storage

### How do I contribute?

1. Read [CONTRIBUTING.md](../../CONTRIBUTING.md)
2. Check [Implementation Status](./implementation-status.md)
3. Follow the GSD workflow
4. Submit a pull request

### What testing is required?

- **Unit Tests:** 60% minimum coverage
- **Integration Tests:** Critical paths
- **Manual Testing:** All features

See [CONTRIBUTING.md](../../CONTRIBUTING.md#testing-requirements).

---

## Architecture Questions

### How does the trip state machine work?

```
REQUESTED → ASSIGNED → EN_ROUTE_TO_PICKUP → ARRIVED → IN_PROGRESS → COMPLETED
```

See [Trip State Machine](./trip-state-machine.md) for complete documentation.

### How is real-time location handled?

- **Driver:** GPS updates every 2-5 seconds via WebSocket
- **Backend:** Updates PostGIS database
- **Passenger:** Receives location via WebSocket broadcast

See [Real-Time Communication](./realtime-communication.md) *(planned)*.

### How are drivers matched to trips?

1. Passenger requests trip
2. Backend queries PostGIS for nearby drivers (ST_DWithin)
3. Closest available driver is assigned
4. Redis lock prevents double-assignment

See [Trip State Machine](./trip-state-machine.md#driver-assignment-lock).

### How is authentication handled?

- **Method:** JWT (JSON Web Tokens)
- **Algorithm:** HMAC256
- **Expiry:** 15 minutes (access token)
- **Storage:** EncryptedSharedPreferences (Android)

See [Backend API Reference](./backend-api.md#authentication).

### How does WebSocket scaling work?

Currently single-instance. For multi-instance:
- Use Redis Pub/Sub for cross-instance messaging
- Sticky sessions at Nginx level
- Shared state in Redis

### What's the database schema?

Three main tables:
- `drivers` — Driver profiles + current location (GEOGRAPHY)
- `riders` — Passenger profiles
- `trips` — Trip records with pickup/destination (GEOGRAPHY)

See [Database Schema](./database-schema.md).

---

## Deployment Questions

### How do I deploy to production?

1. Set up on-premises server (Linux)
2. Install Docker + Docker Compose
3. Configure `.env` with production values
4. Generate SSL certificates
5. Run `docker-compose up -d`

See [Deployment Guide](./deployment.md) *(planned)*.

### What are the infrastructure requirements?

**Production:**
- 16 CPU cores
- 32 GB RAM
- 500 GB SSD storage
- 1 Gbps network
- Linux server (Ubuntu 22.04 recommended)

### How do I backup the database?

```bash
docker exec uber_db_postgis pg_dump -U admin uber_clone > backup.sql
```

See [Infrastructure Guide](./infrastructure.md#backup--restore).

### How do I monitor the system?

- **Prometheus:** http://localhost:9090
- **Grafana:** http://localhost:3001
- **Logs:** `docker-compose logs -f`

See [Infrastructure Guide](./infrastructure.md#monitoring).

### What's the disaster recovery plan?

**Planned:**
- Daily automated backups
- WAL archiving for point-in-time recovery
- Backup retention: 30 days
- Recovery time objective (RTO): < 1 hour

### Can I run this on Windows?

Yes, via Docker Desktop. However, Linux is recommended for production.

### Can I run this on a Raspberry Pi?

Technically yes, but not recommended. Minimum 4 CPU cores and 8 GB RAM required.

---

## Feature Questions

### Does it support iOS?

**Not yet.** Currently Android-only. iOS would require separate native implementation.

### Does it support multiple languages?

**Not yet.** Planned for Phase 5. Currently English only.

### Does it support digital payments?

**Not yet.** Currently cash-only. Digital payments planned for future phases.

### Does it support ride sharing?

**Not yet.** Planned for Phase 5 (Advanced Features).

### Does it support scheduled rides?

**Not yet.** Planned for Phase 5.

### Does it have an admin dashboard?

**Not yet.** Planned for Phase 4 (Production Ready).

### Does it support driver ratings?

**Not yet.** Planned for Phase 4.

---

## Troubleshooting Questions

### Backend won't start

**Check:**
1. PostgreSQL health: `docker-compose ps db-postgis`
2. Backend logs: `docker-compose logs backend`
3. Database connection: `docker exec uber_db_postgis pg_isready`

See [Troubleshooting](./troubleshooting.md) *(planned)*.

### Android app can't connect

**Solutions:**
1. Use `10.0.2.2` for emulator (not `localhost`)
2. Use host IP for physical device
3. Trust self-signed certificate in OkHttpClient

See [Development Setup](./dev-setup.md#android-debugging).

### PostGIS extension not found

```bash
docker exec -it uber_db_postgis psql -U admin -d uber_clone \
  -c "CREATE EXTENSION IF NOT EXISTS postgis;"
```

### WebSocket connection fails

**Check:**
1. Nginx logs: `docker-compose logs nginx`
2. WebSocket upgrade headers
3. SSL certificate validity

### High memory usage

**Solutions:**
1. Limit container memory in `docker-compose.yml`
2. Configure PostgreSQL `shared_buffers`
3. Enable Redis eviction policies

---

## Performance Questions

### What's the expected API response time?

**Target:** < 100ms (p95)  
**Current:** Not measured yet

### How many concurrent users can it handle?

**Target:** 1000+ concurrent users  
**Current:** Not tested yet

### What's the WebSocket latency?

**Target:** < 50ms  
**Current:** Not implemented yet

### How fast are proximity queries?

**Current:** ~5ms for 10k drivers within 5km radius (using GIST index)

### Can it scale horizontally?

**Backend:** Yes, with Redis Pub/Sub for WebSocket  
**Database:** Vertical scaling only (read replicas planned)

---

## Comparison Questions

### How does this compare to Uber?

**Similarities:**
- Core ride-hailing functionality
- Real-time tracking
- Spatial matching
- Trip state machine

**Differences:**
- On-premises only (Uber is cloud-native)
- Simpler feature set (MVP focus)
- Cash-first (Uber is digital payments)
- No surge pricing (yet)

### How does this compare to other open-source alternatives?

Most alternatives:
- Require cloud services (Firebase, Google Maps)
- Use cross-platform frameworks (React Native, Flutter)
- Lack proper spatial database support
- Have incomplete documentation

UberClone92:
- 100% on-premises
- Native Android + Kotlin backend
- PostGIS for spatial queries
- Comprehensive documentation (6,700+ lines)

---

## Future Plans

### What's on the roadmap?

See [Project Roadmap](./project-roadmap.md) for detailed timeline.

**Phase 2 (May 2026):** MVP Backend  
**Phase 3 (June 2026):** MVP Android  
**Phase 4 (July-Sept 2026):** Production Ready  
**Phase 5 (Oct 2026+):** Advanced Features

### Will you add iOS support?

Possibly in Phase 5, but not a priority. Native iOS implementation would be required (no cross-platform).

### Will you add web client?

Not planned. Mobile-first approach. Admin dashboard will be web-based.

### Will you support microservices?

Only if scaling requires it. Starting with modular monolith for simplicity.

### Will you add machine learning features?

Possibly for demand prediction, route optimization, or fraud detection. Not in current roadmap.

---

## Community Questions

### How can I get help?

1. Check [Documentation](../index.md)
2. Search [Issues](https://github.com/yourusername/UberClone92/issues)
3. Ask in [Discussions](https://github.com/yourusername/UberClone92/discussions)
4. Create new issue with `question` label

### How can I report a bug?

Create an issue with:
- Clear description
- Steps to reproduce
- Expected vs actual behavior
- Environment details
- Logs/screenshots

### How can I request a feature?

Create an issue with:
- Use case description
- Proposed solution
- Alternatives considered
- Alignment with project constraints

### Is there a Discord/Slack?

Not yet. Use GitHub Discussions for now.

### Can I use this commercially?

Yes, MIT License allows commercial use. See [LICENSE](../../LICENSE).

---

## Related Documentation

- [System Overview](./system-overview.md)
- [Project Constraints](./constraints.md)
- [Development Setup](./dev-setup.md)
- [Implementation Status](./implementation-status.md)
- [Project Roadmap](./project-roadmap.md)
