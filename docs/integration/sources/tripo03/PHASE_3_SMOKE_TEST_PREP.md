# Phase 3: Smoke Test Preparation

**Date:** 2024-01-02  
**Status:** 📋 READY TO EXECUTE

---

## Objective

Perform a full end-to-end test cycle to validate:
1. Backend services are running correctly
2. Flutter app can communicate with backend
3. Data flows correctly from Flutter UI → Docker Database
4. All API contracts are working as designed

---

## Prerequisites Checklist

### Backend Services

- [ ] Docker Compose installed
- [ ] Node.js installed (v18+)
- [ ] PostgreSQL running (port 5432)
- [ ] Redis running (port 6379)
- [ ] All environment variables configured

### Flutter Environment

- [ ] Flutter SDK installed (v3.0+)
- [ ] Linux desktop support enabled
- [ ] Dart SDK compatible
- [ ] HTTP package available

### Network Configuration

- [ ] Backend accessible on `http://localhost:3000`
- [ ] Android emulator network configured (10.0.2.2:3000)
- [ ] Firewall allows Docker ports
- [ ] No VPN blocking localhost

---

## Test Procedure

### Step 1: Start Backend Services

```bash
# From project root
docker-compose up -d

# Verify all containers are running
docker ps

# Check backend logs
cd backend
npm run dev
```

**Expected Results:**
- All containers start successfully
- No port conflicts
- Backend logs show "Server running on port 3000"
- Database connections successful

---

### Step 2: Start Rider App

```bash
# From project root
cd apps/rider-app
flutter run -d linux
```

**Expected Results:**
- Flutter app compiles successfully
- Desktop window opens
- No runtime errors
- App loads to Login screen

---

### Step 3: Execute Golden Path Tests

#### Test 3.1: User Registration

**Action:** Register a new user account

**Steps:**
1. Click "Don't have an account? Register"
2. Fill in registration form:
   - Email: `test+rider@example.com`
   - Phone: `+1234567890`
   - Password: `TestPass123`
   - First Name: `Test`
   - Last Name: `Rider`
3. Click "Register"
4. Enter OTP when prompted (use `123456`)
5. Wait for successful registration

**Validation Points:**
- [ ] Registration API call succeeds (201 status)
- [ ] User is created in database (check `users` table)
- [ ] JWT token is stored locally
- [ ] App navigates to Map Home screen
- [ ] No error messages displayed

**Backend Verification:**
```sql
-- Check PostgreSQL
SELECT * FROM users WHERE email = 'test+rider@example.com';
```

**Expected:** User record exists with hashed password

---

#### Test 3.2: Map Home Loads

**Action:** Verify map loads correctly

**Steps:**
1. Verify Map Home screen displays
2. Check map widget renders
3. Verify location permission prompt (if applicable)

**Validation Points:**
- [ ] Map widget displays
- [ ] Current location is detected
- [ ] No console errors
- [ ] Map tiles load (if using map provider)

---

#### Test 3.3: Request a Ride

**Action:** Create a ride booking request

**Steps:**
1. Click on map to set pickup location
2. Click on map to set dropoff location
3. Select vehicle type (Car, Motorcycle, etc.)
4. Click "Request Ride" button
5. Wait for booking confirmation

**Validation Points:**
- [ ] Booking API call succeeds (201 status)
- [ ] Request is created in database (check `service_requests` table)
- [ ] App shows "Searching for driver" state
- [ ] Booking ID is displayed
- [ ] Estimated price is shown

**Backend Verification:**
```sql
-- Check PostgreSQL
SELECT * FROM service_requests 
WHERE user_id = (test user ID)
ORDER BY created_at DESC 
LIMIT 1;
```

**Expected:** Service request record with status 'pending'

**API Contract Verification:**
The request should match the fixed schema:
```json
{
  "serviceType": "ride",
  "pickup": {
    "lat": 37.7749,
    "lng": -122.4194,
    "address": "123 Main St, San Francisco, CA"
  },
  "dropoff": {
    "lat": 37.7833,
    "lng": -122.4084,
    "address": "456 Market St, San Francisco, CA"
  },
  "vehicleType": "car",
  "paymentMethod": "cash",
  "details": {
    "passengers": 1,
    "childSeat": false,
    "petFriendly": false,
    "womenOnly": false,
    "accessibility": false
  },
  "discountCode": null,
  "scheduledFor": null
}
```

---

## Expected Data Flow

### Flutter App → Backend → Database

```
┌─────────────────────────────────────────────────────────────┐
│  Flutter Rider App (Linux Desktop)                 │
│  - User Interface                                   │
│  - State Management (Riverpod)                    │
│  - HTTP Client (http.Client)                      │
└──────────────────────────┬──────────────────────────────┘
                       │
                       │ HTTP Request
                       ▼
┌─────────────────────────────────────────────────────────────┐
│  Docker Backend (localhost:3000)                     │
│  - Express/NestJS Controllers                        │
│  - Booking Service                                 │
│  - Validation (Zod Schemas)                       │
└──────────────────────────┬──────────────────────────────┘
                       │
                       │ Database Query
                       ▼
┌─────────────────────────────────────────────────────────────┐
│  PostgreSQL Database (Docker Container)                │
│  - users table                                      │
│  - service_requests table                            │
│  - bookings table                                    │
└─────────────────────────────────────────────────────────────┘
```

