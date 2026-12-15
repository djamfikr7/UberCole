# Rollback Runbook

## Overview
Procedures for rolling back deployments when issues are detected in production.

## When to Rollback

Rollback immediately if:
- Error rate exceeds 5% for more than 5 minutes
- Critical functionality is broken (payments, matching, authentication)
- Data corruption is detected
- Security vulnerability is discovered
- Service is completely unavailable

Consider rollback if:
- Performance degradation > 50%
- Memory leaks detected
- Intermittent failures affecting > 10% of requests
- Database migration issues

## Quick Rollback (Emergency)

### Immediate Rollback Command
```bash
# Rollback to previous version (fastest method)
kubectl rollout undo deployment/<service-name> -n ridex

# Monitor rollback progress
kubectl rollout status deployment/<service-name> -n ridex -w

# Verify pods are running
kubectl get pods -n ridex -l app=<service-name>
```

### Verify Rollback Success
```bash
# Check pod image versions
kubectl get pods -n ridex -l app=<service-name> \
  -o jsonpath='{.items[*].spec.containers[*].image}'

# Test health endpoint
kubectl run -n ridex test --rm -it --image=curlimages/curl -- \
  curl http://<service-name>:8000/health

# Check error rate in Prometheus
kubectl port-forward -n ridex svc/prometheus 9090:9090
# Query: rate(http_requests_total{status=~"5..",service="<service-name>"}[5m])

# Monitor logs for errors
kubectl logs -n ridex -l app=<service-name> --tail=100 | grep -i error
```

## Standard Rollback Procedure

### 1. Assess the Situation

```bash
# Check current deployment status
kubectl get deployment -n ridex <service-name>

# View rollout history
kubectl rollout history deployment/<service-name> -n ridex

# Check recent changes
kubectl rollout history deployment/<service-name> -n ridex --revision=<current>

# Review error logs
kubectl logs -n ridex -l app=<service-name> --tail=500 --timestamps

# Check metrics
# - Error rate
# - Latency
# - CPU/Memory usage
# - Request volume
```

### 2. Notify Team

```bash
# Post to Slack
# Channel: #ridex-incidents
# Message template:
# "🚨 ROLLBACK INITIATED
# Service: <service-name>
# Reason: <brief description>
# Initiated by: <your-name>
# Time: <timestamp>
# Status: In Progress"
```

### 3. Execute Rollback

#### Option A: Rollback to Previous Version
```bash
# Rollback one version
kubectl rollout undo deployment/<service-name> -n ridex

# Wait for rollout to complete
kubectl rollout status deployment/<service-name> -n ridex
```

#### Option B: Rollback to Specific Version
```bash
# List available revisions
kubectl rollout history deployment/<service-name> -n ridex

# View specific revision details
kubectl rollout history deployment/<service-name> -n ridex --revision=<number>

# Rollback to specific revision
kubectl rollout undo deployment/<service-name> -n ridex --to-revision=<number>

# Monitor rollout
kubectl rollout status deployment/<service-name> -n ridex
```

#### Option C: Manual Image Rollback
```bash
# Set specific image version
kubectl set image deployment/<service-name> -n ridex \
  <service-name>=ridex/<service-name>:<previous-version>

# Monitor rollout
kubectl rollout status deployment/<service-name> -n ridex
```

### 4. Verify Service Health

```bash
# Check all pods are running
kubectl get pods -n ridex -l app=<service-name>

# Verify no crashloops
kubectl get pods -n ridex -l app=<service-name> \
  -o jsonpath='{.items[*].status.containerStatuses[*].restartCount}'

# Test endpoints
kubectl run -n ridex test --rm -it --image=curlimages/curl -- \
  curl -f http://<service-name>:8000/health

# Check logs for startup errors
kubectl logs -n ridex -l app=<service-name> --tail=50

# Monitor metrics for 5 minutes
watch -n 10 'kubectl top pods -n ridex -l app=<service-name>'
```

