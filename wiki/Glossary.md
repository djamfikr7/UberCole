---
title: Project Glossary
status: draft
last_updated: 2026-07-11
---

# Project Glossary

Domain-specific terms used across UberCole. Use these consistently in code, docs, and conversations.

---

## A

**Accept (Trip):** Driver taps "Accept" on an offered ride request.

**Active Trip:** A trip with status in `MATCHED`, `DRIVER_ARRIVING`, `ARRIVED`, or `IN_PROGRESS`.

**Aggregate Queue:** BullMQ queue for async batched tasks (e.g., analytics exports).

**App Rate:** Percentage of drivers active / total drivers, calculated hourly.

**Async dispatch:** Dry-run → enqueue matching job → workers execute.

## B

**Batch Operations:** Admin operations affecting many users (e.g., bulk payouts).

**Big-Bang Release:** Major version that requires downtime / coordinated client updates.

**BLR:** Business Logic Rules.

**Booking Fee:** Fixed fee per trip above base fare.

**Boost (Promo):** Multi-period discount like +$5 off for 5 rides in a week.

## C

**Cancel Trip:** Trip transitions to `CANCELLED_*` from any active state.

**Churn Rate:** Riders who haven't taken a trip in last 30 days / total.

**City Config:** Per-city settings (currency, languages, surge, promo availability).

**COD:** Cash on Delivery (cash payment default).

**Cold Path:** Slow-changing data (cached aggressively).

**Completed Trip:** Trip with status `COMPLETED` (driver ended trip).

**Crowd Zone:** Surge zone defined by admin.

**CMP:** Cancellation Policy.

## D

**Dark Launch:** Feature rolled out to users but disabled; enabled via flag later.

**DDS:** Driver Dispatch System (matching engine).

**Deadhead Trip:** Driver en route to pickup (paid? — usually not in MVP).

**Decision Recording (ADR):** Architecture decision log entry.

**Demand Forecast:** Hourly trip requests projected, by zone.

**Driver:** Service-provider role. Has Driver Profile attached to User.

**Drop:** Cancellation by rider.

## E

**ETA:** Estimated Time of Arrival — time until driver reaches pickup OR rider reaches destination.

**ETD:** Estimated Time to Driver — time until driver reaches rider.

**Effective Run Rate:** Average earnings per online-hour.

**Empty Pipeline:** A driver with no current trip and not yet offered one.

## F

**Fair (Fare):** Total trip cost, including base + distance + time + surge + booking − promo.

**Far Pickup:** Ride request > 5km away with no driver in range.

**FL/SL:** Frontend Layer / Service Layer.

**FMS:** Fleet Management System (driver-facing).

## G

**Geo fencing:** Virtual polygon defining zones (service / surge / no-service).

**Go-Online:** Driver status transition `OFFLINE → ONLINE`.

**GPS Jitter:** Spurious location updates; smoothed by EWMA.

**GQL/GQL-Lite:** Light GraphQL wrapper for analytics (V2).

## H

**HA:** High Availability.

**Hot Path:** Time-sensitive data (real-time location, trip status).

**HPA:** Horizontal Pod Autoscaler.

## I

**In-Trip Chat:** Realtime messaging between rider and driver during a trip.

**Inter-City Trip:** Trip that crosses city boundaries — pricing rules vary.

**Issue:** Tracked bug or feature in issue tracker.

**ITS:** In-Trip Status.

## J

**JWT:** JSON Web Token (RFC 7519). Holds rider/driver claims.

## K

**KYC:** Know Your Customer. Driver document verification.

**KPI:** Key Performance Indicator.

## L

**Last Mile:** Driver to rider pickup final segment.

**Layover:** Time between trips for a driver.

**LBS:** Location-Based Service.

**Live Trip:** Trip with status `IN_PROGRESS`.

## M

**Matching:** Process of finding a driver for a rider's request.

**MFA:** Multi-Factor Authentication (V2).

**Min Fare:** Floor price for a trip; computed from pricing rules.

**MVB:** Map View Browser.

## N

**No-Show:** Driver arrives at pickup but rider doesn't — driver can cancel without penalty.

**Notice Period:** Time between request and driver arrival that surge can change.

## O

**Offer:** Push to driver about a ride request, sent via Socket.IO + push.

**Operator:** Admin or Dispatcher role.

**OTP (Login):** One-time password (V2 — phone verification).

## P

**P1 / P2 / P3:** Priorities for issues. P1 = Sev 1 / Sev 2.

**PCP:** Per-Trip Cancellation Policy.

**Pickup:** A rider's pick-up location, encoded as lat/lng + address.

**Promo:** Promotion (coupon / discount).

**Pricing Rule:** City/vehicle-tier pricing configuration.

**Pythia:** Internal codename for matching engine.

## Q

**Quorum:** Minimum drivers online in a zone for service to be 'available'.

## R

**Rate Card:** Set of pricing rules per vehicle class.

**RBA:** Risk-Based Authentication (V2).

**Rider:** Consumer role.

**RPS/DAU:** Reads/sec per Daily Active User — capacity planning metric.

**RT:** Realtime.

**RTLS:** Realtime Location Service (driver location broadcast).

## S

**Saved Place:** Frequently-used destination (home, work).

**SDK:** Software Development Kit.

**Session Lifecycle:** A user session from login → logout. JWT-based.

**Shadow Trip:** Trip processed offline in matching for testing.

**Sigfox/LoRa:** Low-power alt networks — not in use.

**Skipped Trip:** Driver declined or timed-out. Counted against acceptance rate.

**Surge:** Multiplier >1 when demand > supply.

**SLA:** Service Level Agreement.

**Socket:** Persistent realtime connection via Socket.IO.

## T

**TLB:** Time-to-Booking completion.

**TNPS:** Transactional Net Promoter Score (per-ride satisfaction).

**TOV:** Time on Vehicle.

**TTA:** Time to Assign — request received to first offer dispatched.

**TTD:** Time to Dispatch (matching).

**TTE:** Time to Engage (rider open → first search).

**Trip:** Ride request from created to terminal state.

**Trip Route:** Encoded polyline from pickup to destination.

**Trip Receipt:** Final cost + breakdown sent post-trip.

**TTL:** Time to Live.

**TWAP:** Trip Weighted Average Price (analytics).

## U

**UAN:** User Account Number (internal ID).

**UBV:** Unit Booking Volume — economic measure.

**UTM:** Urchin Tracking Module (analytics URL tags).

## V

**Vehicle:** A registered car/motorbike/bike owned by driver.

**Vehicle Class:** Service tier (Economy, Comfort, Premium, XL, Lux, Bike).

**VC Validation:** Vehicle type validation against trip request.

**VPA:** Vehicle Plate Authorization.

**VROI:** Vehicle ROI per online hour.

## W

**Wait Time:** Time between MATCHED and ARRIVED.

**Wallet:** Internal stored balance for rider or driver.

**Waypoint:** Mid-trip stop (V2 — multi-stop).

**Webhook:** Outbound HTTP POST to external endpoint.

## Z

**Zone:** Geographic area for surge, dispatch, analytics.

**Zonal Routing:** Routing only within same zone (cross-zone = V2).

---

## Related

- [[Vision]]
- [[All Module Pages|Modules]]
