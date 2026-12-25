# Scaling Runbook

## Overview
Guidelines for scaling RideX services horizontally and vertically in Kubernetes.

## Horizontal Pod Autoscaling (HPA)

### Current HPA Configuration

All services have HPA configured with:
- **Min Replicas**: 2-3 (varies by service)
- **Max Replicas**: 5-15 (varies by service)
- **Target CPU**: 70%
- **Target Memory**: 80%

### Check HPA Status

```bash
# List all HPAs
kubectl get hpa -n ridex

# Describe specific HPA
kubectl describe hpa -n ridex <service-name>-hpa

# Watch HPA in real-time
kubectl get hpa -n ridex -w

# Check HPA metrics
kubectl get hpa -n ridex <service-name>-hpa -o yaml
```

### Manual Scaling

#### Scale Up
```bash
# Temporarily scale up for high traffic
kubectl scale deployment/<service-name> -n ridex --replicas=10

# Verify scaling
kubectl get pods -n ridex -l app=<service-name>

# Monitor resource usage
watch -n 5 'kubectl top pods -n ridex -l app=<service-name>'
```

#### Scale Down
```bash
# Scale down during low traffic
kubectl scale deployment/<service-name> -n ridex --replicas=2

# Verify scaling
kubectl get pods -n ridex -l app=<service-name>

# Check for any issues
kubectl logs -n ridex -l app=<service-name> --tail=50
```

### Modify HPA Configuration

```bash
# Update min/max replicas
kubectl patch hpa <service-name>-hpa -n ridex -p '
{
  "spec": {
    "minReplicas": 5,
    "maxReplicas": 20
  }
}'

# Update target CPU utilization
kubectl patch hpa <service-name>-hpa -n ridex -p '
{
  "spec": {
    "metrics": [
      {
        "type": "Resource",
        "resource": {
          "name": "cpu",
          "target": {
            "type": "Utilization",
            "averageUtilization": 60
          }
        }
      }
    ]
  }
}'

# Verify changes
kubectl get hpa -n ridex <service-name>-hpa -o yaml
```

## Vertical Scaling (Resource Limits)

### Check Current Resources

```bash
# View current resource allocation
kubectl describe deployment/<service-name> -n ridex | grep -A 10 "Limits"

# Check actual usage
kubectl top pods -n ridex -l app=<service-name>

# View resource requests/limits
kubectl get deployment/<service-name> -n ridex -o yaml | grep -A 10 "resources"
```

### Increase CPU Limits

```bash
# Update CPU limits
kubectl set resources deployment/<service-name> -n ridex \
  --limits=cpu=2000m \
  --requests=cpu=500m

# Monitor rollout
kubectl rollout status deployment/<service-name> -n ridex

# Verify new limits
kubectl describe pod -n ridex -l app=<service-name> | grep -A 5 "Limits"
```

### Increase Memory Limits

```bash
# Update memory limits
kubectl set resources deployment/<service-name> -n ridex \
  --limits=memory=2Gi \
  --requests=memory=512Mi

# Monitor rollout
kubectl rollout status deployment/<service-name> -n ridex

# Check for OOM kills
kubectl get pods -n ridex -l app=<service-name> \
  -o jsonpath='{.items[*].status.containerStatuses[*].lastState.terminated.reason}'
```

## Service-Specific Scaling Guidelines

### API Gateway
**Normal Load**: 3 replicas
**High Load**: 5-10 replicas
**Peak Load**: 10-15 replicas

```bash
# Scale for high traffic event
kubectl scale deployment/api-gateway -n ridex --replicas=10

# Update HPA for sustained high traffic
kubectl patch hpa api-gateway-hpa -n ridex -p '
{
  "spec": {
    "minReplicas": 5,
    "maxReplicas": 15
  }
}'
```

**Resource Recommendations**:
- CPU: 100m request, 500m limit
- Memory: 128Mi request, 512Mi limit

### Payment Service
**Normal Load**: 3 replicas
**High Load**: 5-8 replicas
**Peak Load**: 8-10 replicas

```bash
# Scale for payment surge
kubectl scale deployment/payment-service -n ridex --replicas=8

# Increase resources for Stripe API calls
kubectl set resources deployment/payment-service -n ridex \
  --limits=cpu=1000m,memory=1Gi \
  --requests=cpu=200m,memory=256Mi
```

