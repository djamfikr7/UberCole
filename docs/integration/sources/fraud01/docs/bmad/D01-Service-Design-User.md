# D01 - Service Design: User Service

**BMAD Layer**: Design (D)
**Document Version**: 1.0
**Last Updated**: 2026-03-19
**Status**: ✅ Ready
**Owner**: Backend Development Team

---

## Document Purpose

This document provides detailed technical design for the User Service, including API specifications, database schema, business logic, and implementation guidelines.

---

## 1. Service Overview

### 1.1 Responsibility

The User Service manages all rider-related functionality:
- User registration and authentication
- Profile management
- Address management
- User preferences and settings
- Session management

### 1.2 Technology Stack

- **Language**: Go 1.21+
- **Framework**: Gin (HTTP), gRPC-Go
- **Database**: PostgreSQL 16
- **Cache**: Redis 7
- **Authentication**: JWT (RS256)
- **Testing**: Testify, Gomock

### 1.3 Service Boundaries

**Owns**:
- User accounts and authentication
- User profiles and personal information
- User addresses
- User preferences

**Does NOT Own**:
- Payment methods (Payment Service)
- Trip history (Trip Service)
- Ratings (Rating Service)

---

## 2. Database Schema

### 2.1 Users Table

```sql
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone_number VARCHAR(20) NOT NULL UNIQUE,
    phone_country_code VARCHAR(5) NOT NULL,
    email VARCHAR(255) UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    profile_picture_url TEXT,
    date_of_birth DATE,
    gender VARCHAR(20),
    status VARCHAR(20) NOT NULL DEFAULT 'active',
    email_verified BOOLEAN DEFAULT FALSE,
    phone_verified BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    last_login_at TIMESTAMP,
    deleted_at TIMESTAMP,

    CONSTRAINT users_status_check CHECK (status IN ('active', 'suspended', 'deleted')),
    CONSTRAINT users_gender_check CHECK (gender IN ('male', 'female', 'other', 'prefer_not_to_say'))
);

CREATE INDEX idx_users_phone ON users(phone_number) WHERE deleted_at IS NULL;
CREATE INDEX idx_users_email ON users(email) WHERE deleted_at IS NULL AND email IS NOT NULL;
CREATE INDEX idx_users_status ON users(status) WHERE deleted_at IS NULL;
CREATE INDEX idx_users_created_at ON users(created_at DESC);
```

### 2.2 User Addresses Table

```sql
CREATE TABLE user_addresses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    address_type VARCHAR(20) NOT NULL,
    label VARCHAR(100),
    address_line TEXT NOT NULL,
    city VARCHAR(100) NOT NULL,
    state VARCHAR(100),
    country VARCHAR(100) NOT NULL,
    postal_code VARCHAR(20),
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    is_default BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),

    CONSTRAINT user_addresses_type_check CHECK (address_type IN ('home', 'work', 'other'))
);

CREATE INDEX idx_user_addresses_user_id ON user_addresses(user_id);
CREATE INDEX idx_user_addresses_location ON user_addresses USING GIST(
    ll_to_earth(latitude, longitude)
) WHERE latitude IS NOT NULL AND longitude IS NOT NULL;
CREATE UNIQUE INDEX idx_user_addresses_default ON user_addresses(user_id)
    WHERE is_default = TRUE;
```

### 2.3 User Preferences Table

```sql
CREATE TABLE user_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    language_code VARCHAR(10) NOT NULL DEFAULT 'en',
    currency_code VARCHAR(3) NOT NULL DEFAULT 'USD',
    notifications_enabled BOOLEAN DEFAULT TRUE,
    sms_enabled BOOLEAN DEFAULT TRUE,
    email_enabled BOOLEAN DEFAULT TRUE,
    push_enabled BOOLEAN DEFAULT TRUE,
    marketing_consent BOOLEAN DEFAULT FALSE,
    location_sharing_enabled BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_user_preferences_user_id ON user_preferences(user_id);
```

### 2.4 User Sessions Table

