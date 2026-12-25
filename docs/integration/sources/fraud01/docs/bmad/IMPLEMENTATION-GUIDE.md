# BMAD Implementation Guide

**Project**: Uber Clone Platform
**Method**: BMAD v6.2.0
**Last Updated**: 2026-03-19
**Status**: Active

---

## Document Purpose

This guide provides step-by-step instructions for implementing the Uber Clone platform using the BMAD-structured documentation. It serves as the bridge between specification and execution.

---

## 1. Getting Started

### 1.1 Prerequisites

**Team Requirements**:
- 3-5 Backend Engineers (Go experience)
- 2 Mobile Developers (iOS + Android)
- 1 Frontend Developer (React)
- 1 DevOps Engineer
- 1 QA Engineer
- 1 Product Manager

**Technical Requirements**:
- Docker Desktop 24.0+
- Go 1.21+
- Node.js 20 LTS
- PostgreSQL 16
- Redis 7
- Kafka 3.6+
- Kubernetes 1.29+ (for production)

**Access Requirements**:
- GitHub repository access
- Cloud provider account (AWS/GCP/Azure)
- Third-party service accounts (Twilio, Stripe, Google Maps)

### 1.2 Documentation Structure

```
docs/bmad/
├── 00-BMAD-INDEX.md              # Start here - Navigation
├── PROGRESS.md                    # Track completion status
├── IMPLEMENTATION-GUIDE.md        # This document
│
├── Business Layer (B)
│   ├── B01-Business-Requirements.md
│   ├── B02-User-Stories.md
│   ├── B03-Business-Rules.md      # TODO
│   └── B04-Success-Metrics.md     # TODO
│
├── Model Layer (M)
│   ├── M01-Domain-Model.md
│   ├── M02-Data-Models.md         # TODO
│   ├── M03-API-Contracts.md       # TODO
│   └── M04-Event-Models.md        # TODO
│
├── Architecture Layer (A)
│   ├── A01-System-Architecture.md
│   ├── A02-Microservices-Design.md # TODO
│   ├── A03-Infrastructure.md       # TODO
│   ├── A04-Security-Architecture.md # TODO
│   └── A05-Integration-Architecture.md # TODO
│
└── Design Layer (D)
    ├── D01-Service-Design-User.md
    ├── D02-Service-Design-Driver.md # TODO
    ├── D03-Service-Design-Trip.md   # TODO
    ├── D04-Service-Design-Payment.md # TODO
    ├── D05-Service-Design-Map.md    # TODO
    ├── D06-Service-Design-Notification.md # TODO
    ├── D07-Service-Design-Pricing.md # TODO
    ├── D08-Service-Design-Admin.md  # TODO
    ├── D09-Mobile-Design-Rider.md   # TODO
    └── D10-Mobile-Design-Driver.md  # TODO
```

---

## 2. Phase-Based Implementation

### Phase 1: Foundation (Weeks 1-4)

**Objective**: Set up infrastructure and development environment

#### Week 1: Environment Setup

**Tasks**:
1. **Repository Setup**
   ```bash
   # Clone repository
   git clone https://github.com/your-org/uber-clone.git
   cd uber-clone

   # Create branch structure
   git checkout -b develop
   git push -u origin develop
   ```

2. **Local Development Environment**
   ```bash
   # Install dependencies
   brew install go node postgresql redis kafka

   # Or use Docker Compose
   docker-compose -f docker-compose.dev.yml up -d
   ```

3. **Project Structure**
   ```bash
   mkdir -p {services,mobile,web,infrastructure,docs}

   # Backend services
   mkdir -p services/{user,driver,trip,payment,map,notification,pricing,admin}

   # Mobile apps
   mkdir -p mobile/{rider-ios,rider-android,driver-ios,driver-android}

   # Web dashboard
   mkdir -p web/admin-dashboard

   # Infrastructure
   mkdir -p infrastructure/{terraform,kubernetes,helm,docker}
   ```

**Deliverables**:
- [ ] Git repository initialized
- [ ] Development environment running
- [ ] Team has access to all tools
- [ ] Project structure created

**Reference Documents**:
- A01-System-Architecture.md (Section 4: Technology Stack)
- A03-Infrastructure.md (TODO - will cover Docker Compose setup)

---

#### Week 2: CI/CD Pipeline

**Tasks**:
1. **GitHub Actions Workflows**
   ```yaml
   # .github/workflows/ci.yml
   name: CI
   on: [push, pull_request]
   jobs:
     test:
       runs-on: ubuntu-latest
       steps:
         - uses: actions/checkout@v4
         - uses: actions/setup-go@v5
           with:
             go-version: '1.21'
         - run: make test
         - run: make lint
   ```

