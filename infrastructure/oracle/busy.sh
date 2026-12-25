#!/usr/bin/env bash
# =============================================================================
# UberCole — daily CPU pulse (belt and braces)
# =============================================================================
# Oracle may reclaim an Always Free instance when ALL of these hold across a
# 7-day window: p95 CPU < 20 %, network < 20 %, memory < 20 %.
#
# The platform itself uses ~8-10 of 12 GB, so the memory condition is already
# false and reclamation should not trigger. This pulse exists for the case where
# the stack is stopped (maintenance, debugging) for several days: one core at
# nice 19 for 90 minutes a day keeps the CPU percentile honest without touching
# user latency.
#
# 90 minutes of one core = ~6.25 % of a week above 20 % utilisation, which is
# what it takes to move the 95th percentile. Tune with PULSE_MINUTES.
#
# Driven by ubercole-busy.timer (daily). Run by hand to test:
#   PULSE_MINUTES=1 /usr/local/bin/ubercole-busy
# =============================================================================
set -u

MINUTES="${PULSE_MINUTES:-90}"
STATE_DIR="${STATE_DIR:-/var/lib/ubercole}"
LOG="${LOG:-/var/log/ubercole-keepalive.log}"

mkdir -p "$STATE_DIR" 2>/dev/null || true
printf '%s busy pulse start (%s min)\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$MINUTES" >>"$LOG" 2>/dev/null || true

# `exec` keeps systemd in charge of the process: no detached children.
exec nice -n 19 timeout "${MINUTES}m" bash -c 'while :; do :; done'
