---
title: "Rider App — Screen Inventory"
tags:
  - rider-app
  - screens
  - mobile
  - ubar
created: 2026-06-21
type: spec
---

# 📱 Rider App — Screen Inventory

> Every screen in the rider app, with the generated mock referenced inline. Mocks live at `/screens/<name>.png`.

## 🗺️ Navigation Tree

```mermaid
flowchart TD
  Splash[Splash] --> Auth{Authenticated?}
  Auth -->|No| Login[Login]
  Login --> Signup[Sign Up]
  Signup --> Home
  Login --> Home
  Auth -->|Yes| Home[Home<br/>Map + Where to?]
  Home -->|tap Where to?| SearchDest[Search Destination]
  SearchDest --> ConfirmPickup[Confirm Pickup]
  ConfirmPickup --> ChooseRide[Choose a Ride]
  ChooseRide --> Searching[Searching for Drivers]
  Searching -->|matched| RideAccepted[Driver on the way]
  Searching -->|cancel| Home
  RideAccepted --> RideInProgress[Ride in progress]
  RideInProgress --> Rating[Rate & Tip]
  Rating --> Home
  Home --> Account[Account]
  Account --> Payment[Payment]
  Account --> Home
```

## 📋 Screen Catalog

### 1. Splash
**File:** [`/screens/rider_01_splash.png`](../../screens/rider_01_splash.png)

| Property | Value |
|---|---|
| Route | `/` |
| Auth-gated | No |
| Purpose | Brand flash, JWT check, route to Home or Login. |
| TTL | < 1 s; on slow devices a skeleton appears. |

![Splash](../../screens/rider_01_splash.png)

---

### 2. Login
**File:** [`/screens/rider_02_login.png`](../../screens/rider_02_login.png)

| Property | Value |
|---|---|
| Route | `/login` |
| Inputs | Email, password |
| Validation | Zod schema; disabled CTA until valid. |
| Error states | Invalid credentials → toast; rate limit → retry in N s. |
| Success | Navigate to `/` (home). |

![Login](../../screens/rider_02_login.png)

---

### 3. Sign Up
**File:** [`/screens/rider_03_signup.png`](../../screens/rider_03_signup.png)

| Property | Value |
|---|---|
| Route | `/signup` |
| Inputs | Full name, email, password |
| `user_type` | Hardcoded `rider`. |
| Email confirm | Off (MVP). |

![Sign Up](../../screens/rider_03_signup.png)

---

### 4. Home
**File:** [`/screens/rider_04_home.png`](../../screens/rider_04_home.png)

| Property | Value |
|---|---|
| Route | `/` |
| Layout | Full-bleed map; floating search bar; suggestions card. |
| Permissions | Foreground location. |
| Markers | Current location (blue dot). |
| CTAs | `≡` menu, `👤` account, **"Where to?"**. |

![Home](../../screens/rider_04_home.png)

---

### 5. Search Destination
**File:** [`/screens/rider_05_search_dest.png`](../../screens/rider_05_search_dest.png)

| Property | Value |
|---|---|
| Route | `/search` |
| Source API | Google Places Autocomplete (session token per search). |
| Debounce | 250 ms. |
| Min query length | 2 chars. |
| Error | API failure → "Couldn't fetch results, try again". |

![Search](../../screens/rider_05_search_dest.png)

---

### 6. Confirm Pickup
**File:** [`/screens/rider_06_confirm_pickup.png`](../../screens/rider_06_confirm_pickup.png)

| Property | Value |
|---|---|
| Route | `/confirm-pickup` |
| Behavior | Large central pin; draggable to adjust; bottom sheet shows the resolved address + CTA. |
| Geocode | Google Geocoding API at pin location. |

![Confirm Pickup](../../screens/rider_06_confirm_pickup.png)

---

### 7. Choose a Ride
**File:** [`/screens/rider_07_choose_ride.png`](../../screens/rider_07_choose_ride.png)

| Property | Value |
|---|---|
| Route | `/choose-ride` |
| Map | Polyline from pickup → destination. |
| Data | Distance + ETA from Google Distance Matrix; price from [[60-data/02-pricing-engine]]. |
| Tiers | UberX (cheapest), Priority (faster), Korra (premium). |
| CTA | "Choose <tier>" → inserts ride request. |

![Choose Ride](../../screens/rider_07_choose_ride.png)

---

### 8. Searching for Drivers
**File:** [`/screens/rider_08_searching.png`](../../screens/rider_08_searching.png)

| Property | Value |
|---|---|
| Route | `/searching` |
| State | `rides.status = 'searching'`. |
| Subscription | Realtime channel for `rides.id` → wait for `accepted`. |
| CTA | "Cancel request" → UPDATE `status='canceled'`. |
| Spinner | Animated dots, ~1 Hz. |

![Searching](../../screens/rider_08_searching.png)

---

### 9. Driver on the Way (Matched)
**File:** [`/screens/rider_09_ride_accepted.png`](../../screens/rider_09_ride_accepted.png)

| Property | Value |
|---|---|
| Route | `/ride-accepted` |
| Trigger | Realtime event: `rides.status = 'accepted'`. |
| Data shown | Driver name, rating, vehicle + plate, ETA, photo. |
| CTAs | `📞 Call`, `💬 Chat`, `Cancel ride` (with penalty warning if after pickup). |

![Ride Accepted](../../screens/rider_09_ride_accepted.png)

---

### 10. Ride in Progress
**File:** [`/screens/rider_10_ride_in_progress.png`](../../screens/rider_10_ride_in_progress.png)

| Property | Value |
|---|---|
| Route | `/ride-in-progress` |
| Trigger | `rides.status = 'started'`. |
| Map | Driver marker (car icon), pickup + destination pins, live polyline. |
| CTA | "Share trip status" (deep link to OS share sheet). |

![Ride in Progress](../../screens/rider_10_ride_in_progress.png)

---

### 11. Payment
**File:** [`/screens/rider_11_payment.png`](../../screens/rider_11_payment.png)

| Property | Value |
|---|---|
| Route | `/payment` |
| Total | Big number from `rides.price`. |
| Methods | Card (default), bank transfer, Paystack. |
| CTA | "+ Add payment method". |

![Payment](../../screens/rider_11_payment.png)

---

### 12. Profile / Account
**File:** [`/screens/rider_12_profile.png`](../../screens/rider_12_profile.png)

| Property | Value |
|---|---|
| Route | `/account` |
| Sections | Ride history, Payment, Promotions, Settings, Help & safety, Log out. |

![Profile](../../screens/rider_12_profile.png)

---

### 13. Rate & Tip
**File:** [`/screens/rider_13_rating.png`](../../screens/rider_13_rating.png)

| Property | Value |
|---|---|
| Route | Modal over `/`. |
| Trigger | `rides.status = 'completed'`. |
| Inputs | 1–5 stars (required), tip amount (optional), comment (optional). |
| Submit | INSERT into `ride_ratings`. |

![Rating](../../screens/rider_13_rating.png)

---

## 🔗 Related

- [[02-rider-flows]]
- [[03-functional-requirements]]