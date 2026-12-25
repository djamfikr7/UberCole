---
title: "Architecture Decision Records"
tags:
  - architecture
  - adr
  - decisions
  - ubar
created: 2026-06-21
type: architecture
---

# 📜 Architecture Decision Records — UBAR

> *Lightweight ADRs.* Each captures the **why**, the **alternatives**, and the **consequences** of one decision. Newer decisions at the top.

---

## ADR-007 — Geo-Partitioned Realtime Channels
**Status:** Accepted · 2026-06-21

**Context:** A naive global `rides` channel would saturate 5 K drivers with every insert.

**Decision:** Partition by geo-cell (5 km grid). Drivers subscribe to their cell + 8 neighbors.

**Consequences:**
- Pro: Sub-1.5 s fan-out at scale.
- Pro: Cleanly handles driver mobility.
- Con: A driver straddling a cell boundary may receive duplicates → dedupe by `ride.id`.
- Con: Cell-boundary hysteresis needed to avoid channel flapping.

---

## ADR-006 — Two Apps, One Database
**Status:** Accepted · 2026-06-21

**Context:** Could we use one app with a role switcher?

**Decision:** Two binaries (rider, driver), one Supabase project, `user_type` column.

**Consequences:**
- Pro: Cleaner navigation trees, easier backgrounding rules.
- Pro: Different app-store listings (drivers want a different icon).
- Con: Two codebases to maintain — partially mitigated by sharing packages (`packages/ui`, `packages/api`).

---

## ADR-005 — Expo Managed Workflow
**Status:** Accepted · 2026-06-21

**Context:** Bare RN vs Expo.

**Decision:** Expo (managed). Re-evaluate when we need a custom native module (probably never).

**Consequences:**
- Pro: OTA updates, EAS Build, instant dev loop.
- Pro: `expo-location`, `expo-router` work out-of-the-box.
- Con: Bundle size bigger by ~1 MB.

---

## ADR-004 — Supabase over Firebase / Custom Backend
**Status:** Accepted · 2026-06-21

**Context:** Need Postgres, auth, realtime.

**Decision:** Supabase.

**Consequences:**
- Pro: Postgres + RLS = one security model.
- Pro: Realtime CDC included.
- Pro: SQL is more powerful than Firestore rules.
- Con: Vendor lock-in to Supabase Realtime's Phoenix-based protocol.

---

## ADR-003 — Server-Authoritative Pricing
**Status:** Accepted · 2026-06-21

**Context:** Where does surge live?

**Decision:** Edge Function computes surge every 60 s per city; the client reads the multiplier when building the price.

**Consequences:**
- Pro: No client can fake a multiplier.
- Pro: Surge logic is testable in isolation.
- Con: Extra read on every price calculation.

---

## ADR-002 — 10-Second Accept Window Enforced in DB
**Status:** Accepted · 2026-06-21

**Context:** Drivers racing to "Accept" — first wins. Where do we enforce?

**Decision:** Postgres trigger that rejects a second `UPDATE rides SET status='accepted'` after one already exists.

**Consequences:**
- Pro: Race-free.
- Pro: Simple to test.
- Con: The trigger must use `SELECT … FOR UPDATE` inside a transaction.

---

## ADR-001 — Vibe Coding with AI Assistant
**Status:** Accepted · 2026-06-21

**Context:** Solo dev velocity. Can a human keep up with AI-assisted scaffolding?

**Decision:** Use Google Antigravity (Gemini Flash for UI, Claude Sonnet for debugging). All AI patches are reviewed.

**Consequences:**
- Pro: 5–10× faster UI scaffolding.
- Pro: Forces the human into the architect role.
- Con: AI models occasionally hallucinate; commits per checkpoint mandatory.

---

## 🔗 Related

- [[01-system-overview]]
- [[02-tech-stack]]
- [[03-realtime-architecture]]