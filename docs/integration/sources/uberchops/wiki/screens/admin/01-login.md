# 01 — Admin login

> **The admin web's only auth screen.** Same `/auth/login` endpoint as the
> mobile apps; the admin SPA gates everything behind `userType=ADMIN`.

**Status:** 🟡 Phase 4
**Reference:** `prompts-for-image-generation.md` §2.4.1

## Layout (1440 × 900 desktop)

```
┌─────────────────────────────────────────────────────────────────┐
│                       │                                          │
│                       │            UberChops                     │
│   [hero: steaming     │                                          │
│    colourful jollof   │            Admin Portal                  │
│    rice bowl, warm    │     Sign in to manage the platform.      │
│    top-light, dark    │                                          │
│    plate]             │     Email                                │
│                       │     [____________________________]       │
│                       │     Password                       👁     │
│                       │     [____________________________]       │
│                       │                                          │
│                       │     ┌──────────────────────────────┐     │
│                       │     │          Sign in            │     │
│                       │     └──────────────────────────────┘     │
│                       │                                          │
│                       │     Request access                       │
│                       │                                          │
│                       │     v1.0 · © UberChops 2026               │
│                       │     support@uberchops.dz                  │
└─────────────────────────────────────────────────────────────────┘
```

## Components used

- `SplitLayout` (hero left, form right)
- `Card`
- `Input` × 2
- `Button`
- `GhostLink`
- `Footer`

## Data

### API
- `POST /auth/login` → `{ accessToken, refreshToken, user }`
  - Set httpOnly cookies (the admin SPA uses cookies, not localStorage).
  - On success, redirect to [[02-overview]].
  - On 403 (`userType !== ADMIN`): inline error.

## User actions

| Action | UI feedback | API |
|---|---|---|
| Tap **Sign in** | Spinner; on 200, redirect; on 401/403, inline error | `POST /auth/login` |
| Tap **Request access** | (v1.1) Open email composer | `mailto:support@uberchops.dz` |

## Accessibility

- The hero image has `alt="Hero image: a colourful bowl of jollof rice"`.
- Email + password inputs have `autocomplete="email"` / `autocomplete="current-password"`.

## Implementation notes

- The admin SPA mounts under the same Vite app as any other role; the route
  layout uses `userType` to decide whether to render admin pages.
- After login, `req.user.userType === 'ADMIN'` is the only gate.
- Admin accounts are seeded; no public signup.

## Tests

- **Unit:** form validation, error mapping.
- **E2E:** [[../../golden-path]] step 16 admin login.

## Cross-links

- [[02-overview]]
- [[../../specs/auth]]
- [[../../phases/4-admin-observability]]