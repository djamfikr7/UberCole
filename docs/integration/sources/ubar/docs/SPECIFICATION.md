# Ubar — Specification & Requirements

**Version:** 1.0 (Draft)
**Date:** 2026-06-21
**Author:** Product Management
**Status:** Approved for Build
**Target Release:** v1.0 (Mobile + Admin Web)

---

## 1. Product Overview

### 1.1 Mission
Ubar is a delivery-oriented e-commerce mobile application purpose-built for the Algerian market. It connects local customers to nearby shops via a COD-first (Cash on Delivery / *Paiement à la livraison*) shopping flow, with a wilaya/commune-aware delivery model and a lightweight admin dashboard for shop owners to manage inventory and orders in real time.

### 1.2 Target Users

| Segment | Description | Primary Need |
|---|---|---|
| Algerian consumers | Urban and peri-urban shoppers in all 58 wilayas; mixed bilingual (Arabic/French) | A simple, trustworthy way to shop online without needing a bank card |
| Shop owners / Admins | Small to mid-sized local merchants selling groceries, household goods, electronics, or fashion | A real-time catalog, order, and inventory management tool accessible from any browser |
| Delivery couriers (read-only, v1) | Internal or third-party couriers fulfilling confirmed orders | Receive order details and status updates (future integration, see §10) |

### 1.3 Why This App Exists

Algeria's e-commerce landscape remains fragmented for three structural reasons:

1. **Low card penetration.** CIB and EDAHABIA cards are issued by Algerian banks, but adoption is concentrated in salaried urban users. The majority of consumers are unbanked or underbanked and cannot complete an online card payment. Cash on Delivery is the dominant payment method, accounting for the overwhelming majority of online transactions.
2. **Geographic fragmentation.** Delivery is wilaya/commune-bound. National shipping aggregators do not cover the long tail of communes reliably. Pricing and ETA must be address-aware.
3. **Trust deficit.** Consumers want local-language support (Arabic and French), local phone verification (+213), local currency display (DZD), and a familiar COD checkout.

Ubar addresses these gaps with a COD-first checkout, full bilingual UI, +213 phone identity, address-aware delivery fees, and a free-tier Supabase backend that keeps the cost of operation sustainable for a small business.

### 1.4 Product Surfaces

- **Mobile app** (React Native + Expo + Expo Router) for customers.
- **Admin web app** (React + Vite + TypeScript) for shop owners/staff.
- **Backend** (Supabase: Postgres, Auth, Storage, Realtime, Edge Functions) shared by both.

---

## 2. Goals & Non-Goals

### 2.1 Goals (v1.0)

| ID | Goal | Success Measure |
|---|---|---|
| G-01 | Real-time product catalog visible to customers | New products appear in mobile app within 2 seconds of admin publish (Realtime channel) |
| G-02 | COD-first checkout with no card capture | 100% of v1 orders are completed without any payment-method step beyond shipping address + phone |
| G-03 | Wilaya/commune-aware delivery pricing | Delivery fee is calculated from the customer's wilaya + commune using a lookup table |
| G-04 | Bilingual UI (French + Arabic) with RTL support for Arabic | All user-facing strings exist in both locales; layout flips for Arabic |
| G-05 | Role-based admin (customer / admin) via Supabase Auth + RLS | Customers cannot read or mutate admin-only tables |
| G-06 | Order lifecycle tracked end-to-end | Every order moves through a documented state machine with timestamps |
| G-07 | Free-tier sustainability | Entire stack runs on Supabase free tier + Expo free tier + Vercel/Netlify free tier for admin |

### 2.2 Non-Goals (v1.0)

- **Stripe or any card-based online payment.** Replaced by Cash on Delivery. No PCI surface area.
- **International shipping.** Algeria-only.
- **Multi-currency.** Single currency: Algerian Dinar (DZD), displayed as `1 200 DA` (French locale `fr-DZ`).
- **Vendor self-onboarding.** Admin accounts are seeded manually by the platform operator in v1.0. No public signup flow for merchants.
- **Native courier dispatch app.** Couriers receive orders via a shared link/SMS in v1; a dedicated courier app is post-v1.
- **Loyalty, rewards, coupons, gift cards.** Reserved for v1.1+.

