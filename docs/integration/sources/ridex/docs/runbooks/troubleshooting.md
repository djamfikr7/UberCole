# Troubleshooting Runbook

## Overview
Common issues and their resolutions for RideX platform services.

## Service Health Issues

### Symptom: Pod in CrashLoopBackOff

**Diagnosis:**
```bash
# Check pod status
kubectl get pods -n ridex -l app=<service-name>

# View pod logs
kubectl logs -n ridex <pod-name>

# Check previous container logs
kubectl logs -n ridex <pod-name> --previous

# Describe pod for events
kubectl describe pod -n ridex <pod-name>
```

**Common Causes & Solutions:**

1. **Missing Environment Variables**
   ```bash
   # Check if secrets exist
   kubectl get secrets -n ridex ridex-secrets

   # Verify secret keys
   kubectl get secret -n ridex ridex-secrets -o jsonpath='{.data}' | jq 'keys'

   # Add missing secret
   kubectl create secret generic ridex-secrets \
     --from-literal=MISSING_KEY=value \
     --dry-run=client -o yaml | kubectl apply -f -
   ```

2. **Database Connection Failure**
   ```bash
   # Test database connectivity
   kubectl run -n ridex db-test --rm -it --image=postgres:15 -- \
     psql ${DATABASE_URL} -c "SELECT version();"

   # Check if database is accepting connections
   kubectl get pods -n ridex -l app=postgres

   # Restart database if needed
   kubectl rollout restart deployment/postgres -n ridex
   ```

3. **Port Already in Use**
   ```bash
   # Check for port conflicts in pod
   kubectl exec -n ridex <pod-name> -- netstat -tulpn

   # Verify service port configuration
   kubectl get svc -n ridex <service-name> -o yaml
   ```

4. **Out of Memory**
   ```bash
   # Check memory limits
   kubectl describe pod -n ridex <pod-name> | grep -A 5 "Limits"

   # Increase memory limit
   kubectl set resources deployment/<service-name> -n ridex \
     --limits=memory=1Gi --requests=memory=512Mi
   ```

### Symptom: Pod Stuck in Pending

**Diagnosis:**
```bash
# Check pod status
kubectl describe pod -n ridex <pod-name>

# Check node resources
kubectl top nodes

# Check PVC status
kubectl get pvc -n ridex
```

**Solutions:**

1. **Insufficient Resources**
   ```bash
   # Check cluster capacity
   kubectl describe nodes | grep -A 5 "Allocated resources"

   # Scale down non-critical services
   kubectl scale deployment/<non-critical-service> -n ridex --replicas=1

   # Add more nodes (cloud provider specific)
   # AWS: Update ASG desired capacity
   # GCP: gcloud container clusters resize
   ```

2. **PVC Not Bound**
   ```bash
   # Check PVC status
   kubectl get pvc -n ridex

   # Describe PVC for issues
   kubectl describe pvc -n ridex <pvc-name>

   # Check storage class
   kubectl get storageclass

   # Manually create PV if needed
   kubectl apply -f infrastructure/kubernetes/storage/pv.yaml
   ```

### Symptom: High Error Rate

**Diagnosis:**
```bash
# Check error logs
kubectl logs -n ridex -l app=<service-name> --tail=500 | grep -i error

# Check Prometheus metrics
kubectl port-forward -n ridex svc/prometheus 9090:9090
# Query: rate(http_requests_total{status=~"5..",service="<service-name>"}[5m])

# Check recent deployments
kubectl rollout history deployment/<service-name> -n ridex
```

**Solutions:**

1. **Rollback Recent Deployment**
   ```bash
   kubectl rollout undo deployment/<service-name> -n ridex
   kubectl rollout status deployment/<service-name> -n ridex
   ```

2. **Increase Timeout Values**
   ```bash
   # Update deployment with higher timeouts
   kubectl set env deployment/<service-name> -n ridex \
     REQUEST_TIMEOUT=30000
   ```

3. **Scale Up Service**
   ```bash
   kubectl scale deployment/<service-name> -n ridex --replicas=5
   ```

## Database Issues

### Symptom: Connection Pool Exhausted

**Diagnosis:**
```bash
# Check active connections
kubectl exec -n ridex deployment/postgres -- \
  psql -U ridex_user -d ridex -c \
  "SELECT count(*) FROM pg_stat_activity WHERE state = 'active';"

# Check connection limits
kubectl exec -n ridex deployment/postgres -- \
  psql -U ridex_user -d ridex -c "SHOW max_connections;"
```