2. **Docker Build**
   ```dockerfile
   # services/user/Dockerfile
   FROM golang:1.21-alpine AS builder
   WORKDIR /app
   COPY go.mod go.sum ./
   RUN go mod download
   COPY . .
   RUN CGO_ENABLED=0 go build -o user-service ./cmd/server

   FROM alpine:latest
   RUN apk --no-cache add ca-certificates
   COPY --from=builder /app/user-service /user-service
   EXPOSE 8001
   CMD ["/user-service"]
   ```

3. **Container Registry**
   ```bash
   # Build and push
   docker build -t ghcr.io/your-org/user-service:latest .
   docker push ghcr.io/your-org/user-service:latest
   ```

**Deliverables**:
- [ ] CI pipeline running
- [ ] Docker images building
- [ ] Container registry configured
- [ ] Automated tests passing

**Reference Documents**:
- A01-System-Architecture.md (Section 4.7: CI/CD)

---

#### Week 3: API Gateway & Service Mesh

**Tasks**:
1. **Kong API Gateway**
   ```yaml
   # kong.yml
   _format_version: "3.0"
   services:
     - name: user-service
       url: http://user-service:8001
       routes:
         - name: user-routes
           paths:
             - /api/v1/users
             - /api/v1/auth
       plugins:
         - name: jwt
         - name: rate-limiting
           config:
             minute: 100
   ```

2. **Istio Service Mesh**
   ```bash
   # Install Istio
   istioctl install --set profile=demo -y

   # Enable sidecar injection
   kubectl label namespace default istio-injection=enabled
   ```

3. **mTLS Configuration**
   ```yaml
   # istio-mtls.yml
   apiVersion: security.istio.io/v1beta1
   kind: PeerAuthentication
   metadata:
     name: default
   spec:
     mtls:
       mode: STRICT
   ```

**Deliverables**:
- [ ] Kong API Gateway deployed
- [ ] Istio service mesh configured
- [ ] mTLS enabled
- [ ] Routing rules defined

**Reference Documents**:
- A01-System-Architecture.md (Section 4.4: API Gateway, 4.5: Service Mesh)

---

#### Week 4: Monitoring & Observability

**Tasks**:
1. **Prometheus + Grafana**
   ```bash
   # Install using Helm
   helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
   helm install prometheus prometheus-community/kube-prometheus-stack
   ```

2. **Loki for Logging**
   ```bash
   helm repo add grafana https://grafana.github.io/helm-charts
   helm install loki grafana/loki-stack
   ```

3. **Jaeger for Tracing**
   ```bash
   kubectl apply -f https://raw.githubusercontent.com/jaegertracing/jaeger-operator/main/deploy/crds/jaegertracing.io_jaegers_crd.yaml
   kubectl apply -f https://raw.githubusercontent.com/jaegertracing/jaeger-operator/main/deploy/operator.yaml
   ```

**Deliverables**:
- [ ] Prometheus collecting metrics
- [ ] Grafana dashboards created
- [ ] Loki aggregating logs
- [ ] Jaeger tracing enabled

**Reference Documents**:
- A01-System-Architecture.md (Section 4.8: Monitoring & Observability)

---

### Phase 2: Core Services (Weeks 5-10)

**Objective**: Build MVP backend services

#### Week 5-6: User & Driver Services

**Tasks**:

1. **User Service Implementation**
   ```bash
   cd services/user

   # Initialize Go module
   go mod init github.com/your-org/uber-clone/services/user

   # Install dependencies
   go get github.com/gin-gonic/gin
   go get gorm.io/gorm
   go get github.com/golang-jwt/jwt/v5
   ```

   **File Structure**:
   ```
   services/user/
   ├── cmd/
   │   └── server/
   │       └── main.go
   ├── internal/
   │   ├── domain/
   │   │   ├── user.go
   │   │   └── session.go
   │   ├── repository/
   │   │   └── user_repository.go
   │   ├── service/
   │   │   └── user_service.go
   │   └── handler/
   │       └── user_handler.go
   ├── pkg/
   │   ├── grpc/
   │   └── middleware/
   ├── migrations/
   ├── go.mod
   └── Dockerfile
   ```

2. **Database Migrations**
   ```bash
   # Install migrate tool
   go install -tags 'postgres' github.com/golang-migrate/migrate/v4/cmd/migrate@latest

   # Create migration
   migrate create -ext sql -dir migrations -seq create_users_table
   ```

