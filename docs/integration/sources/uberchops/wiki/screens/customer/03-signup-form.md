# 03 — Sign up: form

> **Collect personal info and create the account.** After this screen the
> customer is taken to address capture if `role=CUSTOMER`, or to the
> vendor's create-restaurant screen if `role=VENDOR`, or to the rider's
> vehicle capture if `role=RIDER`.

**Status:** 🟡 Phase 1
**Reference:** `prompts-for-image-generation.md` §2.1.3
**Image prompt:** `prompts-for-image-generation.md` §2.1.3

## Layout (390 × 844)

```
┌────────────────────────────────────────────────┐
│  ←  Create your account          [Customer]    │
│                                                │
│  ┌──────────────────────────────────────┐      │
│  │ First name                              │     │
│  │ [____________________________________] │     │
│  │ Last name                               │     │
│  │ [____________________________________] │     │
│  │ Phone                                   │     │
│  │ [+213 _________________________________]│    │
│  │ Email                                   │     │
│  │ [____________________________________] │     │
│  │ Password                                │     │
│  │ [____________________________________] 👁│   │
│  │                                         │     │
│  │ [✓] I agree to the Terms and Privacy    │     │
│  │                                         │     │
│  │ ┌─────────────────────────────────┐    │     │
│  │ │       Create account            │    │     │
│  │ └─────────────────────────────────┘    │     │
│  │                                         │     │
│  │ By signing up you'll receive order     │     │
│  │ updates by SMS.                         │     │
│  └──────────────────────────────────────┘      │
└────────────────────────────────────────────────┘
```

## Components used

- `TopBar` (back + title + role chip)
- `Input` × 5
- `Checkbox`
- `Button` (primary, full-width)
- `GhostLink`

## Data

### API
- `POST /auth/signup` — body:
  ```ts
  {
    email: string;
    password: string;
    userType: 'CUSTOMER';        // locked from [[02-signup-role]]
    firstName: string;
    lastName: string;
    phone: string;               // E.164 or local Algerian format
  }
  ```
  - 201 → store tokens, navigate to [[04-address-capture]] if customer (v1 always).
  - 409 (`email already taken`) → inline error on the email field.
  - 400 (`password too weak`, `phone invalid`) → inline error per field.

### Validation rules (client-side)
| Field | Rule |
|---|---|
| firstName | ≥ 2 chars |
| lastName | ≥ 2 chars |
| phone | Algerian format: `^(0\|\+213)(5\|6\|7)\d{8}$` |
| email | RFC 5322 lite regex |
| password | ≥ 8 chars, at least one digit, one letter |
| terms | must be checked |

### Local state
```ts
{
  firstName: string;
  lastName: string;
  phone: string;       // default prefix "+213 "
  email: string;
  password: string;
  termsAccepted: boolean;
  submitting: boolean;
  errors: Partial<Record<Field, string>>;
}
```

## User actions

| Action | UI feedback | API |
|---|---|---|
| Tap **Create account** | Client validation runs; if invalid, scroll to first error | — |
| Same with valid form | Button spinner; on 201, transition; on error, inline | `POST /auth/signup` |
| Tap 👁 | Toggle password visibility | — |
| Tap **←** | — | Back to [[02-signup-role]] (preserve selection) |

## Accessibility

- Each input has `accessibilityLabel="First name"`, etc.
- Phone input has `accessibilityHint="Algerian number, with or without +213"`.
- Error messages are announced via `accessibilityLiveRegion="polite"`.

## Implementation notes

- Password strength meter is **out of scope** for v1; the rule check is enough.
- The phone field's default value is `"+213 "` to nudge the Algerian format.
- After successful signup, the role chip at the top right reflects the
  role from [[02-signup-role]].

## Tests

- **Unit:** validation, error mapping.
- **Integration:** `POST /auth/signup` with the full body; assert 201 + tokens.
- **E2E:** [[../../golden-path]] step 1.

## Cross-links

- [[02-signup-role]]
- [[04-address-capture]]
- [[../../specs/api#1-auth--auth]]
- [[../../specs/auth]]