# Admin Panel Component Tree - Detailed Breakdown

## Screen 1: Dashboard

```
AdminDashboardScreen
├── KPIsTopRow (4 cards)
│   ├── ActiveRidesCount (live)
│   ├── OnlineDriversCount
│   ├── AvgWaitTime
│   └── RevenueToday
├── LiveMapWidget (center)
│   ├── ActiveRideMarkers (clickable)
│   └── HeatmapLayer (trip density)
└── IssuesList (right sidebar)
    └── IssueRow (dispute, report, system alert)
```

## Screen 2: Driver Verification Queue

```
DriverVerificationScreen
├── FilterBar (status: pending, approved, rejected)
├── VerificationTable (DataTable)
│   ├── DriverRow (photo, name, submittedAt)
│   ├── DocumentBadges (license, insurance, bg_check)
│   └── ActionsCell (View Docs, Approve, Reject)
└── DocumentViewerModal (overlay)
    ├── ImageCarousel (license front/back)
    └── ApproveRejectFooter (with notes field)
```

## Screen 3: Dynamic Pricing Editor

```
PricingEditorScreen
├── MapEditorWidget (full, clickable to draw zones)
├── ZoneListSidebar
│   └── ZoneRow (name, multiplier, active toggle)
├── MultiplierSliderCard (1.0x - 3.0x)
└── SaveButton (publishes to Kafka)
```

## Screen 4: Ride Operations

```
RideOperationsScreen (TabView)
├── ActiveTab
│   └── ActiveRidesTable
│       └── RideRow (rider, driver, status, actions)
├── HistoryTab
│   └── RideHistoryTable
│       └── RideRow (date, fare, status)
└── DisputesTab
    └── DisputeTable
        └── DisputeRow (reason, status, resolution)
```

## Screen 5: User Management

```
UserManagementScreen (TabView)
├── RidersTab
│   └── RiderTable
│       └── RiderRow (name, phone, rating, actions)
├── DriversTab
│   └── DriverTable
│       └── DriverRow (name, vehicle, status, actions)
└── AdminsTab
    └── AdminTable
        └── AdminRow (name, role, permissions)
```

## Screen 6: Financial Management

```
FinancialScreen
├── PayoutsTab
│   └── PayoutTable
│       └── PayoutRow (driver, amount, status)
├── CommissionsTab
│   └── CommissionTable
│       └── CommissionRow (ride, amount, status)
└── PromotionsTab
    └── PromotionTable
        └── PromotionRow (code, discount, usage)
```

## Screen 7: Analytics & Reports

```
AnalyticsScreen
├── MetricsDashboard
│   ├── DailyRidesChart
│   ├── RevenueChart
│   └── DriverActivityChart
├── HeatmapView
│   └── InteractiveHeatmap (clickable zones)
└── ExportButton (CSV/PDF)
```

## Screen 8: System Settings

```
SystemSettingsScreen
├── FeatureFlagsTab
│   └── FeatureFlagTable
│       └── FlagRow (name, enabled, description)
├── GeofencingTab
│   └── GeofenceEditor
│       └── PolygonEditor
└── NotificationsTab
    └── NotificationSettings
        └── TemplateEditor
```

## Key Component Patterns

1. **Data-Driven Tables**: All tables consume real-time data via WebSocket
2. **Map Integration**: Interactive maps for pricing zones and live tracking
3. **Admin Actions**: Approve/reject with audit logging
4. **Export Capabilities**: CSV/PDF generation for reports
5. **Role-Based Access**: Different views for sub-admins

## Next Steps

- [ ] Define exact JSON schemas for admin API contracts
- [ ] Implement WebSocket connection for real-time updates
- [ ] Create audit logging system for admin actions
- [ ] Implement role-based access control (RBAC)