```sql
CREATE TABLE user_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    refresh_token_hash VARCHAR(255) NOT NULL UNIQUE,
    device_id VARCHAR(255),
    device_type VARCHAR(50),
    device_name VARCHAR(255),
    ip_address INET,
    user_agent TEXT,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    last_used_at TIMESTAMP NOT NULL DEFAULT NOW(),
    revoked_at TIMESTAMP
);

CREATE INDEX idx_user_sessions_user_id ON user_sessions(user_id);
CREATE INDEX idx_user_sessions_token ON user_sessions(refresh_token_hash)
    WHERE revoked_at IS NULL;
CREATE INDEX idx_user_sessions_expires ON user_sessions(expires_at)
    WHERE revoked_at IS NULL;
```

### 2.5 Verification Codes Table

```sql
CREATE TABLE verification_codes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone_number VARCHAR(20) NOT NULL,
    code VARCHAR(6) NOT NULL,
    purpose VARCHAR(50) NOT NULL,
    attempts INTEGER DEFAULT 0,
    verified BOOLEAN DEFAULT FALSE,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    verified_at TIMESTAMP,

    CONSTRAINT verification_codes_purpose_check CHECK (
        purpose IN ('registration', 'login', 'password_reset', 'phone_verification')
    )
);

CREATE INDEX idx_verification_codes_phone ON verification_codes(phone_number, purpose)
    WHERE verified = FALSE AND expires_at > NOW();
```

---

## 3. API Specifications

### 3.1 REST API Endpoints

#### POST /api/v1/auth/register

**Description**: Register a new user account

**Request Body**:
```json
{
  "phone_number": "+14155552671",
  "phone_country_code": "+1",
  "password": "SecurePass123!",
  "full_name": "John Doe",
  "email": "john.doe@example.com",
  "referral_code": "ABC123"
}
```

**Response** (201 Created):
```json
{
  "user_id": "550e8400-e29b-41d4-a716-446655440000",
  "phone_number": "+14155552671",
  "full_name": "John Doe",
  "verification_required": true,
  "message": "Verification code sent to your phone"
}
```

**Validation Rules**:
- Phone number: Valid international format
- Password: Min 8 chars, 1 uppercase, 1 lowercase, 1 number
- Full name: 2-255 characters
- Email: Valid email format (optional)

**Business Logic**:
1. Validate input data
2. Check if phone number already exists
3. Hash password using bcrypt (cost 12)
4. Create user record (status: pending verification)
5. Generate 6-digit verification code
6. Store code in Redis (5-minute TTL)
7. Send SMS via Notification Service
8. Return user_id and success message

---

#### POST /api/v1/auth/verify-phone

**Description**: Verify phone number with code

**Request Body**:
```json
{
  "phone_number": "+14155552671",
  "code": "123456"
}
```

**Response** (200 OK):
```json
{
  "verified": true,
  "access_token": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refresh_token": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...",
  "expires_in": 900,
  "token_type": "Bearer"
}
```

**Business Logic**:
1. Retrieve code from Redis
2. Validate code matches and not expired
3. Increment attempt counter (max 3 attempts)
4. Mark user as verified
5. Generate JWT access token (15-min expiry)
6. Generate refresh token (30-day expiry)
7. Store refresh token hash in database
8. Return tokens

---

#### POST /api/v1/auth/login

**Description**: Login with phone and password

**Request Body**:
```json
{
  "phone_number": "+14155552671",
  "password": "SecurePass123!",
  "device_id": "device-uuid-123",
  "device_type": "ios",
  "device_name": "iPhone 14 Pro"
}
```

**Response** (200 OK):
```json
{
  "user_id": "550e8400-e29b-41d4-a716-446655440000",
  "access_token": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refresh_token": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...",
  "expires_in": 900,
  "token_type": "Bearer",
  "user": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "phone_number": "+14155552671",
    "full_name": "John Doe",
    "email": "john.doe@example.com",
    "profile_picture_url": "https://cdn.example.com/profiles/user123.jpg"
  }
}
```

