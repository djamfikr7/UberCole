# Technical Documentation Harness

Machine-readable reconstruction of the Yassir platform contract. Everything here is **derived from
observed public behaviour** and normalized into implementable artifacts — not extracted from Yassir's
private systems.

| File | What it is | How to use |
|---|---|---|
| `openapi.yaml` | OpenAPI 3.1 contract for auth, rides, driver, wallet, commerce, travel, business, status | Generate a mock server, client SDK, or contract tests |
| `asyncapi.yaml` | AsyncAPI 2.6, two layers: **observed** Socket.IO namespaces (`/workers/*`, marked `x-observed`) and the **proposed** event backbone (`<domain>.<entity>.<verb>` topics) | Generate event stubs; treat the observed channels as today's facts and the topics as design |
| `schema.sql` | PostgreSQL 15 + PostGIS core schema, including a **deferred balanced-ledger trigger** | `psql -f schema.sql` on a scratch DB |
| `rbac.yaml` | Roles, permission grammar, role→permission map, ABAC conditions | Feed a policy decision point (OPA/Cedar) or generate auth tests |

## Design decisions encoded here

1. **Money is integer minor units** everywhere, with an explicit currency.
2. **Every money mutation is idempotent** (`Idempotency-Key` in HTTP, unique key in `ledger_txns`).
3. **The ledger must balance per transaction** — enforced by a deferred constraint trigger, not by convention.
4. **Trips and orders are state machines**, not boolean flags; reason codes are enumerated, never free text.
5. **Market is a dimension** on every priced or dispatched entity.
6. **Roles are grants**, not account types; the same person can be rider, driver and merchant.
7. **Permission grammar** is `domain:resource:action`, so a new capability is a new string, not a new role.

## Validate

```bash
# YAML syntax + local $ref resolution + unique operationIds
python3 scripts/check-contracts.py

# SQL (requires a scratch database)
psql "$DATABASE_URL" -f harness/schema.sql

# OpenAPI structure (optional)
npx -y @redocly/cli lint harness/openapi.yaml
```

## Known limitations

- The `servers:` host is illustrative (`api.yassir.example`) for the **proposed** layer; the observed socket layer
  uses the real host `https://api.yassir.io`. Real HTTP hosts are documented in `docs/14-rea-evidence.md`.
- Error codes are a proposed vocabulary, not an observed one.
- The schema models the **product domain**, not Yassir's actual physical schema.
- Fare rules are simplified to a breakdown model; real pricing has city, time and tier matrices.
- Observed socket **payload shapes are unknown** (`ObservedUnrecoveredPayload`). Only the namespace, room and event
  names were recovered; inventing field lists would have looked authoritative and been wrong.
