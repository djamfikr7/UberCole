# Screens

> **Every screen in the product, one page each.** Each page is an
> implementation-ready spec: layout, components, API calls, state, empty/error
> states, accessibility, and the design tokens it consumes.
>
> The visual reference for all screens is `screens/UberChops.jpeg` at the project root.

## 0. Inventory

| App | Screen | Wiki page | Phase |
|---|---|---|---|
| **Customer** | Login | [[customer/01-login]] | 1 |
| | Sign up — role picker | [[customer/02-signup-role]] | 1 |
| | Sign up — form | [[customer/03-signup-form]] | 1 |
| | Address capture | [[customer/04-address-capture]] | 1 |
| | Home (restaurants) | [[customer/05-home]] | 1 (read-only) → 2 (full) |
| | Restaurant detail | [[customer/06-restaurant-detail]] | 1 (read-only) → 2 (full) |
| | Cart | [[customer/07-cart]] | 2 |
| | **Checkout (COD)** | [[customer/08-checkout]] | **2** |
| | Orders history | [[customer/09-orders-history]] | 2 |
| | Live order tracking | [[customer/10-order-tracking]] | 2 |
| **Vendor** | Orders (incoming) | [[vendor/01-orders]] | 3 |
| | Create / edit restaurant | [[vendor/02-create-restaurant]] | 1 |
| | Dishes (menu) list | [[vendor/03-dishes]] | 3 |
| | Add dish | [[vendor/04-add-dish]] | 3 |
| | History | [[vendor/05-history]] | 3 |
| **Rider** | Available orders | [[rider/01-available]] | 3 |
| | Pickup | [[rider/02-pickup]] | 3 |
| | Delivering (confirm COD) | [[rider/03-delivering]] | 3 |
| | History + BARIDI settlement | [[rider/04-history]] | 3 |
| **Admin** | Login | [[admin/01-login]] | 4 |
| | Overview | [[admin/02-overview]] | 4 |
| | Restaurants | [[admin/03-restaurants]] | 4 |
| | Riders | [[admin/04-riders]] | 4 |
| | Transactions | [[admin/05-transactions]] | 4 |
| | Restaurant detail (panel) | [[admin/06-restaurant-detail]] | 4 |

## 1. Conventions used in each screen page

Every screen page uses the same template so agents can scan them quickly:

```
# <n> — <Screen name>

> One-sentence purpose.

## Reference
- Phase 0 design: ../../screens/UberChops.jpeg (annotated)
- Image prompt: ../../prompts-for-image-generation.md §<x.y>

## Layout (390 × 844 mobile OR 1440 × 900 admin)
ASCII sketch.

## Components used
List of design-system components and the [[../specs/design-system]] tokens.

## Data
- API calls (method, path, when)
- WS events subscribed
- Local state shape

## User actions (taps, inputs)
For each: what UI does, what API is called, what the loading + error states look like.

## Empty / loading / error states
Explicit.

## Accessibility notes
- Focus order
- accessibilityLabel values
- Tap target sizes

## Implementation notes
Anything tricky: timeouts, optimistic updates, debounce, etc.

## Tests
- Unit: what to test in isolation
- Integration: what to test with the API running
- E2E: which step of [[../golden-path]] exercises this screen

## Cross-links
- [[../specs/api#<section>]]
- [[../specs/realtime]]
- [[../specs/payments]]
- [[../phases/<n>-<name>]]
```

## 2. What this enables

- An implementing agent opens the screen page + the [[../specs/api]] section
  + the [[../specs/design-system]] page, and has everything they need to
  write the component without re-reading the master spec.
- A reviewing agent scans the screen page to verify the requirement → API →
  component mapping is complete.
- The [[../golden-path]] test references these pages by step.

## 3. Status legend

- ✅ Implemented
- 🟡 In progress
- ⚪ Not started

The per-screen pages use the same legend in their header.