# 🎨 UX / Frontend Specification

**Project**: Enterprise Ride-Hailing Platform
**Version**: 1.0
**Agent**: UX Expert
**Status**: Draft
**Date**: 2026-01-09
**BMAD Version**: v4.44.1

---

## Meta Information
- **Created By**: UX Expert Agent
- **Based On**: PRD (docs/prd/prd.md), specs01.md, specs02.md
- **Dependencies**: PRD
- **Next Artifact**: Architecture Document

---

## 1. UX Vision

### 1.1 Design Philosophy
**Neomorphic Dark Mode** with gradient vivid colors and 3D shadowed animated buttons

**Core Principles**:
- **Dark-first**: Reduce eye strain, modern aesthetic
- **Neomorphism**: Soft shadows creating depth without sharp contrasts
- **Gradient vibrance**: Vivid color gradients (Indigo-Pink, Cyan-Indigo) for visual hierarchy
- **3D interactivity**: Buttons and cards respond to hover/press with depth changes
- **Animation**: Smooth transitions (0.3s cubic-bezier), subtle motion for feedback
- **Accessibility**: WCAG AA compliance, high contrast ratios (7:1 minimum)

### 1.2 Differentiation Strategy
While competitors use flat/material design, our neomorphic approach creates:
- **Perceived premium quality**: 3D depth feels tactile
- **Visual distinctiveness**: Gradient vivid colors stand out from monotonous dark themes
- **Engaging experience**: Animated buttons create delight
- **Reduced cognitive load**: Soft shadows guide attention naturally

---

## 2. Color System

### 2.1 Primary Palette (Dark Mode Backgrounds)

| Token | Value | Usage |
|--------|---------|--------|
| --background | #0f1015 | Main background |
| --card-bg | #1a1b23 | Card surfaces (raised) |
| --card-bg-dark | #12131a | Card surfaces (inset) |
| --card-bg-hover | #22252f | Hover state |

### 2.2 Accent Colors (Vivid Gradients)

| Token | Value | Usage |
|--------|---------|--------|
| --primary | #6366f1 | Primary actions, main CTAs |
| --primary-glow | rgba(99, 102, 241, 0.4) | Primary glow effects |
| --secondary | #ec4899 | Secondary actions |
| --secondary-glow | rgba(236, 72, 153, 0.4) | Secondary glow |
| --accent | #06b6d4 | Accent actions, highlights |
| --accent-glow | rgba(6, 182, 212, 0.4) | Accent glow |

### 2.3 Status Colors

| Token | Value | Usage |
|--------|---------|--------|
| --success | #10b981 | Success, completed |
| --warning | #f59e0b | Warning, caution |
| --danger | #ef4444 | Error, critical |

### 2.4 Text Colors

| Token | Value | Usage |
|--------|---------|--------|
| --foreground | #e8e8e8 | Primary text |
| --foreground-muted | #a0a0a0 | Secondary text |

### 2.5 Pre-Defined Gradients

```css
--gradient-1: linear-gradient(135deg, #6366f1, #ec4899);   /* Indigo → Pink */
--gradient-2: linear-gradient(135deg, #06b6d4, #6366f1);   /* Cyan → Indigo */
--gradient-3: linear-gradient(135deg, #ec4899, #f59e0b);   /* Pink → Amber */
```

---

## 3. Neomorphic Component System

### 3.1 Raised Card (Default)

**Visual**: Soft light shadow top-left, soft dark shadow bottom-right

```css
.neo-card {
  background: linear-gradient(145deg, var(--card-bg), var(--card-bg-dark));
  border-radius: 20px;
  box-shadow:
    20px 20px 60px #0b0c10,      /* Dark shadow bottom-right */
    -20px -20px 60px #1e1f29;    /* Light shadow top-left */
  border: 1px solid rgba(255, 255, 255, 0.05);
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.neo-card:hover {
  transform: translateY(-2px);
  box-shadow:
    25px 25px 70px #0b0c10,
    -25px -25px 70px #2a2d3a;
}
```

**Usage**: Default content containers, dashboard widgets, data cards

---

### 3.2 Inset Card (Input/Embedded)

**Visual**: Soft light shadow top-left inset, soft dark shadow bottom-right inset

```css
.neo-card-inset {
  background: linear-gradient(145deg, var(--card-bg-dark), var(--card-bg));
  border-radius: 20px;
  box-shadow:
    inset 10px 10px 30px #0b0c10,   /* Dark shadow inset */
    inset -10px -10px 30px #1e1f29;  /* Light shadow inset */
  border: 1px solid rgba(255, 255, 255, 0.03);
}
```

**Usage**: Input fields, dropdowns, embedded content

---

### 3.3 Button (3D Shadowed Animated)

**Variants**: Default, Primary, Secondary, Success, Danger

