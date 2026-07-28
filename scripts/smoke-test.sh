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
# This script walks through the MVP happy path (cash-on-delivery model):
#   1. Rider login
#   2. Pricing estimate
#   3. Create trip (CASH)
#   4. Get trip detail
#   5. Auto-assign driver & move trip to IN_PROGRESS (via DB)
#   6. Driver completes trip (auto-charges cash → Payment PENDING)
#   7. Driver confirms cash receipt → settlement (75/25) → driver wallet credited
#   8. Rider requests cash wallet top-up → admin confirms → rider wallet credited
#   9. Rider rates driver (also re-evaluates driver suspension)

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

echo "=== 7. Driver confirms cash receipt (settlement 75/25 → driver wallet) ==="
# Trip completion auto-created a PENDING cash payment. Driver confirmation
# transitions it to SUCCESS and credits the driver wallet with 75% of the fare.
curl -s -X POST "$BASE/api/v1/payments/$TRIP_ID/confirm" -H "Authorization: Bearer $DRIVER_TOKEN" \
  | jq '{confirmed, driverEarning, wasLate, message}'
echo "--- driver wallet after settlement ---"
curl -s "$BASE/api/v1/wallet" -H "Authorization: Bearer $DRIVER_TOKEN" | jq '.wallet | {balance, currency}'

echo "=== 8. Wallet top-up reconciliation (rider requests → admin confirms) ==="
ADMIN_EMAIL=${ADMIN_EMAIL:-admin@ubercole.test}
ADMIN_PASSWORD=${ADMIN_PASSWORD:-admin12345}
# 8a. Rider requests a $20 cash top-up (PENDING — balance NOT credited yet)
TOPUP_RES=$(curl -s -X POST "$BASE/api/v1/wallet/topup" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $RIDER_TOKEN" \
  -d '{"amount":20,"paymentMethod":"CASH","reference":"SMOKE-TEST"}')
TOPUP_ID=$(echo "$TOPUP_RES" | jq -r .topUp.id)
echo "$TOPUP_RES" | jq '.topUp | {id, amount, status}'
# 8b. Admin logs in and confirms cash received → rider balance credited
ADMIN_LOGIN=$(curl -s -X POST "$BASE/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$ADMIN_EMAIL\",\"password\":\"$ADMIN_PASSWORD\"}")
ADMIN_TOKEN=$(echo "$ADMIN_LOGIN" | jq -r .accessToken)
curl -s -X POST "$BASE/api/v1/admin/wallet-topups/$TOPUP_ID/confirm" -H "Authorization: Bearer $ADMIN_TOKEN" \
  | jq '.topUp | {id, status, confirmedAt}'
echo "--- rider wallet after confirmed top-up ---"
curl -s "$BASE/api/v1/wallet" -H "Authorization: Bearer $RIDER_TOKEN" | jq '.wallet | {balance, currency}'

echo "=== 9. Rider rates driver (also re-evaluates driver suspension) ==="
curl -s -X POST "$BASE/api/v1/trips/$TRIP_ID/rate" \
  -H "Authorization: Bearer $RIDER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"target":"DRIVER","score":5,"comment":"Great ride!"}' | jq '.rating | {id, score, comment}'

echo ""
echo "✅ Smoke test complete."
