---
title: UberCole Screen Registry
status: draft
last_updated: 2026-07-11
---

# UberCole Screen Registry

Complete inventory of every screen across all 4 applications. Each screen documents: purpose, user flow, dependencies, states, and navigation.

---

## Rider Mobile App

| ID | Screen | Purpose | Dependencies | States |
|----|--------|---------|-------------|--------|
| R-001 | Splash | App initialization, token check | Auth service | loading → auth-check → redirect |
| R-002 | Onboarding | Introduce app features (3 slides) | None | swipe → done |
| R-003 | Login | Email/phone + password login | Auth API | idle → loading → error → success |
| R-004 | Register | Create rider account | Auth API | idle → loading → error → success |
| R-005 | Forgot Password | Reset password via email | Auth API | idle → loading → success |
| R-006 | Home / Map | Set pickup, search destination, request ride | Maps, Pricing, Matching | idle → searching → selecting-dest → confirming |
| R-007 | Search Location | Search and select a place on map | Photon, Maps | idle → searching → results → selected |
| R-008 | Ride Options | Select vehicle type (economy, premium, etc.) | Pricing API | idle → loading → results |
| R-009 | Fare Estimate | Show estimated price breakdown | Pricing API | loading → success → error |
| R-010 | Waiting for Driver | Show driver matching status, ETA | Matching, Realtime | searching → matched → driver-approaching |
| R-011 | Trip in Progress | Live map, driver tracking, ETA | Realtime, Maps | active → nearing-dest → arriving |
| R-012 | Trip Summary | Fare breakdown, rating prompt | Payments, Ratings | loading → success → rating |
| R-013 | Rate Driver | 5-star + comment | Ratings API | idle → submitted |
| R-014 | Trip History | Past trips list and details | Trips API | loading → results → detail |
| R-015 | Wallet | Balance, top-up, transaction history | Wallet API | loading → loaded → empty |
| R-016 | Top-Up Wallet | Add funds to wallet | Wallet, Payments | idle → processing → success → error |
| R-017 | Promotions | List promo codes and offers | Promotions API | loading → results → empty |
| R-018 | Support | Help center, contact, FAQ | Support API | loading → categories → article → contact |
| R-019 | Chat with Driver | In-trip messaging | Messaging, Realtime | active → offline |
| R-020 | Profile | User info, edit, settings | Users API | loading → loaded |
| R-021 | Settings | Language, notifications, dark mode | Local settings | loaded |
| R-022 | Notifications | Push notification history | Notifications API | loading → results → empty |
| R-023 | Saved Places | Home, work, custom saved locations | Maps, Users API | loading → results → edit → saved |

## Driver Mobile App

| ID | Screen | Purpose | Dependencies | States |
|----|--------|---------|-------------|--------|
| D-001 | Splash | App init, token check | Auth service | loading → auth-check → redirect |
| D-002 | Login | Driver email/phone + password | Auth API | idle → loading → error → success |
| D-003 | Register | Driver onboarding (personal + vehicle info) | Auth, Users, Vehicles API | multi-step → idle → loading → success |
| D-004 | Document Upload | License, insurance, vehicle photos | MinIO, Auth API | idle → uploading → pending → verified |
| D-005 | Dashboard / Home | Online/offline toggle, stats overview | Realtime, Analytics | offline → online → idle |
| D-006 | Map / Available Rides | See nearby ride requests | Maps, Matching, Realtime | online → request-incoming → accept/decline |
| D-007 | Incoming Ride Request | Accept/declide incoming ride popup | Matching API | incoming → accepted/rejected → navigating |
| D-008 | Navigate to Pickup | Navigation to rider location | OSRM, Maps | navigating → arrived → waiting |
| D-009 | Trip in Progress | Navigation to destination, trip details | OSRM, Maps, Realtime | active → nearing → arrived → complete |
| D-010 | Trip Summary | Earnings, trip details | Payments, Analytics | loading → success |
| D-011 | Rating Rider | Rate rider after trip | Ratings API | idle → submitted |
| D-012 | Earnings | Daily/weekly/monthly earnings | Analytics API | loading → chart → breakdo wn |
| D-013 | Earnings Detail | Individual ride breakdown | Analytics, Payments | loading → success |
| D-014 | Trip History | Past trips list | Trips API | loading → results → detail |
| D-015 | Wallet | Earnings balance, withdrawal | Wallet API | loading → loaded |
| D-016 | Withdraw | Request payout to bank account | Wallet, Payments | idle → processing → success → error |
| D-017 | Vehicle Info | Vehicle details, photos | Vehicles API | loading → loaded → edit |
| D-018 | Profile | Driver info, documents status | Users API | loading → loaded |
| D-019 | Settings | Online/offline schedule, language, dark mode | Local settings | loaded |
| D-020 | Support | Help center, contact support | Support API | loading → categories → contact |