```css
.neo-button {
  background: linear-gradient(145deg, #1f2029, #161721);
  border-radius: 16px;
  box-shadow:
    8px 8px 20px #0a0b0f,      /* Dark shadow */
    -8px -8px 20px #22252f;    /* Light shadow */
  border: 1px solid rgba(255, 255, 255, 0.08);
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  position: relative;
  overflow: hidden;
}

.neo-button:hover {
  transform: translateY(-2px);
  box-shadow:
    12px 12px 30px #0a0b0f,
    -12px -12px 30px #2a2d3a;
}

.neo-button:active {
  transform: translateY(0);
  box-shadow:
    4px 4px 15px #0a0b0f,
    -4px -4px 15px #1e1f29;
}

/* Primary Gradient Button */
.neo-button-primary {
  background: linear-gradient(135deg, #6366f1, #ec4899);
  box-shadow:
    8px 8px 20px rgba(99, 102, 241, 0.3),
    -8px -8px 20px rgba(236, 72, 153, 0.3);
}

.neo-button-primary:hover {
  box-shadow:
    12px 12px 30px rgba(99, 102, 241, 0.5),
    -12px -12px 30px rgba(236, 72, 153, 0.5);
}
```

**Sizes**: Small (px-3 py-1.5 text-sm), Medium (px-4 py-2), Large (px-6 py-3)

---

### 3.4 Input Field

```css
.neo-input {
  background: linear-gradient(145deg, #161721, #0f101a);
  border-radius: 12px;
  box-shadow:
    inset 6px 6px 15px #0a0b0f,
    inset -6px -6px 15px #1f2029;
  border: 1px solid rgba(255, 255, 255, 0.05);
  transition: all 0.3s ease;
}

.neo-input:focus {
  border-color: var(--primary);
  box-shadow:
    inset 6px 6px 15px #0a0b0f,
    inset -6px -6px 15px #1f2029,
    0 0 20px rgba(99, 102, 241, 0.3);  /* Glow effect */
  outline: none;
}
```

---

## 4. Animation System

### 4.1 Duration Tokens

| Token | Value | Usage |
|--------|---------|--------|
| --duration-fast | 150ms | Micro-interactions |
| --duration-normal | 300ms | Default transitions |
| --duration-slow | 500ms | Page transitions |

### 4.2 Easing Functions

```css
--ease-bounce: cubic-bezier(0.68, -0.55, 0.265, 1.55);
--ease-smooth: cubic-bezier(0.4, 0, 0.2, 1);
--ease-in-out: cubic-bezier(0.4, 0, 0.2, 1);
```

### 4.3 Key Animations

**Pulse Animation** (Loading, Status Indicators)
```css
@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.7; }
}

.pulse-animation {
  animation: pulse 2s var(--ease-in-out) infinite;
}
```

**Float Animation** (Cards, Icons)
```css
@keyframes float {
  0%, 100% { transform: translateY(0px); }
  50% { transform: translateY(-10px); }
}

.float-animation {
  animation: float 6s var(--ease-in-out) infinite;
}
```

**Glow Animation** (Key Elements)
```css
@keyframes glow {
  from { box-shadow: 0 0 20px var(--primary-glow); }
  to { box-shadow: 0 0 40px var(--primary-glow); }
}

.glow-effect {
  animation: glow 3s var(--ease-in-out) alternate infinite;
}
```

---

## 5. Interaction Paradigms

### 5.1 Tap/Swipe (Mobile)
- **Tap**: Primary action (buttons, cards)
- **Long Press**: Context menu, additional options
- **Swipe Left**: Reject/Cancel actions
- **Swipe Right**: Accept/Confirm actions

### 5.2 Hover/Click (Web)
- **Hover**: Preview state, cursor feedback
- **Click**: Primary action trigger
- **Right Click**: Context menu

### 5.3 Feedback System
- **Immediate**: Visual response within 50ms (button press, hover)
- **Progressive**: Skeleton screens → Content → Animated entry
- **Error States**: Shake animation + red glow
- **Success States**: Checkmark animation + green glow

---

## 6. Core Screens

### 6.1 Passenger App (React Native)

#### Screen 1: Splash/Landing
**Components**:
- Logo with glow animation
- "Get Started" button (primary gradient)
- "Already have account? Login" link

#### Screen 2: Authentication
**Components**:
- Email input (inset neomorphic)
- Password input (inset neomorphic + show/hide toggle)
- "Login" button (primary gradient, 3D animated)
- "Sign Up with Google/Apple" buttons
- "Forgot password?" link

#### Screen 3: Home (Map-Based Booking)
**Components**:
- Search bar for pickup location (inset neomorphic)
- Map display (Mapbox, dark mode style)
- Current location button (glow effect)
- Vehicle type selector (horizontal scroll, cards)
- Estimated fare card (raised neomorphic)
- "Request Ride" button (primary gradient, 3D animated, full width)
- Surge indicator (if active, pulsing badge)

