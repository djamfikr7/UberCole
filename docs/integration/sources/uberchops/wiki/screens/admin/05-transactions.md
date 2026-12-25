# 05 — Admin Transactions

> **Two streams side by side:** customer payments (orders) and rider
> settlements (BARIDI Mob RIPs). Filter by date, payment method, status.
> Export CSV.

**Status:** 🟡 **Phase 4 — the BARIDI Mob settlement reconciliation view**
**Reference:** `prompts-for-image-generation.md` §2.4.5

## Layout (1440 × 900)

```
┌────────────────────────────────────────────────────────────────────────┐
│ UberChops Admin                                                         │
├──────────┬─────────────────────────────────────────────────────────────┤
│          │  Transactions                       [Last 7 days ▾] [Export]│
│          │  [All] [COD] [Card (n/a v1)] [Paid] [Failed] [Pending]      │
│          │                                                              │
│          │  ┌────────────────────────────────────────────────────────┐  │
│          │  │ Type    │ #     │ Customer/Rider │ Amount │ Method │ St│  │
│          │  ├────────────────────────────────────────────────────────┤  │
│          │  │ Order   │ 1000  │ Alex    │ Mama Joy's│ 935 دج │ COD   │✅Paid│ │
│          │  │ Order   │ 999   │ John    │ Namaa's   │ 650 دج │ COD   │✅Paid│ │
│          │  │ Order   │ 998   │ Samir   │ Cuisines  │ 750 دج │ COD   │❌Fail│ │
│          │  │ Settle  │ S-12  │ Prince  │ ──        │ 1685 دج│ BARIDI│ ⏳Pending│
│          │  │ Settle  │ S-11  │ Amine   │ ──        │  900 دج│ BARIDI│ ✅Verified│
│          │  └────────────────────────────────────────────────────────┘  │
└──────────┴─────────────────────────────────────────────────────────────┘
```

## Components used

- `AdminTopBar`
- `AdminSidebar`
- `DateRangePicker`
- `FilterChipsRow`
- `TransactionsTable` (mixed order + settlement rows)
- `ExportCsvButton`

## Data

### API
- `GET /admin/transactions?from=&to=&method=&paymentStatus=` →
  `{ rows: TransactionRow[] }` where each row is either an Order (with
  `paymentMethod=COD` and `paymentStatus`) or a Settlement.
- `GET /admin/transactions.csv?from=&to=` — streams CSV
- `POST /admin/payments/settlements/:id/verify` — marks a Settlement as
  verified (matched to the BARIDI bank statement).

### Row shape
```ts
type TransactionRow =
  | { kind: 'ORDER'; orderId: string; customer: string; restaurant: string; totalCents: number; paymentMethod: 'COD' | 'CARD'; paymentStatus: 'SUCCESSFUL' | 'FAILED' | 'UNCONFIRMED'; completedAt: string }
  | { kind: 'SETTLEMENT'; settlementId: string; rider: string; amountCents: number; baridiReference: string; transferredAt: string; verifiedByAdminId: string | null };
```

### Local state
```ts
{
  range: { from: string; to: string };
  filters: { method: 'ALL' | 'COD' | 'CARD'; paymentStatus: 'ALL' | 'PAID' | 'FAILED' | 'PENDING' };
  rows: TransactionRow[];
}
```

## User actions

| Action | UI feedback | API |
|---|---|---|
| Change date range | Refetch | — |
| Tap a filter chip | Refetch | — |
| Tap **Export CSV** | Browser download | `GET /admin/transactions.csv?...` |
| Tap an Order row | (Phase 4.1) Open order detail | — |
| Tap **Verify** on a Settlement row | Spinner; row flips to verified | `POST /admin/payments/settlements/:id/verify` |

## Empty / loading / error states

- **No rows in range:** muted "No transactions in this period."
- **Settlements unverified for > 24 h:** highlighted with an amber warning.

## Accessibility

- Date picker is keyboard-navigable; range inputs have proper labels.
- The CSV export is `aria-label="Export transactions as CSV"`.

## Implementation notes

- The CSV format:
  ```
  type,id,actor,counterparty,amount_dzd,method,status,completed_at
  order,UC-1000,Alex,Mama Joy's Buka,935,COD,SUCCESSFUL,2026-06-21T12:42:00Z
  settlement,S-12,Prince,,1685,BARIDI,PENDING,2026-06-21T18:30:00Z
  ```
- Settlements are **Pending** until an admin verifies (or until the Phase 5
  reconciliation script matches them to the bank statement). This is the
  closure of the BARIDI Mob loop.

## Tests

- **Unit:** filter logic, CSV shape.
- **Integration:** seed orders + settlement, `GET /admin/transactions` returns merged stream.
- **E2E:** [[../../golden-path]] step 16 (admin sees the BARIDI settlement).

## Cross-links

- [[02-overview]] (KPIs include revenue)
- [[../rider/04-history]] (rider's settlement source)
- [[../customer/08-checkout]] (COD order source)
- [[../../specs/api#6-payments]]
- [[../../specs/payments]] (the BARIDI Mob spec — **read this**)
- [[../../specs/data-model#17-settlement-phase-2-baridi-mob]]