---

## 3. Personas

### 3.1 Chahinez — Primary Customer

| Attribute | Value |
|---|---|
| Age | 28 |
| Location | Kouba, Algiers (Wilaya 16) |
| Occupation | Public-sector administrative employee |
| Languages | French (fluent), Arabic (fluent) |
| Phone | +213 5XX XX XX XX (Mobilis or Djezzy prepaid) |
| Bank account | CIB card, but rarely used online; trusts COD more |
| Tech comfort | High — uses Instagram, WhatsApp, mobile banking |
| Pain points | Refused COD by smaller Instagram shops; worried about fake listings; wants delivery to her commune without calling to confirm |
| Jobs to be done | Browse a small, curated catalog; pay cash at the door; receive a clear receipt in DA |

### 3.2 Karim — Admin / Shop Owner

| Attribute | Value |
|---|---|
| Age | 41 |
| Location | Oran (Wilaya 31) |
| Occupation | Mid-sized household goods shop owner; 3 staff |
| Languages | Arabic (primary), French (working proficiency) |
| Phone | +213 6XX XX XX XX (Djezzy postpaid) |
| Devices | Laptop (Windows 11) + Android phone |
| Tech comfort | Medium — WhatsApp Business, basic spreadsheets |
| Pain points | Pen-and-paper + WhatsApp photo catalog; loses orders, double-books stock |
| Jobs to be done | Upload products and photos in minutes; see orders in real time; mark out for delivery; track COD cash |

---

## 4. Functional Requirements

Priority: **P0** = blocking, **P1** = should ship, **P2** = nice-to-have.

### 4.1 Auth (Mobile)

| ID | Description | Acceptance Criteria | Priority |
|---|---|---|---|
| FR-AUTH-001 | Customer signup with email + password | Account created in `auth.users`; profile row inserted with `role='customer'` via Postgres trigger; redirect to home. | P0 |
| FR-AUTH-002 | Customer login | Valid credentials yield a Supabase session in AsyncStorage; role read from `profiles`; invalid credentials show French/Arabic error. | P0 |
| FR-AUTH-003 | Logout | Clears session; returns to auth screen. | P0 |
| FR-AUTH-004 | Password reset | Sends Supabase reset link; reset flow returns user logged in. | P1 |
| FR-AUTH-005 | Session persistence | Relaunch honors valid stored session; expired sessions redirect to login without crash. | P0 |
| FR-AUTH-006 | Admin login (separate route) | Admin signs in on web app; same Supabase Auth; route guard requires `role='admin'`. | P0 |

### 4.2 Catalog (Mobile)

| ID | Description | Acceptance Criteria | Priority |
|---|---|---|---|
| FR-CAT-001 | Browse product list | Paginated list (page size 20); card shows image, name, price in DZD, stock badge. | P0 |
| FR-CAT-002 | Product detail | Image carousel, description, price, stock, "Add to cart" CTA. | P0 |
| FR-CAT-003 | Category filter | Horizontal chip row; empty categories show empty state. | P1 |
| FR-CAT-004 | Search | Filters by name + description (case-insensitive); under 500 ms for 1k products. | P1 |
| FR-CAT-005 | Real-time catalog updates | New product appears within 2s via Realtime channel. | P2 |
| FR-CAT-006 | Out-of-stock display | `stock=0` shows "Rupture" badge and disables Add to Cart. | P0 |
| FR-CAT-007 | Localized strings | `name_fr`, `name_ar`, `desc_fr`, `desc_ar`; fallback to French. | P0 |

### 4.3 Cart (Mobile)

