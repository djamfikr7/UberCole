# Admin web screens

> **The platform staff's web app.** Approve restaurants, block riders,
> watch the money.

| # | Screen | Wiki | Phase |
|---|---|---|---|
| 1 | Login | [[01-login]] | 4 |
| 2 | Overview (dashboard) | [[02-overview]] | 4 |
| 3 | Restaurants | [[03-restaurants]] | 4 |
| 4 | Riders | [[04-riders]] | 4 |
| 5 | Transactions (orders + BARIDI settlements) | [[05-transactions]] | **4** |
| 6 | Restaurant detail (side panel) | [[06-restaurant-detail]] | 4 |

## Visual reference

See `screens/UberChops.jpeg` at the project root, row 4 (Admin Web) — single 1440 × 900
mockup with sidebar, KPI cards, revenue chart, transactions table.

The other admin screens (login, restaurants, riders, transactions, detail
panel) follow the same chrome; prompts in
`prompts-for-image-generation.md` §2.4.

## The BARIDI Mob-critical screen

- [[05-transactions]] — the merged view of customer payments + rider
  settlements. This is where the operator closes the BARIDI Mob loop by
  verifying settlement rows against the Algérie Poste bank statement.

## See also

- [[../vendor/index]] — the source of pending restaurants
- [[../rider/index]] — the source of BARIDI settlements
- [[../../specs/payments]] — the BARIDI Mob flow spec
- [[../../specs/api#9-admin]]