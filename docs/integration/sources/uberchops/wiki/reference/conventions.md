# Conventions

> **One-liner per rule.** Every agent reads this on day 1. The CI enforces
> the ones that can be enforced (money, no console.log, file length).

## File layout

- `services/api/src/routes/<resource>.ts` — one resource per file.
- `services/api/src/routes/<resource>.ts` ≤ 150 lines; extract services to
  `services/api/src/lib/<concern>.ts` when it grows.
- `services/api/src/plugins/<plugin>.ts` — one Fastify plugin per file.
- `apps/mobile/app/(<role>)/<route>.tsx` — expo-router groups by role.
- `apps/mobile/components/<Component>.tsx` — PascalCase.
- `apps/admin/src/pages/<Page>.tsx` — PascalCase.
- `apps/admin/src/components/<Component>.tsx` — PascalCase.
- `packages/adapters/<concern>/<tier>.ts` — `<concern>.local.ts`, `<concern>.cloud.ts`.
- `packages/types/src/index.ts` — the contract; coordinator owns this file.

## Money

- **Always integer DZD.** Field names use `*Cents` for compatibility with the
  source tutorial even though there are no subdivision in DZD.
- **Never floats.** No `Number.parseFloat`, no division by 100.
- The only formatter is `services/api/src/lib/money.ts` (server) and
  `apps/mobile/lib/money.ts` (client). They use
  `Intl.NumberFormat('ar-DZ', { style: 'currency', currency: 'DZD', maximumFractionDigits: 0 })`.
- The only parser is `parseDzd()` in the same files; it rounds to integer.
- CI test: `expect(totalCents).toBe(Math.round(subtotalCents * 1.1))`.

## IDs

- **cuid()** for everything. No auto-increment integers.
- Never expose an internal id in a URL without a guard (e.g. `/orders/:id`
  is fine because the auth plugin checks ownership).

## Error shape

Every error response:
```json
{ "error": { "code": "STRING_CODE", "message": "Human readable", "details": {} } }
```
- `code` is SCREAMING_SNAKE_CASE.
- `message` is short, user-safe, and never leaks a stack trace.
- `details` is optional, structured, machine-readable.

## Time

- **UTC in the DB.** Always.
- Format in the client with `Africa/Algiers` timezone.
- Relative time on mobile ("2 min ago") via `Intl.RelativeTimeFormat('en', { numeric: 'auto' })`.

## Logs

- `pino` (structured JSON) in production.
- `pino-pretty` in dev (colours + readable timestamps).
- **No `console.log` in production code.** CI grep blocks it.
- Every state-machine transition logs `{ event: 'order.status_change', orderId, from, to, actor }`.

## Auth

- Access JWT: HS256, 15 min, payload `{ sub, userType, iat, exp }`.
- Refresh JWT: 7 d, stored hashed in DB; rotation on every refresh.
- Mobile tokens: `expo-secure-store` under `uberchops.tokens`.
- Web tokens: httpOnly cookies.

## Routes

- Every route has a JSON Schema for req + res (validation is free with Fastify).
- `preHandler: [app.authenticate, app.requireRole('VENDOR')]` for protected routes.
- `app.authenticate` attaches `req.user`.
- `app.requireRole(...)` 403s on mismatch.

## Database

- Forward-only migrations. Never edit an applied migration.
- One migration per logical change.
- Indexes added in §"Indexes (must-have)" of [[../specs/data-model]] are
  created in the initial migration.

## Adapters

- Routes import `@uberchops/adapters/<concern>` (the index).
- Routes NEVER import the concrete `local` or `cloud` impl.
- The index reads `<CONCERN>_TIER` and exports the right one.

## Wiki

- This folder **is the contract**. New code = new wiki page (or new section).
- The [[../index]] is the entry point. Update it when you add a new page.
- Use `[[wikilinks]]` liberally — they're the graph.

## Git

- One feature per PR.
- PR description has a NARRATE block (what was built, what was verified,
  what was NOT verified).
- Coordinator merges; `/graphify` regenerates the wiki before merge.

## Naming

- PascalCase for React components.
- camelCase for variables, functions, methods.
- SCREAMING_SNAKE_CASE for enum members + error codes.
- kebab-case for files that aren't React (`fastify-plugin.ts` is the only
  exception).
- `id` for primary keys, `<resource>Id` for foreign keys.

## Dates

- ISO 8601 strings everywhere on the wire.
- `Date` objects only inside the codebase; convert at the boundary.

## Tests

- Vitest for unit + integration.
- Playwright for e2e ([[../golden-path]]).
- Supertest for API integration (deprecated in favour of `fastify.inject`).
- A test file per source file (`foo.ts` → `foo.test.ts`).
- 80% coverage on `services/api/src/lib/**`; lower threshold OK for UI.