# InDrive02 - Complete Ride Lifecycle Use Cases

## Overview
This document details every possible scenario in the ride lifecycle from booking to completion, including edge cases, failure modes, and exception handling.

---

## 1. HAPPY PATH SCENARIOS

### UC-H1: Standard Ride - Economy Class

**Actors:** Rider (Sara), Driver (Ahmed), System

**Preconditions:**
- Sara has valid account with payment method
- Ahmed is online, available, driving Economy vehicle
- Both have GPS enabled
- Service available in Downtown zone

**Steps:**

```gherkin
1. Sara opens Rider App
   - System displays map with nearby drivers
   - ETA shows "3 min to nearest driver"

2. Sara enters destination "Airport Terminal 3"
   - System calculates route (12.5 km, 25 min)
   - Price estimate: $24.50 (Economy)
   - Alternative options shown:
     * Comfort: $32.00
     * Premium: $45.00

3. Sara confirms Economy booking
   - System creates ride_id: "RD_20260129_001"
   - State: REQUESTED
   - Event published: ride.requested

4. System queries Geo Service
   - Finds 5 nearby drivers within 2km
   - Filters by: available, Economy class, rating > 4.5
   - Ahmed is closest (0.8km, 2 min away)

5. System broadcasts to top 3 drivers
   - Push notification sent to Ahmed
   - Request includes: pickup location, destination, estimated fare
   - Timeout: 30 seconds

6. Ahmed accepts ride
   - System assigns driver
   - State: ACCEPTED
   - Event published: ride.accepted

7. Sara sees driver details
   - Name: Ahmed H.
   - Photo, rating: 4.8
   - Vehicle: Toyota Camry, White, ABC-123
   - ETA: 2 minutes
   - Can call/message driver

8. Ahmed drives to pickup
   - GPS tracks location every 5 seconds
   - Sara sees driver approaching on map

9. Ahmed arrives at pickup
   - Taps "I've Arrived"
   - State: ARRIVED
   - Sara receives notification
   - Free wait time starts (3 minutes)

10. Sara gets in vehicle
    - Confirms pickup in app
    - State: IN_PROGRESS
    - GPS tracking active
    - Emergency button available

11. Ahmed drives to destination
    - Navigation shows optimal route
    - Traffic updates in real-time
    - Sara can share trip with contacts

12. Ahmed arrives at Airport
    - Taps "Complete Ride"
    - State: COMPLETED
    - Final distance: 12.3 km
    - Final time: 23 minutes

13. Payment processing
    - Fare: $24.50
    - Platform fee (20%): $4.90
    - Driver earnings: $19.60
    - Charged to Sara's credit card

14. Rating and feedback
    - Sara rates Ahmed: 5 stars
    - Optional tip: $3.00
    - Comments: "Great driver, clean car"
    - Ahmed rates Sara: 5 stars

15. Post-ride processing
    - Receipts emailed to both
    - AI Agent updates behavioral memory
    - Trust scores updated
    - Sara can book return ride
```

**Postconditions:**
- Ride archived in history
- Wallets updated
- Ratings affect future matching
- Behavioral patterns recorded

---

### UC-H2: Scheduled Ride

**Preconditions:**
- Booking made 2 hours in advance

**Steps:**

```gherkin
1. Sara selects "Schedule for Later"
2. Picks date: Today, time: 14:00
3. Enters: Home → Business Meeting
4. System confirms: $28.00 (estimated)
5. Sara pre-pays $28.00
6. System creates scheduled ride
   - Status: SCHEDULED
   - Reminder set for 13:45

7. At 13:45 (15 min before):
   - System begins matching
   - Priority given to reliable drivers
   - Ahmed accepts scheduled ride

8. At 13:55 (5 min before):
   - Ahmed starts heading to pickup
   - Sara receives "Driver on the way" notification

9. Rest follows standard flow...
```

---

### UC-H3: Multi-Stop Ride

**Steps:**

```gherkin
1. Sara books ride: Home → Office
2. During ride, taps "Add Stop"
3. Enters: Coffee Shop (5 min detour)
4. System recalculates:
   - New route: +2.5 km, +8 min
   - Additional fare: $4.50
5. Sara confirms
6. Ahmed receives updated route
7. At Coffee Shop:
   - Sara: "Be right back"
   - Free wait: 5 minutes
   - Ahmed waits
8. Sara returns, continues to Office
9. Final fare includes stop charges
```

---

## 2. CANCELLATION SCENARIOS

### UC-C1: Rider Cancels Before Driver Accepts

