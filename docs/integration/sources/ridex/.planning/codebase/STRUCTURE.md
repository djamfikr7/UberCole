# Codebase Structure

**Generated:** 2025-03-25
**Focus:** Structure

## Overview

RideX is a **monorepo** managed with Turborepo and npm workspaces. The repository contains 16 microservices, 4 mobile/web applications, and 7 shared packages. The structure follows a domain-driven design with clear separation between apps, services, and shared infrastructure.

## Root Directory Layout

```
ridex/
├── apps/                    # Mobile & Web Applications
│   ├── rider-app/          # React Native Rider App (Expo)
│   ├── driver-app/         # React Native Driver App (Expo)
│   ├── admin-app/          # React Native Admin App (Expo)
│   └── admin-web/          # React Admin Web Panel
│
├── services/               # Backend Microservices (16 services)
│   ├── api-gateway/        # Kong API Gateway config
│   ├── auth-service/       # Port 8001
│   ├── user-service/       # Port 8002
│   ├── ride-service/       # Port 8003
│   ├── driver-service/     # Port 8004
│   ├── location-service/   # Port 8005
│   ├── matching-service/   # Port 8006
│   ├── payment-service/    # Port 8007
│   ├── notification-service/ # Port 8008
│   ├── chat-service/       # Port 8009
│   ├── map-service/        # Port 8010
│   ├── surge-service/      # Port 8011
│   ├── analytics-service/  # Port 8012
│   ├── admin-service/      # Port 8013
│   ├── scheduler-service/  # Port 8014
│   └── safety-service/     # Port 8015
│
├── packages/               # Shared Packages (npm workspaces)
│   ├── shared-types/       # TypeScript interfaces & types
│   ├── database/           # Prisma schema & client
│   ├── kafka-client/       # Kafka wrapper
│   ├── logger/             # Winston logger
│   ├── config/             # Configuration utilities
│   ├── auth-middleware/    # JWT validation middleware
│   └── ui-components/      # React Native UI library
│
├── infrastructure/         # Infrastructure Configuration
│   ├── docker/             # Dockerfiles & init scripts
│   ├── kubernetes/         # K8s manifests
│   ├── terraform/          # IaC for cloud deployment
│   └── kong/               # API Gateway config
│
├── docs/                   # Documentation
├── .github/workflows/      # CI/CD pipelines
├── package.json            # Root package.json (workspaces)
├── turbo.json              # Turborepo configuration
├── tsconfig.base.json      # Shared TypeScript config
├── docker-compose.full.yml # Full stack Docker Compose
├── docker-compose.dev.yml  # Development Docker Compose
├── docker-compose.override.yml # Override for local dev
├── Makefile                # Development shortcuts
├── .env.example            # Environment variables template
└── README.md               # Project documentation
```

## Directory Purposes

### `apps/` - Mobile & Web Applications

**Purpose:** End-user facing applications built with React Native and React.

**Contains:** 4 applications with shared UI components from `packages/ui-components`.

#### `apps/rider-app/`

**Purpose:** React Native mobile app for ride booking (iOS + Android)

**Tech Stack:** Expo SDK 50, React Navigation, Redux Toolkit, Socket.io Client

**Structure:**
```
rider-app/
├── src/
│   ├── api/               # API client & endpoints
│   ├── assets/            # Images, fonts, icons
│   │   ├── fonts/
│   │   └── images/
│   ├── components/        # App-specific components
│   ├── hooks/             # Custom React hooks
│   ├── navigation/        # React Navigation setup
│   ├── screens/           # Screen components
│   │   ├── auth/          # PhoneEntryScreen, OTPVerifyScreen, ProfileSetupScreen
│   │   └── home/          # HomeScreen, RideRequestScreen
│   ├── store/             # Redux store & slices
│   │   ├── index.ts
│   │   └── slices/        # authSlice, rideSlice, mapSlice
│   └── utils/             # Helper functions
├── android/               # Native Android project
├── ios/                   # Native iOS project
└── package.json
```