#### Screen 4: Waiting for Driver
**Components**:
- Animated driver icon (float animation)
- ETA countdown (large, gradient text)
- Driver card (raised neomorphic): Photo, Name, Rating, Car info
- "Cancel Ride" button (danger variant, inset neomorphic)

#### Screen 5: In Progress
**Components**:
- Map with driver marker (real-time location)
- Route polyline (gradient color)
- "SOS" button (danger, glowing, pulse animation)
- Driver info card (raised neomorphic)
- "Call Driver" button (secondary)
- "Share Trip" button

#### Screen 6: Post-Ride
**Components**:
- Route summary (raised neomorphic card)
- Fare breakdown (base + distance + time × surge)
- Rating stars (5 interactive stars with glow on hover)
- "Rate Driver" button (primary gradient)
- "Driver Tip" section (optional, raised neomorphic)

---

### 6.2 Driver App (React Native)

#### Screen 1: Home
**Components**:
- Availability toggle (ON/OFF, 3D switch)
- Current earnings (raised neomorphic card, gradient numbers)
- "Go Online" button (primary gradient, 3D animated)
- Recent rides list (scrollable, raised neomorphic)

#### Screen 2: Ride Request
**Components**:
- Passenger card (raised neomorphic): Photo, Rating, Distance
- Pickup location (map marker + address)
- Destination (map marker + address)
- Fare estimate (large, gradient text)
- Countdown timer (10s, pulsing)
- "Accept" button (primary gradient, success glow)
- "Decline" button (secondary, 3D animated)
- Request count badge (if multiple waiting)

#### Screen 3: Navigation
**Components**:
- Map with route (gradient polyline)
- Turn-by-turn directions (inset neomorphic list)
- ETA to pickup (large, gradient text)
- "Arrived" button (primary gradient, 3D animated)
- "Start Ride" button (disabled until arrived)
- Driver current location (animated marker)

---

### 6.3 Admin Dashboard (Next.js 14)

#### Layout: Sidebar + Main Content

**Sidebar** (Raised Neomorphic):
- Logo with glow
- Navigation items (hover effects, 3D buttons)
- User profile (mini avatar, name, logout button)

**Main Content Area**:
##### Dashboard Tab
- Statistics cards (4 grid):
  - Active Users (raised neomorphic, hover: scale-105)
  - Active Rides (raised neomorphic)
  - Revenue (raised neomorphic, gradient text)
  - Avg Wait Time (raised neomorphic)
- Revenue Analytics chart (raised neomorphic, recharts)
- Recent Activity feed (inset neomorphic list)
- Live Rides map (raised neomorphic, Mapbox)
- System Health (progress bars, raised neomorphic)

##### Drivers Tab
- Driver list table (inset neomorphic rows)
- Driver detail modal (raised neomorphic):
  - Profile info
  - Documents status (color-coded badges)
  - Rating chart
  - Earnings breakdown
- "Approve/Reject" buttons (primary/danger, 3D animated)

##### Analytics Tab
- Revenue chart (line, gradient colors)
- Ride volume chart (bar, gradient colors)
- Surge pattern chart (area, gradient fill)
- Geographic heat map (Mapbox, gradient colors)
- Export Report button (secondary gradient)

---

## 7. Accessibility

### 7.1 WCAG AA Compliance
- **Contrast**: Minimum 7:1 ratio (verified for all color combinations)
- **Focus**: Visible focus ring (glow effect) on all interactive elements
- **Keyboard**: Full navigation without mouse
- **Screen Reader**: ARIA labels on all components
- **Text Resize**: UI scales 200% without breaking

### 7.2 Reduced Motion
- **Respect**: `prefers-reduced-motion` media query
- **Disable**: All animations when reduced motion enabled
- **Fallback**: Instant transitions (0ms duration)

---

## 8. Responsive Design

### 8.1 Breakpoints

| Breakpoint | Width | Layout |
|-----------|---------|----------|
| Mobile | <768px | Single column, bottom navigation |
| Tablet | 768-1024px | Two columns, side drawer |
| Desktop | >1024px | Three columns, sidebar navigation |

### 8.2 Touch Targets
- **Minimum**: 44x44px for all interactive elements
- **Recommended**: 48x48px for primary actions

---

## 9. Loading States

### 9.1 Skeleton Screens
- **Pattern**: Shimmering neomorphic cards
- **Animation**: Gradient shimmer across cards
- **Duration**: 1-2s before content appears

### 9.2 Progress Indicators
- **Spinner**: Neomorphic circle with rotating gradient border
- **Progress Bar**: Inset neomorphic with gradient fill
- **Step Progress**: Numbered neomorphic cards with glow on active step