**Business Logic**:
1. Find user by phone number
2. Verify password using bcrypt
3. Check account status (not suspended/deleted)
4. Increment failed login counter on failure (lock after 5 attempts)
5. Generate access and refresh tokens
6. Create session record
7. Update last_login_at
8. Return tokens and user profile

---

#### POST /api/v1/auth/refresh

**Description**: Refresh access token using refresh token

**Request Body**:
```json
{
  "refresh_token": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

**Response** (200 OK):
```json
{
  "access_token": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...",
  "expires_in": 900,
  "token_type": "Bearer"
}
```

**Business Logic**:
1. Validate refresh token signature
2. Check token not expired
3. Find session by token hash
4. Verify session not revoked
5. Generate new access token
6. Update session last_used_at
7. Return new access token

---

#### POST /api/v1/auth/logout

**Description**: Logout and revoke refresh token

**Headers**: `Authorization: Bearer <access_token>`

**Request Body**:
```json
{
  "refresh_token": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

**Response** (200 OK):
```json
{
  "message": "Logged out successfully"
}
```

**Business Logic**:
1. Validate access token
2. Find session by refresh token
3. Mark session as revoked
4. Add access token to Redis blacklist (until expiry)
5. Return success message

---

#### GET /api/v1/users/me

**Description**: Get current user profile

**Headers**: `Authorization: Bearer <access_token>`

**Response** (200 OK):
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "phone_number": "+14155552671",
  "email": "john.doe@example.com",
  "full_name": "John Doe",
  "profile_picture_url": "https://cdn.example.com/profiles/user123.jpg",
  "date_of_birth": "1990-05-15",
  "gender": "male",
  "status": "active",
  "created_at": "2026-01-15T10:30:00Z",
  "preferences": {
    "language_code": "en",
    "currency_code": "USD",
    "notifications_enabled": true
  }
}
```

---

#### PUT /api/v1/users/me

**Description**: Update user profile

**Headers**: `Authorization: Bearer <access_token>`

**Request Body**:
```json
{
  "full_name": "John Michael Doe",
  "email": "john.m.doe@example.com",
  "date_of_birth": "1990-05-15",
  "gender": "male"
}
```

**Response** (200 OK):
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "full_name": "John Michael Doe",
  "email": "john.m.doe@example.com",
  "updated_at": "2026-03-19T20:30:00Z"
}
```

**Business Logic**:
1. Validate access token
2. Validate input data
3. Check email uniqueness (if changed)
4. Update user record
5. Invalidate cache
6. Return updated profile

---

#### POST /api/v1/users/me/profile-picture

**Description**: Upload profile picture

**Headers**:
- `Authorization: Bearer <access_token>`
- `Content-Type: multipart/form-data`

**Request Body**: Form data with `file` field

**Response** (200 OK):
```json
{
  "profile_picture_url": "https://cdn.example.com/profiles/user123.jpg",
  "thumbnail_url": "https://cdn.example.com/profiles/user123_thumb.jpg"
}
```

**Business Logic**:
1. Validate file type (JPEG, PNG)
2. Validate file size (max 5MB)
3. Generate unique filename
4. Upload to S3/CloudStorage
5. Generate thumbnail (200x200)
6. Update user record
7. Delete old profile picture
8. Return URLs

---

#### GET /api/v1/users/me/addresses

**Description**: Get user addresses

**Headers**: `Authorization: Bearer <access_token>`

**Response** (200 OK):
```json
{
  "addresses": [
    {
      "id": "addr-uuid-1",
      "address_type": "home",
      "label": "Home",
      "address_line": "123 Main St, Apt 4B",
      "city": "San Francisco",
      "state": "CA",
      "country": "USA",
      "postal_code": "94102",
      "latitude": 37.7749,
      "longitude": -122.4194,
      "is_default": true
    }
  ]
}
```

---

#### POST /api/v1/users/me/addresses

**Description**: Add new address

**Headers**: `Authorization: Bearer <access_token>`