```gherkin
Given: Ride in REQUESTED state
When: Sara taps "Cancel"
Then:
  - Ride cancelled immediately
  - No charge
  - Drivers notified (request withdrawn)
  - Sara can rebook
```

### UC-C2: Rider Cancels After Driver Accepts

```gherkin
Given: Ride in ACCEPTED state
When: Sara taps "Cancel"
Then:
  - System checks cancellation policy
  - Fee applied: $2.00
  - Reason requested (optional)
  - Driver receives cancellation notification
  - Driver paid cancellation fee: $1.50
  - Sara's trust score slightly impacted
```

### UC-C3: Rider Cancels After Driver Arrives

```gherkin
Given: Ride in ARRIVED state
When: Sara taps "Cancel"
Then:
  - Fee applied: $5.00
  - Driver paid: $4.00
  - Driver can rate cancellation experience
  - If frequent cancellations: Account flagged
```

### UC-C4: Driver Cancels After Accepting

```gherkin
Given: Ride in ACCEPTED state
When: Ahmed taps "Cancel"
Then:
  - Reason required (vehicle issue, emergency, etc.)
  - System records violation
  - Ride returns to REQUESTED
  - New driver broadcast
  - Sara receives apology + priority matching
  - Ahmed's acceptance rate decreases
  - If 3+ cancellations/day: Temporary suspension
```

### UC-C5: System Cancels (No Driver Found)

```gherkin
Given: Ride in REQUESTED state for 5 minutes
When: No driver accepts
Then:
  - System auto-cancels
  - Sara notified: "No drivers available"
  - Suggestion: Try different vehicle type or time
  - No charge
  - Surge pricing may activate
```

---

## 3. NO-SHOW SCENARIOS

### UC-N1: Rider No-Show

```gherkin
Given: Driver arrived, waiting
When: 5 minutes elapsed
Then:
  1. Driver taps "Rider No-Show"
  2. System verifies wait time ≥ 5 min
  3. Driver confirms
  4. Ride cancelled
  5. Rider charged: $5.00
  6. Driver receives: $3.00
  7. Rider receives notification with fee
  8. Trust & Safety records violation
  9. Rider's risk score increases
  10. If 3+ no-shows: Account review triggered
```

### UC-N2: Driver No-Show

```gherkin
Given: Driver accepted, ETA passed by 10 min
When: Driver hasn't arrived
Then:
  1. Sara can report "Driver No-Show"
  2. System checks GPS - driver not moving
  3. Sara offered: Cancel & rebook / Wait longer
  4. If cancelled: Full refund, $5 credit
  5. Driver receives violation
  6. Driver's rating impacted
  7. If pattern: Driver suspended
```

---

## 4. EMERGENCY & SAFETY SCENARIOS

### UC-E1: Rider Emergency Button

```gherkin
Given: Ride IN_PROGRESS
When: Sara presses Emergency (SOS) button
Then:
  Immediate Actions (< 2 seconds):
    1. Loud alarm sound (configurable)
    2. Screen shows emergency options:
       - Call 911
       - Contact Safety Team
       - Share trip status
    3. Location shared with Safety Team
    4. Ride flagged: EMERGENCY
    5. Driver notified (emergency triggered)
  
  Safety Team Actions:
    1. Real-time location tracking
    2. Can listen to audio (if permitted)
    3. Contact rider/driver
    4. Dispatch help if needed
    5. Record incident for review
  
  Post-Emergency:
    1. Incident report created
    2. Both parties interviewed
    3. Appropriate action taken
    4. Account status updated if needed
```

### UC-E2: Safety Report After Ride

```gherkin
Given: Ride completed 10 minutes ago
When: Sara reports safety issue
Then:
  1. Report categories shown:
     - Unsafe driving
     - Inappropriate behavior
     - Vehicle issues
     - Other
  2. Sara provides details
  3. System creates investigation ticket
  4. Driver temporarily suspended (precaution)
  5. Safety team reviews within 24 hours
  6. Decision: Dismiss / Warning / Suspension / Ban
  7. Sara updated on outcome
```

### UC-E3: Accident During Ride

```gherkin
Given: Ride IN_PROGRESS
When: Accident occurs
Then:
  1. Either party can report accident
  2. System:
     - Stops ride timer
     - Records exact location
     - Captures ride details
     - Offers emergency services
  3. Insurance notification automatic
  4. Support team contacted
  5. Alternative transport arranged
  6. No charge for incomplete ride
```

---

## 5. PAYMENT ISSUES

### UC-P1: Insufficient Funds

