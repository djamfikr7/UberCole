---
title: Contributing
status: draft
last_updated: 2026-07-11
---

# Contributing

How to contribute to UberCole.

---

## Quick Start

```bash
git clone git@github.com:ubercole/ubercole.git
cd ubercole
cp .env.example .env          # fill in values
cd infrastructure && docker compose up -d
cd ..
npm install
npm run db:migrate -w @ubercole/backend
npm run dev
```

## Dev Setup

### Prerequisites

- Node.js ≥ 22
- npm ≥ 10
- Docker + Docker Compose
- PostgreSQL client (psql)

### Recommended

| Tool | Purpose |
|------|---------|
| VSCode | Editor |
| Cursor | AI-assisted |
| Postman / Insomnia | API testing |
| TablePlus / pgAdmin | DB inspect |
| Expo Go | Mobile dev |

### Editor Config

`.vscode/settings.json` (committed):

```json
{
  "editor.formatOnSave": true,
  "editor.defaultFormatter": "esbenp.prettier-vscode",
  "typescript.tsdk": "node_modules/typescript/lib"
}
```

Recommended extensions: TypeScript, ESLint, Prettier, Prisma.

## First Contribution Path

1. Pick an issue tagged `good-first-issue`
2. Comment to claim it
3. Fork + branch + code + test + PR
4. Address review feedback
5. Squash-merge

## Branching

Feature branches from `main`:

```
git checkout main && git pull
git checkout -b feat/auth-implement-2fa  # example
```

See [[GitWorkflow]].

## Commit Messages

Conventional commits. Examples:

```
feat(auth): implement refresh token rotation
fix(trip): prevent double-cancel race
docs(wiki): update Glossary
chore(deps): bump prisma to 6.1.0
```

## Pull Request Process

1. Update wiki if your change:
   - Adds/changes an API endpoint (→ [[APIStandards]])
   - Modifies a data model (→ relevant module)
   - Adds SDK behavior (→ relevant module)

2. Ensure CI passes:
   - lint
   - typecheck
   - unit tests
   - coverage threshold
   - contract tests (if API change)

3. Get approval:
   - 1 nod from a code owner
   - Optionally second review for risky changes

4. Squash merge.

## Code Review Checklist (Reviewers)

- [ ] Reasoning is clear
- [ ] Tests added (happy + alternate path)
- [ ] Public API surface updated
- [ ] Wiki updated if contract changed
- [ ] Type-safe (no `any`)
- [ ] Comments explain WHY (not what)
- [ ] Performance acceptable (no N+1)
- [ ] Error handling correct
- [ ] Translation keys added (if UI)

## Module Ownership

`CODEOWNERS`:

```
/apps/backend/src/auth/          @backend-team
/apps/backend/src/trips/         @matching-team
/apps/admin-web/                 @frontend-team
/apps/rider-mobile/              @mobile-team
/wiki/                           @docs-team
/infrastructure/                 @devops-team
```

PRs touching a path auto-request review from owner.

## Coding Standards

Strict TypeScript + ESLint + Prettier. See [[CodingStandards]].

### Common Lint Fixes

```bash
npm run lint -- --fix
```

## Testing

```bash
# Unit / integration (per package)
npm test -w @ubercole/backend

# E2E
npm run test:e2e

# Load (k6)
npm run test:load
```

Coverage threshold: 80% lines for backend, 75% branches.

## Local Resources

- API docs: `http://localhost:3001/docs`
- MinIO console: `http://localhost:9001` (ubercole / ubercole123)
- Prisma Studio: `npx prisma studio`

## Communication

| Channel | Purpose |
|---------|---------|
| Slack `#help-devdesk` | General questions |
| Slack `#incidents` | During Sev 1-2 incidents |
| GitHub Issues | Bug + feature tracking |
| GitHub PRs | Code review |
| Weekly sync | Updates + blockers |

## Release Cadence

| Type | Cadence |
|------|---------|
| Patch | Hot fix — as needed |
| Minor | Bi-weekly |
| Major | Quarterly |

See [[ReleaseProcess]].

## Code of Conduct

1. Be respectful.
2. Critique ideas, not people.
3. Defaults to open, transparent decision making.
4. Disagree and commit when blocked.

## Related

- [[GitWorkflow]]
- [[CodingStandards]]
- [[TestingStrategy]]
- [[Deployment]]
