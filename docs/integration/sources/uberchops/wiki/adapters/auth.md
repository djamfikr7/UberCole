# Auth adapter

> **Local JWT** by default. **Clerk** as the cloud promotion. Same
> `AuthService` interface either way.

## 0. Files

```
packages/adapters/auth/
├── interface.ts        ← AuthService (the contract)
├── local.ts            ← bcrypt + jsonwebtoken (Phase 1 default)
├── cloud.ts            ← Clerk (Phase 5; stubbed until promoted)
└── index.ts            ← reads AUTH_TIER; exports the right one
```

## 1. Interface

```ts
// packages/adapters/auth/interface.ts
export interface AuthService {
  signup(input: SignupInput): Promise<{ user: User; tokens: TokenPair }>;
  login(input: LoginInput): Promise<{ user: User; tokens: TokenPair }>;
  refresh(refreshToken: string): Promise<TokenPair>;
  logout(refreshToken: string): Promise<void>;
  verify(token: string): Promise<JwtPayload>;
  me(userId: string): Promise<User>;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  accessExpiresInSec: number;   // 900
  refreshExpiresInSec: number;  // 604800
}
```

## 2. Local impl (`local.ts`)

- **Password hashing:** bcrypt, cost 12.
- **Access token:** HS256 JWT, 15 min, payload `{ sub, userType, iat, exp }`.
- **Refresh token:** HS256 JWT, 7 days, payload `{ sub, typ: "refresh", iat, exp }`.
- **Storage:** `RefreshToken.tokenHash = SHA-256(refreshToken)` — a DB leak
  does not grant access.
- **Rotation:** every `/auth/refresh` issues a new pair and revokes the
  old `RefreshToken`.

## 3. Cloud impl (`cloud.ts`, Phase 5)

- Uses Clerk's SDK with `CLERK_SECRET_KEY` and `CLERK_PUBLISHABLE_KEY`.
- On signup/login, the local DB still owns the `User` row (for FK relations
  to Restaurant, Rider, Order). Clerk owns the auth lifecycle; the local
  row is mirrored via Clerk's webhooks (`user.created`, `user.updated`).
- `/auth/refresh` becomes `clerk.sessions.verifySession()` + mint a local
  short-lived JWT that the rest of the codebase still understands.
- A one-time **forced re-login** is required on the cutover day (existing
  JWTs are invalidated; documented in the migration runbook).

## 4. Tier selector

```ts
// packages/adapters/auth/index.ts
const tier = process.env.AUTH_TIER ?? 'local';
export const Auth: AuthService = tier === 'clerk' ? new Cloud() : new Local();
```

## 5. Env vars

```bash
AUTH_TIER=local
JWT_SECRET=dev-secret-change-me-in-production   # required; fail-fast if unset in prod

# Cloud (Phase 5):
# AUTH_TIER=clerk
# CLERK_SECRET_KEY=sk_test_…
# CLERK_PUBLISHABLE_KEY=pk_test_…
```

## 6. What this enables

- [[../specs/auth]] — the JWT spec.
- [[../specs/api#1-auth--auth]] — the endpoints.
- [[../screens/customer/01-login]] / [[../screens/customer/03-signup-form]] / [[../screens/admin/01-login]] — the UIs.

## 7. Tests

- Unit: signup → login → refresh → logout; refresh rotation.
- Integration: revoke a refresh; assert the next refresh attempt 401s.
- E2E: [[../golden-path]] steps 1–2.