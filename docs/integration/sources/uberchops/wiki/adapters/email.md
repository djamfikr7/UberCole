# Email adapter

> **Mailpit** (local SMTP catch-all) by default. **Resend** as the cloud
> promotion. Same `EmailService` interface.

## 0. Files

```
packages/adapters/email/
├── interface.ts
├── mailpit.ts          ← SMTP via nodemailer → localhost:1025 (Phase 1 default)
├── resend.ts           ← Resend HTTP API (Phase 5)
└── index.ts
```

## 1. Interface

```ts
export interface EmailService {
  send(input: {
    to: string;
    subject: string;
    html: string;
    text?: string;
    from?: string;
  }): Promise<{ messageId: string }>;
}
```

## 2. Local impl (`mailpit.ts`)

- Uses `nodemailer` with SMTP `localhost:1025` (Mailpit's SMTP port).
- Web UI: `http://localhost:8025` — every email is captured there for inspection.
- No authentication needed in dev.

## 3. Cloud impl (`resend.ts`, Phase 5)

- POSTs to `https://api.resend.com/emails` with the API key in the
  `Authorization: Bearer …` header.
- Requires a verified sending domain in Resend.

## 4. Env vars

```bash
EMAIL_TIER=local
SMTP_HOST=localhost
SMTP_PORT=1025
SMTP_USER=
SMTP_PASS=
EMAIL_FROM="UberChops <noreply@uberchops.local>"

# Cloud:
# EMAIL_TIER=resend
# RESEND_API_KEY=re_…
```

## 5. What this enables

Phase 1 uses email sparingly:
- Password reset emails (Phase 5).
- Vendor approval notification (Phase 4.1).
- Weekly vendor statement (Phase 5).

The interface is built now so Phase 5 wiring is a one-line swap.

## 6. Inspecting local email

```bash
# Mailpit is in docker-compose.yml; start it:
pnpm db:up

# Open the UI:
open http://localhost:8025
```

Every email sent in dev lands there. It's invaluable for debugging
template + rendering issues without leaving localhost.