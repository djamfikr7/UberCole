# Authentication: local → VPS

_How UberCole authenticates today, what changes when it moves to a VPS, and what must be true before public users._

## 1. What exists

| Piece | Implementation |
|---|---|
| Access token | JWT, `JWT_SECRET`, 15 min (`JWT_EXPIRES_IN`) |
| Refresh token | JWT, `JWT_REFRESH_SECRET`, 7 days, stored in `RefreshToken` rows |
| Revocation | `POST /auth/logout`, session list/revoke endpoints (`/auth/sessions`, `revoke-others`, `revoke-all`) |
| Mobile storage | Expo SecureStore |
| Web storage | `localStorage` (admin/dispatcher) + middleware cookie for route guarding |
| Password hashing | Argon2id |
| Password reset (OTP) | 6-digit code, SHA-256 hash in Redis, 10 min TTL, single use, revokes all sessions |
| OTP delivery | Email through SMTP (Mailpit locally) or SES; `forceEmail` bypasses the marketing flag |
| Phone/SMS | Twilio adapter exists for notifications; SMS OTP is **not** implemented |

## 2. OTP flow (email)

```
POST /auth/forgot-password { email }
        │  always returns the same generic message (anti-enumeration)
        ▼
 6-digit code ──► Redis  password_reset:<userId> = sha256(code), EX 600
        │
        └──► notification (in-app) + email (SMTP/SES, forced)
                 │
                 ▼
POST /auth/reset-password { email, code, newPassword }
        │  compares sha256(code)
        ├─ mismatch/expired → 400 INVALID_CODE
        └─ success → argon2 hash, delete code, revoke ALL refresh tokens
```

The code is never stored in plaintext, and it is only logged outside production.

## 3. Configuration: local vs VPS

| Variable | Local | VPS |
|---|---|---|
| `JWT_SECRET` | dev default | **strong random**, e.g. `openssl rand -hex 48` |
| `JWT_REFRESH_SECRET` | dev default | **different strong random** |
| `NODE_ENV` | development | production (the backend refuses to boot with dev secrets) |
| `DATABASE_URL` | localhost Postgres | managed/DB container, TLS if remote |
| `REDIS_URL` | localhost | private network, password, `noeviction` for queues |
| `SMTP_HOST/PORT/USER/PASS` | Mailpit `localhost:1025` | SES SMTP / Brevo / Mailgun relay with TLS |
| or `SES_*` + AWS keys | unset | SES API alternative |
| `CORS_ORIGIN` | localhost ports | the real HTTPS console domains |
| `TWILIO_*` | unset | set when SMS is enabled |
| HTTPS | not needed | required (Caddy/Traefik in front of :3001/:3002) |

No application code changes: provider selection is environment-driven
(`email.service.ts`), and the JWT secrets are read at boot.

## 4. Migration steps

1. **Secrets**: generate new JWT secrets, set `NODE_ENV=production`, and confirm the
   backend boots (a guard rejects the dev defaults).
2. **TLS**: put the API and Socket.IO behind HTTPS (`https://api.<domain>`,
   `wss://`), update `CORS_ORIGIN`, and update every app's API/socket URL.
3. **Email**: create a relay account (or SES identity), verify the sending domain
   (SPF/DKIM/DMARC), set `SMTP_*` or `SES_*`, and send one OTP to a real inbox.
4. **Database**: run `prisma migrate deploy`; keep Redis for OTP TTLs.
5. **Sessions**: existing refresh tokens remain valid after the move unless revoked;
   use `revoke-all` when rotating secrets.
6. **Mobile**: rebuild/point Expo apps at the public URLs; SecureStore tokens survive
   app updates but not reinstall.
7. **Rate limits**: verify login/OTP throttling from outside.
8. **Smoke test**: login, refresh, logout, forgot-password → email → reset →
   old sessions rejected.

## 5. Security checklist

- [x] Argon2id password hashing.
- [x] OTP hashed in Redis, 10 min TTL, single use, sessions revoked on reset.
- [x] Generic forgot-password response (no account enumeration).
- [x] Dev JWT fallbacks rejected in production (added 2026-12-18).
- [x] OTP code not logged in production.
- [ ] Per-route OTP/login rate limits verified (global limiter exists; tune auth routes).
- [ ] Web tokens moved to `httpOnly` cookies (localStorage is XSS-readable).
- [ ] SMS OTP for phone-first users (Twilio adapter ready, flow not built).
- [ ] Email domain authentication (SPF/DKIM/DMARC) before sending real mail.
- [ ] 2FA / device management for admin accounts.

## 6. Verification commands

```powershell
# Local: OTP lands in Mailpit
docker compose -f infrastructure/docker-compose.yml up -d mailpit
# then POST /auth/forgot-password and open http://localhost:8025

# Backend auth tests
cd apps/backend
$env:TEST_DATABASE_URL='postgresql://ubercole:ubercole@localhost:5432/ubercole_test?schema=public'
npm test

# Typecheck
npm run typecheck -w @ubercole/backend
```