| ID | Description | Acceptance Criteria | Priority |
|---|---|---|---|
| FR-CART-001 | Add to cart | Authenticated user adds product qty 1–99; row written to `cart_items`. | P0 |
| FR-CART-002 | View cart | Lists items, quantities, line totals, grand total in DZD. | P0 |
| FR-CART-003 | Update quantity | Increment/decrement; qty 0 removes row; cannot exceed `product.stock`. | P0 |
| FR-CART-004 | Remove item | Swipe-to-delete or trash icon. | P0 |
| FR-CART-005 | Cart persistence | Server-side; survives app restarts. | P0 |
| FR-CART-006 | Empty cart state | CTA back to catalog. | P1 |

### 4.4 Checkout (Mobile, COD)

| ID | Description | Acceptance Criteria | Priority |
|---|---|---|---|
| FR-CHK-001 | COD-only payment method | Single option: "Paiement à la livraison"; no card form anywhere. | P0 |
| FR-CHK-002 | Address selection | Select or add delivery address (wilaya, commune, street, building, notes) + +213 phone. | P0 |
| FR-CHK-003 | Delivery fee calculation | Server-side Edge Function using `(wilaya_id, commune_id)` lookup. | P0 |
| FR-CHK-004 | Order summary | Items, subtotal, delivery fee, grand total in DZD `fr-DZ`. | P0 |
| FR-CHK-005 | Place order | Single RPC inserts `orders` + `order_items`, decrements stock, clears cart; state `pending`; in-app confirmation. | P0 |
| FR-CHK-006 | Stock guard at checkout | If product went OOS, blocking alert + redirect to cart. | P0 |

### 4.5 Orders (Mobile)

| ID | Description | Acceptance Criteria | Priority |
|---|---|---|---|
| FR-ORD-001 | Order history | "My Orders" lists user's orders, newest first; row shows number, date, total, status badge. | P0 |
| FR-ORD-002 | Order detail | Items, totals, address, phone, current status with timestamp. | P0 |
| FR-ORD-003 | Cancel order (pending only) | User can cancel while `pending`; stock restored; after `confirmed` not allowed from mobile. | P1 |
| FR-ORD-004 | Status updates | Customer sees new status on next open (Realtime optional v1; polling OK). | P1 |

### 4.6 Profile (Mobile)

| ID | Description | Acceptance Criteria | Priority |
|---|---|---|---|
| FR-PROF-001 | View profile | Name, email, phone; phone editable, email read-only. | P0 |
| FR-PROF-002 | Edit profile | Updates `profiles`. | P1 |
| FR-PROF-003 | Language toggle | Français / العربية picker; persists in AsyncStorage. | P0 |
| FR-PROF-004 | Logout | Clears session. | P0 |

### 4.7 Address Book (Mobile)

| ID | Description | Acceptance Criteria | Priority |
|---|---|---|---|
| FR-ADDR-001 | List addresses | Saved addresses with default marker. | P0 |
| FR-ADDR-002 | Add address | Wilaya (58), commune (cascades), street, building, notes; phone matches `^0[5-7]\d{8}$`. | P0 |
| FR-ADDR-003 | Edit/delete | Edit/delete any address not used by non-cancelled order. | P1 |
| FR-ADDR-004 | Default address | First added = default; user can promote another. | P1 |

### 4.8 Admin: Products

| ID | Description | Acceptance Criteria | Priority |
|---|---|---|---|
| FR-ADM-P-001 | List products | All products with stock, price, category, status. | P0 |
| FR-ADM-P-002 | Create product | Form: name_fr, name_ar, desc_fr, desc_ar, price, stock, category, images (1–5); save inserts row + uploads to `product-images` bucket. | P0 |
| FR-ADM-P-003 | Edit product | All fields editable; price/stock changes propagate via Realtime. | P0 |
| FR-ADM-P-004 | Delete/deactivate | Soft-delete via `is_active=false` preferred; hard delete only if no order references it. | P0 |
| FR-ADM-P-005 | Image upload | Drag-drop or file picker; stored in Supabase Storage; mobile fetches via public URL. | P0 |
| FR-ADM-P-006 | Categories | Admin CRUDs categories (name_fr, name_ar, slug). | P1 |

### 4.9 Admin: Orders

