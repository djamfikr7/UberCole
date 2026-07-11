---
title: Incident Response
status: draft
last_updated: 2026-07-11
---

# Incident Response

Severity levels, on-call procedures, postmortem template.

---

## Severity Levels

| Sev | Impact | Response | Notify |
|-----|--------|----------|--------|
| **Sev 1** | Critical: full outage of platform OR rider/driver money-affecting bug | Within 15 min | On-call + Manager + Director |
| **Sev 2** | Major: significant feature broken OR latency > 5x target | Within 1 hour | On-call + Tech Lead |
| **Sev 3** | Minor: minor feature broken OR customer-reported bug surfaced | Within 24 hours | Slack channel, owner ack |
| **Sev 4** | Backlog: minor cosmetic, internal-only | Best effort | Auto ticket |

## Sev 1 Triggers

| Trigger | Example |
|---------|---------|
| API completely down | All 5xx for 1+ min |
| Database unreachable | > 50% queries failing |
| Auth0 employment disabled | Auth broken |
| Payment double-charged | Refunds needed |
| Driver app crashed en masse | App store / OTA broken |
| Realtime off for IZA | Sockets down |

## On-Call

### Rotation

- Weekly on-call rotation (alternating team members)
- On-call starts Monday 10am UTC, ends next Monday 10am UTC
- Backup on-call in same week (escalation path)

### Contact

- PagerDuty primary alert
- SMS fallback (PD + phone)
- Slack #incidents as live channel

### On-Call Responsibility

1. Acknowledge PagerDuty alert within 5 min
2. Open incident Slack channel
3. Run book for the trigger
4. Communicate updates every 15 min during active incident
5. Drive toward resolution or mitigation
6. Schedule postmortem

## Incident Lifecycle

```
detected (alert or human)
   ↓
acknowledged (on-call)
   ↓
investigated (run book, log review)
   ↓
mitigated (immediate fix OR rollback)
   ↓
resolved (verified safe)
   ↓
postmortem (within 5 business days)
```

## Run Book Examples

### API 5xx spike

1. Check Grafana dashboard for affected endpoints
2. Read recent deploys — could be a bad release
3. Look at error logs for stack trace
4. Roll back if recent deploy
5. If DB issue: check `pg_stat_activity` for blocking queries
6. Page DBA if needed

### Auth breaks

1. Check `/health/ready` (DB + Redis)
2. Check JWT secret rotation logs
3. If secret leaked: rotate immediately
4. Verify signing correctness
5. Communicate banner to users if prolonged

### Sockets down

1. Check Socket.IO cluster nodes
2. Redis pub/sub alive?
3. Roll back if recent deploy
4. Restart sockets gracefully
5. Verify client reconnects work

### Postgres overload

1. Check active connections (`pg_stat_activity`)
2. Long-running queries (`pg_stat_statements`)
3. Kill long queries if user-impacting
4. Failover to replica if primary dead
5. Communicate affected services

## Communication

### Status Page (V2)

For Sev 1 incidents affecting users:
- Public status page auto-updated
- Push notification to clients if necessary

### Internal

- Slack #incidents: real-time updates
- Action items tracked in incident doc

### Users

- In-app banner for ongoing incidents
- Push notification if service impacting (e.g., "Trips may be delayed")

## Postmortem Template

```markdown
# Incident Postmortem — <Date>

## Summary

<1-3 sentence summary>

## Impact

- Sev:
- Duration:
- Users affected: estimate
- Revenue impact (if any):
- Trips affected:

## Timeline

- HH:MM — detected
- HH:MM — paged
- HH:MM — ack
- HH:MM — mitigated
- HH:MM — resolved

## Root Cause

<technical explanation>

## Why It Happened

<contributing factors>

## What Went Well

- ...

## What Went Poorly

- ...

## Action Items

| # | Action | Owner | Due |
|---|--------|-------|-----|
| 1 | ...    | ...   | ... |

## Appendix

- Logs, traces, screenshots, customer reports
```

## Action Items Tracking

- All action items logged as Jira/Linear tickets
- Linked back to incident
- Reviewed at next team's retro

## Proactive Measures

| Measure | Purpose |
|---------|---------|
| GameDays | Quarterly chaos exercise |
| DR drill | Quarterly |
| Runbook review | Quarterly |
| Postmortem review | After each Sev 1-2 |

## Related

- [[Monitoring]]
- [[ReleaseProcess]]
- [[RiskRegister]]
