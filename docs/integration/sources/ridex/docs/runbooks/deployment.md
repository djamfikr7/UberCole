# Service Deployment Runbook

## Overview
This runbook covers standard deployment procedures for RideX microservices on Kubernetes.

## Prerequisites
- kubectl configured with cluster access
- Docker images built and pushed to registry
- Secrets and ConfigMaps configured
- Database migrations completed (if applicable)

## Standard Deployment Procedure

### 1. Pre-Deployment Checks

```bash
# Verify cluster connectivity
kubectl cluster-info

# Check current service status
kubectl get pods -n ridex -l app=<service-name>

# Verify resource availability
kubectl top nodes
kubectl describe nodes | grep -A 5 "Allocated resources"

# Check for pending PVCs
kubectl get pvc -n ridex

# Verify secrets exist
kubectl get secrets -n ridex
```

### 2. Build and Push Docker Image

```bash
# Build the service image
cd services/<service-name>
docker build -t ridex/<service-name>:${VERSION} .

# Tag as latest
docker tag ridex/<service-name>:${VERSION} ridex/<service-name>:latest

# Push to registry
docker push ridex/<service-name>:${VERSION}
docker push ridex/<service-name>:latest
```

### 3. Update Kubernetes Manifest

```bash
# Update image version in manifest
sed -i "s|image: ridex/<service-name>:.*|image: ridex/<service-name>:${VERSION}|" \
  infrastructure/kubernetes/services/<service-name>.yaml

# Verify changes
git diff infrastructure/kubernetes/services/<service-name>.yaml
```

### 4. Apply Database Migrations (if needed)

```bash
# Run migrations in a job
kubectl apply -f infrastructure/kubernetes/jobs/migration-<service-name>.yaml

# Monitor migration
kubectl logs -n ridex -f job/migration-<service-name>

# Verify migration success
kubectl get jobs -n ridex | grep migration-<service-name>
```

### 5. Deploy Service

```bash
# Apply the updated manifest
kubectl apply -f infrastructure/kubernetes/services/<service-name>.yaml

# Watch rollout status
kubectl rollout status deployment/<service-name> -n ridex

# Monitor pod startup
kubectl get pods -n ridex -l app=<service-name> -w
```

### 6. Verify Deployment

```bash
# Check pod status
kubectl get pods -n ridex -l app=<service-name>

# Check pod logs
kubectl logs -n ridex -l app=<service-name> --tail=50

# Verify health endpoint
kubectl exec -n ridex deployment/<service-name> -- curl -f http://localhost:8000/health

# Check service endpoints
kubectl get endpoints -n ridex <service-name>

# Test service connectivity
kubectl run -n ridex test-pod --rm -it --image=curlimages/curl -- \
  curl http://<service-name>:8000/health
```

### 7. Monitor Post-Deployment

```bash
# Watch metrics in Grafana
# URL: http://grafana.ridex.svc.cluster.local:3000

# Check Prometheus alerts
kubectl port-forward -n ridex svc/prometheus 9090:9090
# Open: http://localhost:9090/alerts

# Monitor error rates
kubectl logs -n ridex -l app=<service-name> --tail=100 | grep -i error

# Check HPA status
kubectl get hpa -n ridex <service-name>-hpa
```

### 8. Smoke Tests

```bash
# Run basic functionality tests
kubectl apply -f tests/smoke-tests/<service-name>.yaml

# Check test results
kubectl logs -n ridex job/smoke-test-<service-name>
```

## Service-Specific Procedures

### API Gateway
```bash
# Verify routing rules
kubectl exec -n ridex deployment/api-gateway -- curl http://localhost:8000/routes

# Test JWT validation
curl -H "Authorization: Bearer <test-token>" \
  http://api-gateway.ridex.svc.cluster.local/health
```

### Payment Service
```bash
# Verify Stripe connectivity
kubectl exec -n ridex deployment/payment-service -- \
  curl https://api.stripe.com/v1/charges -u ${STRIPE_SECRET_KEY}:

# Check webhook endpoint
kubectl logs -n ridex -l app=payment-service | grep webhook
```

### Matching Service
```bash
# Verify Redis connectivity
kubectl exec -n ridex deployment/matching-service -- \
  redis-cli -h redis ping

# Check active drivers count
kubectl exec -n ridex deployment/matching-service -- \
  curl http://localhost:8005/debug/active-drivers
```

### Chat Service
```bash
# Verify MongoDB connectivity
kubectl exec -n ridex deployment/chat-service -- \
  mongosh ${MONGODB_URI} --eval "db.adminCommand('ping')"

# Check Socket.IO connections
kubectl logs -n ridex -l app=chat-service | grep "client connected"
```

## Rollback Procedure

### Quick Rollback
```bash
# Rollback to previous version
kubectl rollout undo deployment/<service-name> -n ridex

# Verify rollback
kubectl rollout status deployment/<service-name> -n ridex

# Check pod versions
kubectl get pods -n ridex -l app=<service-name> -o jsonpath='{.items[*].spec.containers[*].image}'
```

### Rollback to Specific Revision
```bash
# List rollout history
kubectl rollout history deployment/<service-name> -n ridex

# Rollback to specific revision
kubectl rollout undo deployment/<service-name> -n ridex --to-revision=<revision-number>

# Verify
kubectl rollout status deployment/<service-name> -n ridex
```

## Emergency Procedures

### Service Completely Down
```bash
# Scale up replicas immediately
kubectl scale deployment/<service-name> -n ridex --replicas=5

# Check for crashloop
kubectl get pods -n ridex -l app=<service-name>

# Get pod events
kubectl describe pod -n ridex <pod-name>

# Check logs for errors
kubectl logs -n ridex <pod-name> --previous
```

### High Error Rate
```bash
# Check recent logs
kubectl logs -n ridex -l app=<service-name> --tail=200 | grep ERROR

# Restart pods (rolling restart)
kubectl rollout restart deployment/<service-name> -n ridex

# Monitor recovery
watch kubectl get pods -n ridex -l app=<service-name>
```

### Database Connection Issues
```bash
# Verify database connectivity
kubectl run -n ridex db-test --rm -it --image=postgres:15 -- \
  psql ${DATABASE_URL} -c "SELECT 1"

# Check connection pool
kubectl logs -n ridex -l app=<service-name> | grep "connection pool"

# Restart service to reset connections
kubectl rollout restart deployment/<service-name> -n ridex
```

## Post-Deployment Checklist

- [ ] All pods are running and ready
- [ ] Health checks passing
- [ ] No error spikes in logs
- [ ] Metrics showing normal patterns
- [ ] No Prometheus alerts firing
- [ ] HPA functioning correctly
- [ ] Service endpoints accessible
- [ ] Smoke tests passed
- [ ] Rollback plan documented
- [ ] Team notified of deployment

## Troubleshooting Commands

```bash
# Get detailed pod information
kubectl describe pod -n ridex <pod-name>

# Check resource usage
kubectl top pod -n ridex -l app=<service-name>

# View events
kubectl get events -n ridex --sort-by='.lastTimestamp' | grep <service-name>

# Check service DNS
kubectl run -n ridex dns-test --rm -it --image=busybox -- \
  nslookup <service-name>.ridex.svc.cluster.local

# Exec into pod for debugging
kubectl exec -n ridex -it deployment/<service-name> -- /bin/sh

# Port forward for local testing
kubectl port-forward -n ridex deployment/<service-name> 8000:8000
```

## Contacts

- **Platform Team**: platform@ridex.com
- **On-Call Engineer**: Use PagerDuty
- **Slack Channel**: #ridex-deployments
- **Incident Response**: #ridex-incidents