3. **API Implementation**
   - Follow D01-Service-Design-User.md specifications
   - Implement all REST endpoints (Section 3.1)
   - Implement gRPC service (Section 3.2)
   - Add business logic (Section 4)
   - Implement caching (Section 5)

4. **Testing**
   ```go
   // internal/service/user_service_test.go
   func TestRegisterUser(t *testing.T) {
       // Unit test implementation
   }
   ```

**Deliverables**:
- [ ] User Service fully implemented
- [ ] Driver Service fully implemented
- [ ] Database migrations created
- [ ] Unit tests passing (80%+ coverage)
- [ ] Integration tests passing
- [ ] Services deployed to staging

**Reference Documents**:
- D01-Service-Design-User.md (Complete implementation guide)
- D02-Service-Design-Driver.md (TODO - similar structure)
- M01-Domain-Model.md (Domain entities)
- M02-Data-Models.md (TODO - Database schemas)

---

#### Week 7-8: Trip Service

**Tasks**:

1. **Trip Service Core**
   - Implement trip request handling
   - Build matching algorithm
   - Real-time location tracking
   - Status state machine

2. **Matching Algorithm**
   ```go
   // internal/service/matching_service.go
   func (s *MatchingService) FindBestDriver(trip *Trip) (*Driver, error) {
       // 1. Find drivers within radius
       drivers := s.driverRepo.FindNearby(trip.PickupLocation, 5000) // 5km

       // 2. Filter available drivers
       available := filterAvailable(drivers)

       // 3. Score and rank
       scored := s.scoreDrivers(available, trip)

       // 4. Return best match
       return scored[0], nil
   }
   ```

3. **Real-time Tracking**
   ```go
   // Use Redis Streams for location updates
   func (s *TripService) UpdateDriverLocation(driverID string, location GeoPoint) {
       s.redis.XAdd(ctx, &redis.XAddArgs{
           Stream: fmt.Sprintf("driver:location:%s", driverID),
           Values: map[string]interface{}{
               "lat": location.Latitude,
               "lng": location.Longitude,
               "timestamp": time.Now().Unix(),
           },
       })
   }
   ```

**Deliverables**:
- [ ] Trip Service implemented
- [ ] Matching algorithm working
- [ ] Real-time tracking functional
- [ ] WebSocket connections stable
- [ ] Tests passing

**Reference Documents**:
- D03-Service-Design-Trip.md (TODO)
- M01-Domain-Model.md (Section 3.3: Trip Aggregate)

---

#### Week 9: Payment & Map Services

**Tasks**:

1. **Payment Service**
   - Stripe integration
   - Payment method management
   - Transaction processing
   - Refund handling

2. **Map Service**
   - Google Maps API integration
   - Geocoding
   - Route planning
   - ETA calculation

**Deliverables**:
- [ ] Payment Service implemented
- [ ] Map Service implemented
- [ ] External integrations working
- [ ] Tests passing

**Reference Documents**:
- D04-Service-Design-Payment.md (TODO)
- D05-Service-Design-Map.md (TODO)
- A05-Integration-Architecture.md (TODO - Third-party integrations)

---

#### Week 10: Mobile Apps (MVP)

**Tasks**:

1. **iOS Rider App**
   ```swift
   // RiderApp/Views/HomeView.swift
   struct HomeView: View {
       @StateObject var viewModel = HomeViewModel()

       var body: some View {
           ZStack {
               MapView(region: $viewModel.region)

               VStack {
                   SearchBar(text: $viewModel.destination)
                   Spacer()
                   RequestRideButton(action: viewModel.requestRide)
               }
           }
       }
   }
   ```

2. **Android Rider App**
   ```kotlin
   // app/src/main/java/com/uber/rider/ui/home/HomeScreen.kt
   @Composable
   fun HomeScreen(viewModel: HomeViewModel = hiltViewModel()) {
       val uiState by viewModel.uiState.collectAsState()

       Box(modifier = Modifier.fillMaxSize()) {
           MapView(location = uiState.currentLocation)

           Column {
               SearchBar(
                   value = uiState.destination,
                   onValueChange = viewModel::updateDestination
               )
               Spacer(modifier = Modifier.weight(1f))
               RequestRideButton(onClick = viewModel::requestRide)
           }
       }
   }
   ```

**Deliverables**:
- [ ] iOS Rider App (basic flow)
- [ ] Android Rider App (basic flow)
- [ ] iOS Driver App (basic flow)
- [ ] Android Driver App (basic flow)
- [ ] Apps can complete end-to-end trip