**Solutions:**
```bash
# Increase connection pool size
kubectl set env deployment/<service-name> -n ridex \
  DATABASE_POOL_SIZE=20

# Restart service to reset connections
kubectl rollout restart deployment/<service-name> -n ridex

# Increase PostgreSQL max_connections (requires restart)
kubectl edit deployment/postgres -n ridex
# Add: -c max_connections=200
```

### Symptom: Slow Queries

**Diagnosis:**
```bash
# Check slow queries
kubectl exec -n ridex deployment/postgres -- \
  psql -U ridex_user -d ridex -c \
  "SELECT pid, now() - query_start as duration, query
   FROM pg_stat_activity
   WHERE state = 'active' AND now() - query_start > interval '5 seconds';"

# Check missing indexes
kubectl exec -n ridex deployment/postgres -- \
  psql -U ridex_user -d ridex -c \
  "SELECT schemaname, tablename, attname, n_distinct, correlation
   FROM pg_stats
   WHERE schemaname = 'public'
   ORDER BY abs(correlation) DESC;"
```

**Solutions:**
```bash
# Run ANALYZE to update statistics
kubectl exec -n ridex deployment/postgres -- \
  psql -U ridex_user -d ridex -c "ANALYZE;"

# Add missing indexes (example)
kubectl exec -n ridex deployment/postgres -- \
  psql -U ridex_user -d ridex -c \
  "CREATE INDEX CONCURRENTLY idx_rides_status ON rides(status);"
```

## Redis Issues

### Symptom: Redis Connection Timeout

**Diagnosis:**
```bash
# Check Redis status
kubectl get pods -n ridex -l app=redis

# Test Redis connectivity
kubectl exec -n ridex deployment/redis -- redis-cli ping

# Check Redis memory usage
kubectl exec -n ridex deployment/redis -- redis-cli info memory
```

**Solutions:**
```bash
# Restart Redis
kubectl rollout restart deployment/redis -n ridex

# Increase Redis memory limit
kubectl set resources deployment/redis -n ridex \
  --limits=memory=2Gi --requests=memory=1Gi

# Clear Redis cache if needed
kubectl exec -n ridex deployment/redis -- redis-cli FLUSHDB
```

### Symptom: High Redis Memory Usage

**Diagnosis:**
```bash
# Check memory stats
kubectl exec -n ridex deployment/redis -- redis-cli info memory

# Check key count
kubectl exec -n ridex deployment/redis -- redis-cli DBSIZE

# Find large keys
kubectl exec -n ridex deployment/redis -- redis-cli --bigkeys
```

**Solutions:**
```bash
# Set eviction policy
kubectl exec -n ridex deployment/redis -- \
  redis-cli CONFIG SET maxmemory-policy allkeys-lru

# Increase maxmemory
kubectl exec -n ridex deployment/redis -- \
  redis-cli CONFIG SET maxmemory 2gb

# Clear expired keys
kubectl exec -n ridex deployment/redis -- \
  redis-cli --scan --pattern "expired:*" | xargs redis-cli DEL
```

## Kafka Issues

### Symptom: Consumer Lag Increasing

**Diagnosis:**
```bash
# Check consumer groups
kubectl exec -n ridex deployment/kafka -- \
  kafka-consumer-groups.sh --bootstrap-server localhost:9092 --list

# Check lag for specific group
kubectl exec -n ridex deployment/kafka -- \
  kafka-consumer-groups.sh --bootstrap-server localhost:9092 \
  --group <consumer-group> --describe
```

**Solutions:**
```bash
# Scale up consumer service
kubectl scale deployment/<consumer-service> -n ridex --replicas=5

# Reset consumer offset (CAUTION: may cause reprocessing)
kubectl exec -n ridex deployment/kafka -- \
  kafka-consumer-groups.sh --bootstrap-server localhost:9092 \
  --group <consumer-group> --topic <topic> --reset-offsets --to-latest --execute

# Increase consumer parallelism
kubectl set env deployment/<consumer-service> -n ridex \
  KAFKA_CONSUMER_CONCURRENCY=10
```

### Symptom: Kafka Broker Down

