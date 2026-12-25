# Local Deployment (reference environment)

_Local-first is the reference deployment for finalization and pilot prep._
The same code moves to a VPS later; nothing here is cloud-specific.

## 1. What runs where

| Service | Port | Required | Notes |
|---|---|---|---|
| PostgreSQL 16 + PostGIS | 5432 | yes | `postgis/postgis:16-3.4`; core data, ledger, audit chain |
| Redis 7 | 6379 | yes | GEO matching, queues, pub/sub, Socket.IO adapter |
| Backend API | 3001 | yes | Fastify REST |
| Socket.IO | 3002 | yes | realtime tracking, dispatch, chat |
| Admin web | 3000 | for ops | Next.js |
| Dispatcher web | 3010 | for ops | Next.js |
| Rider web / Expo | 8081 | for demos | Expo web (native uses Expo Go) |
| Driver web / Expo | 8082 | for demos | Expo web (native uses Expo Go) |
| Merchant web / Expo | 8083 | for demos | Expo web (native uses Expo Go) |
| PgBouncer | 6432 | optional | only for scale-out tests |
| Mailpit (email inbox) | 1025 / 8025 | for auth email | SMTP catcher + web inbox |
| MinIO | 9000/9001 | optional | document/photo storage |
| OSRM / Valhalla | 5000 / 8002 | optional | routing; backend has fallbacks |
| Photon | 2322 | optional | geocoding; public fallback exists |

Maps do not need PostGIS: tiles come from OpenFreeMap/MapLibre, routing from
OSRM/Valhalla, live driver proximity from Redis GEO. PostGIS only serves spatial
SQL (see `11-deployment-capacity.md`).

## 2. Prerequisites

- Node.js 20+ and npm (workspaces).
- Docker Desktop (PostgreSQL + Redis; optional services).
- Windows PowerShell is the reference shell; commands below are cross-platform
  npm scripts where possible.

## 3. One-time setup

```bash
npm install
cp .env.example .env             # adjust secrets
# backend env (DATABASE_URL, REDIS_URL, JWT_*…)
cp apps/backend/.env.example apps/backend/.env   # if the example exists
docker pull postgis/postgis:16-3.4
docker pull redis:7-alpine
```

Frontend API URLs live in each `apps/*/.env` (`EXPO_PUBLIC_API_URL`,
`EXPO_PUBLIC_SOCKET_URL`). For a browser on the same machine use
`http://localhost:3001` / `http://localhost:3002`; for a phone over Wi-Fi use
the machine's LAN IP, e.g. `http://192.168.1.20:3001`.

## 4. Start the stack

```powershell
# 1) Database + cache (the only containers the app needs)
npm run local:db
#    equivalent: docker compose -f infrastructure/docker-compose.yml up -d postgres redis

# 1b) Local email inbox (Mailpit) — needed for OTP / password-reset tests
docker compose -f infrastructure/docker-compose.yml up -d mailpit
#    inbox: http://localhost:8025    SMTP: localhost:1025

# 2) Schema + demo data
cd apps/backend
npx prisma migrate deploy
npm run db:seed
cd ../..

# 3) Backend (API :3001 + Socket.IO :3002)
npm run dev -w @ubercole/backend

# 4) Web consoles (separate terminals)
npm run dev -w @ubercole/admin-web
npm run dev -w @ubercole/dispatcher-web

# 5) Mobile apps as web, for demo/testing (separate terminals)
npm run web -w @ubercole/rider-mobile
npm run web -w @ubercole/merchant-mobile
npx expo start --web --port 8082 --project-dir apps/driver-mobile
```

Optional infrastructure (only when you need those capabilities):

```powershell
docker compose -f infrastructure/docker-compose.yml up -d pgbouncer
docker compose -f infrastructure/docker-compose.yml up -d mailpit
docker compose -f infrastructure/docker-compose.yml up -d minio
docker compose -f infrastructure/docker-compose.yml up -d osrm valhalla
```

`docker:up` starts the core services; `docker:up:full` starts every container.

## 4b. Email and OTP

The backend picks the email provider from the environment (`apps/backend/src/services/email.service.ts`):

| Config present | Provider |
|---|---|
| `SMTP_HOST` | SMTP (Mailpit locally; SES SMTP / Brevo / Mailgun on a VPS) |
| else `SES_REGION` + `SES_FROM_EMAIL` + AWS keys | AWS SES API |
| neither | email is skipped honestly (delivery trail = SKIPPED) |

Local setup:

```powershell
# apps/backend/.env
SMTP_HOST=localhost
SMTP_PORT=1025
SMTP_SECURE=false
SMTP_FROM="UberCole <no-reply@ubercole.local>"
```

