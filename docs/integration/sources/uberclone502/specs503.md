# **FULL-STACK RIDE-SHARING APPLICATION**  
## **COMPREHENSIVE SOFTWARE SPECIFICATIONS & REQUIREMENTS DOCUMENT**  
## **EXPANDED & ENHANCED VERSION**

---

## **1. EXECUTIVE SUMMARY**

A microservices-based ride-sharing platform built with React.js frontend and Node.js backend, designed for phased scaling and expansion. The application features a modern neomorphic UI with dark theme aesthetics, cash-based payment processing, and real-time ride management capabilities. This enhanced specification provides deeper technical implementation details, expanded business logic, comprehensive security considerations, and detailed development guidelines to ensure robust, scalable, and maintainable application development.

**Key Enhancements:**
- Detailed API specifications with request/response examples
- Comprehensive security implementation guidelines
- Expanded data validation and error handling strategies
- Advanced real-time communication patterns
- Performance optimization techniques at each layer
- Expanded testing strategies with specific test cases

---

## **2. ARCHITECTURAL FOUNDATION**

### **2.1 Enhanced Microservices Architecture**

**Core Microservices with Expanded Responsibilities:**

#### **User Service** 
- Manages rider/driver profiles and basic account operations
- **New**: Authentication/Authorization token management
- **New**: Session management and device tracking
- **New**: Rate limiting per user tier
- **Database**: PostgreSQL with Row-Level Security (RLS)

#### **Ride Service** 
- Handles ride lifecycle, matching algorithms, and fare calculation
- **New**: Surge pricing algorithms with dynamic multipliers
- **New**: Multi-criteria matching (proximity, rating, vehicle type)
- **New**: Ride cancellation policies and penalty calculation
- **Database**: PostgreSQL with TimescaleDB for time-series data

#### **Location Service** 
- Real-time geolocation tracking and route optimization
- **New**: Historical traffic pattern analysis
- **New**: Alternative route suggestions
- **New**: Geofencing with dynamic boundary adjustment
- **Database**: MongoDB with 2dsphere indexes + Redis for hot data

#### **Payment Service** 
- Cash payment processing and transaction management
- **New**: Digital wallet integration (future-ready)
- **New**: Escrow system for disputed transactions
- **New**: Tax calculation per jurisdiction
- **Database**: PostgreSQL with full ACID compliance

#### **Notification Service** 
- In-app notifications and status updates
- **New**: Multi-channel delivery (push, SMS, email)
- **New**: Notification preferences and quiet hours
- **New**: Delivery status tracking and retry logic
- **Database**: MongoDB for flexible schema + Redis queue

#### **New: Analytics Service**
- Real-time metrics collection and reporting
- **Features**: Driver performance analytics, ride pattern analysis
- **Database**: ClickHouse for OLAP + PostgreSQL for metadata

#### **New: Support Service**
- Customer support ticket management
- **Features**: Ride dispute resolution, refund processing
- **Integration**: Intercom/Zendesk API compatibility layer

### **2.2 Service Communication Patterns**

#### **Synchronous Communication (REST APIs)**
```typescript
// Enhanced API Gateway Configuration
interface APIGatewayConfig {
  rateLimiting: {
    rider: { requestsPerMinute: 60, burst: 10 },
    driver: { requestsPerMinute: 100, burst: 20 },
    admin: { requestsPerMinute: 1000, burst: 100 }
  };
  circuitBreaker: {
    failureThreshold: 5,
    resetTimeout: 30000,
    halfOpenMaxCalls: 3
  };
  timeout: 5000; // 5-second timeout for all services
  retryPolicy: {
    maxRetries: 3,
    backoffFactor: 2,
    initialDelay: 100
  };
}
```

#### **Asynchronous Communication (Event-Driven)**
```typescript
// Enhanced Event Schema
interface DomainEvent {
  eventId: string;
  aggregateId: string;
  aggregateType: 'ride' | 'user' | 'payment';
  eventType: string;
  payload: any;
  metadata: {
    timestamp: Date;
    service: string;
    correlationId: string;
    causationId?: string;
  };
  version: number;
}

// Core Event Types
const RIDE_EVENTS = {
  REQUESTED: 'ride.requested',
  MATCHED: 'ride.matched',
  DRIVER_ARRIVED: 'ride.driver_arrived',
  STARTED: 'ride.started',
  COMPLETED: 'ride.completed',
  CANCELLED: 'ride.cancelled',
  PAYMENT_PENDING: 'ride.payment_pending',
  PAYMENT_COMPLETED: 'ride.payment_completed'
};

const USER_EVENTS = {
  REGISTERED: 'user.registered',
  PROFILE_UPDATED: 'user.profile_updated',
  LOCATION_UPDATED: 'user.location_updated',
  STATUS_CHANGED: 'user.status_changed'
};
```

#### **Service Discovery & Configuration**
```yaml
# Enhanced service configuration (config/services.yaml)
services:
  user-service:
    host: ${USER_SERVICE_HOST:localhost}
    port: ${USER_SERVICE_PORT:3001}
    healthEndpoint: /health
    retryAttempts: 3
    timeoutMs: 5000
    
  ride-service:
    host: ${RIDE_SERVICE_HOST:localhost}
    port: ${RIDE_SERVICE_PORT:3002}
    healthEndpoint: /health
    retryAttempts: 3
    timeoutMs: 5000
    
  location-service:
    host: ${LOCATION_SERVICE_HOST:localhost}
    port: ${LOCATION_SERVICE_PORT:3003}
    healthEndpoint: /health
    retryAttempts: 5  # Higher for real-time service
    timeoutMs: 3000
    
# Environment-specific configurations
environments:
  development:
    logging:
      level: debug
      format: pretty
    features:
      enableMockData: true
      skipAuthentication: true
      
  production:
    logging:
      level: info
      format: json
    features:
      enableMockData: false
      skipAuthentication: false
```

### **2.3 Development Environment Enhancements**

#### **Local Development Setup**
```bash
# Enhanced development setup script
#!/bin/bash

# 1. Clone all microservices
git clone https://github.com/company/user-service
git clone https://github.com/company/ride-service
git clone https://github.com/company/location-service
git clone https://github.com/company/payment-service
git clone https://github.com/company/notification-service
git clone https://github.com/company/frontend

# 2. Install dependencies for each service
for service in */; do
  echo "Installing dependencies for $service"
  cd "$service" && npm ci && cd ..
done

# 3. Set up databases
docker-compose -f docker-compose.dev.yml up -d postgres mongo redis

# 4. Run database migrations
npm run db:migrate --prefix user-service
npm run db:migrate --prefix ride-service
# ... repeat for each service

# 5. Seed development data
npm run db:seed --prefix user-service
npm run db:seed --prefix ride-service

# 6. Start all services concurrently
concurrently \
  "npm run dev --prefix user-service" \
  "npm run dev --prefix ride-service" \
  "npm run dev --prefix location-service" \
  "npm run dev --prefix payment-service" \
  "npm run dev --prefix notification-service" \
  "npm run dev --prefix frontend"
```

#### **Enhanced .env Configuration**
```env
# Development Environment Variables
NODE_ENV=development
DEV_SKIP_AUTH=true
DEV_MOCK_EXTERNAL_APIS=true

# Database Connections
USER_DB_URL=postgresql://user:pass@localhost:5432/user_db
RIDE_DB_URL=postgresql://user:pass@localhost:5432/ride_db
LOCATION_DB_URL=mongodb://localhost:27017/location_db
PAYMENT_DB_URL=postgresql://user:pass@localhost:5432/payment_db

# Redis Cache
REDIS_URL=redis://localhost:6379

# External Services (Mocked in dev)
GOOGLE_MAPS_API_KEY=mock_key_development
FIREBASE_PROJECT_ID=mock_project_id
TWILIO_ACCOUNT_SID=mock_sid

# Service Ports
USER_SERVICE_PORT=3001
RIDE_SERVICE_PORT=3002
LOCATION_SERVICE_PORT=3003
PAYMENT_SERVICE_PORT=3004
NOTIFICATION_SERVICE_PORT=3005
FRONTEND_PORT=3000

# CORS Configuration
CORS_ORIGINS=http://localhost:3000,http://localhost:3001
```

---

## **3. ENHANCED BUSINESS MODEL & CORE VALUE PROPOSITION**

### **3.1 Expanded Revenue Streams**

#### **Commission Structure**
```typescript
interface CommissionConfig {
  baseCommission: 0.15; // 15%
  dynamicCommission: {
    peakHours: {
      multiplier: 1.5,
      hours: ['07:00-09:00', '17:00-19:00']
    };
    highDemandAreas: {
      multiplier: 1.3,
      areas: GeoFence[];
    };
    premiumVehicles: {
      multiplier: 1.2,
      vehicleTypes: ['premium', 'luxury', 'suv']
    };
  };
  minimumCommission: 0.10; // 10% minimum
  maximumCommission: 0.25; // 25% maximum
}

// Enhanced fare calculation with commission
function calculateFareWithCommission(
  baseFare: number,
  distanceFare: number,
  timeFare: number,
  commissionConfig: CommissionConfig
): { total: number; driverPayout: number; platformCommission: number } {
  const subtotal = baseFare + distanceFare + timeFare;
  const commissionRate = calculateDynamicCommission(commissionConfig);
  const commission = subtotal * commissionRate;
  const total = subtotal + commission;
  const driverPayout = subtotal - (subtotal * commissionRate);
  
  return {
    total: Math.round(total * 100) / 100,
    driverPayout: Math.round(driverPayout * 100) / 100,
    platformCommission: Math.round(commission * 100) / 100
  };
}
```

#### **Future Revenue Models**
```typescript
// Subscription Model (Phase 3+)
interface SubscriptionPlan {
  id: string;
  name: 'basic' | 'premium' | 'business';
  monthlyFee: number;
  features: {
    priorityMatching: boolean;
    zeroCancellationFee: boolean;
    multipleStops: boolean;
    rideSharing: boolean;
    premiumSupport: boolean;
  };
  commissionDiscount: number; // % discount on commission
}

// Advertising Revenue (Phase 4+)
interface AdPlacement {
  location: 'ride_request' | 'ride_complete' | 'driver_waiting';
  type: 'banner' | 'interstitial' | 'video';
  targeting: {
    userSegment: 'frequent_rider' | 'weekend_rider' | 'business_rider';
    locationBased: boolean;
    timeBased: boolean;
  };
  revenueModel: 'CPM' | 'CPC' | 'CPA';
}
```

### **3.2 Enhanced Business Capabilities**

#### **Advanced Ride Matching Algorithm**
```typescript
interface DriverScore {
  driverId: string;
  baseScore: number;
  factors: {
    proximity: number; // 0-1 based on distance
    rating: number; // 0-1 based on driver rating
    acceptanceRate: number; // 0-1 based on historical acceptance
    completionRate: number; // 0-1 based on ride completion
    vehicleSuitability: number; // 0-1 based on rider preferences
    earningsBalance: number; // 0-1 (higher for drivers needing payout)
  };
  weights: {
    proximity: 0.4,
    rating: 0.2,
    acceptanceRate: 0.15,
    completionRate: 0.15,
    vehicleSuitability: 0.05,
    earningsBalance: 0.05
  };
  finalScore: number;
}

function calculateDriverScores(
  riders: RiderRequest[],
  availableDrivers: Driver[],
  historicalData: HistoricalStats
): DriverScore[] {
  // Implement multi-criteria decision analysis
  return availableDrivers.map(driver => {
    const factors = calculateFactors(driver, riders[0], historicalData);
    const baseScore = Object.entries(factors).reduce(
      (score, [factor, value]) => score + value * driverScoreWeights[factor],
      0
    );
    
    return {
      driverId: driver.id,
      baseScore,
      factors,
      weights: driverScoreWeights,
      finalScore: baseScore * calculateTimeDecay(driver.waitTime)
    };
  }).sort((a, b) => b.finalScore - a.finalScore);
}
```

#### **Dynamic Geofencing System**
```typescript
interface GeoFence {
  id: string;
  name: string;
  boundary: Polygon; // GeoJSON polygon
  type: 'operational' | 'restricted' | 'premium';
  rules: {
    allowedVehicleTypes: string[];
    pricingMultiplier: number;
    minimumFare?: number;
    availabilityHours?: {
      start: string;
      end: string;
    }[];
  };
  metadata: {
    populationDensity: number;
    averageRidesPerDay: number;
    lastUpdated: Date;
  };
}

// Real-time geofence management
class GeoFenceManager {
  private fences: Map<string, GeoFence>;
  private spatialIndex: RBush; // For fast spatial queries
  
  async checkLocation(location: GeoPoint): Promise<GeoFence[]> {
    const point = [location.longitude, location.latitude];
    return this.spatialIndex.search({
      minX: point[0],
      minY: point[1],
      maxX: point[0],
      maxY: point[1]
    });
  }
  
  async updateFenceDynamically(
    fenceId: string,
    metrics: FenceMetrics
  ): Promise<void> {
    const fence = this.fences.get(fenceId);
    if (!fence) return;
    
    // Adjust fence rules based on real-time metrics
    if (metrics.demand > metrics.supply * 1.5) {
      fence.rules.pricingMultiplier *= 1.2;
    } else if (metrics.demand < metrics.supply * 0.8) {
      fence.rules.pricingMultiplier *= 0.9;
    }
    
    // Update spatial index
    this.spatialIndex.remove(fence);
    this.spatialIndex.insert(fence);
  }
}
```

---

## **4. ENHANCED DATA MODEL SPECIFICATION**

### **4.1 Expanded Domain Entities**

#### **Enhanced User Aggregate**
```typescript
interface EnhancedUser {
  id: string;
  role: 'rider' | 'driver' | 'admin' | 'support';
  personalInfo: {
    firstName: string;
    lastName: string;
    phone: string;
    email?: string;
    dateOfBirth?: Date;
    profilePicture?: string;
    verified: {
      phone: boolean;
      email: boolean;
      identity: boolean;
    };
  };
  preferences: {
    language: string;
    notificationPreferences: {
      push: boolean;
      sms: boolean;
      email: boolean;
      quietHours?: {
        start: string; // "22:00"
        end: string;   // "07:00"
      };
    };
    ridePreferences?: {
      favoriteVehicleType: 'standard' | 'premium' | 'luxury';
      musicPreference?: boolean;
      conversationPreference?: 'quiet' | 'chatty';
      accessibilityNeeds?: string[];
    };
  };
  security: {
    passwordHash?: string; // Hashed with bcrypt
    mfaEnabled: boolean;
    lastLogin?: Date;
    failedLoginAttempts: number;
    accountLockedUntil?: Date;
    devices: {
      deviceId: string;
      deviceType: string;
      lastUsed: Date;
      isTrusted: boolean;
    }[];
  };
  status: 'active' | 'inactive' | 'suspended' | 'pending_verification';
  stats: {
    totalRides: number;
    cancellationRate: number;
    averageRating: number;
    joinedDate: Date;
    lastRideDate?: Date;
  };
  metadata: {
    referralCode: string;
    referredBy?: string;
    marketingConsent: boolean;
    termsAccepted: Date;
  };
  createdAt: Date;
  updatedAt: Date;
  version: number; // For optimistic concurrency
}

interface EnhancedDriverProfile {
  userId: string;
  professionalInfo: {
    licenseNumber: string;
    licenseExpiry: Date;
    insuranceProvider: string;
    insuranceExpiry: Date;
    backgroundCheckStatus: 'pending' | 'approved' | 'rejected';
    backgroundCheckDate?: Date;
  };
  vehicleInfo: {
    make: string;
    model: string;
    year: number;
    color: string;
    licensePlate: string;
    vehicleType: 'standard' | 'premium' | 'luxury' | 'suv';
    capacity: number;
    features: string[]; // ['wifi', 'water', 'phone_charger']
    registrationExpiry: Date;
    inspectionDate: Date;
    photos: string[]; // URLs to vehicle photos
  };
  availability: {
    status: 'online' | 'offline' | 'busy' | 'break';
    schedule?: {
      [day: string]: { start: string; end: string; }[];
    };
    autoAccept: boolean;
    maximumDistance: number; // Maximum distance to accept rides
    preferredAreas: GeoFence[];
  };
  location: {
    current: GeoPoint;
    lastUpdated: Date;
    heading?: number; // In degrees
    speed?: number; // In km/h
  };
  ratings: {
    average: number;
    count: number;
    breakdown: {
      1: number;
      2: number;
      3: number;
      4: number;
      5: number;
    };
    lastRated: Date;
  };
  earnings: {
    totalEarned: number;
    availableBalance: number;
    pendingBalance: number;
    lastPayoutDate?: Date;
    nextPayoutDate?: Date;
    lifetimeStats: {
      ridesCompleted: number;
      hoursOnline: number;
      kilometersDriven: number;
    };
  };
  documents: {
    id: string;
    type: 'license' | 'insurance' | 'registration' | 'inspection';
    url: string;
    verified: boolean;
    expiryDate?: Date;
    uploadedAt: Date;
  }[];
  performance: {
    acceptanceRate: number;
    cancellationRate: number;
    averageResponseTime: number; // Seconds
    onTimePercentage: number;
  };
  createdAt: Date;
  updatedAt: Date;
}
```

#### **Enhanced Ride Aggregate**
```typescript
interface EnhancedRide {
  id: string;
  riderId: string;
  driverId?: string;
  
  // Enhanced location tracking
  locations: {
    requested: GeoPointWithAddress;
    pickup: GeoPointWithAddress;
    dropoff: GeoPointWithAddress;
    actualPickup?: GeoPointWithTimestamp;
    actualDropoff?: GeoPointWithTimestamp;
    waypoints?: GeoPointWithAddress[]; // For multi-stop rides
    trackingPoints: { point: GeoPoint; timestamp: Date; }[];
  };
  
  // Enhanced status tracking with state machine
  status: {
    current: RideStatus;
    previous: RideStatus[];
    transitions: {
      from: RideStatus;
      to: RideStatus;
      timestamp: Date;
      triggeredBy: 'system' | 'rider' | 'driver';
    }[];
  };
  
  // Enhanced fare calculation
  fare: {
    breakdown: {
      baseFare: number;
      distanceFare: number;
      timeFare: number;
      surgeMultiplier: number;
      serviceFee: number;
      tolls?: number;
      tips?: number;
      discount?: {
        amount: number;
        code?: string;
        type: 'promo' | 'loyalty' | 'subscription';
      };
    };
    subtotal: number;
    total: number;
    currency: string;
    estimatedFare?: number; // For comparison
    actualFare?: number; // Final calculated fare
  };
  
  // Enhanced distance and time tracking
  metrics: {
    estimated: {
      distance: number; // Kilometers
      duration: number; // Minutes
      polyline?: string; // Encoded route
    };
    actual: {
      distance?: number;
      duration?: number;
      pickupWaitTime?: number; // Minutes rider waited
      detourPercentage?: number; // % deviation from estimate
    };
  };
  
  // Enhanced payment tracking
  payment: {
    method: 'cash' | 'wallet' | 'card';
    status: 'pending' | 'authorized' | 'completed' | 'refunded' | 'disputed';
    transactionId?: string;
    cashHandled?: boolean;
    driverReceivedCash?: boolean;
    receipt: {
      id: string;
      url?: string;
      emailed: boolean;
      downloaded: boolean;
    };
  };
  
  // Enhanced user information (denormalized for performance)
  userInfo: {
    rider: {
      name: string;
      phone: string;
      rating?: number;
    };
    driver?: {
      name: string;
      phone: string;
      rating?: number;
      vehicle: {
        make: string;
        model: string;
        color: string;
        licensePlate: string;
      };
    };
  };
  
  // Enhanced metadata
  metadata: {
    requestSource: 'mobile' | 'web' | 'partner_api';
    appVersion: string;
    deviceInfo?: {
      platform: 'ios' | 'android' | 'web';
      osVersion: string;
      deviceModel?: string;
    };
    tags: string[]; // ['airport', 'business', 'late_night']
    notes?: string; // Rider notes for driver
    feedback?: {
      rider?: RideFeedback;
      driver?: RideFeedback;
    };
  };
  
  // Enhanced timestamps
  timestamps: {
    requestedAt: Date;
    matchedAt?: Date;
    acceptedAt?: Date;
    arrivalAt?: Date;
    startedAt?: Date;
    completedAt?: Date;
    cancelledAt?: Date;
    ratedAt?: Date;
  };
  
  // Cancellation tracking
  cancellation?: {
    cancelledBy: 'rider' | 'driver' | 'system';
    reason: string;
    fee?: number;
    penaltyApplied: boolean;
    timestamp: Date;
  };
  
  // Safety features
  safety: {
    emergencyContactNotified: boolean;
    rideSharingEnabled: boolean;
    shareTripEnabled: boolean;
    safetyCheckCompleted: boolean;
  };
  
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

interface GeoPointWithAddress extends GeoPoint {
  address: string;
  placeId?: string;
  formattedAddress?: string;
}

interface RideFeedback {
  rating: number;
  comments?: string;
  tags?: string[]; // ['friendly', 'safe_driver', 'clean_car']
  submittedAt: Date;
}
```

#### **Enhanced Payment Models**
```typescript
interface EnhancedTransaction {
  id: string;
  rideId: string;
  
  // Amount details
  amounts: {
    subtotal: number;
    commission: number;
    tax: number;
    tips: number;
    platformFee: number;
    discount: number;
    total: number;
    currency: string;
  };
  
  // Participant details
  participants: {
    riderId: string;
    driverId: string;
    platformAccountId: string;
  };
  
  // Enhanced payment method
  paymentMethod: {
    type: 'cash' | 'digital_wallet' | 'credit_card' | 'debit_card';
    details?: {
      // For digital payments
      processor: 'stripe' | 'paypal' | 'razorpay';
      transactionId: string;
      lastFour?: string; // For cards
      walletId?: string;
    };
    // For cash payments
    cashDetails?: {
      amountProvided: number;
      changeGiven: number;
      verifiedByDriver: boolean;
      receiptPhoto?: string; // URL to photo of cash receipt
    };
  };
  
  // Enhanced status tracking
  status: {
    current: TransactionStatus;
    history: {
      status: TransactionStatus;
      timestamp: Date;
      reason?: string;
    }[];
    nextActions: string[]; // ['awaiting_cash', 'confirm_receipt']
  };
  
  // Payout tracking
  payout: {
    driverAmount: number;
    driverPayoutId?: string;
    driverPayoutStatus: 'pending' | 'processing' | 'completed' | 'failed';
    driverPayoutMethod: 'bank_transfer' | 'cash_pickup' | 'digital_wallet';
    platformRevenue: number;
    taxWithheld: number;
  };
  
  // Dispute handling
  dispute?: {
    raisedBy: 'rider' | 'driver';
    reason: string;
    status: 'open' | 'under_review' | 'resolved' | 'escalated';
    resolution?: {
      outcome: 'refund_full' | 'refund_partial' | 'chargeback' | 'no_action';
      amount: number;
      resolvedBy: string; // admin id
      resolvedAt: Date;
      notes: string;
    };
    evidence: {
      photos?: string[];
      comments?: string;
      supportTickets?: string[];
    };
  };
  
  // Enhanced audit trail
  audit: {
    createdBy: string; // user id
    createdAt: Date;
    updatedBy: string;
    updatedAt: Date;
    ipAddress?: string;
    userAgent?: string;
  };
  
  // Receipt generation
  receipt: {
    number: string; // Format: RCT-YYYYMMDD-00001
    generatedAt: Date;
    sentVia: ('email' | 'sms' | 'push')[];
    downloadCount: number;
    lastDownloadedAt?: Date;
  };
  
  metadata: {
    invoiceNumber?: string;
    taxInvoiceUrl?: string;
    accountingPeriod: string; // "2024-01" for January 2024
    costCenter?: string;
  };
}
```

### **4.2 Enhanced Database Strategy**

#### **PostgreSQL Schema Enhancements**
```sql
-- Enhanced User Table with partitioning
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone VARCHAR(20) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE,
    role VARCHAR(20) NOT NULL CHECK (role IN ('rider', 'driver', 'admin', 'support')),
    status VARCHAR(20) NOT NULL DEFAULT 'pending_verification',
    
    -- JSONB for flexible schema
    personal_info JSONB NOT NULL,
    preferences JSONB DEFAULT '{}',
    security_info JSONB DEFAULT '{}',
    stats JSONB DEFAULT '{}',
    metadata JSONB DEFAULT '{}',
    
    -- Indexed columns
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_active_at TIMESTAMPTZ,
    
    -- Full text search
    search_vector TSVECTOR GENERATED ALWAYS AS (
        to_tsvector('english', 
            COALESCE(personal_info->>'firstName', '') || ' ' ||
            COALESCE(personal_info->>'lastName', '') || ' ' ||
            COALESCE(phone, '') || ' ' ||
            COALESCE(email, '')
        )
    ) STORED
) PARTITION BY RANGE (created_at);

-- Create monthly partitions
CREATE TABLE users_2024_01 PARTITION OF users
    FOR VALUES FROM ('2024-01-01') TO ('2024-02-01');

-- Enhanced indexes
CREATE INDEX idx_users_phone ON users(phone);
CREATE INDEX idx_users_email ON users(email) WHERE email IS NOT NULL;
CREATE INDEX idx_users_status ON users(status);
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_users_created_at ON users(created_at);
CREATE INDEX idx_users_search ON users USING GIN(search_vector);

-- Row Level Security (RLS)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;

CREATE POLICY user_policy ON users
    USING (
        -- Users can see their own records
        id = current_user_id() OR
        -- Admins can see all records
        current_user_role() = 'admin' OR
        -- Support can see non-admin users
        (current_user_role() = 'support' AND role != 'admin')
    );
```

#### **MongoDB Schema for Location Service**
```javascript
// Enhanced location schema with TTL index
db.createCollection("locations", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["userId", "location", "timestamp", "sessionId"],
      properties: {
        userId: { bsonType: "string" },
        location: {
          bsonType: "object",
          required: ["type", "coordinates"],
          properties: {
            type: { enum: ["Point"] },
            coordinates: {
              bsonType: "array",
              minItems: 2,
              maxItems: 2,
              items: { bsonType: "double" }
            }
          }
        },
        accuracy: { bsonType: "double" },
        heading: { bsonType: "double" },
        speed: { bsonType: "double" },
        altitude: { bsonType: "double" },
        timestamp: { bsonType: "date" },
        sessionId: { bsonType: "string" },
        metadata: {
          bsonType: "object",
          properties: {
            batteryLevel: { bsonType: "double" },
            networkType: { bsonType: "string" },
            appState: { bsonType: "string" }
          }
        }
      }
    }
  }
});

// 2dsphere index for geospatial queries
db.locations.createIndex({ location: "2dsphere" });

// TTL index for automatic data cleanup (30 days)
db.locations.createIndex({ timestamp: 1 }, { expireAfterSeconds: 2592000 });

// Compound index for user location history
db.locations.createIndex({ userId: 1, timestamp: -1 });

// Index for session-based queries
db.locations.createIndex({ sessionId: 1, timestamp: 1 });
```

