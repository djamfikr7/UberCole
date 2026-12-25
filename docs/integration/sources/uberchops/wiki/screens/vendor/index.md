# Vendor app screens

> **The restaurant owner's app.** Create the restaurant, manage the menu,
> accept incoming orders.

| # | Screen | Wiki | Phase |
|---|---|---|---|
| 1 | Orders (incoming) | [[01-orders]] | 3 |
| 2 | Create / edit restaurant | [[02-create-restaurant]] | 1 |
| 3 | Dishes (menu) | [[03-dishes]] | 3 |
| 4 | Add / edit dish | [[04-add-dish]] | 3 |
| 5 | History | [[05-history]] | 3 |

## Visual reference

See `screens/UberChops.jpeg` at the project root, row 2 — two vendor screens visible:
- **Incoming Orders** (active + history tabs, accept/reject buttons).
- **Menu Management** (dish list with sold-out toggle).

The other three (create-restaurant, add-dish, history) follow the same
visual language; prompts in `prompts-for-image-generation.md` §2.2.

## Cross-screen state

- The vendor's restaurant is loaded into a Zustand store on app boot
  (`useRestaurant()`); all screens read from it.
- The order list subscribes to the `restaurant:<id>` WebSocket room and
  updates in place — no manual refresh.

## See also

- [[../customer/08-checkout]] — the source of incoming orders
- [[../admin/03-restaurants]] — admin approves new restaurants
- [[../../specs/api#4-orders]]