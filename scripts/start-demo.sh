#!/bin/bash
# start-demo.sh — Launch the full UberCole demo stack on a single Android device.
#
# Brings up:
#   - platform-orchestrator.js  (driver+merchant+admin+dispatcher personas + control API on :8787)
#   - HTTP server on :8788 serving the demo control HTML page
#
# All processes are backgrounded with logs in /tmp/ubercole/.
set -e
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
API_BASE="${API_BASE:-http://localhost:3001}"
SOCKET_BASE="${SOCKET_BASE:-http://localhost:3002}"
API_PORT="${API_PORT:-3001}"
SOCKET_PORT="${SOCKET_PORT:-3002}"
mkdir -p /tmp/ubercole

# 0. Make sure the 4 tokens exist (refresh if older than 10 min)
TOK=/tmp/ubercole/tokens.env
NEED_REFRESH=0
if [ -f "$TOK" ]; then
  AGE=$(( $(date +%s) - $(stat -c %Y "$TOK") ))
  if [ $AGE -gt 540 ]; then NEED_REFRESH=1; fi
else
  NEED_REFRESH=1
fi
if [ $NEED_REFRESH -eq 1 ]; then
  echo "[demo] refreshing auth tokens…"
  API_BASE="$API_BASE" python3 <<'PY'
import os, json, urllib.request
api_base = os.environ.get('API_BASE', 'http://localhost:3001')
out = []
for u in [('[EMAIL_3]','rider12345','rider'),
          ('[EMAIL_4]','driver12345','driver'),
          ('[EMAIL_5]','merchant12345','merchant'),
          ('[EMAIL_1]','admin12345','admin'),
          ('[EMAIL_2]','dispatcher12345','dispatcher')]:
    email, pw, name = u
    req = urllib.request.Request(api_base + '/api/v1/auth/login',
        data=json.dumps({"email":email,"password":pw}).encode(),
        headers={'Content-Type':'application/json'}, method='POST')
    r = json.loads(urllib.request.urlopen(req).read())
    out.append(f"export {name.upper()}_TOKEN='{r.get('accessToken', r.get('token',''))}'")
    out.append(f"export {name.upper()}_USER_ID='{r.get('user',{}).get('id','')}'")
open('/tmp/ubercole/tokens.env', 'w').write('\n'.join(out) + '\n')
print("  tokens refreshed for rider/driver/merchant/admin/dispatcher")
PY
fi

# 1. Kill any previous instances
pkill -9 -f "platform-orchestrator.js" 2>/dev/null || true
pkill -9 -f "demo-control.html" 2>/dev/null || true
sleep 1

# 2. Start orchestrator (driver+merchant+admin+dispatcher)
API_BASE="$API_BASE" SOCKET_BASE="$SOCKET_BASE" nohup node "$ROOT/scripts/platform-orchestrator.js" > /tmp/ubercole/orchestrator.log 2>&1 &
echo $! > /tmp/ubercole/orchestrator.pid
echo "[demo] platform-orchestrator.js (pid $(cat /tmp/ubercole/orchestrator.pid))"
sleep 3

# 3. Start a tiny HTTP server for the demo-control HTML
nohup python3 -m http.server 8788 --directory "$ROOT/scripts" > /tmp/ubercole/demo-http.log 2>&1 &
echo $! > /tmp/ubercole/demo-http.pid
echo "[demo] demo control HTML on http://localhost:8788/demo-control.html  (pid $(cat /tmp/ubercole/demo-http.pid))"

# 4. Set up ADB reverse so the device can reach the orchestrator + backend
adb reverse "tcp:$API_PORT" "tcp:$API_PORT" >/dev/null 2>&1
adb reverse "tcp:$SOCKET_PORT" "tcp:$SOCKET_PORT" >/dev/null 2>&1
adb reverse tcp:8787 tcp:8787 >/dev/null 2>&1
adb reverse tcp:8788 tcp:8788 >/dev/null 2>&1
adb reverse --list | sed 's/^/  adb: /'
echo
echo "[demo] ✓ all up"
echo
echo "Quick start:"
echo "  curl -X POST http://localhost:8787/control -H 'Content-Type: application/json' -d '{\"action\":\"trigger-ride\"}'"
echo "  open http://localhost:8788/demo-control.html  in a browser"
echo "  open the rider app on the device -> Demo tab"
echo
echo "Logs:"
echo "  tail -f /tmp/ubercole/orchestrator.log"