| ID | Description | Acceptance Criteria | Priority |
|---|---|---|---|
| FR-ADM-O-001 | Order queue | Real-time list, newest first, filterable by status; new orders via Realtime + visual cue. | P0 |
| FR-ADM-O-002 | Order detail | Customer name, phone, address, items, totals, notes. | P0 |
| FR-ADM-O-003 | Status transitions | `pending→confirmed`, `confirmed→out_for_delivery`, `out_for_delivery→delivered`; each writes `order_status_history`. | P0 |
| FR-ADM-O-004 | Cancel order | Admin cancels any not in `delivered`; stock restored; reason recorded. | P0 |
| FR-ADM-O-005 | Mark COD collected | On `delivered`, confirm "Cash collected: <amount> DA" → writes `cod_collected_at` + `cod_amount`. | P0 |
| FR-ADM-O-006 | Export CSV | Filtered orders to CSV for daily reconciliation. | P2 |

### 4.10 Admin: Users

| ID | Description | Acceptance Criteria | Priority |
|---|---|---|---|
| FR-ADM-U-001 | List users | All profiles with role, created_at, order count; search by email/name. | P1 |
| FR-ADM-U-002 | Promote to admin | Set `role='admin'`; action logged. | P2 |
| FR-ADM-U-003 | Deactivate user | `is_active=false`; user cannot log in. | P2 |

---

## 5. Non-Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Performance | Mobile cold start < 3s on mid-range Android; catalog FCP < 1.5s on 4G. |
| NFR-02 | Performance | Admin TTI < 2s on broadband; Realtime latency for new orders < 2s. |
| NFR-03 | Security | RLS on all Supabase tables; customers read only public data; mutate only their own rows. |
| NFR-04 | Security | No card data on Ubar (COD-only). Passwords via Supabase Auth (bcrypt + JWT). Storage RLS. |
| NFR-05 | Security | Admin routes guarded client + server (RLS). |
| NFR-06 | Offline | Mobile shows cached product list offline; cart writes queued; checkout blocked offline. |
| NFR-07 | Accessibility | WCAG AA contrast; ≥44×44 pt touch targets; screen reader labels. |
| NFR-08 | Localization | Strings in `locales/fr.json` + `locales/ar.json`; Arabic RTL; DZD hardcoded; dates `fr-DZ`/`ar-DZ`. |
| NFR-09 | Observability | Sentry (free tier) for mobile errors; every state transition logged to `order_status_history`. |
| NFR-10 | Data retention | Orders retained indefinitely (legal). Soft-deleted products purged after 90 days via cron Edge Function. |
| NFR-11 | Scalability | Support up to 5 000 MAU and 500 orders/day on Supabase free tier (DB < 500 MB; < 200 concurrent Realtime). |
| NFR-12 | Compatibility | iOS 15+, Android 8+ (Expo SDK 51). Admin: evergreen Chrome/Edge/Firefox/Safari. |
| NFR-13 | Compliance | Clear DZD pricing; seller ID; right to cancel `pending` order. Tax invoice deferred (see §10). |

---

## 6. Data Model (High Level)

All tables in `public` schema of Supabase Postgres. RLS on every table.

