# Source archive manifest

**Location:** `docs/integration/sources/`  
**Copied:** 2026-12-14 · **534 files · 7.26 MB** (text/specs/scripts only)

Raw documents from the scattered projects are preserved here so no idea depends on an abandoned folder surviving. Derived analysis lives in `01-idea-inventory.md`; this folder is evidence, not implementation.

| Archive dir | Files | MB | Contents |
|---|---:|---:|---|
| `ubercole/` | 8 | 0.10 | IDEA/Prompt01–03, Vision, CompetitiveFeatures, NFR, GapAnalysis |
| `ridex/` | 68 | 0.76 | `docs/`, `.planning/`, CI, `test/journeys/*` (incl. chaos catalogue) |
| `indrive02/` | 12 | 0.16 | docs + simulators (no `node_modules`) |
| `uber-clone003/` | 1 | 0.01 | `specs uber.md` master blueprint |
| `uberkimi01/` | 11 | 0.19 | spec01, fraud_detection, API contracts, design system, component trees, exhaustive requirements |
| `uberclone92/` | 31 | 0.32 | wiki, specs92/921/922, k6 load tests |
| `uberchops/` | 61 | 0.33 | full wiki (adapters, golden path, payments, screens), spec, context |
| `ubar/` | 20 | 0.19 | docs + knowledge-base concepts (RLS, COD, bilingual, wilaya) |
| `ubar01/` | 24 | 0.12 | full wiki (NFR, threat model, state machines, pricing, observability) |
| `indrve01/` | 31 | 0.35 | PRD epics, ideation, UX spec, architecture, specs01/02 |
| `motodelivery/` | 109 | 0.41 | wiki, fraud/COD/subscription concepts, genetic-simulation source, seeds |
| `tripo03/` | 35 | 0.59 | gap analysis, testing gap, audits, plans |
| `tripo-missing-features/` | 1 | 0.05 | file-upload/implementation guide |
| `fraud01/` | 22 | 0.34 | BMAD business/domain/architecture + phases |
| `uberkimi31/` | 4 | 0.12 | spec02, legal compliance, test report (negative example) |
| `uberclone502/` | 2 | 0.23 | specs502/503 |
| `yassir/` | 33 | 2.09 | docs (gap/MVP/blueprint/flows), design tokens+critique, prototype, harness contracts, 2 RTL screenshots |
| `rideflow/` | 16 | 0.20 | UBER_CLONE_SPEC, RTM, knowledge base, ADRs |
| `tripo04os/` | 38 | 0.37 | specs103, premium-matching/profit/AI-support PRDs, security/load/prometheus/e2e assets |
| `uber-clone-api/` | 7 | 0.34 | SPEC, openapi.yaml, phase reports/backlog |

## Deliberately excluded

- `node_modules/`, `.git/`, build output, coverage, screenshots/videos from test runs.
- APKs (118–196 MB) and other binaries; Yassir `tools/rea` vendored tooling (unrelated).
- `.env` files and credentials (never archived).
- Duplicated Flutter/Kotlin test boilerplate with no transferable signal (noted in inventory §12–13).
- UberCole's own `node_modules`/generated clients.

## How to use

1. Start from `01-idea-inventory.md` — every row cites this archive.
2. Open the raw file only to verify mechanics (thresholds, formulas, state tables).
3. If a source contradicts the blueprint, the blueprint's §5 decision wins; the raw file stays as a record of the rejected alternative.