```gherkin
Given: Ride completing
When: Payment fails (insufficient funds)
Then:
  1. Driver notified: "Processing payment"
  2. Sara notified: "Payment failed"
  3. Options given:
     - Add new payment method
     - Use wallet balance
     - Contact support
  4. Grace period: 24 hours
  5. Account locked (can't book new rides)
  6. Driver can still see completed ride
  7. If resolved: Driver paid, account unlocked
  8. If not resolved: Escalated to collections
```

### UC-P2: Payment Dispute

```gherkin
Given: Ride completed, payment processed
When: Sara disputes charge
Then:
  1. Dispute reason required:
     - Wrong fare calculation
     - Didn't take ride
     - Driver took longer route
     - Other
  2. System gathers evidence:
     - GPS trajectory
     - Time stamps
     - Route taken vs optimal
  3. Support ticket created
  4. Admin reviews within 48 hours
  5. Possible outcomes:
     - Full refund
     - Partial refund
     - No refund (dispute rejected)
  6. Both parties notified
```

### UC-P3: Split Payment

```gherkin
Given: Multiple passengers sharing ride
When: Sara selects "Split Fare"
Then:
  1. Sara enters co-riders' phone numbers
  2. System sends split request via SMS/app
  3. Each co-rider accepts and adds payment
  4. Fare divided equally (or custom amounts)
  5. If all accept: Ride proceeds
  6. If someone declines: Sara pays full amount
  7. Each person charged their portion
```

---

## 6. TECHNICAL FAILURE SCENARIOS

### UC-T1: App Crashes During Ride

```gherkin
Given: Ride IN_PROGRESS
When: Rider app crashes
Then:
  1. System detects disconnection
  2. Ride continues normally
  3. Sara reopens app
  4. Ride status restored
  5. Can continue tracking
  6. If can't reopen: Can call driver directly
```

### UC-T2: GPS Signal Lost

```gherkin
Given: Ride IN_PROGRESS
When: GPS signal lost > 30 seconds
Then:
  1. System uses last known location
  2. Driver notified: "GPS signal weak"
  3. Route continues on driver's navigation
  4. When GPS returns: Sync location
  5. Fare calculated on actual distance (not GPS gaps)
```

### UC-T3: Network Connectivity Lost

```gherkin
Given: Ride IN_PROGRESS
When: Network lost
Then:
  1. App enters offline mode
  2. Critical actions queued locally
  3. Driver can complete ride (stored locally)
  4. When connection restored: Sync data
  5. Payment processed retroactively
```

### UC-T4: Service Downtime

```gherkin
Given: System experiencing outage
When: Critical service unavailable
Then:
  1. Circuit breaker activates
  2. Fallback mode enabled
  3. New bookings paused
  4. Active rides continue (cached data)
  5. Drivers can complete rides offline
  6. When restored: Queue processed
  7. No data loss
```

---

## 7. SPECIAL SCENARIOS

### UC-S1: Lost Item

```gherkin
Given: Ride completed 2 hours ago
When: Sara realizes left phone in car
Then:
  1. Sara reports lost item in app
  2. System shows last 3 drivers
  3. Sara selects driver (Ahmed)
  4. System facilitates contact
  5. Ahmed confirms found phone
  6. Options:
     - Driver returns (additional fare)
     - Meet at designated location
     - Pick up from driver hub
  7. If driver doesn't respond: Support escalates
```

### UC-S2: Wrong Destination

```gherkin
Given: Ride IN_PROGRESS
When: Sara realizes wrong destination entered
Then:
  1. Sara taps "Change Destination"
  2. Enters correct destination
  3. System recalculates:
     - New distance/time
     - Additional fare
  4. Sara confirms change
  5. Driver receives new route
  6. Final fare adjusted
```

### UC-S3: Route Dispute

```gherkin
Given: Driver taking different route
When: Sara notices longer route
Then:
  1. Sara can see optimal vs actual route
  2. If significantly different:
     - Tap "Route Issue"
     - Select reason: longer, unsafe, etc.
  3. System records GPS for review
  4. Fare may be adjusted post-ride
  5. Driver rating impacted if pattern
```

### UC-S4: Child/Infant Ride

```gherkin
Given: Sara has infant
When: Booking ride
Then:
  1. Sara selects "Car Seat Required"
  2. System filters for drivers with car seats
  3. Additional fee: $5.00
  4. Driver must confirm car seat available
  5. If no car seat drivers: Suggest alternatives
```

### UC-S5: Pet-Friendly Ride