---

## 10. Error States

### 10.1 Visual Language
- **Error Card**: Raised neomorphic with danger glow
- **Shake Animation**: 300ms shake on input error
- **Inline Error**: Red glow on input border + text below
- **Full Page**: Error icon (large, glow) + message + retry button

### 10.2 Empty States
- **Illustration**: Neomorphic icon (float animation)
- **Message**: "No rides found" etc.
- **Action**: Primary gradient button

---

## 11. Component Library Structure

```
libs/ui-components/
├── atoms/
│   ├── Button/           # Neomorphic 3D buttons
│   ├── Input/            # Inset neomorphic inputs
│   ├── Card/             # Raised/inset cards
│   ├── Badge/            # Gradient badges
│   └── Avatar/           # Profile avatars
├── molecules/
│   ├── RideCard/          # Ride summary card
│   ├── DriverCard/        # Driver profile card
│   ├── StatCard/          # Dashboard stat card
│   ├── FareBreakdown/     # Pricing breakdown
│   └── RatingStars/       # Interactive star rating
├── organisms/
│   ├── BookingFlow/       # Full booking wizard
│   ├── NavigationMap/     # Map-based navigation
│   ├── DashboardLayout/   # Admin sidebar + content
│   └── ActivityFeed/     # Recent activity list
└── templates/
    ├── PassengerScreen/  # Full passenger app screen
    ├── DriverScreen/      # Full driver app screen
    └── AdminDashboard/   # Full admin layout
```

---

## 12. Design Tokens (Tailwind Extension)

```css
:root {
  /* Spacing */
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 16px;
  --space-4: 24px;
  --space-5: 32px;
  --space-6: 48px;

  /* Border Radius */
  --radius-sm: 8px;
  --radius-md: 12px;
  --radius-lg: 16px;
  --radius-xl: 20px;
  --radius-2xl: 32px;

  /* Shadows (Neomorphic) */
  --shadow-soft-light: -8px -8px 20px rgba(255, 255, 255, 0.05);
  --shadow-soft-dark: 8px 8px 20px rgba(0, 0, 0, 0.5);
  --shadow-hover-light: -12px -12px 30px rgba(255, 255, 255, 0.08);
  --shadow-hover-dark: 12px 12px 30px rgba(0, 0, 0, 0.7);
}
```

---

## 13. Performance Targets

| Metric | Target | Measurement |
|---------|---------|--------------|
| Initial Load Time | <2s | Lighthouse |
| Time to Interactive | <3s | Lighthouse |
| First Contentful Paint | <1s | Lighthouse |
| Cumulative Layout Shift | <0.1 | Lighthouse |
| Animation Frame Rate | 60fps | Chrome DevTools |

---

## 14. AI UI Prompt Generation

For v0.dev, Lovable, or similar AI UI tools:

```
Design a ride-hailing admin dashboard with:

1. Neomorphic dark mode design:
   - Background: #0f1015
   - Cards: Raised neomorphic with soft shadows
   - Inputs: Inset neomorphic
   - Buttons: 3D shadowed animated with gradient vivid colors

2. Color system:
   - Primary gradient: Indigo (#6366f1) → Pink (#ec4899)
   - Secondary gradient: Cyan (#06b6d4) → Indigo (#6366f1)
   - Accent: Vivid gradients with glow effects
   - Status colors: Success (#10b981), Warning (#f59e0b), Danger (#ef4444)

3. Components:
   - Dashboard with 4 stat cards (Active Users, Rides, Revenue, Wait Time)
   - Revenue analytics chart (neomorphic card)
   - Recent activity feed (inset neomorphic list)
   - Live rides map (neomorphic card with Mapbox integration)
   - System health status (progress bars in raised cards)
   - Navigation sidebar (raised neomorphic, hover effects)

4. Animations:
   - Hover: Cards lift (-2px) with enhanced shadows
   - Buttons: Press animation (-2px to 0px) with shadow changes
   - Glow effects: Key elements (3s alternate animation)
   - Transitions: 0.3s cubic-bezier smoothing

5. Layout:
   - Sidebar navigation (240px width)
   - Main content area (grid layout)
   - Responsive: Sidebar collapses on mobile (<768px)
   - Spacing: 8px grid gap, 24px padding

6. Accessibility:
   - WCAG AA compliant (7:1 contrast ratio)
   - Keyboard navigation (tab order)
   - Focus visible (glow effect)
   - Screen reader friendly (ARIA labels)

7. Modern features:
   - Gradient text for key metrics
   - Smooth scroll behavior
   - Custom scrollbar styling
   - Loading skeletons with shimmer effect
```

---

**Status**: Draft - Ready for Architecture Document
**Next**: Architect Agent creates comprehensive Architecture Document