**Request Body**:
```json
{
  "address_type": "work",
  "label": "Office",
  "address_line": "456 Market St, Floor 10",
  "city": "San Francisco",
  "state": "CA",
  "country": "USA",
  "postal_code": "94103",
  "is_default": false
}
```

**Response** (201 Created):
```json
{
  "id": "addr-uuid-2",
  "address_type": "work",
  "label": "Office",
  "address_line": "456 Market St, Floor 10",
  "city": "San Francisco",
  "state": "CA",
  "country": "USA",
  "postal_code": "94103",
  "latitude": 37.7899,
  "longitude": -122.3988,
  "is_default": false,
  "created_at": "2026-03-19T20:35:00Z"
}
```

**Business Logic**:
1. Validate input data
2. Geocode address (call Map Service)
3. If is_default=true, unset other defaults
4. Create address record
5. Return created address

---

#### PUT /api/v1/users/me/addresses/:id

**Description**: Update address

**Headers**: `Authorization: Bearer <access_token>`

**Request Body**: Same as POST

**Response** (200 OK): Updated address object

---

#### DELETE /api/v1/users/me/addresses/:id

**Description**: Delete address

**Headers**: `Authorization: Bearer <access_token>`

**Response** (204 No Content)

---

#### GET /api/v1/users/me/preferences

**Description**: Get user preferences

**Headers**: `Authorization: Bearer <access_token>`

**Response** (200 OK):
```json
{
  "language_code": "en",
  "currency_code": "USD",
  "notifications_enabled": true,
  "sms_enabled": true,
  "email_enabled": true,
  "push_enabled": true,
  "marketing_consent": false,
  "location_sharing_enabled": true
}
```

---

#### PUT /api/v1/users/me/preferences

**Description**: Update user preferences

**Headers**: `Authorization: Bearer <access_token>`

**Request Body**:
```json
{
  "language_code": "es",
  "notifications_enabled": false,
  "marketing_consent": true
}
```

**Response** (200 OK): Updated preferences object

---

### 3.2 gRPC API

**Proto Definition** (`user_service.proto`):

```protobuf
syntax = "proto3";

package user.v1;

option go_package = "github.com/uber-clone/user-service/pkg/grpc/user/v1";

service UserService {
  rpc GetUser(GetUserRequest) returns (GetUserResponse);
  rpc GetUserByPhone(GetUserByPhoneRequest) returns (GetUserResponse);
  rpc ValidateUser(ValidateUserRequest) returns (ValidateUserResponse);
  rpc UpdateUserStatus(UpdateUserStatusRequest) returns (UpdateUserStatusResponse);
  rpc GetUserPreferences(GetUserPreferencesRequest) returns (GetUserPreferencesResponse);
}

message GetUserRequest {
  string user_id = 1;
}

message GetUserByPhoneRequest {
  string phone_number = 1;
}

message GetUserResponse {
  string id = 1;
  string phone_number = 2;
  string email = 3;
  string full_name = 4;
  string profile_picture_url = 5;
  string status = 6;
  string created_at = 7;
}

message ValidateUserRequest {
  string user_id = 1;
}

message ValidateUserResponse {
  bool valid = 1;
  string status = 2;
}

message UpdateUserStatusRequest {
  string user_id = 1;
  string status = 2;
  string reason = 3;
}

message UpdateUserStatusResponse {
  bool success = 1;
  string message = 2;
}

message GetUserPreferencesRequest {
  string user_id = 1;
}

message GetUserPreferencesResponse {
  string language_code = 1;
  string currency_code = 2;
  bool notifications_enabled = 3;
  bool sms_enabled = 4;
  bool email_enabled = 5;
  bool push_enabled = 6;
}
```

---

## 4. Business Logic

### 4.1 Password Policy