**Key Files:**
- `src/store/index.ts` - Redux store configuration
- `src/store/slices/authSlice.ts` - Authentication state
- `src/store/slices/rideSlice.ts` - Ride booking state
- `src/screens/auth/PhoneEntryScreen.tsx` - Login flow entry

#### `apps/driver-app/`

**Purpose:** React Native mobile app for drivers

**Structure:**
```
driver-app/
├── src/
│   └── screens/
│       └── home/          # Driver home screen
└── package.json
```

#### `apps/admin-app/`

**Purpose:** React Native mobile app for administrators

**Structure:**
```
admin-app/
├── src/
│   └── screens/
│       └── dashboard/     # Admin dashboard
└── package.json
```

#### `apps/admin-web/`

**Purpose:** React web application for admin panel (placeholder)

### `services/` - Backend Microservices

**Purpose:** Independently deployable services handling specific business domains.

**Pattern:** Each service follows a consistent structure with Express.js, TypeScript, and shared packages.

#### Service Internal Structure

```
service-name/
├── src/
│   ├── index.ts           # Entry point - Express app setup
│   ├── routes/            # HTTP route definitions
│   │   └── *.routes.ts    # Route handlers with validation
│   ├── controllers/       # Request handlers (optional)
│   ├── services/          # Business logic layer
│   │   └── *.service.ts   # Domain services
│   ├── handlers/          # Kafka event handlers
│   │   └── *.handler.ts   # Event processors
│   ├── middleware/        # Express middleware
│   │   ├── auth.middleware.ts
│   │   ├── error.middleware.ts
│   │   ├── validation.middleware.ts
│   │   └── metrics.middleware.ts
│   ├── socket/            # WebSocket handlers (location-service only)
│   │   └── handlers.ts
│   ├── config/            # Service-specific config
│   ├── types/             # TypeScript interfaces
│   └── utils/             # Helper functions
├── tests/                 # Jest test files
├── package.json           # Dependencies & scripts
└── tsconfig.json          # TypeScript configuration
```

#### Key Service Examples

**Auth Service (`services/auth-service/`):**

```
auth-service/
├── src/
│   ├── index.ts                    # Express app, middleware setup
│   ├── routes/
│   │   └── auth.routes.ts          # /register, /login, /otp, /refresh
│   ├── services/
│   │   └── auth.service.ts         # JWT generation, OTP logic
│   ├── middleware/
│   │   ├── auth.middleware.ts      # Token validation
│   │   ├── error.middleware.ts     # Error handling
│   │   ├── request.middleware.ts   # Request logging
│   │   ├── validation.middleware.ts # express-validator wrapper
│   │   └── metrics.middleware.ts   # Prometheus metrics
│   ├── controllers/                # (Not used - routes handle directly)
│   ├── types/
│   └── utils/
└── tests/
```

**Location Service (`services/location-service/`):**

```
location-service/
├── src/
│   ├── index.ts                    # Express + Socket.IO server
│   ├── routes/
│   │   └── location.routes.ts      # Location API endpoints
│   ├── services/
│   │   └── location.service.ts     # Geo operations
│   ├── handlers/
│   │   └── kafka.handler.ts        # Kafka event consumers
│   └── socket/
│       └── handlers.ts             # WebSocket event handlers
```

**Ride Service (`services/ride-service/`):**

```
ride-service/
├── src/
│   ├── index.ts                    # Express app + Kafka consumer startup
│   ├── routes/
│   │   └── ride.routes.ts          # Ride CRUD endpoints
│   ├── services/
│   │   └── ride.service.ts         # Ride business logic
│   └── handlers/
│       └── kafka.handler.ts        # Payment events, driver location
```

### `packages/` - Shared Packages

**Purpose:** Reusable code shared across services and apps via npm workspaces.

**Naming Convention:** All packages use `@ridex/` namespace.

#### `packages/shared-types/`

**Purpose:** TypeScript interfaces, types, and DTOs for the entire platform.

