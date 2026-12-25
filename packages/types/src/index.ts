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
  VAN = 'VAN',
  MINIBUS = 'MINIBUS',
}

export enum PaymentMethod {
  CASH = 'CASH',
  WALLET = 'WALLET',
}

export type PaymentStatus = 'PENDING' | 'PROCESSING' | 'SUCCESS' | 'FAILED' | 'REFUNDED';

export type DriverStatus =
  | 'ONLINE'
  | 'OFFLINE'
  | 'BUSY'
  | 'ON_TRIP'
  | 'SUSPENDED_TEMPORARY'
  | 'SUSPENDED_PERMANENT';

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
  paymentStatus: PaymentStatus;
  paymentId?: string | null;
  requestedAt: string;
  matchedAt?: string;
  driverArrivedAt?: string;
  startedAt?: string;
  completedAt?: string;
  cancelledAt?: string;
  cancelReason?: string;
  scheduledFor?: string | null;
  startPin?: string | null;
  negotiationOfferId?: string | null;
}

// ─── Realtime Events ───────────────────────────────────────

export interface DriverLocationUpdate {
  driverId: string;
  lat: number;
  lng: number;
  heading?: number;
  timestamp?: string;
}

export interface RiderLocationUpdate {
  riderId: string;
  lat: number;
  lng: number;
  heading?: number;
}

export interface TripStatusUpdate {
  tripId: string;
  status: TripStatus;
  timestamp?: string;
  /** Set when a driver marks arrival at an intermediate multi-stop (TripStop.id). */
  stopArrived?: string;
}

export interface ChatMessage {
  id: string;
  conversationId?: string;
  senderId: string;
  content: string;
  type?: 'text' | 'image' | 'location' | 'system';
  createdAt: string;
}

export interface DispatchAlert {
  id: string;
  type: string;
  severity: string;
  title: string;
  message: string;
  tripId?: string;
  acknowledged: boolean;
  createdAt: string;
}

export interface TripOffer {
  tripId: string;
  timeout: number;
  fare?: number | string;
  distanceMeters?: number | null;
  pickupAddress: string;
  pickupLat: number;
  pickupLng: number;
  destinationAddress: string;
  destinationLat: number;
  destinationLng: number;
  vehicleType: VehicleType;
  paymentMethod?: PaymentMethod;
}

export interface SocketErrorPayload {
  event: string;
  error: string;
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
  'rider:location': (data: RiderLocationUpdate) => void;
  'driver:status': (data: { driverId: string; status: DriverStatus | string }) => void;
  'driver:status:rejected': (data: { status: DriverStatus | string; reason: string }) => void;
  'trip:offer': (data: TripOffer) => void;
  'trip:status': (data: TripStatusUpdate) => void;
  'trip:error': (data: SocketErrorPayload) => void;
  'match:found': (data: { tripId: string; driverId: string; eta?: number }) => void;
  'match:failed': (data: { tripId: string; reason: string }) => void;
  'dispatch:alert': (data: DispatchAlert) => void;
  'message:new': (data: ChatMessage) => void;
  'notification:new': (data: {
    id: string;
    type: string;
    title: string;
    body: string;
    data?: Record<string, unknown> | null;
    createdAt: string;
  }) => void;
  'negotiation:offer': (data: { offerId: string; [key: string]: unknown }) => void;
  'negotiation:response': (data: { offerId: string; response: unknown }) => void;
  'negotiation:accepted': (data: {
    offerId: string;
    tripId: string;
    driverUserId: string;
    agreedAmount: number | string;
  }) => void;
  'negotiation:chosen': (data: {
    offerId: string;
    tripId: string;
    riderId: string;
    agreedAmount: number | string;
  }) => void;
  'negotiation:expired': (data: { offerId: string }) => void;
  'negotiation:withdrawn': (data: { offerId: string }) => void;
}

export interface ClientToServerEvents {
  'driver:location': (data: { lat: number; lng: number; heading?: number }) => void;
  'rider:location': (data: { lat: number; lng: number; heading?: number }) => void;
  'driver:status': (status: 'ONLINE' | 'OFFLINE' | { status: 'ONLINE' | 'OFFLINE' }) => void;
  'trip:accept': (data: { tripId: string }) => void;
  'trip:decline': (data: { tripId: string }) => void;
  'trip:join': (tripId: string) => void;
  'trip:leave': (tripId: string) => void;
  /** Driver ARRIVED only — all other status writes are REST-only and CAS-gated. */
  'trip:status': (data: { tripId: string; status: 'ARRIVED' }) => void;
  'message:send': (data: { tripId: string; content: string }) => void;
}