### 5. Database Rollback (if needed)

⚠️ **CAUTION**: Database rollbacks are risky and may cause data loss.

```bash
# Check if migration was applied
kubectl exec -n ridex deployment/postgres -- \
  psql -U ridex_user -d ridex -c \
  "SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 5;"

# Rollback migration (if migration script supports it)
kubectl apply -f infrastructure/kubernetes/jobs/rollback-migration-<service-name>.yaml

# Monitor rollback job
kubectl logs -n ridex -f job/rollback-migration-<service-name>

# Verify database state
kubectl exec -n ridex deployment/postgres -- \
  psql -U ridex_user -d ridex -c \
  "SELECT COUNT(*) FROM <affected_table>;"
```

### 6. Post-Rollback Verification

```bash
# Run smoke tests
kubectl apply -f tests/smoke-tests/<service-name>.yaml
kubectl logs -n ridex job/smoke-test-<service-name>

# Check dependent services
for svc in api-gateway ride-service user-service; do
  kubectl logs -n ridex -l app=$svc --tail=20 | grep -i error
done

# Verify business metrics
# - Payment success rate
# - Matching success rate
# - Active user sessions
# - API response times

# Monitor for 15 minutes before declaring success
```

### 7. Update Team

```bash
# Post to Slack
# "✅ ROLLBACK COMPLETE
# Service: <service-name>
# Previous version: <version>
# Rolled back to: <version>
# Status: Stable
# Error rate: <current-rate>
# Next steps: Root cause analysis"
```

## Service-Specific Rollback Procedures

### API Gateway
```bash
# Rollback
kubectl rollout undo deployment/api-gateway -n ridex

# Verify routing still works
for svc in auth payment matching chat; do
  kubectl run test --rm -it --image=curlimages/curl -- \
    curl http://api-gateway:8000/$svc/health
done

# Check rate limiting
kubectl logs -n ridex -l app=api-gateway | grep "rate limit"
```

### Payment Service
```bash
# Rollback
kubectl rollout undo deployment/payment-service -n ridex

# Verify Stripe connectivity
kubectl exec -n ridex deployment/payment-service -- \
  curl https://api.stripe.com/v1/charges -u ${STRIPE_SECRET_KEY}:

# Check pending transactions
kubectl exec -n ridex deployment/postgres -- \
  psql -U ridex_user -d ridex -c \
  "SELECT COUNT(*) FROM transactions WHERE status = 'pending';"

# Monitor webhook processing
kubectl logs -n ridex -l app=payment-service --tail=50 | grep webhook
```

### Matching Service
```bash
# Rollback
kubectl rollout undo deployment/matching-service -n ridex

# Verify Redis connectivity
kubectl exec -n ridex deployment/matching-service -- \
  redis-cli -h redis ping

# Check active drivers
kubectl exec -n ridex deployment/matching-service -- \
  curl http://localhost:8005/debug/active-drivers

# Monitor match success rate
kubectl logs -n ridex -l app=matching-service | grep "match success"
```

### Chat Service
```bash
# Rollback
kubectl rollout undo deployment/chat-service -n ridex

# Verify MongoDB connectivity
kubectl exec -n ridex deployment/chat-service -- \
  mongosh ${MONGODB_URI} --eval "db.adminCommand('ping')"

# Check active Socket.IO connections
kubectl logs -n ridex -l app=chat-service | grep "connected clients"

# Test message delivery
kubectl exec -n ridex deployment/chat-service -- \
  curl -X POST http://localhost:8007/messages \
  -H "Content-Type: application/json" \
  -d '{"rideId":"test","userId":"test","message":"test"}'
```

## Rollback Failure Recovery

### If Rollback Fails

