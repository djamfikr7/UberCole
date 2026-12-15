# Data model

> **Single source of truth:** `services/api/prisma/schema.prisma`. The Prisma
> client is generated from it. The shared TypeScript types in
> `packages/types/src/index.ts` mirror the model.

## 0. Diagram

```
┌──────┐ 1   1 ┌────────────┐ 1   N ┌───────┐ N   1 ┌──────┐
│ User │───────│ Restaurant │───────│ Dish  │       │      │
│      │       │            │       └───────┘       │      │
│      │       │            │ 1                     │      │
│      │       │            │ N                     │      │
│      │       └────────────┘                       │      │
│      │ 1                                          │      │
│      │ N ┌──────┐                                 │      │
│      │───│Order │─────────────────────────────────┘      │
│      │   └──────┘ N   1 ┌──────────┐                    │
│      │                  │ Rider    │ 1   1 ┌──────┐      │
│      │                  │ (User)   │───────│ User │      │
└──────┘                  └──────────┘       └──────┘
   │
   │ N
   ▼
┌──────────────┐
│ RefreshToken │
└──────────────┘

┌────────────────┐  (Phase 2, Algerian COD)
│ Settlement     │  riderId, amountCents, baridiReference, transferredAt
└────────────────┘
```

## 1. Models

### 1.1 `User`

| Field | Type | Notes |
|---|---|---|
| `id` | `String @id @default(cuid())` | Never expose in URLs without check |
| `email` | `String @unique` | Lowercased before insert |
| `passwordHash` | `String?` | Null when `authProvider = CLERK` |
| `authProvider` | `AuthProvider` default `LOCAL` | `LOCAL` / `CLERK` / `SUPABASE` |
| `userType` | `UserType` | `CUSTOMER` / `VENDOR` / `RIDER` / `ADMIN` |
| `firstName` | `String` | |
| `lastName` | `String` | |
| `phone` | `String` | Validated as E.164 or local format |
| `createdAt` | `DateTime @default(now())` | UTC |

Relations: `restaurant?`, `rider?`, `orders[]`, `refreshTokens[]`, `riderAssignedOrders[]`.

### 1.2 `Restaurant`

| Field | Type | Notes |
|---|---|---|
| `id` | `String @id @default(cuid())` | |
| `vendorId` | `String @unique` | One vendor → one restaurant (v1) |
| `name` | `String` | |
| `description` | `String` | |
| `imageUrl`, `imageKey` | `String?` | Local URL in Phase 1, S3 URL in Phase 5 |
| `address` | `String` | Free text + `latitude`, `longitude` |
| `latitude`, `longitude` | `Float` | |
| `openTime`, `closeTime` | `String` | `"HH:mm"` |
| `status` | `RestaurantStatus` default `PENDING` | `PENDING` / `ACCEPTED` / `REJECTED` |
| `isOpen` | `Boolean` default `false` | Vendor toggles this; must be true to receive orders |
| `deliveryRadiusKm` | `Float` default `5` | Used by `/restaurants?lat=&lng=` filter |
| `createdAt` | `DateTime @default(now())` | |

Relations: `vendor`, `dishes[]`, `orders[]`.

### 1.3 `Dish`

| Field | Type | Notes |
|---|---|---|
| `id` | `String @id @default(cuid())` | |
| `restaurantId` | `String` | FK |
| `name` | `String` | |
| `description` | `String` | |
| `priceCents` | `Int` | **DZD, integer. No floats.** |
| `category` | `DishCategory` | `MAIN` / `SIDE` / `BEVERAGE` / `DESSERT` |
| `imageUrl`, `imageKey` | `String?` | |
| `isSoldOut` | `Boolean` default `false` | |
| `createdAt` | `DateTime @default(now())` | |

### 1.4 `Order`

| Field | Type | Notes |
|---|---|---|
| `id` | `String @id @default(cuid())` | |
| `customerId` | `String` | FK → User |
| `restaurantId` | `String` | FK |
| `items` | `Json` | `[{ dishId, qty, priceCentsAtPurchase, nameAtPurchase }]` |
| `subtotalCents` | `Int` | |
| `deliveryFeeCents` | `Int` | 0 for STANDARD; computed for PRIORITY |
| `serviceFeeCents` | `Int` | |
| `totalCents` | `Int` | `subtotal + deliveryFee + serviceFee` |
| `deliverySpeed` | `DeliverySpeed` default `STANDARD` | `STANDARD` / `PRIORITY` |
| `paymentMethod` | `PaymentMethod` default `COD` | `COD` / `CARD` (Phase 5) |
| `deliveryAddress`, `deliveryLat`, `deliveryLng` | `String`, `Float`, `Float` | Snapshot at order time |
| `paymentStatus` | `PaymentStatus` default `UNCONFIRMED` | `UNCONFIRMED` / `SUCCESSFUL` / `FAILED` |
| `paymentCollectedByRider` | `Boolean` default `false` | COD only |
| `cashCollectedCents` | `Int?` | COD only, set on rider confirm |
| `orderStatus` | `OrderStatus` default `PENDING` | see state machine below |
| `riderAssignedId` | `String?` | FK → User (rider) |
| `createdAt` | `DateTime @default(now())` | |

### 1.5 `Rider`

