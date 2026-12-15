# API Contract Audit Report
**Date:** 2024-01-02  
**Scope:** Rider App ↔ Booking Service API

## Executive Summary

| Endpoint | Status | Notes |
|----------|--------|-------|
| Create Ride | ⚠️ MISMATCH | Field naming differences between Flutter and Backend |
| Get Booking | ✅ VERIFIED | Compatible |
| Cancel Booking | ✅ VERIFIED | Compatible |
| Rate Booking | ✅ VERIFIED | Compatible |

---

## Detailed Analysis

### 1. Create Ride Endpoint

**Backend Route:** `POST /api/booking/create-ride`  
**Flutter Call:** `POST http://localhost:3001/api/booking/create-ride`

#### Field Comparison

| Flutter Field | Backend Schema Field | Status |
|--------------|---------------------|--------|
| `pickup_location` | `pickup.lat`, `pickup.lng` | ⚠️ MISMATCH |
| `dropoff_location` | `dropoff.lat`, `dropoff.lng` | ⚠️ MISMATCH |
| `pickup_lat` | `pickup.lat` | ✅ MATCH |
| `pickup_lng` | `pickup.lng` | ✅ MATCH |
| `dropoff_lat` | `dropoff.lat` | ✅ MATCH |
| `dropoff_lng` | `dropoff.lng` | ✅ MATCH |
| `vehicle_type` | `vehicleType` | ✅ MATCH |
| `notes` | `details.description` (implied) | ⚠️ MISSING |
| `passengers` | `details.passengers` | ⚠️ MISSING |
| `child_seat` | `details.childSeat` | ⚠️ MISSING |
| `pet_friendly` | `details.petFriendly` | ⚠️ MISSING |
| `women_only` | `details.womenOnly` | ⚠️ MISSING |
| `accessibility` | `details.accessibility` | ⚠️ MISSING |
| `discount_code` | `discountCode` | ✅ MATCH |
| `scheduled_for` | `scheduledFor` | ⚠️ MISSING |
| `waypoints` | `waypoints` | ⚠️ MISSING |

#### Issues Found:

1. **Duplicate Location Fields:** Flutter sends both `pickup_location` (string) AND `pickup_lat`/`pickup_lng` (numbers). Backend expects nested `pickup` object with `lat`/`lng`.

2. **Missing Details Object:** Flutter sends flat fields but backend expects nested `details` object.

3. **Missing Optional Fields:** Flutter doesn't send several optional fields that backend accepts.

#### Recommended Fix for Flutter:

```dart
// Update ride_provider.dart createRide method
final response = await _httpClient.post(
  Uri.parse('$_baseUrl/create-ride'),
  headers: {'Content-Type': 'application/json'},
  body: jsonEncode({
    'serviceType': 'ride',
    'pickup': {
      'lat': pickupLat,
      'lng': pickupLng,
      'address': pickupLocation, // Optional
    },
    'dropoff': {
      'lat': dropoffLat,
      'lng': dropoffLng,
      'address': dropoffLocation, // Optional
    },
    'vehicleType': vehicleType,
    'paymentMethod': 'cash',
    'details': {
      'passengers': 1, // Add this
      'childSeat': false, // Add this
      'petFriendly': false, // Add this
      'womenOnly': false, // Add this
      'accessibility': false, // Add this
    },
    'discountCode': notes, // Map notes to discountCode
    'scheduledFor': null, // Add if scheduling
  }),
);
```

---

### 2. Get Booking Endpoint

**Backend Route:** `GET /api/booking/:id`  
**Flutter Call:** `GET http://localhost:3001/api/booking/:bookingId`

#### Response Comparison

| Flutter Model | Backend Response | Status |
|--------------|------------------|--------|
| `id` | `id` / `request_id` | ✅ MATCH (fallback logic) |
| `pickup_location` | `pickup_location` | ✅ MATCH |
| `dropoff_location` | `dropoff_location` | ✅ MATCH |
| `status` | `status` | ✅ MATCH |
| `driver_id` | `driver_id` | ✅ MATCH |
| `driver_name` | `driver_name` | ✅ MATCH |
| `estimated_price` | `estimated_price` | ✅ MATCH |
| `vehicle_type` | `vehicle_type` | ✅ MATCH |
| `created_at` | `created_at` | ✅ MATCH |

#### Issues Found:

None - This endpoint is fully compatible.

---

### 3. Cancel Booking Endpoint

**Backend Route:** `POST /api/booking/:id/cancel`  
**Flutter Call:** `POST http://localhost:3001/api/booking/:bookingId/cancel`

#### Field Comparison

| Flutter Field | Backend Schema Field | Status |
|--------------|---------------------|--------|
| `reason` | `reason` | ✅ MATCH |

#### Issues Found:

None - This endpoint is fully compatible.

---

### 4. Rate Booking Endpoint

**Backend Route:** `POST /api/booking/:id/rate`  
**Flutter Call:** `POST http://localhost:3001/api/booking/:bookingId/rate`

#### Field Comparison

| Flutter Field | Backend Schema Field | Status |
|--------------|---------------------|--------|
| `rating` | `rating` | ✅ MATCH |
| `review` | `review` | ✅ MATCH |
| `role` | `role` | ✅ MATCH |

#### Issues Found:

None - This endpoint is fully compatible.

---

## Summary

### Critical Issues: 1
- **Create Ride endpoint** has field structure mismatch that will cause API errors

### Minor Issues: 0

### Recommendations:

1. **URGENT:** Update `ride_provider.dart` `createRide` method to match backend schema
2. Consider creating a shared types file to define request/response models
3. Add validation on Flutter side to match Zod schema requirements
4. Consider using code generation from OpenAPI/Swagger spec if available

---

## Phase 1 Result: ⚠️ CONTRACTS NOT VERIFIED

**Action Required:** Fix Create Ride endpoint before proceeding to Phase 2.
