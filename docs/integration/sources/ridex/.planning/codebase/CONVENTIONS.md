# Conventions

**Generated:** 2026-03-25
**Focus:** Coding Conventions

## Overview

This document captures the coding patterns, naming conventions, and best practices used across the RideX codebase.

## TypeScript Conventions

### Naming

| Type | Convention | Example |
|------|------------|---------|
| Interfaces | PascalCase | `User`, `RideRequest` |
| Types | PascalCase | `UserRole`, `RideStatus` |
| Functions | camelCase | `calculateFare()`, `validateUser()` |
| Constants | SCREAMING_SNAKE_CASE | `KAFKA_TOPICS`, `JWT_SECRET` |
| Files | kebab-case | `auth.routes.ts`, `user.service.ts` |
| Classes | PascalCase | `AuthService`, `KafkaClient` |

### Type Definitions

```typescript
// Prefer interfaces for object shapes
export interface User {
  id: string;
  name: string;
}

// Prefer type for unions and primitives
export type UserRole = 'RIDER' | 'DRIVER' | 'ADMIN';

// Use readonly for immutable data
export interface Config {
  readonly apiKey: string;
  readonly timeout: number;
}
```

## Express Service Pattern

### Route Handler Structure

```typescript
// routes/*.routes.ts
import { Router } from 'express';
import { validateRequest } from '../middleware/validation.middleware';
import { requireAuth, requireRole } from '../middleware/auth.middleware';

const router = Router();

// GET with auth
router.get('/profile',
  requireAuth,
  getProfile
);

// POST with validation
router.post('/ride',
  requireAuth,
  validateRequest(createRideSchema),
  createRide
);

export default router;
```

### Service Layer Pattern

```typescript
// services/*.service.ts
export class RideService {
  constructor(
    private prisma: PrismaClient,
    private redis: RedisClient,
    private kafka: KafkaProducer
  ) {}

  async createRide(data: CreateRideDTO): Promise<Ride> {
    // 1. Validate business rules
    // 2. Database operations
    // 3. Emit events
    // 4. Return result
  }
}
```

### Error Handling

```typescript
// Custom error classes
export class AppError extends Error {
  constructor(
    public message: string,
    public statusCode: number = 500,
    public code: string = 'INTERNAL_ERROR'
  ) {
    super(message);
  }
}

// Usage
throw new AppError('Driver not found', 404, 'DRIVER_NOT_FOUND');

// Middleware catches all errors
app.use(errorMiddleware);
```

## Validation Pattern

### Using express-validator

```typescript
import { body, validationResult } from 'express-validator';

export const createRideValidation = [
  body('pickupLat').isFloat({ min: -90, max: 90 }),
  body('pickupLng').isFloat({ min: -180, max: 180 }),
  body('vehicleTypeId').isUUID(),
];
```

### Using Zod (Mobile Apps)

```typescript
import { z } from 'zod';

const profileSchema = z.object({
  firstName: z.string().min(2),
  lastName: z.string().min(2),
  email: z.string().email().optional(),
});
```

## React Native Patterns

### Screen Structure

```typescript
// screens/ExampleScreen.tsx
import React from 'react';
import { View, StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSelector, useDispatch } from 'react-redux';

export const ExampleScreen: React.FC = () => {
  const navigation = useNavigation();
  const dispatch = useDispatch();
  const user = useSelector(state => state.auth.user);

  return (
    <View style={styles.container}>
      {/* Screen content */}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0A0A0A',
  },
});
```

### Redux Slice Pattern

```typescript
// store/slices/exampleSlice.ts
import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';

export const fetchSomething = createAsyncThunk(
  'example/fetch',
  async (id: string) => {
    const response = await api.get(`/something/${id}`);
    return response.data;
  }
);

const slice = createSlice({
  name: 'example',
  initialState: { data: null, loading: false, error: null },
  reducers: {
    clearError: (state) => { state.error = null; },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchSomething.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchSomething.fulfilled, (state, action) => {
        state.loading = false;
        state.data = action.payload;
      });
  },
});
```

## Neomorphic UI Theme

### Colors

```typescript
export const colors = {
  background: {
    primary: '#0A0A0A',    // Deep Black
    secondary: '#1A1A1A',   // Soft Black
    elevated: '#252525',    // Card background
  },
  rider: { primary: '#2563EB' },   // Blue
  driver: { primary: '#059669' },  // Green
  admin: { primary: '#DC2626' },   // Red
};
```

### Button Style

```typescript
export const neomorphicButton = {
  shadowColor: '#000',
  shadowOffset: { width: 4, height: 4 },
  shadowOpacity: 0.3,
  shadowRadius: 8,
  elevation: 8,
};
```

## Kafka Event Pattern

### Topic Naming

```
{domain}.{entity}.{action}

Examples:
- ride.trip.requested
- ride.trip.accepted
- driver.location.updated
- payment.transaction.completed
```

### Event Structure

```typescript
interface KafkaEvent<T> {
  key: string;        // Entity ID for partitioning
  value: T;           // Event payload
  timestamp: number;  // Unix timestamp
  headers?: Record<string, string>;
}
```

## Gaps & Recommendations

### Missing Conventions
1. **No shared validation schemas** - Each service repeats validation
2. **No API response standard** - Inconsistent response formats
3. **No logging standard** - Inconsistent log formats

### Recommendations
1. Create `packages/validation` with shared Zod schemas
2. Create `packages/api-response` with standard response builders
3. Implement structured logging with Pino or Winston
4. Add ESLint + Prettier config to root
5. Create API documentation with OpenAPI/Swagger