```bash
# Check pod status
kubectl get pods -n ridex -l app=<service-name>

# Describe failing pods
kubectl describe pod -n ridex <pod-name>

# Check for resource constraints
kubectl top nodes
kubectl describe nodes | grep -A 5 "Allocated resources"

# Force delete stuck pods
kubectl delete pod -n ridex <pod-name> --force --grace-period=0

# Scale to zero and back up
kubectl scale deployment/<service-name> -n ridex --replicas=0
sleep 10
kubectl scale deployment/<service-name> -n ridex --replicas=3
```

### If Service Still Broken After Rollback

```bash
# Option 1: Rollback further
kubectl rollout history deployment/<service-name> -n ridex
kubectl rollout undo deployment/<service-name> -n ridex --to-revision=<older-version>

# Option 2: Deploy known-good version
kubectl set image deployment/<service-name> -n ridex \
  <service-name>=ridex/<service-name>:<known-good-version>

# Option 3: Scale down to reduce impact
kubectl scale deployment/<service-name> -n ridex --replicas=1

# Option 4: Route traffic away (if using service mesh)
kubectl apply -f infrastructure/kubernetes/traffic/disable-<service-name>.yaml
```

## Database Migration Rollback

### Prisma Migrations
```bash
# Check current migration
kubectl exec -n ridex deployment/<service-name> -- \
  npx prisma migrate status

# Rollback last migration (manual SQL)
kubectl exec -n ridex deployment/postgres -- \
  psql -U ridex_user -d ridex -f /migrations/rollback-<migration-name>.sql

# Verify schema
kubectl exec -n ridex deployment/postgres -- \
  psql -U ridex_user -d ridex -c "\dt"
```

### Manual SQL Rollback
```bash
# Create rollback script
cat > rollback.sql <<EOF
BEGIN;
-- Rollback changes
DROP TABLE IF EXISTS new_table;
ALTER TABLE old_table DROP COLUMN IF EXISTS new_column;
-- Verify
SELECT COUNT(*) FROM old_table;
COMMIT;
EOF

# Apply rollback
kubectl cp rollback.sql ridex/postgres-pod:/tmp/rollback.sql
kubectl exec -n ridex deployment/postgres -- \
  psql -U ridex_user -d ridex -f /tmp/rollback.sql
```

## Post-Rollback Actions

### 1. Root Cause Analysis
- Review deployment logs
- Check code changes in failed version
- Analyze error patterns
- Review monitoring dashboards
- Interview team members

### 2. Document Incident
```bash
# Create incident report
cat > incidents/$(date +%Y%m%d)-<service-name>-rollback.md <<EOF
# Incident Report: <Service Name> Rollback

**Date**: $(date)
**Service**: <service-name>
**Severity**: <P0/P1/P2>
**Duration**: <minutes>

## Timeline
- HH:MM - Deployment started
- HH:MM - Issues detected
- HH:MM - Rollback initiated
- HH:MM - Service restored

## Root Cause
<description>

## Impact
- Users affected: <number>
- Failed requests: <number>
- Revenue impact: <amount>

## Resolution
<description>

## Action Items
- [ ] Fix root cause
- [ ] Add tests
- [ ] Update monitoring
- [ ] Update runbooks

## Lessons Learned
<description>
EOF
```

### 3. Prevent Recurrence
- Add automated tests
- Improve monitoring/alerting
- Update deployment checklist
- Add canary deployment
- Implement feature flags

## Rollback Checklist

- [ ] Incident severity assessed
- [ ] Team notified in Slack
- [ ] Rollback command executed
- [ ] Rollout status verified
- [ ] Pod health checked
- [ ] Service endpoints tested
- [ ] Error rate normalized
- [ ] Dependent services verified
- [ ] Database state verified (if applicable)
- [ ] Smoke tests passed
- [ ] Monitoring dashboards checked
- [ ] Team updated on completion
- [ ] Incident report created
- [ ] Post-mortem scheduled

## Emergency Contacts

- **On-Call Engineer**: PagerDuty
- **Platform Lead**: platform-lead@ridex.com
- **CTO**: cto@ridex.com
- **Slack**: #ridex-incidents
- **War Room**: Zoom link in Slack channel description
