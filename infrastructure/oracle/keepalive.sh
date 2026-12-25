#!/usr/bin/env bash
# =============================================================================
# UberCole — free-VM watchdog / keep-alive
# =============================================================================
# Purpose: on Oracle Cloud's Always Free tier a compute instance can be
# reclaimed when it looks idle (see docs/integration/15-oracle-oci-free-tier.md).
# This script does two useful things every 10 minutes:
#
#   1. Restarts the stack if the backend stops answering its readiness probe.
#   2. Touches CPU and disk lightly, so the instance never looks asleep.
#
# It is idempotent: running it by hand is safe.
#
# Install: copied to /usr/local/bin/ubercole-keepalive by infrastructure/oracle/
#          bootstrap.sh, driven by ubercole-keepalive.timer.
# =============================================================================
set -u

APP_DIR="${APP_DIR:-/opt/ubercole/infrastructure}"
# ubercole-stack resolves the compose files (prod + arm64 + optional VPN) and
# is the same entry point systemd uses, so a restart never drops the VPN layer.
STACK="${STACK:-/usr/local/bin/ubercole-stack}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3001/health/ready}"
STATE_DIR="${STATE_DIR:-/var/lib/ubercole}"
LOG="${LOG:-/var/log/ubercole-keepalive.log}"

mkdir -p "$STATE_DIR" 2>/dev/null || true

log() {
  printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*" >>"$LOG" 2>/dev/null || true
}

# Keep the log from growing forever (last ~5000 lines).
if [ -f "$LOG" ] && [ "$(wc -l <"$LOG" 2>/dev/null || echo 0)" -gt 5000 ]; then
  tail -n 2000 "$LOG" >"$LOG.tmp" && mv "$LOG.tmp" "$LOG"
fi

# ─── 1. Is the stack answering? ─────────────────────────────────────────────
if curl -fsS --max-time 5 "$HEALTH_URL" >/dev/null 2>&1; then
  ok_count=0
  # Reset any earlier failure so two isolated misses days apart never add up
  # and trigger a restart.
  printf '0\n' >"$STATE_DIR/failures" 2>/dev/null || true
else
  ok_count=$(( $(cat "$STATE_DIR/failures" 2>/dev/null || echo 0) + 1 ))
  echo "$ok_count" >"$STATE_DIR/failures"
  log "health probe FAILED (${ok_count}/2) $HEALTH_URL"

  # Two consecutive failures (~20 min) before touching anything: a single miss
  # is usually a restart, a backup or a slow query.
  if [ "$ok_count" -ge 2 ]; then
    if [ -x "$STACK" ]; then
      log "restarting the stack: $STACK up -d"
      "$STACK" up -d >>"$LOG" 2>&1
    else
      log "restarting the stack: docker compose up -d (stack helper missing)"
      ( cd "$APP_DIR" \
        && docker compose -f docker-compose.prod.yml -f docker-compose.oci.yml up -d ) >>"$LOG" 2>&1
    fi
    echo 0 >"$STATE_DIR/failures"
  fi
fi

# ─── 2. Cheap activity: a short CPU burst and a disk write ───────────────────
# Two seconds of one core per 10 minutes is ~0.3 % average CPU: enough to keep
# the box demonstrably alive without touching the pilot's latency.
timeout 2s nice -n 19 bash -c 'while :; do :; done' 2>/dev/null || true
dd if=/dev/zero of="$STATE_DIR/.alive" bs=1M count=8 conv=fsync status=none 2>/dev/null || true

# ─── 3. Record what the box looks like (for the next capacity decision) ──────
{
  printf 'mem '
  free -m | awk '/^Mem:/ {printf "used=%sMB free=%sMB\n", $3, $4}'
  printf 'load %s\n' "$(cut -d' ' -f1-3 /proc/loadavg)"
  printf 'disk %s\n' "$(df -h / | awk 'NR==2 {printf "used=%s free=%s", $3, $4}')"
  printf 'sockets %s\n' "$(ss -tn state established '( sport = :3002 )' 2>/dev/null | tail -n +2 | wc -l)"
} >>"$LOG" 2>/dev/null || true

exit 0