#### **Redis Data Structures**
```typescript
// Enhanced Redis configuration for different data types
interface RedisConfig {
  // For real-time driver locations
  driverLocations: {
    keyPrefix: 'driver:location:',
    ttl: 30, // 30 seconds TTL
    dataType: 'GEO'
  };
  
  // For active ride sessions
  activeRides: {
    keyPrefix: 'ride:active:',
    ttl: 3600, // 1 hour
    dataType: 'HASH'
  };
  
  // For rate limiting
  rateLimits: {
    keyPrefix: 'rate:',
    ttl: 60, // 1 minute
    dataType: 'STRING'
  };
  
  // For session management
  sessions: {
    keyPrefix: 'session:',
    ttl: 86400, // 24 hours
    dataType: 'HASH'
  };
  
  // For real-time notifications
  notifications: {
    keyPrefix: 'notif:',
    ttl: 604800, // 7 days
    dataType: 'STREAM'
  };
}

// Example Redis operations
class RedisManager {
  async updateDriverLocation(driverId: string, location: GeoPoint): Promise<void> {
    const key = `driver:location:${driverId}`;
    await redis.geoadd(
      'driver:locations',
      location.longitude,
      location.latitude,
      driverId
    );
    await redis.expire(key, 30);
  }
  
  async getNearbyDrivers(location: GeoPoint, radiusKm: number): Promise<string[]> {
    return redis.georadius(
      'driver:locations',
      location.longitude,
      location.latitude,
      radiusKm,
      'km',
      'WITHDIST',
      'ASC',
      'COUNT', 10
    );
  }
}
```

---

## **5. EXPANDED FUNCTIONAL REQUIREMENTS**

### **5.1 Enhanced User Management**

#### **Comprehensive User Registration Flow**
```typescript
interface RegistrationFlow {
  steps: {
    1: {
      name: 'Phone Verification',
      requirements: ['phone_number'],
      validations: [
        { field: 'phone', type: 'format', pattern: /^\+?[1-9]\d{1,14}$/ },
        { field: 'phone', type: 'unique', collection: 'users' }
      ]
    },
    2: {
      name: 'Basic Information',
      requirements: ['first_name', 'last_name', 'date_of_birth'],
      validations: [
        { field: 'date_of_birth', type: 'age', min: 18 }
      ]
    },
    3: {
      name: 'Email Verification',
      requirements: ['email'],
      optional: true,
      validations: [
        { field: 'email', type: 'format', pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/ },
        { field: 'email', type: 'unique', collection: 'users' }
      ]
    },
    4: {
      name: 'Profile Completion',
      requirements: ['profile_picture'],
      optional: true
    }
  };
  
  driverSpecificSteps: {
    1: {
      name: 'License Verification',
      requirements: ['license_number', 'license_photo_front', 'license_photo_back'],
      validations: [
        { field: 'license_number', type: 'format', pattern: /^[A-Z0-9]{8,15}$/ },
        { field: 'license_photo_front', type: 'file', maxSize: '5MB', allowedTypes: ['image/jpeg', 'image/png'] }
      ]
    },
    2: {
      name: 'Vehicle Registration',
      requirements: ['vehicle_make', 'vehicle_model', 'vehicle_year', 'license_plate', 'registration_document'],
      validations: [
        { field: 'license_plate', type: 'format', pattern: /^[A-Z0-9\s-]{5,10}$/ },
        { field: 'vehicle_year', type: 'range', min: 2005, max: new Date().getFullYear() }
      ]
    },
    3: {
      name: 'Background Check',
      requirements: ['consent_form'],
      automated: true,
      externalService: 'background_check_provider'
    }
  };
}
```

#### **Advanced Authentication System**
```typescript
// JWT Token structure
interface AuthToken {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  issuedAt: number;
  
  // Embedded claims
  payload: {
    sub: string; // user id
    role: string;
    permissions: string[];
    deviceId: string;
    sessionId: string;
    iat: number;
    exp: number;
    jti: string; // JWT ID for revocation tracking
  };
}

// Multi-factor authentication
interface MFAConfig {
  enabled: boolean;
  methods: {
    sms: boolean;
    authenticator: boolean;
    email: boolean;
    backupCodes: boolean;
  };
  rules: {
    requireOnNewDevice: boolean;
    requireOnSuspiciousActivity: boolean;
    requireForHighValueActions: boolean;
  };
}

// Session management
interface UserSession {
  sessionId: string;
  userId: string;
  device: {
    id: string;
    type: 'mobile' | 'web' | 'tablet';
    os: string;
    browser?: string;
    ipAddress: string;
    userAgent: string;
    location?: GeoPoint;
  };
  status: 'active' | 'expired' | 'revoked';
  tokens: {
    accessToken: string;
    refreshToken: string;
    lastRefreshed: Date;
  };
  activity: {
    lastActive: Date;
    totalRequests: number;
    endpointsAccessed: string[];
  };
  security: {
    mfaVerified: boolean;
    trustedDevice: boolean;
    riskScore: number;
  };
  createdAt: Date;
  expiresAt: Date;
}
```

### **5.2 Enhanced Ride Management**

#### **Complete Ride Lifecycle**
```typescript
// State machine for ride lifecycle
class RideStateMachine {
  private states = {
    REQUESTED: {
      transitions: ['MATCHED', 'CANCELLED', 'EXPIRED'],
      actions: ['notify_nearby_drivers', 'calculate_fare_estimate']
    },
    MATCHED: {
      transitions: ['DRIVER_ARRIVED', 'CANCELLED'],
      actions: ['notify_rider', 'start_eta_timer', 'share_driver_details']
    },
    DRIVER_ARRIVED: {
      transitions: ['IN_PROGRESS', 'CANCELLED'],
      actions: ['notify_rider', 'start_wait_timer']
    },
    IN_PROGRESS: {
      transitions: ['COMPLETED', 'CANCELLED'],
      actions: ['start_tracking', 'update_eta', 'enable_safety_features']
    },
    COMPLETED: {
      transitions: ['PAYMENT_PENDING', 'RATED'],
      actions: ['calculate_final_fare', 'generate_receipt', 'request_rating']
    },
    CANCELLED: {
      transitions: [],
      actions: ['apply_cancellation_fee', 'notify_parties', 'update_ratings']
    },
    PAYMENT_PENDING: {
      transitions: ['PAYMENT_COMPLETED', 'PAYMENT_FAILED'],
      actions: ['process_payment', 'schedule_payout']
    },
    RATED: {
      transitions: [],
      actions: ['update_user_ratings', 'calculate_commission']
    }
  };
  
  async transition(rideId: string, newState: string, triggeredBy: string): Promise<void> {
    const ride = await this.getRide(rideId);
    const currentState = ride.status.current;
    
    if (!this.canTransition(currentState, newState)) {
      throw new Error(`Invalid transition from ${currentState} to ${newState}`);
    }
    
    // Execute pre-transition actions
    await this.executePreActions(currentState, newState, ride);
    
    // Update ride state
    await this.updateRideState(rideId, newState, triggeredBy);
    
    // Execute post-transition actions
    await this.executePostActions(newState, ride);
    
    // Emit state change event
    await this.emitEvent({
      type: `ride.${newState.toLowerCase()}`,
      payload: { rideId, previousState: currentState, newState }
    });
  }
}
```

#### **Advanced Matching Algorithm**
```typescript
interface MatchingEngine {
  // Multi-criteria matching with configurable weights
  async findBestDriver(rideRequest: RideRequest): Promise<DriverMatch | null> {
    const availableDrivers = await this.getAvailableDrivers(rideRequest.pickupLocation);
    
    if (availableDrivers.length === 0) {
      return null;
    }
    
    // Calculate scores for each driver
    const scoredDrivers = await Promise.all(
      availableDrivers.map(async driver => {
        const score = await this.calculateDriverScore(driver, rideRequest);
        return { driver, score };
      })
    );
    
    // Filter and sort
    const eligibleDrivers = scoredDrivers
      .filter(({ score }) => score.total >= this.config.minimumScore)
      .sort((a, b) => b.score.total - a.score.total);
    
    if (eligibleDrivers.length === 0) {
      return null;
    }
    
    // Apply matching strategy
    const selectedDriver = this.applyMatchingStrategy(eligibleDrivers);
    
    return {
      driver: selectedDriver.driver,
      score: selectedDriver.score,
      eta: await this.calculateETA(selectedDriver.driver, rideRequest.pickupLocation),
      fareEstimate: await this.calculateFareEstimate(rideRequest)
    };
  }
  
  private async calculateDriverScore(driver: Driver, rideRequest: RideRequest): Promise<DriverScore> {
    const factors = {
      proximity: await this.calculateProximityScore(driver.location, rideRequest.pickupLocation),
      rating: this.calculateRatingScore(driver.rating),
      acceptanceRate: this.calculateAcceptanceScore(driver.acceptanceRate),
      completionRate: this.calculateCompletionScore(driver.completionRate),
      vehicleMatch: this.calculateVehicleScore(driver.vehicleType, rideRequest.preferences?.vehicleType),
      earningsNeeds: this.calculateEarningsScore(driver.earnings.availableBalance),
      loyalty: this.calculateLoyaltyScore(driver.stats.totalRides, driver.joinedDate)
    };
    
    const weights = this.config.matchingWeights;
    const totalScore = Object.entries(factors).reduce(
      (sum, [factor, value]) => sum + value * weights[factor],
      0
    );
    
    return { factors, weights, total: totalScore };
  }
}
```

#### **Real-time Location Tracking**
```typescript
// WebSocket connection management for real-time updates
class LocationWebSocketServer {
  private connections: Map<string, WebSocket> = new Map();
  private driverLocations: Map<string, GeoPoint> = new Map();
  private rideSubscriptions: Map<string, Set<string>> = new Map(); // rideId -> [connectionIds]
  
  handleConnection(connectionId: string, ws: WebSocket, userId: string): void {
    this.connections.set(connectionId, ws);
    
    ws.on('message', (data) => {
      const message = JSON.parse(data.toString());
      this.handleMessage(connectionId, message);
    });
    
    ws.on('close', () => {
      this.handleDisconnection(connectionId);
    });
    
    // Send initial state
    this.sendInitialState(connectionId, userId);
  }
  
  private async handleMessage(connectionId: string, message: WebSocketMessage): Promise<void> {
    switch (message.type) {
      case 'location_update':
        await this.handleLocationUpdate(connectionId, message.payload);
        break;
      case 'subscribe_ride':
        await this.handleRideSubscription(connectionId, message.payload.rideId);
        break;
      case 'unsubscribe_ride':
        await this.handleRideUnsubscription(connectionId, message.payload.rideId);
        break;
      case 'ping':
        this.send(connectionId, { type: 'pong', timestamp: Date.now() });
        break;
    }
  }
  
  private async handleLocationUpdate(connectionId: string, location: GeoPoint): Promise<void> {
    const userId = this.getUserIdFromConnection(connectionId);
    this.driverLocations.set(userId, location);
    
    // Update Redis cache
    await redis.geoadd(
      'driver:locations',
      location.longitude,
      location.latitude,
      userId
    );
    
    // Notify subscribed clients (e.g., riders tracking their driver)
    const subscribedRides = this.getSubscribedRidesForUser(userId);
    for (const rideId of subscribedRides) {
      this.broadcastToRideSubscribers(rideId, {
        type: 'driver_location_update',
        payload: { driverId: userId, location, timestamp: Date.now() }
      });
    }
  }
  
  private broadcastToRideSubscribers(rideId: string, message: any): void {
    const subscribers = this.rideSubscriptions.get(rideId) || new Set();
    for (const connectionId of subscribers) {
      this.send(connectionId, message);
    }
  }
}
```

### **5.3 Enhanced Payment Processing**

#### **Cash Payment Workflow**
```typescript
class CashPaymentProcessor {
  async initiateCashPayment(rideId: string): Promise<CashPaymentSession> {
    const ride = await this.validateRideForCashPayment(rideId);
    
    const session: CashPaymentSession = {
      id: generateId(),
      rideId,
      amount: ride.fare.total,
      currency: ride.fare.currency,
      status: 'pending',
      steps: {
        1: { name: 'driver_confirm_amount', completed: false },
        2: { name: 'rider_provide_cash', completed: false },
        3: { name: 'driver_confirm_receipt', completed: false },
        4: { name: 'generate_digital_receipt', completed: false }
      },
      timestamps: {
        created: new Date(),
        driverConfirmedAmount: null,
        cashProvided: null,
        cashConfirmed: null,
        completed: null
      },
      security: {
        verificationCode: this.generateVerificationCode(),
        requiresPhoto: ride.fare.total > 50, // Require photo for large amounts
        maxRetries: 3
      }
    };
    
    await this.savePaymentSession(session);
    await this.notifyParties(session);
    
    return session;
  }
  
  async driverConfirmAmount(sessionId: string, driverId: string, confirmedAmount: number): Promise<void> {
    const session = await this.getPaymentSession(sessionId);
    
    if (session.amount !== confirmedAmount) {
      throw new Error('Amount mismatch');
    }
    
    session.steps[1].completed = true;
    session.timestamps.driverConfirmedAmount = new Date();
    session.confirmedByDriver = driverId;
    
    await this.updatePaymentSession(session);
    await this.notifyRider(session.rideId, 'driver_confirmed_amount');
  }
  
  async riderProvideCash(sessionId: string, riderId: string, amountProvided: number): Promise<void> {
    const session = await this.getPaymentSession(sessionId);
    
    if (amountProvided < session.amount) {
      throw new Error('Insufficient cash provided');
    }
    
    session.steps[2].completed = true;
    session.timestamps.cashProvided = new Date();
    session.cashDetails = {
      amountProvided,
      changeDue: amountProvided - session.amount,
      providedBy: riderId
    };
    
    await this.updatePaymentSession(session);
    await this.notifyDriver(session.rideId, 'cash_provided', {
      amountProvided,
      changeDue: amountProvided - session.amount
    });
  }
  
  async driverConfirmReceipt(
    sessionId: string,
    driverId: string,
    options: { photoUrl?: string; verificationCode?: string }
  ): Promise<void> {
    const session = await this.getPaymentSession(sessionId);
    
    // Verify the driver is the one who confirmed amount
    if (session.confirmedByDriver !== driverId) {
      throw new Error('Unauthorized confirmation');
    }
    
    // Verify verification code if provided
    if (options.verificationCode && options.verificationCode !== session.security.verificationCode) {
      throw new Error('Invalid verification code');
    }
    
    session.steps[3].completed = true;
    session.timestamps.cashConfirmed = new Date();
    session.status = 'completed';
    
    if (options.photoUrl) {
      session.receiptPhoto = options.photoUrl;
    }
    
    await this.updatePaymentSession(session);
    await this.completePayment(session);
  }
  
  private async completePayment(session: CashPaymentSession): Promise<void> {
    // Update ride payment status
    await this.rideService.updatePaymentStatus(session.rideId, 'paid');
    
    // Record transaction
    const transaction = await this.createTransaction(session);
    
    // Schedule driver payout
    await this.scheduleDriverPayout(transaction);
    
    // Generate digital receipt
    const receipt = await this.generateReceipt(session, transaction);
    
    // Notify both parties
    await this.notifyPaymentCompletion(session, receipt);
    
    // Update session
    session.steps[4].completed = true;
    session.timestamps.completed = new Date();
    session.receiptId = receipt.id;
    await this.updatePaymentSession(session);
  }
}
```

#### **Digital Wallet Integration (Future-Ready)**
```typescript
interface WalletSystem {
  // Wallet structure
  interface UserWallet {
    userId: string;
    balance: number;
    currency: string;
    status: 'active' | 'frozen' | 'closed';
    transactions: WalletTransaction[];
    security: {
      pinHash?: string;
      mfaEnabled: boolean;
      dailyLimit: number;
      transactionLimit: number;
    };
  }
  
  // Transaction types
  type WalletTransaction = {
    id: string;
    type: 'deposit' | 'withdrawal' | 'payment' | 'refund' | 'cashback';
    amount: number;
    currency: string;
    status: 'pending' | 'completed' | 'failed' | 'reversed';
    metadata: {
      rideId?: string;
      referenceId?: string;
      description: string;
    };
    timestamps: {
      created: Date;
      completed?: Date;
    };
  };
  
  // Payment flow with wallet
  async processWalletPayment(rideId: string): Promise<PaymentResult> {
    const ride = await this.getRide(rideId);
    const riderWallet = await this.getWallet(ride.riderId);
    
    // Validate wallet
    await this.validateWalletForPayment(riderWallet, ride.fare.total);
    
    // Create pending transaction
    const transaction = await this.createPendingTransaction(
      riderWallet.userId,
      'payment',
      -ride.fare.total, // Negative for payment
      { rideId, description: `Ride payment for ${rideId}` }
    );
    
    try {
      // Deduct from rider's wallet
      await this.deductFromWallet(riderWallet, ride.fare.total);
      
      // Add to driver's wallet (pending until ride completion)
      const driverWallet = await this.getWallet(ride.driverId!);
      await this.addToWallet(driverWallet, ride.fare.driverPayout, 'pending_payment', { rideId });
      
      // Add platform commission to platform wallet
      await this.addToPlatformWallet(ride.fare.platformCommission, rideId);
      
      // Update transaction status
      await this.completeTransaction(transaction.id);
      
      return {
        success: true,
        transactionId: transaction.id,
        newBalance: riderWallet.balance
      };
    } catch (error) {
      // Rollback on error
      await this.reverseTransaction(transaction.id, error.message);
      throw error;
    }
  }
}
```

### **5.4 Enhanced Real-Time Features**

#### **Real-Time Notifications System**
```typescript
class NotificationManager {
  private channels = {
    push: new PushNotificationService(),
    sms: new SMSService(),
    email: new EmailService(),
    inApp: new InAppNotificationService()
  };
  
  async sendRideNotification(rideId: string, type: NotificationType, options: NotificationOptions): Promise<void> {
    const ride = await this.getRide(rideId);
    const preferences = await this.getUserPreferences(ride.riderId);
    
    // Determine notification content based on type
    const content = this.createNotificationContent(type, ride, options);
    
    // Send via preferred channels
    const promises = [];
    
    if (preferences.push && this.shouldSendPush(type)) {
      promises.push(
        this.channels.push.send({
          to: ride.riderId,
          title: content.title,
          body: content.body,
          data: { rideId, type },
          priority: this.getPriority(type)
        })
      );
    }
    
    if (preferences.sms && this.shouldSendSMS(type)) {
      promises.push(
        this.channels.sms.send({
          to: ride.userInfo.rider.phone,
          message: content.smsMessage || content.body
        })
      );
    }
    
    // Always send in-app notification
    promises.push(
      this.channels.inApp.send({
        userId: ride.riderId,
        type,
        title: content.title,
        message: content.body,
        data: { rideId },
        expiresAt: this.getExpiryTime(type)
      })
    );
    
    await Promise.all(promises);
    
    // Log notification
    await this.logNotification({
      rideId,
      userId: ride.riderId,
      type,
      channels: Object.keys(preferences).filter(ch => preferences[ch]),
      sentAt: new Date()
    });
  }
  
  private createNotificationContent(type: NotificationType, ride: Ride, options: any): NotificationContent {
    const templates = {
      ride_matched: {
        title: 'Driver Assigned!',
        body: `${ride.userInfo.driver?.name} is on the way in a ${ride.userInfo.driver?.vehicle.color} ${ride.userInfo.driver?.vehicle.make}. ETA: ${options.eta} minutes`,
        smsMessage: `Your ride has been matched. Driver: ${ride.userInfo.driver?.name}, Vehicle: ${ride.userInfo.driver?.vehicle.make} ${ride.userInfo.driver?.vehicle.model}, License: ${ride.userInfo.driver?.vehicle.licensePlate}`
      },
      driver_arrived: {
        title: 'Your driver has arrived!',
        body: `${ride.userInfo.driver?.name} is waiting at the pickup location`,
        smsMessage: 'Your driver has arrived at the pickup location'
      },
      ride_started: {
        title: 'Ride Started',
        body: `Your ride to ${ride.locations.dropoff.address} has started`,
        smsMessage: `Your ride to ${this.shortenAddress(ride.locations.dropoff.address)} has started`
      },
      ride_completed: {
        title: 'Ride Completed',
        body: `Your ride has been completed. Total fare: ${ride.fare.currency} ${ride.fare.total}`,
        smsMessage: `Ride completed. Fare: ${ride.fare.currency} ${ride.fare.total}. Please rate your driver.`
      },
      payment_required: {
        title: 'Payment Required',
        body: `Please pay ${ride.fare.currency} ${ride.fare.total} to your driver`,
        smsMessage: `Payment required: ${ride.fare.currency} ${ride.fare.total}. Please pay your driver.`
      }
    };
    
    return templates[type] || { title: 'Notification', body: 'You have a new notification' };
  }
}
```

#### **Real-Time Chat System**
```typescript
class RideChatSystem {
  private connections: Map<string, WebSocket> = new Map();
  private rideChats: Map<string, ChatSession> = new Map();
  
  async initializeChat(rideId: string, riderId: string, driverId: string): Promise<ChatSession> {
    const session: ChatSession = {
      rideId,
      participants: {
        rider: riderId,
        driver: driverId
      },
      messages: [],
      status: 'active',
      settings: {
        translationEnabled: false,
        profanityFilter: true,
        readReceipts: true
      },
      createdAt: new Date()
    };
    
    this.rideChats.set(rideId, session);
    
    // Notify participants
    await this.notifyChatReady(rideId, riderId, driverId);
    
    return session;
  }
  
  async sendMessage(rideId: string, senderId: string, content: string, type: MessageType = 'text'): Promise<Message> {
    const session = this.rideChats.get(rideId);
    if (!session) {
      throw new Error('Chat session not found');
    }
    
    // Validate sender is a participant
    if (![session.participants.rider, session.participants.driver].includes(senderId)) {
      throw new Error('Unauthorized sender');
    }
    
    // Apply content filters
    const filteredContent = this.applyFilters(content, session.settings);
    
    const message: Message = {
      id: generateId(),
      senderId,
      content: filteredContent,
      type,
      timestamp: new Date(),
      status: 'sent',
      metadata: {
        translated: false,
        originalContent: type === 'text' ? content : undefined
      }
    };
    
    // Add to session
    session.messages.push(message);
    
    // Notify recipient
    const recipientId = senderId === session.participants.rider 
      ? session.participants.driver 
      : session.participants.rider;
    
    await this.deliverMessage(rideId, message, recipientId);
    
    return message;
  }
  
  private async deliverMessage(rideId: string, message: Message, recipientId: string): Promise<void> {
    // Check if recipient is online
    const connection = this.getConnection(recipientId);
    
    if (connection) {
      // Deliver via WebSocket
      connection.send(JSON.stringify({
        type: 'chat_message',
        payload: {
          rideId,
          message,
          timestamp: new Date()
        }
      }));
      
      message.status = 'delivered';
    } else {
      // Fallback to push notification
      await this.notificationService.send({
        userId: recipientId,
        type: 'chat_message',
        title: 'New Message',
        body: message.type === 'text' ? message.content : 'You have a new message',
        data: { rideId, messageId: message.id }
      });
      
      message.status = 'pending_push';
    }
    
    // Update message status
    await this.updateMessageStatus(rideId, message.id, message.status);
  }
  
  async getChatHistory(rideId: string, userId: string, limit: number = 50): Promise<Message[]> {
    const session = this.rideChats.get(rideId);
    if (!session) {
      throw new Error('Chat session not found');
    }
    
    // Verify user has access
    if (![session.participants.rider, session.participants.driver].includes(userId)) {
      throw new Error('Unauthorized access');
    }
    
    // Return last N messages
    return session.messages.slice(-limit);
  }
}
```

---

## **6. ENHANCED USER INTERFACE SPECIFICATIONS**

### **6.1 Advanced Neomorphic UI Design System**

#### **Enhanced Design Tokens**
```typescript
// Complete design system configuration
interface DesignSystem {
  // Color palette with semantic naming
  colors: {
    // Base colors
    background: {
      primary: '#1a1a1a',
      secondary: '#2d2d2d',
      tertiary: '#3a3a3a',
      elevated: '#4a4a4a'
    };
    
    // Text colors
    text: {
      primary: '#ffffff',
      secondary: '#b3b3b3',
      tertiary: '#808080',
      disabled: '#666666',
      inverse: '#000000'
    };
    
    // Brand colors with gradients
    brand: {
      primary: '#6366f1',
      secondary: '#8b5cf6',
      accent: '#ec4899',
      gradient: 'linear-gradient(45deg, #6366f1, #8b5cf6, #ec4899)'
    };
    
    // Semantic colors
    semantic: {
      success: '#10b981',
      warning: '#f59e0b',
      error: '#ef4444',
      info: '#3b82f6'
    };
    
    // State colors
    state: {
      hover: 'rgba(255, 255, 255, 0.05)',
      active: 'rgba(255, 255, 255, 0.1)',
      focus: 'rgba(99, 102, 241, 0.2)',
      disabled: 'rgba(255, 255, 255, 0.02)'
    };
  };
  
  // Typography scale
  typography: {
    fontFamily: {
      primary: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      mono: "'JetBrains Mono', 'SF Mono', Monaco, 'Courier New', monospace"
    };
    
    scale: {
      xs: '0.75rem',    // 12px
      sm: '0.875rem',   // 14px
      base: '1rem',     // 16px
      lg: '1.125rem',   // 18px
      xl: '1.25rem',    // 20px
      '2xl': '1.5rem',  // 24px
      '3xl': '1.875rem', // 30px
      '4xl': '2.25rem',  // 36px
      '5xl': '3rem'      // 48px
    };
    
    weight: {
      light: 300,
      normal: 400,
      medium: 500,
      semibold: 600,
      bold: 700
    };
    
    lineHeight: {
      tight: 1.25,
      normal: 1.5,
      relaxed: 1.75,
      loose: 2
    };
  };
  
  // Spacing scale (8px base)
  spacing: {
    0: '0',
    1: '0.125rem',   // 2px
    2: '0.25rem',    // 4px
    3: '0.5rem',     // 8px
    4: '0.75rem',    // 12px
    5: '1rem',       // 16px
    6: '1.5rem',     // 24px
    7: '2rem',       // 32px
    8: '2.5rem',     // 40px
    9: '3rem',       // 48px
    10: '4rem',      // 64px
    11: '5rem',      // 80px
    12: '6rem'       // 96px
  };
  
  // Border radius
  borderRadius: {
    none: '0',
    sm: '0.25rem',   // 4px
    base: '0.5rem',  // 8px
    md: '0.75rem',   // 12px
    lg: '1rem',      // 16px
    xl: '1.5rem',    // 24px
    '2xl': '2rem',   // 32px
    full: '9999px'
  };
  
  // Shadows (neumorphic)
  shadows: {
    inset: {
      sm: 'inset 2px 2px 4px #1e1e1e, inset -2px -2px 4px #363636',
      md: 'inset 4px 4px 8px #1a1a1a, inset -4px -4px 8px #3a3a3a',
      lg: 'inset 6px 6px 12px #151515, inset -6px -6px 12px #404040'
    };
    
    elevation: {
      1: '2px 2px 4px #1e1e1e, -2px -2px 4px #363636',
      2: '4px 4px 8px #1a1a1a, -4px -4px 8px #3a3a3a',
      3: '6px 6px 12px #151515, -6px -6px 12px #404040',
      4: '8px 8px 16px #121212, -8px -8px 16px #444444',
      5: '12px 12px 24px #0f0f0f, -12px -12px 24px #484848'
    };
    
    glow: {
      primary: '0 0 20px rgba(99, 102, 241, 0.3)',
      secondary: '0 0 20px rgba(139, 92, 246, 0.3)',
      accent: '0 0 20px rgba(236, 72, 153, 0.3)'
    };
  };
  
  // Animation timing
  animation: {
    duration: {
      fast: '150ms',
      normal: '300ms',
      slow: '500ms',
      verySlow: '1000ms'
    };
    
    easing: {
      easeInOut: 'cubic-bezier(0.4, 0, 0.2, 1)',
      easeOut: 'cubic-bezier(0, 0, 0.2, 1)',
      easeIn: 'cubic-bezier(0.4, 0, 1, 1)',
      sharp: 'cubic-bezier(0.4, 0, 0.6, 1)',
      spring: 'cubic-bezier(0.68, -0.55, 0.265, 1.55)'
    };
  };
  
  // Z-index scale
  zIndex: {
    hide: -1,
    auto: 'auto',
    base: 0,
    docked: 10,
    dropdown: 1000,
    sticky: 1100,
    banner: 1200,
    overlay: 1300,
    modal: 1400,
    popover: 1500,
    toast: 1600,
    tooltip: 1700
  };
}
```

