# Golden path — the 16-step acceptance test

> **The single definition of "done".** Every phase is accepted by running
> this test end-to-end. It is encoded as a Playwright spec at
> `tests/e2e/golden-path.spec.ts` and runs in CI on every PR.

The path exercises **every adapter, every state-machine transition, every
payment code path (BARIDI Mob / COD)** and produces visible artefacts at
each step. A green run = the project is done.

## The path

| # | Actor | Step | Artefact |
|---|---|---|---|
| 1 | Customer | Open the app, sign up as a customer (`/auth/signup` `userType=CUSTOMER`). | Customer row |
| 2 | Customer | Log in; land on [[screens/customer/05-home]] with empty list. | — |
| 3 | Customer | Set delivery address ([[screens/customer/04-address-capture]]). | User.lat/lng |
| 4 | Customer | See at least one restaurant on home (none yet — vendor hasn't signed up). | empty list |
| 5 | Vendor | Sign up as a vendor, create restaurant ([[screens/vendor/02-create-restaurant]]). `status=PENDING`. | Restaurant row |
| 6 | Vendor | Add at least 2 dishes ([[screens/vendor/04-add-dish]]). | Dish rows |
| 7 | Rider | Sign up as a rider. | Rider row |
| 8 | Admin | Log in ([[screens/admin/01-login]]), open [[screens/admin/03-restaurants]], approve the vendor. | Restaurant `status=ACCEPTED` |
| 9 | Customer | Reload home; the restaurant now appears ([[screens/customer/05-home]]). Open it ([[screens/customer/06-restaurant-detail]]). | — |
| 10 | Customer | Add 2 dishes to cart ([[screens/customer/07-cart]]), go to checkout, see **Cash on Delivery (BARIDI Mob)** selected by default ([[screens/customer/08-checkout]]), place the order. | Order `paymentMethod=COD`, `paymentStatus=UNCONFIRMED`, `orderStatus=PENDING` |
| 11 | Vendor | Open [[screens/vendor/01-orders]]; the order appears (WS). Accept. Mark Ready for pickup. | `ACCEPTED → OUT_FOR_DELIVERY` |
| 12 | Rider | Open [[screens/rider/01-available]]; the order appears. Claim. Open [[screens/rider/02-pickup]]. | `DELIVERING`; riderAssignedId set |
| 13 | Rider | Slide to pick up; navigate to [[screens/rider/03-delivering]]; slide to confirm delivery. | `COMPLETED`; `paymentStatus=SUCCESSFUL`; `cashCollectedCents=totalCents` |
| 14 | Customer | Watching [[screens/customer/10-order-tracking]]; the stepper advances in real time. | live updates received |
| 15 | Rider | Open [[screens/rider/04-history]], tap **Settle via BARIDI Mob**, paste a reference, submit. | Settlement row |
| 16 | Admin | Open [[screens/admin/05-transactions]]; the order + the BARIDI settlement are visible side-by-side. Verify the settlement. | `Settlement.verifiedByAdminId` set |

After step 16, [[screens/admin/02-overview]] shows: revenue incremented by
`totalCents`, orders count +1, active rider (if still online).

## BARIDI Mob / COD addendum (steps 10–15)

The path explicitly exercises the **BARIDI Mob / Cash on Delivery** flow:

- Step 10 — the customer selects COD at [[screens/customer/08-checkout]];
  `POST /payments/intent` returns `{ provider: "baridi" }`.
- Step 13 — the rider confirms COD on delivery; `POST /payments/cod/confirm`
  flips `paymentStatus` to `SUCCESSFUL`.
- Step 15 — the rider records the BARIDI Mob settlement; a `Settlement`
  row is created.
- Step 16 — the admin sees the order and the settlement together in
  [[screens/admin/05-transactions]].

This addendum is **non-optional**. The Algerian market defaults to COD;
the e2e test must prove the loop closes.

## Edge cases the test must also cover

- ❌ A vendor cannot accept an order that's not `PENDING` (409).
- ❌ A rider cannot claim an order that's not `OUT_FOR_DELIVERY` (409).
- ❌ A rider cannot deliver an order they're not assigned to (403).
- ❌ A second rider claiming the same order gets 409 (lost the race).
- ❌ The rider's `confirmCash.cashCollectedCents` must equal `order.totalCents`,
  or the server returns 422.
- ❌ The rider's `recordSettlement.amountCents` must match the sum of their
  unsettled collected cash, or the server returns 422.
- ✅ Refreshing the customer tracking screen after a WS disconnect shows
  the latest server state (DB is the source of truth).

## Encoding it as Playwright

The spec drives **the API directly** for steps 1–8 (signups + admin
approval) and **the UI** for steps 9–16 (because that's where the WS,
slide-to-confirm, and BARIDI settlement modal live).

Skeleton:
```ts
// tests/e2e/golden-path.spec.ts
import { test, expect } from '@playwright/test';
import { api } from './helpers/api';

test('golden path — customer places COD order, vendor accepts, rider delivers, BARIDI settlement', async ({ page, request }) => {
  // 1–8: API-driven setup
  await api.signupCustomer(request, customer);
  await api.signupVendor(request, vendor);
  await api.signupRider(request, rider);
  await api.createRestaurant(request, vendor, restaurant);
  await api.addDish(request, vendor, dish1);
  await api.addDish(request, vendor, dish2);
  await api.loginAdmin(request, admin);
  await api.approveRestaurant(request, admin, restaurant.id);

  // 9–10: customer UI
  await page.goto('/');
  await api.loginCustomer(page, customer);  // sets cookies
  await page.goto('/home');
  await expect(page.getByText(restaurant.name)).toBeVisible();
  await page.getByText(restaurant.name).click();
  await page.getByText(dish1.name).getByRole('button', { name: /add/i }).click();
  await page.getByText(dish2.name).getByRole('button', { name: /add/i }).click();
  await page.getByRole('button', { name: /checkout/i }).click();
  await expect(page.getByText(/cash on delivery/i)).toBeVisible();
  await page.getByRole('button', { name: /place order/i }).click();
  const orderId = await page.evaluate(() => location.pathname.split('/').pop());

  // 11: vendor UI
  // ... (parallel context as vendor user)
  // 12–13: rider UI
  // 14: customer tracking
  // 15: rider settlement
  // 16: admin transactions
});
```

## What "green" means

- All 16 steps complete.
- The DB has the expected rows in the expected states.
- The admin sees the order + the settlement.
- The Playwright trace + screenshots are committed as artefacts.
- The CI badge is green.

## What blocks a merge

- Any step fails.
- Any new endpoint was added without a wiki update (the [[requirements]]
  → per-screen wiki page → [[specs/api]] trace is incomplete).
- Any new file was added without a wiki update.
- The PR description lacks a NARRATE block.

## Cross-links

- [[screens/customer/08-checkout]] — COD selection
- [[screens/rider/03-delivering]] — COD confirmation
- [[screens/rider/04-history]] — BARIDI settlement
- [[screens/admin/05-transactions]] — the merged view
- [[specs/payments]] — the BARIDI Mob flow
- [[adapters/payments]] — the adapter mechanics
- [[requirements#19-payments--baridi-mob--cash-on-delivery-fr-pay]] — the requirement
- [[phases/index]] — the phase-by-phase plan