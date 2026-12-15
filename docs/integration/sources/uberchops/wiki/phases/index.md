# Phased delivery plan

> **5 phases, each vertical, each demoable, each behind a single acceptance
> test ([[../golden-path]]).**

| # | Phase | Status | Doc |
|---|---|---|---|
| 0 | Skeleton | ✅ done | [[0-skeleton]] |
| 1 | Auth + data model + read-only screens | ⚪ not started | [[1-auth-data-readonly]] |
| 2 | Customer order flow (cart → COD checkout → tracking) | ⚪ not started | [[2-customer-order-flow]] |
| 3 | Vendor + Rider + real-time (state machine + WS + BARIDI settlement) | ⚪ not started | [[3-vendor-rider-realtime]] |
| 4 | Admin web + observability | ⚪ not started | [[4-admin-observability]] |
| 5 | Cloud promotion (one adapter at a time) | ⚪ optional | [[5-cloud-promotion]] |

## The parallel-agent pattern

Each phase (1–4) decomposes into 2–3 **disjoint work-streams** that run in
parallel across separate sessions (ZCode / Claude Code worktrees).

```
Phase N — coordinator spawns:
  Agent A — owns files in apps/<surface>/<subset>/
  Agent B — owns files in services/api/<subset>/
  Agent C — owns files in packages/adapters/<concern>/
  ...
  Coordinator — owns packages/types/, the merge, context.md, prompts.md
```

Workers never edit shared files directly. They open a PR; the coordinator
merges; `/graphify` regenerates the wiki.

## Why vertical, not horizontal

- A vertical slice is **demoable**. "Customer can place an order" beats
  "Auth is done, the order endpoint is half-done, the cart screen is
  half-done."
- A vertical slice has **fewer merge conflicts**. The mobile agent and
  the backend agent touch different trees; the only overlap is the
  shared types in `packages/types/`, which the coordinator owns.
- A vertical slice has **a single acceptance test**. The [[../golden-path]]
  is the spec for "done".

## Cross-links

- [[../golden-path]] — the e2e acceptance test.
- [[../specs/architecture#5-why-this-works-for-parallel-agents]].
- [[../reference/conventions]] — the per-file rules each worker must follow.