#!/usr/bin/env bash
# Quick trip-tracking test: sets up tunnels, creates trip, assigns driver, captures logs
set -euo pipefail

API_BASE=${API_BASE:-http://localhost:3001}
RIDER_EMAIL=${RIDER_EMAIL:-'[EMAIL_3]'}
RIDER_PASSWORD=${RIDER_PASSWORD:-rider12345}
DRIVER_EMAIL=${DRIVER_EMAIL:-'[EMAIL_4]'}
DRIVER_PASSWORD=${DRIVER_PASSWORD:-driver12345}

echo "=== 1. Check ADB ==="
if ! adb devices | grep -qv "List"; then
  echo "ERROR: No ADB device connected!"
  exit 1
fi
echo "Device found: $(adb devices | grep -v List | awk '{print $1}')"

echo "=== 2. ADB reverse tunnels ==="
adb reverse --remove-all 2>/dev/null || true
for port in 3001 3002 8081 8082; do
  adb reverse "tcp:$port" "tcp:$port"
done
adb reverse --list

echo "=== 3. Auth tokens ==="
RIDER_TOKEN=$(curl -s -X POST "$API_BASE/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$RIDER_EMAIL\",\"password\":\"$RIDER_PASSWORD\"}" | python3 -c "import sys,json; print(json.load(sys.stdin).get('accessToken',''))")
DRIVER_TOKEN=$(curl -s -X POST "$API_BASE/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$DRIVER_EMAIL\",\"password\":\"$DRIVER_PASSWORD\"}" | python3 -c "import sys,json; print(json.load(sys.stdin).get('accessToken',''))")
echo "Rider: ${RIDER_TOKEN:0:20}... Driver: ${DRIVER_TOKEN:0:20}..."

echo "=== 4. Cleanup old trips ==="
curl -s -X POST "$API_BASE/api/v1/trips/cleanup-active" \
  -H "Authorization: Bearer $RIDER_TOKEN" \
  -H "Content-Type: application/json" -d '{}' | python3 -m json.tool

echo "=== 5. Get driver profile ==="
DRIVER_PID=$(curl -s "$API_BASE/api/v1/drivers/me" \
  -H "Authorization: Bearer $DRIVER_TOKEN" | python3 -c "import sys,json; print(json.load(sys.stdin)['driver']['id'])")
echo "Driver profile: $DRIVER_PID"

echo "=== 6. Create trip ==="
TRIP_RESP=$(curl -s -X POST "$API_BASE/api/v1/trips" \
  -H "Authorization: Bearer $RIDER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"pickupLat":36.765,"pickupLng":3.058,"pickupAddress":"Didouche Mourad, Alger","destinationLat":36.72,"destinationLng":3.08,"destinationAddress":"Bab Ezzouar, Alger","paymentMethod":"CASH"}')
TRIP_ID=$(echo "$TRIP_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['trip']['id'])")
echo "Trip: $TRIP_ID"

echo "=== 7. Assign driver ==="
curl -s -X POST "$API_BASE/api/v1/trips/$TRIP_ID/sim-assign" \
  -H "Authorization: Bearer $RIDER_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"driverProfileId\":\"$DRIVER_PID\"}" | python3 -c "import sys,json; d=json.load(sys.stdin); print('Status:', d.get('trip',{}).get('status'))"

echo "=== 8. Launch Expo Go ==="
adb shell am force-stop host.exp.exponent 2>/dev/null || true
sleep 1
LOCAL_IP=$(hostname -I | awk '{print $1}')
adb shell am start -a android.intent.action.VIEW -d "exp://$LOCAL_IP:8081" host.exp.exponent
echo "App launched. Waiting 20s for auto-login + rehydrate + navigate..."
sleep 20

echo "=== 9. Diagnostic logs ==="
adb logcat -d -t 500 --pid=$(adb shell pidof host.exp.exponent) 2>/dev/null | \
  grep -E "TripTracking|MapBridge|Socket\.IO|rehydrat" | tail -40

echo ""
echo "=== 10. Test route API from host ==="
curl -s -X POST "$API_BASE/api/v1/maps/route" \
  -H "Content-Type: application/json" \
  -d '{"fromLat":36.765,"fromLon":3.058,"toLat":36.72,"toLon":3.08}' | \
  python3 -c "import sys,json; d=json.load(sys.stdin); print('dist:', d.get('distanceMeters'), 'geom:', len(d.get('geometry','')or''), 'chars')"

echo ""
echo "=== DONE ==="
echo "Trip ID: $TRIP_ID"
echo "To advance: curl -X POST $API_BASE/api/v1/trips/$TRIP_ID/sim-advance -H 'Authorization: Bearer $DRIVER_TOKEN' -H 'Content-Type: application/json' -d '{\"status\":\"DRIVER_ARRIVING\"}'"
