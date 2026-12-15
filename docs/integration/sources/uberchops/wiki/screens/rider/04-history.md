# 04 — Rider: History + BARIDI Mob settlement

> **Past deliveries + the BARIDI Mob settlement CTA.** Riders settle their
> collected cash at the end of the day via Algérie Poste's BARIDI Mob
> (RIP), then record the reference in the app.

**Status:** 🟡 **Phase 3 — settlement CTA is the BARIDI Mob glue**
**Reference:** `prompts-for-image-generation.md` §2.3.4

## Layout (390 × 844)

```
┌────────────────────────────────────────────────┐
│  ←  History                                    │
│                                                │
│  ┌──────────────────────────────────────┐      │
│  │ Today                                  │     │
│  │ 1 685 دج   [+18% vs yesterday]        │     │
│  │ 4 deliveries                           │     │
│  └──────────────────────────────────────┘      │
│                                                │
│  ┌──────────────────────────────────────┐      │
│  │ Collected today: 1 685 دج             │      │
│  │ Settled:        0 دج                  │      │
│  │ To settle:      1 685 دج              │      │
│  │ ┌─────────────────────────────────┐   │      │
│  │ │  Settle via BARIDI Mob (RIP)    │   │      │
│  │ └─────────────────────────────────┘   │      │
│  └──────────────────────────────────────┘      │
│                                                │
│  Deliveries                                    │
│  ┌──────────────────────────────────────┐      │
│  │ #UC-8F2A0   Mama Joy's  2.1 km       │      │
│  │ 12:42 · 935 دج payout    [Completed] │      │
│  └──────────────────────────────────────┘      │
│  ┌──────────────────────────────────────┐      │
│  │ #UC-8F2A1   Namaa's     0.9 km       │      │
│  │ 11:15 · 750 دج payout    [Completed] │      │
│  └──────────────────────────────────────┘      │
└────────────────────────────────────────────────┘
```

When the rider taps **Settle via BARIDI Mob**:

```
┌────────────────────────────────────────────────┐
│  ←  Settle via BARIDI Mob                      │
│                                                │
│  Instructions                                  │
│  1. Open your BARIDI Mob app (Algérie Poste).  │
│  2. Send a RIP of 1 685 دج to the platform     │
│     account:                                   │
│     RIP: 00799999 0123456789 12                 │
│  3. Paste the transfer reference below.        │
│                                                │
│  Amount                                        │
│  [1 685 دج]   (auto-filled, editable in v1.1)  │
│                                                │
│  BARIDI reference (RIP id)                     │
│  [_____________________________________]       │
│                                                │
│  Note (optional)                               │
│  [_____________________________________]       │
│                                                │
│  ┌──────────────────────────────────────┐      │
│  │              Submit                │      │
│  └──────────────────────────────────────┘      │
└────────────────────────────────────────────────┘
```

## Components used

- `TopBar`
- `SummaryCard` (today's earnings + delta)
- `SettlementCard` (collected / settled / to-settle + CTA)
- `DeliveryRow` (compact: id + restaurant + distance + time + payout + status)
- `SettlementModal` (instructions + form)

## Data

### API
- `GET /orders?role=rider&status=COMPLETED&from=&to=` → `{ orders }`
- `GET /riders/me/settlement-preview` (Phase 3.1) → `{ collectedCents, settledCents, toSettleCents }`
- `POST /payments/baridi/settlement` (in the modal)
  ```ts
  {
    amountCents: number;
    baridiReference: string;   // the RIP id from BARIDI Mob
    note?: string;
  }
  → { settlement: { id, amountCents, baridiReference, transferredAt } }
  ```

### Local state
```ts
{
  earnings: { totalCents: number; deltaPct: number; deliveryCount: number };
  settlement: { collectedCents: number; settledCents: number; toSettleCents: number };
  deliveries: Order[];
  settlementModalOpen: boolean;
  submitting: boolean;
}
```

## User actions

| Action | UI feedback | API |
|---|---|---|
| Tap **Settle via BARIDI Mob** | Open the modal | — |
| In modal, paste BARIDI ref | — | — |
| Tap **Submit** | Validation (amount > 0, ref length ≥ 4); on 201, toast "Settlement recorded" + close | `POST /payments/baridi/settlement` |
| Tap a delivery row | Open detail modal with map | — |
| Pull to refresh | Spinner | Re-fetch |

## Empty / loading / error states

- **No deliveries today:** muted "No deliveries yet today."
- **Already settled for the day:** the CTA becomes "Settled ✓" disabled; the
  settlement card shows a green check.
- **Submit failed (network):** toast + retry.
- **Reference too short:** inline error.

## Accessibility

- The instructions list is `accessibilityRole="list"`; each step is
  announced.
- The amount input has `accessibilityLabel="Amount in Algerian dinars"`.

## Implementation notes

- The "to settle" amount is computed by the API: `Σ cashCollectedCents` for
  completed orders since the last settlement. The client shows the
  server-computed value (it's a preview, not editable in v1; editable in v1.1
  if the rider collected a tip).
- The platform's BARIDI account details (RIP / Account) are returned by
  `/riders/me/settlement-preview` so the rider doesn't need to memorise them.
- After settlement, the rider's home screen ([01-available]]) does not
  change; the next day's deliveries roll up into a new settlement preview.
- This screen is the **rider-side closing of the COD loop**: customer paid
  cash → rider delivered → rider turned in cash via BARIDI Mob → admin sees
  the Settlement row in [[../admin/05-transactions]].

## Tests

- **Unit:** settlement preview math, validation.
- **Integration:** seed completed orders; `POST /payments/baridi/settlement`
  returns 201 with the Settlement row; admin `/admin/transactions` lists it.
- **E2E:** [[../../golden-path]] step 15.

## Cross-links

- [[03-delivering]] (the screen that triggers the rider's deliveries)
- [[../admin/05-transactions]] (admin view of settlements)
- [[../../specs/payments]] (the BARIDI Mob flow spec — **read this**)
- [[../../specs/api#6-payments]]
- [[../../specs/data-model#17-settlement-phase-2-baridi-mob]]
- [[../../adapters/payments]]