**Reference Documents**:
- D09-Mobile-Design-Rider.md (TODO)
- D10-Mobile-Design-Driver.md (TODO)
- B02-User-Stories.md (User stories for acceptance criteria)

---

### Phase 3: Enhanced Features (Weeks 11-16)

**Objective**: Production-ready features

#### Week 11-12: Notification & Pricing Services

**Tasks**:
1. Implement Notification Service (SMS, Push, Email)
2. Implement Pricing Service (Dynamic surge, Promos)
3. Integrate with existing services

**Deliverables**:
- [ ] Notification Service deployed
- [ ] Pricing Service deployed
- [ ] Multi-channel notifications working
- [ ] Dynamic pricing active

**Reference Documents**:
- D06-Service-Design-Notification.md (TODO)
- D07-Service-Design-Pricing.md (TODO)

---

#### Week 13-14: Rating & Admin Dashboard

**Tasks**:
1. Implement rating system
2. Build admin web dashboard
3. Implement admin operations

**Deliverables**:
- [ ] Rating system functional
- [ ] Admin dashboard deployed
- [ ] Admin can manage users/drivers/trips

**Reference Documents**:
- D08-Service-Design-Admin.md (TODO)

---

#### Week 15-16: Security & Testing

**Tasks**:
1. Security audit and hardening
2. Penetration testing
3. Load testing
4. Bug fixes

**Deliverables**:
- [ ] Security audit passed
- [ ] Load tests passed
- [ ] All critical bugs fixed
- [ ] System ready for production

**Reference Documents**:
- A04-Security-Architecture.md (TODO)

---

### Phase 4: Scale & Production (Weeks 17-20)

**Objective**: Production deployment

#### Week 17: Performance Optimization

**Tasks**:
1. Database query optimization
2. Caching improvements
3. Code profiling and optimization

**Deliverables**:
- [ ] Performance targets met
- [ ] Database queries optimized
- [ ] Cache hit rate > 80%

---

#### Week 18: Load Testing

**Tasks**:
1. Load test all services
2. Stress test critical paths
3. Identify bottlenecks

**Deliverables**:
- [ ] Load tests passed
- [ ] System handles 10,000 trips/hour
- [ ] No critical bottlenecks

---

#### Week 19: Production Deployment

**Tasks**:
1. Deploy to production Kubernetes
2. Configure monitoring and alerts
3. Set up disaster recovery

**Deliverables**:
- [ ] Production environment live
- [ ] Monitoring active
- [ ] DR procedures tested

---

#### Week 20: Launch & Stabilization

**Tasks**:
1. Soft launch to limited users
2. Monitor and fix issues
3. Gradual rollout

**Deliverables**:
- [ ] System live in production
- [ ] Users onboarded
- [ ] 99.9% uptime achieved

---

## 3. Development Workflow

### 3.1 Daily Workflow

```bash
# 1. Pull latest changes
git checkout develop
git pull origin develop

# 2. Create feature branch
git checkout -b feature/user-registration

# 3. Implement feature
# - Follow BMAD specifications
# - Write tests first (TDD)
# - Implement business logic
# - Add integration tests

# 4. Run tests locally
make test
make lint

# 5. Commit changes
git add .
git commit -m "feat(user): implement user registration

- Add registration endpoint
- Add phone verification
- Add unit tests

Closes #123"

# 6. Push and create PR
git push origin feature/user-registration
# Create PR on GitHub

# 7. Code review
# - Address review comments
# - Ensure CI passes

# 8. Merge to develop
# - Squash and merge
# - Delete feature branch
```

### 3.2 Code Review Checklist

**Before Submitting PR**:
- [ ] All tests passing
- [ ] Code coverage > 80%
- [ ] No linting errors
- [ ] Documentation updated
- [ ] BMAD specs followed

**Reviewer Checklist**:
- [ ] Code follows BMAD specifications
- [ ] Business logic correct
- [ ] Error handling adequate
- [ ] Security considerations addressed
- [ ] Performance acceptable
- [ ] Tests comprehensive

### 3.3 Testing Strategy

**Unit Tests**:
```go
// Test individual functions
func TestValidatePassword(t *testing.T) {
    tests := []struct {
        name     string
        password string
        wantErr  bool
    }{
        {"valid", "SecurePass123!", false},
        {"too short", "Pass1!", true},
        {"no uppercase", "securepass123!", true},
    }

    for _, tt := range tests {
        t.Run(tt.name, func(t *testing.T) {
            err := ValidatePassword(tt.password)
            if (err != nil) != tt.wantErr {
                t.Errorf("ValidatePassword() error = %v, wantErr %v", err, tt.wantErr)
            }
        })
    }
}
```

