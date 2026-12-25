# Backend API Contracts - Complete JSON Schemas

## Authentication Service

### Request OTP
```json
POST /api/v1/auth/request-otp
{
  "phoneNumber": "+14155552671",
  "countryCode": "US"
}
→ 200 OK
{
  "requestId": "req_abc123",
  "expiresAt": 300,
  "smsSent": true
}
→ 429 Too Many Requests
{
  "error": "rate_limit_exceeded",
  "retryAfter": 60
}
```

### Verify OTP
```json
POST /api/v1/auth/verify-otp
{
  "requestId": "req_abc123",
  "otp": "123456"
}
→ 200 OK
{
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "refreshToken": "refresh_abc...",
  "user": {
    "id": "u_123",
    "phoneNumber": "+14155552671",
    "isNewUser": true
  }
}
→ 400 Bad Request
{
  "error": "invalid_otp",
  "attemptsRemaining": 3
}
```

## Rider Service

### Home Config (Server-Driven UI)
```json
GET /api/v1/rider/home-config?lat=40.7128&lng=-74.0060
{
  "featureFlags": {
    "sharedRidesEnabled": false,
    "surgeBannerEnabled": true
  },
  "vehicleTypes": [
    {
      "id": "uber-x",
      "name": "UberX",
      "etaMinutes": 3,
      "baseFare": 12.50,
      "surgeMultiplier": 1.0,
      "iconUrl": "https://cdn.uber.com/vehicle-x.png",
      "action": {"type": "select_vehicle", "params": {"vehicleId": "uber-x"}}
    }
  ],
  "actionCards": [
    {
      "type": "safety_banner",
      "priority": 1,
      "data": {"title": "Ride with confidence", "subtitle": "Verify your driver"}
    },
    {
      "type": "promo_banner",
      "priority": 2,
      "data": {"code": "SAVE20", "discount": "20% off", "expiry": "2025-11-25T23:59:59Z"}
    }
  ]
}
```

### Nearby Vehicles (WebSocket)
```json
WebSocket: ws://localhost:8080/rider/vehicles?userId=u_123
→ {"type": "vehicle_update", "vehicles": [
  {
    "id": "v_1",
    "lat": 40.7130,
    "lng": -74.0055,
    "heading": 180,
    "type": "uber-x"
  }
]}
→ {"type": "surge_update", "zones": [
  {"polygon": [[40.7128, -74.0060], ...], "multiplier": 1.75, "expiresAt": "..."}
]}
```

### Request Ride
```json
POST /api/v1/rides/request
{
  "pickup": {"lat": 40.7128, "lng": -74.0060, "address": "123 Main St"},
  "destination": {"lat": 40.7580, "lng": -73.9855, "address": "Times Square"},
  "vehicleType": "uber-x"
}
→ 200 OK
{
  "rideId": "r_456",
  "status": "searching",
  "eta": 180
}
```

## Driver Service

### Driver Status Update
```json
POST /api/v1/drivers/d_123/status
{
  "status": "online",
  "lat": 40.7128,
  "lng": -74.0060
}
→ 200 OK
{
  "status": "confirmed",
  "queuePosition": 1
}
```

### Trip Request (WebSocket)
```json
WebSocket: driver.d_123.requests
→ {
  "requestId": "req_456",
  "rideId": "r_789",
  "rider": {"name": "Alice", "rating": 4.8, "photoUrl": "..."},
  "pickup": {"lat": 40.7128, "lng": -74.0060, "address": "123 Main St"},
  "destination": {"lat": 40.7580, "lng": -73.9855, "address": "Times Square"},
  "fareEstimate": 18.50,
  "surgeMultiplier": 1.5,
  "expiresAt": "2025-11-24T14:30:30Z"
}
```

### Driver Response
```json
POST /api/v1/rides/r_789/driver-response
{
  "status": "accepted" // or "declined"
}
→ 200 OK
{
  "status": "accepted",
  "nextScreen": "navigation",
  "navigationToken": "nav_abc123"
}
→ 409 Conflict
{
  "error": "ride_already_accepted",
  "message": "Another driver accepted this ride."
}
```

## Admin Service

### Driver Verification Queue
```json
GET /api/v1/admin/drivers?status=pending&limit=50
→ [
  {
    "driverId": "d_999",
    "name": "Alice",
    "submittedAt": "2025-11-24T10:00:00Z",
    "documents": [
      {"type": "license", "status": "pending", "url": "..."},
      {"type": "insurance", "status": "pending", "url": "..."}
    ]
  }
]
```

### Verify Driver
```json
POST /api/v1/admin/drivers/d_999/verify
{
  "status": "approved",
  "notes": "Background check cleared"
}
→ 200 OK
{
  "driverId": "d_999",
  "status": "approved",
  "verifiedAt": "2025-11-24T10:15:00Z"
}
```

### Dynamic Pricing Zones
```json
GET /api/v1/admin/pricing/zones
→ [
  {
    "zoneId": "z_1",
    "name": "Downtown",
    "polygon": [[40.7128, -74.0060], [40.7130, -74.0055], ...],
    "multiplier": 1.5,
    "isActive": true
  }
]
```

## Payment Service

### Payment Methods
```json
GET /api/v1/payment/methods
→ [
  {
    "id": "pm_123",
    "type": "card",
    "brand": "visa",
    "last4": "4242",
    "isDefault": true
  }
]
```

### Process Payment
```json
POST /api/v1/payment/charge
{
  "rideId": "r_456",
  "amount": 15.75,
  "currency": "USD",
  "paymentMethodId": "pm_123"
}
→ 200 OK
{
  "chargeId": "ch_abc123",
  "status": "succeeded",
  "receiptUrl": "https://..."
}
```

## Key Contract Principles

1. **Server-Driven UI**: Backend sends component configs, not just data
2. **Real-Time Updates**: WebSocket for live vehicle positions, surge, trip status
3. **Error Handling**: Consistent error codes across all services
4. **Pagination**: All lists support `limit` and `offset` parameters
5. **Idempotency**: All POST endpoints support `Idempotency-Key` header

## Next Steps

- [ ] Implement Node.js microservices for each contract
- [ ] Create Flutter repository layer for each API
- [ ] Set up WebSocket connections with reconnection logic
- [ ] Implement error handling and retry logic