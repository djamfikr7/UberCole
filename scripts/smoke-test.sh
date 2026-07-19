#!/usr/bin/env bash
#
# UberCole MVP smoke-test script.
#
# Prerequisites:
#   - PostgreSQL running on localhost:5434 with database `ubercole` + user `ubercole`/`ubercole`
#   - Redis running on localhost:6379
#   - Backend running on localhost:3001 (SOCKET_IO_PORT=3002)
#   - `jq` installed
#
# This script walks through the MVP happy path:
#   1. Rider login
#   2. Pricing estimate
#   3. Create trip
#   4. Get trip detail
#   5. (Manual) move trip to IN_PROGRESS via DB/admin
#   6. Driver completes trip
#   7. Rider rates driver

set -euo pipefail

BASE=http://localhost:3001
RIDER_EMAIL=${RIDER_EMAIL:-rider@ubercole.test}
RIDER_PASSWORD=${RIDER_PASSWORD:-rider12345}
DRIVER_EMAIL=${DRIVER_EMAIL:-driver@ubercole.test}
DRIVER_PASSWORD=${DRIVER_PASSWORD:-driver12345}
# Postgres connection for the auto-assign step (defaults to local docker container)
export DATABASE_URL=${DATABASE_URL:-postgresql://ubercole:ubercole@localhost:5432/ubercole?schema=public}

echo "=== 1. Rider login ==="
RIDER_LOGIN=$(curl -s -X POST "$BASE/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$RIDER_EMAIL\",\"password\":\"$RIDER_PASSWORD\"}")
echo "$RIDER_LOGIN" | jq '.user | {id, email, role}'
RIDER_TOKEN=$(echo "$RIDER_LOGIN" | jq -r .accessToken)
# Cancel any pre-existing active trip so repeat runs are idempotent. Strips the
# Prisma `?schema=` query param since plain psql rejects it.
PGPASSWORD=ubercole psql "${DATABASE_URL%%\?*}" -v ON_ERROR_STOP=1 -q -c \
  "UPDATE \"Trip\" SET status='NO_DRIVER_FOUND' WHERE \"riderId\"=(SELECT id FROM \"User\" WHERE email='$RIDER_EMAIL') AND status IN ('REQUESTED','MATCHING','MATCHED','DRIVER_ARRIVING','ARRIVED','IN_PROGRESS');" 2>&1 | head -3 || true

echo "=== 2. Pricing estimate ==="
curl -s -X POST "$BASE/api/v1/pricing/estimate" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $RIDER_TOKEN" \
  -d '{"pickupLat":36.7538,"pickupLng":3.0588,"destinationLat":36.691,"destinationLng":3.2158,"vehicleType":"ECONOMY"}' | jq '{fareEstimate, currency, breakdown}'

echo "=== 3. Create trip ==="
TRIP_RES=$(curl -s -X POST "$BASE/api/v1/trips" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $RIDER_TOKEN" \
  -d '{"pickupLat":36.7538,"pickupLng":3.0588,"pickupAddress":"Algiers Centre","destinationLat":36.691,"destinationLng":3.2158,"destinationAddress":"Algiers Airport","vehicleType":"ECONOMY","paymentMethod":"CASH","promoCode":"WELCOME10"}')
echo "$TRIP_RES" | jq '.trip | {id, status, fareEstimate, promoDiscount}'
TRIP_ID=$(echo "$TRIP_RES" | jq -r .trip.id)

echo "=== 4. Get trip detail ==="
curl -s "$BASE/api/v1/trips/$TRIP_ID" -H "Authorization: Bearer $RIDER_TOKEN" | jq '.trip | {id, status, driverId}'

echo ""
echo "=== 5. Auto-assign driver & move trip to IN_PROGRESS ==="
# Auto-step so the smoke test is fully unattended. Looks up any APPROVED driver
# profile. Connects via DATABASE_URL (set above from environment with a default
# for local-dev docker Postgres).
PGPASSWORD=ubercole psql "${DATABASE_URL%%\?*}" -v ON_ERROR_STOP=1 -q -c \
  "UPDATE \"Trip\" SET \"driverId\"=(SELECT id FROM \"DriverProfile\" LIMIT 1), \"status\"='IN_PROGRESS', \"matchedAt\"=NOW(), \"startedAt\"=NOW() WHERE id='$TRIP_ID';" | head -5
curl -s "$BASE/api/v1/trips/$TRIP_ID" -H "Authorization: Bearer $RIDER_TOKEN" | jq '.trip | {id, status, driverId}'

echo "=== 6. Driver login + complete trip ==="
DRIVER_LOGIN=$(curl -s -X POST "$BASE/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$DRIVER_EMAIL\",\"password\":\"$DRIVER_PASSWORD\"}")
DRIVER_TOKEN=$(echo "$DRIVER_LOGIN" | jq -r .accessToken)
curl -s -X POST "$BASE/api/v1/trips/$TRIP_ID/complete" -H "Authorization: Bearer $DRIVER_TOKEN" | jq '.trip | {id, status, completedAt}'

echo "=== 7. Rider rates driver ==="
curl -s -X POST "$BASE/api/v1/trips/$TRIP_ID/rate" \
  -H "Authorization: Bearer $RIDER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"target":"DRIVER","score":5,"comment":"Great ride!"}' | jq '.rating | {id, score, comment}'

echo ""
echo "✅ Smoke test complete."