| Table | Purpose | Key Columns | Relations |
|---|---|---|---|
| `profiles` | Extends `auth.users` | `id` (FK auth.users), `full_name`, `phone` (validated +213), `role` (`customer`/`admin`), `preferred_locale` (`fr`/`ar`), `is_active` | 1:1 with auth.users |
| `wilayas` | 58 provinces (seeded) | `id`, `code`, `name_fr`, `name_ar` | parent of `communes` |
| `communes` | Cities (~1.5k, seeded) | `id`, `wilaya_id` (FK), `name_fr`, `name_ar`, `delivery_fee_dzd` | belongs to wilayas |
| `categories` | Product taxonomy | `id`, `slug`, `name_fr`, `name_ar`, `sort_order` | parent of products |
| `products` | Catalog | `id`, `category_id` (FK), `name_fr`, `name_ar`, `desc_fr`, `desc_ar`, `price_dzd` (int), `stock` (int), `is_active`, timestamps | has many product_images, order_items, cart_items |
| `product_images` | Up to 5 images | `id`, `product_id` (FK), `storage_path`, `sort_order`, `is_cover` | belongs to products |
| `cart_items` | Persistent cart | `id`, `user_id` (FK), `product_id` (FK), `quantity` (1–99); UNIQUE(user_id, product_id) | belongs to profiles, products |
| `addresses` | Delivery addresses | `id`, `user_id` (FK), `label`, `wilaya_id` (FK), `commune_id` (FK), `street`, `building`, `notes`, `phone`, `is_default` | belongs to profiles, wilayas, communes |
| `orders` | Order header | `id`, `user_id` (FK), `address_id` (FK), `subtotal_dzd`, `delivery_fee_dzd`, `total_dzd`, `status`, `payment_method` (`cod`), `cod_amount`, `cod_collected_at`, `cancel_reason`, `placed_at`, `delivered_at` | has many order_items, order_status_history |
| `order_items` | Line items | `id`, `order_id` (FK), `product_id` (FK), `product_name_snapshot`, `unit_price_dzd`, `quantity` | belongs to orders |
| `order_status_history` | Audit trail | `id`, `order_id` (FK), `from_status`, `to_status`, `changed_by` (FK profiles), `changed_at`, `note` | belongs to orders |

### 6.1 RLS Policy Summary

| Table | Role | Allowed |
|---|---|---|
| `profiles` | customer | SELECT/UPDATE own |
| `profiles` | admin | full |
| `wilayas`, `communes`, `categories` | any auth | SELECT |
| `products`, `product_images` | any auth | SELECT where is_active=true |
| `products`, `product_images` | admin | full |
| `cart_items` | customer | full on own |
| `cart_items` | admin | full |
| `addresses` | customer | full on own |
| `addresses` | admin | SELECT only |
| `orders`, `order_items`, `order_status_history` | customer | SELECT own |
| `orders`, `order_items`, `order_status_history` | admin | full |

Helper SQL function `is_admin()` reads `profiles.role` for `auth.uid()` and is used in admin RLS policies.

---

## 7. Order State Machine

| State | Description | Entered by | Next states |
|---|---|---|---|
| `pending` | Order just placed | customer (checkout) | `confirmed`, `cancelled` |
| `confirmed` | Admin accepted | admin | `out_for_delivery`, `cancelled` |
| `out_for_delivery` | Courier has package | admin | `delivered`, `cancelled` |
| `delivered` | Handed over; COD collected | admin | terminal |
| `cancelled` | Aborted; stock restored | customer (while pending), admin | terminal |

```mermaid
stateDiagram-v2
    [*] --> pending: Place order (mobile)
    pending --> confirmed: Admin accepts
    pending --> cancelled: Customer or admin cancels
    confirmed --> out_for_delivery: Admin marks dispatched
    confirmed --> cancelled: Admin cancels
    out_for_delivery --> delivered: COD collected
    out_for_delivery --> cancelled: Admin cancels (failed delivery)
    delivered --> [*]
    cancelled --> [*]
```

**Invariants:**
- Only admin may transition `pending→confirmed`, `confirmed→out_for_delivery`, `out_for_delivery→delivered`.
- Only owning customer may cancel a `pending` order.
- Stock decremented atomically in the same RPC that creates `orders`/`order_items`.
- On `cancelled`, stock restored for all `order_items`.
- Every transition writes to `order_status_history`.

---

## 8. API Surface (High Level)

Ubar has no custom backend. Mobile and admin talk to Supabase directly:

- **Supabase Auth** for signup/login/logout/password reset/JWT.
- **PostgREST** for typed CRUD on every table in §6.
- **Supabase Storage** for `product-images` and `avatars`.
- **Supabase Realtime** for `products` and `orders` channels.
- **Supabase Edge Functions** (Deno) for orchestration with server-only secrets:
  - `place_order` — validates cart, decrements stock, creates `orders`+`order_items`, clears cart, returns order id.
  - `transition_order_status` — validates transition, writes history, updates stock on cancel.
  - `compute_delivery_fee` — looks up `(wilaya_id, commune_id)`, returns fee.

