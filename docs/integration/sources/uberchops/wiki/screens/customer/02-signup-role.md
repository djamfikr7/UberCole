# 02 — Sign up: role picker

> **First screen of signup.** The customer chooses their account type
> (Customer / Vendor / Rider). This screen is **the same** across all three
> mobile surfaces — the role choice routes them to a different stack.

**Status:** 🟡 Phase 1
**Reference:** `screens/UberChops.jpeg` (no exact match; closest is vendor "Incoming Orders" toggle concept — applied to signup)
**Image prompt:** `prompts-for-image-generation.md` §2.1.2

## Layout (390 × 844)

```
┌────────────────────────────────────────────────┐
│  ←  Create your account                        │
│                                                │
│      Tell us who you are                       │
│                                                │
│  ┌──────────────────────────────────────┐      │
│  │ 👤  I'm a Customer             ›    │ ACTIVE (blue border) │
│  │     Order food                            │     │
│  └──────────────────────────────────────┘      │
│                                                │
│  ┌──────────────────────────────────────┐      │
│  │ 🏪  I'm a Restaurant           ›    │       │
│  │     Sell food                             │     │
│  └──────────────────────────────────────┘      │
│                                                │
│  ┌──────────────────────────────────────┐      │
│  │ 🛵  I'm a Rider                ›    │       │
│  │     Deliver food                          │     │
│  └──────────────────────────────────────┘      │
│                                                │
│  Already have an account? Log in              │
└────────────────────────────────────────────────┘
```

## Components used

- `TopBar` (back arrow + title)
- `RoleCard` (three states: default, hover, selected = accent border + glow)
- `GhostLink`

## Data

- No API call yet. The role is held in route-local state
  (`router.setParams` or a Zustand store slice) and consumed by [[03-signup-form]].

## User actions

| Action | UI feedback | Navigation |
|---|---|---|
| Tap **Customer** card | Card animates to selected state; primary button appears at bottom | Show "Continue" button |
| Tap **Restaurant** card | Same; **records role=VENDOR** | Continue |
| Tap **Rider** card | Same; **records role=RIDER** | Continue |
| Tap **Continue** | — | Push [[03-signup-form]] with role param |
| Tap **←** | — | Back to [[01-login]] |
| Tap **Log in** | — | Back to [[01-login]] |

## Accessibility

- Each card is a `Pressable` with `accessibilityRole="button"`,
  `accessibilityLabel="Customer — order food"` etc.
- Selected state announced via `accessibilityState={{ selected: true }}`.

## Implementation notes

- A single Zustand store (or React Context) holds the in-progress signup
  payload across the three signup screens: `role`, `firstName`, `lastName`,
  `phone`, `email`, `password`, `address?`.
- The store is cleared on successful signup or on explicit cancel.

## Tests

- **Unit:** role state transitions, store hydration.
- **E2E:** [[../../golden-path]] step 1 (customer signup starts here).

## Cross-links

- [[01-login]]
- [[03-signup-form]]
- [[../../specs/auth]]
- [[../../phases/1-auth-data-readonly]]