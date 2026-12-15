# Driver App Component Tree - Detailed Breakdown

## Screen 1: Login & Verification

```
DriverLoginScreen
├── PhoneInput
├── OTPVerification
└── DriverOnboardingFlow (if new)
    ├── LicenseUploadCard (camera capture)
    ├── InsuranceUploadCard
    ├── VehicleInfoForm
    └── BackgroundCheckStatusCard (pending/approved)
```

## Screen 2: Agenda Planner (Driver Home)

```
DriverHomeScreen
├── StatusToggleAppBar
│   ├── DriverProfileMini (photo, name)
│   └── OnlineOfflineSwitch (Cubit manages state)
├── EarningsSummaryCard (today: $127.50)
├── SurgeZoneMap (heatmap, clickable)
├── TripSuggestionsList
│   └── SuggestedTripRow (destination, surge bonus, accept button)
└── UpcomingReservationsList
```

## Screen 3: Trip Request Modal (Critical)

```
TripRequestModal (BottomSheet, initially expanded)
├── CountdownTimer (red when <10s)
├── FareEstimateHighlight ($18.50)
├── TripDetailsCard
│   ├── RiderProfileRow (name, rating, photo)
│   ├── PickupAddress (distance: "0.5 mi away")
│   ├── DestinationAddress (if shared)
│   └── SurgeBadge (if multiplier > 1.0)
├── ActionButtonsRow
│   ├── AcceptButton (green, full width, triggers accept flow)
│   └── DeclineButton (outlined, top-right)
└── AcceptLoadingOverlay (full-screen spinner while processing)
```

## Screen 4: Active Trip (Driver)

```
DriverNavigationScreen
├── NavigationMap (full screen)
│   └── TurnByTurnOverlay (top quarter)
│       ├── NextTurnInstruction ("Turn left in 200m")
│       └── ETAStatus ("Arriving in 3 min")
├── RiderContactBar
│   ├── CallRiderButton
│   └── MessageRiderButton
├── TripControlFooter
│   ├── ArrivedAtPickupButton (changes to "Start Trip")
│   └── CancelTripButton (shows reason picker)
└ FareMeterOverlay (top-right, $12.50)
```

## Screen 5: Earnings Dashboard

```
EarningsScreen (TabView)
├── TodayTab
│   ├── EarningsSummaryCard ($127.50, 8 trips)
│   ├── TripBreakdownList
│   └── IncentiveProgressBar
├── ThisWeekTab
│   └── WeeklyEarningsChart
└── PayoutsTab
    └── PayoutHistoryList
        └── PayoutRow (date, amount, status: pending/deposited)
```

## Screen 6: Ratings & Feedback

```
RatingsScreen
├── AverageRatingCard (4.8 stars)
├── RecentFeedbackList
│   └── FeedbackRow (rider name, rating, comment)
└── ImprovementTipsCard
```

## Screen 7: Account & Vehicle

```
DriverAccountScreen
├── ProfileHeader (photo, name, rating)
├── VehicleInfoCard (make, model, plate)
├── DocumentStatusList
│   ├── LicenseStatusRow
│   ├── InsuranceStatusRow
│   └── BackgroundCheckStatusRow
└── SettingsMenu
    ├── NotificationSettings
    ├── PrivacyPolicy
    └── SignOutButton
```

## Key Component Patterns

1. **Real-Time State Management**: Online/offline status affects entire app behavior
2. **Timeout Logic**: 30s countdown for trip requests with auto-decline
3. **Navigation Integration**: Turn-by-turn directions with real-time rerouting
4. **Earnings Tracking**: Live fare meter updates via WebSocket
5. **Document Verification**: Photo upload with validation and admin review

## Next Steps

- [ ] Define exact JSON schemas for driver-specific API contracts
- [ ] Implement WebSocket connection for real-time trip requests
- [ ] Create background location service for driver tracking
- [ ] Implement earnings calculation and payout logic