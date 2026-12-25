# Rider App Component Tree - Detailed Breakdown

## Screen 1: Launch → Onboarding → Phone Verification

```
LaunchScreen
├── UberLogoAnimation (Lottie, 3s)
└── AuthCheckCubit
    └── (if authenticated) → HomeShellRoute
    └── (if not) → OnboardingNavigator
        ├── PhoneInputScreen
        │   ├── CountryCodePicker (dropdown with search)
        │   ├── PhoneNumberInput (formatted text field)
        │   └── NextButton (enabled when valid)
        ├── OTPScreen
        │   ├── OTPInput (6 boxes, auto-focus)
        │   ├── ResendTimer (60s countdown)
        │   └── ErrorBanner (visible on error)
        └── PermissionsScreen
            ├── LocationPermissionCard (icon, title, "Allow" button)
            ├── NotificationPermissionCard
            └── ContinueButton (navigates to Home)
```

## Screen 2: Home/Map (Most Complex)

```
HomeScreen (StatefulShellRoute)
├── AppBar (Top)
│   ├── MenuButton → opens Drawer (Profile, Payment, Help)
│   ├── LocationInputBar
│   │   ├── PickupField (tappable, shows "Current Location")
│   │   └── DestinationField (tappable, triggers DestinationSearchRoute)
│   └── SafetyIconButton → opens SafetyToolkitModal
├── MapView (Stack)
│   ├── MapWidget (Google Maps or Mapbox)
│   │   ├── UserLocationMarker (blue dot)
│   │   ├── VehicleMarkers (from Stream)
│   │   └── SurgePolygons (optional)
│   └── VehicleTypeCarousel (PageView)
│       ├── UberXCard (price, eta, icon)
│       ├── UberXLCard
│       └── ComfortCard
├── ActionCardsList (AnimatedList)
│   ├── SafetyBannerCard (if config.enabled)
│   └── PromoBannerCard
└── RideRequestSheet (DraggableScrollableSheet)
    ├── ConfirmButton (disabled until destination set)
    └── PaymentMethodRow
```

## Screen 3: Destination Search

```
DestinationSearchScreen
├── SearchBar (TextField with debounce 300ms)
├── QuickAccessGrid (2x3)
│   ├── HomeLocationCard
│   ├── WorkLocationCard
│   └── SavedPlacesRow (max 4)
├── RecentTripsList
│   └── RecentTripRow (icon, address, timestamp)
└── SearchResultsList (from backend)
    ├── PlaceRow (title, subtitle, distance)
    └── OnTap → pops screen, updates HomeScreen destination
```

## Screen 4: Driver Matching

```
DriverMatchingScreen
├── MapView (fullscreen)
│   └── DriverCarMarker (animated along route)
├── StatusCard (centered, animated)
│   ├── SearchingForDriverState (pulsing rings)
│   ├── DriverFoundState
│   │   ├── DriverProfileRow (photo, name, rating, car)
│   │   ├── LicensePlateBadge
│   │   └── ETAStatus ("Arriving in 3 min")
│   └── DriverArrivedState (changes button)
├── ContactDriverRow (Call, Message)
└── CancelRideButton (shows confirmation dialog)
```

## Screen 5: Active Trip

```
ActiveTripScreen
├── AppBar
│   ├── BackButton (disabled)
│   ├── TripStatus ("En route to destination")
│   └── ShareETAIcon
├── MapView (70%)
│   ├── RoutePolyline (blue)
│   ├── TrafficOverlay (color-coded)
│   ├── PickupMarker (checkmark when passed)
│   └── DestinationMarker
├── TripInfoCard
│   ├── DriverProfileMini
│   ├── FareCounter (animated, updates every 30s)
│   └── TripProgressSteps (3 dots)
└── ActionFooter
    ├── SafetyToolkitButton (red, prominent)
    ├── ShareTripButton
    └── CancelRideButton (confirmation required)
```

## Screen 6: Post-Trip

```
PostTripScreen
├── TripCompletionAnimation (Lottie checkmark)
├── ReceiptCard
│   ├── FareBreakdownList
│   │   ├── BaseFareRow
│   │   ├── TimeRateRow (8 min × $0.30)
│   │   ├── DistanceRateRow (2.3 mi × $1.50)
│   │   └── SurgeRow (if >1.0x)
│   ├── TotalFareRow (large, bold)
│   ├── TipSelectionGrid (stateful)
│   └── SubmitTipButton
├── RateDriverCard
│   ├── StarRatingInput (5 stars, tap to fill)
│   ├── ComplimentChips ("Great conversation", "Expert navigation")
│   └── SubmitRatingButton
└── RideAgainRow (rebook, reverse route)
```

## Screen 7: Activity/History

```
ActivityScreen (TabView)
├── PastTab
│   └── TripHistoryList
│       └── TripHistoryRow (date, fare, map snapshot)
├── UpcomingTab
│   └── ScheduledRidesList
└── OnClick → TripDetailScreen
    ├── ReceiptCard (read-only)
    ├── MapSnapshot (static image)
    ├── RebookButton
    └── ReportIssueButton
```

## Screen 8: Wallet

```
WalletScreen
├── BalanceCard (Uber Cash)
├── PaymentMethodsList
│   ├── CreditCardRow (brand, last4, default badge)
│   └── AddPaymentMethodButton (opens Stripe/Braintree)
├── PromoCodesList
│   └── PromoCodeRow (code, discount, expiry)
└── TransactionHistoryList
    └── TransactionRow (type, amount, date)
```

## Screen 9: Account/Profile

```
AccountScreen
├── ProfileHeader (photo, name, email, rating)
├── MenuList
│   ├── PaymentMenuItem → WalletScreen
│   ├── FavoritesMenuItem → FavoritesScreen
│   ├── SettingsMenuItem → SettingsScreen
│   ├── SafetyMenuItem → SafetyHubScreen
│   ├── HelpMenuItem → HelpCenterWebView
│   └── SignOutButton (confirmation dialog)
```

## Key Component Patterns

1. **Server-Driven UI**: All screens consume JSON configs from backend
2. **Stateful Shell**: Navigation state preserved across tab switches
3. **WebSocket Integration**: Real-time updates for vehicles, surge, trip status
4. **Error Boundaries**: Each component handles its own errors gracefully
5. **Feature Flags**: Components check `isEnabled` before rendering

## Next Steps

- [ ] Define exact JSON schemas for each component's backend contract
- [ ] Implement Flutter widgets for each component
- [ ] Create BLoC/Cubit state management for each screen
- [ ] Set up WebSocket connections for real-time updates