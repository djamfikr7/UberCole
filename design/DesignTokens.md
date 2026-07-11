---
title: UberCole Design Tokens
status: draft
last_updated: 2026-07-11
---

# UberCole Design Tokens

Centralized design tokens consumed by all apps and components. These map to CSS custom properties and React Native styled-components theme.

---

## Color Palette — Brand

| Token | Light | Dark | Usage |
|-------|-------|------|-------|
| `color.brand.primary` | `#0EA5E9` (sky-500) | `#0EA5E9` | Primary actions, active states |
| `color.brand.primaryDark` | `#0284C7` (sky-600) | `#38BDF8` | Pressed states |
| `color.brand.secondary` | `#10B981` (emerald-500) | `#34D399` | Success, online, go |
| `color.brand.accent` | `#F59E0B` (amber-500) | `#FBBF24` | Warnings, ratings |
| `color.brand.danger` | `#EF4444` (red-500) | `#F87171` | Errors, decline, cancel |
| `color.brand.purple` | `#8B5CF6` (violet-500) | `#A78BFA` | Premium vehicle class |

## Color Palette — Surface

| Token | Light | Dark |
|-------|-------|------|
| `color.surface.background` | `#F8FAFC` (slate-50) | `#0F172A` (slate-900) |
| `color.surface.card` | `#FFFFFF` | `#1E293B` (slate-800) |
| `color.surface.elevated` | `#FFFFFF` (shadow) | `#334155` (slate-700) |
| `color.surface.input` | `#F1F5F9` (slate-100) | `#1E293B` |
| `color.surface.overlay` | `rgba(0,0,0,0.5)` | `rgba(0,0,0,0.7)` |

## Color Palette — Text

| Token | Light | Dark |
|-------|-------|------|
| `color.text.primary` | `#0F172A` (slate-900) | `#F1F5F9` (slate-100) |
| `color.text.secondary` | `#475569` (slate-600) | `#94A3B8` (slate-400) |
| `color.text.tertiary` | `#94A3B8` (slate-400) | `#64748B` (slate-500) |
| `color.text.inverse` | `#FFFFFF` | `#0F172A` |
| `color.text.disabled` | `#CBD5E1` (slate-300) | `#334155` (slate-700) |

## Color Palette — Border

| Token | Light | Dark |
|-------|-------|------|
| `color.border.default` | `#E2E8F0` (slate-200) | `#334155` (slate-700) |
| `color.border.focus` | `#0EA5E9` | `#0EA5E9` |
| `color.border.error` | `#EF4444` | `#F87171` |

---

## Typography

| Token | Size | Weight | Line Height | Usage |
|-------|------|--------|-------------|-------|
| `text.display` | 32px | 700 | 1.2 | Splash, onboarding title |
| `text.heading1` | 28px | 700 | 1.3 | Page titles |
| `text.heading2` | 22px | 600 | 1.35 | Section titles |
| `text.heading3` | 18px | 600 | 1.4 | Card titles |
| `text.body` | 16px | 400 | 1.5 | Default text |
| `text.bodySmall` | 14px | 400 | 1.5 | Secondary text |
| `text.caption` | 12px | 400 | 1.4 | Labels, timestamps |
| `text.button` | 16px | 600 | 1.2 | Button text |
| `text.overline` | 11px | 600 | 1.2 | Section labels (uppercase) |

**Font Family:** `Inter` (web), `SF Pro Text` (iOS), `Roboto` (Android)

---

## Spacing

| Token | Value | Usage |
|-------|-------|-------|
| `space.0` | 0px | Reset |
| `space.xs` | 4px | Tight spacing |
| `space.sm` | 8px | Icon padding, small gaps |
| `space.md` | 12px | Card internal padding |
| `space.lg` | 16px | Default padding |
| `space.xl` | 24px | Section gaps |
| `space.2xl` | 32px | Page margins |
| `space.3xl` | 48px | Hero sections |

---

## Border Radius

| Token | Value | Usage |
|-------|-------|-------|
| `radius.sm` | 4px | Small elements |
| `radius.md` | 8px | Cards, inputs |
| `radius.lg` | 12px | Modals, map overlays |
| `radius.xl` | 16px | Sheets |
| `radius.full` | 9999px | Pills, avatars |

---

## Shadows

| Token | Light | Dark |
|-------|-------|------|
| `shadow.sm` | `0 1px 2px rgba(0,0,0,0.06)` | `0 1px 2px rgba(0,0,0,0.3)` |
| `shadow.md` | `0 4px 12px rgba(0,0,0,0.08)` | `0 4px 12px rgba(0,0,0,0.4)` |
| `shadow.lg` | `0 8px 24px rgba(0,0,0,0.12)` | `0 8px 24px rgba(0,0,0,0.5)` |
| `shadow.map` | `0 2px 8px rgba(0,0,0,0.15)` | `0 2px 8px rgba(0,0,0,0.6)` |

---

## Icons

| Category | Library | Sizes |
|----------|---------|-------|
| Navigation | Lucide | 24px (default), 20px (small), 32px (large) |
| UI Actions | Lucide | 20px |
| Maps | Custom SVG | 28px markers, 48px vehicle |
| Brand | Custom SVG | 48px logo |

---

## Animations

| Token | Duration | Easing | Usage |
|-------|----------|--------|-------|
| `anim.fast` | 150ms | `ease-out` | Button press, toggle |
| `anim.normal` | 250ms | `ease` | Expand card, sheet |
| `anim.slow` | 400ms | `ease-in-out` | Page transition, modal |
| `anim.map` | 600ms | `linear` | Map camera move |
| `anim.pulse` | infinite | `ease-in-out` | Loading indicator |

---

## Responsive Breakpoints

| Token | Value | Usage |
|-------|-------|-------|
| `breakpoint.mobile` | 0-767px | Mobile-first (phones) |
| `breakpoint.tablet` | 768-1023px | Tablets, small laptops |
| `breakpoint.desktop` | 1024px+ | Admin/dispatcher dashboards |
| `breakpoint.wide` | 1440px+ | Ultra-wide dashboards |

---

## Map-Specific Tokens

| Token | Value | Usage |
|-------|-------|-------|
| `map.bg` | `#E8EAEC` (light) / `#1E293B` (dark) | Map background |
| `map.route` | `#0EA5E9` | Active route line |
| `map.routeCompleted` | `#CBD5E1` | Traveled portion |
| `map.driverPin` | `#10B981` | Driver location pin |
| `map.riderPin` | `#0EA5E9` | Rider location pin |
| `map.destinationPin` | `#EF4444` | Destination pin |
| `map.searchRadius` | `rgba(14,165,233,0.15)` | Search circle fill |
| `map.surgeZone` | `rgba(245,158,11,0.2)` | Surge pricing zone |