**Key Exports:**
- `User`, `Driver`, `Ride`, `Payment`, `VehicleType` - Core domain types
- `UserRole`, `RideStatus`, `PaymentStatus` - Enums
- `ApiResponse<T>`, `PaginatedResponse<T>` - API response wrappers
- `WebSocketEvents` - WebSocket event type definitions
- `KafkaEvent<T>`, event interfaces - Kafka message types
- `GeoJSON` namespace - GeoJSON types for location data
- `FareBreakdown`, `FareEstimateRequest` - Fare calculation types

**Structure:**
```
shared-types/
├── src/
│   └── index.ts          # All type exports
├── package.json
└── tsconfig.json
```

#### `packages/database/`

**Purpose:** Prisma ORM configuration and database client.

**Structure:**
```
database/
├── prisma/
│   ├── schema.prisma     # Database schema definition
│   └── seed.ts           # Seed data for development
├── src/
│   ├── index.ts          # Export prisma client
│   └── client.ts         # Prisma client singleton
└── package.json
```

**Usage:**
```typescript
import { prisma } from '@ridex/database';

const user = await prisma.user.findUnique({ where: { id } });
```

#### `packages/kafka-client/`

**Purpose:** Kafka producer/consumer wrapper with typed topics.

**Key Exports:**
- `KafkaClient` class - Producer/consumer management
- `KAFKA_TOPICS` - Topic name constants
- `createKafkaClient()` - Factory function
- `parseMessageValue<T>()` - Message deserialization helper

**Structure:**
```
kafka-client/
├── src/
│   └── index.ts          # Kafka client implementation
└── package.json
```

#### `packages/logger/`

**Purpose:** Winston logger with service context.

**Key Exports:**
- `createLogger(options)` - Creates service-specific logger
- `logger` - Default logger instance

**Structure:**
```
logger/
├── src/
│   └── index.ts          # Winston configuration
└── package.json
```

#### `packages/config/`

**Purpose:** Configuration validation and loading utilities.

**Key Exports:**
- `loadConfig()` - Validates env vars with Zod
- `getServiceConfig(name)` - Service-specific config object
- `VEHICLE_TYPES` - Vehicle type constants
- `DEFAULT_FARE_CONFIG` - Default fare settings

**Structure:**
```
config/
├── src/
│   └── index.ts          # Config utilities
└── package.json
```

#### `packages/auth-middleware/`

**Purpose:** JWT validation middleware for Express.

**Structure:**
```
auth-middleware/
└── (implementation files)
```

#### `packages/ui-components/`

**Purpose:** React Native UI component library with neomorphic design.

**Key Exports:**
- Theme: `colors`, `spacing`, `borderRadius`, `typography`, `neomorphicShadows`
- Basic Components: `NeomorphicButton`, `NeomorphicInput`, `NeomorphicCard`
- Display Components: `Avatar`, `Badge`, `Chip`, `Rating`, `PriceDisplay`
- Input Components: `OTPInput`, `SearchBar`
- Overlay Components: `Modal`, `BottomSheet`, `Loader`
- Domain Components: `VehicleCard`, `DriverInfoCard`, `QuickActions`

**Structure:**
```
ui-components/
├── src/
│   ├── index.ts          # Component exports
│   ├── components/       # React Native components
│   ├── hooks/            # Shared hooks
│   ├── styles/
│   │   ├── globalStyles.ts
│   │   └── index.ts
│   ├── theme/
│   │   └── index.ts      # Colors, spacing, shadows
│   └── utils/            # Helper functions
└── package.json
```

### `infrastructure/` - Infrastructure Configuration

**Purpose:** Docker, Kubernetes, Terraform, and Kong configuration.

**Structure:**
```
infrastructure/
├── docker/
│   ├── Dockerfile.service    # Generic Dockerfile for services
│   ├── init-scripts/
│   │   ├── postgres/         # PostgreSQL init scripts
│   │   └── mongo/            # MongoDB init scripts
│   ├── prometheus/
│   │   └── prometheus.yml    # Prometheus config
│   └── grafana/
│       └── provisioning/     # Grafana dashboards & datasources
├── kubernetes/               # K8s manifests (placeholder)
├── terraform/                # IaC for cloud (placeholder)
└── kong/
    └── kong.yml              # API Gateway declarative config
```

