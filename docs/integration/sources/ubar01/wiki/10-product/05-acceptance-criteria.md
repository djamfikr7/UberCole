---
title: "Acceptance Criteria"
tags:
  - product
  - acceptance-criteria
  - gherkin
  - ubar
created: 2026-06-21
type: requirements
---

# 🎯 Acceptance Criteria — UBAR

> **Gherkin-style** acceptance criteria per epic. Each scenario is testable in Maestro / Detox / manual smoke.

---

## 🚶‍♀️ Epic A — Rider Books a Trip

```gherkin
Feature: Rider can request and complete a ride

  Background:
    Given rider "Ada" is logged in with email "ada@ubar.app"
    And driver "Tunde" is online within 2 km of Ada
    And Ada is at "21 Awolowo Road, Ikoyi"

  Scenario: Happy path
    When Ada taps "Where to?"
    And types "Ikeja City Mall"
    And selects "Ikeja City Mall" from autocomplete
    Then the map draws a polyline from Ada to Ikeja City Mall
    And the ride sheet shows UberX, Priority, and Korra with prices
    When Ada taps "Priority"
    Then a "rides" row is inserted with status="searching"
    And the bottom sheet shows "Searching for drivers..."
    And the driver app receives a realtime notification within 1.5 s
    When Tunde taps "Accept" within 10 s
    Then Ada's sheet updates to "Driver on the way"
    And the rides row is updated with status="accepted" and driver_id=Tunde
    When Tunde taps "Start trip"
    Then rides.status becomes "started"
    When Tunde taps "End trip"
    Then rides.status becomes "completed"
    And Ada sees the rating modal

  Scenario: Driver times out
    Given Ada has requested a ride
    When 10 seconds pass without a driver accepting
    Then Ada's UI stays in "Searching for drivers..." state
    And the ride is NOT auto-cancelled (the system waits for any driver)

  Scenario: Rider cancels before match
    When Ada taps "Cancel request"
    Then the "rides" row is updated with status="canceled"
    And Ada returns to the home screen
    And no driver UI receives the request after that point

  Scenario: All drivers reject
    When all drivers reject within their 10 s window
    Then the rider UI may offer to "Try again" or "Wait longer"
```

---

## 🚖 Epic B — Driver Goes Online & Accepts

```gherkin
Feature: Driver lifecycle

  Scenario: Going online for the first time
    Given driver "Tunde" is logged in
    And the "drivers" table has no row for him
    When Tunde taps "Go"
    Then a row is inserted in "drivers" with is_available=true
    And his lat/lng are populated from expo-location
    And the UI shows "You're online"

  Scenario: Coming back online after a kill
    Given Tunde previously set is_available=true
    And the app was killed
    When Tunde re-launches the app
    Then the home screen shows "You're online"
    And the "Stop" button is visible

  Scenario: Receiving an incoming ride
    Given Tunde is online
    When a rider within 5 km inserts a ride with status="searching"
    Then Tunde's app receives a realtime event within 1.5 s
    And a modal appears with price, pickup, destination, and a 10 s countdown

  Scenario: Accepting the ride
    When Tunde taps "Accept" before the countdown hits 0
    Then rides.status becomes "accepted"
    And rides.driver_id becomes Tunde's auth.uid()
    And Tunde's UI advances to the navigation dashboard

  Scenario: Missing the window
    When the 10-second countdown hits 0 without action
    Then the modal auto-dismisses
    And Tunde stays online
    And the ride remains in "searching" for other drivers
```

---

## 💰 Epic C — Pricing & Surge

```gherkin
Feature: Pricing engine

  Scenario: Off-peak pricing
    Given surge_multiplier = 1.0
    And distance = 5 km, duration = 12 min
    And base = 500, per_km = 100, per_min = 20
    Then price = 500 + 5*100 + 12*20 = 1340

  Scenario: Surge 1.8x
    Given surge_multiplier = 1.8
    Then price = (500 + 5*100 + 12*20) * 1.8 = 2412
    And the UI shows the surge label to the rider

  Scenario: Distance Matrix returns zero results
    Given the chosen route has no driving path
    Then the ride sheet shows "No route available"
    And the request button is disabled
```

---

## 🔐 Epic D — Auth & Session

```gherkin
Feature: Auth

  Scenario: Rider signs up
    Given Ada is on the splash screen
    When she taps "Sign up"
    And enters name "Ada", email "ada@ubar.app", password "supersecret"
    Then an account is created in Supabase auth.users
    And the session is persisted in AsyncStorage
    And she is routed to the home screen

  Scenario: Email confirmation disabled
    Given Supabase Auth has confirm-email=false
    Then new accounts can sign in immediately without verifying email

  Scenario: Session persistence
    Given Ada is signed in
    When she kills the app and relaunches
    Then she lands directly on the home screen (no login prompt)

  Scenario: Sign out
    When Ada opens Account and taps "Log out"
    Then AsyncStorage is cleared
    And she is routed to the login screen
```

---

## 🔗 Related

- [[03-functional-requirements]]
- [[60-data/02-pricing-engine]]
- [[50-backend/03-realtime-setup]]