**Resource Recommendations**:
- CPU: 200m request, 1000m limit
- Memory: 256Mi request, 1Gi limit

### Matching Service
**Normal Load**: 3 replicas
**High Load**: 5-8 replicas
**Peak Load**: 8-10 replicas

```bash
# Scale for rush hour
kubectl scale deployment/matching-service -n ridex --replicas=8

# Increase resources for Redis GEO queries
kubectl set resources deployment/matching-service -n ridex \
  --limits=cpu=1000m,memory=1Gi \
  --requests=cpu=200m,memory=256Mi
```

**Resource Recommendations**:
- CPU: 200m request, 1000m limit
- Memory: 256Mi request, 1Gi limit

**Special Considerations**:
- Monitor Redis connection pool
- Watch for timeout increases
- Check driver availability

### Chat Service
**Normal Load**: 3 replicas
**High Load**: 5-10 replicas
**Peak Load**: 10-15 replicas

```bash
# Scale for high concurrent connections
kubectl scale deployment/chat-service -n ridex --replicas=10

# Increase resources for WebSocket connections
kubectl set resources deployment/chat-service -n ridex \
  --limits=cpu=1000m,memory=1Gi \
  --requests=cpu=200m,memory=256Mi
```

**Resource Recommendations**:
- CPU: 200m request, 1000m limit
- Memory: 256Mi request, 1Gi limit

**Special Considerations**:
- Enable session affinity for WebSocket
- Monitor MongoDB connection pool
- Watch Redis adapter performance

### Location Service
**Normal Load**: 3 replicas
**High Load**: 5-8 replicas
**Peak Load**: 8-10 replicas

```bash
# Scale for high location update volume
kubectl scale deployment/location-service -n ridex --replicas=8
```

**Resource Recommendations**:
- CPU: 150m request, 800m limit
- Memory: 256Mi request, 1Gi limit

### Notification Service
**Normal Load**: 2 replicas
**High Load**: 4-6 replicas
**Peak Load**: 6-10 replicas

```bash
# Scale for notification surge
kubectl scale deployment/notification-service -n ridex --replicas=6
```

**Resource Recommendations**:
- CPU: 100m request, 500m limit
- Memory: 128Mi request, 512Mi limit

## Infrastructure Scaling

### Redis Scaling

```bash
# Check Redis memory usage
kubectl exec -n ridex deployment/redis -- redis-cli info memory

# Increase Redis memory
kubectl set resources deployment/redis -n ridex \
  --limits=memory=4Gi \
  --requests=memory=2Gi

# Monitor Redis performance
kubectl exec -n ridex deployment/redis -- redis-cli info stats
```

### PostgreSQL Scaling

```bash
# Check database connections
kubectl exec -n ridex deployment/postgres -- \
  psql -U ridex_user -d ridex -c \
  "SELECT count(*) FROM pg_stat_activity;"

# Increase PostgreSQL resources
kubectl set resources deployment/postgres -n ridex \
  --limits=cpu=4000m,memory=8Gi \
  --requests=cpu=2000m,memory=4Gi

# Increase max connections
kubectl set env deployment/postgres -n ridex \
  POSTGRES_MAX_CONNECTIONS=200
```

### Kafka Scaling

```bash
# Check Kafka lag
kubectl exec -n ridex deployment/kafka -- \
  kafka-consumer-groups.sh --bootstrap-server localhost:9092 --list

# Scale Kafka brokers (requires StatefulSet)
kubectl scale statefulset/kafka -n ridex --replicas=3

# Increase Kafka resources
kubectl set resources statefulset/kafka -n ridex \
  --limits=cpu=2000m,memory=4Gi \
  --requests=cpu=1000m,memory=2Gi
```

## Scaling for Events

### Planned High-Traffic Event

**1 Week Before**:
```bash
# Review current capacity
kubectl top nodes
kubectl get hpa -n ridex

# Test scaling
kubectl scale deployment/api-gateway -n ridex --replicas=10
# Monitor for 1 hour
kubectl scale deployment/api-gateway -n ridex --replicas=3
```