## Admin Web Dashboard

| ID | Screen | Purpose | Dependencies | States |
|----|--------|---------|-------------|--------|
| A-001 | Login | Admin authentication | Auth API | idle → loading → success → error |
| A-002 | Dashboard | KPIs, charts, real-time overview | Analytics, Realtime | loading → loaded |
| A-003 | User Management | List, search, suspend, edit riders | Users API | loading → table → detail → edit |
| A-004 | Driver Management | List, approve, suspend, edit drivers | Drivers, Users API | loading → table → detail → review → approve/reject |
| A-005 | Driver Approval | Review driver documents and approve/reject | MinIO, Drivers API | loading → review → decision |
| A-006 | Vehicle Management | Vehicle list, verify, edit | Vehicles API | loading → table → detail |
| A-007 | Trip Management | Live trips + history, filters, map view | Trips, Realtime, Maps | loading → table → detail → map |
| A-008 | Pricing Management | View/edit pricing rules, surge zones | Pricing API | loading → edit → saved |
| A-009 | Promotions | Create, edit, list promo codes | Promotions API | loading → list → create → saved |
| A-010 | Payments & Transactions | Transaction list, refunds, reports | Payments API | loading → table → detail → refund |
| A-011 | Wallet & Payouts | Driver payouts, rider wallet balances | Wallet API | loading → table → process-payout |
| A-012 | Reports & Analytics | Revenue, trips, user growth charts | Analytics API | loading → date-range → charts |
| A-013 | Support Dashboard | Support tickets, assign, resolve | Support API | loading → queue → ticket → resolve |
| A-014 | Support Chat | Live chat with users/drivers | Messaging, Realtime | active → resolved |
| A-015 | Notifications | Push notification panel, send broadcasts | Notifications API | compose → send → history |
| A-016 | Content Management | Banners, announcements | Content API | loading → list → edit → published |
| A-017 | Settings | Platform settings, configs | Admin API | loading → edit → saved |
| A-018 | Audit Log | Admin action history, track changes | Admin API | loading → table → detail |

## Dispatcher Web Dashboard

| ID | Screen | Purpose | Dependencies | States |
|----|--------|---------|-------------|--------|
| DS-001 | Login | Dispatcher authentication | Auth API | idle → loading → success → error |
| DS-002 | Dispatch Map | Live map of all drivers and active rides | Maps, Realtime, Matching | loading → active-dispatch |
| DS-003 | Active Rides | List of all in-progress trips with driver/rider info | Trips, Realtime | loading → table → detail |
| DS-004 | Ride Assignment | Manual outo-match driver to a ride request | Matching, Drivers API | select-driver → assign → success/error |
| DS-005 | Driver Queue | Available drivers by zone with status | Realtime, Drivers API | loading → table → filter |
| DS-006 | Zone Management | Define/edit demand zones, surge zones | Maps, Pricing API | loading → map → add-zone → saved |
| DS-007 | Fleet Overview | Driver availability heat map, capacity | Analytics, Maps | loading → heatmap → detail |
| DS-008 | Driver Chat | Direct chat with drivers | Messaging, Realtime | active → resolved |
| DS-009 | Incidents | List active incidents, reassign trips | Trips, Support API | loading → queue → resolve |
| DS-010 | Reports | Dispatcher shift reports, performance | Analytics API | loading → date-range → report |

---

## Screen State Summary

Every screen must implement these 10 states:

| State | Description |
|-------|-------------|
| ✓ Default / Idle | Normal interactive state |
| ✓ Loading | Skeleton or spinner while data loads |
| ✓ Empty | No data available, show illustration + CTA |
| ✓ Error | Error message + retry action |
| ✓ Success | Confirmation feedback |
| ✓ Offline | Lost connection, show cached data + banner |
| ✓ Dark mode | Full dark theme variant |
| ✓ Light mode | Full light theme variant |
| ✓ Mobile responsive | Optimized for phone screens |
| ✓ Tablet/Desktop responsive | Optimized for larger screens (admin/dispatcher) |
