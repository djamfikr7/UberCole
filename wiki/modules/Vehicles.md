---
title: Vehicles
status: implemented
last_updated: 2026-07-29
parent_module: Vehicles
---

# Vehicles

Driver vehicle registration, multi-vehicle support, active vehicle selection, and document management.

---

## Overview

The Vehicles module allows drivers to register multiple vehicles, set an active vehicle for trips, and upload required documents (license, insurance, registration, photos). Vehicle type affects pricing tier and matching eligibility. It is owned by the Drivers team.

References: [[../../Vision]] · [[../../TechStack]] · [[../../Architecture]] · [[Drivers]]

## Requirements

- Functional: see [[../../FunctionalRequirements]]
- Non-functional: see [[../../NonFunctionalRequirements]]
- Performance: see [[../../PerformanceTargets]]

## Business Rules

Specific rules this module enforces:

- All entities validate input via Zod schemas
- Only drivers can register vehicles (role check enforced)
- Plate numbers must be unique across the system (409 on duplicate)
- Vehicle type determines `isXL` and `isLuxury` flags automatically (XL type → isXL, LUX type → isLuxury)
- Active vehicle must belong to the requesting driver
- Documents support expiry dates for insurance and registration renewal tracking
- Document types: DRIVERS_LICENSE, VEHICLE_INSURANCE, VEHICLE_REGISTRATION, PROFILE_PHOTO, VEHICLE_PHOTO
- Document review status: PENDING → APPROVED/REJECTED (admin workflow)

## Architecture

Pattern: Routes nested under the driver routes prefix `/api/v1/drivers/me/...`.

```
src/
  routes/driver.routes.ts  # Vehicle + document endpoints within driver profile
```

## Database

Prisma models: `apps/backend/prisma/schema.prisma` — relevant models: `Vehicle`, `DriverDocument`.

**Vehicle** — driver-owned vehicle. Fields: `driverId` (FK → DriverProfile), `make`, `model`, `year` (1990–current+1), `color`, `plateNumber` (unique), `type` (VehicleType: ECONOMY/COMFORT/PREMIUM/XL/LUX/BIKE), `status` (VehicleStatus: ACTIVE/INACTIVE/PENDING/REJECTED), `seats` (1–8, default 4), `hasAC`, `allowsPets`, `isXL`, `isLuxury`, `photoUrls[]`.

**DriverDocument** — uploaded documents for verification. Fields: `driverId` (FK → DriverProfile), `type` (DocumentType), `status` (DocumentStatus: PENDING/APPROVED/REJECTED/EXPIRED), `fileUrl`, `reviewedBy`, `reviewedAt`, `rejectionReason`, `expiryDate`.

## API

REST endpoints (versioned `/api/v1/drivers/me/...`):

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | /api/v1/drivers/me/vehicles | Driver | Register a new vehicle |
| GET | /api/v1/drivers/me/vehicles | Driver | List all registered vehicles |
| PATCH | /api/v1/drivers/me/active-vehicle | Driver | Set the active vehicle for trips |
| POST | /api/v1/drivers/me/documents | Driver | Upload a driver document |

### POST /drivers/me/vehicles

**Body (Zod validated):**
```json
{
  "make": "Toyota",
  "model": "Camry",
  "year": 2022,
  "color": "White",
  "plateNumber": "ABC-1234",
  "type": "ECONOMY",
  "seats": 4,
  "hasAC": true,
  "allowsPets": false
}
```

**Response (201):** `{ vehicle }`

**Auto-detection:** `type: "XL"` → `isXL: true`; `type: "LUX"` → `isLuxury: true`

### PATCH /drivers/me/active-vehicle

**Body:** `{ vehicleId }` — must belong to the requesting driver.

### POST /drivers/me/documents

**Body (Zod validated):**
```json
{
  "type": "DRIVERS_LICENSE",
  "fileUrl": "https://minio.example.com/docs/license.jpg",
  "expiryDate": "2027-12-31T00:00:00Z"
}
```

**Response (201):** `{ document }`

Errors follow [[../../APIStandards#error-format]].

## Error Cases

| Error | When | Recovery |
|-------|------|----------|
| `FORBIDDEN` | Non-driver accessing vehicle endpoints | Show 403 |
| `VALIDATION_ERROR` | Input fails Zod schema | Highlight fields |
| `PLATE_EXISTS` | Plate number already registered | Use different plate |
| `DRIVER_PROFILE_NOT_FOUND` | No driver profile for user | Register as driver first |
| `VEHICLE_NOT_FOUND` | Vehicle not found or not owned by driver | Verify vehicle ID |

## State Machine

Vehicle lifecycle:

```
PENDING ──→ ACTIVE     (admin approval)
    │
    ├──→ REJECTED      (admin rejection)
    │
    └──→ INACTIVE      (driver deactivation)
```

Document lifecycle:

```
PENDING ──→ APPROVED   (admin review)
    │
    ├──→ REJECTED      (admin review with reason)
    │
    └──→ EXPIRED       (expiryDate passed, scheduled job)
```

## Testing

- Integration: ephemeral DB with Fastify inject
- Coverage threshold: ≥80% line coverage

## Known Risks

See [[../../RiskRegister]] — entity-specific risks documented inline.

| Risk | Mitigation |
|------|-----------|
| Duplicate plate registration | Unique constraint + pre-check |
| Expired documents on active drivers | Scheduled expiry check job |
| Cross-driver vehicle access | Scoped queries with driverId check |

## Future Improvements

- V2: Vehicle inspection photo workflow with AI verification
- V2: Vehicle capacity-based matching (XL for 5+ passengers)
- V2: Insurance renewal reminders and automatic deactivation

## Related

- [[../../Architecture]]
- [[../../APIStandards]]
- [[Drivers]]
- [[Trips]]
