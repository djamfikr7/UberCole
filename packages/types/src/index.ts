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
  MERCHANT = 'MERCHANT',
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
  SCHEDULED = 'SCHEDULED',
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

export interface TripStop {
  id: string;
  tripId: string;
  sequence: number;
  lat: number;
  lng: number;
  address: string;
  arrivedAt?: string;
  createdAt: string;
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
  stops?: TripStop[];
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
  /** Set when a driver marks arrival at an intermediate multi-stop (TripStop.id). */
  stopArrived?: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  content: string;
  type: 'text' | 'image' | 'location' | 'system';
  createdAt: string;
}

// ─── Merchant / Orders ─────────────────────────────────────
export type MerchantKind = 'RESTAURANT' | 'GROCERY';
export type MerchantStatus = 'PENDING' | 'ACTIVE' | 'SUSPENDED';
export type MerchantOrderStatus = 'CREATED' | 'CONFIRMED' | 'DELIVERED' | 'CANCELLED';

export interface Merchant {
  id: string;
  userId: string;
  name: string;
  kind: MerchantKind;
  status: MerchantStatus;
}

export interface MerchantOrderLine {
  itemId: string;
  name: string;
  qty: number;
  price: number;
}

export interface MerchantOrder {
  id: string;
  merchantId: string;
  userId: string;
  items: MerchantOrderLine[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  status: MerchantOrderStatus;
  deliveryId?: string | null;
  createdAt: string;
}

// ─── Wallet / Payouts ──────────────────────────────────────
export interface WalletTotals {
  balance: number;
}

export type PayoutStatus = 'PENDING' | 'CONFIRMED' | 'REJECTED';
export interface PayoutRequest {
  id: string;
  userId: string;
  amount: number;
  method: 'CASH' | 'BANK';
  status: PayoutStatus;
  createdAt: string;
}

// ─── Loyalty / Quests / Promotions ─────────────────────────
export interface LoyaltyTier {
  tier: string;
  minTrips: number;
  maxTripDistanceKm?: number | null;
}

export interface DriverQuest {
  id: string;
  title: string;
  targetTrips: number;
  bonusAmount: number;
}

export interface Promotion {
  code: string;
  discountPct: number;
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
