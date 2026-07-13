# State Management — Git Workflow & Version Control

## Purpose

This file captures the **complete, approved git conventions** for this project, including branch strategy, commit format, release tagging (VR), and what must be preserved across sessions.

This is the **single source of truth** for git state. Do not re-derive rules from memory — edit this file when conventions change.

---

## 1. Branch Model

| Branch | Purpose | Protected? |
|--------|---------|-----------|
| `main` | Production-ready code. All merges land here after review. | Yes — PR required |
| `feat/*` | Feature work. One logical change per branch. | No |
| `fix/*` | Bug fixes. Cherry-pick to `main` if urgent. | No |
| `chore/*` | Tooling, lint, deps, docs — no runtime changes. | No |
| `release/*` | Stabilization before a tagged release. | Yes |

**Rules**
- Never commit directly to `main`. Always open a PR.
- Branch names must be kebab-case: `feat/pricing-engine`, `fix/auth-token-refresh`, `chore/upgrade-expo-51`
- Delete branches after merge. Keep repo tidy.

---

## 2. Commit Convention

```
<type>(<scope>): <subject>
<blank line>
<body>
<blank line>
<footer>
```

### Types

| Type | When to use |
|------|-------------|
| `feat` | New feature (user-visible behavior) |
| `fix` | Bug fix (wrong behavior) |
| `refactor` | Code change that neither fixes a bug nor adds a feature |
| `chore` | Tooling, deps, CI, lint — no runtime effect |
| `docs` | Documentation only |
| `test` | Adding or updating tests |
| `perf` | Performance improvement |
| `style` | Formatting, missing semicolons — no logic change |
| `revert` | Reverts a previous commit |

### Scope

Use the module or package that is most affected:

- `backend` — server-side code
- `frontend` — generic across all 4 apps
- `admin-web`, `dispatcher-web`, `rider-mobile`, `driver-mobile` — app-specific
- `shared`, `ui` — `packages/*` monorepo packages
- `ci`, `docker`, `wiki` — infra or docs

### Subject

- imperative mood: "add" not "added" or "adds"
- lowercase
- no period at the end
- max 72 characters

### Body (optional)

- Explain **why** the change is needed, not what changed (the diff shows that)
- Wrap at 72 chars
- Can include reference to wiki page: `(per wiki/modules/Pricing.md)`

### Footer (optional)

- `BREAKING CHANGE: <description>` — if the change breaks API or behavior
- `Refs #<issue>` — link to tracking issue if any

---

## 3. VR (Versioned Release) Strategy

### What is a VR?

A **VR** (versioned release) is a semantic version tag on `main` that marks a deployable, tested, documentable snapshot of the system.

