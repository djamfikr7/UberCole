# Uber Clone Frontend - Production Deployment Guide

**Version**: 1.0.0
**Last Updated**: 2026-03-21
**Environment**: Production

---

## Table of Contents

1. [Overview](#overview)
2. [Prerequisites](#prerequisites)
3. [Environment Setup](#environment-setup)
4. [Build Configuration](#build-configuration)
5. [Deployment Pipeline](#deployment-pipeline)
6. [CDN & SSL Configuration](#cdn--ssl-configuration)
7. [Monitoring Setup](#monitoring-setup)
8. [Performance Optimization](#performance-optimization)
9. [Troubleshooting](#troubleshooting)

---

## Overview

This guide covers the complete production deployment process for the Uber Clone frontend application. The deployment uses AWS S3 + CloudFront for static hosting with full CDN distribution, SSL/TLS encryption, and comprehensive monitoring.

### Architecture

```
User Browser → CloudFront CDN → S3 Static Hosting
                    ↓
              WAF (Optional)
                    ↓
              Route 53 DNS
```

### Components

- **S3 Bucket**: Static asset storage with versioning
- **CloudFront**: CDN distribution with edge caching
- **ACM Certificate**: SSL/TLS encryption
- **WAF**: Web Application Firewall (optional)
- **Route 53**: DNS management

---

## Prerequisites

### Required Tools

| Tool | Version | Purpose |
|------|---------|---------|
| Node.js | ≥18.0.0 | Runtime |
| npm | ≥9.0.0 | Package management |
| AWS CLI | ≥2.0 | AWS deployment |
| Git | ≥2.30 | Version control |

### AWS Requirements

- AWS account with appropriate permissions
- S3 bucket created
- CloudFront distribution configured
- ACM certificate for domain
- IAM user with S3 and CloudFront permissions

### Environment Variables

```bash
# AWS Credentials
AWS_ACCESS_KEY_ID=your_access_key
AWS_SECRET_ACCESS_KEY=your_secret_key
AWS_REGION=us-east-1

# API Configuration
VITE_API_BASE_URL=https://api.uber-clone.example.com
VITE_API_GATEWAY_URL=https://api.uber-clone.example.com

# Domain
DOMAIN_NAME=uber-clone.example.com
```

---

## Environment Setup

### 1. Clone and Install

```bash
# Clone repository
git clone https://github.com/djamfikr7/uber-clone-api.git
cd uber-clone-api/frontend

# Install dependencies
npm install

# Verify Node version
node --version  # Should be ≥18.0.0
```

### 2. Configure Environment Files

Create environment files in `frontend/` directory:

**`.env.production`**:
```env
VITE_API_BASE_URL=https://api.uber-clone.example.com
VITE_API_GATEWAY_URL=https://api.uber-clone.example.com
VITE_ENVIRONMENT=production
VITE_APP_VERSION=1.0.0
```

**`.env.staging`**:
```env
VITE_API_BASE_URL=https://staging-api.uber-clone.example.com
VITE_API_GATEWAY_URL=https://staging-api.uber-clone.example.com
VITE_ENVIRONMENT=staging
VITE_APP_VERSION=1.0.0
```

### 3. Configure AWS Credentials

```bash
# Configure AWS CLI
aws configure
AWS Access Key ID: your_access_key
AWS Secret Access Key: your_secret_key
Default region name: us-east-1
Default output format: json

# Verify configuration
aws sts get-caller-identity
```

---

## Build Configuration

### Vite Configuration

The `vite.config.ts` is optimized for production with:

- **Code splitting**: Vendor chunks for React, utilities
- **Minification**: Terser with console removal
- **Source maps**: Generated for debugging
- **Caching**: Immutable assets with content hashing

### Build Commands

```bash
# Development build
npm run build

# Staging build
npm run build:staging

# Production build
npm run build:prod

# Analyze bundle size
npm run analyze
```

### Build Output

```
dist/
├── assets/
│   ├── css/
│   │   └── index-[hash].css
│   ├── js/
│   │   ├── index-[hash].js
│   │   ├── vendor-react-[hash].js
│   │   └── vendor-utils-[hash].js
│   └── images/
│       └── [resources]
├── index.html
└── _redirects (if using single-page app)
```

---

## Deployment Pipeline

### GitHub Actions CI/CD

The repository includes automated CI/CD via `.github/workflows/frontend-ci.yml`:

#### Pipeline Stages

1. **Lint & Type Check** (every PR)
2. **Build & Test** (every push to main)
3. **Deploy to Staging** (automatic on main)
4. **Deploy to Production** (manual approval required)

#### Secrets Configuration

Add these in GitHub repository Settings → Secrets:

| Secret | Description |
|--------|-------------|
| `AWS_ACCESS_KEY_ID` | AWS access key |
| `AWS_SECRET_ACCESS_KEY` | AWS secret key |
| `AWS_REGION` | AWS region (e.g., us-east-1) |
| `STAGING_S3_BUCKET` | Staging S3 bucket name |
| `STAGING_CLOUDFRONT_DISTRIBUTION` | Staging CloudFront ID |
| `PROD_S3_BUCKET` | Production S3 bucket name |
| `PROD_CLOUDFRONT_DISTRIBUTION` | Production CloudFront ID |
| `PROD_API_BASE_URL` | Production API URL |
| `PROD_API_GATEWAY_URL` | Production API Gateway URL |

### Manual Deployment

For manual deployment, use the provided scripts:

```bash
# Make scripts executable
chmod +x scripts/deploy-staging.sh
chmod +x scripts/deploy-prod.sh

# Deploy to staging
./scripts/deploy-staging.sh

# Deploy to production (requires confirmation)
./scripts/deploy-prod.sh
```

---

## CDN & SSL Configuration

### CloudFront Setup

1. **Create Distribution**:
```bash
aws cloudfront create-distribution \
  --origin-domain-name your-bucket.s3.amazonaws.com \
  --default-root-object index.html
```

2. **Configure Behaviors**:
- Viewer Protocol Policy: Redirect HTTP to HTTPS
- Allowed Methods: GET, HEAD, OPTIONS
- Cache Policy: CachingOptimized
- Compress: Yes (gzip, brotli)

3. **SSL Certificate**:
```bash
aws acm request-certificate \
  --domain-name uber-clone.example.com \
  --validation-method DNS
```

### Cache Control Headers

| Resource Type | Cache Duration | Headers |
|---------------|----------------|---------|
| HTML files | No-cache, must-revalidate | `Cache-Control: public, no-cache, must-revalidate` |
| JavaScript | 1 year (immutable) | `Cache-Control: public, max-age=31536000, immutable` |
| CSS | 1 year (immutable) | `Cache-Control: public, max-age=31536000, immutable` |
| Images | 1 year | `Cache-Control: public, max-age=31536000` |
| API calls | No caching | No cache headers |

### Cache Invalidation

After deployment, invalidate the CloudFront cache:

```bash
# Single file
aws cloudfront create-invalidation \
  --distribution-id YOUR_DISTRIBUTION_ID \
  --paths "/index.html"

# All files
aws cloudfront create-invalidation \
  --distribution-id YOUR_DISTRIBUTION_ID \
  --paths "/*"
```

---

## Monitoring Setup

### Application Performance Monitoring

The frontend includes built-in monitoring via `src/services/monitoring.ts`:

#### Metrics Collected

- Page load time (p50, p95, p99)
- Time to First Byte (TTFB)
- Largest Contentful Paint (LCP)
- Cumulative Layout Shift (CLS)
- First Input Delay (FID)
- JavaScript errors
- API response times
- User sessions

#### Dashboard

Import `infrastructure/grafana/dashboards/frontend-performance.json` into Grafana.

### Key Metrics to Track

| Metric | Target | Alert Threshold |
|--------|--------|-----------------|
| Error Rate | <1% | >5% |
| Page Load (p95) | <2s | >5s |
| Availability | >99.9% | <99% |
| JS Error Rate | <0.1% | >1% |

---

## Performance Optimization

### Bundle Size Targets

| Chunk | Target Size | Max Size |
|-------|-------------|----------|
| Initial JS | <150KB | 200KB |
| Vendor React | <50KB | 100KB |
| CSS | <20KB | 50KB |
| Total Initial | <300KB | 500KB |

### Optimization Strategies

1. **Code Splitting**: Automatic via Vite
2. **Tree Shaking**: Enabled by default
3. **Minification**: Terser with console removal
4. **Compression**: Brotli and gzip
5. **CDN**: Static assets served from edge
6. **Caching**: Long-term for hashed assets

### Lazy Loading

Components are lazy-loaded for better initial load:

```tsx
const Dashboard = lazy(() => import('./pages/Dashboard'));
const DriverDashboard = lazy(() => import('./pages/DriverDashboard'));
```

---

## Troubleshooting

### Common Issues

#### Build Failures

```bash
# Clear node_modules and reinstall
rm -rf node_modules package-lock.json
npm install

# Clear Vite cache
rm -rf node_modules/.vite

# Type check
npm run typecheck
```

#### Deployment Failures

```bash
# Verify AWS credentials
aws sts get-caller-identity

# Check S3 bucket exists
aws s3 ls s3://your-bucket-name/

# Verify CloudFront distribution
aws cloudfront get-distribution --id YOUR_ID
```

#### Performance Issues

```bash
# Analyze bundle
npm run analyze

# Check network in browser DevTools
# Look for: large payloads, render-blocking resources, cache misses
```

### Health Check

```bash
# Verify deployment
curl -I https://uber-clone.example.com
# Should return 200 OK with correct headers
```

---

## Rollback Procedure

If issues are detected after deployment:

```bash
# 1. Identify last working version
aws s3 ls s3://your-bucket/backup/

# 2. Copy backup to production
aws s3 sync s3://your-bucket/backup/TIMESTAMP/ s3://your-bucket/ --delete

# 3. Invalidate cache
aws cloudfront create-invalidation \
  --distribution-id YOUR_ID \
  --paths "/*"
```

---

## Support

For issues or questions:
- Create an issue on GitHub
- Contact: djamfikr7@gmail.com

---

**Document Version**: 1.0.0
**Maintained By**: Development Team
**Next Review**: 2026-04-21