#### **Enhanced Component Library**

```typescript
// Button Components with variants
const ButtonVariants = {
  primary: `
    background: linear-gradient(45deg, #6366f1, #8b5cf6);
    color: white;
    border: none;
    box-shadow: 0 4px 15px rgba(99, 102, 241, 0.3);
    
    &:hover {
      background: linear-gradient(45deg, #5659e8, #7c4cf2);
      box-shadow: 0 6px 20px rgba(99, 102, 241, 0.4);
      transform: translateY(-2px);
    }
    
    &:active {
      transform: translateY(1px);
      box-shadow: 0 2px 10px rgba(99, 102, 241, 0.3);
    }
    
    &:disabled {
      opacity: 0.5;
      cursor: not-allowed;
      transform: none;
    }
  `,
  
  secondary: `
    background: linear-gradient(145deg, #2a2a2a, #3a3a3a);
    color: #b3b3b3;
    border: 1px solid rgba(255, 255, 255, 0.1);
    box-shadow: 4px 4px 8px #1a1a1a, -4px -4px 8px #3a3a3a;
    
    &:hover {
      background: linear-gradient(145deg, #2f2f2f, #3f3f3f);
      color: white;
      border-color: rgba(99, 102, 241, 0.3);
    }
  `,
  
  ghost: `
    background: transparent;
    color: #b3b3b3;
    border: 1px solid transparent;
    
    &:hover {
      background: rgba(255, 255, 255, 0.05);
      border-color: rgba(255, 255, 255, 0.1);
    }
  `,
  
  danger: `
    background: linear-gradient(45deg, #ef4444, #dc2626);
    color: white;
    border: none;
    
    &:hover {
      background: linear-gradient(45deg, #dc2626, #b91c1c);
    }
  `
};

// Card Components with animations
const NeomorphicCard: React.FC<CardProps> = ({ 
  children, 
  elevation = 2,
  interactive = false,
  animate = true,
  ...props 
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const [isTapped, setIsTapped] = useState(false);
  
  return (
    <motion.div
      className="neumorphic-card"
      initial={{ opacity: 0, y: 20 }}
      animate={{ 
        opacity: 1, 
        y: 0,
        scale: isTapped ? 0.98 : isHovered && interactive ? 1.02 : 1
      }}
      transition={{ 
        type: "spring",
        stiffness: 400,
        damping: 25
      }}
      whileHover={interactive ? { y: -4 } : {}}
      whileTap={interactive ? { scale: 0.98 } : {}}
      onHoverStart={() => interactive && setIsHovered(true)}
      onHoverEnd={() => interactive && setIsHovered(false)}
      onTapStart={() => interactive && setIsTapped(true)}
      onTap={() => interactive && setIsTapped(false)}
      onTapCancel={() => interactive && setIsTapped(false)}
      style={{
        '--elevation': elevation,
        '--interactive': interactive ? 1 : 0
      } as React.CSSProperties}
      {...props}
    >
      <div className="card-content">
        {children}
      </div>
      
      {/* Gradient border effect */}
      {interactive && (
        <div className="card-gradient-border" />
      )}
      
      <style jsx>{`
        .neumorphic-card {
          position: relative;
          background: linear-gradient(145deg, #2a2a2a, #3a3a3a);
          border-radius: 1rem;
          padding: 1.5rem;
          backdrop-filter: blur(10px);
          border: 1px solid rgba(255, 255, 255, 0.05);
          transition: all 0.3s ease;
          
          /* Dynamic shadow based on elevation */
          box-shadow: 
            calc(4px * var(--elevation)) calc(4px * var(--elevation)) calc(8px * var(--elevation)) #1a1a1a,
            calc(-4px * var(--elevation)) calc(-4px * var(--elevation)) calc(8px * var(--elevation)) #3a3a3a;
        }
        
        .card-gradient-border {
          position: absolute;
          top: -1px;
          left: -1px;
          right: -1px;
          bottom: -1px;
          border-radius: 1rem;
          background: linear-gradient(45deg, #6366f1, #8b5cf6, #ec4899);
          background-size: 200% auto;
          z-index: -1;
          opacity: 0;
          transition: opacity 0.3s ease;
          animation: gradientShift 2s linear infinite;
        }
        
        .neumorphic-card:hover .card-gradient-border {
          opacity: var(--interactive);
        }
        
        @keyframes gradientShift {
          0% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }
      `}</style>
    </motion.div>
  );
};

// Map Component with custom markers
const RideMap: React.FC<RideMapProps> = ({ 
  center, 
  zoom = 15,
  markers = [],
  route,
  onMapClick,
  onMarkerClick 
}) => {
  const mapRef = useRef<google.maps.Map>();
  const [mapLoaded, setMapLoaded] = useState(false);
  
  useEffect(() => {
    if (window.google && !mapRef.current) {
      const map = new google.maps.Map(document.getElementById('map')!, {
        center,
        zoom,
        styles: darkMapStyles,
        disableDefaultUI: true,
        zoomControl: true,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: true,
        backgroundColor: '#1a1a1a'
      });
      
      mapRef.current = map;
      setMapLoaded(true);
    }
  }, []);
  
  // Render custom markers
  useEffect(() => {
    if (!mapLoaded || !mapRef.current) return;
    
    markers.forEach(marker => {
      const customMarker = createCustomMarker(marker);
      customMarker.setMap(mapRef.current!);
      
      if (marker.onClick) {
        customMarker.addListener('click', () => marker.onClick!(marker));
      }
    });
    
    return () => {
      // Cleanup markers
    };
  }, [mapLoaded, markers]);
  
  // Render route
  useEffect(() => {
    if (!mapLoaded || !mapRef.current || !route) return;
    
    const directionsRenderer = new google.maps.DirectionsRenderer({
      map: mapRef.current,
      directions: route,
      suppressMarkers: true,
      polylineOptions: {
        strokeColor: '#6366f1',
        strokeWeight: 4,
        strokeOpacity: 0.7
      }
    });
    
    return () => {
      directionsRenderer.setMap(null);
    };
  }, [mapLoaded, route]);
  
  return (
    <div className="ride-map-container">
      <div id="map" className="ride-map" />
      
      {/* Custom controls overlay */}
      <div className="map-controls">
        <button className="control-btn" onClick={() => mapRef.current?.setZoom(mapRef.current.getZoom()! + 1)}>
          <PlusIcon />
        </button>
        <button className="control-btn" onClick={() => mapRef.current?.setZoom(mapRef.current.getZoom()! - 1)}>
          <MinusIcon />
        </button>
        <button className="control-btn" onClick={() => mapRef.current?.panTo(center)}>
          <LocateIcon />
        </button>
      </div>
      
      <style jsx>{`
        .ride-map-container {
          position: relative;
          width: 100%;
          height: 100%;
          border-radius: 1rem;
          overflow: hidden;
          box-shadow: inset 4px 4px 8px #1a1a1a, inset -4px -4px 8px #3a3a3a;
        }
        
        .ride-map {
          width: 100%;
          height: 100%;
        }
        
        .map-controls {
          position: absolute;
          top: 1rem;
          right: 1rem;
          display: flex;
          flex-direction: column;
          gap: 0.5rem;
        }
        
        .control-btn {
          width: 2.5rem;
          height: 2.5rem;
          border-radius: 0.75rem;
          background: linear-gradient(145deg, #2a2a2a, #3a3a3a);
          border: 1px solid rgba(255, 255, 255, 0.1);
          color: white;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: all 0.2s ease;
          box-shadow: 2px 2px 4px #1e1e1e, -2px -2px 4px #363636;
          
          &:hover {
            transform: translateY(-1px);
            box-shadow: 3px 3px 6px #1a1a1a, -3px -3px 6px #3a3a3a;
          }
          
          &:active {
            transform: translateY(1px);
            box-shadow: inset 2px 2px 4px #1e1e1e, inset -2px -2px 4px #363636;
          }
        }
      `}</style>
    </div>
  );
};

// Custom marker creation
function createCustomMarker(marker: MapMarker): google.maps.Marker {
  const { position, type, label, pulse = false } = marker;
  
  // Create custom SVG for marker
  const svg = `
    <svg width="40" height="50" viewBox="0 0 40 50" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M20 0C31 0 40 9 40 20C40 31 20 50 20 50C20 50 0 31 0 20C0 9 9 0 20 0Z" 
            fill="url(#gradient)" />
      <circle cx="20" cy="18" r="8" fill="white" />
      <text x="20" y="22" text-anchor="middle" fill="#1a1a1a" font-size="10" font-weight="bold">
        ${label}
      </text>
      <defs>
        <linearGradient id="gradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${type === 'driver' ? '#6366f1' : '#10b981'}" />
          <stop offset="100%" stop-color="${type === 'driver' ? '#8b5cf6' : '#059669'}" />
        </linearGradient>
      </defs>
    </svg>
  `;
  
  const markerOptions: google.maps.MarkerOptions = {
    position,
    icon: {
      url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
      scaledSize: new google.maps.Size(40, 50),
      anchor: new google.maps.Point(20, 50)
    },
    animation: pulse ? google.maps.Animation.BOUNCE : undefined
  };
  
  return new google.maps.Marker(markerOptions);
}

// Dark map styles
const darkMapStyles: google.maps.MapTypeStyle[] = [
  { elementType: "geometry", stylers: [{ color: "#1a1a1a" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#1a1a1a" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#757575" }] },
  {
    featureType: "administrative.locality",
    elementType: "labels.text.fill",
    stylers: [{ color: "#9e9e9e" }]
  },
  {
    featureType: "poi",
    elementType: "labels.text.fill",
    stylers: [{ color: "#757575" }]
  },
  {
    featureType: "poi.park",
    elementType: "geometry",
    stylers: [{ color: "#181818" }]
  },
  {
    featureType: "poi.park",
    elementType: "labels.text.fill",
    stylers: [{ color: "#616161" }]
  },
  {
    featureType: "road",
    elementType: "geometry",
    stylers: [{ color: "#2d2d2d" }]
  },
  {
    featureType: "road",
    elementType: "geometry.stroke",
    stylers: [{ color: "#212121" }]
  },
  {
    featureType: "road",
    elementType: "labels.text.fill",
    stylers: [{ color: "#8a8a8a" }]
  },
  {
    featureType: "road.highway",
    elementType: "geometry",
    stylers: [{ color: "#3a3a3a" }]
  },
  {
    featureType: "road.highway",
    elementType: "geometry.stroke",
    stylers: [{ color: "#1a1a1a" }]
  },
  {
    featureType: "road.highway",
    elementType: "labels.text.fill",
    stylers: [{ color: "#b3b3b3" }]
  },
  {
    featureType: "transit",
    elementType: "geometry",
    stylers: [{ color: "#2d2d2d" }]
  },
  {
    featureType: "transit.station",
    elementType: "labels.text.fill",
    stylers: [{ color: "#757575" }]
  },
  {
    featureType: "water",
    elementType: "geometry",
    stylers: [{ color: "#1a1a1a" }]
  },
  {
    featureType: "water",
    elementType: "labels.text.fill",
    stylers: [{ color: "#3d3d3d" }]
  }
];
```

### **6.2 Enhanced UI Screens with Interactive Flows**

#### **Rider Interface Enhancements**

```typescript
// Ride Request Flow with multi-step wizard
const RideRequestWizard: React.FC = () => {
  const [step, setStep] = useState<'location' | 'confirm' | 'requesting' | 'matched'>('location');
  const [pickup, setPickup] = useState<LocationSelection>(null);
  const [dropoff, setDropoff] = useState<LocationSelection>(null);
  const [rideType, setRideType] = useState<RideType>('standard');
  const [fareEstimate, setFareEstimate] = useState<FareEstimate | null>(null);
  
  // Step 1: Location Selection
  if (step === 'location') {
    return (
      <div className="ride-request-container">
        <div className="location-selection">
          <LocationSearch
            type="pickup"
            value={pickup}
            onChange={setPickup}
            placeholder="Enter pickup location"
          />
          
          <LocationSearch
            type="dropoff"
            value={dropoff}
            onChange={setDropoff}
            placeholder="Enter destination"
          />
          
          <RideTypeSelector
            selected={rideType}
            onSelect={setRideType}
          />
          
          <button
            className="continue-btn"
            disabled={!pickup || !dropoff}
            onClick={() => {
              // Get fare estimate
              calculateFareEstimate(pickup!, dropoff!, rideType)
                .then(setFareEstimate)
                .then(() => setStep('confirm'));
            }}
          >
            Continue
          </button>
        </div>
        
        <div className="map-preview">
          <RideMap
            center={pickup?.location || defaultCenter}
            markers={[
              ...(pickup ? [{ position: pickup.location, type: 'pickup' }] : []),
              ...(dropoff ? [{ position: dropoff.location, type: 'dropoff' }] : [])
            ]}
            showRoute={!!pickup && !!dropoff}
          />
        </div>
      </div>
    );
  }
  
  // Step 2: Confirmation & Fare Preview
  if (step === 'confirm') {
    return (
      <div className="confirmation-container">
        <FareBreakdown
          estimate={fareEstimate!}
          rideType={rideType}
        />
        
        <div className="action-buttons">
          <button className="back-btn" onClick={() => setStep('location')}>
            Back
          </button>
          
          <button 
            className="request-ride-btn"
            onClick={async () => {
              setStep('requesting');
              try {
                const ride = await requestRide({
                  pickup: pickup!,
                  dropoff: dropoff!,
                  rideType,
                  fareEstimate: fareEstimate!
                });
                setStep('matched');
              } catch (error) {
                // Handle error
              }
            }}
          >
            <span className="btn-text">Request Ride</span>
            <span className="btn-fare">{fareEstimate?.total}</span>
          </button>
        </div>
      </div>
    );
  }
  
  // Step 3: Request in Progress
  if (step === 'requesting') {
    return (
      <div className="requesting-container">
        <div className="searching-animation">
          <div className="pulsing-circle" />
          <div className="searching-text">Searching for drivers...</div>
        </div>
        
        <FarePreview estimate={fareEstimate!} />
        
        <button className="cancel-btn" onClick={() => cancelRequest()}>
          Cancel Request
        </button>
      </div>
    );
  }
  
  // Step 4: Ride Matched
  return (
    <div className="matched-container">
      <DriverCard driver={matchedDriver} />
      
      <div className="tracking-section">
        <RideMap
          center={pickup!.location}
          markers={[
            { position: pickup!.location, type: 'pickup' },
            { position: matchedDriver.location, type: 'driver', pulse: true }
          ]}
          route={matchedRoute}
        />
        
        <ETAIndicator
          eta={matchedDriver.eta}
          distance={matchedDriver.distance}
        />
      </div>
      
      <RideControls
        rideId={currentRideId}
        onCancel={() => cancelRide(currentRideId)}
        onContact={() => openChat(currentRideId)}
        onShare={() => shareRide(currentRideId)}
      />
    </div>
  );
};

// Real-time tracking screen
const RideTrackingScreen: React.FC<{ rideId: string }> = ({ rideId }) => {
  const [ride, setRide] = useState<Ride | null>(null);
  const [driverLocation, setDriverLocation] = useState<GeoPoint | null>(null);
  const [chatMessages, setChatMessages] = useState<Message[]>([]);
  
  // WebSocket connection for real-time updates
  useEffect(() => {
    const ws = new WebSocket(`${WS_URL}/ride/${rideId}`);
    
    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      
      switch (data.type) {
        case 'location_update':
          setDriverLocation(data.payload.location);
          break;
        case 'status_update':
          setRide(prev => ({ ...prev!, status: data.payload.status }));
          break;
        case 'chat_message':
          setChatMessages(prev => [...prev, data.payload.message]);
          break;
      }
    };
    
    return () => ws.close();
  }, [rideId]);
  
  if (!ride) {
    return <LoadingSpinner />;
  }
  
  return (
    <div className="tracking-screen">
      {/* Map Section (60% of screen) */}
      <div className="map-section">
        <RideMap
          center={driverLocation || ride.locations.pickup}
          markers={[
            { position: ride.locations.pickup, type: 'pickup', label: 'P' },
            { position: ride.locations.dropoff, type: 'dropoff', label: 'D' },
            ...(driverLocation ? [
              { position: driverLocation, type: 'driver', label: ride.userInfo.driver?.name[0], pulse: true }
            ] : [])
          ]}
          route={calculateRoute(ride.locations.pickup, ride.locations.dropoff)}
        />
      </div>
      
      {/* Details Section (40% of screen) */}
      <div className="details-section">
        <DriverInfoCard
          driver={ride.userInfo.driver}
          vehicle={ride.userInfo.driver?.vehicle}
          rating={ride.userInfo.driver?.rating}
        />
        
        <RideDetailsCard
          pickup={ride.locations.pickup.address}
          dropoff={ride.locations.dropoff.address}
          fare={ride.fare.total}
          status={ride.status.current}
          estimatedArrival={ride.metrics.estimated.duration}
        />
        
        <RideControlsCard
          onCall={() => callDriver(ride.userInfo.driver!.phone)}
          onMessage={() => openChat(rideId)}
          onCancel={() => cancelRide(rideId)}
          onShare={() => shareRide(rideId)}
          emergencyAccess={true}
        />
        
        <ChatPreview
          messages={chatMessages.slice(-3)}
          onExpand={() => openChat(rideId)}
        />
      </div>
    </div>
  );
};
```

#### **Driver Interface Enhancements**

```typescript
// Driver Dashboard with real-time earnings
const DriverDashboard: React.FC = () => {
  const [stats, setStats] = useState<DriverStats>(initialStats);
  const [activeRides, setActiveRides] = useState<Ride[]>([]);
  const [rideRequests, setRideRequests] = useState<RideRequest[]>([]);
  
  // WebSocket for real-time updates
  useEffect(() => {
    const ws = new WebSocket(`${WS_URL}/driver/dashboard`);
    
    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      
      switch (data.type) {
        case 'stats_update':
          setStats(data.payload);
          break;
        case 'ride_request':
          setRideRequests(prev => [...prev, data.payload]);
          playNotificationSound('ride_request');
          break;
        case 'ride_update':
          setActiveRides(prev => 
            prev.map(ride => ride.id === data.payload.rideId 
              ? { ...ride, ...data.payload.update } 
              : ride
            )
          );
          break;
      }
    };
    
    return () => ws.close();
  }, []);
  
  return (
    <div className="driver-dashboard">
      {/* Header with earnings */}
      <div className="earnings-header">
        <AnimatedCounter
          value={stats.todayEarnings}
          prefix="$"
          duration={1000}
          className="today-earnings"
        />
        <div className="earnings-breakdown">
          <div className="breakdown-item">
            <span className="label">Online Time</span>
            <span className="value">{formatTime(stats.onlineTime)}</span>
          </div>
          <div className="breakdown-item">
            <span className="label">Completed Rides</span>
            <span className="value">{stats.completedRides}</span>
          </div>
          <div className="breakdown-item">
            <span className="label">Acceptance Rate</span>
            <span className="value">{stats.acceptanceRate}%</span>
          </div>
        </div>
      </div>
      
      {/* Availability Toggle */}
      <div className="availability-section">
        <AvailabilityToggle
          isOnline={stats.isOnline}
          onChange={async (isOnline) => {
            await updateAvailability(isOnline);
            setStats(prev => ({ ...prev, isOnline }));
          }}
          schedule={stats.schedule}
        />
      </div>
      
      {/* Active Rides */}
      {activeRides.length > 0 && (
        <div className="active-rides-section">
          <h3>Active Rides</h3>
          {activeRides.map(ride => (
            <ActiveRideCard
              key={ride.id}
              ride={ride}
              onNavigate={() => navigateToRide(ride.id)}
            />
          ))}
        </div>
      )}
      
      {/* Ride Requests */}
      {rideRequests.length > 0 && (
        <div className="ride-requests-section">
          <h3>New Ride Requests</h3>
          {rideRequests.map(request => (
            <RideRequestCard
              key={request.id}
              request={request}
              onAccept={async () => {
                await acceptRide(request.id);
                setRideRequests(prev => prev.filter(r => r.id !== request.id));
                setActiveRides(prev => [...prev, { ...request, status: 'matched' }]);
              }}
              onDecline={async () => {
                await declineRide(request.id);
                setRideRequests(prev => prev.filter(r => r.id !== request.id));
              }}
              timeout={30} // 30 seconds to accept
            />
          ))}
        </div>
      )}
      
      {/* Earnings Breakdown */}
      <div className="earnings-details">
        <EarningsChart
          dailyEarnings={stats.dailyEarnings}
          weeklyEarnings={stats.weeklyEarnings}
          monthlyEarnings={stats.monthlyEarnings}
        />
        
        <PayoutSchedule
          nextPayout={stats.nextPayout}
          availableBalance={stats.availableBalance}
          pendingBalance={stats.pendingBalance}
          onRequestPayout={() => requestPayout()}
        />
      </div>
    </div>
  );
};

// Navigation Screen for Drivers
const DriverNavigationScreen: React.FC<{ rideId: string }> = ({ rideId }) => {
  const [ride, setRide] = useState<Ride | null>(null);
  const [currentLocation, setCurrentLocation] = useState<GeoPoint | null>(null);
  const [route, setRoute] = useState<google.maps.DirectionsResult | null>(null);
  const [nextStep, setNextStep] = useState<RouteStep | null>(null);
  
  // Get current location
  useEffect(() => {
    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        setCurrentLocation({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
          timestamp: new Date(position.timestamp)
        });
      },
      (error) => console.error('Geolocation error:', error),
      { enableHighAccuracy: true, maximumAge: 10000 }
    );
    
    return () => navigator.geolocation.clearWatch(watchId);
  }, []);
  
  // Calculate route
  useEffect(() => {
    if (!currentLocation || !ride) return;
    
    const directionsService = new google.maps.DirectionsService();
    
    directionsService.route({
      origin: currentLocation,
      destination: ride.status.current === 'matched' 
        ? ride.locations.pickup
        : ride.locations.dropoff,
      travelMode: google.maps.TravelMode.DRIVING,
      provideRouteAlternatives: true
    }, (result, status) => {
      if (status === 'OK' && result) {
        setRoute(result);
        updateNextStep(result.routes[0].legs[0].steps[0]);
      }
    });
  }, [currentLocation, ride]);
  
  // Update ride status based on location
  useEffect(() => {
    if (!currentLocation || !ride) return;
    
    const distanceToPickup = calculateDistance(currentLocation, ride.locations.pickup);
    const distanceToDropoff = calculateDistance(currentLocation, ride.locations.dropoff);
    
    if (ride.status.current === 'matched' && distanceToPickup < 0.1) { // 100 meters
      updateRideStatus(rideId, 'driver_arrived');
    } else if (ride.status.current === 'in_progress' && distanceToDropoff < 0.1) {
      updateRideStatus(rideId, 'completed');
    }
  }, [currentLocation, ride]);
  
  if (!ride) {
    return <LoadingSpinner />;
  }
  
  return (
    <div className="navigation-screen">
      {/* Map with navigation */}
      <div className="navigation-map">
        <RideMap
          center={currentLocation || ride.locations.pickup}
          markers={[
            { position: ride.locations.pickup, type: 'pickup' },
            { position: ride.locations.dropoff, type: 'dropoff' },
            ...(currentLocation ? [
              { position: currentLocation, type: 'driver', pulse: true }
            ] : [])
          ]}
          route={route}
        />
      </div>
      
      {/* Navigation Instructions */}
      <div className="navigation-instructions">
        {nextStep && (
          <div className="current-step">
            <div className="step-distance">{formatDistance(nextStep.distance)}</div>
            <div className="step-instruction">{nextStep.instructions}</div>
            <div className="step-maneuver">
              <ManeuverIcon maneuver={nextStep.maneuver} />
            </div>
          </div>
        )}
        
        <div className="ride-info">
          <div className="info-item">
            <span className="label">Passenger</span>
            <span className="value">{ride.userInfo.rider.name}</span>
          </div>
          <div className="info-item">
            <span className="label">Destination</span>
            <span className="value">{shortenAddress(ride.locations.dropoff.address)}</span>
          </div>
          <div className="info-item">
            <span className="label">Fare</span>
            <span className="value">${ride.fare.total}</span>
          </div>
        </div>
      </div>
      
      {/* Action Buttons */}
      <div className="navigation-actions">
        {ride.status.current === 'matched' ? (
          <button
            className="arrived-btn"
            onClick={() => updateRideStatus(rideId, 'driver_arrived')}
          >
            I've Arrived
          </button>
        ) : ride.status.current === 'driver_arrived' ? (
          <button
            className="start-ride-btn"
            onClick={() => updateRideStatus(rideId, 'in_progress')}
          >
            Start Ride
          </button>
        ) : (
          <button
            className="complete-ride-btn"
            onClick={() => updateRideStatus(rideId, 'completed')}
          >
            Complete Ride
          </button>
        )}
        
        <button className="contact-btn" onClick={() => openChat(rideId)}>
          Contact Rider
        </button>
        
        <button className="emergency-btn" onClick={() => triggerEmergency(rideId)}>
          Emergency
        </button>
      </div>
    </div>
  );
};
```

---

## **7. ENHANCED TECHNICAL STACK REQUIREMENTS**

### **7.1 Frontend Architecture Enhancements**

#### **State Management with Zustand**
```typescript
// Enhanced Zustand stores with persistence and middleware
interface AppState {
  // User state
  user: User | null;
  setUser: (user: User | null) => void;
  
  // Ride state
  currentRide: Ride | null;
  setCurrentRide: (ride: Ride | null) => void;
  
  // Location state
  currentLocation: GeoPoint | null;
  setCurrentLocation: (location: GeoPoint | null) => void;
  
  // UI state
  theme: 'light' | 'dark';
  setTheme: (theme: 'light' | 'dark') => void;
  
  // Notifications
  notifications: Notification[];
  addNotification: (notification: Notification) => void;
  removeNotification: (id: string) => void;
  
  // Async actions
  login: (credentials: LoginCredentials) => Promise<void>;
  requestRide: (request: RideRequest) => Promise<Ride>;
  cancelRide: (rideId: string) => Promise<void>;
  
  // Derived state
  isAuthenticated: boolean;
  isDriver: boolean;
  isRider: boolean;
}

const useStore = create<AppState>()(
  persist(
    (set, get) => ({
      // Initial state
      user: null,
      currentRide: null,
      currentLocation: null,
      theme: 'dark',
      notifications: [],
      
      // Actions
      setUser: (user) => set({ user }),
      setCurrentRide: (currentRide) => set({ currentRide }),
      setCurrentLocation: (currentLocation) => set({ currentLocation }),
      setTheme: (theme) => set({ theme }),
      
      addNotification: (notification) => 
        set((state) => ({ 
          notifications: [notification, ...state.notifications].slice(0, 50)
        })),
      
      removeNotification: (id) =>
        set((state) => ({
          notifications: state.notifications.filter(n => n.id !== id)
        })),
      
      // Async actions
      login: async (credentials) => {
        try {
          const user = await api.auth.login(credentials);
          set({ user });
          await api.notifications.subscribe(user.id);
        } catch (error) {
          throw error;
        }
      },
      
      requestRide: async (request) => {
        const ride = await api.rides.request(request);
        set({ currentRide: ride });
        
        // Subscribe to ride updates
        await api.rides.subscribe(ride.id, (update) => {
          set((state) => ({
            currentRide: { ...state.currentRide!, ...update }
          }));
        });
        
        return ride;
      },
      
      cancelRide: async (rideId) => {
        await api.rides.cancel(rideId);
        set({ currentRide: null });
      },
      
      // Derived state
      isAuthenticated: () => get().user !== null,
      isDriver: () => get().user?.role === 'driver',
      isRider: () => get().user?.role === 'rider',
    }),
    {
      name: 'ride-sharing-store',
      partialize: (state) => ({
        user: state.user,
        theme: state.theme
      }),
      merge: (persisted, current) => ({
        ...current,
        ...persisted,
        // Don't persist current ride
        currentRide: null,
        notifications: []
      })
    }
  )
);

// Custom hooks for derived state
export const useAuth = () => {
  const user = useStore(state => state.user);
  const login = useStore(state => state.login);
  const isAuthenticated = useStore(state => state.isAuthenticated);
  
  return { user, login, isAuthenticated };
};

export const useRide = () => {
  const currentRide = useStore(state => state.currentRide);
  const requestRide = useStore(state => state.requestRide);
  const cancelRide = useStore(state => state.cancelRide);
  
  return { currentRide, requestRide, cancelRide };
};
```

#### **Enhanced Component Architecture**
```typescript
// Higher-Order Components for common functionality
function withAuthentication<P extends object>(
  WrappedComponent: React.ComponentType<P>
): React.FC<P> {
  return function AuthenticatedComponent(props: P) {
    const { isAuthenticated, user } = useAuth();
    const navigate = useNavigate();
    
    useEffect(() => {
      if (!isAuthenticated) {
        navigate('/login', { replace: true });
      }
    }, [isAuthenticated, navigate]);
    
    if (!isAuthenticated) {
      return <LoadingSpinner />;
    }
    
    return <WrappedComponent {...props} user={user} />;
  };
}

function withErrorBoundary<P extends object>(
  WrappedComponent: React.ComponentType<P>,
  fallback?: React.ReactNode
): React.FC<P> {
  return function ErrorBoundaryComponent(props: P) {
    const [hasError, setHasError] = useState(false);
    const [error, setError] = useState<Error | null>(null);
    
    useEffect(() => {
      const handleError = (event: ErrorEvent) => {
        setHasError(true);
        setError(event.error);
        
        // Log error to error tracking service
        logError(event.error, {
          component: WrappedComponent.name,
          props: JSON.stringify(props)
        });
      };
      
      window.addEventListener('error', handleError);
      return () => window.removeEventListener('error', handleError);
    }, [props]);
    
    if (hasError) {
      return fallback || (
        <div className="error-boundary">
          <h3>Something went wrong</h3>
          <p>{error?.message}</p>
          <button onClick={() => window.location.reload()}>
            Reload Page
          </button>
        </div>
      );
    }
    
    return (
      <React.ErrorBoundary
        FallbackComponent={ErrorFallback}
        onError={(error) => {
          setHasError(true);
          setError(error);
        }}
      >
        <WrappedComponent {...props} />
      </React.ErrorBoundary>
    );
  };
}

// Custom hooks for common patterns
function useWebSocket<T>(url: string, onMessage: (data: T) => void) {
  const [isConnected, setIsConnected] = useState(false);
  const [reconnectCount, setReconnectCount] = useState(0);
  const wsRef = useRef<WebSocket | null>(null);
  
  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      return;
    }
    
    const ws = new WebSocket(url);
    
    ws.onopen = () => {
      setIsConnected(true);
      setReconnectCount(0);
    };
    
    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data) as T;
        onMessage(data);
      } catch (error) {
        console.error('Failed to parse WebSocket message:', error);
      }
    };
    
    ws.onclose = () => {
      setIsConnected(false);
      
      // Attempt reconnection with exponential backoff
      const delay = Math.min(1000 * Math.pow(2, reconnectCount), 30000);
      setTimeout(() => {
        setReconnectCount(prev => prev + 1);
        connect();
      }, delay);
    };
    
    ws.onerror = (error) => {
      console.error('WebSocket error:', error);
    };
    
    wsRef.current = ws;
  }, [url, onMessage, reconnectCount]);
  
  const send = useCallback((data: any) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(data));
    }
  }, []);
  
  useEffect(() => {
    connect();
    
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, [connect]);
  
  return { isConnected, send };
}

function useGeolocation(options?: PositionOptions) {
  const [location, setLocation] = useState<GeoPoint | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isWatching, setIsWatching] = useState(false);
  
  const watchId = useRef<number | null>(null);
  
  const startWatching = useCallback(() => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported');
      return;
    }
    
    if (watchId.current !== null) {
      return; // Already watching
    }
    
    watchId.current = navigator.geolocation.watchPosition(
      (position) => {
        setLocation({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
          timestamp: new Date(position.timestamp)
        });
        setError(null);
      },
      (error) => {
        setError(error.message);
      },
      { 
        enableHighAccuracy: true,
        maximumAge: 10000,
        timeout: 5000,
        ...options 
      }
    );
    
    setIsWatching(true);
  }, [options]);
  
  const stopWatching = useCallback(() => {
    if (watchId.current !== null) {
      navigator.geolocation.clearWatch(watchId.current);
      watchId.current = null;
      setIsWatching(false);
    }
  }, []);
  
  useEffect(() => {
    return () => {
      stopWatching();
    };
  }, [stopWatching]);
  
  return { location, error, isWatching, startWatching, stopWatching };
}
```

### **7.2 Backend Architecture Enhancements**

#### **Enhanced Express.js Application Structure**
```typescript
// Application bootstrapping with dependency injection
class Application {
  private express: Express;
  private services: ServiceContainer;
  private logger: Logger;
  
  constructor(config: AppConfig) {
    this.express = express();
    this.logger = new Logger(config.logging);
    this.services = this.initializeServices(config);
    
    this.setupMiddleware();
    this.setupRoutes();
    this.setupErrorHandling();
  }
  
  private initializeServices(config: AppConfig): ServiceContainer {
    return {
      database: new DatabaseService(config.database, this.logger),
      cache: new RedisService(config.redis, this.logger),
      auth: new AuthService(config.auth, this.logger),
      rides: new RideService(this.logger),
      payments: new PaymentService(config.payments, this.logger),
      notifications: new NotificationService(config.notifications, this.logger),
      location: new LocationService(config.location, this.logger),
      analytics: new AnalyticsService(config.analytics, this.logger)
    };
  }
  
  private setupMiddleware(): void {
    // Security middleware
    this.express.use(helmet());
    this.express.use(cors({
      origin: config.cors.origins,
      credentials: true
    }));
    
    // Body parsing
    this.express.use(express.json({ limit: '10mb' }));
    this.express.use(express.urlencoded({ extended: true }));
    
    // Request logging
    this.express.use(requestLogger(this.logger));
    
    // Rate limiting
    this.express.use(rateLimit({
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 100, // Limit each IP to 100 requests per windowMs
      message: 'Too many requests from this IP'
    }));
    
    // Compression
    this.express.use(compression());
  }
  
  private setupRoutes(): void {
    // Health check
    this.express.get('/health', (req, res) => {
      const health = this.checkHealth();
      res.status(health.healthy ? 200 : 503).json(health);
    });
    
    // API routes with versioning
    this.express.use('/api/v1', this.createV1Router());
    
    // WebSocket server
    this.setupWebSocketServer();
    
    // Static files (for admin panel)
    this.express.use('/admin', express.static('public/admin'));
  }
  
  private createV1Router(): Router {
    const router = Router();
    
    // Auth routes
    router.use('/auth', new AuthRouter(this.services.auth).router);
    
    // User routes
    router.use('/users', 
      authenticate(this.services.auth),
      new UserRouter(this.services.database).router
    );
    
    // Ride routes
    router.use('/rides',
      authenticate(this.services.auth),
      new RideRouter(this.services.rides, this.services.location).router
    );
    
    // Payment routes
    router.use('/payments',
      authenticate(this.services.auth),
      new PaymentRouter(this.services.payments).router
    );
    
    // Location routes
    router.use('/location',
      authenticate(this.services.auth),
      new LocationRouter(this.services.location).router
    );
    
    return router;
  }
  
  private setupWebSocketServer(): void {
    const server = createServer(this.express);
    const io = new Server(server, {
      cors: { origin: config.cors.origins },
      transports: ['websocket', 'polling']
    });
    
    // WebSocket authentication middleware
    io.use(async (socket, next) => {
      try {
        const token = socket.handshake.auth.token;
        const user = await this.services.auth.verifyToken(token);
        socket.data.user = user;
        next();
      } catch (error) {
        next(new Error('Authentication error'));
      }
    });
    
    // WebSocket event handlers
    io.on('connection', (socket) => {
      const userId = socket.data.user.id;
      
      // Join user's personal room
      socket.join(`user:${userId}`);
      
      // Handle location updates from drivers
      socket.on('location:update', (data) => {
        this.services.location.updateDriverLocation(userId, data);
        
        // Notify riders tracking this driver
        const rideId = getActiveRideForDriver(userId);
        if (rideId) {
          io.to(`ride:${rideId}`).emit('driver:location', data);
        }
      });
      
      // Handle ride tracking subscription
      socket.on('ride:subscribe', (rideId) => {
        socket.join(`ride:${rideId}`);
      });
      
      // Handle chat messages
      socket.on('chat:message', async (data) => {
        const message = await this.services.chat.saveMessage(data);
        io.to(`ride:${data.rideId}`).emit('chat:message', message);
      });
      
      socket.on('disconnect', () => {
        // Update driver status to offline
        if (socket.data.user.role === 'driver') {
          this.services.location.setDriverOffline(userId);
        }
      });
    });
    
    // Replace HTTP server with WebSocket server
    this.express.listen = function(...args: any[]) {
      return server.listen.apply(server, args);
    };
  }
  
  private setupErrorHandling(): void {
    // 404 handler
    this.express.use((req, res, next) => {
      next(new NotFoundError(`Route ${req.method} ${req.path} not found`));
    });
    
    // Error handler
    this.express.use((error: Error, req: Request, res: Response, next: NextFunction) => {
      this.logger.error('Unhandled error:', error);
      
      if (error instanceof AppError) {
        res.status(error.statusCode).json({
          error: {
            code: error.code,
            message: error.message,
            details: error.details
          }
        });
      } else {
        // Don't leak internal errors in production
        const message = config.env === 'production' 
          ? 'Internal server error' 
          : error.message;
        
        res.status(500).json({
          error: {
            code: 'INTERNAL_ERROR',
            message
          }
        });
      }
    });
  }
  
  async start(): Promise<void> {
    try {
      // Connect to databases
      await this.services.database.connect();
      await this.services.cache.connect();
      
      // Start server
      const port = config.port;
      this.express.listen(port, () => {
        this.logger.info(`Server started on port ${port}`);
      });
    } catch (error) {
      this.logger.error('Failed to start application:', error);
      process.exit(1);
    }
  }
  
  async stop(): Promise<void> {
    // Graceful shutdown
    this.logger.info('Shutting down...');
    
    await this.services.database.disconnect();
    await this.services.cache.disconnect();
    
    process.exit(0);
  }
  
  private checkHealth(): HealthStatus {
    const checks = [
      { name: 'database', status: this.services.database.isConnected() ? 'healthy' : 'unhealthy' },
      { name: 'cache', status: this.services.cache.isConnected() ? 'healthy' : 'unhealthy' },
      { name: 'auth_service', status: 'healthy' },
      { name: 'ride_service', status: 'healthy' }
    ];
    
    const healthy = checks.every(check => check.status === 'healthy');
    
    return {
      healthy,
      timestamp: new Date().toISOString(),
      checks
    };
  }
}
```

#### **Enhanced Service Layer with Domain-Driven Design**
```typescript
// Base service class with common functionality
abstract class BaseService {
  protected logger: Logger;
  protected cache: RedisService;
  
  constructor(logger: Logger, cache?: RedisService) {
    this.logger = logger;
    this.cache = cache || new RedisService();
  }
  
  protected async cached<T>(
    key: string,
    ttl: number,
    fetcher: () => Promise<T>
  ): Promise<T> {
    // Try to get from cache first
    const cached = await this.cache.get<T>(key);
    if (cached !== null) {
      return cached;
    }
    
    // Fetch fresh data
    const data = await fetcher();
    
    // Cache for future requests
    await this.cache.set(key, data, ttl);
    
    return data;
  }
  
  protected async withRetry<T>(
    operation: () => Promise<T>,
    maxRetries: number = 3,
    backoffMs: number = 100
  ): Promise<T> {
    let lastError: Error;
    
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        return await operation();
      } catch (error) {
        lastError = error as Error;
        this.logger.warn(`Attempt ${attempt} failed:`, error);
        
        if (attempt < maxRetries) {
          // Exponential backoff
          const delay = backoffMs * Math.pow(2, attempt - 1);
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
    }
    
    throw lastError!;
  }
  
  protected validateInput<T>(data: unknown, schema: z.ZodSchema<T>): T {
    try {
      return schema.parse(data);
    } catch (error) {
      if (error instanceof z.ZodError) {
        throw new ValidationError('Invalid input data', error.errors);
      }
      throw error;
    }
  }
}

// Enhanced Ride Service with business logic
class EnhancedRideService extends BaseService {
  private repository: RideRepository;
  private matchingEngine: MatchingEngine;
  private paymentService: PaymentService;
  private notificationService: NotificationService;
  private locationService: LocationService;
  
  constructor(
    logger: Logger,
    cache: RedisService,
    repository: RideRepository,
    matchingEngine: MatchingEngine,
    paymentService: PaymentService,
    notificationService: NotificationService,
    locationService: LocationService
  ) {
    super(logger, cache);
    this.repository = repository;
    this.matchingEngine = matchingEngine;
    this.paymentService = paymentService;
    this.notificationService = notificationService;
    this.locationService = locationService;
  }
  
  async requestRide(request: RideRequest): Promise<Ride> {
    // Validate request
    this.validateRideRequest(request);
    
    // Check if user has active ride
    const activeRide = await this.repository.findActiveRideByRider(request.riderId);
    if (activeRide) {
      throw new BusinessError('USER_HAS_ACTIVE_RIDE', 'User already has an active ride');
    }
    
    // Calculate fare estimate
    const fareEstimate = await this.calculateFareEstimate(request);
    
    // Create ride in database
    const ride = await this.repository.create({
      riderId: request.riderId,
      pickupLocation: request.pickupLocation,
      dropoffLocation: request.dropoffLocation,
      status: 'requested',
      fare: {
        ...fareEstimate,
        currency: 'USD'
      },
      distance: {
        kilometers: fareEstimate.distanceKm,
        estimatedTravelTime: fareEstimate.durationMinutes
      },
      paymentMethod: request.paymentMethod,
      paymentStatus: 'pending',
      timestamps: {
        requestedAt: new Date()
      }
    });
    
    // Find matching driver
    const driverMatch = await this.matchingEngine.findBestDriver(ride);
    
    if (driverMatch) {
      // Match the ride
      await this.matchRide(ride.id, driverMatch.driver.id);
    } else {
      // No drivers available, ride remains requested
      await this.notificationService.sendNoDriversAvailable(ride.riderId);
    }
    
    // Emit ride requested event
    await this.emitEvent('ride.requested', {
      rideId: ride.id,
      riderId: ride.riderId,
      pickupLocation: ride.pickupLocation,
      dropoffLocation: ride.dropoffLocation
    });
    
    return ride;
  }
  
  async matchRide(rideId: string, driverId: string): Promise<void> {
    const ride = await this.repository.findById(rideId);
    if (!ride) {
      throw new NotFoundError('Ride not found');
    }
    
    if (ride.status !== 'requested') {
      throw new BusinessError('INVALID_RIDE_STATUS', 'Ride cannot be matched in current status');
    }
    
    // Check if driver is available
    const driver = await this.locationService.getDriverStatus(driverId);
    if (driver.status !== 'online') {
      throw new BusinessError('DRIVER_UNAVAILABLE', 'Driver is not available');
    }
    
    // Update ride with driver match
    ride.driverId = driverId;
    ride.status = 'matched';
    ride.timestamps.matchedAt = new Date();
    
    await this.repository.update(ride);
    
    // Update driver status
    await this.locationService.updateDriverStatus(driverId, 'busy');
    
    // Send notifications
    await Promise.all([
      this.notificationService.sendRideMatchedToRider(ride.riderId, {
        rideId: ride.id,
        driverId: driverId,
        driverName: driver.name,
        vehicle: driver.vehicle,
        eta: await this.calculateETA(driver.location, ride.pickupLocation)
      }),
      
      this.notificationService.sendRideRequestToDriver(driverId, {
        rideId: ride.id,
        riderId: ride.riderId,
        pickupLocation: ride.pickupLocation,
        dropoffLocation: ride.dropoffLocation,
        fare: ride.fare.total
      })
    ]);
    
    // Emit event
    await this.emitEvent('ride.matched', {
      rideId: ride.id,
      riderId: ride.riderId,
      driverId: driverId
    });
  }
  
  async cancelRide(rideId: string, cancelledBy: 'rider' | 'driver', reason?: string): Promise<void> {
    const ride = await this.repository.findById(rideId);
    if (!ride) {
      throw new NotFoundError('Ride not found');
    }
    
    // Check if ride can be cancelled
    if (!this.canCancelRide(ride.status, cancelledBy)) {
      throw new BusinessError('RIDE_CANNOT_BE_CANCELLED', 'Ride cannot be cancelled in current state');
    }
    
    // Calculate cancellation fee if applicable
    const cancellationFee = await this.calculateCancellationFee(ride, cancelledBy);
    
    // Update ride status
    ride.status = 'cancelled';
    ride.cancellation = {
      cancelledBy,
      reason: reason || 'User cancelled',
      fee: cancellationFee,
      penaltyApplied: cancellationFee > 0,
      timestamp: new Date()
    };
    ride.timestamps.cancelledAt = new Date();
    
    await this.repository.update(ride);
    
    // Handle cancellation fee payment
    if (cancellationFee > 0) {
      await this.paymentService.processCancellationFee(rideId, cancellationFee);
    }
    
    // Update driver status if driver was matched
    if (ride.driverId) {
      await this.locationService.updateDriverStatus(ride.driverId, 'online');
    }
    
    // Send notifications
    const otherParty = cancelledBy === 'rider' ? 'driver' : 'rider';
    const otherPartyId = cancelledBy === 'rider' ? ride.driverId! : ride.riderId;
    
    await this.notificationService.sendRideCancelled(otherPartyId, {
      rideId: ride.id,
      cancelledBy,
      reason,
      cancellationFee
    });
    
    // Emit event
    await this.emitEvent('ride.cancelled', {
      rideId: ride.id,
      cancelledBy,
      reason,
      cancellationFee
    });
  }
  
  async completeRide(rideId: string): Promise<Ride> {
    const ride = await this.repository.findById(rideId);
    if (!ride) {
      throw new NotFoundError('Ride not found');
    }
    
    if (ride.status !== 'in_progress') {
      throw new BusinessError('INVALID_RIDE_STATUS', 'Ride is not in progress');
    }
    
    // Calculate final fare based on actual distance and time
    const finalFare = await this.calculateFinalFare(ride);
    ride.fare.actualFare = finalFare.total;
    ride.fare.total = finalFare.total;
    
    // Update ride status
    ride.status = 'completed';
    ride.timestamps.completedAt = new Date();
    
    // Calculate actual distance and time
    const actualMetrics = await this.calculateActualMetrics(ride);
    ride.metrics.actual = actualMetrics;
    
    await this.repository.update(ride);
    
    // Process payment
    await this.paymentService.processRidePayment(ride);
    
    // Update driver status
    await this.locationService.updateDriverStatus(ride.driverId!, 'online');
    
    // Send notifications
    await Promise.all([
      this.notificationService.sendRideCompletedToRider(ride.riderId, {
        rideId: ride.id,
        fare: ride.fare.total,
        driverName: ride.userInfo.driver?.name
      }),
      
      this.notificationService.sendRideCompletedToDriver(ride.driverId!, {
        rideId: ride.id,
        fare: ride.fare.total,
        riderName: ride.userInfo.rider.name
      })
    ]);
    
    // Request ratings
    await this.requestRatings(ride);
    
    // Emit event
    await this.emitEvent('ride.completed', {
      rideId: ride.id,
      riderId: ride.riderId,
      driverId: ride.driverId!,
      fare: ride.fare.total
    });
    
    return ride;
  }
  
  private async calculateFareEstimate(request: RideRequest): Promise<FareEstimate> {
    const cacheKey = `fare_estimate:${JSON.stringify({
      pickup: request.pickupLocation,
      dropoff: request.dropoffLocation
    })}`;
    
    return this.cached(cacheKey, 300, async () => {
      // Calculate distance and duration using Google Maps API
      const route = await this.locationService.calculateRoute(
        request.pickupLocation,
        request.dropoffLocation
      );
      
      const baseFare = 2.50; // Base fare
      const perKmRate = 1.50; // Rate per kilometer
      const perMinuteRate = 0.25; // Rate per minute
      
      const distanceFare = route.distance * perKmRate;
      const timeFare = route.duration * perMinuteRate;
      
      // Apply surge pricing if applicable
      const surgeMultiplier = await this.calculateSurgeMultiplier(
        request.pickupLocation,
        new Date()
      );
      
      const subtotal = (baseFare + distanceFare + timeFare) * surgeMultiplier;
      
      // Add platform commission
      const commissionRate = 0.15; // 15%
      const commission = subtotal * commissionRate;
      const total = subtotal + commission;
      
      return {
        baseFare,
        distanceFare,
        timeFare,
        surgeMultiplier,
        subtotal,
        commission,
        total,
        distanceKm: route.distance,
        durationMinutes: route.duration,
        currency: 'USD'
      };
    });
  }
  
  private async calculateSurgeMultiplier(location: GeoPoint, time: Date): Promise<number> {
    // Check if location is in surge area
    const surgeArea = await this.locationService.getSurgeArea(location);
    if (!surgeArea) {
      return 1.0;
    }
    
    // Check if time is in peak hours
    const hour = time.getHours();
    const isPeakHour = surgeArea.peakHours.some(
      ([start, end]) => hour >= start && hour <= end
    );
    
    if (!isPeakHour) {
      return 1.0;
    }
    
    // Calculate demand-supply ratio
    const demand = await this.getRideDemand(location);
    const supply = await this.getDriverSupply(location);
    
    const ratio = demand / supply;
    
    // Calculate surge multiplier based on ratio
    if (ratio > 3) return 2.5;
    if (ratio > 2) return 2.0;
    if (ratio > 1.5) return 1.5;
    if (ratio > 1.2) return 1.2;
    
    return 1.0;
  }
}
```

---

## **8. ENHANCED NON-FUNCTIONAL REQUIREMENTS**

### **8.1 Performance Optimization Strategies**

#### **Frontend Performance**
```typescript
// Code splitting and lazy loading
const RiderInterface = lazy(() => import('./rider/RiderInterface'));
const DriverInterface = lazy(() => import('./driver/DriverInterface'));
const AdminPanel = lazy(() => import('./admin/AdminPanel'));

// Route-based code splitting
const AppRoutes: React.FC = () => {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <Routes>
        <Route path="/rider/*" element={<RiderInterface />} />
        <Route path="/driver/*" element={<DriverInterface />} />
        <Route path="/admin/*" element={<AdminPanel />} />
        <Route path="/" element={<Navigate to="/rider" />} />
      </Routes>
    </Suspense>
  );
};

// Image optimization
const OptimizedImage: React.FC<ImageProps> = ({ src, alt, ...props }) => {
  const [isLoaded, setIsLoaded] = useState(false);
  
  return (
    <>
      {!isLoaded && <ImagePlaceholder />}
      <img
        src={`${src}?w=${props.width}&h=${props.height}&q=80&auto=format`}
        alt={alt}
        loading="lazy"
        onLoad={() => setIsLoaded(true)}
        style={{ opacity: isLoaded ? 1 : 0 }}
        {...props}
      />
    </>
  );
};

// Virtualized lists for large datasets
const RideHistoryList: React.FC<{ rides: Ride[] }> = ({ rides }) => {
  return (
    <AutoSizer>
      {({ height, width }) => (
        <List
          height={height}
          width={width}
          itemCount={rides.length}
          itemSize={120}
          itemData={rides}
          itemKey={(index) => rides[index].id}
        >
          {({ index, style }) => (
            <div style={style}>
              <RideHistoryCard ride={rides[index]} />
            </div>
          )}
        </List>
      )}
    </AutoSizer>
  );
};
```

#### **Backend Performance**
```typescript
// Database query optimization
class OptimizedRideRepository {
  async findActiveRidesInArea(area: BoundingBox, limit: number = 100): Promise<Ride[]> {
    // Use spatial index for location queries
    return this.prisma.ride.findMany({
      where: {
        status: { in: ['matched', 'in_progress'] },
        pickupLocation: {
          latitude: { gte: area.south, lte: area.north },
          longitude: { gte: area.west, lte: area.east }
        }
      },
      include: {
        rider: {
          select: { id: true, name: true, phone: true }
        },
        driver: {
          select: { 
            id: true, 
            name: true,
            vehicle: true 
          }
        }
      },
      take: limit,
      orderBy: { requestedAt: 'desc' }
    });
  }
  
  async getRideWithDetails(rideId: string): Promise<Ride | null> {
    // Use Redis cache for frequently accessed rides
    const cacheKey = `ride:details:${rideId}`;
    
    return this.cached(cacheKey, 60, async () => {
      return this.prisma.ride.findUnique({
        where: { id: rideId },
        include: {
          rider: {
            select: {
              id: true,
              name: true,
              phone: true,
              rating: true
            }
          },
          driver: {
            select: {
              id: true,
              name: true,
              phone: true,
              rating: true,
              vehicle: {
                select: {
                  make: true,
                  model: true,
                  color: true,
                  licensePlate: true
                }
              }
            }
          },
          transactions: {
            take: 1,
            orderBy: { createdAt: 'desc' }
          },
          locations: {
            take: 100,
            orderBy: { timestamp: 'asc' }
          }
        }
      });
    });
  }
}

// Connection pooling for databases
const databasePool = new Pool({
  host: config.database.host,
  port: config.database.port,
  database: config.database.name,
  user: config.database.user,
  password: config.database.password,
  max: 20, // Maximum number of connections in pool
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000
});

// Redis connection with connection pooling
const redisClient = redis.createClient({
  url: config.redis.url,
  socket: {
    reconnectStrategy: (retries) => {
      if (retries > 10) {
        return new Error('Max reconnection attempts reached');
      }
      return Math.min(retries * 100, 3000);
    }
  }
});

redisClient.on('error', (err) => {
  console.error('Redis Client Error', err);
});

await redisClient.connect();
```

#### **API Performance Optimization**
```typescript
// GraphQL for complex queries (optional enhancement)
const rideSchema = buildSchema(`
  type Ride {
    id: ID!
    rider: User!
    driver: User
    pickup: Location!
    dropoff: Location!
    status: RideStatus!
    fare: Fare!
    distance: Distance!
    timestamps: RideTimestamps!
  }
  
  type Query {
    ride(id: ID!): Ride
    activeRides(userId: ID): [Ride!]!
    rideHistory(userId: ID!, page: Int, limit: Int): RideHistory!
  }
  
  type Mutation {
    requestRide(input: RideRequestInput!): Ride!
    cancelRide(id: ID!): Boolean!
    updateRideStatus(id: ID!, status: RideStatus!): Ride!
  }
  
  type Subscription {
    rideUpdated(id: ID!): Ride!
    driverLocation(id: ID!): Location!
  }
`);

// Implement DataLoader for N+1 query problem
class RideDataLoader {
  private rideLoader: DataLoader<string, Ride>;
  private userLoader: DataLoader<string, User>;
  
  constructor() {
    this.rideLoader = new DataLoader(async (rideIds) => {
      const rides = await rideRepository.findByIds(rideIds);
      return rideIds.map(id => rides.find(ride => ride.id === id) || null);
    });
    
    this.userLoader = new DataLoader(async (userIds) => {
      const users = await userRepository.findByIds(userIds);
      return userIds.map(id => users.find(user => user.id === id) || null);
    });
  }
  
  async getRide(id: string): Promise<Ride | null> {
    return this.rideLoader.load(id);
  }
  
  async getUser(id: string): Promise<User | null> {
    return this.userLoader.load(id);
  }
}
```

### **8.2 Enhanced Security Requirements**

#### **Authentication & Authorization**
```typescript
// Enhanced JWT implementation with refresh tokens
class EnhancedAuthService {
  private accessTokenSecret: string;
  private refreshTokenSecret: string;
  private tokenExpiry: { access: string; refresh: string };
  
  async generateTokens(user: User, device: DeviceInfo): Promise<Tokens> {
    const accessToken = jwt.sign(
      {
        sub: user.id,
        role: user.role,
        permissions: this.getPermissions(user.role),
        deviceId: device.id,
        iat: Math.floor(Date.now() / 1000)
      },
      this.accessTokenSecret,
      { expiresIn: this.tokenExpiry.access }
    );
    
    const refreshToken = jwt.sign(
      {
        sub: user.id,
        deviceId: device.id,
        tokenId: generateTokenId()
      },
      this.refreshTokenSecret,
      { expiresIn: this.tokenExpiry.refresh }
    );
    
    // Store refresh token in database
    await this.storeRefreshToken(user.id, device.id, refreshToken);
    
    return { accessToken, refreshToken };
  }
  
  async verifyAccessToken(token: string): Promise<AccessTokenPayload> {
    try {
      const payload = jwt.verify(token, this.accessTokenSecret) as AccessTokenPayload;
      
      // Check if token is blacklisted
      const isBlacklisted = await this.isTokenBlacklisted(payload.jti);
      if (isBlacklisted) {
        throw new Error('Token has been revoked');
      }
      
      return payload;
    } catch (error) {
      throw new AuthError('Invalid access token', error);
    }
  }
  
  async refreshTokens(refreshToken: string, device: DeviceInfo): Promise<Tokens> {
    // Verify refresh token
    const payload = jwt.verify(refreshToken, this.refreshTokenSecret) as RefreshTokenPayload;
    
    // Check if refresh token exists in database
    const isValid = await this.validateRefreshToken(payload.sub, device.id, refreshToken);
    if (!isValid) {
      throw new AuthError('Invalid refresh token');
    }
    
    // Get user
    const user = await userRepository.findById(payload.sub);
    if (!user) {
      throw new AuthError('User not found');
    }
    
    // Generate new tokens
    const tokens = await this.generateTokens(user, device);
    
    // Invalidate old refresh token
    await this.invalidateRefreshToken(refreshToken);
    
    return tokens;
  }
  
  async logout(userId: string, deviceId: string, allDevices: boolean = false): Promise<void> {
    if (allDevices) {
      // Invalidate all tokens for user
      await this.invalidateAllUserTokens(userId);
    } else {
      // Invalidate tokens for specific device
      await this.invalidateDeviceTokens(userId, deviceId);
    }
  }
  
  private async storeRefreshToken(
    userId: string, 
    deviceId: string, 
    refreshToken: string
  ): Promise<void> {
    const tokenData = {
      userId,
      deviceId,
      token: refreshToken,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
      createdAt: new Date()
    };
    
    await refreshTokenRepository.create(tokenData);
  }
}
```

#### **Data Security**
```typescript
// Enhanced data encryption
class DataEncryptionService {
  private encryptionKey: string;
  private algorithm = 'aes-256-gcm';
  
  async encryptSensitiveData(data: string): Promise<EncryptedData> {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv(
      this.algorithm,
      Buffer.from(this.encryptionKey, 'hex'),
      iv
    );
    
    let encrypted = cipher.update(data, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    
    const authTag = cipher.getAuthTag();
    
    return {
      encryptedData: encrypted,
      iv: iv.toString('hex'),
      authTag: authTag.toString('hex')
    };
  }
  
  async decryptSensitiveData(encryptedData: EncryptedData): Promise<string> {
    const decipher = crypto.createDecipheriv(
      this.algorithm,
      Buffer.from(this.encryptionKey, 'hex'),
      Buffer.from(encryptedData.iv, 'hex')
    );
    
    decipher.setAuthTag(Buffer.from(encryptedData.authTag, 'hex'));
    
    let decrypted = decipher.update(encryptedData.encryptedData, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    
    return decrypted;
  }
  
  async hashPassword(password: string): Promise<string> {
    const salt = await bcrypt.genSalt(12);
    return bcrypt.hash(password, salt);
  }
  
  async verifyPassword(password: string, hash: string): Promise<boolean> {
    return bcrypt.compare(password, hash);
  }
}

// PII (Personally Identifiable Information) masking
class PIIService {
  maskPhoneNumber(phone: string): string {
    // +1 (234) 567-8900 → +1 (234) ***-****
    return phone.replace(/(\+\d{1,3}\s)?(\()?(\d{3})(\))?[\s.-]?(\d{3})[\s.-]?(\d{4})/, 
      (match, p1, p2, p3, p4, p5, p6) => {
        return `${p1 || ''}${p2 || ''}${p3}${p4 || ''} ***-****`;
      });
  }
  
  maskEmail(email: string): string {
    // john.doe@example.com → jo***@example.com
    const [local, domain] = email.split('@');
    const maskedLocal = local.length <= 2 
      ? local.charAt(0) + '***'
      : local.charAt(0) + '***' + local.charAt(local.length - 1);
    
    return `${maskedLocal}@${domain}`;
  }
  
  maskCreditCard(cardNumber: string): string {
    // 4111 1111 1111 1111 → **** **** **** 1111
    return cardNumber.replace(/\d{4}(?= \d{4})/g, '****');
  }
}
```

#### **API Security**
```typescript
// Enhanced API security middleware
const securityMiddleware = [
  // Rate limiting per IP
  rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // Limit each IP to 100 requests per windowMs
    keyGenerator: (req) => {
      return req.ip || req.connection.remoteAddress || 'unknown';
    },
    handler: (req, res) => {
      res.status(429).json({
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many requests from this IP'
        }
      });
    }
  }),
  
  // Rate limiting per user (for authenticated requests)
  (req, res, next) => {
    if (!req.user) return next();
    
    const key = `rate_limit:user:${req.user.id}`;
    const current = redisClient.incr(key);
    
    if (current === 1) {
      redisClient.expire(key, 60); // 1 minute TTL
    }
    
    if (current > 50) { // 50 requests per minute for authenticated users
      return res.status(429).json({
        error: {
          code: 'USER_RATE_LIMIT_EXCEEDED',
          message: 'Too many requests from this user'
        }
      });
    }
    
    next();
  },
  
  // SQL injection protection
  (req, res, next) => {
    // Sanitize query parameters
    const sanitize = (obj: any): any => {
      if (typeof obj === 'string') {
        return obj.replace(/[<>"'`;]/g, '');
      }
      if (Array.isArray(obj)) {
        return obj.map(sanitize);
      }
      if (obj && typeof obj === 'object') {
        return Object.keys(obj).reduce((acc, key) => {
          acc[key] = sanitize(obj[key]);
          return acc;
        }, {} as any);
      }
      return obj;
    };
    
    req.query = sanitize(req.query);
    req.body = sanitize(req.body);
    req.params = sanitize(req.params);
    
    next();
  },
  
  // XSS protection
  helmet.contentSecurityPolicy({
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      imgSrc: ["'self'", "data:", "https://*.googleapis.com", "https://*.gstatic.com"],
      scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
      connectSrc: ["'self'", "https://*.googleapis.com", "wss://*"]
    }
  }),
  
  // CORS configuration
  cors({
    origin: (origin, callback) => {
      const allowedOrigins = [
        'https://rideapp.com',
        'https://admin.rideapp.com',
        'http://localhost:3000',
        'http://localhost:3001'
      ];
      
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error('Not allowed by CORS'));
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
  })
];
```

### **8.3 Enhanced Scalability Requirements**

#### **Horizontal Scaling Strategy**
```typescript
// Service discovery for microservices
class ServiceDiscovery {
  private services: Map<string, ServiceInstance[]> = new Map();
  private loadBalancer: LoadBalancer;
  
  async registerService(service: ServiceRegistration): Promise<void> {
    const instances = this.services.get(service.name) || [];
    instances.push({
      id: generateId(),
      name: service.name,
      host: service.host,
      port: service.port,
      healthEndpoint: service.healthEndpoint,
      lastHealthCheck: new Date(),
      status: 'healthy',
      metadata: service.metadata
    });
    
    this.services.set(service.name, instances);
    
    // Announce service registration
    await this.broadcast('service.registered', service);
  }
  
  async discoverService(serviceName: string): Promise<ServiceInstance> {
    const instances = this.services.get(serviceName);
    if (!instances || instances.length === 0) {
      throw new Error(`Service ${serviceName} not found`);
    }
    
    // Filter healthy instances
    const healthyInstances = instances.filter(instance => 
      instance.status === 'healthy' &&
      Date.now() - instance.lastHealthCheck.getTime() < 30000 // 30 seconds
    );
    
    if (healthyInstances.length === 0) {
      throw new Error(`No healthy instances available for ${serviceName}`);
    }
    
    // Use load balancing strategy
    return this.loadBalancer.selectInstance(healthyInstances);
  }
  
  async healthCheck(): Promise<void> {
    for (const [serviceName, instances] of this.services.entries()) {
      for (const instance of instances) {
        try {
          const response = await fetch(`http://${instance.host}:${instance.port}${instance.healthEndpoint}`);
          instance.status = response.ok ? 'healthy' : 'unhealthy';
          instance.lastHealthCheck = new Date();
        } catch (error) {
          instance.status = 'unhealthy';
          instance.lastHealthCheck = new Date();
        }
      }
    }
  }
}

// Database sharding strategy
class DatabaseSharding {
  private shards: Map<string, DatabaseShard> = new Map();
  
  async initializeShards(config: ShardingConfig): Promise<void> {
    for (const shardConfig of config.shards) {
      const shard = new DatabaseShard(shardConfig);
      await shard.connect();
      this.shards.set(shardConfig.id, shard);
    }
  }
  
  getShardForKey(key: string): DatabaseShard {
    // Consistent hashing for shard selection
    const hash = this.hash(key);
    const shardIds = Array.from(this.shards.keys()).sort();
    const shardIndex = hash % shardIds.length;
    const shardId = shardIds[shardIndex];
    
    const shard = this.shards.get(shardId);
    if (!shard) {
      throw new Error(`Shard ${shardId} not found`);
    }
    
    return shard;
  }
  
  async query<T>(shardKey: string, query: string, params: any[] = []): Promise<T[]> {
    const shard = this.getShardForKey(shardKey);
    return shard.query<T>(query, params);
  }
  
  // Geographic sharding for location data
  getShardForLocation(location: GeoPoint): DatabaseShard {
    const region = this.getRegionForLocation(location);
    const shard = this.shards.get(region);
    
    if (!shard) {
      // Fallback to default shard
      return this.shards.get('default')!;
    }
    
    return shard;
  }
  
  private getRegionForLocation(location: GeoPoint): string {
    // Simple geographic sharding by latitude/longitude ranges
    if (location.latitude > 0 && location.longitude > 0) {
      return 'northeast';
    } else if (location.latitude > 0 && location.longitude <= 0) {
      return 'northwest';
    } else if (location.latitude <= 0 && location.longitude > 0) {
      return 'southeast';
    } else {
      return 'southwest';
    }
  }
  
  private hash(str: string): number {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32bit integer
    }
    return Math.abs(hash);
  }
}
```

#### **Caching Strategy**
```typescript
class EnhancedCacheManager {
  private redis: Redis;
  private localCache: Map<string, CacheEntry> = new Map();
  private cacheConfig: CacheConfig;
  
  constructor(config: CacheConfig) {
    this.redis = new Redis(config.redis);
    this.cacheConfig = config;
    
    // Start local cache cleanup
    setInterval(() => this.cleanupLocalCache(), 60000); // Every minute
  }
  
  async get<T>(key: string): Promise<T | null> {
    // Try local cache first (L1 cache)
    const localEntry = this.localCache.get(key);
    if (localEntry && !this.isExpired(localEntry)) {
      return localEntry.value as T;
    }
    
    // Try Redis cache (L2 cache)
    try {
      const value = await this.redis.get(key);
      if (value !== null) {
        const parsedValue = JSON.parse(value) as T;
        
        // Store in local cache for faster subsequent access
        this.localCache.set(key, {
          value: parsedValue,
          expiresAt: Date.now() + this.cacheConfig.localTtl
        });
        
        return parsedValue;
      }
    } catch (error) {
      // Redis might be down, continue without cache
      console.warn('Redis cache error:', error);
    }
    
    return null;
  }
  
  async set<T>(key: string, value: T, ttl?: number): Promise<void> {
    const expiresAt = Date.now() + (ttl || this.cacheConfig.defaultTtl);
    
    // Store in local cache
    this.localCache.set(key, { value, expiresAt });
    
    // Store in Redis with TTL
    try {
      await this.redis.setex(
        key,
        Math.floor((expiresAt - Date.now()) / 1000),
        JSON.stringify(value)
      );
    } catch (error) {
      console.warn('Failed to set Redis cache:', error);
    }
  }
  
  async getOrSet<T>(
    key: string,
    fetcher: () => Promise<T>,
    ttl?: number
  ): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached !== null) {
      return cached;
    }
    
    // Fetch fresh data
    const value = await fetcher();
    
    // Cache the result
    await this.set(key, value, ttl);
    
    return value;
  }
  
  async invalidate(key: string): Promise<void> {
    this.localCache.delete(key);
    await this.redis.del(key);
  }
  
  async invalidatePattern(pattern: string): Promise<void> {
    // Delete from local cache
    for (const key of this.localCache.keys()) {
      if (key.match(new RegExp(pattern))) {
        this.localCache.delete(key);
      }
    }
    
    // Delete from Redis
    const keys = await this.redis.keys(pattern);
    if (keys.length > 0) {
      await this.redis.del(...keys);
    }
  }
  
  private cleanupLocalCache(): void {
    const now = Date.now();
    for (const [key, entry] of this.localCache.entries()) {
      if (this.isExpired(entry)) {
        this.localCache.delete(key);
      }
    }
  }
  
  private isExpired(entry: CacheEntry): boolean {
    return Date.now() > entry.expiresAt;
  }
}

