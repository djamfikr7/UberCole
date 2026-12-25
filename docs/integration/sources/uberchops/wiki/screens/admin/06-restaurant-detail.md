# 06 — Admin Restaurant detail (side panel)

> **Drill-down on a single restaurant.** Slides in from the right of
> [[03-restaurants]]. Shows stats, owner, address, hours, menu. Approve /
> Reject buttons for pending restaurants.

**Status:** 🟡 Phase 4
**Reference:** `prompts-for-image-generation.md` §2.4.6

## Layout (1440 × 900 with side panel)

```
┌────────────────────────────────────────────────────────────────────────┐
│ UberChops Admin                  …list dimmed in background…           │
├──────────┬──────────────────────────────────────────┬──────────────────┤
│          │  …                                       │ ← Mama Joy's Buka│
│          │                                          │  [Pending] amber │
│          │                                          │                  │
│          │                                          │ Items 3          │
│          │                                          │ Orders 142       │
│          │                                          │ Revenue 4 820 دج │
│          │                                          │ Rating 4.7 ★     │
│          │                                          │                  │
│          │                                          │ Owner  Solomon   │
│          │                                          │ Address Hydra    │
│          │                                          │        [map]     │
│          │                                          │ Hours 09–22      │
│          │                                          │ Submitted 2d ago │
│          │                                          │                  │
│          │                                          │ Menu             │
│          │                                          │ ┌──────────────┐ │
│          │                                          │ │ Jollof 450دج │ │
│          │                                          │ │ Rice         │ │
│          │                                          │ │ [○ not sold] │ │
│          │                                          │ └──────────────┘ │
│          │                                          │ ┌──────────────┐ │
│          │                                          │ │ Fried 400دج  │ │
│          │                                          │ └──────────────┘ │
│          │                                          │ ┌──────────────┐ │
│          │                                          │ │ Plantain 150دج│ │
│          │                                          │ └──────────────┘ │
│          │                                          │                  │
│          │                                          │ [Reject] [Approve]│
└──────────┴──────────────────────────────────────────┴──────────────────┘
```

## Components used

- `SidePanel` (480 px wide, slides from right)
- `RestaurantHero` (avatar + name + status pill)
- `StatTile` × 4
- `MetaBlock`
- `MenuList` (mini)
- `ButtonRow` (Reject + Approve)

## Data

### API
- `GET /admin/restaurants/:id` → full detail incl. menu, owner user, recent orders count, revenue (Phase 4)
- `POST /admin/restaurants/:id/accept` (from Approve)
- `POST /admin/restaurants/:id/reject { reason? }` (from Reject)

### Local state
```ts
{
  restaurant: AdminRestaurantDetail;
  submitting: 'accept' | 'reject' | null;
  rejectionReason: string;
}
```

## User actions

| Action | UI feedback | API |
|---|---|---|
| Tap **←** | Close panel | — |
| Tap **Approve** | Spinner; panel closes; row's pill flips; toast | `POST /admin/restaurants/:id/accept` |
| Tap **Reject** | Reveal reason input; on confirm, panel closes | `POST /admin/restaurants/:id/reject` |
| Tap a dish card | (Phase 4.1) Open dish detail | — |
| Tap **Owner** (Solomon link) | (Phase 4.1) Open user detail | — |

## Empty / loading / error states

- **Loading:** skeleton tiles + skeleton menu list.
- **Not found:** "This restaurant no longer exists." with Back.

## Accessibility

- The panel is a `<dialog>` element (or `role="dialog"`); focus is trapped
  inside while open.
- Esc closes the panel.
- Approve / Reject buttons have visible focus rings.

## Implementation notes

- For accepted restaurants, the Approve/Reject buttons are replaced by
  "Suspend" / "Reinstate" (Phase 4.1).
- The mini-menu list is read-only here; editing happens in the vendor app.

## Tests

- **Unit:** panel open/close, focus trap.
- **E2E:** [[../../golden-path]] step 8 admin approval flow.

## Cross-links

- [[03-restaurants]]
- [[../vendor/02-create-restaurant]] (the source)
- [[../../specs/api#9-admin]]