Test the OTP flow:

1. Open Mailpit at `http://localhost:8025`.
2. Call `POST /api/v1/auth/forgot-password` with a seeded email (or use the app).
3. The 6-digit code arrives in Mailpit (password-reset email is transactional,
   so it is sent even when the `email_notifications` flag is off).
4. `POST /api/v1/auth/reset-password` with the code and a new password.
5. The code is single-use and all refresh tokens are revoked.

Moving to a VPS changes only configuration: point `SMTP_*` at a real relay, or
unset SMTP and use the SES API keys. See `14-auth-local-to-vps.md`.

## 5. Verify

```powershell
npm run local:health
```

Expected: PostgreSQL, Redis, backend health/ready and Socket.IO **PASS**.
Web apps and optional services show PASS when running and SKIP otherwise.
The script exits non-zero only when a required service is down.

Useful endpoint checks:

- `http://localhost:3001/health/live` → process up
- `http://localhost:3001/health/ready` → database reachable
- `http://localhost:3001/docs` → OpenAPI/Swagger UI
- `http://localhost:9473` → multi-agent E2E dashboard (only while that harness runs)

## 6. Demo accounts

Seeded by `npm run db:seed` (see `apps/backend/prisma/seed.ts`):

| Role | Login | Password |
|---|---|---|
| Rider | rider@ubercole.test | rider12345 |
| Driver | driver@ubercole.test | driver12345 |
| Admin | admin@ubercole.test | admin12345 |
| Dispatcher | dispatcher@ubercole.test | dispatcher12345 |
| Merchant | merchant@ubercole.test | merchant12345 |

## 7. Phone testing (Expo Go)

1. Keep the backend on the LAN: it already listens on `0.0.0.0`.
2. Set the app's `EXPO_PUBLIC_API_URL` / `EXPO_PUBLIC_SOCKET_URL` to the
   machine's LAN IP (not localhost).
3. Install Expo Go on the phone, same Wi-Fi, scan the QR code from
   `npx expo start` in the app folder.
4. Driver GPS/push and background tracking behave differently on a real
   device than on web; test those on the phone.

## 8. Stop and clean up

```powershell
npm run docker:down          # containers + network (keeps volumes/data)
docker container prune -f
docker desktop stop          # on Windows, when nothing else needs Docker
```

Keep the named volumes (`postgres-data`, `redis-data`, …) so seeded data and
wallets survive. Never run a broad `docker system prune --volumes` casually.

## 9. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| Expo exits with `FetchError api.expo.dev` | No network: start with `EXPO_OFFLINE=1`. |
| `Unable to resolve …/index.ts/maps/controls` | The exact babel alias must come before `@ubercole/ui` (already configured). Restart Metro with `--clear`. |
| Next.js tries to parse `node_modules/react-native/index.js` | Do not re-export React Native modules from `@ubercole/ui`'s index; mobile-only map tools live under `@ubercole/ui/maps/controls`. |
| `CREATE EXTENSION postgis` fails | Using a plain `postgres` image or a DB without the extension; the spatial migration is conditional and skips it. Use `postgis/postgis` or install the package. |
| MinIO pull fails | Optional; the backend keeps working without object storage. Retry or pin a known tag. |
| OSRM container idles | No routing data in `osrm-data`; run the prepare script or rely on backend routing fallbacks. |
| Port already in use | Stop the old process (`Get-NetTCPConnection -LocalPort <port>`), not a broad kill. |
| Metro serves stale UI | Metro runs with `CI=1` (no watch); restart the server with `--clear`. |

## 10. Finalization checklist

- [ ] `npm install` clean on Node 20+.
- [ ] `npm run local:db` healthy; `prisma migrate deploy` reports no pending migrations.
- [ ] Seed completes; the five demo accounts can log in.
- [ ] `npm run local:health` → required services PASS.
- [ ] Backend suite: `cd apps/backend; $env:TEST_DATABASE_URL='postgresql://ubercole:ubercole@localhost:5432/ubercole_test?schema=public'; npm test` → 232/232.
- [ ] All workspace typechecks: `npm run typecheck`.
- [ ] Full journey: `npx tsx tests/e2e/all-in-one-e2e.ts` → 135/135.
- [ ] Rider booking → offer → accept → trip completes in the web apps.
- [ ] Payment confirmation and driver wallet movement visible in admin.
- [ ] Expo Go on a real phone reaches the LAN backend.
- [ ] Containers stopped and pruned when finished.

Capacity expectations for this single-machine deployment are in
`11-deployment-capacity.md` (roughly 100–250 concurrent apps locally).