// Cache warming strategy
class CacheWarmer {
  constructor(private cache: EnhancedCacheManager) {}
  
  async warmRideCache(rideId: string): Promise<void> {
    // Pre-fetch ride data that's likely to be accessed
    const ride = await rideRepository.findById(rideId);
    if (ride) {
      await this.cache.set(`ride:${rideId}`, ride, 300); // 5 minutes
      
      // Also cache related data
      await Promise.all([
        this.cache.set(`user:${ride.riderId}`, 
          await userRepository.findById(ride.riderId), 600),
        
        ride.driverId && this.cache.set(`user:${ride.driverId}`,
          await userRepository.findById(ride.driverId), 600),
        
        this.cache.set(`location:ride:${rideId}`,
          await locationRepository.getRideLocations(rideId), 300)
      ]);
    }
  }
  
  async warmDriverCache(driverId: string): Promise<void> {
    // Pre-fetch driver data and their active rides
    const [driver, activeRides] = await Promise.all([
      userRepository.findById(driverId),
      rideRepository.findActiveRidesByDriver(driverId)
    ]);
    
    if (driver) {
      await this.cache.set(`driver:${driverId}`, driver, 600);
      
      // Cache active rides
      for (const ride of activeRides) {
        await this.warmRideCache(ride.id);
      }
    }
  }
  
