---
title: UberCole Pattern Library
status: draft
last_updated: 2026-07-11
---

# UberCole Design Pattern Library

Reusable screen templates and component patterns consumed across all apps.

---

## Screen Patterns

### 1. Authentication Pattern

**Used by:** R-003 Login, R-004 Register, R-005 Forgot Password, D-002 Login, D-003 Register, A-001 Admin Login, DS-001 Dispatcher Login

```
┌─────────────────────────────┐
│                             │
│         [Logo]              │
│                             │
│    Welcome / Title          │
│    Subtitle text             │
│                             │
│  ┌───────────────────────┐  │
│  │  Email / Phone input  │  │
│  └───────────────────────┘  │
│  ┌───────────────────────┐  │
│  │  Password input      │  │
│  └───────────────────────┘  │
│                             │
│  ┌───────────────────────┐  │
│  │     [CTA Button]     │  │
│  └───────────────────────┘  │
│                             │
│  Forgot password?  Register │
│                             │
└─────────────────────────────┘
```

**States:**
- Empty: placeholder text in inputs
- Focus: border color → brand.primary, subtle shadow
- Error: border → border.error, helper text below
- Loading: button shows spinner, disabled
- Success: auto-navigate to next screen

### 2. Map + Bottom Sheet Pattern

**Used by:** R-006 Home, R-010 Waiting for Driver, R-011 Trip in Progress, D-006 Map/Available Rides, DS-002 Dispatch Map

```
┌─────────────────────────────┐
│                             │
│     [Full-screen Map]       │
│                             │
│        ┌─ pin ─┐            │
│        │  ●   │            │
│        └──────┘            │
│                             │
│  ┌─ floating button ─┐     │
│  │  ⊕  Current location │     │
│  └──────────────────┘     │
├─────────────────────────────┤
│ ┌─ Bottom Sheet ──────────┐ │
│ │  Drag handle ───        │ │
│ │                         │ │
│ │  [Sheet content]        │ │
│ │  - Ride options         │ │
│ │  - Driver info         │ │
│ │  - Fare estimate       │ │
│ │  - [Action button]      │ │
│ └─────────────────────────┘ │
└─────────────────────────────┘
```

**Behavior:**
- Sheet snaps to 3 heights: peek (25%), half (50%), full (90%)
- Drag handle visible at top of sheet
- Map re-centers on user location button (FAB)
- Sheet content scrolls independently

### 3. List + Detail Pattern

**Used by:** R-014 Trip History, R-022 Notifications, D-012 Earnings, A-003 User Management, A-007 Trip Management

```
┌─────────────────────────────┐
│  [Search bar]               │
│  [Filters] [Sort]            │
├─────────────────────────────┤
│  ┌─ List item ───────────┐  │
│  │ [icon] Title     $XX │  │
│  │ subtitle  date status│  │
│  └──────────────────────┘  │
│  ┌─ List item ───────────┐  │
│  │ [icon] Title     $XX │  │
│  │ subtitle  date status│  │
│  └──────────────────────┘  │
│  ...                        │
├─────────────────────────────┤
│  [pagination / infinite]    │
└─────────────────────────────┘
```

### 4. Dashboard Pattern

**Used by:** A-002 Admin Dashboard, D-005 Driver Dashboard, DS-007 Fleet Overview

```
┌────┬────────────────────────┐
│ S  │  [Header / Title]       │
│ i  │                         │
│ d  │ ┌─ KPI ─┐ ┌─ KPI ─┐    │
│ e  │ │ $12k  │ │ 1.2k  │    │
│ b  │ │revenue│ │ trips │    │
│ a  │ └───────┘ └───────┘    │
│ r  │                         │
│    │ ┌─ Chart ────────────┐  │
│    │ │    📊              │  │
│    │ │                    │  │
│    │ └────────────────────┘  │
│    │ ┌─ Recent ───────────┐  │
│    │ │ Table              │  │
│    │ └────────────────────┘  │
└────┴────────────────────────┘
```

### 5. Multi-Step Form Pattern

**Used by:** D-003 Register, D-004 Document Upload, A-009 Promotions create, R-016 Top-Up Wallet

```
┌─────────────────────────────┐
│  Step 2 of 4                │
│  ●─●─○─○                    │
├─────────────────────────────┤
│                             │
│  [Form content for step]    │
│                             │
├─────────────────────────────┤
│  [← Back]      [Next →]     │
└─────────────────────────────┘
```

---

## Component Library

### Buttons

| Component | Variants | Sizes | States |
|-----------|----------|-------|--------|
| Button | primary, secondary, outline, ghost, danger | sm, md, lg | idle, hover, pressed, disabled, loading |
| IconButton | default, filled | sm, md, lg | idle, hover, pressed |
| FAB | default, extended | md, lg | idle, pressed |
| TextButton | default, link | sm, md | idle, pressed |

### Inputs

| Component | Variants | States |
|-----------|----------|--------|
| TextInput | default, with-icon, with-suffix | idle, focus, error, disabled |
| PasswordInput | default | idle, focus, show/hide toggle |
| PhoneInput | with-country-code | idle, focus, error |
| SearchInput | with-clear, with-voice | idle, focus, searching |
| TextArea | default, auto-grow | idle, focus, error |

### Cards

| Component | Usage | Complexity |
|-----------|-------|------------|
| Card | Generic container | Low |
| RideOptionCard | Vehicle type selector | Medium |
| DriverCard | Driver info preview | Medium |
| TripCard | Trip summary in list | Medium |
| EarningsCard | Earnings stat | Low |
| StatCard | KPI display | Low |

### Navigation

| Component | Variants |
|-----------|----------|
| TabBar | bottom (mobile), top (web) |
| Drawer | left (admin sidebar), right (filters) |
| StackNavigator | push/pop screens |
| Breadcrumbs | admin web |
| Stepper | multi-step form progress |

### Feedback

| Component | Usage |
|-----------|-------|
| Toast | transient feedback messages |
| AlertDialog | destructive action confirmation |
| Modal | non-full-screen dialog |
| BottomSheet | mobile-first modal |
| InAppNotification | push notification banner |
| RatingPrompt | 5-star rating popup |
| EmptyState | illustration + title + CTA |
| LoadingState | skeleton or spinner |
| ErrorState | error illustration + message + retry |

### Map Components

| Component | Usage |
|-----------|-------|
| MapView | MapLibre renderer wrapper |
| MapMarker | rider/driver/dest pins |
| MapRoute | rendered route polyline |
| MapSearchCircle | search radius overlay |
| MapHeatmap | demand heatmap |
| MapControls | zoom, center, layer toggle |

### Charts

| Component | Usage |
|-----------|-------|
| LineChart | revenue trends, user growth |
| BarChart | trips per day, hourly demand |
| AreaChart | earnings over time |
| PieChart | vehicle class distribution |
| Gauge | system health metrics |