**Diagnosis:**
```bash
# Check broker status
kubectl get pods -n ridex -l app=kafka

# Check broker logs
kubectl logs -n ridex -l app=kafka --tail=100

# Check Zookeeper connectivity
kubectl exec -n ridex deployment/zookeeper -- \
  zkCli.sh ls /brokers/ids
```

**Solutions:**
```bash
# Restart Kafka broker
kubectl rollout restart deployment/kafka -n ridex

# Check disk space
kubectl exec -n ridex deployment/kafka -- df -h

# Clear old logs if disk full
kubectl exec -n ridex deployment/kafka -- \
  find /var/lib/kafka/data -name "*.log" -mtime +7 -delete
```

## Network Issues

### Symptom: Service Cannot Reach Another Service

**Diagnosis:**
```bash
# Test DNS resolution
kubectl run -n ridex dns-test --rm -it --image=busybox -- \
  nslookup <service-name>.ridex.svc.cluster.local

# Test connectivity
kubectl run -n ridex net-test --rm -it --image=curlimages/curl -- \
  curl -v http://<service-name>:8000/health

# Check service endpoints
kubectl get endpoints -n ridex <service-name>

# Check network policies
kubectl get networkpolicies -n ridex
```

**Solutions:**
```bash
# Restart CoreDNS
kubectl rollout restart deployment/coredns -n kube-system

# Verify service selector matches pods
kubectl get svc -n ridex <service-name> -o yaml
kubectl get pods -n ridex --show-labels

# Update network policy if blocking
kubectl edit networkpolicy -n ridex <policy-name>
```

## Performance Issues

### Symptom: High CPU Usage

**Diagnosis:**
```bash
# Check CPU usage
kubectl top pods -n ridex -l app=<service-name>

# Check CPU throttling
kubectl describe pod -n ridex <pod-name> | grep -A 10 "cpu"

# Profile application (if profiling enabled)
kubectl port-forward -n ridex <pod-name> 6060:6060
# Access: http://localhost:6060/debug/pprof/
```

**Solutions:**
```bash
# Increase CPU limits
kubectl set resources deployment/<service-name> -n ridex \
  --limits=cpu=2000m --requests=cpu=500m

# Scale horizontally
kubectl scale deployment/<service-name> -n ridex --replicas=5

# Check for infinite loops in logs
kubectl logs -n ridex -l app=<service-name> --tail=1000
```

### Symptom: High Memory Usage

**Diagnosis:**
```bash
# Check memory usage
kubectl top pods -n ridex -l app=<service-name>

# Check for memory leaks
kubectl exec -n ridex <pod-name> -- ps aux

# Get heap dump (Node.js)
kubectl exec -n ridex <pod-name> -- \
  node --expose-gc --inspect=0.0.0.0:9229 --heap-prof
```

**Solutions:**
```bash
# Increase memory limits
kubectl set resources deployment/<service-name> -n ridex \
  --limits=memory=2Gi --requests=memory=1Gi

# Restart pods to clear memory
kubectl rollout restart deployment/<service-name> -n ridex

# Enable garbage collection logging
kubectl set env deployment/<service-name> -n ridex \
  NODE_OPTIONS="--max-old-space-size=1536 --trace-gc"
```

## Monitoring & Alerting Issues

### Symptom: Prometheus Not Scraping Metrics

**Diagnosis:**
```bash
# Check Prometheus targets
kubectl port-forward -n ridex svc/prometheus 9090:9090
# Open: http://localhost:9090/targets

# Verify pod annotations
kubectl get pod -n ridex <pod-name> -o yaml | grep prometheus

# Test metrics endpoint
kubectl exec -n ridex <pod-name> -- curl http://localhost:9090/metrics
```

**Solutions:**
```bash
# Add missing annotations
kubectl patch deployment/<service-name> -n ridex -p '
{
  "spec": {
    "template": {
      "metadata": {
        "annotations": {
          "prometheus.io/scrape": "true",
          "prometheus.io/port": "9090",
          "prometheus.io/path": "/metrics"
        }
      }
    }
  }
}'

# Reload Prometheus configuration
kubectl exec -n ridex deployment/prometheus -- \
  curl -X POST http://localhost:9090/-/reload
```

## Emergency Contacts

- **Platform Team**: platform@ridex.com
- **Database Team**: dba@ridex.com
- **Security Team**: security@ridex.com
- **On-Call**: PagerDuty
- **Slack**: #ridex-incidents
