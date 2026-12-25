#!/bin/bash
# Start all 3 Expo Metro servers with CI explicitly cleared.
# Run via:  bash scripts/start-expo.sh
set -e
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
mkdir -p /tmp/ubercole

# Kill old
pkill -9 -f "expo start" 2>/dev/null || true
sleep 2

start_one() {
  local name=$1 dir=$2 port=$3
  echo "[$name] starting on :$port ..."
  cd "$ROOT/apps/$dir"
  # Use setsid to detach from controlling terminal; clear CI
  setsid env -u CI bash -c "exec npx expo start --port $port > /tmp/expo-$name.log 2>&1" </dev/null &
  echo $! > /tmp/ubercole/expo-$name.pid
}

start_one rider   rider-mobile   8081
start_one driver  driver-mobile  8082
start_one merchant merchant-mobile 8083

sleep 18
echo "--- RIDER log ---"; tail -8 /tmp/expo-rider.log
echo "--- DRIVER log ---"; tail -8 /tmp/expo-driver.log
echo "--- MERCHANT log ---"; tail -8 /tmp/expo-merchant.log
echo "---"
echo "Listening:"
ss -tlnp 2>/dev/null | grep -E ':(8081|8082|8083)\s' || echo "  (none yet)"