---

## Success Criteria

### Phase 3 is SUCCESSFUL when:

1. ✅ **User Registration Works**
   - User can register
   - User appears in database
   - JWT token is generated and stored

2. ✅ **Map Loads Correctly**
   - Map widget displays
   - No runtime errors
   - Location permissions handled

3. ✅ **Ride Booking Works**
   - Ride request is created
   - Service request appears in database
   - API response matches expected schema
   - App transitions to "Searching for driver" state

4. ✅ **API Contracts Validated**
   - Request payload matches backend schema
   - Response structure matches Flutter model
   - Error handling works correctly

---

## Troubleshooting Guide

### Issue: Backend won't start

**Symptoms:**
- Docker containers fail to start
- Port conflicts
- Database connection errors

**Solutions:**
```bash
# Check port usage
netstat -tuln | grep :3000

# Kill conflicting processes
kill -9 <PID>

# Restart Docker
docker-compose down
docker-compose up -d --build
```

---

### Issue: Flutter app can't connect to backend

**Symptoms:**
- Network timeout errors
- Connection refused
- CORS errors

**Solutions:**
```bash
# Verify backend is running
curl http://localhost:3000/api/health

# Check Android emulator network
adb shell ping -c 1 10.0.2.2

# Verify API constants
# Check apps/rider_app/lib/core/constants/api_constants.dart
# Ensure baseUrl is correct for your platform
```

---

### Issue: API Contract Mismatch Errors

**Symptoms:**
- 400 Bad Request errors
- Validation errors from backend
- Missing field errors

**Solutions:**
1. Review [`API_CONTRACT_AUDIT.md`](API_CONTRACT_AUDIT.md:1) for field mappings
2. Verify request payload matches backend schema
3. Check response structure matches Flutter model
4. Ensure all required fields are included

---

## Monitoring Commands

### Watch Backend Logs
```bash
# Tail all Docker logs
docker-compose logs -f

# Watch specific service
docker-compose logs -f booking-service
```

### Watch Database
```bash
# Connect to PostgreSQL
docker exec -it trippo-postgres psql -U trippo -d trippo_db

# Monitor tables
SELECT * FROM service_requests ORDER BY created_at DESC;
SELECT * FROM users ORDER BY created_at DESC;
```

### Flutter Debug Mode
```bash
# Run with verbose logging
flutter run -d linux --verbose
```

---

## Test Data Reference

### Test User Credentials
```
Email: test+rider@example.com
Phone: +1234567890
Password: TestPass123
OTP: 123456
```

### Test Locations
```
Pickup: 123 Main St, San Francisco, CA
  Lat: 37.7749
  Lng: -122.4194

Dropoff: 456 Market St, San Francisco, CA
  Lat: 37.7833
  Lng: -122.4084
```

---

## Post-Test Actions

### If All Tests Pass:

1. ✅ **Document Results**
   - Create test report
   - Record response times
   - Note any edge cases

2. ✅ **Proceed to Phase 4**
   - Begin Driver App implementation
   - Reuse 60% of Rider App code
   - Implement driver-specific features

3. ✅ **Prepare for Production**
   - Update API constants for production URLs
   - Configure environment variables
   - Set up CI/CD pipeline

### If Tests Fail:

1. 🔴 **Debug Issues**
   - Review error logs
   - Check database queries
   - Verify network connectivity

2. 🔴 **Fix Contract Mismatches**
   - Update Flutter models
   - Modify backend schemas
   - Re-run validation

3. 🔴 **Retry Tests**
   - Clear test data from database
   - Restart services
   - Run tests again

---

## Phase 3 Status

**Current State:** 📋 PREPARATION COMPLETE
**Ready to Execute:** YES
**Estimated Test Duration:** 15-20 minutes

---

## Next Phase: Driver App Implementation

Once Phase 3 is verified successful, proceed to:

### Phase 4: Driver App Assembly Line

**Blueprint:**
- Scaffold: Create driver-app feature directories
- Reuse: Copy core (Theme, Constants, TrippoUIKit)
- New: DriverDashboard, AcceptRideScreen, EarningsScreen
- Factory: Build using same patterns as Rider App

**Estimated Time:** 30-45 minutes

---

## Quick Reference

### Important Files Modified for Phase 3

1. [`apps/rider_app/lib/core/constants/api_constants.dart`](apps/rider_app/lib/core/constants/api_constants.dart:1)
   - Platform-specific URLs
   - All endpoint definitions

2. [`apps/rider_app/lib/src/features/ride/ride_provider.dart`](apps/rider_app/lib/src/features/ride/ride_provider.dart:1)
   - Fixed API contract
   - Correct request structure
   - Proper response parsing

3. [`API_CONTRACT_AUDIT.md`](API_CONTRACT_AUDIT.md:1)
   - Detailed audit findings
   - Field mappings
   - Issue resolutions

### Commands to Remember

```bash
# Start everything
docker-compose up -d && cd backend && npm run dev & cd apps/rider-app && flutter run -d linux

# Check status
docker ps
curl http://localhost:3000/api/health

# Stop everything
docker-compose down
```

---

**Phase 3 Preparation Complete!** ✅

Ready to execute smoke test when you are.