  async warmPopularRoutes(): Promise<void> {
    // Cache popular routes based on historical data
    const popularRoutes = await analyticsRepository.getPopularRoutes(10);
    
    for (const route of popularRoutes) {
      const cacheKey = `route:${route.origin}:${route.destination}`;
      await this.cache.set(cacheKey, {
        distance: route.distance,
        duration: route.duration,
        fareEstimate: route.averageFare
      }, 3600); // 1 hour
    }
  }
}
```

---

## **9. ENHANCED DEVELOPMENT WORKFLOW & ROADMAP**

### **9.1 Phase 1: Core MVP (Weeks 1-4) - Enhanced**

#### **Week 1: Foundation & Setup**
```bash
# Day 1-2: Project Initialization
├── Initialize monorepo with pnpm workspaces
├── Setup TypeScript configuration for all services
├── Configure ESLint, Prettier, and Husky for code quality
├── Setup CI/CD pipeline with GitHub Actions
├── Create Docker development environment
├── Initialize database schemas with Prisma

# Day 3-4: Authentication & User Service
├── Implement User Service with PostgreSQL
├── Setup JWT authentication with refresh tokens
├── Create user registration and login endpoints
├── Implement phone verification (mock for development)
├── Setup role-based access control (rider/driver/admin)

# Day 5-7: Basic Ride Service
├── Implement Ride Service with PostgreSQL
├── Create ride request and status management
├── Implement basic fare calculation
├── Setup WebSocket server for real-time updates
├── Create basic matching algorithm (proximity-based)
```

#### **Week 2: Frontend Foundation**
```bash
# Day 1-3: React Application Setup
├── Initialize React app with TypeScript and Vite
├── Setup state management with Zustand
├── Configure routing with React Router v6
├── Implement authentication flow
├── Setup Tailwind CSS with neomorphic design system

# Day 4-5: Rider Interface
├── Create ride request flow
├── Implement location search with Google Maps
├── Create basic map interface
├── Implement ride status tracking

# Day 6-7: Driver Interface
├── Create driver registration flow
├── Implement driver dashboard
├── Create ride request acceptance flow
├── Implement basic navigation
```

#### **Week 3: Core Features & Integration**
```bash
# Day 1-2: Payment Service Integration
├── Implement cash payment flow
├── Create transaction recording
├── Implement basic commission calculation
├── Setup receipt generation

# Day 3-4: Real-time Features
├── Enhance WebSocket implementation
├── Implement live location tracking
├── Create in-app notifications
├── Setup push notifications (mock)

# Day 5-6: Testing & Quality
├── Write unit tests for all services
├── Implement integration tests for APIs
├── Setup end-to-end testing with Cypress
├── Implement error tracking with Sentry

# Day 7: Documentation & Deployment
├── Create API documentation with Swagger
├── Setup development environment documentation
├── Deploy to staging environment
├── Conduct initial load testing
```

#### **Week 4: Polish & MVP Launch**
```bash
# Day 1-3: UI/UX Polish
├── Refine neomorphic design system
├── Implement animations and micro-interactions
├── Optimize mobile responsiveness
├── Improve loading states and error handling

# Day 4-5: Performance Optimization
├── Implement code splitting and lazy loading
├── Optimize database queries
├── Setup Redis caching for frequently accessed data
├── Implement image optimization

# Day 6-7: MVP Launch Preparation
├── Conduct security audit
├── Perform load testing
├── Create user onboarding flow
├── Prepare MVP launch checklist
├── Deploy to production environment
```

### **9.2 Phase 2: Enhanced Experience (Weeks 5-8)**

#### **Week 5: Advanced Features**
```bash
# Day 1-2: Enhanced Matching Algorithm
├── Implement multi-criteria matching (rating, acceptance rate)
├── Add driver preferences and ride type matching
├── Implement surge pricing algorithm

# Day 3-4: Advanced Payment Features
├── Implement digital wallet system
├── Add support for multiple payment methods
├── Create payout scheduling for drivers
├── Implement transaction dispute handling

# Day 5-7: Enhanced User Experience
├── Implement ride scheduling
├── Add favorite locations and recent destinations
├── Create ride sharing (carpool) functionality
├── Implement advanced ride preferences
```

#### **Week 6: Analytics & Insights**
```bash
# Day 1-2: Analytics Service
├── Implement event tracking system
├── Create real-time dashboard for business metrics
├── Setup data pipeline for analytics
├── Implement driver performance analytics

# Day 3-4: User Insights
├── Create ride history with filters and search
├── Implement earnings analytics for drivers
├── Add spending insights for riders
├── Create personalized recommendations

# Day 5-7: Admin Panel
├── Create comprehensive admin dashboard
├── Implement user management system
├── Add ride monitoring and intervention tools
├── Create reporting and analytics views
```

#### **Week 7: Safety & Security**
```bash
# Day 1-2: Enhanced Safety Features
├── Implement SOS/emergency button
├── Add ride sharing with trusted contacts
├── Create incident reporting system
├── Implement real-time safety checks

# Day 3-4: Advanced Security
├── Implement multi-factor authentication
├── Add device management and suspicious activity detection
├── Enhance data encryption for sensitive information
├── Implement audit logging for all actions

# Day 5-7: Compliance & Privacy
├── Implement GDPR compliance features
├── Add data export and deletion functionality
├── Create privacy settings and consent management
├── Implement age verification system
```

#### **Week 8: Performance & Scalability**
```bash
# Day 1-2: Database Optimization
├── Implement database indexing strategy
├── Add query optimization and caching
├── Setup database replication for read scalability
├── Implement connection pooling

# Day 3-4: Microservices Optimization
├── Implement API gateway with rate limiting
├── Add circuit breaker pattern for service resilience
├── Setup service discovery and load balancing
├── Implement distributed tracing

# Day 5-7: Infrastructure Enhancement
├── Setup container orchestration with Kubernetes
├── Implement auto-scaling for services
├── Add comprehensive monitoring with Prometheus/Grafana
├── Setup log aggregation with ELK stack
```

### **9.3 Phase 3: Scale & Optimize (Weeks 9-12)**

#### **Week 9: Advanced Features & Integration**
```bash
# Day 1-2: Third-party Integrations
├── Integrate with external mapping services (alternative to Google Maps)
├── Add payment gateway integrations (Stripe, PayPal)
├── Implement SMS/email service integrations
├── Add social media sharing and authentication

# Day 3-4: Enterprise Features
├── Implement business accounts and corporate billing
├── Add API for third-party integrations
├── Create white-label solution for partners
├── Implement advanced reporting for businesses

# Day 5-7: Localization & Internationalization
├── Implement multi-language support
├── Add currency and regional adaptations
├── Create region-specific features and compliance
├── Implement timezone handling
```

#### **Week 10: Advanced Analytics & ML**
```bash
# Day 1-2: Machine Learning Integration
├── Implement demand prediction algorithm
├── Add dynamic pricing optimization
├── Create driver allocation optimization
├── Implement route optimization with ML

# Day 3-4: Advanced Business Intelligence
├── Create predictive analytics dashboard
├── Implement anomaly detection for fraud prevention
├── Add customer lifetime value prediction
├── Create churn prediction and prevention system

# Day 5-7: Real-time Analytics
├── Implement streaming analytics pipeline
├── Add real-time monitoring of key metrics
├── Create automated alerting system
├── Implement A/B testing framework
```

#### **Week 11: Platform Ecosystem**
```bash
# Day 1-2: Developer Platform
├── Create public API with documentation
├── Implement webhook system for events
├── Add SDK for third-party developers
├── Create developer portal and sandbox

# Day 3-4: Partner Integration
├── Implement hotel/restaurant/airport partnerships
├── Add integration with travel booking platforms
├── Create affiliate and referral program
├── Implement co-branding features

