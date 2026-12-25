# 04 — Admin Riders

> **Manage riders.** Online status, last seen, total deliveries, block
> toggle.

**Status:** 🟡 Phase 4
**Reference:** `prompts-for-image-generation.md` §2.4.4

## Layout (1440 × 900)

```
┌────────────────────────────────────────────────────────────────────────┐
│ UberChops Admin                                                         │
├──────────┬─────────────────────────────────────────────────────────────┤
│          │  Riders                                                     │
│          │  [All 8] [Online 3] [Blocked 1]                              │
│          │  🔍 [Search riders…]                                         │
│          │                                                              │
│          │  ┌────────────────────────────────────────────────────────┐  │
│          │  │ Rider    │ Online │ Last seen │ Deliveries │ Blocked │ A│ │
│          │  ├────────────────────────────────────────────────────────┤  │
│          │  │ Prince   │ 🟢 on  │ just now  │ 142        │ [off]   │V│ │
│          │  │ Amine    │ 🟢 on  │ 2 min ago │ 87         │ [off]   │V│ │
│          │  │ Khaled   │ ⚪ off │ 1 h ago   │ 56         │ [off]   │V│ │
│          │  │ Yacine   │ 🟢 on  │ just now  │ 23         │ [off]   │V│ │
│          │  │ Samir    │ 🔴 on  │ 5 min ago │ 12         │ [on]    │V│ │
│          │  └────────────────────────────────────────────────────────┘  │
└──────────┴─────────────────────────────────────────────────────────────┘
```

## Components used

- `AdminTopBar`
- `AdminSidebar`
- `FilterChipsRow`
- `SearchInput`
- `RidersTable`

## Data

### API
- `GET /admin/riders` → `{ riders: RiderWithStats[] }` where stats include
  `isOnline`, `lastLocationAt`, `totalDeliveries`, `isBlocked`.
- `POST /admin/riders/:id/block` (body `{ reason? }`)
- `POST /admin/riders/:id/unblock`

### WS (subscribed `role:admin`)
- `rider:online { riderId, isOnline }` → update the row's status pill

### Local state
```ts
{
  filter: 'ALL' | 'ONLINE' | 'BLOCKED';
  query: string;
  riders: RiderWithStats[];
  toggling: string | null;   // riderId
}
```

## User actions

| Action | UI feedback | API |
|---|---|---|
| Tap a filter chip | Filter | — |
| Type in search | Debounced filter | — |
| Tap **Blocked** toggle | Confirm modal; on confirm, flips | `POST /admin/riders/:id/block` (or `unblock`) |
| Tap a row | (Phase 4.1) Open detail with map of last location | — |

## Empty / loading / error states

- **No riders:** muted "No riders yet."
- **Block confirm:** modal "Block this rider from accepting orders? They will be logged out."

## Accessibility

- Block toggle is a real `<button>` with `aria-pressed`.

## Implementation notes

- Blocking a rider revokes their refresh tokens on the next refresh attempt
  (Phase 4.1) so they're immediately logged out.

## Tests

- **Unit:** online filter, block confirm flow.
- **E2E:** [[../../golden-path]] admin rider management.

## Cross-links

- [[02-overview]] (KPIs include active rider count)
- [[../rider/01-available]] (the rider's mirror)
- [[../../specs/api#9-admin]]