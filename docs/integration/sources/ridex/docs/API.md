# RideX Platform API Documentation

**Version:** 1.0
**Base URL:** `http://localhost:9000` (development)
**Authentication:** JWT Bearer Token

---

## Table of Contents

1. [Authentication](#authentication)
2. [Rides](#rides)
3. [Drivers](#drivers)
4. [Payments](#payments)
5. [Users](#users)
6. [Locations](#locations)
7. [Chat](#chat)
8. [Notifications](#notifications)
9. [Admin](#admin)

---

## Authentication

All authenticated endpoints require a JWT token in the Authorization header:

```
Authorization: Bearer <jwt_token>
```

### Send OTP

```http
POST /api/auth/send-otp
Content-Type: application/json

{
  "phoneNumber": "+1234567890",
  "role": "RIDER" | "DRIVER"
}
```

**Response:**
```json
{
  "success": true,
  "message": "OTP sent successfully"
}
```

### Verify OTP

```http
POST /api/auth/verify-otp
Content-Type: application/json

{
  "phoneNumber": "+1234567890",
  "otp": "123456",
  "role": "RIDER" | "DRIVER"
}
```

**Response:**
```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": "uuid",
    "phoneNumber": "+1234567890",
    "role": "RIDER",
    "name": "John Doe"
  }
}
```

### Refresh Token

```http
POST /api/auth/refresh
Content-Type: application/json

{
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

**Response:**
```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

### Apple OAuth

```http
POST /api/auth/oauth/apple
Content-Type: application/json

{
  "identityToken": "apple_identity_token",
  "role": "RIDER" | "DRIVER"
}
```

---

## Rides

### Request Ride

```http
POST /api/rides/request
Authorization: Bearer <token>
Content-Type: application/json

{
  "pickupLocation": {
    "latitude": 37.7749,
    "longitude": -122.4194,
    "address": "123 Main St, San Francisco, CA"
  },
  "dropoffLocation": {
    "latitude": 37.8044,
    "longitude": -122.2712,
    "address": "456 Oak Ave, Oakland, CA"
  },
  "vehicleType": "SEDAN" | "SUV" | "PREMIUM",
  "paymentMethodId": "pm_xxx",
  "scheduledTime": "2026-03-30T10:00:00Z" // optional
}
```

**Response:**
```json
{
  "id": "ride_uuid",
  "status": "REQUESTED",
  "estimatedFare": {
    "base": 5.00,
    "perKm": 2.50,
    "perMin": 0.50,
    "distance": 10.5,
    "duration": 15,
    "surge": 1.2,
    "total": 25.80
  },
  "estimatedArrival": "2026-03-29T12:15:00Z"
}
```

### Get Ride Details

```http
GET /api/rides/:rideId
Authorization: Bearer <token>
```

**Response:**
```json
{
  "id": "ride_uuid",
  "status": "MATCHED",
  "rider": {
    "id": "user_uuid",
    "name": "John Doe",
    "phoneNumber": "+1234567890",
    "rating": 4.8
  },
  "driver": {
    "id": "driver_uuid",
    "name": "Jane Smith",
    "phoneNumber": "+0987654321",
    "rating": 4.9,
    "vehicle": {
      "make": "Toyota",
      "model": "Camry",
      "year": 2022,
      "color": "Black",
      "licensePlate": "ABC123"
    }
  },
  "pickupLocation": { ... },
  "dropoffLocation": { ... },
  "fare": { ... },
  "createdAt": "2026-03-29T12:00:00Z",
  "matchedAt": "2026-03-29T12:01:00Z"
}
```

### Cancel Ride

```http
POST /api/rides/:rideId/cancel
Authorization: Bearer <token>
Content-Type: application/json

{
  "reason": "Changed plans" | "Wrong pickup" | "Driver too far" | "Other"
}
```

**Response:**
```json
{
  "success": true,
  "cancellationFee": 5.00,
  "refundAmount": 0.00
}
```

### Rate Ride

```http
POST /api/rides/:rideId/rate
Authorization: Bearer <token>
Content-Type: application/json

{
  "rating": 5,
  "comment": "Great ride!",
  "tags": ["Clean", "Friendly", "On Time"]
}
```

### Get Ride History

```http
GET /api/rides/history?page=1&limit=20&status=COMPLETED
Authorization: Bearer <token>
```

**Response:**
```json
{
  "rides": [
    {
      "id": "ride_uuid",
      "status": "COMPLETED",
      "pickupAddress": "123 Main St",
      "dropoffAddress": "456 Oak Ave",
      "fare": 25.80,
      "distance": 10.5,
      "duration": 15,
      "completedAt": "2026-03-29T12:30:00Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 45,
    "pages": 3
  }
}
```

---

## Drivers

### Accept Ride

```http
POST /api/rides/:rideId/accept
Authorization: Bearer <token>
```

**Response:**
```json
{
  "success": true,
  "ride": { ... }
}
```

### Decline Ride

```http
POST /api/rides/:rideId/decline
Authorization: Bearer <token>
Content-Type: application/json

{
  "reason": "Too far" | "Break time" | "Other"
}
```

### Arrive at Pickup

```http
POST /api/rides/:rideId/arrive
Authorization: Bearer <token>
```

### Start Trip

```http
POST /api/rides/:rideId/start
Authorization: Bearer <token>
```

### Complete Trip

```http
POST /api/rides/:rideId/complete
Authorization: Bearer <token>
Content-Type: application/json

{
  "endLocation": {
    "latitude": 37.8044,
    "longitude": -122.2712
  },
  "odometerReading": 12345.6 // optional
}
```

### Update Online Status

```http
POST /api/drivers/status
Authorization: Bearer <token>
Content-Type: application/json

{
  "isOnline": true
}
```

### Get Earnings

```http
GET /api/drivers/earnings?startDate=2026-03-01&endDate=2026-03-31
Authorization: Bearer <token>
```

**Response:**
```json
{
  "totalEarnings": 1250.00,
  "totalTrips": 45,
  "averagePerTrip": 27.78,
  "breakdown": {
    "fares": 1100.00,
    "tips": 150.00,
    "bonuses": 0.00
  },
  "daily": [
    {
      "date": "2026-03-29",
      "earnings": 125.00,
      "trips": 5
    }
  ]
}
```

### Upload Document

```http
POST /api/drivers/documents
Authorization: Bearer <token>
Content-Type: multipart/form-data

{
  "type": "LICENSE" | "INSURANCE" | "VEHICLE_REGISTRATION",
  "file": <binary>,
  "expiryDate": "2027-03-29"
}
```

---

## Payments

### Add Payment Method

```http
POST /api/payments/methods
Authorization: Bearer <token>
Content-Type: application/json

{
  "stripePaymentMethodId": "pm_xxx"
}
```

**Response:**
```json
{
  "id": "payment_method_uuid",
  "type": "card",
  "card": {
    "brand": "visa",
    "last4": "4242",
    "expMonth": 12,
    "expYear": 2027
  },
  "isDefault": true
}
```

### List Payment Methods

```http
GET /api/payments/methods
Authorization: Bearer <token>
```

### Remove Payment Method

```http
DELETE /api/payments/methods/:methodId
Authorization: Bearer <token>
```

### Get Wallet Balance

```http
GET /api/payments/wallet
Authorization: Bearer <token>
```

**Response:**
```json
{
  "balance": 50.00,
  "currency": "USD"
}
```

### Top Up Wallet

```http
POST /api/payments/wallet/topup
Authorization: Bearer <token>
Content-Type: application/json

{
  "amount": 50.00,
  "paymentMethodId": "pm_xxx"
}
```

### Get Transaction History

```http
GET /api/payments/transactions?page=1&limit=20
Authorization: Bearer <token>
```

**Response:**
```json
{
  "transactions": [
    {
      "id": "txn_uuid",
      "type": "RIDE_PAYMENT" | "WALLET_TOPUP" | "REFUND",
      "amount": 25.80,
      "status": "COMPLETED",
      "description": "Ride payment",
      "createdAt": "2026-03-29T12:30:00Z"
    }
  ],
  "pagination": { ... }
}
```

---

## Users

### Get Profile

```http
GET /api/users/profile
Authorization: Bearer <token>
```

**Response:**
```json
{
  "id": "user_uuid",
  "phoneNumber": "+1234567890",
  "name": "John Doe",
  "email": "john@example.com",
  "role": "RIDER",
  "rating": 4.8,
  "totalRides": 45,
  "createdAt": "2026-01-01T00:00:00Z"
}
```

### Update Profile

```http
PUT /api/users/profile
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "John Doe",
  "email": "john@example.com",
  "avatar": "https://..."
}
```

### Add Saved Place

```http
POST /api/users/saved-places
Authorization: Bearer <token>
Content-Type: application/json

{
  "label": "Home" | "Work" | "Custom",
  "address": "123 Main St, San Francisco, CA",
  "latitude": 37.7749,
  "longitude": -122.4194
}
```

### Get Saved Places

```http
GET /api/users/saved-places
Authorization: Bearer <token>
```

### Add Emergency Contact

```http
POST /api/users/emergency-contacts
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "Jane Doe",
  "phoneNumber": "+1234567890",
  "relationship": "Spouse" | "Parent" | "Friend" | "Other"
}
```

### Update Settings

```http
PUT /api/users/settings
Authorization: Bearer <token>
Content-Type: application/json

{
  "notifications": {
    "push": true,
    "sms": false,
    "email": true
  },
  "language": "en",
  "currency": "USD"
}
```

### Export Data (GDPR)

```http
POST /api/users/export-data
Authorization: Bearer <token>
```

**Response:**
```json
{
  "exportId": "export_uuid",
  "status": "PROCESSING",
  "estimatedCompletion": "2026-03-29T13:00:00Z"
}
```

---

## Locations

### Update Driver Location

```http
POST /api/locations/driver
Authorization: Bearer <token>
Content-Type: application/json

{
  "latitude": 37.7749,
  "longitude": -122.4194,
  "heading": 90,
  "speed": 25.5
}
```

### Get Nearby Drivers

```http
GET /api/locations/nearby?lat=37.7749&lng=-122.4194&radius=5000
Authorization: Bearer <token>
```

**Response:**
```json
{
  "drivers": [
    {
      "id": "driver_uuid",
      "location": {
        "latitude": 37.7750,
        "longitude": -122.4195
      },
      "distance": 150,
      "heading": 90,
      "eta": 3
    }
  ]
}
```

### Calculate Distance Matrix

```http
POST /api/locations/distance-matrix
Authorization: Bearer <token>
Content-Type: application/json

{
  "origins": [
    { "latitude": 37.7749, "longitude": -122.4194 }
  ],
  "destinations": [
    { "latitude": 37.8044, "longitude": -122.2712 }
  ]
}
```

**Response:**
```json
{
  "rows": [
    {
      "elements": [
        {
          "distance": 10500,
          "duration": 900,
          "status": "OK"
        }
      ]
    }
  ]
}
```

### Get ETA

```http
GET /api/locations/eta?fromLat=37.7749&fromLng=-122.4194&toLat=37.8044&toLng=-122.2712
Authorization: Bearer <token>
```

**Response:**
```json
{
  "distance": 10500,
  "duration": 900,
  "eta": "2026-03-29T12:15:00Z"
}
```

---

## Chat

### WebSocket Connection

```javascript
import io from 'socket.io-client';

const socket = io('http://localhost:3009', {
  auth: {
    token: 'jwt_token'
  }
});

// Join ride chat room
socket.emit('JOIN_ROOM', { rideId: 'ride_uuid' });

// Send message
socket.emit('SEND_MESSAGE', {
  rideId: 'ride_uuid',
  message: 'Hello!'
});

// Receive messages
socket.on('NEW_MESSAGE', (data) => {
  console.log(data);
});

// Typing indicator
socket.emit('TYPING_START', { rideId: 'ride_uuid' });
socket.emit('TYPING_STOP', { rideId: 'ride_uuid' });

socket.on('USER_TYPING', (data) => {
  console.log(`${data.userName} is typing...`);
});
```

### Get Message History (REST)

```http
GET /api/chat/rides/:rideId/messages?page=1&limit=50
Authorization: Bearer <token>
```

**Response:**
```json
{
  "messages": [
    {
      "id": "msg_uuid",
      "senderId": "user_uuid",
      "senderName": "John Doe",
      "message": "Hello!",
      "timestamp": "2026-03-29T12:05:00Z",
      "read": true
    }
  ],
  "pagination": { ... }
}
```

### Mark Messages as Read

```http
POST /api/chat/rides/:rideId/read
Authorization: Bearer <token>
Content-Type: application/json

{
  "messageIds": ["msg_uuid1", "msg_uuid2"]
}
```

---

## Notifications

### Get Notification Preferences

```http
GET /api/notifications/preferences
Authorization: Bearer <token>
```

**Response:**
```json
{
  "push": true,
  "sms": false,
  "email": true,
  "categories": {
    "rideUpdates": true,
    "promotions": false,
    "safety": true
  }
}
```

### Update Notification Preferences

```http
PUT /api/notifications/preferences
Authorization: Bearer <token>
Content-Type: application/json

{
  "push": true,
  "sms": false,
  "email": true,
  "categories": {
    "rideUpdates": true,
    "promotions": false,
    "safety": true
  }
}
```

---

## Admin

### Get Dashboard Stats

```http
GET /api/admin/dashboard
Authorization: Bearer <admin_token>
```

**Response:**
```json
{
  "activeRides": 45,
  "activeDrivers": 120,
  "activeRiders": 200,
  "todayRevenue": 5000.00,
  "todayTrips": 150,
  "averageFare": 33.33
}
```

### Approve Driver KYC

```http
POST /api/admin/drivers/:driverId/kyc/approve
Authorization: Bearer <admin_token>
Content-Type: application/json

{
  "notes": "All documents verified"
}
```

### Reject Driver KYC

```http
POST /api/admin/drivers/:driverId/kyc/reject
Authorization: Bearer <admin_token>
Content-Type: application/json

{
  "reason": "Invalid license",
  "notes": "License expired"
}
```

### Suspend User

```http
POST /api/admin/users/:userId/suspend
Authorization: Bearer <admin_token>
Content-Type: application/json

{
  "reason": "Policy violation",
  "duration": 7 // days, null for permanent
}
```

### Get Live Rides

```http
GET /api/admin/rides/live
Authorization: Bearer <admin_token>
```

**Response:**
```json
{
  "rides": [
    {
      "id": "ride_uuid",
      "status": "IN_PROGRESS",
      "rider": { ... },
      "driver": { ... },
      "currentLocation": {
        "latitude": 37.7749,
        "longitude": -122.4194
      },
      "eta": "2026-03-29T12:30:00Z"
    }
  ]
}
```

### Create Surge Zone

```http
POST /api/admin/surge/zones
Authorization: Bearer <admin_token>
Content-Type: application/json

{
  "name": "Downtown SF",
  "multiplier": 1.5,
  "polygon": {
    "type": "Polygon",
    "coordinates": [
      [
        [-122.4194, 37.7749],
        [-122.4094, 37.7749],
        [-122.4094, 37.7849],
        [-122.4194, 37.7849],
        [-122.4194, 37.7749]
      ]
    ]
  },
  "startTime": "2026-03-29T17:00:00Z",
  "endTime": "2026-03-29T20:00:00Z"
}
```

---

## Error Responses

All endpoints return errors in this format:

```json
{
  "error": {
    "code": "INVALID_REQUEST",
    "message": "Phone number is required",
    "details": {
      "field": "phoneNumber"
    }
  }
}
```

### Common Error Codes

- `UNAUTHORIZED` (401) - Invalid or missing JWT token
- `FORBIDDEN` (403) - Insufficient permissions
- `NOT_FOUND` (404) - Resource not found
- `INVALID_REQUEST` (400) - Validation error
- `RATE_LIMIT_EXCEEDED` (429) - Too many requests
- `INTERNAL_ERROR` (500) - Server error

---

## Rate Limits

- **Default:** 100 requests per minute per user
- **Auth endpoints:** 10 requests per minute per IP
- **Location updates:** 1 request per second per driver

---

## Webhooks

### Stripe Webhook

```http
POST /api/payments/webhook
Content-Type: application/json
Stripe-Signature: <signature>

{
  "type": "payment_intent.succeeded",
  "data": { ... }
}
```

---

**API Version:** 1.0
**Last Updated:** 2026-03-29