# Day 5-7: Marketplace Features
├── Add vehicle rental integration
├── Implement package delivery service
├── Create food/grocery delivery integration
├── Add premium vehicle subscription
```

#### **Week 12: Production Excellence**
```bash
# Day 1-2: Reliability & Resilience
├── Implement disaster recovery plan
├── Add multi-region deployment
├── Setup database backup and recovery
├── Implement zero-downtime deployment

# Day 3-4: Advanced Monitoring
├── Implement synthetic monitoring
├── Add real-user monitoring (RUM)
├── Create SLA/SLO tracking
├── Implement cost optimization monitoring

# Day 5-7: Final Polish & Launch
├── Conduct comprehensive security audit
├── Perform final performance testing
├── Create production deployment checklist
├── Launch full platform to public
```

### **9.4 Enhanced Testing Strategy**

#### **Test Automation Framework**
```typescript
// Comprehensive test suite structure
describe('Ride Service', () => {
  describe('Ride Request Flow', () => {
    beforeEach(async () => {
      await setupTestDatabase();
      await seedTestData();
    });
    
    afterEach(async () => {
      await cleanupTestDatabase();
    });
    
    test('should create ride request successfully', async () => {
      const request = createMockRideRequest();
      const ride = await rideService.requestRide(request);
      
      expect(ride).toMatchObject({
        riderId: request.riderId,
        status: 'requested',
        paymentMethod: 'cash'
      });
      
      // Verify events were emitted
      expect(eventBus.emit).toHaveBeenCalledWith('ride.requested', expect.anything());
    });
    
    test('should prevent duplicate active rides for rider', async () => {
      const request = createMockRideRequest();
      await rideService.requestRide(request);
      
      await expect(rideService.requestRide(request))
        .rejects.toThrow('User already has an active ride');
    });
    
    test('should match ride with nearest available driver', async () => {
      const request = createMockRideRequest();
      const ride = await rideService.requestRide(request);
      
      // Mock available drivers
      const mockDrivers = createMockDriversNearLocation(request.pickupLocation);
      jest.spyOn(locationService, 'getAvailableDrivers').mockResolvedValue(mockDrivers);
      
      await rideService.matchRide(ride.id, mockDrivers[0].id);
      
      const updatedRide = await rideRepository.findById(ride.id);
      expect(updatedRise?.driverId).toBe(mockDrivers[0].id);
      expect(updatedRide?.status).toBe('matched');
    });
  });
  
  describe('Fare Calculation', () => {
    test('should calculate fare based on distance and time', async () => {
      const distance = 10; // km
      const duration = 20; // minutes
      
      const fare = await fareCalculator.calculate({
        distance,
        duration,
        rideType: 'standard'
      });
      
      expect(fare).toMatchObject({
        baseFare: 2.5,
        distanceFare: distance * 1.5,
        timeFare: duration * 0.25,
        total: expect.any(Number)
      });
    });
    
    test('should apply surge pricing during peak hours', async () => {
      const mockPeakHour = new Date('2024-01-01T08:00:00Z');
      jest.spyOn(Date, 'now').mockReturnValue(mockPeakHour.getTime());
      
      jest.spyOn(analyticsService, 'getDemandSupplyRatio')
        .mockResolvedValue(2.5); // High demand
      
      const fare = await fareCalculator.calculate({
        distance: 10,
        duration: 20,
        rideType: 'standard'
      });
      
      expect(fare.surgeMultiplier).toBeGreaterThan(1);
      expect(fare.total).toBeGreaterThan(fare.subtotal * 1);
    });
  });
  
  describe('Error Handling', () => {
    test('should handle database connection errors', async () => {
      jest.spyOn(database, 'query').mockRejectedValue(new Error('Database connection failed'));
      
      await expect(rideService.requestRide(createMockRideRequest()))
        .rejects.toThrow('Service temporarily unavailable');
    });
    
    test('should handle external API failures gracefully', async () => {
      jest.spyOn(googleMapsService, 'calculateRoute')
        .mockRejectedValue(new Error('Maps API unavailable'));
      
      // Should use cached route or fallback calculation
      const fare = await fareCalculator.calculate({
        distance: 10,
        duration: 20,
        rideType: 'standard'
      });
      
      expect(fare).toBeDefined();
    });
  });
});

// Performance testing
describe('Performance Tests', () => {
  test('should handle 1000 concurrent ride requests', async () => {
    const requests = Array.from({ length: 1000 }, (_, i) => 
      createMockRideRequest(`rider-${i}`)
    );
    
    const startTime = Date.now();
    
    const results = await Promise.allSettled(
      requests.map(req => rideService.requestRide(req))
    );
    
    const endTime = Date.now();
    const duration = endTime - startTime;
    
    // Should complete within 30 seconds
    expect(duration).toBeLessThan(30000);
    
    // At least 95% success rate
    const successful = results.filter(r => r.status === 'fulfilled');
    expect(successful.length / results.length).toBeGreaterThan(0.95);
  });
  
  test('should maintain <200ms response time under load', async () => {
    const request = createMockRideRequest();
    
    // Warm up
    await rideService.requestRide(request);
    
    const responseTimes = [];
    
    for (let i = 0; i < 100; i++) {
      const start = Date.now();
      await rideService.requestRide({ ...request, riderId: `rider-${i}` });
      responseTimes.push(Date.now() - start);
    }
    
    const average = responseTimes.reduce((a, b) => a + b) / responseTimes.length;
    const p95 = responseTimes.sort((a, b) => a - b)[Math.floor(responseTimes.length * 0.95)];
    
    expect(average).toBeLessThan(200);
    expect(p95).toBeLessThan(300);
  });
});

// Security testing
describe('Security Tests', () => {
  test('should prevent SQL injection in ride queries', async () => {
    const maliciousInput = "1; DROP TABLE users; --";
    
    await expect(
      rideRepository.findByRiderId(maliciousInput)
    ).rejects.toThrow();
    
    // Verify users table still exists
    const users = await userRepository.findAll();
    expect(users).toBeDefined();
  });
  
  test('should validate and sanitize all user inputs', async () => {
    const maliciousRequest = {
      riderId: 'valid-id',
      pickupLocation: {
        latitude: 40.7128,
        longitude: 74.0060
      },
      dropoffLocation: {
        latitude: 40.7128,
        longitude: 74.0060
      },
      // Malicious payload
      metadata: {
        script: '<script>alert("xss")</script>',
        sql: "'; DROP TABLE rides; --"
      }
    };
    
    const ride = await rideService.requestRide(maliciousRequest as any);
    
    // Should sanitize malicious input
    expect(ride.metadata.script).not.toContain('<script>');
    expect(ride.metadata.sql).not.toContain('DROP TABLE');
  });
  
  test('should enforce rate limiting on API endpoints', async () => {
    const requests = Array.from({ length: 150 }, () =>
      fetch('/api/v1/rides', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer test-token' },
        body: JSON.stringify(createMockRideRequest())
      })
    );
    
    const responses = await Promise.all(requests);
    const rateLimited = responses.filter(r => r.status === 429);
    
    // Should rate limit after 100 requests
    expect(rateLimited.length).toBeGreaterThan(0);
  });
});

// End-to-end testing with Cypress
describe('E2E: Ride Request Flow', () => {
  beforeEach(() => {
    cy.intercept('POST', '/api/v1/auth/login').as('login');
    cy.intercept('POST', '/api/v1/rides').as('requestRide');
    cy.intercept('GET', '/api/v1/rides/*').as('getRide');
    
    cy.visit('/');
  });
  
  it('should complete full ride request flow', () => {
    // Login as rider
    cy.get('[data-testid="login-button"]').click();
    cy.get('[data-testid="phone-input"]').type('+1234567890');
    cy.get('[data-testid="password-input"]').type('password123');
    cy.get('[data-testid="submit-login"]').click();
    
    cy.wait('@login').its('response.statusCode').should('eq', 200);
    
    // Request ride
    cy.get('[data-testid="pickup-input"]').type('Times Square');
    cy.get('[data-testid="suggestion-0"]').click();
    
    cy.get('[data-testid="dropoff-input"]').type('Central Park');
    cy.get('[data-testid="suggestion-0"]').click();
    
    cy.get('[data-testid="request-ride-button"]').click();
    
    cy.wait('@requestRide').its('response.statusCode').should('eq', 201);
    
    // Wait for driver match
    cy.get('[data-testid="searching-drivers"]').should('be.visible');
    
    cy.wait('@getRide', { timeout: 30000 }).then((interception) => {
      expect(interception.response?.body.status).to.equal('matched');
    });
    
    // Verify driver details
    cy.get('[data-testid="driver-name"]').should('be.visible');
    cy.get('[data-testid="vehicle-details"]').should('be.visible');
    cy.get('[data-testid="eta-display"]').should('be.visible');
    
    // Track ride progress
    cy.get('[data-testid="driver-marker"]').should('be.visible');
    
    // Complete ride
    cy.get('[data-testid="complete-ride-button"]', { timeout: 60000 }).click();
    
    // Make payment
    cy.get('[data-testid="cash-payment-button"]').click();
    cy.get('[data-testid="confirm-payment"]').click();
    
    // Rate driver
    cy.get('[data-testid="rating-5"]').click();
    cy.get('[data-testid="submit-rating"]').click();
    
    // Verify completion
    cy.get('[data-testid="ride-completed"]').should('be.visible');
    cy.get('[data-testid="receipt-download"]').should('be.visible');
  });
  
  it('should handle ride cancellation', () => {
    // Login and request ride
    cy.loginAsRider();
    cy.requestRide();
    
    // Cancel before driver accepts
    cy.get('[data-testid="cancel-ride-button"]').click();
    cy.get('[data-testid="confirm-cancel"]').click();
    
    // Verify cancellation
    cy.get('[data-testid="cancellation-fee"]').should('be.visible');
    cy.get('[data-testid="ride-cancelled"]').should('be.visible');
  });
  
  it('should handle payment failure', () => {
    // Mock payment failure
    cy.intercept('POST', '/api/v1/payments/process', {
      statusCode: 402,
      body: { error: 'Payment failed' }
    }).as('paymentFailed');
    
    cy.loginAsRider();
    cy.completeRide();
    
    cy.wait('@paymentFailed');
    
    // Verify error handling
    cy.get('[data-testid="payment-error"]').should('be.visible');
    cy.get('[data-testid="retry-payment"]').should('be.visible');
  });
});
```

#### **Load Testing Strategy**
```typescript
// Load testing with k6
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate } from 'k6/metrics';

export const options = {
  stages: [
    { duration: '2m', target: 100 },  // Ramp up to 100 users
    { duration: '5m', target: 100 },  // Stay at 100 users
    { duration: '2m', target: 200 },  // Ramp up to 200 users
    { duration: '5m', target: 200 },  // Stay at 200 users
    { duration: '2m', target: 0 },    // Ramp down to 0 users
  ],
  thresholds: {
    http_req_duration: ['p(95)<500'], // 95% of requests < 500ms
    http_req_failed: ['rate<0.01'],   // Less than 1% failures
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
let authToken = '';

export function setup() {
  // Login to get auth token
  const loginRes = http.post(`${BASE_URL}/api/v1/auth/login`, {
    phone: '+1234567890',
    password: 'test123',
  });
  
  authToken = loginRes.json('accessToken');
  
  return { authToken };
}

export default function (data) {
  const params = {
    headers: {
      'Authorization': `Bearer ${data.authToken}`,
      'Content-Type': 'application/json',
    },
  };
  
  // Test ride request
  const rideRequest = {
    pickupLocation: {
      latitude: 40.7128 + (Math.random() * 0.01 - 0.005),
      longitude: 74.0060 + (Math.random() * 0.01 - 0.005),
    },
    dropoffLocation: {
      latitude: 40.7580 + (Math.random() * 0.01 - 0.005),
      longitude: 73.9855 + (Math.random() * 0.01 - 0.005),
    },
    paymentMethod: 'cash',
  };
  
  const rideRes = http.post(
    `${BASE_URL}/api/v1/rides`,
    JSON.stringify(rideRequest),
    params
  );
  
  check(rideRes, {
    'ride request created': (r) => r.status === 201,
    'response time < 500ms': (r) => r.timings.duration < 500,
  });
  
  if (rideRes.status === 201) {
    const rideId = rideRes.json('id');
    
    // Test ride status check
    const statusRes = http.get(
      `${BASE_URL}/api/v1/rides/${rideId}`,
      params
    );
    
    check(statusRes, {
      'ride status retrieved': (r) => r.status === 200,
    });
    
    // Simulate ride completion after random delay
    sleep(Math.random() * 5 + 1);
    
    // Cancel ride (to clean up)
    const cancelRes = http.post(
      `${BASE_URL}/api/v1/rides/${rideId}/cancel`,
      JSON.stringify({ reason: 'load test' }),
      params
    );
    
    check(cancelRes, {
      'ride cancelled': (r) => r.status === 200,
    });
  }
  
  sleep(1);
}

// WebSocket load testing
import ws from 'k6/ws';
import { Trend } from 'k6/metrics';

const locationUpdateDuration = new Trend('ws_location_update_duration');

export function wsTest() {
  const url = `${BASE_URL.replace('http', 'ws')}/ws?token=${authToken}`;
  
  ws.connect(url, null, function (socket) {
    socket.on('open', function open() {
      console.log('WebSocket connected');
      
      // Send location updates every second
      const interval = setInterval(() => {
        const start = Date.now();
        
        socket.send(JSON.stringify({
          type: 'location:update',
          payload: {
            latitude: 40.7128 + (Math.random() * 0.001 - 0.0005),
            longitude: 74.0060 + (Math.random() * 0.001 - 0.0005),
            accuracy: 10,
            timestamp: new Date().toISOString(),
          },
        }));
        
        locationUpdateDuration.add(Date.now() - start);
      }, 1000);
      
      // Close after 30 seconds
      setTimeout(() => {
        clearInterval(interval);
        socket.close();
      }, 30000);
    });
    
    socket.on('message', function (message) {
      const data = JSON.parse(message);
      
      if (data.type === 'driver:location') {
        // Received location update from server
        console.log('Received driver location update');
      }
    });
    
    socket.on('close', function () {
      console.log('WebSocket disconnected');
    });
    
    socket.on('error', function (e) {
      console.log('WebSocket error:', e);
    });
  });
}
```

---

## **10. ENHANCED DEPLOYMENT & OPERATIONS**

### **10.1 Production Deployment Architecture**

#### **Kubernetes Configuration**
```yaml
# Production Kubernetes deployment
apiVersion: apps/v1
kind: Deployment
metadata:
  name: user-service
  namespace: ride-sharing
spec:
  replicas: 3
  selector:
    matchLabels:
      app: user-service
  template:
    metadata:
      labels:
        app: user-service
    spec:
      containers:
      - name: user-service
        image: registry.rideapp.com/user-service:${IMAGE_TAG}
        ports:
        - containerPort: 3001
        env:
        - name: NODE_ENV
          value: "production"
        - name: DATABASE_URL
          valueFrom:
            secretKeyRef:
              name: database-secrets
              key: user-db-url
        - name: REDIS_URL
          valueFrom:
            secretKeyRef:
              name: redis-secrets
              key: redis-url
        resources:
          requests:
            memory: "256Mi"
            cpu: "250m"
          limits:
            memory: "512Mi"
            cpu: "500m"
        livenessProbe:
          httpGet:
            path: /health
            port: 3001
          initialDelaySeconds: 30
          periodSeconds: 10
        readinessProbe:
          httpGet:
            path: /health/ready
            port: 3001
          initialDelaySeconds: 5
          periodSeconds: 5
---
apiVersion: v1
kind: Service
metadata:
  name: user-service
  namespace: ride-sharing
spec:
  selector:
    app: user-service
  ports:
  - port: 80
    targetPort: 3001
  type: ClusterIP
---
# Horizontal Pod Autoscaler
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: user-service-hpa
  namespace: ride-sharing
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: user-service
  minReplicas: 2
  maxReplicas: 10
  metrics:
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: 70
  - type: Resource
    resource:
      name: memory
      target:
        type: Utilization
        averageUtilization: 80
```

#### **Infrastructure as Code (Terraform)**
```hcl
# AWS infrastructure configuration
provider "aws" {
  region = var.aws_region
}

# VPC Configuration
module "vpc" {
  source = "terraform-aws-modules/vpc/aws"
  
  name = "ride-sharing-vpc"
  cidr = "10.0.0.0/16"
  
  azs             = ["us-east-1a", "us-east-1b", "us-east-1c"]
  private_subnets = ["10.0.1.0/24", "10.0.2.0/24", "10.0.3.0/24"]
  public_subnets  = ["10.0.101.0/24", "10.0.102.0/24", "10.0.103.0/24"]
  
  enable_nat_gateway = true
  single_nat_gateway = true
  
  tags = {
    Environment = "production"
    Application = "ride-sharing"
  }
}

# EKS Cluster
module "eks" {
  source = "terraform-aws-modules/eks/aws"
  
  cluster_name    = "ride-sharing-cluster"
  cluster_version = "1.24"
  
  vpc_id     = module.vpc.vpc_id
  subnet_ids = module.vpc.private_subnets
  
  cluster_endpoint_private_access = true
  cluster_endpoint_public_access  = true
  
  node_groups = {
    main = {
      desired_capacity = 3
      max_capacity     = 10
      min_capacity     = 1
      
      instance_types = ["t3.medium"]
      capacity_type  = "SPOT"
      
      k8s_labels = {
        Environment = "production"
        Application = "ride-sharing"
      }
    }
  }
  
  tags = {
    Environment = "production"
    Application = "ride-sharing"
  }
}

# RDS PostgreSQL
module "db" {
  source = "terraform-aws-modules/rds/aws"
  
  identifier = "ride-sharing-db"
  
  engine               = "postgres"
  engine_version       = "14"
  family               = "postgres14"
  major_engine_version = "14"
  instance_class       = "db.t3.medium"
  
  allocated_storage     = 100
  max_allocated_storage = 500
  
  db_name  = "rides"
  username = var.db_username
  password = var.db_password
  port     = 5432
  
  multi_az               = true
  db_subnet_group_name   = module.vpc.database_subnet_group
  vpc_security_group_ids = [module.vpc.default_security_group_id]
  
  maintenance_window = "Mon:00:00-Mon:03:00"
  backup_window      = "03:00-06:00"
  
  backup_retention_period = 7
  skip_final_snapshot     = false
  
  tags = {
    Environment = "production"
    Application = "ride-sharing"
  }
}

# Redis ElastiCache
resource "aws_elasticache_cluster" "redis" {
  cluster_id           = "ride-sharing-redis"
  engine              = "redis"
  node_type           = "cache.t3.micro"
  num_cache_nodes     = 1
  parameter_group_name = "default.redis6.x"
  port                = 6379
  
  subnet_group_name = aws_elasticache_subnet_group.redis.name
  security_group_ids = [aws_security_group.redis.id]
  
  tags = {
    Environment = "production"
    Application = "ride-sharing"
  }
}
```

### **10.2 Monitoring & Observability**

#### **Prometheus Configuration**
```yaml
# Prometheus monitoring configuration
global:
  scrape_interval: 15s
  evaluation_interval: 15s

alerting:
  alertmanagers:
    - static_configs:
        - targets: ['alertmanager:9093']

rule_files:
  - "alerts/*.yml"

scrape_configs:
  - job_name: 'kubernetes-pods'
    kubernetes_sd_configs:
      - role: pod
    relabel_configs:
      - source_labels: [__meta_kubernetes_pod_annotation_prometheus_io_scrape]
        action: keep
        regex: true
      - source_labels: [__meta_kubernetes_pod_annotation_prometheus_io_path]
        action: replace
        target_label: __metrics_path__
        regex: (.+)
      - source_labels: [__address__, __meta_kubernetes_pod_annotation_prometheus_io_port]
        action: replace
        regex: ([^:]+)(?::\d+)?;(\d+)
        replacement: $1:$2
        target_label: __address__
      - action: labelmap
        regex: __meta_kubernetes_pod_label_(.+)
      - source_labels: [__meta_kubernetes_namespace]
        action: replace
        target_label: namespace
      - source_labels: [__meta_kubernetes_pod_name]
        action: replace
        target_label: pod

  - job_name: 'user-service'
    static_configs:
      - targets: ['user-service:3001']
    metrics_path: /metrics

  - job_name: 'ride-service'
    static_configs:
      - targets: ['ride-service:3002']
    metrics_path: /metrics

  - job_name: 'postgres'
    static_configs:
      - targets: ['postgres-exporter:9187']
    
  - job_name: 'redis'
    static_configs:
      - targets: ['redis-exporter:9121']

# Alert rules
groups:
  - name: ride-sharing-alerts
    rules:
      - alert: HighErrorRate
        expr: rate(http_requests_total{status=~"5.."}[5m]) / rate(http_requests_total[5m]) > 0.05
        for: 5m
        labels:
          severity: critical
        annotations:
          summary: "High error rate detected"
          description: "Error rate is {{ $value }} for service {{ $labels.service }}"
          
      - alert: HighLatency
        expr: histogram_quantile(0.95, rate(http_request_duration_seconds_bucket[5m])) > 1
        for: 10m
        labels:
          severity: warning
        annotations:
          summary: "High latency detected"
          description: "95th percentile latency is {{ $value }}s for service {{ $labels.service }}"
          
      - alert: ServiceDown
        expr: up == 0
        for: 1m
        labels:
          severity: critical
        annotations:
          summary: "Service {{ $labels.instance }} is down"
          description: "Service {{ $labels.job }} on {{ $labels.instance }} has been down for more than 1 minute"
```

#### **Application Metrics Collection**
```typescript
// Enhanced metrics collection in services
class MetricsCollector {
  private registry: prometheus.Registry;
  
  constructor() {
    this.registry = new prometheus.Registry();
    
    // Define metrics
    this.registerMetrics();
  }
  
  private registerMetrics(): void {
    // HTTP metrics
    const httpRequestsTotal = new prometheus.Counter({
      name: 'http_requests_total',
      help: 'Total HTTP requests',
      labelNames: ['method', 'path', 'status']
    });
    
    const httpRequestDuration = new prometheus.Histogram({
      name: 'http_request_duration_seconds',
      help: 'HTTP request duration in seconds',
      labelNames: ['method', 'path', 'status'],
      buckets: [0.1, 0.5, 1, 2, 5]
    });
    
    // Business metrics
    const rideRequestsTotal = new prometheus.Counter({
      name: 'ride_requests_total',
      help: 'Total ride requests',
      labelNames: ['status']
    });
    
    const rideDuration = new prometheus.Histogram({
      name: 'ride_duration_minutes',
      help: 'Ride duration in minutes',
      labelNames: ['ride_type'],
      buckets: [5, 10, 15, 20, 30, 45, 60]
    });
    
    const fareAmount = new prometheus.Histogram({
      name: 'fare_amount',
      help: 'Ride fare amount',
      labelNames: ['ride_type'],
      buckets: [5, 10, 15, 20, 30, 50, 100]
    });
    
    // Database metrics
    const databaseQueriesTotal = new prometheus.Counter({
      name: 'database_queries_total',
      help: 'Total database queries',
      labelNames: ['operation', 'table']
    });
    
    const databaseQueryDuration = new prometheus.Histogram({
      name: 'database_query_duration_seconds',
      help: 'Database query duration in seconds',
      labelNames: ['operation', 'table'],
      buckets: [0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1]
    });
    
    // Cache metrics
    const cacheHitsTotal = new prometheus.Counter({
      name: 'cache_hits_total',
      help: 'Total cache hits',
      labelNames: ['cache_type']
    });
    
    const cacheMissesTotal = new prometheus.Counter({
      name: 'cache_misses_total',
      help: 'Total cache misses',
      labelNames: ['cache_type']
    });
    
    // Register all metrics
    [
      httpRequestsTotal,
      httpRequestDuration,
      rideRequestsTotal,
      rideDuration,
      fareAmount,
      databaseQueriesTotal,
      databaseQueryDuration,
      cacheHitsTotal,
      cacheMissesTotal
    ].forEach(metric => this.registry.registerMetric(metric));
  }
  
  // Middleware to collect HTTP metrics
  httpMetricsMiddleware(req: Request, res: Response, next: NextFunction): void {
    const start = Date.now();
    
    res.on('finish', () => {
      const duration = (Date.now() - start) / 1000;
      
      httpRequestsTotal.inc({
        method: req.method,
        path: req.path,
        status: res.statusCode
      });
      
      httpRequestDuration.observe({
        method: req.method,
        path: req.path,
        status: res.statusCode
      }, duration);
    });
    
    next();
  }
  
  // Method to record ride metrics
  recordRideRequest(rideId: string, rideType: string): void {
    rideRequestsTotal.inc({ status: 'requested' });
  }
  
  recordRideCompletion(ride: Ride): void {
    const duration = (ride.timestamps.completedAt!.getTime() - 
                     ride.timestamps.startedAt!.getTime()) / (1000 * 60);
    
    rideDuration.observe({ ride_type: rideType }, duration);
    fareAmount.observe({ ride_type: rideType }, ride.fare.total);
  }
  
  // Method to record cache metrics
  recordCacheHit(cacheType: string): void {
    cacheHitsTotal.inc({ cache_type: cacheType });
  }
  
  recordCacheMiss(cacheType: string): void {
    cacheMissesTotal.inc({ cache_type: cacheType });
  }
  
  async getMetrics(): Promise<string> {
    return this.registry.metrics();
  }
}
```

#### **Logging Strategy**
```typescript
// Structured logging with context
class StructuredLogger {
  private logger: winston.Logger;
  
  constructor() {
    this.logger = winston.createLogger({
      level: process.env.LOG_LEVEL || 'info',
      format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.errors({ stack: true }),
        winston.format.json()
      ),
      defaultMeta: { service: 'ride-service' },
      transports: [
        new winston.transports.Console({
          format: winston.format.combine(
            winston.format.colorize(),
            winston.format.simple()
          )
        }),
        new winston.transports.File({ 
          filename: 'logs/error.log', 
          level: 'error' 
        }),
        new winston.transports.File({ 
          filename: 'logs/combined.log' 
        })
      ]
    });
    
    // Add request ID to logs
    this.addRequestId();
  }
  
  private addRequestId(): void {
    const requestId = () => {
      return { 
        requestId: cls.get('requestId') || 'no-request-id' 
      };
    };
    
    this.logger.defaultMeta = Object.assign(
      this.logger.defaultMeta || {},
      requestId()
    );
  }
  
  info(message: string, meta?: any): void {
    this.logger.info(message, meta);
  }
  
  error(message: string, error?: Error, meta?: any): void {
    this.logger.error(message, { 
      error: {
        message: error?.message,
        stack: error?.stack,
        name: error?.name
      },
      ...meta 
    });
  }
  
  warn(message: string, meta?: any): void {
    this.logger.warn(message, meta);
  }
  
  debug(message: string, meta?: any): void {
    this.logger.debug(message, meta);
  }
  
  // Business-specific logging methods
  logRideRequest(rideId: string, riderId: string, pickup: GeoPoint): void {
    this.info('Ride requested', {
      event: 'ride.requested',
      rideId,
      riderId,
      pickup,
      timestamp: new Date().toISOString()
    });
  }
  
  logRideMatch(rideId: string, driverId: string): void {
    this.info('Ride matched', {
      event: 'ride.matched',
      rideId,
      driverId,
      timestamp: new Date().toISOString()
    });
  }
  
  logRideCompletion(rideId: string, fare: number): void {
    this.info('Ride completed', {
      event: 'ride.completed',
      rideId,
      fare,
      timestamp: new Date().toISOString()
    });
  }
  
  logPayment(rideId: string, amount: number, method: string): void {
    this.info('Payment processed', {
      event: 'payment.processed',
      rideId,
      amount,
      method,
      timestamp: new Date().toISOString()
    });
  }
  
  // Error logging with context
  logRideError(rideId: string, error: Error, context?: any): void {
    this.error('Ride processing error', error, {
      event: 'ride.error',
      rideId,
      ...context
    });
  }
  
  logPaymentError(rideId: string, error: Error): void {
    this.error('Payment processing error', error, {
      event: 'payment.error',
      rideId
    });
  }
}

// Request logging middleware
const requestLogger = (logger: StructuredLogger) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const requestId = req.headers['x-request-id'] || generateId();
    
    // Store request ID in async local storage
    cls.set('requestId', requestId);
    
    const start = Date.now();
    
    // Log request
    logger.info('Request started', {
      event: 'request.start',
      method: req.method,
      url: req.url,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      requestId
    });
    
    // Log response
    res.on('finish', () => {
      const duration = Date.now() - start;
      
      logger.info('Request completed', {
        event: 'request.complete',
        method: req.method,
        url: req.url,
        status: res.statusCode,
        duration,
        requestId
      });
    });
    
    next();
  };
};
```

### **10.3 Disaster Recovery & Business Continuity**

#### **Backup Strategy**
```typescript
class BackupManager {
  private databases: DatabaseConfig[];
  private storage: StorageService;
  
