# RideX Platform - Comprehensive Requirements Document

**Document Version:** 1.0
**Date:** March 25, 2026
**Status:** AI IDE Ready

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Microservices Architecture](#2-microservices-architecture)
3. [API Endpoints Catalog](#3-api-endpoints-catalog)
4. [Database Schemas](#4-database-schemas)
5. [Kafka Topics & Event Contracts](#5-kafka-topics--event-contracts)
6. [Mobile App Screens](#6-mobile-app-screens)
7. [Infrastructure Components](#7-infrastructure-components)
8. [Non-Functional Requirements](#8-non-functional-requirements)
9. [Integration Requirements](#9-integration-requirements)
10. [Technology Stack](#10-technology-stack)

---

## 1. Executive Summary

**App Name:** RideX
**Type:** On-demand ride-hailing platform (Uber clone)

### Actors
- **Rider** - Requests rides, tracks drivers, pays
- **Driver** - Accepts rides, navigates, earns money
- **Admin** - Manages users, monitors platform, handles disputes

### Core Flows
1. Rider registers/logs in -> sets pickup & destination -> requests ride
2. Matching service finds nearby available drivers -> sends request
3. Driver accepts/rejects -> confirmed driver navigates to rider
4. Ride completes -> payment processed -> both parties rate each other

---

## 2. Microservices Architecture

### 2.1 Service Inventory (16 Services)

| Service | Port | Language/Runtime | Primary DB | Responsibilities |
|---------|------|------------------|------------|------------------|
| API Gateway | 8000 | Kong / Nginx | Redis | Routing, rate limiting, JWT validation, load balancing |
| Auth Service | 8001 | Node.js + Express | PostgreSQL + Redis | Register, login, OTP, JWT issue/refresh/revoke, OAuth2 |
| User Service | 8002 | Node.js + Express | PostgreSQL | Rider & Driver profiles, preferences, documents |
| Ride Service | 8003 | Node.js + Express | PostgreSQL | Ride lifecycle: request, match, start, complete, cancel |
| Driver Service | 8004 | Node.js + Express | PostgreSQL + MongoDB | Driver status, availability, ratings, earnings, documents |
| Location Service | 8005 | Node.js + Express | Redis + InfluxDB | Real-time GPS ingestion, geofencing, driver proximity |
| Matching Service | 8006 | Node.js + Express | Redis | Driver-rider matching algorithm, surge zone calculation |
| Payment Service | 8007 | Node.js + Express | PostgreSQL | Stripe integration, wallets, invoices, refunds, payouts |
| Notification Service | 8008 | Node.js + Express | MongoDB + Redis | Push (FCM/APNs), SMS (Twilio), in-app alerts |
| Chat Service | 8009 | Node.js + Socket.IO | MongoDB + Redis | Real-time in-app messaging, ride chat sessions |
| Map/Routing Service | 8010 | Node.js + Express | Redis (cache) | OSM routing, ETA, distance, geocoding, reverse geocoding |
| Surge/Pricing Service | 8011 | Node.js + Express | PostgreSQL + Redis | Fare calculation, surge multipliers, promo codes |
| Analytics Service | 8012 | Node.js + Express | InfluxDB + MongoDB | Ride metrics, revenue, heatmaps, driver performance |
| Admin Service | 8013 | Node.js + Express | PostgreSQL | Admin CRUD, approvals, bans, reports, dashboard data |
| Scheduler Service | 8014 | Node.js + Bull | Redis + PostgreSQL | Scheduled rides, recurring jobs, driver payouts cron |
| Safety Service | 8015 | Node.js + Express | PostgreSQL + MongoDB | SOS alerts, ride sharing, emergency contacts, recording |

### 2.2 Architecture Principles
- **Database-per-service** - No shared databases between services
- **Event sourcing for ride state** - Ride state transitions are events, not direct DB updates
- **CQRS on Location Service** - Writes go to Redis, reads from Redis (hot path); snapshots to Postgres
- **API Gateway is the only public entry point** - Services never expose ports externally in production
- **Saga pattern for ride booking** - Compensating transactions if matching or payment fails

### 2.3 Communication Patterns

| Pattern | Protocol | Use Cases | Services |
|---------|----------|-----------|----------|
| Synchronous | REST (HTTP/1.1) | Auth, User registration, Ride booking initiation | All client-facing |
| Synchronous | gRPC (HTTP/2) | Inter-service calls (Location->Ride, Payment->Ride) | Internal services |
| Asynchronous | Kafka Events | Ride lifecycle, notifications, analytics, payments | All services |
| Real-time | WebSocket (Socket.IO) | Live GPS tracking, in-app chat, trip status updates | Location, Chat |
| Caching | Redis Pub/Sub | Driver availability broadcast, surge zone updates | Location, Surge |

---

## 3. API Endpoints Catalog

### 3.1 Auth Service (Port 8001)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | /api/v1/auth/otp/send | None | Send OTP to phone number |
| POST | /api/v1/auth/otp/verify | None | Verify OTP, return JWT tokens |
| POST | /api/v1/auth/oauth | None | Social OAuth login (Google/Facebook/Apple) |
| POST | /api/v1/auth/refresh | Refresh Token | Rotate access + refresh token |
| POST | /api/v1/auth/logout | JWT | Revoke current session |
| POST | /api/v1/auth/logout-all | JWT | Revoke all sessions (all devices) |
| GET | /api/v1/auth/me | JWT | Get current auth record (role, verified status) |
| DELETE | /api/v1/auth/account | JWT | Delete account (GDPR) |

### 3.2 User Service (Port 8002)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /api/v1/users/me | JWT (RIDER) | Get rider profile |
| PUT | /api/v1/users/me | JWT (RIDER) | Update profile (name, avatar, locale, preferences) |
| GET | /api/v1/users/me/trips | JWT (RIDER) | Paginated trip history |
| GET | /api/v1/users/me/data-export | JWT (RIDER) | GDPR data export (JSON) |
| GET | /api/v1/users/saved-places | JWT (RIDER) | Get saved places list |
| POST | /api/v1/users/saved-places | JWT (RIDER) | Add saved place |
| DELETE | /api/v1/users/saved-places/:id | JWT (RIDER) | Remove saved place |
| GET | /api/v1/users/:id | JWT (ADMIN) | Get any user profile (admin) |
| GET | /api/v1/users | JWT (ADMIN) | List all riders with filters + pagination |
| PUT | /api/v1/users/:id/suspend | JWT (ADMIN) | Suspend rider account |

### 3.3 Driver Service (Port 8003)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /api/v1/drivers/me | JWT (DRIVER) | Get own driver profile |
| PUT | /api/v1/drivers/me | JWT (DRIVER) | Update driver profile |
| PUT | /api/v1/drivers/status | JWT (DRIVER) | Toggle ONLINE/OFFLINE |
| POST | /api/v1/drivers/kyc/documents | JWT (DRIVER) | Upload KYC document (multipart/form-data) |
| GET | /api/v1/drivers/kyc/status | JWT (DRIVER) | Get current KYC status and document list |
| GET | /api/v1/drivers/me/vehicle | JWT (DRIVER) | Get vehicle info |
| PUT | /api/v1/drivers/me/vehicle | JWT (DRIVER) | Update vehicle info |
| GET | /api/v1/drivers/me/earnings | JWT (DRIVER) | Earnings summary + transactions |
| GET | /api/v1/drivers/me/stats | JWT (DRIVER) | Acceptance rate, ratings, trip count |
| GET | /api/v1/drivers | JWT (ADMIN) | List drivers with filters |
| GET | /api/v1/drivers/:id | JWT (ADMIN) | Get specific driver profile |
| PUT | /api/v1/drivers/:id/kyc/approve | JWT (ADMIN) | Approve driver KYC |
| PUT | /api/v1/drivers/:id/kyc/reject | JWT (ADMIN) | Reject KYC with reason |
| PUT | /api/v1/drivers/:id/suspend | JWT (ADMIN) | Suspend driver account |
| GET | /api/v1/drivers/kyc/queue | JWT (ADMIN) | KYC review queue (sorted by age) |

### 3.4 Trip/Ride Service (Port 8004)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | /api/v1/trips/request | JWT (RIDER) | Create new ride request |
| GET | /api/v1/trips/:id | JWT (any) | Get trip details |
| PUT | /api/v1/trips/:id/cancel | JWT (RIDER\|DRIVER) | Cancel trip with reason |
| PUT | /api/v1/trips/:id/accept | JWT (DRIVER) | Driver accepts trip request |
| PUT | /api/v1/trips/:id/decline | JWT (DRIVER) | Driver declines trip request |
| PUT | /api/v1/trips/:id/arrived | JWT (DRIVER) | Mark driver arrived at pickup |
| PUT | /api/v1/trips/:id/start | JWT (DRIVER) | Start the trip |
| PUT | /api/v1/trips/:id/complete | JWT (DRIVER) | Complete the trip |
| POST | /api/v1/trips/:id/rate | JWT (RIDER\|DRIVER) | Submit rating after trip |
| GET | /api/v1/trips/:id/receipt | JWT (RIDER) | Download PDF receipt |
| GET | /api/v1/trips/estimate | JWT (RIDER) | Get fare estimate before booking |
| GET | /api/v1/trips | JWT (ADMIN) | List all trips with advanced filters |
| GET | /api/v1/trips/live | JWT (ADMIN) | Currently active trips |

### 3.5 Location Service (Port 8005)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | /location/driver/update | JWT (DRIVER) | Ingest driver GPS coordinate (lat, lng, heading, speed, accuracy) |
| GET | /location/drivers/nearby | JWT | Return drivers within radius of a coordinate (Redis GEO) |
| GET | /location/route | JWT | Get turn-by-turn directions between two coords via ORS |
| GET | /location/geocode | JWT | Forward geocode: convert address string to lat/lng via Nominatim |
| GET | /location/reverse | JWT | Reverse geocode: convert lat/lng to human-readable address |
| GET | /location/eta | JWT | Calculate ETA from driver to pickup using ORS routing |
| GET | /location/distance-matrix | JWT (INTERNAL) | Distance matrix for matching multiple drivers to a request |
| GET | /location/surge-zones | JWT | Return active surge pricing zones as GeoJSON polygons |
| POST | /location/geofence/check | JWT | Check if a coordinate is inside a defined geofence zone |

### 3.6 Pricing/Surge Service (Port 8006)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /api/v1/pricing/estimate | JWT | Calculate fare estimate |
| GET | /api/v1/pricing/surge | JWT | Get surge multiplier for a location |
| GET | /api/v1/pricing/surge/zones | JWT (ADMIN) | Get all surge zone configs |
| POST | /api/v1/pricing/surge/zones | JWT (ADMIN) | Create surge zone |
| PUT | /api/v1/pricing/surge/zones/:id | JWT (ADMIN) | Update surge zone |
| DELETE | /api/v1/pricing/surge/zones/:id | JWT (ADMIN) | Delete surge zone |
| GET | /api/v1/pricing/config | JWT (ADMIN) | Get pricing rules per ride type |
| PUT | /api/v1/pricing/config | JWT (ADMIN) | Update pricing rules |
| POST | /api/v1/pricing/promo/validate | JWT (RIDER) | Validate promo code |
| GET | /api/v1/pricing/promos | JWT (ADMIN) | List all promo codes |
| POST | /api/v1/pricing/promos | JWT (ADMIN) | Create promo code |
| DELETE | /api/v1/pricing/promos/:code | JWT (ADMIN) | Delete promo code |

### 3.7 Payment Service (Port 8007)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /api/v1/payments/methods | JWT (RIDER) | Get saved payment methods |
| POST | /api/v1/payments/methods | JWT (RIDER) | Add payment method (Stripe) |
| DELETE | /api/v1/payments/methods/:id | JWT (RIDER) | Remove payment method |
| GET | /api/v1/payments/wallet | JWT (any) | Get wallet balance |
| POST | /api/v1/payments/wallet/topup | JWT (RIDER) | Top up wallet |
| GET | /api/v1/payments/transactions | JWT (any) | Transaction history |
| POST | /api/v1/payments/payout | JWT (DRIVER) | Request payout |
| GET | /api/v1/payments/payouts | JWT (DRIVER) | Payout history |

### 3.8 Notification Service (Port 8008)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /api/v1/notifications | JWT (any) | Get notification list |
| PUT | /api/v1/notifications/:id/read | JWT (any) | Mark notification as read |
| PUT | /api/v1/notifications/read-all | JWT (any) | Mark all as read |
| GET | /api/v1/notifications/settings | JWT (any) | Get notification preferences |
| PUT | /api/v1/notifications/settings | JWT (any) | Update notification preferences |

### 3.9 Chat Service (Port 8009)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /api/v1/chat/:rideId/messages | JWT (any) | Get chat messages for a ride |
| POST | /api/v1/chat/:rideId/messages | JWT (any) | Send a message |

### 3.10 Map Service (Port 8010)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /api/v1/map/route | JWT | Get route between coordinates |
| GET | /api/v1/map/geocode | JWT | Forward geocoding (address -> coords) |
| GET | /api/v1/map/reverse-geocode | JWT | Reverse geocoding (coords -> address) |
| GET | /api/v1/map/distance-matrix | JWT | Distance matrix for multiple points |

### 3.11 Admin Service (Port 8013)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /api/v1/admin/dashboard | JWT (ADMIN) | Dashboard metrics |
| GET | /api/v1/admin/analytics | JWT (ADMIN) | Analytics data |
| GET | /api/v1/admin/disputes | JWT (ADMIN) | List disputes |
| PUT | /api/v1/admin/disputes/:id/resolve | JWT (ADMIN) | Resolve dispute |
| GET | /api/v1/admin/audit-log | JWT (ADMIN) | Audit log entries |
| POST | /api/v1/admin/broadcast | JWT (ADMIN) | Send broadcast notification |

---

## 4. Database Schemas

### 4.1 PostgreSQL - auth_service DB

#### users_auth
| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK, DEFAULT gen_random_uuid() | Primary key |
| phone_number | VARCHAR(20) | UNIQUE, NOT NULL | E.164 format (+2135XXXXXXXX) |
| email | VARCHAR(255) | UNIQUE, NULLABLE | Optional email address |
| password_hash | VARCHAR(255) | | bcrypt hash (null if OTP-only) |
| role | ENUM | NOT NULL | RIDER \| DRIVER \| ADMIN |
| is_verified | BOOLEAN | DEFAULT false | Phone OTP verified |
| is_active | BOOLEAN | DEFAULT true | Account active flag |
| oauth_provider | VARCHAR(50) | NULLABLE | google \| facebook \| apple |
| oauth_id | VARCHAR(255) | NULLABLE | Provider user ID |
| created_at | TIMESTAMPTZ | DEFAULT NOW() | Registration timestamp |
| last_login_at | TIMESTAMPTZ | NULLABLE | Last successful login |

#### otp_codes
| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | Primary key |
| phone_number | VARCHAR(20) | NOT NULL, INDEX | Target phone |
| code_hash | VARCHAR(255) | NOT NULL | bcrypt hash of 6-digit OTP |
| purpose | ENUM | NOT NULL | LOGIN \| REGISTER \| RESET_PASSWORD |
| expires_at | TIMESTAMPTZ | NOT NULL | OTP expiry (10 min default) |
| used_at | TIMESTAMPTZ | NULLABLE | When code was consumed |
| attempt_count | INT | DEFAULT 0 | Failed attempt counter (max 3) |
| created_at | TIMESTAMPTZ | DEFAULT NOW() | Creation time |

#### refresh_tokens
| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | Primary key |
| user_id | UUID | FK users_auth(id) | Owner user |
| token_hash | VARCHAR(255) | NOT NULL, UNIQUE | SHA-256 hash of token |
| device_id | VARCHAR(255) | NOT NULL | Device fingerprint |
| expires_at | TIMESTAMPTZ | NOT NULL | Expiry (30 days) |
| revoked_at | TIMESTAMPTZ | NULLABLE | Revocation timestamp |
| created_at | TIMESTAMPTZ | DEFAULT NOW() | Issued at |

### 4.2 PostgreSQL - user_service DB

#### rider_profiles
| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | Matches auth user id |
| first_name | VARCHAR(100) | NOT NULL | Rider first name |
| last_name | VARCHAR(100) | NOT NULL | Rider last name |
| avatar_url | TEXT | NULLABLE | Profile picture URL (MinIO) |
| home_address | JSONB | NULLABLE | {lat, lng, label} |
| work_address | JSONB | NULLABLE | {lat, lng, label} |
| preferred_payment | ENUM | DEFAULT CASH | CASH \| WALLET \| CARD |
| wallet_balance | DECIMAL(12,2) | DEFAULT 0 | In-app wallet balance |
| currency | VARCHAR(3) | DEFAULT DZD | ISO 4217 currency code |
| total_trips | INT | DEFAULT 0 | Completed trip count |
| average_rating | DECIMAL(3,2) | NULLABLE | Rider rating (1.00-5.00) |
| rating_count | INT | DEFAULT 0 | Number of ratings received |
| locale | VARCHAR(10) | DEFAULT ar | ar \| fr \| en |
| push_token | TEXT | NULLABLE | FCM/APNs token |
| is_premium | BOOLEAN | DEFAULT false | Premium subscription flag |
| created_at | TIMESTAMPTZ | DEFAULT NOW() | Profile creation |
| updated_at | TIMESTAMPTZ | DEFAULT NOW() | Last update |

#### saved_places
| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | Primary key |
| rider_id | UUID | FK rider_profiles(id) | Owner rider |
| label | VARCHAR(100) | NOT NULL | e.g., "Work", "Gym" |
| address | TEXT | NOT NULL | Human-readable address |
| lat | DECIMAL(10,8) | NOT NULL | Latitude |
| lng | DECIMAL(11,8) | NOT NULL | Longitude |
| osm_place_id | VARCHAR(100) | NULLABLE | Nominatim place ID |
| icon | VARCHAR(50) | DEFAULT pin | Icon name for UI |

### 4.3 PostgreSQL - driver_service DB

#### driver_profiles
| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | Matches auth user id |
| first_name | VARCHAR(100) | NOT NULL | Driver first name |
| last_name | VARCHAR(100) | NOT NULL | Driver last name |
| avatar_url | TEXT | NULLABLE | Profile photo |
| date_of_birth | DATE | NOT NULL | For age verification (18+) |
| gender | ENUM | NULLABLE | MALE \| FEMALE \| OTHER |
| kyc_status | ENUM | DEFAULT PENDING | PENDING \| SUBMITTED \| APPROVED \| REJECTED |
| kyc_rejection_reason | TEXT | NULLABLE | Admin rejection note |
| availability_status | ENUM | DEFAULT OFFLINE | OFFLINE \| ONLINE \| ON_TRIP |
| current_lat | DECIMAL(10,8) | NULLABLE | Last known latitude |
| current_lng | DECIMAL(11,8) | NULLABLE | Last known longitude |
| current_heading | DECIMAL(5,2) | NULLABLE | Bearing in degrees |
| service_area_id | UUID | FK service_areas(id) | Assigned geographic area |
| total_trips | INT | DEFAULT 0 | Completed trip count |
| total_earnings | DECIMAL(14,2) | DEFAULT 0 | Cumulative earnings |
| average_rating | DECIMAL(3,2) | NULLABLE | Driver rating (1.00-5.00) |
| rating_count | INT | DEFAULT 0 | Ratings received |
| acceptance_rate | DECIMAL(5,2) | DEFAULT 100 | Trip acceptance percentage |
| cancellation_rate | DECIMAL(5,2) | DEFAULT 0 | Cancellation percentage |
| push_token | TEXT | NULLABLE | FCM/APNs push token |
| wallet_balance | DECIMAL(12,2) | DEFAULT 0 | Earnings wallet |
| is_active | BOOLEAN | DEFAULT false | Admin-controlled active flag |
| created_at | TIMESTAMPTZ | DEFAULT NOW() | Registration timestamp |
| updated_at | TIMESTAMPTZ | DEFAULT NOW() | Last update |

#### vehicles
| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | Primary key |
| driver_id | UUID | FK driver_profiles(id) | Owning driver |
| make | VARCHAR(100) | NOT NULL | e.g., Renault |
| model | VARCHAR(100) | NOT NULL | e.g., Symbol |
| year | SMALLINT | NOT NULL | Manufacturing year |
| color | VARCHAR(50) | NOT NULL | Vehicle color |
| plate_number | VARCHAR(20) | UNIQUE, NOT NULL | License plate |
| vehicle_type | ENUM | NOT NULL | ECONOMY \| COMFORT \| XL \| MOTO |
| capacity | SMALLINT | NOT NULL | Max passenger count |
| is_primary | BOOLEAN | DEFAULT true | Primary vehicle flag |
| is_verified | BOOLEAN | DEFAULT false | Admin-verified vehicle |

#### driver_documents
| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | Primary key |
| driver_id | UUID | FK driver_profiles(id) | Owner driver |
| doc_type | ENUM | NOT NULL | NATIONAL_ID \| DRIVING_LICENSE \| VEHICLE_REGISTRATION \| INSURANCE \| CRIMINAL_RECORD |
| file_url | TEXT | NOT NULL | MinIO object URL |
| file_size_bytes | INT | NOT NULL | File size |
| mime_type | VARCHAR(100) | NOT NULL | image/jpeg, application/pdf |
| status | ENUM | DEFAULT PENDING | PENDING \| APPROVED \| REJECTED |
| expires_at | DATE | NULLABLE | Document expiry date |
| reviewed_by | UUID | NULLABLE, FK admin | Admin who reviewed |
| reviewed_at | TIMESTAMPTZ | NULLABLE | Review timestamp |
| rejection_reason | TEXT | NULLABLE | Rejection note for driver |

### 4.4 PostgreSQL - trip/ride_service DB

#### rides/trips
| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | Primary key |
| rider_id | UUID | FK users(id), NOT NULL | Rider user |
| driver_id | UUID | FK drivers(id) | Assigned driver (null until matched) |
| vehicle_type_id | UUID | FK vehicle_types(id) | Requested vehicle type |
| status | ENUM | NOT NULL | REQUESTED \| ACCEPTED \| STARTED \| COMPLETED \| CANCELLED |
| pickup_address | TEXT | NOT NULL | Human-readable pickup address |
| pickup_lat | DECIMAL(10,8) | NOT NULL | Pickup latitude |
| pickup_lng | DECIMAL(11,8) | NOT NULL | Pickup longitude |
| dropoff_address | TEXT | NOT NULL | Destination address |
| dropoff_lat | DECIMAL(10,8) | NOT NULL | Dropoff latitude |
| dropoff_lng | DECIMAL(11,8) | NOT NULL | Dropoff longitude |
| waypoints | JSONB | | Array of intermediate stops |
| distance_km | DECIMAL(10,2) | | Actual trip distance |
| duration_minutes | INT | | Actual trip duration |
| fare_amount | DECIMAL(10,2) | NOT NULL | Final fare amount |
| surge_multiplier | DECIMAL(3,2) | DEFAULT 1.0 | Surge pricing multiplier |
| payment_method | ENUM | NOT NULL | WALLET \| CASH \| CARD |
| payment_status | ENUM | DEFAULT PENDING | PENDING \| COMPLETED \| FAILED \| REFUNDED |
| promo_code | VARCHAR(20) | | Applied promo code |
| discount_amount | DECIMAL(10,2) | | Discount applied |
| cancellation_reason | TEXT | | If cancelled |
| cancelled_by | UUID | | Who cancelled |
| rating_by_rider | INT | | 1-5 rating from rider |
| rating_by_driver | INT | | 1-5 rating from driver |
| rating_tags_rider | JSONB | | Tags from rider rating |
| rating_tags_driver | JSONB | | Tags from driver rating |
| tip_amount | DECIMAL(10,2) | | Tip from rider |
| created_at | TIMESTAMPTZ | DEFAULT NOW() | Request timestamp |
| accepted_at | TIMESTAMPTZ | | Acceptance timestamp |
| started_at | TIMESTAMPTZ | | Trip start timestamp |
| completed_at | TIMESTAMPTZ | | Completion timestamp |

### 4.5 PostgreSQL - payment_service DB

#### transactions
| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | Transaction ID |
| user_id | UUID | | Rider or Driver who owns this transaction |
| user_role | ENUM | | RIDER \| DRIVER |
| trip_id | UUID | nullable | Associated trip (null for top-up/withdrawal) |
| type | ENUM | | TRIP_PAYMENT \| TOP_UP \| WITHDRAWAL \| REFUND \| BONUS \| PROMO_CREDIT \| REFERRAL |
| direction | ENUM | | CREDIT \| DEBIT |
| amount | DECIMAL(12,2) | | Transaction amount |
| currency | VARCHAR(3) | | DZD etc. |
| status | ENUM | | PENDING \| COMPLETED \| FAILED \| REVERSED |
| payment_method | ENUM | | WALLET \| CASH \| CARD \| MOBILE_MONEY |
| external_ref | VARCHAR(255) | | Stripe payment intent ID etc. |
| description | TEXT | | Human-readable description |
| created_at | TIMESTAMPTZ | | Transaction time |

#### promo_codes
| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| code | VARCHAR(20) | PK, UNIQUE | Unique promo code string |
| discount_type | ENUM | | PERCENTAGE \| FIXED_AMOUNT |
| discount_value | DECIMAL | | e.g., 50 (50% or 50 DZD) |
| max_discount_cap | DECIMAL | | Max discount amount if percentage type |
| min_trip_fare | DECIMAL | | Minimum fare to use code |
| max_uses_total | INT | | Total redemptions allowed (-1 = unlimited) |
| max_uses_per_user | INT | | Redemptions per rider |
| valid_from | TIMESTAMPTZ | | Start date |
| valid_until | TIMESTAMPTZ | | Expiry date |
| applicable_ride_types | ENUM[] | | Which ride types apply |
| applicable_zones | UUID[] | | Restrict to specific service areas |
| first_trip_only | BOOLEAN | | Only for rider first trip |

### 4.6 MongoDB Collections

#### chat_messages
```javascript
{
  _id: ObjectId,
  ride_id: UUID,
  sender_id: UUID,
  sender_role: "RIDER" | "DRIVER",
  content: String,
  timestamp: Date,
  read: Boolean
}
```

#### notifications
```javascript
{
  _id: ObjectId,
  user_id: UUID,
  type: String, // push, sms, email, in_app
  title: String,
  body: String,
  data: Object,
  status: String, // pending, sent, failed
  created_at: Date,
  sent_at: Date
}
```

#### analytics_events
```javascript
{
  _id: ObjectId,
  event_name: String,
  user_id: UUID,
  properties: Object,
  timestamp: Date
}
```

### 4.7 Redis Key Patterns

| Key Pattern | Type | TTL | Description |
|-------------|------|-----|-------------|
| `driver:geo` | GEOSET | - | Driver locations for proximity queries |
| `driver:{id}:location` | HASH | 300s | Latest driver position with metadata |
| `surge:zone:{zone_id}` | STRING | 300s | Current surge multiplier for zone |
| `otp:{phone}` | STRING | 600s | OTP code hash |
| `session:{user_id}:{device_id}` | STRING | 2592000s | Refresh token hash |
| `ride:{ride_id}:room` | SET | - | Socket.IO room members |
| `blacklist:jwt:{jti}` | STRING | until expiry | Revoked JWT tokens |

---

## 5. Kafka Topics & Event Contracts

### 5.1 Topic Registry

| Topic | Partitions | Producer | Consumer(s) | Description |
|-------|------------|----------|-------------|-------------|
| ride.trip.requested | 12 | Ride Service | Matching, Notification, Analytics | New ride request created by rider |
| ride.trip.accepted | 12 | Ride Service | Notification, Location, Analytics | Driver accepts a ride request |
| ride.trip.cancelled | 6 | Ride Service | Driver, Notification, Payment | Ride cancelled by rider or driver |
| ride.trip.started | 12 | Ride Service | Location, Notification, Safety | Driver marks trip as started |
| ride.trip.completed | 12 | Ride Service | Payment, Notification, Admin, Rating | Trip completed successfully |
| ride.trip.rated | 6 | Ride Service | Driver, Rider, Analytics | Post-trip rating submitted |
| driver.location.updated | 24 | Location Service | Surge, Analytics, InfluxDB Consumer | Driver GPS position update (high freq) |
| driver.status.changed | 6 | Driver Service | Location, Notification, Analytics | Driver goes online/offline |
| driver.document.uploaded | 3 | Driver Service | Admin, Notification | Document upload |
| driver.document.approved | 3 | Admin Service | Driver, Notification | Admin approves documents |
| driver.document.rejected | 3 | Admin Service | Driver, Notification | Admin rejects documents |
| payment.charge.initiated | 6 | Payment Service | Analytics | Fare charge begins |
| payment.charge.completed | 6 | Payment Service | Ride, Driver, Notification, Analytics | Payment succeeds |
| payment.charge.failed | 6 | Payment Service | Ride, Notification | Payment fails |
| payment.payout.requested | 6 | Driver Service | Payment Service | Driver requests payout |
| payment.payout.completed | 6 | Payment Service | Driver, Notification | Payout sent |
| user.registered | 6 | Auth Service | Notification, Analytics | New user registration complete |
| user.banned | 6 | Admin Service | Auth, Notification | User banned by admin |
| notification.push.send | 12 | Any Service | Notification Service | Push notification needed |
| notification.sms.send | 12 | Any Service | Notification Service | SMS needed |
| safety.sos.triggered | 6 | Safety Service | Notification, Admin | SOS button pressed |
| surge.zone.activated | 6 | Surge Service | Notification, Analytics | Surge zone goes active |
| chat.message.sent | 12 | Chat Service | Analytics (async) | Message sent |
| analytics.event.tracked | 12 | Any Service | Analytics Service | Generic analytics event |

### 5.2 Event Schema Example - ride.trip.requested

```json
{
  "schema_version": "1.0",
  "event_id": "uuid-v4",
  "event_type": "ride.trip.requested",
  "timestamp": "2024-01-15T10:30:00Z",
  "payload": {
    "trip_id": "uuid-v4",
    "rider_id": "uuid-v4",
    "pickup": {
      "lat": 36.7525,
      "lng": 3.04197,
      "address": "Didouche Mourad, Algiers"
    },
    "dropoff": {
      "lat": 36.7372,
      "lng": 3.08746,
      "address": "Bab Ezzouar, Algiers"
    },
    "ride_type": "ECONOMY | COMFORT | XL",
    "estimated_fare": 450.00,
    "currency": "DZD",
    "payment_method": "WALLET | CASH | CARD",
    "search_radius_km": 5
  }
}
```

### 5.3 Kafka Configuration

| Parameter | Value | Rationale |
|-----------|-------|-----------|
| Partitions per topic | 6 (default), 12-24 for high-volume | Allows parallel consumers |
| Replication factor | 3 | Fault tolerance - survives 2 broker failures |
| Retention | 7 days | Enables replay for audit and debugging |
| Message format | JSON (short-term) -> Avro with Schema Registry (production) | Type safety and backward compatibility |
| Consumer group naming | {service-name}-consumer-group | e.g. notification-service-consumer-group |
| Exactly-once semantics | Enabled for payment topics | Prevent duplicate charges |
| Max message size | 1 MB | Sufficient for all event payloads |
| Compression | lz4 | Low-latency compression for location events |

---

## 6. Mobile App Screens

### 6.1 Rider App Screens (React Native - Blue Theme #2563EB)

| Screen | Route Name | Description |
|--------|------------|-------------|
| Splash / Onboarding | Splash, Onboarding | Brand screen, feature walkthrough (3 slides), get started CTA |
| Phone Entry | Auth/PhoneEntry | Enter phone number with country code picker |
| OTP Verification | Auth/OTPVerify | 6-digit OTP input with 60s resend timer |
| Profile Setup | Auth/ProfileSetup | Name, email, profile photo (first-time only) |
| Home / Map | Home | Main map, location pin, where-to search bar, ride categories |
| Destination Search | Search/Destination | Autocomplete search using Nominatim, recent places, saved places |
| Ride Options | Ride/Options | Vehicle category selection, fare estimate, surge indicator |
| Driver Matching | Ride/Matching | Animated matching screen, nearby drivers on map, cancel option |
| Ride En Route (Pickup) | Ride/EnRoutePickup | Live driver position, ETA countdown, driver info card, chat, cancel |
| Ride In Progress | Ride/InProgress | Route polyline, live position, trip timer, safety buttons, SOS |
| Ride Complete | Ride/Complete | Fare summary, tip selection, rating screen (1-5 stars + tags) |
| Payment Methods | Payment/Methods | Card list, add card (Stripe), default payment method |
| Ride History | History | Paginated list of past trips with status, fare, route summary |
| Trip Receipt | History/Receipt | Full receipt: route map, fare breakdown, payment method |
| Scheduled Rides | Schedule | Book a future ride with date/time picker |
| Saved Places | Places | Home, Work, Favourite places - CRUD |
| Promotions | Promotions | Promo code entry, available vouchers, referral code |
| Profile | Profile | View/edit name, email, phone, photo, emergency contacts |
| Emergency Contacts | Profile/Emergency | Up to 5 emergency contacts with trip sharing toggle |
| Safety Center | Safety | Share trip, SOS button, emergency call, trip recording toggle |
| Help / Support | Help | FAQ, contact support, report an issue |
| Notifications | Notifications | Ride updates, promotions, system messages |
| Wallet | Wallet | RideX credits balance, transaction history, top-up |
| Settings | Settings | App language, notification preferences, privacy, logout |

### 6.2 Driver App Screens (React Native - Green Theme #059669)

| Screen | Route Name | Description |
|--------|------------|-------------|
| Splash / Onboarding | Splash, Onboarding | Driver-specific brand screens, 'Earn with RideX' value prop |
| Phone + OTP | Auth/PhoneEntry, Auth/OTPVerify | Same OTP flow as Rider but routes to driver registration |
| Driver Registration | Auth/DriverRegister | Name, email, profile photo, city of operation |
| Vehicle Information | Auth/VehicleInfo | Make, model, year, colour, plate number, vehicle type |
| Document Upload | Auth/Documents | Upload: Driver licence, vehicle registration, insurance, profile photo |
| Pending Approval | Auth/PendingApproval | Status screen shown while admin reviews documents |
| Home / Dashboard | Home | Online/Offline toggle, map with demand heatmap, current earnings summary |
| Trip Request | Ride/Request | Incoming ride request card: pickup, destination, distance, estimated fare, accept/decline |
| Navigation to Pickup | Ride/NavPickup | Turn-by-turn nav from driver to pickup point (ORS directions) |
| Arrived at Pickup | Ride/Arrived | Arrived confirmation, start trip button, wait timer, contact rider |
| Trip In Progress | Ride/InProgress | Turn-by-turn navigation to destination, rider contact, end trip button |
| Trip Summary | Ride/Summary | Fare breakdown, cash/card indicator, rider rating prompt, earnings update |
| Earnings Dashboard | Earnings | Daily/weekly/monthly earnings, trip count, online hours, bonus progress |
| Earnings History | Earnings/History | Per-trip earnings log with filters |
| Payout / Bank Account | Earnings/Payout | Add bank account, request payout, payout history |
| Bonus & Incentives | Bonus | Active quests: 'Complete 10 trips -> earn $20 bonus', progress bars |
| Demand Heatmap | Heatmap | Full-screen OSM map with demand colour gradient by zone |
| Trip History | History | Past trips with status, rider name, route, earnings |
| Ratings & Feedback | Ratings | Overall rating, recent ratings and comments from riders |
| Vehicle Management | Vehicle | View/edit vehicle details, add second vehicle |
| Document Status | Documents | View uploaded documents, expiry alerts, re-upload expired docs |
| Profile | Profile | Edit name, photo, email, emergency contacts |
| Settings | Settings | Navigation preference, notification settings, language, logout |
| Help / Support | Help | Driver FAQ, contact support, dispute a trip |
| Referral | Referral | Share referral code with other drivers, track referral earnings |

### 6.3 Admin App Screens (React Native - Red Theme #DC2626)

| Screen | Route Name | Description |
|--------|------------|-------------|
| Login | Auth/Login | Email + password, 2FA via TOTP |
| Dashboard | Dashboard | Live metrics: active trips, online drivers, revenue today, alerts count |
| Live Map | Map/Live | Fleet view: all active drivers + trips on OSM map with status indicators |
| Drivers List | Drivers/List | Searchable, filterable driver list with status chips |
| Driver Detail | Drivers/Detail | Full driver profile, trip history, earnings, document review, actions |
| Driver Documents Review | Drivers/Documents | Preview uploaded documents, approve/reject with comment |
| Riders List | Riders/List | Searchable rider list with registration date, trip count, ban status |
| Rider Detail | Riders/Detail | Full rider profile, ride history, payment methods, complaints |
| Active Trips | Trips/Active | Real-time list of all in-progress trips with live tracking |
| All Trips | Trips/All | Paginated trip history with filters: date, status, city, vehicle type |
| Trip Detail | Trips/Detail | Full trip data: route map replay, fare breakdown, driver+rider info, logs |
| Dispute Management | Disputes/List | Open disputes from riders and drivers with priority indicators |
| Dispute Detail | Disputes/Detail | Full dispute context, evidence, resolution actions |
| Surge Zone Management | Surge/Zones | Create/edit surge zones as GeoJSON polygons on OSM map |
| Pricing Configuration | Pricing/Config | Set base fare, per-km rate, per-min rate, minimum fare by vehicle type |
| Promo Codes | Promo/List | Create and manage promotional codes |
| Notifications | Notifications/Broadcast | Send push or SMS notifications to rider or driver segments |
| Revenue Analytics | Analytics/Revenue | Charts: daily/monthly revenue, commission, payouts |
| Driver Analytics | Analytics/Drivers | Driver performance: trips/day, acceptance rate, rating distribution |
| Rider Analytics | Analytics/Riders | Rider metrics: trips/user, churn, lifetime value |
| Geofence Management | Geofences/List | Manage service areas, restricted zones, airport zones |
| Vehicle Types | Config/Vehicles | Add/edit vehicle categories with pricing multipliers |
| Admin Management | Admins/List | SUPER_ADMIN only: manage admin accounts and permissions |
| Audit Log | System/AuditLog | Log of all admin actions with actor, timestamp, action type |
| Settings | Settings | Platform name, support email, commission rate, global config |

### 6.4 Admin Web Dashboard (Next.js 14)

| Route | Page | Description |
|-------|------|-------------|
| /dashboard | page.tsx | Overview dashboard with KPIs and widgets |
| /drivers | page.tsx | Driver list |
| /drivers/[id] | page.tsx | Driver detail + KYC |
| /drivers/kyc | page.tsx | KYC review queue |
| /riders | page.tsx | Rider list |
| /riders/[id] | page.tsx | Rider detail |
| /trips | page.tsx | All trips with filters |
| /trips/[id] | page.tsx | Trip detail + map |
| /trips/live | page.tsx | Live trip tracking map |
| /pricing | page.tsx | Pricing rules |
| /pricing/surge | page.tsx | Surge zone manager |
| /payments | page.tsx | Transaction ledger |
| /payments/payouts | page.tsx | Driver payout management |
| /analytics | page.tsx | Full analytics dashboard |
| /analytics/reports | page.tsx | Download reports |
| /support/disputes | page.tsx | Dispute management |
| /support/[ticket_id] | page.tsx | Dispute detail |
| /promotions | page.tsx | Promo code CRUD |
| /settings/service-areas | page.tsx | Service area config |
| /settings/notifications | page.tsx | Notification settings |
| /settings/system | page.tsx | System config |
| /admins | page.tsx | Admin user management |

---

## 7. Infrastructure Components

### 7.1 Container Services

| Component | Image | Port(s) | Purpose |
|-----------|-------|---------|---------|
| PostgreSQL | postgres:16 | 5432 | Primary relational database |
| MongoDB | mongo:7 | 27017 | Document store for notifications, chat, analytics |
| Redis | redis:7-alpine | 6379 | Cache, sessions, driver locations, job queues |
| Apache Kafka | confluentinc/cp-kafka:7.6.0 | 9092 | Event streaming |
| Zookeeper | confluentinc/cp-zookeeper:7.6.0 | 2181 | Kafka coordination |
| MinIO | minio/minio | 9000, 9001 | Object storage (S3-compatible) |
| InfluxDB | influxdb:2.7 | 8086 | Time-series metrics |
| Elasticsearch | elasticsearch:8 | 9200 | Full-text search |
| Kong Gateway | kong:3.x | 8000, 8443 | API Gateway |
| Prometheus | prom/prometheus | 9090 | Metrics collection |
| Grafana | grafana/grafana | 3000 | Dashboards |
| Jaeger | jaegertracing/all-in-one | 16686, 14268 | Distributed tracing |

### 7.2 Infrastructure Tools

| Tool | Purpose |
|------|---------|
| Docker + Docker Compose | Development environment, service isolation |
| Kubernetes (K8s) | Production deployment, auto-scaling, self-healing |
| Helm Charts | K8s packaging for each microservice |
| GitHub Actions | CI/CD pipeline: lint, test, build, push, deploy |
| Nginx Ingress Controller | K8s ingress, SSL termination, static files |
| Let's Encrypt + cert-manager | Automated certificate provisioning |
| HashiCorp Vault / K8s Secrets | API keys, DB credentials, JWT secrets |
| Prometheus + Grafana | Metrics collection and visualization dashboards |
| ELK Stack | Centralized log aggregation and search |
| Jaeger (OpenTelemetry) | Distributed request tracing across services |
| PagerDuty / AlertManager | On-call alerts for critical service failures |
| CloudFront / Cloudflare | CDN, DDoS protection |

### 7.3 Docker Compose Services (Development)

```yaml
services:
  postgres:
    image: postgres:16
    environment: { POSTGRES_PASSWORD: ridex_dev }
    volumes: [postgres_data:/var/lib/postgresql/data]

  timescaledb:
    image: timescale/timescaledb:latest-pg16
    environment: { POSTGRES_PASSWORD: ridex_dev }

  redis:
    image: redis:7-alpine
    command: redis-server --requirepass ridex_dev

  kafka:
    image: confluentinc/cp-kafka:7.6.0
    environment:
      KAFKA_ADVERTISED_LISTENERS: PLAINTEXT://kafka:9092
      KAFKA_AUTO_CREATE_TOPICS_ENABLE: "true"

  minio:
    image: minio/minio
    command: server /data --console-address ":9001"
    environment: { MINIO_ROOT_USER: ridex, MINIO_ROOT_PASSWORD: ridex_dev }

  auth-service:
    build: ./services/auth-service
    environment:
      DATABASE_URL: postgresql://postgres:ridex_dev@postgres:5432/auth_db
      REDIS_URL: redis://:ridex_dev@redis:6379
    depends_on: [postgres, redis]
```

---

## 8. Non-Functional Requirements

### 8.1 Performance Requirements

| Metric | Target | Measurement Method |
|--------|--------|-------------------|
| API response time (p95) | < 200ms | Prometheus histogram |
| API response time (p99) | < 500ms | Prometheus histogram |
| Driver location update latency | < 500ms end-to-end | Socket.IO timestamp delta |
| Driver matching time | < 5 seconds | Trip state timeline |
| Database query time (p99) | < 100ms | Prisma slow query log |
| Concurrent WebSocket connections | 50,000+ | Socket.IO + Redis adapter |
| Kafka message throughput | 10,000 msg/sec minimum | Kafka JMX metrics |
| Map tile response (cached) | < 50ms | Redis cache hit rate |
| App cold start time | < 3 seconds | React Native performance |
| WebSocket message latency (GPS) | < 100ms | Socket.IO server-side timing |

### 8.2 Availability & Reliability

| Requirement | Target |
|-------------|--------|
| Overall platform uptime SLA | 99.9% (< 8.7 hours/year downtime) |
| Ride Service uptime (critical path) | 99.99% |
| Payment Service uptime (critical path) | 99.99% |
| Zero-downtime deployments | Rolling updates via Kubernetes |
| Data durability | 99.999999999% (11 nines) for PostgreSQL |
| Kafka message durability | Replication factor 3, ACK from 2 brokers |
| Disaster recovery RTO | < 1 hour |
| Disaster recovery RPO | < 5 minutes |

### 8.3 Scalability

- All microservices are stateless - horizontal scaling via Kubernetes HPA
- Database read replicas for high-read services (user, driver, trip)
- Redis Cluster for high-availability caching
- Kafka partitioning designed for 20+ partitions on hot topics
- CDN for static assets (admin web JS/CSS, driver profile photos)

### 8.4 Security Requirements

| Requirement | Implementation |
|-------------|----------------|
| Data in transit | TLS 1.3 minimum on all endpoints |
| Data at rest | AES-256 encryption for PII fields; encrypted EBS volumes |
| Password storage | bcrypt with cost factor >= 12 |
| JWT security | 15-minute expiry access token, rotating refresh tokens, blacklist on logout |
| API rate limiting | 100 req/min per user, 1000 req/min per IP on Kong Gateway |
| OTP rate limiting | 5 attempts per 10 minutes per phone number |
| PII minimisation | Only collect data necessary for service operation |
| GDPR / data deletion | Full user data deletion within 30 days of request |
| Dependency scanning | npm audit + Snyk in CI/CD pipeline |
| Container scanning | Trivy image scanning in CI/CD pipeline |
| Penetration testing | Quarterly external pentest; OWASP ZAP in CI |
| Admin access controls | IP allowlist for Admin API routes; mandatory 2FA |
| SQL Injection Prevention | Prisma parameterized queries |
| XSS Prevention | React/React Native auto-escaping, CSP header |
| CORS | Strict origin whitelist on API Gateway |

### 8.5 Mobile App Requirements

| Requirement | iOS | Android |
|-------------|-----|---------|
| Minimum OS version | iOS 15.0+ | Android 8.0 (API 26)+ |
| Target SDK | iOS 17 | Android 14 (API 34) |
| Background location permission | Always (required for Driver) | ACCESS_BACKGROUND_LOCATION |
| Push notification permission | UNUserNotificationCenter | Firebase Messaging |
| App size (installed) | < 80 MB | < 60 MB |
| Offline functionality | Map caching, last-known state display | Map caching, last-known state display |
| Accessibility (a11y) | VoiceOver support, dynamic text sizing | TalkBack support, dynamic text sizing |
| Deeplinks | Universal Links | App Links |

---

## 9. Integration Requirements

### 9.1 External Services

| Service | Provider | Purpose | Integration Type |
|---------|----------|---------|------------------|
| Maps - Tiles | OpenStreetMap | Map tile rendering | HTTP (tile.openstreetmap.org) |
| Routing | OpenRouteService (ORS) | Turn-by-turn directions, ETA, distance matrix | REST API |
| Geocoding | Nominatim | Forward/reverse geocoding | REST API |
| SMS OTP | Twilio Verify API | Phone verification | REST API |
| Push Notifications | Firebase Cloud Messaging (FCM) | Push notifications (Android + iOS) | SDK + REST |
| Push Notifications (iOS) | Apple Push Notification service (APNs) | Push notifications (iOS) | SDK |
| Payments | Stripe | Card payments, payouts to drivers | SDK + Webhooks |
| Email | SendGrid | Transactional emails | REST API |
| Object Storage | MinIO / AWS S3 | Documents, profile photos, receipts | S3 API |

### 9.2 OpenStreetMap Integration

| Feature | API/Service | Endpoint |
|---------|-------------|----------|
| Map Tiles | OSM Tile Server | https://tile.openstreetmap.org/{z}/{x}/{y}.png |
| Forward Geocoding | Nominatim | GET /search?q={address} |
| Reverse Geocoding | Nominatim | GET /reverse?lat={lat}&lon={lng} |
| Directions | OpenRouteService | POST /v2/directions/{profile} |
| Distance Matrix | OpenRouteService | POST /v2/matrix |
| Isochrones | OpenRouteService | POST /v2/isochrones |

### 9.3 Payment Integration (Stripe)

| Feature | Stripe API | Description |
|---------|------------|-------------|
| Card Payments | Payment Intents API | Charge rider for trip |
| Saved Cards | Payment Methods API | Store cards for repeat use |
| Apple Pay / Google Pay | Payment Request Button | Mobile wallet payments |
| Driver Payouts | Stripe Connect | Transfer earnings to driver bank accounts |
| Webhooks | Webhook Endpoints | Payment success/failure notifications |

### 9.4 Twilio Integration

| Feature | Twilio API | Purpose |
|---------|------------|---------|
| SMS OTP | Twilio Verify | Phone number verification |
| SMS Notifications | Twilio SMS | Ride status notifications |
| Voice (fallback) | Twilio Voice | Emergency call relay |

### 9.5 Firebase Integration

| Feature | Firebase Service | Purpose |
|---------|------------------|---------|
| Push Notifications | Cloud Messaging | Rider and Driver notifications |
| Analytics | Firebase Analytics | User behavior tracking |
| Crash Reporting | Crashlytics | App crash monitoring |

---

## 10. Technology Stack

### 10.1 Backend

| Concern | Technology | Version | Why |
|---------|------------|---------|-----|
| Runtime | Node.js | 20 LTS | Async I/O, huge ecosystem |
| Framework | Express.js | 4.x | Lightweight, mature |
| Language | TypeScript | 5.x | Type safety across services |
| Message Broker | Apache Kafka (KafkaJS) | 3.7+ | Durable, ordered, replay-capable |
| ORM | Prisma | 5.x | Type-safe DB client, migrations |
| Validation | Zod | 3.x | Runtime schema validation |
| Auth | jsonwebtoken | 9.x | Stateless auth |
| Password Hashing | bcrypt | 5.x | Industry standard |
| WebSocket | socket.io | 4.x | Rooms, namespaces, reconnect |
| HTTP Client | axios | 1.x | Service-to-service calls |
| Logging | Winston + Morgan | 3.x | Structured JSON logs |
| API Docs | Swagger | - | Auto-generated from JSDoc |
| Circuit Breaker | Opossum | 7.x | Fault tolerance |
| Job Queue | BullMQ | 5.x | Background jobs, cron |

### 10.2 Databases

| Database | Version | Services Using It | Use Case |
|----------|---------|-------------------|----------|
| PostgreSQL | 16 | Auth, User, Driver, Ride, Payment, Pricing, Admin | Primary relational data |
| MongoDB | 7 | Notification, Chat, Analytics, Safety | Flexible documents |
| Redis | 7 | All services | Sessions, cache, driver locations, queues |
| InfluxDB | 2.7 | Location, Analytics | Time-series GPS data, metrics |
| TimescaleDB | 2.x (pg ext) | Location | Time-series GPS data (PostgreSQL extension) |
| Elasticsearch | 8 | Admin | Full-text search, log aggregation |
| MinIO | latest | User, Driver, Safety | Object storage (S3-compatible) |

### 10.3 Frontend - Mobile Apps (React Native)

| Concern | Technology | Version |
|---------|------------|---------|
| Framework | React Native | 0.74+ |
| Language | TypeScript | 5.x |
| Navigation | React Navigation | 6.x |
| State Management | Redux Toolkit + RTK Query | 2.x |
| Styling | NativeWind (Tailwind CSS) | 4.x |
| Maps | react-native-maps + OSM tiles | latest |
| HTTP Client | Axios | 1.x |
| WebSocket | Socket.IO Client | 4.x |
| Forms | React Hook Form + Zod | 7.x |
| Animations | React Native Reanimated | 3.x |
| Location | Expo Location | latest |
| Push Notifications | Notifee + Firebase Messaging | 9.x |
| Storage | MMKV | 2.x |
| Payments UI | Stripe React Native SDK | 0.38+ |

### 10.4 Frontend - Admin Web (Next.js)

| Concern | Technology | Version |
|---------|------------|---------|
| Framework | Next.js | 14 (App Router) |
| Language | TypeScript | 5.x |
| Styling | Tailwind CSS | 3.x |
| UI Components | shadcn/ui | latest |
| Maps | Leaflet.js + react-leaflet | 4.x |
| Charts | Recharts / Victory | latest |
| Tables | TanStack Table | 8.x |
| State | Zustand | 4.x |
| HTTP | TanStack Query | 5.x |
| WebSocket | Socket.IO Client | 4.x |
| Auth | NextAuth.js | 4.x |
| Forms | React Hook Form | latest |

---

## Appendix A: Vehicle Categories

| Category | Icon | Capacity | Description | Multiplier |
|----------|------|----------|-------------|------------|
| Economy | car | 1-4 | Standard affordable rides (Toyota Corolla class) | 1.0x |
| Comfort | car | 1-4 | Newer, higher-rated vehicles with more legroom | 1.3x |
| XL / Van | shuttle | 1-6 | SUVs and minivans for groups or extra luggage | 1.6x |
| Moto / Bike | bike | 1 | Motorcycle taxi for fast solo travel in traffic | 0.7x |
| Pool / Share | users | 1-3 | Shared ride with other passengers going same way | 0.6x |
| Premium | star | 1-4 | Luxury vehicles (BMW, Mercedes class) | 2.0x |
| Accessibility | accessibility | 1-4 | Wheelchair accessible vehicles with trained driver | 1.0x |

---

## Appendix B: Fare Calculation Formula

```
Final Fare = (base_fare + (distance_km * cost_per_km) + (duration_min * cost_per_minute))
           * surge_multiplier
           * night_surcharge (if applicable)
           + zone_fees (airport, etc)
           - promo_discount

Capped at minimum_fare from below.
```

### Pricing Rules (Example - DZD)

| Parameter | Economy | Comfort | XL | Moto |
|-----------|---------|---------|-----|------|
| Base Fare | 150 DZD | 200 DZD | 250 DZD | 100 DZD |
| Per Km | 45 DZD | 65 DZD | 85 DZD | 30 DZD |
| Per Minute | 8 DZD | 10 DZD | 12 DZD | 5 DZD |
| Minimum Fare | 200 DZD | 300 DZD | 400 DZD | 150 DZD |
| Platform Commission | 20% | 20% | 20% | 20% |

---

## Appendix C: Error Code Catalog

| Code | HTTP Status | Description |
|------|-------------|-------------|
| AUTH_INVALID_OTP | 401 | OTP code is incorrect |
| AUTH_OTP_EXPIRED | 401 | OTP has expired (>10 minutes) |
| AUTH_OTP_MAX_ATTEMPTS | 429 | Too many failed OTP attempts |
| AUTH_TOKEN_EXPIRED | 401 | JWT access token expired |
| AUTH_TOKEN_INVALID | 401 | JWT signature invalid or malformed |
| AUTH_FORBIDDEN | 403 | Valid token but insufficient role |
| TRIP_NOT_FOUND | 404 | Trip ID does not exist |
| TRIP_INVALID_STATUS | 422 | Action invalid for current trip status |
| TRIP_NO_DRIVERS_AVAILABLE | 503 | No drivers found within search radius |
| DRIVER_NOT_APPROVED | 403 | Driver KYC not yet approved |
| DRIVER_OFFLINE | 422 | Driver must be ONLINE to accept trips |
| PAYMENT_INSUFFICIENT_WALLET | 402 | Wallet balance below trip fare |
| PAYMENT_FAILED | 402 | Payment processing failed |
| PROMO_INVALID | 422 | Promo code not found or expired |
| PROMO_ALREADY_USED | 422 | User has already used this promo |
| VALIDATION_ERROR | 400 | Request body fails Zod schema validation |
| RATE_LIMIT_EXCEEDED | 429 | Too many requests from this IP/user |
| SERVICE_UNAVAILABLE | 503 | Downstream service temporarily unavailable |
| INTERNAL_ERROR | 500 | Unexpected server error |

---

## Appendix D: Socket.IO Events

### Rider Client Events

| Event | Direction | Payload | Description |
|-------|-----------|---------|-------------|
| join_trip | Client->Server | { trip_id } | Join trip room for real-time updates |
| driver_location_update | Server->Client | { lat, lng, heading, eta_seconds } | Driver position (every 1-3s on trip) |
| trip_status_changed | Server->Client | { status, driver_info?, message } | Trip state machine transitions |
| driver_arriving | Server->Client | { eta_seconds } | Driver within 200m of pickup |
| trip_started | Server->Client | { started_at } | Driver tapped "Start Trip" |
| trip_completed | Server->Client | { final_fare, receipt_url } | Trip ended successfully |
| trip_cancelled | Server->Client | { reason, cancelled_by } | Trip cancelled |
| new_chat_message | Server->Client | { sender, message, timestamp } | In-trip chat message |
| send_chat_message | Client->Server | { trip_id, message } | Rider sends chat message |
| fare_update | Server->Client | { current_fare } | Live fare update during trip |

### Driver Client Events

| Event | Direction | Payload | Description |
|-------|-----------|---------|-------------|
| update_location | Client->Server | { lat, lng, heading, speed } | Driver sends GPS update (every 3s idle, 1s on trip) |
| new_trip_request | Server->Client | { trip full payload } | Incoming trip dispatch |
| trip_request_expired | Server->Client | { trip_id } | Request expired (30s no response) |
| rider_message | Server->Client | { message, timestamp } | Rider chat message |
| trip_cancelled_by_rider | Server->Client | { trip_id, fee? } | Rider cancelled active trip |
| surge_zone_update | Server->Client | { zones[] } | Surge zone changes near driver |

### Admin Client Events

| Event | Direction | Payload | Description |
|-------|-----------|---------|-------------|
| subscribe_live_feed | Client->Server | { service_area_id? } | Subscribe to live fleet updates |
| driver_fleet_update | Server->Client | { drivers: [{id, lat, lng, status}] } | All driver positions (every 3s) |
| new_trip_created | Server->Client | { trip summary } | New ride request in real-time |
| trip_metrics_update | Server->Client | { active_trips, online_drivers, ... } | Dashboard KPI updates (30s) |
| sos_alert | Server->Client | { trip_id, user_id, lat, lng, type } | Emergency SOS - high priority alert |

---

## Appendix E: Environment Variables

| Variable | Service(s) | Description | Example |
|----------|------------|-------------|---------|
| NODE_ENV | All | Runtime environment | development \| production |
| PORT | Each service | HTTP listening port | 3001-3010 |
| DATABASE_URL | Auth, User, Ride, Driver, Payment, Admin | PostgreSQL connection string | postgresql://user:pass@host:5432/db |
| MONGODB_URI | Notification, Chat, Analytics, Safety | MongoDB connection string | mongodb://host:27017/db |
| REDIS_URL | All services | Redis connection string | redis://:password@redis:6379 |
| KAFKA_BROKERS | All services | Kafka broker list | kafka1:9092,kafka2:9092 |
| KAFKA_GROUP_ID | All consumers | Consumer group ID | notification-service-consumer-group |
| JWT_SECRET | Auth Service | Secret key for signing access tokens | - |
| JWT_REFRESH_SECRET | Auth Service | Secret key for signing refresh tokens | - |
| TWILIO_ACCOUNT_SID | Auth, Notification | Twilio account identifier | ACxxxxxxx |
| TWILIO_AUTH_TOKEN | Auth, Notification | Twilio API auth token | - |
| TWILIO_VERIFY_SID | Auth Service | Twilio Verify service SID | - |
| STRIPE_SECRET_KEY | Payment Service | Stripe secret API key | sk_live_xxx |
| STRIPE_WEBHOOK_SECRET | Payment Service | Stripe webhook signature secret | - |
| ORS_API_KEY | Map Service | OpenRouteService API key | ors-xxxxxxx |
| NOMINATIM_BASE_URL | Map Service | Self-hosted or public Nominatim URL | http://nominatim:8080 |
| MINIO_ENDPOINT | User, Driver, Safety | MinIO / S3 endpoint URL | http://minio:9000 |
| MINIO_ACCESS_KEY | User, Driver, Safety | MinIO access key | ridex |
| MINIO_SECRET_KEY | User, Driver, Safety | MinIO secret key | - |
| FCM_SERVER_KEY | Notification Service | Firebase Cloud Messaging server key | - |
| SENDGRID_API_KEY | Notification Service | SendGrid API key for email | - |
| INFLUXDB_URL | Location, Analytics | InfluxDB connection URL | - |
| INFLUXDB_TOKEN | Location, Analytics | InfluxDB authentication token | - |
| INFLUXDB_ORG | Location, Analytics | InfluxDB organisation name | - |
| INFLUXDB_BUCKET | Location, Analytics | InfluxDB bucket name | - |
| SENTRY_DSN | All | Error tracking DSN | - |
| CORS_ORIGINS | API Gateway | Allowed CORS origins | https://admin.ridex.dz |
| LOG_LEVEL | All | Pino log level | info \| debug \| warn |

---

**END OF REQUIREMENTS DOCUMENT**