## Key File Locations

### Entry Points

| Service | Path | Port |
|---------|------|------|
| Auth Service | `services/auth-service/src/index.ts` | 8001 |
| User Service | `services/user-service/src/index.ts` | 8002 |
| Ride Service | `services/ride-service/src/index.ts` | 8003 |
| Driver Service | `services/driver-service/src/index.ts` | 8004 |
| Location Service | `services/location-service/src/index.ts` | 8005 |
| Matching Service | `services/matching-service/src/index.ts` | 8006 |

### Configuration Files

| Purpose | Path |
|---------|------|
| Root Package | `package.json` |
| Turborepo Config | `turbo.json` |
| TypeScript Base | `tsconfig.base.json` |
| Database Schema | `packages/database/prisma/schema.prisma` |
| Kong API Gateway | `infrastructure/kong/kong.yml` |
| Docker Compose (Full) | `docker-compose.full.yml` |
| Environment Template | `.env.example` |

### Core Business Logic

| Domain | Path |
|--------|------|
| Auth Logic | `services/auth-service/src/services/auth.service.ts` |
| User Management | `services/user-service/src/services/user.service.ts` |
| Ride Operations | `services/ride-service/src/services/ride.service.ts` |
| Driver Operations | `services/driver-service/src/services/driver.service.ts` |
| Location Tracking | `services/location-service/src/socket/handlers.ts` |
| Matching Algorithm | `services/matching-service/src/handlers/matching.handler.ts` |

### Shared Types

| Type Category | Path |
|---------------|------|
| User/Driver Types | `packages/shared-types/src/index.ts` (lines 7-68) |
| Ride Types | `packages/shared-types/src/index.ts` (lines 102-163) |
| Payment Types | `packages/shared-types/src/index.ts` (lines 165-192) |
| WebSocket Events | `packages/shared-types/src/index.ts` (lines 331-351) |
| Kafka Events | `packages/shared-types/src/index.ts` (lines 353-387) |

## Naming Conventions

### Files

| Type | Pattern | Example |
|------|---------|---------|
| Route files | `*.routes.ts` | `auth.routes.ts`, `ride.routes.ts` |
| Service files | `*.service.ts` | `auth.service.ts`, `ride.service.ts` |
| Middleware files | `*.middleware.ts` | `auth.middleware.ts`, `error.middleware.ts` |
| Handler files | `*.handler.ts` | `kafka.handler.ts`, `matching.handler.ts` |
| Test files | `*.test.ts` or `*.spec.ts` | `auth.service.test.ts` |
| Screen components | `*Screen.tsx` | `HomeScreen.tsx`, `LoginScreen.tsx` |
| React components | `PascalCase.tsx` | `NeomorphicButton.tsx`, `VehicleCard.tsx` |

### Directories

| Type | Pattern | Example |
|------|---------|---------|
| Service directories | `*-service` | `auth-service`, `ride-service` |
| App directories | `*-app` | `rider-app`, `driver-app` |
| Package directories | `kebab-case` | `shared-types`, `kafka-client` |

### TypeScript

| Element | Convention | Example |
|---------|------------|---------|
| Interfaces | PascalCase | `User`, `Ride`, `ApiResponse` |
| Types | PascalCase | `UserRole`, `RideStatus` |
| Enums | PascalCase, SCREAMING_SNAKE values | `UserRole.RIDER`, `RideStatus.REQUESTED` |
| Constants | SCREAMING_SNAKE | `KAFKA_TOPICS`, `VEHICLE_TYPES` |
| Functions | camelCase | `createLogger()`, `parseMessageValue()` |
| Classes | PascalCase | `KafkaClient`, `PrismaClient` |

## Where to Add New Code

### New Feature (Backend)

