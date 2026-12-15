# Authentication

> **Phase 1: local JWT** (bcrypt + HS256 access + 7-day refreshable refresh).
> **Phase 5: Clerk** behind the same `AuthService` interface.
> The Fastify `auth` plugin is the single point that verifies tokens and
> attaches `req.user`.

## 0. Threat model

- Passwords are stored hashed; never logged; never returned in API responses.
- Tokens are short-lived; refresh tokens are stored server-side (revocable).
- Every route that touches user data validates the JWT.
- Role gating is enforced server-side, not just hidden in the UI.
- Admin accounts are seeded; no public signup.

## 1. Endpoints

See [[../specs/api]] §1. Quick recap:

| Endpoint | Purpose |
|---|---|
| `POST /auth/signup` | Create user, return access + refresh |
| `POST /auth/login` | Verify password, return tokens |
| `POST /auth/refresh` | Rotate refresh, return new access |
| `POST /auth/logout` | Revoke refresh, 204 |
| `GET /auth/me` | Return the authenticated user |

## 2. Token shape

### 2.1 Access token (15 min)

```json
{
  "sub": "ckxxxxxxxxxxxxxxxxxxxxxxx",
  "userType": "CUSTOMER",
  "iat": 1718800000,
  "exp": 1718800900
}
```

Signed with HS256 using `JWT_SECRET` (env). Verified on every request by
the `auth` plugin (see §4).

### 2.2 Refresh token (7 days)

A separate JWT with the same secret but a `typ: "refresh"` claim and a longer
expiry. The DB stores only its **SHA-256 hash** (`RefreshToken.tokenHash`) so a
DB leak doesn't grant access. On every refresh, the old token is revoked and
a new one is issued (rotation).

## 3. Storage

| Surface | Storage |
|---|---|
| Mobile | `expo-secure-store` key `uberchops.tokens` → `{ accessToken, refreshToken }` |
| Web (admin) | httpOnly, Secure, SameSite=Lax cookies (`access_token`, `refresh_token`) |

Both surfaces re-hydrate the auth state on app boot:
- Mobile: read from SecureStore, hit `GET /auth/me` to validate.
- Web: cookies auto-send; Fastify verifies on every request.

## 4. The `auth` plugin

```ts
// services/api/src/plugins/auth.ts (sketch)
import fp from 'fastify-plugin';
import fastifyJwt from '@fastify/jwt';

export default fp(async (app) => {
  await app.register(fastifyJwt, { secret: process.env.JWT_SECRET! });

  app.decorate('authenticate', async (req, reply) => {
    try { await req.jwtVerify(); }
    catch { reply.code(401).send({ error: { code: 'UNAUTHORIZED', message: '...' } }); }
  });

  app.decorate('requireRole', (...roles) => async (req, reply) => {
    if (!req.user) return reply.code(401).send(...);
    if (!roles.includes(req.user.userType))
      return reply.code(403).send({ error: { code: 'FORBIDDEN', message: '...' } });
  });
});
```

Usage:
```ts
app.post('/restaurants', {
  preHandler: [app.authenticate, app.requireRole('VENDOR')],
}, handler);
```

## 5. First-time flow

```
1. POST /auth/signup { email, password, userType: CUSTOMER, ... }
   → bcrypt cost 12
   → insert User
   → insert RefreshToken
   → sign access + refresh
   → return { accessToken, refreshToken, user }

2. Client stores tokens
3. Every request: Authorization: Bearer <access>
4. On 401: POST /auth/refresh { refreshToken }
   → if valid + not revoked: rotate
   → return new access (and new refresh if rotating)
5. On logout: POST /auth/logout
   → mark refresh token revoked
```

## 6. Refresh-token rotation

- Every `/auth/refresh` issues a **new** refresh token and revokes the old.
- This limits the blast radius of a leaked refresh token.
- A refresh token used after rotation → server returns 401, the client must
  re-login. (Detect token reuse; in Phase 5 this triggers an alert email.)

## 7. Role gating matrix

| Route | Required role(s) |
|---|---|
| `GET /restaurants` (list) | any |
| `POST /restaurants` | VENDOR |
| `PATCH /restaurants/:id` | VENDOR (owner) or ADMIN |
| `POST /admin/restaurants/:id/accept` | ADMIN |
| `POST /dishes` | VENDOR (owner of `restaurantId`) |
| `POST /orders` | CUSTOMER |
| `POST /orders/:id/accept` | VENDOR (owner) |
| `POST /orders/:id/claim` | RIDER (online, not blocked) |
| `POST /orders/:id/deliver` | RIDER (assigned) |
| `GET /admin/*` | ADMIN |

## 8. The `AuthService` interface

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
```

The default is `local-jwt` (`packages/adapters/auth/local.ts`). The Clerk
implementation (`packages/adapters/auth/clerk.ts`) is stubbed until Phase 5.

## 9. Security checklist (Phase 1 acceptance)

- [ ] bcrypt cost 12
- [ ] `JWT_SECRET` is set; if unset and `NODE_ENV=production`, server refuses to start
- [ ] Refresh tokens are SHA-256 hashed before storage
- [ ] All `/admin/*` routes use `requireRole('ADMIN')`
- [ ] `/orders` create uses `requireRole('CUSTOMER')`
- [ ] Error responses never include stack traces
- [ ] CORS allow-list is explicit (`CORS_ORIGINS`)
- [ ] Rate-limit `/auth/login` (Phase 4) — 5 req/min per IP

## 10. What this means for screens

- [[../screens/customer/01-login]] and [[../screens/customer/03-signup-form]] call `/auth/*`.
- [[../screens/admin/01-login]] uses the same endpoints but verifies `userType=ADMIN`.
- The mobile app gates the post-login route stack on `req.user.userType`
  (expo-router groups: `(customer)`, `(vendor)`, `(rider)`).
- A vendor with a pending restaurant still logs in to the vendor app —
  they just can't toggle "Open" until the admin approves (enforced server-side).