  constructor(config: BackupConfig) {
    this.databases = config.databases;
    this.storage = new StorageService(config.storage);
  }
  
  async performBackup(): Promise<BackupResult[]> {
    const results: BackupResult[] = [];
    
    for (const dbConfig of this.databases) {
      try {
        const result = await this.backupDatabase(dbConfig);
        results.push(result);
      } catch (error) {
        results.push({
          database: dbConfig.name,
          success: false,
          error: error.message,
          timestamp: new Date()
        });
      }
    }
    
    return results;
  }
  
  private async backupDatabase(config: DatabaseConfig): Promise<BackupResult> {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `${config.name}-backup-${timestamp}.sql`;
    
    // Create database dump
    const dump = await this.createDatabaseDump(config);
    
    // Compress dump
    const compressed = await this.compressData(dump);
    
    // Upload to cloud storage
    const location = await this.storage.uploadBackup(
      `backups/${filename}.gz`,
      compressed
    );
    
    // Create backup record in database
    const backupRecord = await this.createBackupRecord({
      database: config.name,
      filename,
      size: compressed.length,
      location,
      checksum: this.calculateChecksum(compressed)
    });
    
    // Clean up old backups (keep last 30 days)
    await this.cleanupOldBackups(config.name);
    
    return {
      database: config.name,
      success: true,
      filename,
      location,
      size: compressed.length,
      backupId: backupRecord.id,
      timestamp: new Date()
    };
  }
  
  private async createDatabaseDump(config: DatabaseConfig): Promise<Buffer> {
    // Use pg_dump for PostgreSQL
    const { exec } = require('child_process');
    
    return new Promise((resolve, reject) => {
      const command = `pg_dump ${this.buildConnectionString(config)}`;
      
      exec(command, { maxBuffer: 1024 * 1024 * 10 }, (error, stdout, stderr) => {
        if (error) {
          reject(new Error(`Backup failed: ${stderr}`));
        } else {
          resolve(Buffer.from(stdout));
        }
      });
    });
  }
  
  private buildConnectionString(config: DatabaseConfig): string {
    return `postgresql://${config.username}:${config.password}@${config.host}:${config.port}/${config.database}`;
  }
  
  private async compressData(data: Buffer): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      zlib.gzip(data, (error, result) => {
        if (error) reject(error);
        else resolve(result);
      });
    });
  }
  
  private async createBackupRecord(backup: BackupMetadata): Promise<BackupRecord> {
    return backupRepository.create(backup);
  }
  
  private calculateChecksum(data: Buffer): string {
    return crypto.createHash('sha256').update(data).digest('hex');
  }
  
  private async cleanupOldBackups(database: string): Promise<void> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 30); // 30 days ago
    
    const oldBackups = await backupRepository.findOldBackups(database, cutoffDate);
    
    for (const backup of oldBackups) {
      // Delete from storage
      await this.storage.deleteBackup(backup.location);
      
      // Delete record
      await backupRepository.delete(backup.id);
    }
  }
  
  async restoreBackup(backupId: string): Promise<RestoreResult> {
    const backup = await backupRepository.findById(backupId);
    if (!backup) {
      throw new Error('Backup not found');
    }
    
    // Download backup from storage
    const compressed = await this.storage.downloadBackup(backup.location);
    
    // Decompress
    const dump = await this.decompressData(compressed);
    
    // Verify checksum
    const checksum = this.calculateChecksum(compressed);
    if (checksum !== backup.checksum) {
      throw new Error('Backup checksum verification failed');
    }
    
    // Restore database
    await this.restoreDatabase(backup.database, dump);
    
    return {
      success: true,
      backupId,
      database: backup.database,
      restoredAt: new Date()
    };
  }
  
  private async decompressData(data: Buffer): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      zlib.gunzip(data, (error, result) => {
        if (error) reject(error);
        else resolve(result);
      });
    });
  }
  
  private async restoreDatabase(database: string, dump: Buffer): Promise<void> {
    const config = this.databases.find(db => db.name === database);
    if (!config) {
      throw new Error(`Database config not found: ${database}`);
    }
    
    return new Promise((resolve, reject) => {
      const { exec } = require('child_process');
      
      const command = `psql ${this.buildConnectionString(config)}`;
      const child = exec(command, { maxBuffer: 1024 * 1024 * 10 });
      
      child.stdin.write(dump);
      child.stdin.end();
      
      child.on('error', reject);
      child.on('close', (code) => {
        if (code === 0) resolve();
        else reject(new Error(`Restore failed with code: ${code}`));
      });
    });
  }
}
```

#### **Disaster Recovery Plan**
```typescript
class DisasterRecoveryManager {
  private config: DisasterRecoveryConfig;
  private backupManager: BackupManager;
  private monitoring: MonitoringService;
  
  constructor(config: DisasterRecoveryConfig) {
    this.config = config;
    this.backupManager = new BackupManager(config.backup);
    this.monitoring = new MonitoringService();
  }
  
  async executeRecoveryPlan(disasterType: DisasterType): Promise<RecoveryResult> {
    const plan = this.config.plans[disasterType];
    if (!plan) {
      throw new Error(`No recovery plan found for disaster type: ${disasterType}`);
    }
    
    this.logRecoveryStart(disasterType);
    
    try {
      // Execute recovery steps in sequence
      for (const step of plan.steps) {
        await this.executeRecoveryStep(step);
      }
      
      // Verify recovery
      const verification = await this.verifyRecovery();
      
      this.logRecoveryComplete(disasterType, true);
      
      return {
        success: true,
        disasterType,
        completedAt: new Date(),
        verification
      };
    } catch (error) {
      this.logRecoveryComplete(disasterType, false, error);
      
      // Execute fallback plan if available
      if (plan.fallback) {
        return this.executeFallbackPlan(plan.fallback);
      }
      
      throw error;
    }
  }
  
  private async executeRecoveryStep(step: RecoveryStep): Promise<void> {
    this.logStepStart(step);
    
    switch (step.type) {
      case 'failover':
        await this.performFailover(step.config);
        break;
        
      case 'restore':
        await this.restoreFromBackup(step.config);
        break;
        
      case 'scale':
        await this.scaleInfrastructure(step.config);
        break;
        
      case 'traffic_redirect':
        await this.redirectTraffic(step.config);
        break;
        
      default:
        throw new Error(`Unknown recovery step type: ${step.type}`);
    }
    
    this.logStepComplete(step);
  }
  
  private async performFailover(config: FailoverConfig): Promise<void> {
    // Switch to standby database
    await databaseManager.promoteStandby(config.standbyRegion);
    
    // Update DNS/load balancer to point to standby
    await dnsManager.updateRecords(config.dnsChanges);
    
    // Notify monitoring systems
    await this.monitoring.updateEndpoints(config.monitoringUpdates);
  }
  
  private async restoreFromBackup(config: RestoreConfig): Promise<void> {
    // Find latest backup
    const backup = await backupRepository.findLatestBackup(config.database);
    
    if (!backup) {
      throw new Error(`No backup found for database: ${config.database}`);
    }
    
    // Restore backup
    await this.backupManager.restoreBackup(backup.id);
    
    // Verify restored data
    await this.verifyDatabaseRestoration(config.database);
  }
  
  private async scaleInfrastructure(config: ScaleConfig): Promise<void> {
    // Scale Kubernetes deployments
    await kubernetesManager.scaleDeployments(config.deployments);
    
    // Adjust auto-scaling groups
    await awsManager.adjustAutoScalingGroups(config.asgAdjustments);
    
    // Wait for scaling to complete
    await this.waitForScalingCompletion(config);
  }
  
  private async redirectTraffic(config: TrafficRedirectConfig): Promise<void> {
    // Update load balancer rules
    await loadBalancerManager.updateRules(config.rules);
    
    // Update CDN configuration
    await cdnManager.updateDistribution(config.cdnUpdates);
    
    // Update API gateway routes
    await apiGatewayManager.updateRoutes(config.gatewayUpdates);
  }
  
  private async verifyRecovery(): Promise<RecoveryVerification> {
    const checks = [
      this.verifyDatabaseConnectivity(),
      this.verifyServiceHealth(),
      this.verifyApplicationFunctionality(),
      this.verifyPerformanceLevels()
    ];
    
    const results = await Promise.allSettled(checks);
    
    const verification: RecoveryVerification = {
      database: results[0].status === 'fulfilled',
      services: results[1].status === 'fulfilled',
      application: results[2].status === 'fulfilled',
      performance: results[3].status === 'fulfilled',
      timestamp: new Date()
    };
    
    return verification;
  }
  
  private async verifyDatabaseConnectivity(): Promise<boolean> {
    try {
      for (const db of this.config.databases) {
        await databaseManager.testConnection(db);
      }
      return true;
    } catch (error) {
      return false;
    }
  }
  
  private async verifyServiceHealth(): Promise<boolean> {
    const healthChecks = await monitoringManager.getServiceHealth();
    return healthChecks.every(check => check.healthy);
  }
  
  private async verifyApplicationFunctionality(): Promise<boolean> {
    // Test critical user journeys
    const journeys = [
      this.testUserLogin(),
      this.testRideRequest(),
      this.testPaymentProcessing()
    ];
    
    const results = await Promise.all(journeys);
    return results.every(result => result === true);
  }
  
  private async testUserLogin(): Promise<boolean> {
    try {
      const response = await apiClient.post('/auth/login', {
        phone: this.config.testUser.phone,
        password: this.config.testUser.password
      });
      
      return response.status === 200 && response.data.accessToken;
    } catch (error) {
      return false;
    }
  }
  
