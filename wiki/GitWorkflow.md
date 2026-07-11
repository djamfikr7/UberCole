---
title: Git Workflow
status: draft
last_updated: 2026-07-11
---

# Git Workflow

Trunk-based development with feature branches, conventional commits, and PR validation.

---

## Branching Model

```
main (protected, always green)
  ├── feat/*       new feature
  ├── fix/*        bug fix
  ├── hotfix/*     production emergency
  ├── docs/*       documentation only
  ├── refactor/*   code structure change
  ├── test/*       test addition
  ├── chore/*      tooling, deps, no logic change
  └── release/*    release preparation
```

### Rules

- `main` is always deployable — no direct pushes
- Every change is a PR
- Branches short-lived (< 7 days)
- Squash-merge by default for clean linear history
- Merge commits preserved for release branches

## Branch Naming

```
<type>/<scope>-<short-description>

Examples:
  feat/auth-implement-refresh-rotation
  fix/trip-cancel-state-machine-deadlock
  docs/wiki-update-arch-diagram
  refactor/backend-extract-pricing-service
```

## Conventional Commits

Every commit message must follow Conventional Commits format:

```
<type>(<scope>): <description>

[optional body]

[optional footer(s)]

[BREAKING CHANGE: ...]
```

| Type | Description |
|------|-------------|
| `feat` | New feature |
| `fix` | Bug fix |
| `docs` | Documentation only |
| `style` | Formatting, no logic change |
| `refactor` | Code restructure, no behavior change |
| `test` | Add or fix tests |
| `chore` | Tooling, deps, build |
| `perf` | Performance improvement |
| `ci` | CI/CD changes |

Examples:

```
feat(auth): implement Argon2id password hashing
fix(trip): state machine guards CANCELLED transitions
docs(wiki): add Tech Stack page
chore(deps): bump prisma to 6.1.0
```

## Semantic Versioning

Version `MAJOR.MINOR.PATCH`:

- **MAJOR** — breaking API/architecture change
- **MINOR** — new feature (backward-compatible)
- **PATCH** — bug fix, security patch

Tagged at release time. See [[ReleaseProcess]].

## Commitlint

Enforced via `commitlint` in pre-commit hook and CI:

```bash
# .commitlintrc.json
{
  "extends": ["@commitlint/config-conventional"]
}
```

## Pull Request Process

### PR Title

PR title follows Conventional Commits:

```
feat(auth): implement refresh token rotation
```

### PR Description Template

```markdown
## What

Short description of the change.

## Why

Problem being solved or feature delivered.

## How

Implementation summary.

## Testing

How you tested.

## Related

Closes #123
[[WikiLink]]
```

### PR Validation (CI must pass)

- [ ] Build: all workspaces compile
- [ ] Type-check: `tsc --noEmit` clean
- [ ] Lint: zero ESLint errors
- [ ] Tests: 80% coverage threshold, all pass
- [ ] Prettier: formatted
- [ ] No `// TODO:` left unless PR marks it `// TODO(issue-#):`
- [ ] Wiki updated if backend/contract change
- [ ] At least 1 approval from code owner
- [ ] Conventional-commits title

### Code Owners

`.github/CODEOWNERS` declares module ownership:

```
/apps/backend/src/auth/      @backend-team
/apps/backend/src/trips/     @matching-team
/apps/admin-web/             @frontend-team
/apps/rider-mobile/          @mobile-team
/wiki/                       @docs-team
```

## Pre-commit Hooks

`lefthook.yml`:

```yaml
pre-commit:
  parallel: true
  commands:
    lint:
      run: npx eslint {staged_files} --max-warnings=0
    format:
      run: npx prettier --check {staged_files}
    typecheck:
      glob: "apps/backend/**/*.ts"
      run: cd apps/backend && npx tsc --noEmit
```

## Release Branching (Optional)

For major releases:

```
main → release/1.0.0
  - only hotfixes, doc updates, version bumps
  - merged back to main at tag time
```

See [[ReleaseProcess]].

## Tagging

```bash
git tag -a v<MAJOR>.<MINOR>.<PATCH> -m "Release vX.Y.Z"
git push origin vX.Y.Z
```

Tags trigger release pipelines (CI).

## Related

- [[CodingStandards]]
- [[ReleaseProcess]]
- [[Deployment]]