```go
type PasswordPolicy struct {
    MinLength      int
    RequireUpper   bool
    RequireLower   bool
    RequireNumber  bool
    RequireSpecial bool
}

func ValidatePassword(password string, policy PasswordPolicy) error {
    if len(password) < policy.MinLength {
        return errors.New("password too short")
    }

    if policy.RequireUpper && !regexp.MustCompile(`[A-Z]`).MatchString(password) {
        return errors.New("password must contain uppercase letter")
    }

    if policy.RequireLower && !regexp.MustCompile(`[a-z]`).MatchString(password) {
        return errors.New("password must contain lowercase letter")
    }

    if policy.RequireNumber && !regexp.MustCompile(`[0-9]`).MatchString(password) {
        return errors.New("password must contain number")
    }

    if policy.RequireSpecial && !regexp.MustCompile(`[!@#$%^&*]`).MatchString(password) {
        return errors.New("password must contain special character")
    }

    return nil
}
```

### 4.2 Phone Number Validation

```go
func ValidatePhoneNumber(phone string) (string, error) {
    // Parse using libphonenumber
    num, err := phonenumbers.Parse(phone, "")
    if err != nil {
        return "", errors.New("invalid phone number format")
    }

    if !phonenumbers.IsValidNumber(num) {
        return "", errors.New("invalid phone number")
    }

    // Format to E.164
    formatted := phonenumbers.Format(num, phonenumbers.E164)
    return formatted, nil
}
```

### 4.3 JWT Token Generation

```go
type TokenClaims struct {
    UserID    string `json:"user_id"`
    Phone     string `json:"phone"`
    Role      string `json:"role"`
    jwt.RegisteredClaims
}

func GenerateAccessToken(userID, phone string) (string, error) {
    claims := TokenClaims{
        UserID: userID,
        Phone:  phone,
        Role:   "rider",
        RegisteredClaims: jwt.RegisteredClaims{
            ExpiresAt: jwt.NewNumericDate(time.Now().Add(15 * time.Minute)),
            IssuedAt:  jwt.NewNumericDate(time.Now()),
            Issuer:    "user-service",
        },
    }

    token := jwt.NewWithClaims(jwt.SigningMethodRS256, claims)
    return token.SignedString(privateKey)
}