**1 Day Before**:
```bash
# Increase HPA minimums
for svc in api-gateway matching-service payment-service; do
  kubectl patch hpa ${svc}-hpa -n ridex -p '
  {
    "spec": {
      "minReplicas": 5,
      "maxReplicas": 20
    }
  }'
done

# Pre-warm services
kubectl scale deployment/api-gateway -n ridex --replicas=5
kubectl scale deployment/matching-service -n ridex --replicas=5
kubectl scale deployment/payment-service -n ridex --replicas=5
```

**During Event**:
```bash
# Monitor continuously
watch -n 10 'kubectl get hpa -n ridex'
watch -n 10 'kubectl top pods -n ridex'

# Manual intervention if needed
kubectl scale deployment/<service-name> -n ridex --replicas=15
```

**After Event**:
```bash
# Gradually scale down
kubectl patch hpa api-gateway-hpa -n ridex -p '
{
  "spec": {
    "minReplicas": 3,
    "maxReplicas": 15
  }
}'

# Monitor for 24 hours before returning to normal
```

### Emergency Scaling (Traffic Spike)

```bash
# Quick scale all critical services
kubectl scale deployment/api-gateway -n ridex --replicas=15
kubectl scale deployment/matching-service -n ridex --replicas=10
kubectl scale deployment/payment-service -n ridex --replicas=10
kubectl scale deployment/ride-service -n ridex --replicas=8
kubectl scale deployment/location-service -n ridex --replicas=8

# Monitor cluster capacity
kubectl top nodes

# Add nodes if needed (cloud provider specific)
# AWS: Update ASG
# GCP: gcloud container clusters resize ridex-cluster --num-nodes=10
```

## Monitoring During Scaling

### Key Metrics to Watch

```bash
# CPU usage
kubectl top pods -n ridex -l app=<service-name>

# Memory usage
kubectl top pods -n ridex -l app=<service-name>

# Pod count
kubectl get pods -n ridex -l app=<service-name> --no-headers | wc -l

# HPA status
kubectl get hpa -n ridex <service-name>-hpa

# Error rate (Prometheus)
# Query: rate(http_requests_total{status=~"5..",service="<service-name>"}[5m])

# Latency (Prometheus)
# Query: histogram_quantile(0.95, rate(http_request_duration_seconds_bucket[5m]))
```

### Grafana Dashboards

Access Grafana:
```bash
kubectl port-forward -n ridex svc/grafana 3000:3000
# Open: http://localhost:3000
```

Key Dashboards:
- RideX Platform Overview
- Service-Specific Metrics
- HPA Status
- Node Resources

## Scaling Checklist

### Before Scaling Up
- [ ] Check current resource usage
- [ ] Verify cluster has capacity
- [ ] Review recent deployments
- [ ] Check for any ongoing incidents
- [ ] Notify team in Slack

### During Scaling
- [ ] Execute scaling command
- [ ] Monitor pod startup
- [ ] Check for errors in logs
- [ ] Verify health endpoints
- [ ] Monitor metrics for 10 minutes

### After Scaling
- [ ] Verify all pods running
- [ ] Check error rates normalized
- [ ] Confirm latency acceptable
- [ ] Update team on status
- [ ] Document scaling event

## Troubleshooting Scaling Issues

### Pods Not Starting
```bash
# Check events
kubectl get events -n ridex --sort-by='.lastTimestamp' | grep <service-name>

# Check node resources
kubectl describe nodes | grep -A 5 "Allocated resources"

# Check for image pull errors
kubectl describe pod -n ridex <pod-name> | grep -A 10 "Events"
```

### HPA Not Scaling
```bash
# Check metrics server
kubectl get apiservice v1beta1.metrics.k8s.io -o yaml

# Check HPA conditions
kubectl describe hpa -n ridex <service-name>-hpa

# Manually test scaling
kubectl scale deployment/<service-name> -n ridex --replicas=5
```

### Out of Resources
```bash
# Check cluster capacity
kubectl top nodes

# Add nodes (cloud provider specific)
# AWS: Update ASG desired capacity
# GCP: gcloud container clusters resize

# Scale down non-critical services
kubectl scale deployment/analytics-service -n ridex --replicas=1
```

## Emergency Contacts

- **Platform Team**: platform@ridex.com
- **On-Call Engineer**: PagerDuty
- **Slack**: #ridex-scaling
- **Capacity Planning**: capacity@ridex.com
