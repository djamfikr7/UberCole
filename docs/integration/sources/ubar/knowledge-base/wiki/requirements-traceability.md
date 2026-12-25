---
tags: [synthesis, requirements, traceability, fr, nfr, mapping, spec]
sources: [youtube-tutorial-yumya.md]
created: 2026-06-21
updated: 2026-06-21
---

# Requirements Traceability

Maps every functional and non-functional requirement from [[SPECIFICATION]] to the file(s) implementing it. Updated as the code evolves; if a requirement is added or changed, update this page in the same commit.

Legend: ✅ implemented · ⏳ deferred to v1.1 (out of v1.0 scope)

## Mobile (Customer)

### Auth

| FR | Status | File(s) |
|---|---|---|
| FR-AUTH-001 Signup | ✅ | `mobile/app/(auth)/signup.tsx`, `mobile/src/lib/validators.ts` (signupSchema), `supabase/migrations/0001_init_schema.sql` (`handle_new_user` trigger) |
| FR-AUTH-002 Login | ✅ | `mobile/app/(auth)/login.tsx`, `mobile/src/store/auth.ts` |
| FR-AUTH-003 Logout | ✅ | `mobile/app/(tabs)/account.tsx`, `mobile/src/store/auth.ts` (`signOut`) |
| FR-AUTH-004 Password reset | ✅ | `mobile/app/(auth)/forgot-password.tsx` |
| FR-AUTH-005 Session persistence | ✅ | `mobile/src/lib/supabase.ts` (AsyncStorage) |
| FR-AUTH-006 Admin login (separate) | ✅ | `admin/src/pages/Login.tsx`, `admin/src/components/RoleGuard.tsx` |

### Catalog

| FR | Status | File(s) |
|---|---|---|
| FR-CAT-001 Browse product list | ✅ | `mobile/app/(tabs)/index.tsx`, `mobile/src/hooks/useProducts.ts` |
| FR-CAT-002 Product detail | ✅ | `mobile/app/product/[id].tsx` |
| FR-CAT-003 Category filter | ✅ | `mobile/src/hooks/useCategories.ts`, `useProducts({categoryId})`, `app/(tabs)/index.tsx` (chip row) |
| FR-CAT-004 Search | ✅ | `mobile/app/(tabs)/search.tsx`, `useProducts({search})` (Postgres `ilike`, limit 60) |
| FR-CAT-005 Real-time catalog | ✅ | `mobile/src/hooks/useProducts.ts` (`useRealtimeProducts`) |
| FR-CAT-006 Out-of-stock display | ✅ | `mobile/src/components/ProductCard.tsx`, `mobile/app/product/[id].tsx` |
| FR-CAT-007 Localized strings | ✅ | DB has `name_fr`/`name_ar`; ProductCard + product detail use `getLocale()` to pick. Categories also render in AR. |

### Cart

| FR | Status | File(s) |
|---|---|---|
| FR-CART-001 Add to cart | ✅ | `mobile/src/hooks/useCart.ts` (`useAddToCart`) |
| FR-CART-002 View cart | ✅ | `mobile/app/(tabs)/cart.tsx` |
| FR-CART-003 Update quantity | ✅ | `mobile/src/components/QtyStepper.tsx`, `useUpdateCartItem` |
| FR-CART-004 Remove item | ✅ | trash icon in `cart.tsx`, `useRemoveFromCart` |
| FR-CART-005 Cart persistence | ✅ | server-side `cart_items` table |
| FR-CART-006 Empty cart state | ✅ | `EmptyState` in `cart.tsx` |

### Checkout (COD)

| FR | Status | File(s) |
|---|---|---|
| FR-CHK-001 COD-only | ✅ | `mobile/app/checkout.tsx` — no card form anywhere in the app |
| FR-CHK-002 Address selection | ✅ | `mobile/app/checkout.tsx`, `mobile/src/hooks/useAddresses.ts` |
| FR-CHK-003 Delivery fee | ✅ | `mobile/src/hooks/useDeliveryFee.ts` → `supabase/functions/compute_delivery_fee` |
| FR-CHK-004 Order summary | ✅ | `mobile/app/checkout.tsx` |
| FR-CHK-005 Place order | ✅ | `mobile/src/hooks/useOrders.ts` (`usePlaceOrder`) → `supabase/functions/place_order` (idempotency supported) |
| FR-CHK-006 Stock guard | ✅ | `place_order` returns 409 `OUT_OF_STOCK`; mobile shows alert |

### Orders

| FR | Status | File(s) |
|---|---|---|
| FR-ORD-001 Order history | ✅ | `mobile/app/(tabs)/orders.tsx`, `useOrders` |
| FR-ORD-002 Order detail | ✅ | `mobile/app/order/[id].tsx` |
| FR-ORD-003 Cancel order (pending only) | ✅ | `mobile/app/order/[id].tsx` (button only if `status==='pending'`), `useCancelOrder` |
| FR-ORD-004 Status updates | ✅ | `useRealtimeOrders` in both `orders.tsx` and `order/[id].tsx`; filter `user_id=eq.<uid>` |

