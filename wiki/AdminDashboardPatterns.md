# Admin Dashboard Patterns — Industry Research vs UberCole

Research: enterprise/ops admin dashboard patterns of ride-hailing platforms (Uber Business/Central, Grab, Yassir, Careem, DiDi/inDrive, plus ride-hailing fleet-management vendors). Compared against UberCole's current `admin-web` (20 pages) and backend admin routes. Date: 2026-08-11.

## 1. Research summary (sources)

- **Uber Central / Uber for Business** (uber.com/us/en/business/products/central/) — coordinators arrange rides for guests (no app required), schedule rides up to 30 days out, recurring/multi-stop shared rides, monitor in-progress & upcoming rides on one dashboard, message the driver per-trip, memos/notes to driver, spend reports & monthly statements, "Request Support" on past rides.
- **White Label Fox — Taxi App Admin Panel Workflow** (whitelabelfox.com/taxi-app-admin-panel/) — canonical module inventory: dashboard KPIs, manage riders (block, add/edit/remove), manage drivers (statements, online status, un-approved driver queue), rides (scheduled & cancelled views with reason), **manual booking** (admin books a ride for a user + assigns nearest driver), vehicle-type management (cost/km, on/off), earning reports (driver commission vs admin commission), configurable required documents, reviews & ratings per ride, **God's View live driver map**, promo codes (type/limit/expiry), mass push notifications, general settings (branding, app links, payment keys).
- **Safee — Ride-Hailing Fleet Management** (safee.com/ride-hailing-fleet-management/) — driver availability dashboard (active/busy/idle/offline), idle-time measurement by driver/zone/shift, geofenced priority zones (airports/hotels: dwell time, unauthorized exit), **cancellation review with evidence** (distance-to-pickup, driver location at assignment, time-to-cancel, prior pattern), complaint documentation linked to trip GPS timestamps, role-based access for dispatch/HR/safety, revenue per driver/vehicle/zone, scheduled fleet reports.
- **Yelowsoft — Driver Management** (yelowsoft.com/features/driver-management/) — multi-step KYC onboarding (submit → review → approve → activate), configurable doc types per market, **document-expiry alerts + auto-suspension on expiry**, **performance scorecards** (rating, acceptance, cancellation, on-time arrival, trips) that **feed dispatch priority**, low-performer alerts, incentive rules (trip-count, peak-hour, rating milestones, streaks) auto-credited to wallet, duty status/shift scheduling, driver wallet (cash deposits, minimum-balance → offline), **payout schedules (daily/weekly/on-demand) + exportable settlement reports** by date/zone/driver.
- **Careem — Captain Terms & ops** (careem.com/fr/captain-terms-rides/; valueappz business-model analysis) — platform may immediately terminate/deny access; captain verification; admin holds full operational control via a single dashboard (fleet, trips, payments, driver lifecycle).
- **DiDi / inDrive / Grab** (didiglobal.com news; indrive.com legal; search results) — DiDi emphasizes fair **dispute resolution & arbitration** plus dispatch/pricing upgrades; inDrive: driver wallet top-ups, cashless payments, driver-set pricing; Grab: driver suspension/disciplinary action escalation and partner KYC via its ops centre (note: "GrabAdmin" is an unrelated India 3PL — use Grab's Partner Centre patterns instead).

## 2. Key interaction patterns observed

1. **Suspensions**: temporary/permanent + required reason + auto-escalation (3 temp → permanent) + appeal/review + document-expiry-driven auto-suspend; lift/reactivate always audited.
2. **Document verification**: per-document approve/reject with reason, revocation, expiry monitoring, configurable document types, approval pipeline stages (submit→review→approve→activate).
3. **Performance scorecards**: rating + acceptance + cancellation + on-time + complaints in one panel, wired into dispatch priority, low-performer alerts, coaching notes/flags.
4. **Manual dispatch override**: admin books rides for users (no app required), assigns a specific driver, adds driver notes, monitors live progress.
5. **Settlements/payouts**: per-driver/per-merchant balances, payout scheduling (daily/weekly/on-demand), payout batches, clawbacks, exportable settlement reports; driver wallet with minimum-balance thresholds.
6. **Broadcast targeting**: role/city/segment filters, scheduled sends, deep links; promo codes with usage limits and expiry.
7. **Audit trails**: every admin action logged (who/what/when/changes), filterable and exportable, plus role-based access separation (super admin/ops/finance/support).

## 3. Gap table — Capability | UberCole current state (page + endpoints) | Industry pattern | Gap & severity

| Capability | UberCole current state | Industry pattern | Gap |
|---|---|---|---|
| User management | `users` page; GET/PATCH `/admin/users`, suspend, ban/unban, `admins` page | Full profiles w/ ride history, block categories, ride history drill-down | Partial · Low |
| KYC / verification | `verification` page (per-doc approve/reject w/ reason, viewer); `/verification/queue`, approve/reject; driver approve | Expiry alerts, **auto-suspend on doc expiry**, configurable doc types, revocation | Partial · **Medium** |
| Fleet / vehicles | No vehicle page; vehicles only read in driver drawer; no CRUD | Vehicle types, cost/km, assignment, inspection, on/off (White Label Fox) | **Absent · High** |
| Trips / orders | `trips` page (list + status filter only); GET `/admin/trips` | Trip detail, scheduled/cancelled views w/ reason, live monitoring | Partial · **Medium** |
| Manual dispatch / booking | **None** | Admin books ride for user + assigns nearest driver + driver notes (Uber Central, WLF) | **Absent · High** |
| Payments | `payments` page: ledger + full refund only; `/admin/payments`, `/payments/:id/refund` | Refunds (full/partial), dispute flagging, chargebacks | Partial · Medium |
| Settlements / payouts | Only `driverPayoutDay` setting (settings page); no balances/batches | Per-driver/per-merchant balances, payout schedules, **batches**, **clawbacks**, exportable settlement reports (Yelowsoft) | **Absent · Critical** |
| Disputes / support | `support` page (tickets: reply/resolve); payments have DISPUTED status, not actionable | Ticket queue + trip-evidence-linked dispute resolution & arbitration (DiDi) | Partial · **Medium** |
| Surge / pricing | `surge-zones` page (GeoJSON text CRUD, multiplier); `pricing` page (rules CRUD) | Geofenced map-based surge editing, dynamic pricing, cancellation fees | Partial · Medium |
| Promotions / incentives | `promotions` page (promo-code CRUD, toggle) | Promo codes + **driver incentive rules** (trip-count, peak-hour, streak) auto-credited | Partial · **Medium** |
| Notifications / broadcast | `notifications` page: role (RIDER/DRIVER/ALL) + audience (ACTIVE/ALL); `/admin/notifications/broadcast` | Segment by **city/segment**, scheduled sends, deep links | Partial · **Medium** |
| Analytics / reports | `analytics` page + `/admin/analytics`, `/admin/stats` (KPIs, daily series, breakdowns) | Revenue per driver/vehicle/zone, scheduled & exportable fleet reports (Safee) | Partial · **Medium** |
| Audit / logs | `audit-log` page (filters: admin/resource/action); `/admin-ext/audit-logs` | Export, change-diff views, IP/device capture | Partial · Low |
| Driver performance scorecard | Drawer shows rating/trips/acceptance/cancellation; GET `/drivers/:id/performance` | Live scorecard (rating, acceptance, cancellation, on-time, complaints) feeding **dispatch priority**, low-performer alerts, **coaching notes/flags** | Partial · **High** |
| Driver suspensions | Temp/permanent + reason + auto-escalation (3→permanent), lift; `/drivers/:id/suspend`, `lift-suspension` | + appeal workflow, document-expiry-driven auto-suspend | Strong · No (appeal: Low) |
| Merchant management | **None** (merchant-mobile exists; no admin module) | Merchant onboarding/KYC, **commission review**, payouts, catalog moderation | **Absent · High** |
| Bulk actions | **None** | Bulk suspend, bulk doc approval, batch payouts | **Absent · Medium** |
| Live ops map (God's view) | Not in admin (dispatcher-web has maps) | Live driver map, zone coverage, geofence dwell/exit alerts | **Absent · Medium** |
| Cancellation management | Only `maxCancellationPerDay` setting; no review UI | Cancellation evidence review (who/why/pattern), cancellation fees | Partial · **Medium** |
| Admin RBAC | Single ADMIN role; `admins` page lists users only | Role-based access: super admin/ops/finance/support/safety, granular perms | **Absent · Medium** |
| Wallet / cash ops | `wallet-topups` page (confirm/reject); rider cash top-up | Driver wallet: min-balance threshold → offline, force top-ups, cash deposits | Partial · Low |
| SOS / incident response | `loyalty` page has SOS queue + acknowledge; `/admin/sos` | Live SOS monitoring queue | Present · None |
| Settings | `settings` page (commission, payout day, maintenance, support contact) | + branding, app links, payment keys, geo config | Partial · Low |

## 4. Top 10 admin capabilities to add (priority order)

1. **Settlement & payout engine** — per-driver/per-merchant balance ledgers, payout scheduling (daily/weekly/on-demand), batch payouts, clawbacks, CSV export. *(New module: settlement tables + admin page mirroring `payments`.)*
2. **Merchant management module** — merchant onboarding/KYC, commission review, payouts, catalog moderation. *(Reuse `verification` + `payments` patterns for the merchant role.)*
3. **Manual dispatch override / manual booking** — admin books a trip for a rider (no app) and assigns a specific driver. *(Reuse trip-creation service + dispatcher assignment.)*
4. **Driver performance scorecard page + coaching flags** — surface acceptance/cancellation/on-time/complaints/ratings as a scorecard, add driver notes & coaching flags, low-performer alerts. *(New page over existing `/drivers/:id/performance` + `DriverNote` table.)*
5. **Trip detail + cancellation review with evidence** — who cancelled, reason, distance-to-pickup, time-to-cancel, pattern history; cancellation-fee decisions. *(New trip-detail view + cancellation audit query.)*
6. **Vehicle/fleet management** — vehicle CRUD, per-vehicle type cost/km, vehicle assignment to drivers, inspection status. *(New module mirroring `drivers` CRUD.)*
7. **Dispute resolution workflow** — link disputes/complaints to trip evidence, assign resolver, arbitrate, execute refund/charge. *(Extend `payments` DISPUTED + `support` tickets into one flow.)*
8. **Broadcast targeting upgrade** — add city/segment filters, scheduled sends, deep-link payloads. *(Extend `/admin/notifications/broadcast` schema + scheduler.)*
9. **Admin RBAC** — roles (super/ops/finance/support) with granular permissions per route; two-person approval for money moves. *(New role/permission tables + extend `authorize()`.)*
10. **Document-expiry monitoring + auto-suspend** — scheduled job alerting admins and drivers on expiry; auto-suspend until renewal, configurable doc types. *(Cron + reuse suspension service.)*

Runners-up: bulk actions (suspend/approve/batch payouts), God's-view live map in admin, driver incentive rules (peak-hour/streak bonuses), geofenced map-based surge editing, suspension appeal workflow, scheduled rides admin view.
