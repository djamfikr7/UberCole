---
title: Release Process
status: draft
last_updated: 2026-07-11
---

# Release Process

Release stages, rollback procedures, canary deployments.

---

## Release Stages

```
dev → ci → staging → canary → production
```

| Stage | Environment | Audience | Auto? |
|-------|-------------|----------|-------|
| dev | Local + CI dev boxes | Engineer | Manual |
| ci | GitHub Actions | CI | Auto on PR |
| staging | Shared staging | Internal | Auto on merge main |
| canary | Production subset (5% traffic) | Real users | Auto after staging green |
| production | Production | All users | Manual promotion |

## Versioning

[[GitWorkflow]] Semantic Versioning:

- Major: breaking API
- Minor: backward-compatible feature
- Patch: bug fix

## Release Cadence

| Type | Cadence | Notes |
|------|---------|-------|
| Patch | As needed (hot-fixes) | Immediate |
| Minor | Bi-weekly | Tuesday releases |
| Major | Quarterly or on demand | Scheduled |

## Pre-Release Checklist

- [ ] All PRs merged
- [ ] CI green (lint + typecheck + tests + coverage)
- [ ] `release/x.y.z` branch created
- [ ] Version bumped in `package.json` files
- [ ] Changelog updated
- [ ] Migration plan if DB changes
- [ ] Rollback plan documented
- [ ] On-call acknowledged
- [ ] Smoke tests prepared
- [ ] Customer comms drafted (if user-facing)

## Canary Deployment

### Strategy

- 5% of traffic → canary fleet
- 95% of traffic → stable fleet
- Compare error rates, latency, business metrics
- Auto-rollback if canary degrades > 20% on key metric

### Decisioning

- Promote: 24h canary healthy → promote 100%
- Rollback: any of:
  - Error rate spike > 20%
  - Latency p95 degradation > 30%
  - Manual abort by on-call

### Tooling

- Custom traffic-splitter or Argo Rollouts / Spinnaker
- Real-time comparison dashboards

## Hot Fix Path

```
hotfix/oauth-secret-leaked
   ↓
PR target: main
   ↓
After merge: deploy to staging → smoke → production
```

## Database Migrations

### Forward-compatible

- Migration adds nullable columns (no drop, no rename)
- Multi-deploy: deploy code using NEW schema → then migrate OLD schema
- Migration runs alongside code

### Backward-incompatible

- Feature flagged during deploy
- Two-phase: deploy safe version, then migrate, then flip flag

### Migration Runbook

1. Snapshot DB
2. Run migration: `npm run db:migrate -- deploy`
3. Verify table health: `psql -c 'SELECT count(*) FROM ...'`
4. Smoke test critical paths
5. If fails: restore snapshot, investigate

## Rollback Procedure

### Stateless services (Backend, Web)

```bash
# Tag last known good
docker pull ubercole/backend:v1.0.0

# Deploy previous version
kubectl rollout undo deployment/backend --to-revision=N

# Or with docker-compose:
docker-compose up -d --force-recreate backend
```

### Database

- Migrations are FORWARD ONLY (never roll back DB)
- If schema change problematic: fix forward with new migration
- Restore from backup only if data loss

### Mobile App

- App store re-build + emergency update (iOS fast-track review)
- OTA via Expo Updates for JS-only fixes
- For native native crash: deactivate OTA, push via store

## Release Documentation

Each release includes:

```markdown
# Release vX.Y.Z

## Summary

What this release delivers.

## Features

- feat(scope): description (#PR)

## Bug Fixes

- fix(scope): description (#PR)

## BREAKING CHANGES

- ...

## Migration Notes

- Run `npm run db:migrate`
- Update .env variables

## Rollout

- 5% canary: HH:MM UTC
- 100%: HH:MM UTC

## Rollback Plan

- Revert to vX.Y.(Z-1)
- No DB changes
```

## Hot `release/x.y.z` Branch Workflow

```bash
# Create
git checkout main && git pull
git checkout -b release/1.2.0

# Bump versions
npx lerna version 1.2.0 --no-push

# Allow doc updates, fixes
git commit -am "docs: update CHANGELOG for 1.2.0"

# Merge to main, tag, back-merge
git checkout main
git merge --squash release/1.2.0
git tag -a v1.2.0 -m "Release 1.2.0"
git push origin main --tags
git branch -d release/1.2.0
```

## Customer Communication

| Type | Channel | Time |
|------|---------|------|
| Major feature | Email + in-app banner | 1 week before |
| Breaking change | Email + blog post + in-app banner | 1 month before |
| Bug fix | In-app banner (if affected) | Day of |
| Maintenance window | Email + status page | 3 days before |

## Related

- [[GitWorkflow]]
- [[Deployment]]
- [[IncidentResponse]]