Format: `v<major>.<minor>.<patch>` per [SemVer](https://semver.org/)

| Bump | When |
|------|------|
| major | Breaking API change, DB schema migration that drops data, or protocol change |
| minor | New feature, new endpoint, new app screen — backward-compatible |
| patch | Bug fix, typo, test update, doc correction — no behavior change |

### VR Workflow

```
1. Create release branch:  git checkout -b release/v0.5.0 main
2. Bump version in:
   - apps/backend/package.json
   - apps/*/package.json (if they have independent versions)
   - docs/CHANGELOG.md
3. Smoke-test: docker compose up + happy-path script
4. Open PR: release/v0.5.0 → main
5. After merge + CI green: git tag -a v0.5.0 -m "Release v0.5.0"
6. Push tag: git push origin v0.5.0
7. Trigger deploy pipeline (if automated)
```

### Current VR

Tracked in `wiki/log.md` under **## Version History**. Always increment `last_updated` in the relevant wiki module after a VR.

---

## 4. Session State Preservation

### What must survive across sessions

| Item | Location | Notes |
|------|----------|-------|
| Active VR + pending features | `wiki/log.md` → **Next iteration** section | Update before ending each session |
| Branch you are on + uncommitted work | `git status` output saved in session notes | Re-check at session start |
| Module completion status | `wiki/modules/*.md` → `status: draft\|in-progress\|done` | Flip to `done` after commit + test pass |
| Open questions / decisions | `wiki/DecisionLog.md` | Append with timestamp |
| Running services + ports | Memory or session notes | `backend:3001`, `socket:3002`, frontend ports |

### Session start checklist

1. `git status` — working tree clean?
2. `git log --oneline -5` — last 5 commits — does the top match what you expect?
3. Read `wiki/log.md` last entry — what was the last completed loop step?
4. Read `wiki/modules/*.md` for any `status: in-progress` items
5. Run `npx tsc --noEmit -p apps/<ws>/tsconfig.json` for workspaces touched in the previous session

### Session end checklist

1. All `npx tsc --noEmit` green for touched workspaces
2. All new tests pass (`npx vitest run`)
3. All new/changed wiki pages updated (`last_updated`, status, actual implementation section)
4. Working tree clean (commits landed or stashed)
5. `wiki/log.md` updated with:
   - What was shipped (commit hash + summary)
   - What is next
   - Any blockers

### State file vs wiki

- **`state-management.md` (this file):** Git rules, workflows, conventions — stable, changes rarely
- **`wiki/log.md`:** Chronological session log — append-only, timestamped entries
- **`wiki/DecisionLog.md`:** Decisions and `ADRs` — append with rationale

**Never** overwrite `wiki/log.md`. Always append. This file (`state-management.md`) can be edited when conventions change.

---

## 5. Conflict Resolution

### Before rebasing

```
git fetch origin
git rebase origin/main
```

If conflicts:
1. Read the conflict markers — understand both sides
2. Prefer the **newer code** (theirs) unless it breaks tests
3. Run `npx tsc --noEmit` + `npx vitest run` after resolving each conflict
4. Force-push only to your own feature branch, never to `main`

### Merge commits vs squash

- **Feature branches to main:** Squash merge (clean linear history)
- **Release branches:** Merge commit (preserves the release bubble in history)
- **Hotfixes:** Cherry-pick to main, then merge back to develop/feat

---

## 6. What Was Missed / Overlooked

If you inherit a partially-completed session:

1. `git diff main...HEAD` — see what changed since last VR
2. Check `wiki/modules/*.md` `status:` field — modules marked `in-progress` need closure
3. Run the full backend test suite (`cd apps/backend && npx vitest run`) — regressions from partial refactors
4. Look for `TODO`, `FIXME`, `HACK` in new files — cleanup before merge
5. Verify the `import` graph — circular deps often sneak in during service extraction

**Common oversights from session-031 → 032 handoff:**
- Old `validatePromo` in `pricing.service.ts` shadowed the new `promotions.service.ts` version — caused 5 typecheck errors until imports were fixed
- `trip.routes.ts` inline `calculateFare` duplicated the pricing service — refactor to single source of truth
- `PaymentStatus` enum used `SUCCESS` not `SUCCEEDED` — schema-first check missed initially
- `promotionRoutes` registered in `index.ts` but `paymentRoutes` was forgotten — caused 404s on `/payments/*`

**Prevention:** always `grep -r "from '../services/X" src/routes/` after adding a new service to verify routes register it.

---

## 7. Quick Reference Commands

```bash
# Typecheck (backend)
npx tsc --noEmit -p apps/backend/tsconfig.json

# Lint (backend)
npx eslint apps/backend/src --ext .ts --quiet

# Test (backend)
cd apps/backend && npx vitest run

# Check VR tags
git tag -l | sort -V | tail -5

# See what's in flight
git log --oneline --all --graph -10

# Stash + switch context
git stash push -m "WIP: description"
git checkout main

# Recover stash
git stash list
git stash pop stash@{0}
```

---

*Last updated: 2026-07-12 — initial creation post-session-032 handoff*