  private async testRideRequest(): Promise<boolean> {
    try {
      const token = await this.getTestToken();
      
      const response = await apiClient.post('/rides', {
        pickupLocation: { latitude: 40.7128, longitude: 74.0060 },
        dropoffLocation: { latitude: 40.7580, longitude: 73.9855 },
        paymentMethod: 'cash'
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      return response.status === 201;
    } catch (error) {
      return false;
    }
  }
  
  private async testPaymentProcessing(): Promise<boolean> {
    try {
      const token = await this.getTestToken();
      const rideId = await this.createTestRide(token);
      
      const response = await apiClient.post(`/payments/${rideId}/process`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      return response.status === 200;
    } catch (error) {
      return false;
    }
  }
  
  private async verifyPerformanceLevels(): Promise<boolean> {
    const metrics = await monitoringManager.getPerformanceMetrics();
    
    return metrics.every(metric => {
      switch (metric.name) {
        case 'response_time':
          return metric.value < 1000; // < 1 second
        case 'error_rate':
          return metric.value < 0.01; // < 1%
        case 'throughput':
          return metric.value > 10; // > 10 requests/second
        default:
          return true;
      }
    });
  }
  
  private logRecoveryStart(disasterType: DisasterType): void {
    logger.info('Disaster recovery started', {
      event: 'recovery.start',
      disasterType,
      timestamp: new Date().toISOString()
    });
  }
  
  private logRecoveryComplete(
    disasterType: DisasterType, 
    success: boolean, 
    error?: Error
  ): void {
    logger.info('Disaster recovery completed', {
      event: 'recovery.complete',
      disasterType,
      success,
      error: error?.message,
      timestamp: new Date().toISOString()
    });
  }
  
  private logStepStart(step: RecoveryStep): void {
    logger.info('Recovery step started', {
      event: 'recovery.step.start',
      step: step.type,
      timestamp: new Date().toISOString()
    });
  }
  
  private logStepComplete(step: RecoveryStep): void {
    logger.info('Recovery step completed', {
      event: 'recovery.step.complete',
      step: step.type,
      timestamp: new Date().toISOString()
    });
  }
}
```

---

## **11. ENHANCED SUCCESS METRICS & KPIs**

### **11.1 Comprehensive Business Metrics Dashboard**

```typescript
interface BusinessMetrics {
  // User Metrics
  userMetrics: {
    totalUsers: number;
    activeUsers: {
      daily: number;
      weekly: number;
      monthly: number;
    };
    userGrowth: {
      newUsers: number;
      growthRate: number;
      churnRate: number;
    };
    userSegmentation: {
      byRole: { riders: number; drivers: number; };
      byRegion: Record<string, number>;
      byActivity: { frequent: number; occasional: number; inactive: number };
    };
  };
  
  // Ride Metrics
  rideMetrics: {
    totalRides: number;
    completedRides: number;
    cancelledRides: number;
    rideCompletionRate: number;
    averageRideDuration: number;
    averageRideDistance: number;
    ridesByHour: Record<string, number>;
    ridesByDay: Record<string, number>;
  };
  
  // Financial Metrics
  financialMetrics: {
    revenue: {
      total: number;
      daily: number;
      weekly: number;
      monthly: number;
      bySource: { rides: number; subscriptions: number; ads: number };
    };
    earnings: {
      driverEarnings: number;
      platformRevenue: number;
      averageFare: number;
      commissionRate: number;
    };
    expenses: {
      infrastructure: number;
      marketing: number;
      operations: number;
      support: number;
    };
    profitability: {
      grossMargin: number;
      netMargin: number;
      contributionMargin: number;
    };
  };
  
  // Operational Metrics
  operationalMetrics: {
    matching: {
      averageMatchTime: number;
      matchSuccessRate: number;
      driverAcceptanceRate: number;
      riderCancellationRate: number;
    };
    quality: {
      averageRating: number;
      ratingDistribution: Record<string, number>;
      complaintRate: number;
      resolutionRate: number;
    };
    efficiency: {
      driverUtilization: number;
      vehicleUtilization: number;
      fuelEfficiency: number;
      routeEfficiency: number;
    };
  };
  
  // Market Metrics
  marketMetrics: {
    marketShare: number;
    competitivePosition: {
      vsCompetitorA: number;
      vsCompetitorB: number;
      vsCompetitorC: number;
    };
    customerSatisfaction: {
      nps: number;
      csat: number;
      ces: number;
    };
    brandMetrics: {
      awareness: number;
      consideration: number;
      preference: number;
    };
  };
}

class MetricsDashboard {
  private metricsCollector: MetricsCollector;
  private analyticsService: AnalyticsService;
  
  async refreshMetrics(): Promise<BusinessMetrics> {
    const [
      userMetrics,
      rideMetrics,
      financialMetrics,
      operationalMetrics,
      marketMetrics
    ] = await Promise.all([
      this.collectUserMetrics(),
      this.collectRideMetrics(),
      this.collectFinancialMetrics(),
      this.collectOperationalMetrics(),
      this.collectMarketMetrics()
    ]);
    
    return {
      userMetrics,
      rideMetrics,
      financialMetrics,
      operationalMetrics,
      marketMetrics
    };
  }
  
  private async collectUserMetrics(): Promise<UserMetrics> {
    const [totalUsers, activeUsers, userGrowth, segmentation] = await Promise.all([
      userRepository.countTotalUsers(),
      this.calculateActiveUsers(),
      this.calculateUserGrowth(),
      this.segmentUsers()
    ]);
    
    return {
      totalUsers,
      activeUsers,
      userGrowth,
      userSegmentation: segmentation
    };
  }
  
  private async calculateActiveUsers(): Promise<ActiveUsers> {
    const now = new Date();
    
    const daily = await userRepository.countActiveUsers(
      new Date(now.getTime() - 24 * 60 * 60 * 1000)
    );
    
    const weekly = await userRepository.countActiveUsers(
      new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
    );
    
    const monthly = await userRepository.countActiveUsers(
      new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
    );
    
    return { daily, weekly, monthly };
  }
  
  private async calculateUserGrowth(): Promise<UserGrowth> {
    const today = new Date();
    const yesterday = new Date(today.getTime() - 24 * 60 * 60 * 1000);
    const lastWeek = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
    
    const [newUsersToday, newUsersLastWeek, churnedUsers] = await Promise.all([
      userRepository.countNewUsers(today),
      userRepository.countNewUsers(lastWeek),
      userRepository.countChurnedUsers(yesterday)
    ]);
    
    const growthRate = lastWeek > 0 
      ? ((newUsersToday - newUsersLastWeek) / newUsersLastWeek) * 100 
      : 0;
    
    const churnRate = await this.calculateChurnRate();
    
    return {
      newUsers: newUsersToday,
      growthRate,
      churnRate
    };
  }
  
  private async calculateChurnRate(): Promise<number> {
    const totalUsers = await userRepository.countTotalUsers();
    const churnedUsers = await userRepository.countChurnedUsers(
      new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
    );
    
    return totalUsers > 0 ? (churnedUsers / totalUsers) * 100 : 0;
  }
  
  private async segmentUsers(): Promise<UserSegmentation> {
    const [byRole, byRegion, byActivity] = await Promise.all([
      userRepository.countUsersByRole(),
      userRepository.countUsersByRegion(),
      this.segmentUsersByActivity()
    ]);
    
    return {
      byRole,
      byRegion,
      byActivity
    };
  }
  
  private async segmentUsersByActivity(): Promise<{ frequent: number; occasional: number; inactive: number }> {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    
    const [frequent, occasional, inactive] = await Promise.all([
      userRepository.countFrequentUsers(thirtyDaysAgo, 10), // >10 rides
      userRepository.countOccasionalUsers(thirtyDaysAgo, 3, 10), // 3-10 rides
      userRepository.countInactiveUsers(thirtyDaysAgo, 3) // <3 rides
    ]);
    
    return { frequent, occasional, inactive };
  }
  
  private async collectRideMetrics(): Promise<RideMetrics> {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterday = new Date(today.getTime() - 24 * 60 * 60 * 1000);
    
    const [
      totalRides,
      completedRides,
      cancelledRides,
      averageDuration,
      averageDistance,
      ridesByHour,
      ridesByDay
    ] = await Promise.all([
      rideRepository.countTotalRides(),
      rideRepository.countCompletedRides(today),
      rideRepository.countCancelledRides(today),
      rideRepository.averageRideDuration(today),
      rideRepository.averageRideDistance(today),
      this.calculateRidesByHour(today),
      this.calculateRidesByDay()
    ]);
    
    const rideCompletionRate = totalRides > 0 
      ? (completedRides / totalRides) * 100 
      : 0;
    
    return {
      totalRides,
      completedRides,
      cancelledRides,
      rideCompletionRate,
      averageRideDuration: averageDuration,
      averageRideDistance: averageDistance,
      ridesByHour,
      ridesByDay
    };
  }
  
  private async calculateRidesByHour(date: Date): Promise<Record<string, number>> {
    const ridesByHour: Record<string, number> = {};
    
    for (let hour = 0; hour < 24; hour++) {
      const start = new Date(date.getTime() + hour * 60 * 60 * 1000);
      const end = new Date(start.getTime() + 60 * 60 * 1000);
      
      const count = await rideRepository.countRidesBetween(start, end);
      ridesByHour[`${hour}:00`] = count;
    }
    
    return ridesByHour;
  }
  
  private async calculateRidesByDay(): Promise<Record<string, number>> {
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const ridesByDay: Record<string, number> = {};
    
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    
    for (const day of days) {
      const count = await rideRepository.countRidesByDayOfWeek(day, thirtyDaysAgo);
      ridesByDay[day] = count;
    }
    
    return ridesByDay;
  }
  
  private async collectFinancialMetrics(): Promise<FinancialMetrics> {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    
    const [
      revenueMetrics,
      earningsMetrics,
      expenseMetrics
    ] = await Promise.all([
      this.calculateRevenueMetrics(today, weekAgo, monthAgo),
      this.calculateEarningsMetrics(today),
      this.calculateExpenseMetrics(today)
    ]);
    
    const profitability = await this.calculateProfitability(
      revenueMetrics.total,
      expenseMetrics.total
    );
    
    return {
      revenue: revenueMetrics,
      earnings: earningsMetrics,
      expenses: expenseMetrics,
      profitability
    };
  }
  
  private async calculateRevenueMetrics(
    today: Date,
    weekAgo: Date,
    monthAgo: Date
  ): Promise<RevenueMetrics> {
    const [daily, weekly, monthly, bySource] = await Promise.all([
      paymentRepository.totalRevenue(today),
      paymentRepository.totalRevenue(weekAgo),
      paymentRepository.totalRevenue(monthAgo),
      paymentRepository.revenueBySource(today)
    ]);
    
    const total = daily + weekly + monthly;
    
    return {
      total,
      daily,
      weekly,
      monthly,
      bySource
    };
  }
  
  private async calculateEarningsMetrics(date: Date): Promise<EarningsMetrics> {
    const [driverEarnings, platformRevenue, averageFare] = await Promise.all([
      paymentRepository.totalDriverEarnings(date),
      paymentRepository.totalPlatformRevenue(date),
      paymentRepository.averageFare(date)
    ]);
    
    const commissionRate = driverEarnings > 0 
      ? (platformRevenue / driverEarnings) * 100 
      : 0;
    
    return {
      driverEarnings,
      platformRevenue,
      averageFare,
      commissionRate
    };
  }
  
  private async calculateExpenseMetrics(date: Date): Promise<ExpenseMetrics> {
    // These would come from accounting/finance system
    const infrastructure = await this.getInfrastructureCosts(date);
    const marketing = await this.getMarketingCosts(date);
    const operations = await this.getOperationsCosts(date);
    const support = await this.getSupportCosts(date);
    
    const total = infrastructure + marketing + operations + support;
    
    return {
      infrastructure,
      marketing,
      operations,
      support,
      total
    };
  }
  
  private async calculateProfitability(
    revenue: number,
    expenses: number
  ): Promise<ProfitabilityMetrics> {
    const grossMargin = revenue > 0 ? ((revenue - expenses) / revenue) * 100 : 0;
    const netMargin = revenue > 0 ? ((revenue - expenses) / revenue) * 100 : 0;
    const contributionMargin = revenue > 0 ? ((revenue - expenses) / revenue) * 100 : 0;
    
    return { grossMargin, netMargin, contributionMargin };
  }
  
  private async collectOperationalMetrics(): Promise<OperationalMetrics> {
    const [matching, quality, efficiency] = await Promise.all([
      this.calculateMatchingMetrics(),
      this.calculateQualityMetrics(),
      this.calculateEfficiencyMetrics()
    ]);
    
    return { matching, quality, efficiency };
  }
  
  private async calculateMatchingMetrics(): Promise<MatchingMetrics> {
    const today = new Date();
    
    const [averageMatchTime, matchSuccessRate, driverAcceptanceRate, riderCancellationRate] = 
      await Promise.all([
        rideRepository.averageMatchTime(today),
        rideRepository.matchSuccessRate(today),
        rideRepository.driverAcceptanceRate(today),
        rideRepository.riderCancellationRate(today)
      ]);
    
    return {
      averageMatchTime,
      matchSuccessRate,
      driverAcceptanceRate,
      riderCancellationRate
    };
  }
  
  private async calculateQualityMetrics(): Promise<QualityMetrics> {
    const [averageRating, ratingDistribution, complaintRate, resolutionRate] = 
      await Promise.all([
        ratingRepository.averageRating(),
        ratingRepository.ratingDistribution(),
        complaintRepository.complaintRate(),
        complaintRepository.resolutionRate()
      ]);
    
    return {
      averageRating,
      ratingDistribution,
      complaintRate,
      resolutionRate
    };
  }
  
  private async calculateEfficiencyMetrics(): Promise<EfficiencyMetrics> {
    const [driverUtilization, vehicleUtilization, fuelEfficiency, routeEfficiency] = 
      await Promise.all([
        this.calculateDriverUtilization(),
        this.calculateVehicleUtilization(),
        this.calculateFuelEfficiency(),
        this.calculateRouteEfficiency()
      ]);
    
    return {
      driverUtilization,
      vehicleUtilization,
      fuelEfficiency,
      routeEfficiency
    };
  }
  
  private async calculateDriverUtilization(): Promise<number> {
    const totalDrivers = await userRepository.countDrivers();
    const activeDrivers = await userRepository.countActiveDrivers();
    
    return totalDrivers > 0 ? (activeDrivers / totalDrivers) * 100 : 0;
  }
  
  private async calculateVehicleUtilization(): Promise<number> {
    // This would require telemetry data from vehicles
    return 0; // Placeholder
  }
  
  private async calculateFuelEfficiency(): Promise<number> {
    // This would require telemetry data from vehicles
    return 0; // Placeholder
  }
  
  private async calculateRouteEfficiency(): Promise<number> {
    const totalRides = await rideRepository.countTotalRides();
    const efficientRides = await rideRepository.countEfficientRides();
    
    return totalRides > 0 ? (efficientRides / totalRides) * 100 : 0;
  }
  
  private async collectMarketMetrics(): Promise<MarketMetrics> {
    const [marketShare, competitivePosition, customerSatisfaction, brandMetrics] = 
      await Promise.all([
        this.calculateMarketShare(),
        this.calculateCompetitivePosition(),
        this.calculateCustomerSatisfaction(),
        this.calculateBrandMetrics()
      ]);
    
    return {
      marketShare,
      competitivePosition,
      customerSatisfaction,
      brandMetrics
    };
  }
  
  private async calculateMarketShare(): Promise<number> {
    // This would come from market research or analytics tools
    const totalMarket = await marketDataRepository.getTotalMarketSize();
    const ourRides = await rideRepository.countTotalRides();
    
    return totalMarket > 0 ? (ourRides / totalMarket) * 100 : 0;
  }
  
  private async calculateCompetitivePosition(): Promise<CompetitivePosition> {
    // This would come from competitive analysis
    return {
      vsCompetitorA: 0, // Placeholder
      vsCompetitorB: 0, // Placeholder
      vsCompetitorC: 0  // Placeholder
    };
  }
  
  private async calculateCustomerSatisfaction(): Promise<CustomerSatisfaction> {
    const [nps, csat, ces] = await Promise.all([
      surveyRepository.calculateNPS(),
      surveyRepository.calculateCSAT(),
      surveyRepository.calculateCES()
    ]);
    
    return { nps, csat, ces };
  }
  
  private async calculateBrandMetrics(): Promise<BrandMetrics> {
    // This would come from brand tracking studies
    return {
      awareness: 0, // Placeholder
      consideration: 0, // Placeholder
      preference: 0 // Placeholder
    };
  }
  
  // Utility methods for expense calculations (would integrate with actual systems)
  private async getInfrastructureCosts(date: Date): Promise<number> {
    // Integrate with AWS Cost Explorer or similar
    return 0;
  }
  
  private async getMarketingCosts(date: Date): Promise<number> {
    // Integrate with marketing platforms
    return 0;
  }
  
  private async getOperationsCosts(date: Date): Promise<number> {
    // Integrate with operations systems
    return 0;
  }
  
  private async getSupportCosts(date: Date): Promise<number> {
    // Integrate with support ticketing system
    return 0;
  }
}
```

### **11.2 Enhanced Technical KPIs**

```typescript
interface TechnicalKPIs {
  // Performance KPIs
  performance: {
    apiResponseTime: {
      p50: number; // 50th percentile
      p95: number; // 95th percentile
      p99: number; // 99th percentile
      max: number;
    };
    pageLoadTime: {
      firstContentfulPaint: number;
      largestContentfulPaint: number;
      timeToInteractive: number;
    };
    realTimeLatency: {
      locationUpdates: number;
      notifications: number;
      chatMessages: number;
    };
    throughput: {
      requestsPerSecond: number;
      ridesPerMinute: number;
      messagesPerSecond: number;
    };
  };
  
  // Reliability KPIs
  reliability: {
    availability: {
      uptime: number; // Percentage
      downtime: number; // Minutes per month
      mttr: number; // Mean Time To Recovery
      mttf: number; // Mean Time To Failure
    };
    errorRate: {
      apiErrors: number; // Percentage
      clientErrors: number; // Percentage
      databaseErrors: number; // Percentage
      externalServiceErrors: number; // Percentage
    };
    successRate: {
      rideRequests: number; // Percentage
      payments: number; // Percentage
      matches: number; // Percentage
    };
  };
  
  // Scalability KPIs
  scalability: {
    capacity: {
      maxConcurrentUsers: number;
      maxRidesPerHour: number;
      maxTransactionsPerSecond: number;
    };
    elasticity: {
      scaleUpTime: number; // Seconds
      scaleDownTime: number; // Seconds
      autoScalingEffectiveness: number; // Percentage
    };
    resourceUtilization: {
      cpu: number; // Percentage
      memory: number; // Percentage
      databaseConnections: number; // Percentage
      networkBandwidth: number; // Percentage
    };
  };
  
  // Security KPIs
  security: {
    vulnerabilities: {
      critical: number;
      high: number;
      medium: number;
      low: number;
    };
    incidents: {
      securityBreaches: number;
      dataLeaks: number;
      unauthorizedAccess: number;
      ddosAttacks: number;
    };
    compliance: {
      pciDss: boolean;
      gdpr: boolean;
      hipaa: boolean; // If applicable
      soc2: boolean;
    };
  };
  
  // Quality KPIs
  quality: {
    codeQuality: {
      testCoverage: number; // Percentage
      codeDuplication: number; // Percentage
      technicalDebt: number; // Days
      bugDensity: number; // Bugs per KLOC
    };
    deploymentQuality: {
      deploymentFrequency: number; // Per day
      leadTime: number; // Hours
      changeFailureRate: number; // Percentage
      recoveryTime: number; // Minutes
    };
    userExperience: {
      crashRate: number; // Percentage
      anrRate: number; // Application Not Responding rate
      satisfactionScore: number; // From app store/reviews
      retentionRate: number; // Percentage
    };
  };
}

class TechnicalKPI Dashboard {
  private monitoring: MonitoringService;
  private analytics: AnalyticsService;
  private security: SecurityService;
  
  async collectKPIs(): Promise<TechnicalKPIs> {
    const [
      performance,
      reliability,
      scalability,
      security,
      quality
    ] = await Promise.all([
      this.collectPerformanceKPIs(),
      this.collectReliabilityKPIs(),
      this.collectScalabilityKPIs(),
      this.collectSecurityKPIs(),
      this.collectQualityKPIs()
    ]);
    
    return {
      performance,
      reliability,
      scalability,
      security,
      quality
    };
  }
  
  private async collectPerformanceKPIs(): Promise<PerformanceKPIs> {
    const [apiResponseTime, pageLoadTime, realTimeLatency, throughput] = 
      await Promise.all([
        this.calculateApiResponseTime(),
        this.calculatePageLoadTime(),
        this.calculateRealTimeLatency(),
        this.calculateThroughput()
      ]);
    
    return {
      apiResponseTime,
      pageLoadTime,
      realTimeLatency,
      throughput
    };
  }
  
  private async calculateApiResponseTime(): Promise<ApiResponseTime> {
    const metrics = await this.monitoring.getApiResponseTimeMetrics();
    
    return {
      p50: metrics.percentiles[50],
      p95: metrics.percentiles[95],
      p99: metrics.percentiles[99],
      max: metrics.max
    };
  }
  
  private async calculatePageLoadTime(): Promise<PageLoadTime> {
    const metrics = await this.analytics.getPageLoadMetrics();
    
    return {
      firstContentfulPaint: metrics.fcp,
      largestContentfulPaint: metrics.lcp,
      timeToInteractive: metrics.ttl
    };
  }
  
  private async calculateRealTimeLatency(): Promise<RealTimeLatency> {
    const [locationUpdates, notifications, chatMessages] = await Promise.all([
      this.monitoring.getWebSocketLatency('location_updates'),
      this.monitoring.getNotificationLatency(),
      this.monitoring.getChatMessageLatency()
    ]);
    
    return {
      locationUpdates,
      notifications,
      chatMessages
    };
  }
  
  private async calculateThroughput(): Promise<Throughput> {
    const [requestsPerSecond, ridesPerMinute, messagesPerSecond] = await Promise.all([
      this.monitoring.getRequestThroughput(),
      this.monitoring.getRideThroughput(),
      this.monitoring.getMessageThroughput()
    ]);
    
    return {
      requestsPerSecond,
      ridesPerMinute,
      messagesPerSecond
    };
  }
  
  private async collectReliabilityKPIs(): Promise<ReliabilityKPIs> {
    const [availability, errorRate, successRate] = await Promise.all([
      this.calculateAvailability(),
      this.calculateErrorRate(),
      this.calculateSuccessRate()
    ]);
    
    return { availability, errorRate, successRate };
  }
  
  private async calculateAvailability(): Promise<Availability> {
    const uptime = await this.monitoring.getUptimePercentage();
    const downtime = await this.monitoring.getDowntimeMinutes();
    const mttr = await this.monitoring.getMeanTimeToRecovery();
    const mttf = await this.monitoring.getMeanTimeToFailure();
    
    return { uptime, downtime, mttr, mttf };
  }
  
  private async calculateErrorRate(): Promise<ErrorRate> {
    const [apiErrors, clientErrors, databaseErrors, externalServiceErrors] = 
      await Promise.all([
        this.monitoring.getApiErrorRate(),
        this.monitoring.getClientErrorRate(),
        this.monitoring.getDatabaseErrorRate(),
        this.monitoring.getExternalServiceErrorRate()
      ]);
    
    return {
      apiErrors,
      clientErrors,
      databaseErrors,
      externalServiceErrors
    };
  }
  
  private async calculateSuccessRate(): Promise<SuccessRate> {
    const [rideRequests, payments, matches] = await Promise.all([
      this.monitoring.getRideRequestSuccessRate(),
      this.monitoring.getPaymentSuccessRate(),
      this.monitoring.getMatchSuccessRate()
    ]);
    
    return { rideRequests, payments, matches };
  }
  
  private async collectScalabilityKPIs(): Promise<ScalabilityKPIs> {
    const [capacity, elasticity, resourceUtilization] = await Promise.all([
      this.calculateCapacity(),
      this.calculateElasticity(),
      this.calculateResourceUtilization()
    ]);
    
    return { capacity, elasticity, resourceUtilization };
  }
  
  private async calculateCapacity(): Promise<Capacity> {
    const [maxConcurrentUsers, maxRidesPerHour, maxTransactionsPerSecond] = 
      await Promise.all([
        this.monitoring.getMaxConcurrentUsers(),
        this.monitoring.getMaxRidesPerHour(),
        this.monitoring.getMaxTransactionsPerSecond()
      ]);
    
    return {
      maxConcurrentUsers,
      maxRidesPerHour,
      maxTransactionsPerSecond
    };
  }
  
  private async calculateElasticity(): Promise<Elasticity> {
    const [scaleUpTime, scaleDownTime, autoScalingEffectiveness] = 
      await Promise.all([
        this.monitoring.getScaleUpTime(),
        this.monitoring.getScaleDownTime(),
        this.monitoring.getAutoScalingEffectiveness()
      ]);
    
    return {
      scaleUpTime,
      scaleDownTime,
      autoScalingEffectiveness
    };
  }
  
  private async calculateResourceUtilization(): Promise<ResourceUtilization> {
    const [cpu, memory, databaseConnections, networkBandwidth] = 
      await Promise.all([
        this.monitoring.getCpuUtilization(),
        this.monitoring.getMemoryUtilization(),
        this.monitoring.getDatabaseConnectionUtilization(),
        this.monitoring.getNetworkBandwidthUtilization()
      ]);
    
    return { cpu, memory, databaseConnections, networkBandwidth };
  }
  
  private async collectSecurityKPIs(): Promise<SecurityKPIs> {
    const [vulnerabilities, incidents, compliance] = await Promise.all([
      this.calculateVulnerabilities(),
      this.calculateSecurityIncidents(),
      this.checkCompliance()
    ]);
    
    return { vulnerabilities, incidents, compliance };
  }
  
  private async calculateVulnerabilities(): Promise<Vulnerabilities> {
    const scanResults = await this.security.performVulnerabilityScan();
    
    return {
      critical: scanResults.critical,
      high: scanResults.high,
      medium: scanResults.medium,
      low: scanResults.low
    };
  }
  
  private async calculateSecurityIncidents(): Promise<SecurityIncidents> {
    const incidents = await this.security.getSecurityIncidents();
    
    return {
      securityBreaches: incidents.breaches,
      dataLeaks: incidents.leaks,
      unauthorizedAccess: incidents.unauthorizedAccess,
      ddosAttacks: incidents.ddosAttacks
    };
  }
  
  private async checkCompliance(): Promise<Compliance> {
    const [pciDss, gdpr, hipaa, soc2] = await Promise.all([
      this.security.checkPciDssCompliance(),
      this.security.checkGdprCompliance(),
      this.security.checkHipaaCompliance(),
      this.security.checkSoc2Compliance()
    ]);
    
    return { pciDss, gdpr, hipaa, soc2 };
  }
  
  private async collectQualityKPIs(): Promise<QualityKPIs> {
    const [codeQuality, deploymentQuality, userExperience] = await Promise.all([
      this.calculateCodeQuality(),
      this.calculateDeploymentQuality(),
      this.calculateUserExperience()
    ]);
    
    return { codeQuality, deploymentQuality, userExperience };
  }
  
  private async calculateCodeQuality(): Promise<CodeQuality> {
    const [testCoverage, codeDuplication, technicalDebt, bugDensity] = 
      await Promise.all([
        this.analytics.getTestCoverage(),
        this.analytics.getCodeDuplication(),
        this.analytics.getTechnicalDebt(),
        this.analytics.getBugDensity()
      ]);
    
    return {
      testCoverage,
      codeDuplication,
      technicalDebt,
      bugDensity
    };
  }
  
  private async calculateDeploymentQuality(): Promise<DeploymentQuality> {
    const [deploymentFrequency, leadTime, changeFailureRate, recoveryTime] = 
      await Promise.all([
        this.monitoring.getDeploymentFrequency(),
        this.monitoring.getLeadTime(),
        this.monitoring.getChangeFailureRate(),
        this.monitoring.getRecoveryTime()
      ]);
    
    return {
      deploymentFrequency,
      leadTime,
      changeFailureRate,
      recoveryTime
    };
  }
  
  private async calculateUserExperience(): Promise<UserExperience> {
    const [crashRate, anrRate, satisfactionScore, retentionRate] = 
      await Promise.all([
        this.analytics.getCrashRate(),
        this.analytics.getAnrRate(),
        this.analytics.getSatisfactionScore(),
        this.analytics.getRetentionRate()
      ]);
    
    return {
      crashRate,
      anrRate,
      satisfactionScore,
      retentionRate
    };
  }
}
```

---

## **12. ADDITIONAL ENHANCEMENTS**

### **12.1 AI/ML Integration (Future Phase)**

```typescript
// Machine Learning models for ride-sharing optimization
interface MLModels {
  demandPrediction: DemandPredictionModel;
  dynamicPricing: PricingModel;
  driverAllocation: AllocationModel;
  routeOptimization: RouteModel;
  fraudDetection: FraudModel;
}

class DemandPredictionModel {
  async predictDemand(location: GeoPoint, time: Date): Promise<DemandPrediction> {
    // Use historical data, weather, events, etc.
    const features = await this.extractFeatures(location, time);
    const prediction = await this.model.predict(features);
    
    return {
      location,
      time,
      predictedDemand: prediction.demand,
      confidence: prediction.confidence,
      factors: {
        historical: features.historicalAverage,
        weather: features.weatherImpact,
        events: features.eventImpact,
        dayOfWeek: features.dayOfWeekImpact,
        hourOfDay: features.hourOfDayImpact
      }
    };
  }
  
  private async extractFeatures(location: GeoPoint, time: Date): Promise<PredictionFeatures> {
    const [historical, weather, events] = await Promise.all([
      this.getHistoricalData(location, time),
      this.getWeatherData(location, time),
      this.getEventData(location, time)
    ]);
    
    return {
      latitude: location.latitude,
      longitude: location.longitude,
      hourOfDay: time.getHours(),
      dayOfWeek: time.getDay(),
      isWeekend: [0, 6].includes(time.getDay()),
      isHoliday: await this.isHoliday(time),
      historicalAverage: historical.averageDemand,
      weatherImpact: this.calculateWeatherImpact(weather),
      eventImpact: this.calculateEventImpact(events),
      temperature: weather.temperature,
      precipitation: weather.precipitation,
      eventCount: events.length,
      populationDensity: await this.getPopulationDensity(location)
    };
  }
}

class DynamicPricingModel {
  async calculateOptimalPrice(
    demand: number,
    supply: number,
    basePrice: number,
    constraints: PricingConstraints
  ): Promise<OptimalPrice> {
    const ratio = demand / supply;
    
    // Calculate surge multiplier using ML model
    const surgeMultiplier = await this.surgeModel.predict({
      demandSupplyRatio: ratio,
      timeOfDay: new Date().getHours(),
      dayOfWeek: new Date().getDay(),
      locationFeatures: await this.getLocationFeatures()
    });
    
    // Apply constraints
    const constrainedMultiplier = Math.min(
      Math.max(surgeMultiplier, constraints.minMultiplier),
      constraints.maxMultiplier
    );
    
    const optimalPrice = basePrice * constrainedMultiplier;
    
    return {
      basePrice,
      surgeMultiplier: constrainedMultiplier,
      optimalPrice,
      confidence: 0.85, // Model confidence
      factors: {
        demandSupplyRatio: ratio,
        timeSensitivity: await this.getTimeSensitivity(),
        locationValue: await this.getLocationValue(),
        competitivePressure: await this.getCompetitivePressure()
      }
    };
  }
}

class FraudDetectionModel {
  async detectFraud(transaction: Transaction, context: TransactionContext): Promise<FraudDetectionResult> {
    const features = await this.extractFraudFeatures(transaction, context);
    const prediction = await this.fraudModel.predict(features);
    
    return {
      isFraudulent: prediction.isFraudulent,
      confidence: prediction.confidence,
      riskScore: prediction.riskScore,
      reasons: prediction.reasons,
      recommendedAction: this.getRecommendedAction(prediction),
      features: {
        velocity: features.transactionVelocity,
        anomaly: features.behaviorAnomaly,
        deviceRisk: features.deviceRiskScore,
        locationRisk: features.locationRiskScore,
        patternDeviation: features.patternDeviation
      }
    };
  }
  
  private async extractFraudFeatures(
    transaction: Transaction,
    context: TransactionContext
  ): Promise<FraudFeatures> {
    const [
      userBehavior,
      deviceInfo,
      locationHistory,
      transactionPattern
    ] = await Promise.all([
      this.analyzeUserBehavior(context.userId),
      this.analyzeDevice(context.deviceId),
      this.analyzeLocationPatterns(context.userId),
      this.analyzeTransactionPatterns(context.userId)
    ]);
    
    return {
      transactionAmount: transaction.amount,
      transactionFrequency: userBehavior.transactionFrequency,
      transactionVelocity: userBehavior.transactionVelocity,
      deviceRiskScore: deviceInfo.riskScore,
      locationRiskScore: locationHistory.riskScore,
      ipRiskScore: await this.getIpRiskScore(context.ipAddress),
      behaviorAnomaly: this.detectBehaviorAnomaly(userBehavior),
      patternDeviation: this.calculatePatternDeviation(transactionPattern, transaction),
      timeOfDay: new Date().getHours(),
      dayOfWeek: new Date().getDay()
    };
  }
}
```

### **12.2 Advanced Analytics Platform**

```typescript
// Real-time analytics pipeline
class AnalyticsPipeline {
  private kafka: KafkaClient;
  private spark: SparkSession;
  private druid: DruidClient;
  
  async processEvent(event: AnalyticsEvent): Promise<void> {
    // Publish to Kafka topic
    await this.kafka.publish('analytics-events', event);
    
    // Process in real-time with Spark Streaming
    const processed = await this.spark.process(event);
    
    // Store in Druid for real-time queries
    await this.druid.ingest(processed);
    
    // Update real-time dashboards
    await this.updateDashboards(processed);
  }
  
  async queryAnalytics(query: AnalyticsQuery): Promise<AnalyticsResult> {
    // Use appropriate storage based on query type
    if (query.timeRange === 'realtime') {
      return this.druid.query(query);
    } else if (query.timeRange === 'historical') {
      return this.dataWarehouse.query(query);
    } else {
      return this.cache.query(query);
    }
  }
  
  async generateInsights(): Promise<BusinessInsights[]> {
    const insights: BusinessInsights[] = [];
    
    // Demand forecasting insights
    const demandInsights = await this.analyzeDemandPatterns();
    insights.push(...demandInsights);
    
    // Driver performance insights
    const performanceInsights = await this.analyzeDriverPerformance();
    insights.push(...performanceInsights);
    
    // Customer behavior insights
    const behaviorInsights = await this.analyzeCustomerBehavior();
    insights.push(...behaviorInsights);
    
    // Revenue optimization insights
    const revenueInsights = await this.analyzeRevenueOpportunities();
    insights.push(...revenueInsights);
    
    return insights;
  }
  
  private async analyzeDemandPatterns(): Promise<DemandInsight[]> {
    const patterns = await this.queryAnalytics({
      dimensions: ['location', 'hour', 'day_of_week'],
      metrics: ['ride_count', 'demand_supply_ratio'],
      filters: { date: { $gte: '30 days ago' } }
    });
    
    return this.identifyDemandPatterns(patterns);
  }
  
  private async analyzeDriverPerformance(): Promise<PerformanceInsight[]> {
    const performance = await this.queryAnalytics({
      dimensions: ['driver_id', 'rating', 'acceptance_rate'],
      metrics: ['earnings', 'rides_completed', 'cancellation_rate'],
      filters: { date: { $gte: '7 days ago' } }
    });
    
    return this.identifyPerformancePatterns(performance);
  }
  
  private async analyzeCustomerBehavior(): Promise<BehaviorInsight[]> {
    const behavior = await this.queryAnalytics({
      dimensions: ['user_segment', 'ride_frequency', 'payment_method'],
      metrics: ['lifetime_value', 'retention_rate', 'churn_probability'],
      filters: { date: { $gte: '90 days ago' } }
    });
    
    return this.identifyBehaviorPatterns(behavior);
  }
  
  private async analyzeRevenueOpportunities(): Promise<RevenueInsight[]> {
    const opportunities = await this.queryAnalytics({
      dimensions: ['ride_type', 'surge_multiplier', 'time_of_day'],
      metrics: ['revenue', 'conversion_rate', 'price_elasticity'],
      filters: { date: { $gte: '30 days ago' } }
    });
    
    return this.identifyRevenueOpportunities(opportunities);
  }
}
```

### **12.3 IoT Integration for Vehicles**

```typescript
// Vehicle telemetry and IoT integration
class VehicleIoTManager {
  private iotPlatform: IoTPlatform;
  private telemetryProcessor: TelemetryProcessor;
  
  async connectVehicle(vehicleId: string, deviceInfo: IoTDevice): Promise<void> {
    await this.iotPlatform.registerDevice(vehicleId, deviceInfo);
    
    // Subscribe to telemetry data
    await this.iotPlatform.subscribeToTelemetry(vehicleId, (data) => {
      this.processTelemetryData(vehicleId, data);
    });
    
    // Send configuration to device
    await this.configureDevice(vehicleId, {
      samplingRate: 30, // seconds
      metrics: ['location', 'speed', 'fuel', 'engine_temp', 'tire_pressure'],
      alerts: {
        speeding: true,
        harshBraking: true,
        rapidAcceleration: true,
        maintenanceRequired: true
      }
    });
  }
  
  private async processTelemetryData(vehicleId: string, data: TelemetryData): Promise<void> {
    // Store telemetry
    await this.telemetryProcessor.store(data);
    
    // Process alerts
    await this.checkAlerts(vehicleId, data);
    
    // Update vehicle status
    await this.updateVehicleStatus(vehicleId, data);
    
    // Send to analytics
    await this.analytics.processVehicleData(vehicleId, data);
  }
  
  private async checkAlerts(vehicleId: string, data: TelemetryData): Promise<void> {
    const alerts: Alert[] = [];
    
    // Speeding alert
    if (data.speed > data.speedLimit * 1.2) {
      alerts.push({
        type: 'speeding',
        severity: 'warning',
        message: `Vehicle speeding: ${data.speed} km/h`,
        data: { speed: data.speed, limit: data.speedLimit }
      });
    }
    
    // Harsh braking alert
    if (data.acceleration < -0.5) {
      alerts.push({
        type: 'harsh_braking',
        severity: 'warning',
        message: 'Harsh braking detected',
        data: { acceleration: data.acceleration }
      });
    }
    
    // Maintenance alerts
    if (data.engineTemperature > 100) {
      alerts.push({
        type: 'overheating',
        severity: 'critical',
        message: 'Engine overheating detected',
        data: { temperature: data.engineTemperature }
      });
    }
    
    if (data.tirePressure < 30) {
      alerts.push({
        type: 'low_tire_pressure',
        severity: 'warning',
        message: 'Low tire pressure detected',
        data: { pressure: data.tirePressure }
      });
    }
    
    // Send alerts
    for (const alert of alerts) {
      await this.sendAlert(vehicleId, alert);
    }
  }
  
  private async updateVehicleStatus(vehicleId: string, data: TelemetryData): Promise<void> {
    const status: VehicleStatus = {
      location: data.location,
      speed: data.speed,
      heading: data.heading,
      fuelLevel: data.fuelLevel,
      odometer: data.odometer,
      engineStatus: this.getEngineStatus(data),
      tireStatus: this.getTireStatus(data),
      lastUpdated: new Date()
    };
    
    await this.vehicleRepository.updateStatus(vehicleId, status);
    
    // Update Redis cache for real-time access
    await this.cache.set(`vehicle:status:${vehicleId}`, status, 30);
  }
  
  async getVehicleHealth(vehicleId: string): Promise<VehicleHealthReport> {
    const telemetry = await this.telemetryProcessor.getRecentTelemetry(vehicleId, 24);
    
    return {
      vehicleId,
      overallHealth: this.calculateOverallHealth(telemetry),
      components: {
        engine: this.analyzeEngineHealth(telemetry),
        tires: this.analyzeTireHealth(telemetry),
        brakes: this.analyzeBrakeHealth(telemetry),
        battery: this.analyzeBatteryHealth(telemetry)
      },
      recommendations: this.generateMaintenanceRecommendations(telemetry),
      predictions: {
        nextService: await this.predictNextService(vehicleId),
        componentFailures: await this.predictComponentFailures(telemetry)
      }
    };
  }
  
  async optimizeRoute(vehicleId: string, destination: GeoPoint): Promise<OptimizedRoute> {
    const currentLocation = await this.getCurrentLocation(vehicleId);
    const vehicleType = await this.getVehicleType(vehicleId);
    const trafficConditions = await this.getTrafficConditions(currentLocation, destination);
    
    const route = await this.routeOptimizer.optimize({
      origin: currentLocation,
      destination,
      vehicleType,
      constraints: {
        avoidTolls: await this.shouldAvoidTolls(vehicleId),
        avoidHighways: vehicleType === 'bike',
        fuelEfficiency: true
      },
      traffic: trafficConditions
    });
    
    return {
      route,
      estimatedArrival: route.estimatedArrival,
      distance: route.distance,
      duration: route.duration,
      fuelEstimate: await this.estimateFuelConsumption(route, vehicleId),
      trafficAdvisories: route.trafficAdvisories,
      alternativeRoutes: route.alternatives.slice(0, 2)
    };
  }
}
```

---

**Document Version**: 2.0  
**Last Updated**: December 20, 2025  
**Prepared For**: Full-Stack Ride-Sharing Application Development Team  
**Enhanced By**: AI Technical Architect  
**Review Status**: Comprehensive Technical Specification  

This enhanced specification provides a complete foundation for developing a production-ready, scalable ride-sharing application with advanced features, robust architecture, comprehensive testing strategies, and detailed operational guidelines. The document now includes implementation details for every component, security considerations, performance optimizations, and scalability strategies to support growth from MVP to enterprise-scale deployment.