| Field | Type | Notes |
|---|---|---|
| `id` | `String @id @default(cuid())` | **= User.id** (1-to-1 with User where userType=RIDER) |
| `userId` | `String @unique` | |
| `isOnline` | `Boolean` default `false` | |
| `isBlocked` | `Boolean` default `false` | Admin toggle |
| `latitude`, `longitude` | `Float?` | Last known location |
| `lastLocationAt` | `DateTime?` | |

### 1.6 `RefreshToken`

| Field | Type | Notes |
|---|---|---|
| `id` | `String @id @default(cuid())` | |
| `userId` | `String` | FK |
| `tokenHash` | `String @unique` | SHA-256 of the refresh JWT (so a DB leak doesn't grant access) |
| `expiresAt` | `DateTime` | 7 days |
| `revokedAt` | `DateTime?` | Set on logout or rotation |

### 1.7 `Settlement` (Phase 2, BARIDI Mob)

| Field | Type | Notes |
|---|---|---|
| `id` | `String @id @default(cuid())` | |
| `riderId` | `String` | FK → User |
| `amountCents` | `Int` | Total cash turned in |
| `baridiReference` | `String` | The RIP / transaction id from the Algérie Poste mobile app |
| `note` | `String?` | Optional rider note |
| `transferredAt` | `DateTime @default(now())` | |
| `verifiedByAdminId` | `String?` | FK → User (admin); null until reconciled |

Relations: `rider` (User).

## 2. Enums

```prisma
enum AuthProvider   { LOCAL CLERK SUPABASE }
enum UserType       { CUSTOMER VENDOR RIDER ADMIN }
enum RestaurantStatus { PENDING ACCEPTED REJECTED }
enum DishCategory   { MAIN SIDE BEVERAGE DESSERT }
enum DeliverySpeed  { STANDARD PRIORITY }
enum PaymentMethod  { COD CARD }
enum PaymentStatus  { UNCONFIRMED SUCCESSFUL FAILED }
enum OrderStatus    { PENDING ACCEPTED OUT_FOR_DELIVERY DELIVERING COMPLETED REJECTED }
```

## 3. State machines

### 3.1 Restaurant
```
PENDING ──admin accept──▶ ACCEPTED ──vendor isOpen=true──▶ (receives orders)
   │
   └──admin reject──▶ REJECTED
```

### 3.2 Order
```
PENDING ──vendor accept──▶ ACCEPTED ──vendor ready──▶ OUT_FOR_DELIVERY ──rider claim──▶ DELIVERING ──rider deliver──▶ COMPLETED
   │                            │                                                  │
   └──vendor reject──▶ REJECTED └────(no rider claim in 10 min)──▶ (alert admin) ─┘
```

### 3.3 Payment (COD = default)
```
UNCONFIRMED ──rider confirm cash on delivery──▶ SUCCESSFUL
UNCONFIRMED ──rider reports customer no-show──▶ FAILED (admin reviews)
```

### 3.4 Rider online
```
OFFLINE ──rider toggle──▶ ONLINE ──60s location tick──▶ ONLINE
                              └─rider toggle──▶ OFFLINE
```

## 4. Indexes (must-have)

```prisma
@@index([restaurantId])            // Dish.restaurantId
@@index([customerId, createdAt])   // Order list "my orders" sorted by date
@@index([restaurantId, orderStatus, createdAt])  // Vendor "active orders"
@@index([riderAssignedId, orderStatus])           // Rider "my deliveries"
@@index([paymentStatus, createdAt])              // Admin transactions table
@@unique([userId])                               // Rider is 1-1 with User
```

## 5. Money

DZD in this market is commonly written without subdivision (no centimes in
everyday prices), but the **storage is still integer DZD** (we treat `priceCents`
as a misnomer kept for compatibility with the source tutorial — every value is
a whole DZD, rounded at input). Float arithmetic is forbidden.

```ts
// services/api/src/lib/money.ts
export const toDzd = (cents: number) =>
  new Intl.NumberFormat('ar-DZ', {
    style: 'currency',
    currency: 'DZD',
    maximumFractionDigits: 0,
  }).format(cents);

export const parseDzd = (input: string): number => {
  const n = Number(input.replace(/[^\d.-]/g, ''));
  if (!Number.isFinite(n)) throw new Error('invalid price');
  return Math.round(n);  // whole DZD
};
```

## 6. Seed data (Phase 1)

`services/api/prisma/seed.ts` creates:
- 1 admin (`admin@uberchops.local` / `admin1234`)
- 3 vendors, each with 1 restaurant and 6 dishes (1 main, 2 sides, 2 beverages, 1 dessert)
- 1 rider (online, parked at Algiers centre)
- 0 customers (sign up to test)

Restaurant names: **Mama Joy's Buka** (Nigerian), **Namaa's Pizza** (Italian), **Cuisines** (mixed). Locations: clustered around Algiers (`36.7538, 3.0588`) for the OSRM demo route.

## 7. Migrations

- Forward-only. Never edit an applied migration.
- One migration per logical change (e.g. `add_payment_method_to_order`).
- `pnpm db:migrate` runs `prisma migrate dev`; `pnpm db:reset` drops and re-runs everything.
- CI runs migrations against a fresh PG before tests.

## 8. Backup

Phase 1: `docker compose down` keeps the `uberchops-pgdata` named volume.
Phase 5: Neon PITR or RDS automated backups.

See [[../specs/api]] for how each model is exposed, [[../specs/auth]] for the JWT ↔
User model relationship, [[../specs/payments]] for the Settlement lifecycle, and
[[../specs/realtime]] for the events that mutate these rows.