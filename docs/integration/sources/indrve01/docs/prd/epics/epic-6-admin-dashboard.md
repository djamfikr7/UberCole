# Epic 6: Admin Dashboard

**From PRD**: docs/prd/prd.md
**Epic ID**: E6
**Stories**: 5
**Status**: Draft
**Dependencies**: Epic 1 (Infrastructure), Epic 3 (Ride Flow)

---

## Epic Goal

Build a comprehensive admin dashboard with neomorphic dark mode UI, real-time metrics, live ride monitoring, driver management, and analytics charts for platform operations.

---

## Epic Stories

### Story 6.1: Neomorphic Design System

**User Story**: As a **frontend developer**, I want to **implement a neomorphic design system**, so that I can **create a consistent and visually appealing UI**.

**Acceptance Criteria**:
- AC6.1: Implement neomorphic card components (raised/inset variants)
- AC6.2: Implement 3D animated buttons (default, primary, secondary, danger)
- AC6.3: Define color system with 7 accent colors + gradients
- AC6.4: Dark mode background (#0f1015)
- AC6.5: Smooth transitions (0.3s cubic-bezier)
- AC6.6: Responsive design (mobile, tablet, desktop)
- AC6.7: WCAG AA compliance (7:1 contrast ratio)
- AC6.8: Design tokens for consistent styling

**Dev Notes**:
- Neomorphic style: Soft shadows, subtle gradients, depth
- Color palette:
  - Primary: #6366f1 (indigo)
  - Success: #10b981 (emerald)
  - Warning: #f59e0b (amber)
  - Danger: #ef4444 (red)
  - Info: #3b82f6 (blue)
  - Purple: #8b5cf6
  - Pink: #ec4899
- Gradients: Linear gradients between accent colors
- Reference: From UX Specification (docs/ux-spec/ux-spec.md)

**Tech Stack**:
- Next.js 14 + TypeScript
- Tailwind CSS 4
- Framer Motion (animations)
- React 18

**Components to Create**:
- `NeomorphicCard` (raised/inset)
- `NeomorphicButton` (4 variants)
- `NeomorphicInput`
- `NeomorphicSelect`
- `NeomorphicModal`
- `NeomorphicTable`
- `NeomorphicChart`

**Tasks**:
- [ ] Create design tokens file
- [ ] Implement NeomorphicCard component
- [ ] Implement NeomorphicButton component with 4 variants
- [ ] Implement form components (Input, Select)
- [ ] Implement Modal component
- [ ] Implement Table component
- [ ] Implement Chart component wrapper
- [ ] Add Framer Motion animations
- [ ] Add responsive breakpoints
- [ ] Add accessibility attributes
- [ ] Add unit tests
- [ ] Add Storybook stories

**Files to Create**:
- apps/web-admin/src/components/ui/NeomorphicCard.tsx
- apps/web-admin/src/components/ui/NeomorphicButton.tsx
- apps/web-admin/src/components/ui/NeomorphicInput.tsx
- apps/web-admin/src/components/ui/NeomorphicSelect.tsx
- apps/web-admin/src/components/ui/NeomorphicModal.tsx
- apps/web-admin/src/components/ui/NeomorphicTable.tsx
- apps/web-admin/src/components/ui/NeomorphicChart.tsx
- apps/web-admin/src/theme/design-tokens.ts

---

### Story 6.2: Real-Time Metrics Dashboard

**User Story**: As an **admin**, I want to **view real-time platform metrics**, so that I can **monitor system health and performance**.

**Acceptance Criteria**:
- AC6.9: Display active rides count (real-time)
- AC6.10: Display total revenue today (real-time)
- AC6.11: Display average wait time (real-time)
- AC6.12: Display driver availability count (real-time)
- AC6.13: Display system uptime percentage
- AC6.14: Display API latency (p95)
- AC6.15: Update every 5 seconds via WebSocket
- AC6.16: Historical trend charts (last 24h, 7d, 30d)

**Dev Notes**:
- WebSocket connection: Socket.io client
- Metrics from: Analytics Service
- Chart library: Recharts or Chart.js
- Real-time updates: Socket.io events
- Reference: From Architecture Document (Service 11: Analytics Service)

**Tech Stack**:
- Next.js 14 + TypeScript
- Socket.io client
- Recharts
- TanStack Query (data fetching)

**APIs**:
- WebSocket: `/socket.io/`
- Events: `metrics_update`, `ride_created`, `ride_completed`
- `GET /api/v1/analytics/metrics/realtime`
- `GET /api/v1/analytics/metrics/historical?period=`

**Metrics Displayed**:
- Active rides: Gauge chart
- Revenue: Line chart with trend
- Wait time: Bar chart
- Driver availability: Pie chart
- Uptime: Progress bar
- API latency: Histogram

**Tasks**:
- [ ] Create metrics dashboard page
- [ ] Implement WebSocket connection
- [ ] Create metric card components
- [ ] Create chart components (Line, Bar, Pie, Gauge)
- [ ] Add real-time update logic
- [ ] Add historical data fetching
- [ ] Add time period selector
- [ ] Add unit tests
- [ ] Add integration tests

**Files to Create**:
- apps/web-admin/src/pages/dashboard.tsx
- apps/web-admin/src/components/dashboard/MetricCard.tsx
- apps/web-admin/src/components/dashboard/RealtimeChart.tsx
- apps/web-admin/src/hooks/useRealtimeMetrics.ts

---

### Story 6.3: Live Ride Map

**User Story**: As an **admin**, I want to **view all active rides on a map**, so that I can **monitor ride activity in real-time**.

**Acceptance Criteria**:
- AC6.17: Display map with all active rides
- AC6.18: Show driver locations with vehicle icons
- AC6.19: Show ride routes (pickup → destination)
- AC6.20: Color-code rides by status (matching, en route, in progress)
- AC6.21: Click ride to see details (driver, passenger, ETA)
- AC6.22: Filter by city/region
- AC6.23: Cluster rides in high-density areas
- AC6.24: Real-time updates via WebSocket (<100ms latency)

**Dev Notes**:
- Map provider: Mapbox GL JS
- Clustering: Mapbox marker clustering
- Real-time updates: Socket.io events
- Ride details: Modal on click
- Reference: From Architecture Document (Service 4: Ride Service)

**Tech Stack**:
- Mapbox GL JS
- Next.js 14 + TypeScript
- Socket.io client
- TanStack Query

**APIs**:
- WebSocket: `/socket.io/`
- Events: `ride_created`, `ride_status_changed`, `driver_location_update`
- `GET /api/v1/rides/active`
- `GET /api/v1/rides/{id}`

**Map Features**:
- Dark mode map style
- Custom vehicle icons
- Route polylines
- Markers with status colors
- Popup with ride details
- Zoom to city filter

**Tasks**:
- [ ] Create live map page
- [ ] Initialize Mapbox map
- [ ] Implement marker clustering
- [ ] Add driver location markers
- [ ] Add route polylines
- [ ] Implement WebSocket updates
- [ ] Add ride details modal
- [ ] Add city filter
- [ ] Add unit tests
- [ ] Add integration tests

**Files to Create**:
- apps/web-admin/src/pages/live-map.tsx
- apps/web-admin/src/components/map/RideMap.tsx
- apps/web-admin/src/components/map/RideMarker.tsx
- apps/web-admin/src/components/map/RideDetailsModal.tsx
- apps/web-admin/src/hooks/useLiveRides.ts

---

### Story 6.4: Driver Management UI

**User Story**: As an **admin**, I want to **manage drivers**, so that I can **approve registrations and monitor performance**.

**Acceptance Criteria**:
- AC6.25: List all drivers with status (pending, approved, rejected, suspended)
- AC6.26: View driver details (profile, vehicle, documents, ratings, earnings)
- AC6.27: Approve/reject pending driver registrations
- AC6.28: Suspend/unsuspend drivers
- AC6.29: View driver earnings breakdown
- AC6.30: View driver rating history
- AC6.31: Export driver list (CSV)
- AC6.32: Search and filter drivers

**Dev Notes**:
- Driver data from: User Service
- Pagination: 50 drivers per page
- Export: CSV generation
- Search: Full-text search on name, email, phone
- Reference: From Architecture Document (Service 3: User Service)

**Tech Stack**:
- Next.js 14 + TypeScript
- TanStack Query
- Prisma ORM (admin API)

**APIs**:
- `GET /api/v1/admin/drivers?status=&page=&search=`
- `GET /api/v1/admin/drivers/{id}`
- `PUT /api/v1/admin/drivers/{id}/approve`
- `PUT /api/v1/admin/drivers/{id}/reject`
- `PUT /api/v1/admin/drivers/{id}/suspend`
- `PUT /api/v1/admin/drivers/{id}/unsuspend`
- `GET /api/v1/admin/drivers/{id}/earnings`
- `GET /api/v1/admin/drivers/{id}/ratings`
- `GET /api/v1/admin/drivers/export`

**UI Components**:
- Driver table with status badges
- Driver profile modal
- Document viewer (images, PDFs)
- Earnings chart
- Rating history list

**Tasks**:
- [ ] Create driver management page
- [ ] Implement driver list table
- [ ] Implement driver details modal
- [ ] Add approve/reject actions
- [ ] Add suspend/unsuspend actions
- [ ] Implement earnings chart
- [ ] Implement rating history
- [ ] Add search and filters
- [ ] Add CSV export
- [ ] Add unit tests
- [ ] Add integration tests

**Files to Create**:
- apps/web-admin/src/pages/drivers.tsx
- apps/web-admin/src/components/drivers/DriverTable.tsx
- apps/web-admin/src/components/drivers/DriverDetailsModal.tsx
- apps/web-admin/src/components/drivers/EarningsChart.tsx
- apps/web-admin/src/components/drivers/RatingHistory.tsx

---

### Story 6.5: Analytics Charts

**User Story**: As an **admin**, I want to **view platform analytics**, so that I can **make data-driven decisions**.

**Acceptance Criteria**:
- AC6.33: Revenue charts (daily, weekly, monthly)
- AC6.34: Ride volume charts (by day, by city, by vehicle type)
- AC6.35: Surge pattern charts
- AC6.36: Driver retention charts
- AC6.37: Customer satisfaction trends
- AC6.38: Top performing drivers
- AC6.39: Export analytics data (CSV, PDF)
- AC6.40: Custom date range selector

**Dev Notes**:
- Analytics data from: Analytics Service
- Chart types: Line, Bar, Pie, Area
- Date range: Last 7d, 30d, 90d, custom
- Export: CSV for data, PDF for reports
- Reference: From Architecture Document (Service 11: Analytics Service)

**Tech Stack**:
- Next.js 14 + TypeScript
- Recharts
- TanStack Query
- jsPDF (PDF export)

**APIs**:
- `GET /api/v1/analytics/revenue?start=&end=`
- `GET /api/v1/analytics/rides?start=&end=&groupBy=`
- `GET /api/v1/analytics/surge?start=&end=`
- `GET /api/v1/analytics/retention?start=&end=`
- `GET /api/v1/analytics/satisfaction?start=&end=`
- `GET /api/v1/analytics/drivers/top?limit=`

**Charts to Create**:
- Revenue trend (line chart)
- Ride volume (bar chart)
- Surge patterns (area chart)
- Driver retention (line chart)
- Satisfaction (line chart)
- Top drivers (table with chart)

**Tasks**:
- [ ] Create analytics page
- [ ] Implement revenue chart
- [ ] Implement ride volume chart
- [ ] Implement surge pattern chart
- [ ] Implement driver retention chart
- [ ] Implement satisfaction chart
- [ ] Implement top drivers table
- [ ] Add date range selector
- [ ] Add CSV export
- [ ] Add PDF export
- [ ] Add unit tests
- [ ] Add integration tests

**Files to Create**:
- apps/web-admin/src/pages/analytics.tsx
- apps/web-admin/src/components/analytics/RevenueChart.tsx
- apps/web-admin/src/components/analytics/RideVolumeChart.tsx
- apps/web-admin/src/components/analytics/SurgeChart.tsx
- apps/web-admin/src/components/analytics/RetentionChart.tsx
- apps/web-admin/src/components/analytics/TopDriversTable.tsx

---

## Epic Completion Criteria

- [ ] All 5 stories completed
- [ ] All acceptance criteria met
- [ ] Neomorphic design system fully implemented
- [ ] Real-time WebSocket connections working
- [ ] All charts rendering correctly
- [ ] Unit tests pass (70%+ coverage)
- [ ] Integration tests pass
- [ ] WCAG AA accessibility validated

---

## Epic Dependencies

**Depends On**:
- Epic 1 (Infrastructure) ✅
- Epic 3 (Ride Flow) ✅

**Blocks**:
- None (independent epic)

---

## Epic Effort Estimate

**Total Effort**: 5-6 weeks
**Team Size**: 2-3 developers (1 frontend, 1 UI/UX, 1 QA)

---

## Epic Risks

| Risk | Mitigation |
|-------|------------|
| WebSocket connection issues | Reconnection logic, fallback to polling |
| Mapbox API rate limits | Caching, batch requests |
| Performance with many markers | Clustering, virtualization |
| Chart rendering performance | Lazy loading, data aggregation |
| Browser compatibility | Polyfills, progressive enhancement |

---

**Status**: Draft - Ready for Story Creation
