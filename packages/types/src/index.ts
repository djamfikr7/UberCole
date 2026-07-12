/**
 * UberCel Shared Types — API contracts, domain entities, events
 * Consumed by both frontend apps and backend
 */

// ─── User ──────────────────────────────────────────────────

export enum UserRole {
  RIDER = 'RIDER',
  DRIVER = 'DRIVER',
  ADMIN = 'ADMIN',
  DISPATCHER = 'DISPATCHER',
}

export interface User {
  id: string;
  email?: string;
  phone?: string;
  fullName: string;
  avatarUrl?: string;
  role: UserRole;
  isVerified: boolean;
}

// ─── Auth ──────────────────────────────────────────────────

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface AuthResponse {
  user: User;
  accessToken: string;
  refreshToken: string;
}

export interface JWTPayload {
  userId: string;
  role: UserRole;
  iat?: number;
  exp?: number;
}

// ─── Trip ──────────────────────────────────────────────────

export enum TripStatus {
  REQUESTED = 'REQUESTED',
  MATCHING = 'MATCHING',
  MATCHED = 'MATCHED',
  DRIVER_ARRIVING = 'DRIVER_ARRIVING',
  ARRIVED = 'ARRIVED',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
  CANCELLED_BY_RIDER = 'CANCELLED_BY_RIDER',
  CANCELLED_BY_DRIVER = 'CANCELLED_BY_DRIVER',
  CANCELLED_BY_SYSTEM = 'CANCELLED_BY_SYSTEM',
  NO_DRIVER_FOUND = 'NO_DRIVER_FOUND',
}

export enum VehicleType {
  ECONOMY = 'ECONOMY',
  COMFORT = 'COMFORT',
  PREMIUM = 'PREMIUM',
  XL = 'XL',
  LUX = 'LUX',
  BIKE = 'BIKE',
}

export enum PaymentMethod {
  CASH = 'CASH',
  WALLET = 'WALLET',
  CARD = 'CARD',
}

export interface Trip {
  id: string;
  riderId: string;
  driverId?: string;
  pickupLat: number;
  pickupLng: number;
  pickupAddress: string;
  destinationLat: number;
  destinationLng: number;
  destinationAddress: string;
  routeEncoded?: string;
  distanceMeters?: number;
  estimatedDurationSec?: number;
  actualDurationSec?: number;
  vehicleType: VehicleType;
  fareEstimate: number;
  fareFinal?: number;
  surgeMultiplier: number;
  paymentMethod: PaymentMethod;
  status: TripStatus;
  requestedAt: string;
  matchedAt?: string;
  driverArrivedAt?: string;
  startedAt?: string;
  completedAt?: string;
  cancelledAt?: string;
  cancelReason?: string;
}

// ─── Realtime Events ───────────────────────────────────────

export interface DriverLocationUpdate {
  driverId: string;
  lat: number;
  lng: number;
  heading?: number;
  timestamp: string;
}

export interface TripStatusUpdate {
  tripId: string;
  status: TripStatus;
  timestamp: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  content: string;
  type: 'text' | 'image' | 'location' | 'system';
  createdAt: string;
}

// ─── API Response ──────────────────────────────────────────

export interface ApiResponse<T> {
  data?: T;
  error?: ApiError;
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    pages?: number;
  };
}

export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

// ─── Socket Events ────────────────────────────────────────

export interface ServerToClientEvents {
  'driver:location': (data: DriverLocationUpdate) => void;
  'driver:status': (data: { driverId: string; status: string }) => void;
  'trip:status': (data: TripStatusUpdate) => void;
  'message:new': (data: ChatMessage) => void;
  'match:found': (data: { tripId: string; driverId: string; eta: number }) => void;
  'match:failed': (data: { tripId: string; reason: string }) => void;
}

export interface ClientToServerEvents {
  'driver:location': (data: { lat: number; lng: number; heading?: number }) => void;
  'driver:status': (status: 'ONLINE' | 'OFFLINE') => void;
  'trip:join': (tripId: string) => void;
  'trip:leave': (tripId: string) => void;
  'trip:status': (data: { tripId: string; status: string }) => void;
  'message:send': (data: { tripId: string; content: string }) => void;
}