### Profile

| FR | Status | File(s) |
|---|---|---|
| FR-PROF-001 View profile | ✅ | `mobile/app/(tabs)/account.tsx` |
| FR-PROF-002 Edit profile | ✅ | `mobile/app/profile/edit.tsx` (pencil icon on account) |
| FR-PROF-003 Language toggle | ✅ | `mobile/app/(tabs)/account.tsx` (toggle), `mobile/src/lib/i18n.ts` (`setLocale`) |
| FR-PROF-004 Logout | ✅ | see FR-AUTH-003 |

### Address Book

| FR | Status | File(s) |
|---|---|---|
| FR-ADDR-001 List addresses | ✅ | `mobile/app/addresses.tsx` |
| FR-ADDR-002 Add address | ✅ | `mobile/app/address/new.tsx`, `addressSchema` |
| FR-ADDR-003 Edit/delete | ✅ | `mobile/app/address/[id].tsx`, delete button in list |
| FR-ADDR-004 Default address | ✅ | `useUpdateAddress` with `is_default: true`; first address default in `useCreateAddress` |

## Admin

### Products

| FR | Status | File(s) |
|---|---|---|
| FR-ADM-P-001 List products | ✅ | `admin/src/pages/Products.tsx`, `useProducts` |
| FR-ADM-P-002 Create product | ✅ | `admin/src/pages/ProductForm.tsx`, `useUploadImage` |
| FR-ADM-P-003 Edit product | ✅ | same `ProductForm.tsx` |
| FR-ADM-P-004 Soft-delete | ✅ | `is_active=false` toggle in `Products.tsx` |
| FR-ADM-P-005 Image upload | ✅ | `admin/src/components/ImageUploader.tsx` |
| FR-ADM-P-006 Categories CRUD | ✅ | `admin/src/pages/Categories.tsx`, `useCategories` |

### Orders

| FR | Status | File(s) |
|---|---|---|
| FR-ADM-O-001 Order queue | ✅ | `admin/src/pages/Orders.tsx`, `useRealtimeOrders` |
| FR-ADM-O-002 Order detail | ✅ | `admin/src/pages/OrderDetail.tsx` |
| FR-ADM-O-003 Status transitions | ✅ | `OrderDetail.tsx` calls `transition_order_status` Edge Function |
| FR-ADM-O-004 Cancel order | ✅ | `OrderDetail.tsx` (Cancel button) |
| FR-ADM-O-005 Mark COD collected | ✅ | `OrderDetail.tsx` (form to enter cod_amount) |
| FR-ADM-O-006 Export CSV | ✅ | `useExportOrders` in `admin/src/hooks/useOrders.ts`; Download button in `Orders.tsx` |

### Users

| FR | Status | File(s) |
|---|---|---|
| FR-ADM-U-001 List users | ✅ | `admin/src/pages/Users.tsx` |
| FR-ADM-U-002 Promote to admin | ✅ | `usePromoteToAdmin` + promote/demote button + confirmation dialog |
| FR-ADM-U-003 Deactivate | ✅ | `useToggleUserActive` + Switch in the Actions column |

## Non-functional

| NFR | Status | File(s) / Note |
|---|---|---|
| NFR-01 Perf (mobile cold start) | ✅ | Nativewind, code-split, expo-image, AsyncStorage session; benchmark to run on real device |
| NFR-02 Perf (admin TTI) | ✅ | Vite + lazy routes; benchmark to run on broadband |
| NFR-03 RLS on all tables | ✅ | `supabase/migrations/0001_init_schema.sql` enables RLS on all 11 + `order_idempotency` |
| NFR-04 Security (no card data) | ✅ | No card form anywhere; no Stripe keys in env; `place_order` is the only place money totals exist |
| NFR-05 Admin route guard | ✅ | `admin/src/components/RoleGuard.tsx` (client) + RLS (server) |
| NFR-06 Offline | ✅ | `mobile/src/components/OfflineBanner.tsx` + `@react-native-community/netinfo`; checkout blocks implicitly because the Edge Function call fails when offline |
| NFR-07 Accessibility | ✅ | Touch targets ≥44pt enforced; `accessibilityRole="alert"` on OfflineBanner; labels on icon buttons |
| NFR-08 Localization | ✅ | `mobile/locales/{fr,ar}.json` complete; RTL wired via `I18nManager`; product name/description switch by locale; categories switch by locale |
| NFR-09 Observability | ✅ | `mobile/src/lib/observability.ts` (Sentry or console); `query-client` pipes mutation errors through it; `order_status_history` writes on every transition |
| NFR-10 Retention | ⏳ | Soft-delete is implemented; cron purge for 90-day retention is a v1.1 Edge Function |
| NFR-11 Scalability | ✅ | All free-tier targets documented in `docs/ARCHITECTURE.md` §13 |
| NFR-12 Compat | ✅ | Expo SDK 51 (iOS 15+, Android 8+); admin evergreen browsers |
| NFR-13 Compliance | ✅ | DZD display; right to cancel `pending`; tax invoice deferred (OQ-05) |