```gherkin
Given: Sara has service dog
When: Booking ride
Then:
  1. Sara selects "Pet Friendly"
  2. System filters pet-friendly drivers
  3. Sara confirms pet type/size
  4. Driver can accept/decline
  5. No additional fee for service animals
  6. Regular fee for pets
```

### UC-S6: Wheelchair Accessible

```gherkin
Given: Rider uses wheelchair
When: Booking ride
Then:
  1. Selects "Wheelchair Accessible"
  2. System filters WAV vehicles
  3. Longer ETA (fewer vehicles)
  4. Driver trained for accessibility
  5. Additional wait time for loading
  6. No additional charge
```

---

## 8. FRAUD SCENARIOS

### UC-F1: Fake GPS / Location Spoofing

```gherkin
Given: Driver using fake GPS
When: System detects anomaly
Then:
  1. AI detects:
     - Impossible speed
     - Location jumps
     - GPS vs network location mismatch
  2. Flag for review
  3. Driver warned
  4. If continues: Account suspended
  5. Past rides reviewed
```

### UC-F2: Account Takeover

```gherkin
Given: Suspicious login detected
When: New device/location login
Then:
  1. Additional verification required
  2. SMS code sent
  3. Email notification sent
  4. If verification fails: Account locked
  5. User contacts support to unlock
```

### UC-F3: Payment Fraud

```gherkin
Given: Stolen credit card used
When: Chargeback received
Then:
  1. Account immediately suspended
  2. Investigation initiated
  3. If confirmed fraud:
     - Account banned
     - Law enforcement notified if applicable
  4. Driver earnings protected by platform
```

---

## 9. BUSINESS LOGIC SCENARIOS

### UC-B1: Surge Pricing

```gherkin
Given: High demand in Downtown
When: Demand/supply ratio > 5:1
Then:
  1. AI calculates surge multiplier (1.2x - 3.0x)
  2. Surge area highlighted on map
  3. Sara sees: "Prices higher due to demand"
  4. Must confirm surge acceptance
  5. Fare = Base × Multiplier
  6. Surge amount:
     - 80% to driver
     - 20% to platform
  7. Surge ends when ratio normalizes
```

### UC-B2: Promotional Code

```gherkin
Given: Sara has promo code "WELCOME50"
When: Booking ride
Then:
  1. Sara enters promo code
  2. System validates:
     - Not expired
     - Not used before
     - Valid for ride type
  3. Discount applied: 50% off
  4. Max discount cap: $10
  5. Final fare calculated with discount
```

### UC-B3: Subscription Plan

```gherkin
Given: Sara has "InDrive+" subscription
When: Booking ride
Then:
  1. System recognizes subscriber
  2. Benefits applied:
     - 10% off all rides
     - Priority matching
     - No cancellation fees
  3. Fare calculated with discount
  4. Monthly billing for subscription
```

---

## 10. EDGE CASES

### UC-X1: Zero Drivers Available

```gherkin
Given: 3 AM in remote area
When: Sara requests ride
Then:
  1. System searches (max 10km radius)
  2. No drivers found
  3. Options presented:
     - Schedule for later
     - Try different location
     - Contact taxi service partner
  4. Notification when driver available
```

### UC-X2: Driver Goes Offline Mid-Ride

```gherkin
Given: Ride ACCEPTED
When: Driver goes offline/loses connection
Then:
  1. System detects offline status
  2. Wait 2 minutes for reconnection
  3. If no reconnection:
     - Reassign ride
     - Notify Sara
     - Mark driver as unavailable
  4. Sara gets new driver or can cancel
```

### UC-X3: Extreme Weather

```gherkin
Given: Heavy snowstorm
When: Sara requests ride
Then:
  1. Weather alert shown
  2. Extended ETA warning
  3. Higher prices (surge + weather)
  4. Fewer available drivers
  5. Option to delay booking
```

### UC-X4: Cross-Border Ride

```gherkin
Given: Ride crosses city/state border
When: Route calculated
Then:
  1. System checks service availability
  2. Warns if destination out of service area
  3. Additional fees may apply
  4. Driver must agree to cross-border
```

---

## Summary Matrix

| Scenario Category | Count | Priority |
|------------------|-------|----------|
| Happy Path | 3 | P0 |
| Cancellations | 5 | P0 |
| No-Shows | 2 | P0 |
| Emergency/Safety | 3 | P0 |
| Payment Issues | 3 | P1 |
| Technical Failures | 4 | P1 |
| Special Scenarios | 6 | P2 |
| Fraud | 3 | P0 |
| Business Logic | 3 | P1 |
| Edge Cases | 4 | P2 |
| **Total** | **36** | |

All scenarios must be tested before production deployment.