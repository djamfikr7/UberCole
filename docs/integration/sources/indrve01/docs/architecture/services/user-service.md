# Service: User Service

**From Architecture**: docs/architecture/architecture.md
**Service ID**: S3
**Version**: 1.0
**Status**: Draft

---

## Service Overview

The User Service manages user profiles, preferences, driver profiles, availability, and earnings. It provides CRUD operations for user-related data.

---

## Tech Stack

- **Runtime**: Node.js 20+
- **Framework**: Express.js 4.18+
- **Language**: TypeScript 5.3
- **ORM**: Prisma 5.8+
- **Database**: PostgreSQL 15

---

## Database Schema

**Tables**:
- `UserProfile` (id, userId, firstName, lastName, avatar, preferredLanguage, notificationPreferences)
- `DriverProfile` (id, userId, vehicleType, vehiclePlate, vehicleColor, licenseNumber, licenseExpiry, insurancePolicy, backgroundCheck, vehicleRegistration, rating, completedRides, acceptanceRate)
- `DriverAvailability` (id, driverId, isOnline, currentLocation, currentCity)
- `DriverEarnings` (id, driverId, total, thisWeek, thisMonth, payoutPending)

**Relations**:
- User 1:1 UserProfile (cascade delete)
- User 1:0..1 DriverProfile (cascade delete)
- DriverProfile 1:1 DriverAvailability (cascade delete)
- DriverProfile 1:1 DriverEarnings (cascade delete)

---

## API Endpoints

### User Profile

- `GET /users/profile`
  - Request: Authorization: Bearer {accessToken}
  - Response: { userId, email, profile: UserProfile }
  - Includes: User + UserProfile data

- `PUT /users/profile`
  - Request: { firstName, lastName, avatar }
  - Response: { message: "Profile updated successfully" }
  - Updates: UserProfile fields

- `PUT /users/notifications`
  - Request: { email, sms, push, marketing }
  - Response: { message: "Notification preferences updated" }
  - Updates: UserProfile.notificationPreferences

### Driver Profile

- `GET /drivers/profile`
  - Request: Authorization: Bearer {accessToken}
  - Response: { userId, email, driverProfile: DriverProfile }
  - Includes: DriverProfile + Availability + Earnings

- `GET /drivers/earnings/{driverId}`
  - Request: Authorization: Bearer {accessToken}
  - Response: DriverEarnings
  - Breakdown: Total, This Week, This Month, Payout Pending

- `PUT /drivers/availability`
  - Request: { isOnline, currentLocation, currentCity }
  - Response: { message: "Availability updated" }
  - Updates: DriverAvailability
  - Publishes: Redis presence system

---

## Security

- **Authentication**: All endpoints require valid JWT
- **Authorization**: Users can only access their own data (role-based)
- **Input Validation**: Zod schemas on all request bodies
- **Rate Limiting**: Redis-based (per user, per endpoint)

---

## Events Produced

| Event Type | Payload | Trigger |
|-------------|---------|----------|
| `PROFILE_UPDATED` | { userId, updatedFields, timestamp } | Profile update |
| `DRIVER_AVAILABILITY_CHANGED` | { driverId, isOnline, currentLocation, timestamp } | Availability change |

**Events Consumed**:
- `RIDE_COMPLETED` (update driver earnings)
- `DRIVER_RATED` (update driver rating)

---

## Caching Strategy (Redis)

**Keys**:
- `user_profile:{userId}` - Cached profile data (TTL: 5min)
- `driver_availability:{cityId}` - Set of online driver IDs (TTL: 30min)

**Cache Invalidation**:
- On profile update: Invalidate `user_profile:{userId}`
- On availability change: Update Redis presence set

---

## Error Codes

| Code | Message | HTTP Status |
|-------|---------|-------------|
| `USER_NOT_FOUND` | User not found | 404 |
| `PROFILE_NOT_FOUND` | User profile not found | 404 |
| `DRIVER_PROFILE_NOT_FOUND` | Driver profile not found | 404 |
| `INVALID_INPUT` | Invalid input data | 400 |
| `UNAUTHORIZED` | Not authorized to access this resource | 403 |

---

## Monitoring

**Metrics**:
- `user_profile_get_total`
- `user_profile_update_total`
- `driver_profile_get_total`
- `driver_availability_update_total`
- `cache_hit_rate`

**Logs**:
- All profile updates
- All availability changes
- Cache misses/invalidations

---

## Deployment

**Environment**: AWS EKS
**Scaling**: HPA based on request rate
**Replicas**: 2 minimum
**Database**: RDS PostgreSQL (Multi-AZ)

---

## Dependencies

**Upstream**: Auth Service (JWT validation)
**Downstream**: Redis (presence system), Ride Service (driver availability)

---

**Status**: Draft - Ready for Implementation