**Integration Tests**:
```go
// Test service interactions
func TestUserRegistrationFlow(t *testing.T) {
    // Setup test database
    db := setupTestDB(t)
    defer db.Close()

    // Create service
    userService := NewUserService(db, redis, smsClient)

    // Test registration
    user, err := userService.Register(RegisterRequest{
        PhoneNumber: "+14155552671",
        Password:    "SecurePass123!",
        FullName:    "Test User",
    })

    assert.NoError(t, err)
    assert.NotEmpty(t, user.ID)

    // Verify SMS sent
    assert.True(t, smsClient.WasCalled())
}
```

**E2E Tests**:
```javascript
// Playwright test
test('complete trip booking flow', async ({ page }) => {
  // Login
  await page.goto('/login');
  await page.fill('[name="phone"]', '+14155552671');
  await page.fill('[name="password"]', 'SecurePass123!');
  await page.click('button[type="submit"]');

  // Request ride
  await page.goto('/');
  await page.fill('[name="destination"]', '123 Main St');
  await page.click('button:has-text("Request Ride")');

  // Verify trip created
  await expect(page.locator('.trip-status')).toContainText('Finding driver');
});
```

---

## 4. Troubleshooting Guide

### 4.1 Common Issues

**Issue**: Database connection fails
```bash
# Check PostgreSQL is running
docker ps | grep postgres

# Check connection string
echo $DB_HOST

# Test connection
psql -h localhost -U postgres -d user_service
```

**Issue**: Redis connection fails
```bash
# Check Redis is running
docker ps | grep redis

# Test connection
redis-cli ping
```

**Issue**: Service not starting
```bash
# Check logs
docker logs user-service

# Check health endpoint
curl http://localhost:8001/health/live
```

### 4.2 Debugging Tips

**Enable Debug Logging**:
```bash
export LOG_LEVEL=debug
./user-service
```

**Use Delve Debugger**:
```bash
dlv debug ./cmd/server
(dlv) break main.main
(dlv) continue
```

**Profile Performance**:
```go
import _ "net/http/pprof"

go func() {
    log.Println(http.ListenAndServe("localhost:6060", nil))
}()
```

---

## 5. Best Practices

### 5.1 Code Organization

**Follow Hexagonal Architecture**:
```
internal/
├── domain/          # Business entities
├── usecase/         # Business logic
├── repository/      # Data access
└── handler/         # HTTP/gRPC handlers
```

### 5.2 Error Handling

```go
// Define custom errors
var (
    ErrUserNotFound = errors.New("user not found")
    ErrInvalidInput = errors.New("invalid input")
)

// Wrap errors with context
if err != nil {
    return fmt.Errorf("failed to create user: %w", err)
}
```

### 5.3 Configuration Management

```go
// Use environment variables
type Config struct {
    DBHost     string `env:"DB_HOST" envDefault:"localhost"`
    DBPort     int    `env:"DB_PORT" envDefault:"5432"`
    RedisHost  string `env:"REDIS_HOST" envDefault:"localhost"`
}

// Load config
cfg := Config{}
if err := env.Parse(&cfg); err != nil {
    log.Fatal(err)
}
```

---

## 6. Resources

### 6.1 Documentation
- [BMAD Index](00-BMAD-INDEX.md)
- [Progress Tracker](PROGRESS.md)
- [Original Requirements](../UBER_CLONE_DEVELOPMENT_TASKS_EN.md)

### 6.2 Tools
- [Go Documentation](https://go.dev/doc/)
- [Kubernetes Docs](https://kubernetes.io/docs/)
- [PostgreSQL Docs](https://www.postgresql.org/docs/)

### 6.3 Communication
- Slack: #uber-clone-dev
- Jira: Project UBER
- Confluence: Wiki space

---

## 7. Success Criteria

### Phase 1 Complete When:
- [ ] All infrastructure running
- [ ] CI/CD pipeline operational
- [ ] Monitoring active
- [ ] Team can deploy services

### Phase 2 Complete When:
- [ ] All core services deployed
- [ ] Mobile apps functional
- [ ] End-to-end trip works
- [ ] Tests passing

### Phase 3 Complete When:
- [ ] All features implemented
- [ ] Security audit passed
- [ ] Load tests passed
- [ ] Ready for production

### Phase 4 Complete When:
- [ ] Production deployed
- [ ] Users onboarded
- [ ] 99.9% uptime achieved
- [ ] Business metrics met

---

**Document Version**: 1.0
**Last Updated**: 2026-03-19T20:33:00Z
**Maintained By**: Technical Architecture Team