1. **Define types** in `packages/shared-types/src/index.ts`
2. **Add database schema** in `packages/database/prisma/schema.prisma` if needed
3. **Create routes** in `services/{service}/src/routes/{feature}.routes.ts`
4. **Implement logic** in `services/{service}/src/services/{feature}.service.ts`
5. **Add Kafka handlers** in `services/{service}/src/handlers/{feature}.handler.ts` if event-driven
6. **Write tests** in `services/{service}/tests/{feature}.test.ts`

### New Service

1. **Create directory** `services/{name}-service/`
2. **Add package.json** with `@ridex/{name}-service` name
3. **Create entry point** `src/index.ts` following existing service pattern
4. **Add to docker-compose.full.yml** with port assignment
5. **Add to Kong config** `infrastructure/kong/kong.yml` for routing
6. **Add service URL** to API Gateway environment variables

### New Mobile App Screen

1. **Create screen file** `apps/{app}/src/screens/{ScreenName}Screen.tsx`
2. **Add to navigation** in `apps/{app}/src/navigation/`
3. **Update Redux slice** if needed in `apps/{app}/src/store/slices/`

### New Shared Component

1. **Create component** `packages/ui-components/src/components/{ComponentName}.tsx`
2. **Export from index** `packages/ui-components/src/index.ts`
3. **Add styles** in `packages/ui-components/src/styles/` if needed

### New Kafka Topic

1. **Add to KAFKA_TOPICS** in `packages/kafka-client/src/index.ts`
2. **Define event type** in `packages/shared-types/src/index.ts`
3. **Implement producer** in emitting service
4. **Implement consumer** in consuming service handler

## Implementation Status by Service

| Service | Files | Routes | Services | Handlers | Status |
|---------|-------|--------|----------|----------|--------|
| auth-service | 9 | Complete | Complete | - | **Complete** |
| user-service | 9 | Complete | Complete | - | **Complete** |
| ride-service | 4 | Complete | Complete | Complete | **Partial** |
| driver-service | 5 | Complete | Complete | - | **Partial** |
| location-service | 4 | Complete | Complete | Complete | **Partial** |
| matching-service | 2 | - | - | Complete | **Skeleton** |
| notification-service | 6 | Complete | Complete | Complete | **Partial** |
| chat-service | 1 | - | - | - | **Skeleton** |
| map-service | 1 | - | - | - | **Skeleton** |
| surge-service | 1 | - | - | - | **Skeleton** |
| safety-service | 3 | Complete | - | - | **Skeleton** |
| admin-service | 4 | Complete | - | - | **Skeleton** |
| api-gateway | 0 | - | - | - | **Missing** |
| analytics-service | 0 | - | - | - | **Missing** |
| payment-service | 0 | - | - | - | **Missing** |
| scheduler-service | 0 | - | - | - | **Missing** |

## Special Directories

### `.planning/`

**Purpose:** Planning documents, phase specifications, codebase analysis

**Contains:** Subdirectory `codebase/` for architecture/structure documents

**Generated:** Yes (by GSD commands)

**Committed:** Yes

### `.github/workflows/`

**Purpose:** GitHub Actions CI/CD pipelines

**Contains:** YAML workflow definitions

### `node_modules/`

**Purpose:** Dependencies (managed by npm)

**Generated:** Yes (`npm install`)

**Committed:** No (in `.gitignore`)

### `dist/`

**Purpose:** Compiled TypeScript output

**Generated:** Yes (`turbo run build`)

**Committed:** No (in `.gitignore`)

## Gaps & Recommendations

### Critical Gaps
1. **4 services have zero implementation** - api-gateway, analytics-service, payment-service, scheduler-service
2. **Incomplete mobile apps** - Only rider app has screens, still missing many
3. **No shared validation schemas** - Each service defines own validation

### Recommendations
1. Prioritize completing api-gateway first (blocks all other services)
2. Add shared validation package with Zod schemas
3. Complete rider app screens before driver/admin apps
4. Add integration tests in each service

---

*Structure analysis: 2025-03-25*