func GenerateRefreshToken(userID string) (string, error) {
    claims := jwt.RegisteredClaims{
        Subject:   userID,
        ExpiresAt: jwt.NewNumericDate(time.Now().Add(30 * 24 * time.Hour)),
        IssuedAt:  jwt.NewNumericDate(time.Now()),
        Issuer:    "user-service",
    }

    token := jwt.NewWithClaims(jwt.SigningMethodRS256, claims)
    return token.SignedString(privateKey)
}
```

### 4.4 Rate Limiting

```go
// Rate limit verification code requests
func CheckVerificationCodeRateLimit(phone string) error {
    key := fmt.Sprintf("verification:ratelimit:%s", phone)

    // Check minute limit (1 per minute)
    minuteKey := fmt.Sprintf("%s:minute", key)
    count, _ := redis.Get(ctx, minuteKey).Int()
    if count >= 1 {
        return errors.New("too many requests, try again in 1 minute")
    }

    // Check hour limit (5 per hour)
    hourKey := fmt.Sprintf("%s:hour", key)
    count, _ = redis.Get(ctx, hourKey).Int()
    if count >= 5 {
        return errors.New("too many requests, try again later")
    }

    // Increment counters
    redis.Incr(ctx, minuteKey)
    redis.Expire(ctx, minuteKey, 60*time.Second)
    redis.Incr(ctx, hourKey)
    redis.Expire(ctx, hourKey, 3600*time.Second)

    return nil
}
```

---

## 5. Caching Strategy

### 5.1 Cache Keys

```
user:profile:{user_id}           - User profile data (TTL: 1 hour)
user:preferences:{user_id}       - User preferences (TTL: 1 hour)
user:addresses:{user_id}         - User addresses (TTL: 30 minutes)
user:session:{token_hash}        - Session data (TTL: 30 days)
verification:code:{phone}        - Verification code (TTL: 5 minutes)
auth:blacklist:{token}           - Revoked tokens (TTL: token expiry)
```

### 5.2 Cache Invalidation

```go
func InvalidateUserCache(userID string) error {
    keys := []string{
        fmt.Sprintf("user:profile:%s", userID),
        fmt.Sprintf("user:preferences:%s", userID),
        fmt.Sprintf("user:addresses:%s", userID),
    }

    return redis.Del(ctx, keys...).Err()
}
```

---

## 6. Error Handling

### 6.1 Error Codes

```go
const (
    ErrCodeInvalidInput        = "USER_001"
    ErrCodeUserNotFound        = "USER_002"
    ErrCodeDuplicatePhone      = "USER_003"
    ErrCodeDuplicateEmail      = "USER_004"
    ErrCodeInvalidCredentials  = "USER_005"
    ErrCodeAccountLocked       = "USER_006"
    ErrCodeAccountSuspended    = "USER_007"
    ErrCodeInvalidToken        = "USER_008"
    ErrCodeTokenExpired        = "USER_009"
    ErrCodeVerificationFailed  = "USER_010"
    ErrCodeRateLimitExceeded   = "USER_011"
)
```

### 6.2 Error Response Format

```json
{
  "error": {
    "code": "USER_005",
    "message": "Invalid phone number or password",
    "details": {
      "field": "password",
      "reason": "incorrect"
    }
  }
}
```

---

## 7. Testing Strategy

### 7.1 Unit Tests

```go
func TestRegisterUser(t *testing.T) {
    tests := []struct {
        name    string
        input   RegisterRequest
        wantErr bool
        errCode string
    }{
        {
            name: "valid registration",
            input: RegisterRequest{
                PhoneNumber: "+14155552671",
                Password:    "SecurePass123!",
                FullName:    "John Doe",
            },
            wantErr: false,
        },
        {
            name: "duplicate phone",
            input: RegisterRequest{
                PhoneNumber: "+14155552671",
                Password:    "SecurePass123!",
                FullName:    "Jane Doe",
            },
            wantErr: true,
            errCode: ErrCodeDuplicatePhone,
        },
    }

    for _, tt := range tests {
        t.Run(tt.name, func(t *testing.T) {
            // Test implementation
        })
    }
}
```

### 7.2 Integration Tests

- Test database operations
- Test Redis caching
- Test external service calls (SMS, geocoding)

### 7.3 E2E Tests

- Complete registration flow
- Login and token refresh flow
- Profile update flow

---

## 8. Deployment Configuration

### 8.1 Environment Variables

```bash
# Database
DB_HOST=postgres.default.svc.cluster.local
DB_PORT=5432
DB_NAME=user_service
DB_USER=user_service
DB_PASSWORD=<secret>
DB_MAX_CONNECTIONS=100

# Redis
REDIS_HOST=redis.default.svc.cluster.local
REDIS_PORT=6379
REDIS_PASSWORD=<secret>

# JWT
JWT_PRIVATE_KEY_PATH=/secrets/jwt-private-key.pem
JWT_PUBLIC_KEY_PATH=/secrets/jwt-public-key.pem

# Service
PORT=8001
GRPC_PORT=9001
LOG_LEVEL=info
ENVIRONMENT=production
```

### 8.2 Resource Requirements

```yaml
resources:
  requests:
    cpu: 200m
    memory: 256Mi
  limits:
    cpu: 1000m
    memory: 1Gi
```

### 8.3 Health Checks

```yaml
livenessProbe:
  httpGet:
    path: /health/live
    port: 8001
  initialDelaySeconds: 10
  periodSeconds: 10

readinessProbe:
  httpGet:
    path: /health/ready
    port: 8001
  initialDelaySeconds: 5
  periodSeconds: 5
```

---

## Related Documents

- [M01-Domain-Model.md](M01-Domain-Model.md) - Domain model
- [M02-Data-Models.md](M02-Data-Models.md) - Complete database schemas
- [A01-System-Architecture.md](A01-System-Architecture.md) - System architecture

---

## Document History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-03-19 | Backend Team | Initial User Service design |
