# Phase 1 Research: API Gateway Implementation

**Phase:** 1 - API Gateway Implementation
**Priority:** P0 - Blocking
**Research Date:** 2026-03-25

## Problem Statement

Implement an API Gateway for the RideX microservices platform that handles:
- Request routing to 16 backend services
- JWT authentication and validation
- Rate limiting per user/IP
- Health check aggregation
- Request/response transformation

## Technology Options

### Option 1: Kong Gateway (Selected)
**Pros:**
- Declarative configuration (YAML)
- Built-in JWT plugin
- Built-in rate limiting plugin
- High performance (Nginx-based)
- Extensible with Lua plugins
- Admin API for dynamic config
- Free open-source version

**Cons:**
- Database required for some features (PostgreSQL/Cassandra)
- Learning curve for advanced features
- Lua plugin development for custom logic

**Best for:** Enterprise-grade API management with extensive plugin ecosystem

### Option 2: Express Gateway
**Pros:**
- JavaScript/Node.js native
- Simple configuration
- Easy to extend

**Cons:**
- Less mature than Kong
- Smaller plugin ecosystem
- Performance not as proven

### Option 3: Custom Express Middleware
**Pros:**
- Full control
- No external dependencies
- Simple to implement

**Cons:**
- Must implement all features from scratch
- No built-in plugins
- More maintenance burden

## Selected Approach: Kong Gateway with Declarative Config

### Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     Kong API Gateway                         │
│  ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌─────────────────┐ │
│  │   JWT   │  │  Rate   │  │  CORS   │  │ Request/Response │ │
│  │  Plugin │  │ Limiter │  │  Plugin │  │ Transformation   │ │
│  └─────────┘  └─────────┘  └─────────┘  └─────────────────┘ │
│                          │                                   │
│                          ▼                                   │
│  ┌─────────────────────────────────────────────────────────┐│
│  │                    Service Routes                        ││
│  │  /auth/* → auth-service:8001                            ││
│  │  /users/* → user-service:8002                           ││
│  │  /rides/* → ride-service:8003                           ││
│  │  /drivers/* → driver-service:8004                       ││
│  │  /location/* → location-service:8005                    ││
│  │  ...                                                     ││
│  └─────────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────────┘
```

### Key Configuration Elements

1. **Service Definitions** - Backend service endpoints
2. **Route Definitions** - URL patterns and methods
3. **Plugins** - JWT, rate limiting, CORS, logging
4. **Consumers** - API consumers (optional, for key-based auth)

### JWT Plugin Configuration

```yaml
plugins:
  - name: jwt
    config:
      secret_is_base64: false
      claims_to_verify:
        - exp
      key_claim_name: kid
      secret_claim_name: secret
```

### Rate Limiting Configuration

```yaml
plugins:
  - name: rate-limiting
    config:
      second: 10
      minute: 100
      hour: 1000
      policy: local
      fault_tolerant: true
      hide_client_headers: false
```

## Implementation Strategy

### Phase 1.1: Core Setup
1. Create api-gateway service directory
2. Implement Express-based gateway entry point
3. Add health check endpoint
4. Configure Kong declarative YAML

### Phase 1.2: JWT Validation
1. Configure JWT plugin with shared secret
2. Implement token verification
3. Add user context to requests
4. Handle token expiry and refresh

### Phase 1.3: Rate Limiting
1. Configure rate limiting plugin
2. Set limits per endpoint type
3. Implement per-user and per-IP limiting
4. Add rate limit headers to responses

### Phase 1.4: Service Routes
1. Configure routes for all 16 services
2. Implement path-based routing
3. Add health aggregation endpoint
4. Configure timeouts and retries

### Phase 1.5: Testing
1. Write unit tests for gateway logic
2. Write integration tests for routing
3. Test JWT validation flows
4. Test rate limiting enforcement
5. Load testing with Artillery/k6

## TDD Approach

### Test First Sequence

1. **Health Check Test**
   ```typescript
   describe('Health Endpoint', () => {
     it('should return 200 with status ok', async () => {
       const res = await request(app).get('/health');
       expect(res.status).toBe(200);
       expect(res.body.status).toBe('ok');
     });
   });
   ```

2. **JWT Validation Test**
   ```typescript
   describe('JWT Validation', () => {
     it('should reject requests without token', async () => {
       const res = await request(app).get('/api/users/me');
       expect(res.status).toBe(401);
     });
     
     it('should accept valid tokens', async () => {
       const token = generateTestToken();
       const res = await request(app)
         .get('/api/users/me')
         .set('Authorization', `Bearer ${token}`);
       expect(res.status).toBe(200);
     });
   });
   ```

3. **Rate Limiting Test**
   ```typescript
   describe('Rate Limiting', () => {
     it('should enforce rate limits', async () => {
       // Make 11 requests in quick succession
       const requests = Array(11).fill(null).map(() => 
         request(app).get('/api/health')
       );
       const results = await Promise.all(requests);
       const rateLimited = results.filter(r => r.status === 429);
       expect(rateLimited.length).toBeGreaterThan(0);
     });
   });
   ```

## Security Considerations

1. **Secrets Management**
   - JWT secret from environment variable
   - No hardcoded secrets in config files
   - Rotate secrets periodically

2. **Input Validation**
   - Validate all incoming requests
   - Sanitize headers and query params
   - Reject malformed requests early

3. **HTTPS Enforcement**
   - Redirect HTTP to HTTPS in production
   - Secure cookie flags
   - HSTS headers

## Dependencies

- `express` - Web framework
- `jsonwebtoken` - JWT handling
- `express-rate-limit` - Rate limiting middleware
- `http-proxy-middleware` - Proxy to backend services
- `helmet` - Security headers
- `cors` - CORS handling

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Gateway becomes bottleneck | High | Use clustering, load balancing |
| JWT secret compromise | Critical | Rotate secrets, use short expiry |
| Rate limiting bypass | Medium | Multiple limiting strategies |
| Service discovery issues | Medium | Health checks, circuit breakers |

## Success Criteria

- [ ] All services accessible through gateway
- [ ] JWT validation working correctly
- [ ] Rate limiting enforced per config
- [ ] Health endpoint returns 200
- [ ] Tests pass with >80% coverage
- [ ] Response time < 50ms overhead
