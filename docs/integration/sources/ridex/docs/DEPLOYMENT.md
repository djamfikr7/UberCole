# RideX Platform - Deployment Guide

**Version:** 1.0
**Last Updated:** 2026-03-29
**Target:** Production Kubernetes Deployment

---

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Environment Setup](#environment-setup)
3. [Database Setup](#database-setup)
4. [Kubernetes Deployment](#kubernetes-deployment)
5. [Post-Deployment](#post-deployment)
6. [Monitoring](#monitoring)
7. [Rollback Procedures](#rollback-procedures)

---

## Prerequisites

### Infrastructure Requirements

- **Kubernetes Cluster:** v1.28+ (3+ nodes, 8GB RAM each)
- **PostgreSQL:** v16+ (managed service recommended)
- **MongoDB:** v7+ (managed service recommended)
- **Redis:** v7+ (managed service recommended)
- **Kafka:** v3.x (managed service recommended)
- **Object Storage:** S3 or MinIO
- **Load Balancer:** Cloud provider LB or Nginx Ingress

### Tools Required

```bash
# Install kubectl
curl -LO "https://dl.k8s.io/release/$(curl -L -s https://dl.k8s.io/release/stable.txt)/bin/linux/amd64/kubectl"
sudo install -o root -g root -m 0755 kubectl /usr/local/bin/kubectl

# Install Helm
curl https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-3 | bash

# Verify installations
kubectl version --client
helm version
```

### External Services

1. **Stripe Account** (Production)
   - Create account at https://stripe.com
   - Get API keys from Dashboard
   - Set up webhooks

2. **Twilio Account** (SMS)
   - Create account at https://twilio.com
   - Get Account SID and Auth Token
   - Purchase phone number

3. **Firebase Project** (Push Notifications)
   - Create project at https://console.firebase.google.com
   - Download service account JSON
   - Get server key

4. **Domain & SSL**
   - Register domain (e.g., ridex.com)
   - SSL certificate (Let's Encrypt or cloud provider)

---

## Environment Setup

### 1. Create Kubernetes Namespace

```bash
kubectl create namespace ridex-production
kubectl config set-context --current --namespace=ridex-production
```

### 2. Create Secrets

```bash
# Database credentials
kubectl create secret generic postgres-credentials \
  --from-literal=username=ridex_prod \
  --from-literal=password='<strong-password>' \
  --from-literal=database=ridex_production

kubectl create secret generic mongodb-credentials \
  --from-literal=username=ridex_prod \
  --from-literal=password='<strong-password>' \
  --from-literal=database=ridex_production

# Redis
kubectl create secret generic redis-credentials \
  --from-literal=password='<strong-password>'

# JWT Secret
kubectl create secret generic jwt-secret \
  --from-literal=secret='<generate-strong-secret-256-bit>'

# Stripe
kubectl create secret generic stripe-credentials \
  --from-literal=secret-key='sk_live_...' \
  --from-literal=webhook-secret='whsec_...'

# Twilio
kubectl create secret generic twilio-credentials \
  --from-literal=account-sid='AC...' \
  --from-literal=auth-token='...' \
  --from-literal=phone-number='+1234567890'

# Firebase
kubectl create secret generic firebase-credentials \
  --from-file=service-account.json=./firebase-service-account.json \
  --from-literal=server-key='...'

# Kafka (if using managed service)
kubectl create secret generic kafka-credentials \
  --from-literal=brokers='kafka1.example.com:9092,kafka2.example.com:9092' \
  --from-literal=username='ridex_prod' \
  --from-literal=password='<password>'
```

### 3. Create ConfigMap

```bash
kubectl create configmap ridex-config \
  --from-literal=NODE_ENV=production \
  --from-literal=LOG_LEVEL=info \
  --from-literal=API_GATEWAY_URL=https://api.ridex.com \
  --from-literal=FRONTEND_URL=https://ridex.com \
  --from-literal=CORS_ORIGIN=https://ridex.com,https://admin.ridex.com
```

---

## Database Setup

### 1. PostgreSQL Setup

```bash
# Connect to PostgreSQL
psql -h <postgres-host> -U postgres

# Create database and user
CREATE DATABASE ridex_production;
CREATE USER ridex_prod WITH ENCRYPTED PASSWORD '<password>';
GRANT ALL PRIVILEGES ON DATABASE ridex_production TO ridex_prod;

# Enable extensions
\c ridex_production
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "postgis";
```

### 2. Run Migrations

```bash
# Clone repository
git clone https://github.com/your-org/ridex.git
cd ridex

# Install dependencies
npm install

# Set DATABASE_URL
export DATABASE_URL="postgresql://ridex_prod:<password>@<host>:5432/ridex_production"

# Run Prisma migrations
npx prisma migrate deploy

# Seed initial data (vehicle types, pricing config)
npx prisma db seed
```

### 3. MongoDB Setup

```bash
# Connect to MongoDB
mongosh "mongodb://ridex_prod:<password>@<mongo-host>:27017/ridex_production"

# Create collections with TTL indexes
db.createCollection("chat_messages")
db.chat_messages.createIndex({ "createdAt": 1 }, { expireAfterSeconds: 7776000 }) // 90 days

db.createCollection("notifications")
db.notifications.createIndex({ "createdAt": 1 }, { expireAfterSeconds: 2592000 }) // 30 days
```

### 4. Redis Setup

```bash
# Connect to Redis
redis-cli -h <redis-host> -a <password>

# Test connection
PING
# Should return: PONG

# Set memory policy
CONFIG SET maxmemory-policy allkeys-lru
CONFIG SET maxmemory 2gb
```

---

## Kubernetes Deployment

### 1. Update Helm Values

Edit `infrastructure/helm/ridex/values.yaml`:

```yaml
global:
  environment: production
  domain: ridex.com

replicaCount:
  apiGateway: 5
  authService: 3
  rideService: 5
  matchingService: 5
  paymentService: 3
  chatService: 3
  locationService: 5
  # ... other services

resources:
  apiGateway:
    requests:
      memory: "512Mi"
      cpu: "500m"
    limits:
      memory: "1Gi"
      cpu: "1000m"
  # ... other services

autoscaling:
  enabled: true
  minReplicas: 3
  maxReplicas: 10
  targetCPUUtilizationPercentage: 70

ingress:
  enabled: true
  className: nginx
  annotations:
    cert-manager.io/cluster-issuer: letsencrypt-prod
  hosts:
    - host: api.ridex.com
      paths:
        - path: /
          pathType: Prefix
  tls:
    - secretName: ridex-tls
      hosts:
        - api.ridex.com

monitoring:
  prometheus:
    enabled: true
  grafana:
    enabled: true
  jaeger:
    enabled: true
```

### 2. Deploy with Helm

```bash
# Add Helm repository (if using external charts)
helm repo add bitnami https://charts.bitnami.com/bitnami
helm repo update

# Install RideX
helm install ridex ./infrastructure/helm/ridex \
  --namespace ridex-production \
  --values ./infrastructure/helm/ridex/values.yaml \
  --timeout 10m

# Verify deployment
kubectl get pods -n ridex-production
kubectl get services -n ridex-production
kubectl get ingress -n ridex-production
```

### 3. Verify Services

```bash
# Check all pods are running
kubectl get pods -n ridex-production

# Expected output:
# NAME                              READY   STATUS    RESTARTS   AGE
# api-gateway-xxx                   1/1     Running   0          2m
# auth-service-xxx                  1/1     Running   0          2m
# ride-service-xxx                  1/1     Running   0          2m
# ...

# Check logs
kubectl logs -f deployment/api-gateway -n ridex-production

# Test health endpoints
kubectl port-forward svc/api-gateway 9000:9000 -n ridex-production
curl http://localhost:9000/health
```

---

## Post-Deployment

### 1. DNS Configuration

```bash
# Point domain to load balancer
# Get load balancer IP
kubectl get ingress ridex-ingress -n ridex-production

# Add DNS A records:
# api.ridex.com -> <load-balancer-ip>
# admin.ridex.com -> <load-balancer-ip>
```

### 2. SSL Certificate

```bash
# Install cert-manager (if not already installed)
kubectl apply -f https://github.com/cert-manager/cert-manager/releases/download/v1.13.0/cert-manager.yaml

# Create ClusterIssuer
cat <<EOF | kubectl apply -f -
apiVersion: cert-manager.io/v1
kind: ClusterIssuer
metadata:
  name: letsencrypt-prod
spec:
  acme:
    server: https://acme-v02.api.letsencrypt.org/directory
    email: admin@ridex.com
    privateKeySecretRef:
      name: letsencrypt-prod
    solvers:
    - http01:
        ingress:
          class: nginx
EOF

# Certificate will be auto-provisioned by cert-manager
```

### 3. Configure Stripe Webhooks

```bash
# Get webhook endpoint
echo "https://api.ridex.com/api/payments/webhook"

# In Stripe Dashboard:
# 1. Go to Developers > Webhooks
# 2. Add endpoint: https://api.ridex.com/api/payments/webhook
# 3. Select events:
#    - payment_intent.succeeded
#    - payment_intent.payment_failed
#    - charge.refunded
# 4. Copy webhook signing secret
# 5. Update Kubernetes secret:

kubectl create secret generic stripe-webhook-secret \
  --from-literal=secret='whsec_...' \
  --dry-run=client -o yaml | kubectl apply -f -
```

### 4. Initialize Kafka Topics

```bash
# Connect to Kafka
kubectl run kafka-client --rm -it --image=confluentinc/cp-kafka:latest -- bash

# Create topics
kafka-topics --create --topic ride.requested --bootstrap-server kafka:9092 --partitions 10 --replication-factor 3
kafka-topics --create --topic ride.matched --bootstrap-server kafka:9092 --partitions 10 --replication-factor 3
kafka-topics --create --topic ride.started --bootstrap-server kafka:9092 --partitions 10 --replication-factor 3
kafka-topics --create --topic ride.completed --bootstrap-server kafka:9092 --partitions 10 --replication-factor 3
kafka-topics --create --topic payment.processed --bootstrap-server kafka:9092 --partitions 10 --replication-factor 3
kafka-topics --create --topic driver.location.updated --bootstrap-server kafka:9092 --partitions 20 --replication-factor 3

# List topics
kafka-topics --list --bootstrap-server kafka:9092
```

### 5. Smoke Test

```bash
# Test authentication
curl -X POST https://api.ridex.com/api/auth/send-otp \
  -H "Content-Type: application/json" \
  -d '{"phoneNumber": "+1234567890", "role": "RIDER"}'

# Test health endpoints
curl https://api.ridex.com/health
curl https://api.ridex.com/api/auth/health
curl https://api.ridex.com/api/rides/health
```

---

## Monitoring

### 1. Access Grafana

```bash
# Port forward Grafana
kubectl port-forward svc/grafana 3000:3000 -n ridex-production

# Open browser: http://localhost:3000
# Default credentials: admin/admin (change immediately)
```

### 2. Import Dashboards

```bash
# Import pre-built dashboards from infrastructure/grafana/dashboards/
# - Service Overview
# - API Gateway Metrics
# - Database Performance
# - Kafka Consumer Lag
# - Business Metrics (rides, revenue)
```

### 3. Configure Alerts

```bash
# Edit Prometheus alert rules
kubectl edit configmap prometheus-alerts -n ridex-production

# Add alerts for:
# - High error rate (>5%)
# - High latency (p99 >500ms)
# - Pod restarts
# - Database connection issues
# - Kafka consumer lag
```

### 4. Set Up PagerDuty (Optional)

```bash
# Install PagerDuty integration
helm install pagerduty-integration pagerduty/pagerduty-integration \
  --set serviceKey=<pagerduty-service-key> \
  --namespace ridex-production
```

---

## Rollback Procedures

### 1. Helm Rollback

```bash
# List releases
helm history ridex -n ridex-production

# Rollback to previous version
helm rollback ridex -n ridex-production

# Rollback to specific revision
helm rollback ridex 3 -n ridex-production
```

### 2. Database Rollback

```bash
# Prisma migrations are forward-only
# For critical issues, restore from backup:

# 1. Stop all services
kubectl scale deployment --all --replicas=0 -n ridex-production

# 2. Restore database
pg_restore -h <host> -U ridex_prod -d ridex_production backup.dump

# 3. Restart services
kubectl scale deployment --all --replicas=3 -n ridex-production
```

### 3. Emergency Procedures

```bash
# Scale down specific service
kubectl scale deployment matching-service --replicas=0 -n ridex-production

# Restart all pods
kubectl rollout restart deployment -n ridex-production

# Delete and recreate problematic pod
kubectl delete pod <pod-name> -n ridex-production
```

---

## Scaling

### Manual Scaling

```bash
# Scale specific service
kubectl scale deployment api-gateway --replicas=10 -n ridex-production

# Scale all services
kubectl scale deployment --all --replicas=5 -n ridex-production
```

### Auto-Scaling (HPA)

```bash
# Horizontal Pod Autoscaler is configured in Helm values
# Verify HPA status
kubectl get hpa -n ridex-production

# Example output:
# NAME           REFERENCE                 TARGETS   MINPODS   MAXPODS   REPLICAS
# api-gateway    Deployment/api-gateway    45%/70%   3         10        5
```

---

## Backup & Disaster Recovery

### 1. Database Backups

```bash
# PostgreSQL backup (daily cron job)
pg_dump -h <host> -U ridex_prod ridex_production | gzip > backup-$(date +%Y%m%d).sql.gz

# Upload to S3
aws s3 cp backup-$(date +%Y%m%d).sql.gz s3://ridex-backups/postgres/

# MongoDB backup
mongodump --uri="mongodb://ridex_prod:<password>@<host>:27017/ridex_production" --gzip --archive=backup-$(date +%Y%m%d).gz
aws s3 cp backup-$(date +%Y%m%d).gz s3://ridex-backups/mongodb/
```

### 2. Kubernetes Backup

```bash
# Install Velero for cluster backups
velero install \
  --provider aws \
  --bucket ridex-k8s-backups \
  --backup-location-config region=us-west-2 \
  --snapshot-location-config region=us-west-2

# Create backup
velero backup create ridex-backup --include-namespaces ridex-production

# Restore from backup
velero restore create --from-backup ridex-backup
```

---

## Performance Tuning

### 1. Database Optimization

```sql
-- Add indexes for frequently queried fields
CREATE INDEX idx_rides_status ON rides(status);
CREATE INDEX idx_rides_rider_id ON rides(rider_id);
CREATE INDEX idx_rides_driver_id ON rides(driver_id);
CREATE INDEX idx_rides_created_at ON rides(created_at);

-- Analyze tables
ANALYZE rides;
ANALYZE users;
ANALYZE drivers;
```

### 2. Redis Optimization

```bash
# Increase max connections
redis-cli CONFIG SET maxclients 10000

# Enable persistence (if needed)
redis-cli CONFIG SET save "900 1 300 10 60 10000"
```

### 3. Kafka Optimization

```bash
# Increase partitions for high-throughput topics
kafka-topics --alter --topic driver.location.updated --partitions 30 --bootstrap-server kafka:9092

# Increase consumer group instances
kubectl scale deployment location-service --replicas=10 -n ridex-production
```

---

## Security Checklist

- [ ] All secrets stored in Kubernetes Secrets (not ConfigMaps)
- [ ] TLS enabled for all external endpoints
- [ ] Network policies configured to restrict pod-to-pod communication
- [ ] RBAC configured with least privilege
- [ ] Container images scanned for vulnerabilities
- [ ] Database connections use SSL
- [ ] API rate limiting enabled
- [ ] JWT tokens have short expiry (15 minutes)
- [ ] Refresh tokens rotated on use
- [ ] Input validation on all endpoints
- [ ] SQL injection prevention (using Prisma ORM)
- [ ] XSS prevention (input sanitization)
- [ ] CORS configured with specific origins
- [ ] Security headers enabled (Helmet.js)
- [ ] Audit logging enabled for admin actions
- [ ] Regular security updates applied

---

## Troubleshooting

### Pod Not Starting

```bash
# Check pod status
kubectl describe pod <pod-name> -n ridex-production

# Check logs
kubectl logs <pod-name> -n ridex-production

# Common issues:
# - ImagePullBackOff: Check image name and registry credentials
# - CrashLoopBackOff: Check application logs
# - Pending: Check resource requests vs available capacity
```

### Database Connection Issues

```bash
# Test connection from pod
kubectl exec -it <pod-name> -n ridex-production -- sh
nc -zv <postgres-host> 5432

# Check credentials
kubectl get secret postgres-credentials -o yaml -n ridex-production
```

### High Latency

```bash
# Check pod resources
kubectl top pods -n ridex-production

# Check database performance
# Connect to PostgreSQL and run:
SELECT * FROM pg_stat_activity WHERE state = 'active';

# Check Redis performance
redis-cli --latency
```

---

## Maintenance Windows

### Zero-Downtime Deployment

```bash
# Update image version in Helm values
# Deploy with rolling update (default)
helm upgrade ridex ./infrastructure/helm/ridex \
  --namespace ridex-production \
  --values ./infrastructure/helm/ridex/values.yaml

# Monitor rollout
kubectl rollout status deployment/api-gateway -n ridex-production
```

### Database Maintenance

```bash
# Scale down to single replica during maintenance
kubectl scale deployment --all --replicas=1 -n ridex-production

# Perform maintenance
# ...

# Scale back up
kubectl scale deployment --all --replicas=3 -n ridex-production
```

---

## Contact & Support

- **On-Call:** PagerDuty rotation
- **Runbooks:** `/docs/runbooks/`
- **Monitoring:** https://grafana.ridex.com
- **Logs:** Centralized logging system
- **Incidents:** Create ticket in incident management system

---

**Deployment Version:** 1.0
**Last Updated:** 2026-03-29
**Maintained By:** RideX DevOps Team