### 8.1 Endpoint Groups (PostgREST)

| Resource | Mobile | Admin |
|---|---|---|
| `/profiles` | SELECT/UPDATE own | SELECT all; UPDATE role/is_active |
| `/wilayas`, `/communes`, `/categories` | SELECT | SELECT; categories CRUD |
| `/products`, `/product_images` | SELECT active | full CRUD + upload |
| `/cart_items` | full own | SELECT diagnostic |
| `/addresses` | full own | SELECT |
| `/orders`, `/order_items`, `/order_status_history` | SELECT own | full + status via Edge Function |

### 8.2 Storage

- `product-images`: public read, admin write.
- `avatars` (v1.1): private, signed URLs.

### 8.3 Realtime

- `products` — broadcast to all authed clients on insert/update/delete.
- `orders` — private channel filtered by `user_id = auth.uid()` (mobile); broadcast in full to admins.

---

## 9. Out of Scope (v1.0)

- Card payments (CIB/EDAHABIA online).
- International shipping.
- Multi-currency.
- Vendor self-onboarding.
- Native courier app.
- In-app chat.
- Loyalty, coupons, gift cards, referrals.
- Returns/refunds beyond stock restore on cancel.
- Push notifications (in-app banners only in v1).
- Tax-compliant invoice PDF.
- Multi-warehouse inventory.
- A/B testing.

---

## 10. Open Questions

| # | Question | Owner | Needed by |
|---|---|---|---|
| OQ-01 | Courier integration: in-house vs partner (ZR Express, Maystro, Yalidine) vs manual SMS handoff? | Ops Lead | Before FR-ADM-O-003 ships |
| OQ-02 | SMS provider for +213 (Twilio, Unifonic, Mobilis/Djezzy bulk SMS)? Cost/SMS in DZD? | Backend | Before FR-CHK-005 confirmation SMS |
| OQ-03 | Expo Push Notifications vs SMS-only? When to prompt permission? | Mobile Lead | Before v1.0 release |
| OQ-04 | Return/refund flow: restore stock + mark cancelled post-delivery, or new `returned` state? | Ops + Product | Before public launch |
| OQ-05 | Mandatory fields for fiscally compliant Algerian invoice (timbre fiscal, registre de commerce)? Server-side PDF? | Legal/Finance | Before scaling beyond pilot |
| OQ-06 | Wilaya/commune data source (ONS, OPGG, GitHub lists)? Uniform per-commune fee or zone-based? | Product + Ops | Before FR-CHK-003 |
| OQ-07 | Image moderation policy (alcohol, pharma)? Manual only in v1? | Ops | Before v1.1 self-onboarding |

---

## 11. Glossary

| Term | Definition |
|---|---|
| **DZD** | Algerian Dinar (*Dinar algérien*). Displayed `1 200 DA` (`fr-DZ` locale, NBSP thousands separator, no decimals). |
| **COD** | Cash on Delivery. French: *Paiement à la livraison* (PAL). Customer pays courier in DZD cash on receipt. |
| **Wilaya** | Algerian administrative province (58 total), numeric code 01–58 (16=Alger, 31=Oran). |
| **Commune** | Smallest admin subdivision (city/town/village), belongs to one wilaya. |
| **RLS** | Row-Level Security. Postgres/Supabase feature restricting which rows a user can read/mutate. |
| **+213** | International dialing code for Algeria. Local numbers 10 digits, `0[5-7]\d{8}`. |
| **CIB** | *Carte Interbancaire* — Algerian domestic payment card. Limited online penetration. |
| **EDAHABIA** | Algérie Poste debit card. |
| **TanStack Query** | Server-state library (React Query) used by mobile + admin to cache/mutate Supabase queries. |

---

**End of Specification v1.0**
