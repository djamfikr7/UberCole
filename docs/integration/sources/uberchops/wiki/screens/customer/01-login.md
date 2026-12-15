# 01 — Customer Login

> **Log a returning customer into the customer app.** Role-gated: on success,
> the user must have `userType=CUSTOMER` or login fails with a clear message
> ("This account is a vendor, use the vendor app").

**Status:** 🟡 Phase 1
**Reference:** `screens/UberChops.jpeg` row 1, col 1
**Image prompt:** `prompts-for-image-generation.md` §2.1.1

## Layout (390 × 844)

```
┌────────────────────────────────────────────────┐
│                                                │
│  🛵  UberChops                                  │
│                                                │
│         ┌──────────────────────────┐           │
│         │  [steaming plate hero]   │           │
│         │                          │           │
│         │  Welcome back            │           │
│         │  Order food from your    │           │
│         │  favorite spots          │           │
│         │                          │           │
│         │  Email                   │           │
│         │  [____________________]  │           │
│         │  Password           👁   │           │
│         │  [____________________]  │           │
│         │                          │           │
│         │  ┌────────────────────┐  │           │
│         │  │      Log in        │  │           │
│         │  └────────────────────┘  │           │
│         │                          │           │
│         │  ──── or ────            │           │
│         │  Create an account       │           │
│         └──────────────────────────┘           │
│                                                │
│  By continuing you agree to our Terms.         │
└────────────────────────────────────────────────┘
```

## Components used

From [[../../specs/design-system]]:
- `Card` (translucent surface, `--card`)
- `Input` (floating label, 2 px accent focus ring)
- `Button` (primary, pill, full-width)
- `GhostLink`
- Brand wordmark (`--accent`, weight 800)

## Data

### API
- `POST /auth/login` — body `{ email, password }` → `{ accessToken, refreshToken, user }`
  - On success: store tokens in `expo-secure-store`, navigate to `(customer)/index`.
  - On 401: show inline error ("Email or password incorrect").
  - On 403 (`userType !== CUSTOMER`): show inline error ("This account is for
    a vendor / rider / admin. Please use the right app.").

### Local state
```ts
{
  email: string;
  password: string;
  submitting: boolean;
  error: { code: string; message: string } | null;
}
```

## User actions

| Action | UI feedback | API |
|---|---|---|
| Tap **Log in** with empty fields | Inline "Email and password required" | — |
| Tap **Log in** with valid | Button shows spinner; on 200, transition; on 401/403, inline error | `POST /auth/login` |
| Tap 👁 in password field | Toggle `secureTextEntry` | — |
| Tap **Create an account** | Navigate to [[02-signup-role]] | — |
| Tap **Forgot password?** (optional v1.1) | Open modal with email input | `POST /auth/forgot` (out of scope for v1) |

## Empty / loading / error states

- **Submitting:** button disabled, spinner inside; inputs disabled.
- **Network down:** full-screen error card with "Retry" button.
- **Wrong role:** inline error above the button (not a toast).

## Accessibility

- `accessibilityLabel="Email"` / `"Password"` on inputs.
- Log in button has `accessibilityRole="button"` and announces "Logging in" while submitting.
- Tap targets ≥ 44 px height.
- Focus order: email → password → log in → create account.

## Implementation notes

- Use `expo-router`'s `router.replace('/(customer)')` on success — never `push`
  (we don't want back navigating to the login screen).
- Pre-fill email from `expo-secure-store` last-used key, but NOT the password.
- The hero image is local in Phase 1 (`assets/hero.jpg`); in Phase 5 it can
  become a CMS-managed asset.

## Tests

- **Unit:** form validation, error mapping, secure-store write.
- **Integration:** call `POST /auth/login` with seeded customer; assert tokens stored.
- **E2E:** [[../../golden-path]] step 2.

## Cross-links

- [[../../specs/api#1-auth--auth]]
- [[../../specs/auth]]
- [[../../phases/1-auth-data-readonly]]