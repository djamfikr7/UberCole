#!/usr/bin/env bash
#
# UberCole — "Run All Tests" launcher (single action)
# ===================================================
# Thin entry point that delegates to the rebuilt, data-driven orchestrator:
#   tests/e2e/run-all.ts
#
# The orchestrator performs (in one invocation):
#   1. SERVICE DISCOVERY  — loads the service registry (horizontal + vertical)
#   2. SERVICE AUDIT      — health + latency + auth-guard contract probes
#   3. E2E SUITES         — unit (fresh test DB) → all-in-one → coverage-gap
#                           → Playwright UI (+ multi-agent harness on :9473)
#   4. COVERAGE VALIDATION— every vertical must map to a passing suite
#   5. SUCCESS CRITERIA   — SC-1…SC-11 gate, JSON + text reports, HTML preview
#
# Preview (live): http://localhost:9475
# Reports:        tests/reports/{audit-report.json,success-criteria-report.txt}
# Usage:  npm run test:all
#
# Kept intentionally tiny: all orchestration logic lives in the typed
# orchestrator so the pipeline stays testable and maintainable.

set -u

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

mkdir -p tests/reports

# Reset stale long-running test processes from previous sessions so the
# orchestrator's own dashboard/preview servers can bind cleanly:
#   - the multi-agent harness dashboard (:9473)
#   - the live + detached preview servers (:9475)
pkill -f "tests/e2e/run-e2e.ts" 2>/dev/null
pkill -f "tests/e2e/run-all.ts" 2>/dev/null
pkill -f "tests/e2e/preview-server.ts" 2>/dev/null
sleep 1

exec npx tsx tests/e2e/run-all.ts "$@"
