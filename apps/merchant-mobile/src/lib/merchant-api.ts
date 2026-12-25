/**
 * merchant-api.ts — Typed merchant endpoints + shared domain shapes.
 *
 * Source of truth: apps/backend/src/routes/food.routes.ts (store, order
 * inbox, order transitions, slots), settlement.routes.ts (settlements) and
 * delivery.routes.ts (the courier delivery linked to an order).
 *
 * Capabilities the backend does NOT expose today (verified against the route
 * files): no single-order GET, no PATCH/DELETE for MerchantSlot, and no
 * PATCH for the merchant profile. Screens must not call invented endpoints.
 */

import { apiRequest } from './api-client';

// ---------------------------------------------------------------------------
// Shapes (Prisma models serialized by Fastify; Decimal → string in JSON)
// ---------------------------------------------------------------------------

export interface MerchantOrderItem {
  itemId: string;
  name: string;
  qty: number;
  price: number | string;
}

export interface MerchantOrder {
  id: string;
  merchantId: string;
  userId: string;
  items: MerchantOrderItem[];
  subtotal: number | string;
  deliveryFee: number | string;
  total: number | string;
  status: string;
  deliveryId?: string | null;
  slotId?: string | null;
  pickupWindow?: { start?: string; end?: string } | null;
  createdAt: string;
}

export interface MerchantSlot {
  id: string;
  day: number;
  startMin: number;
  endMin: number;
  capacity: number;
  isActive: boolean;
}

export interface MerchantItem {
  id: string;
  name: string;
  price: number | string;
  category?: string | null;
  isAvailable: boolean;
}

export interface MerchantProfile {
  id: string;
  userId: string;
  name: string;
  kind: string;
  status: string;
  cityId?: string | null;
  commissionRate: number;
  ratingAvg: number;
  createdAt: string;
  items: MerchantItem[];
  slots: MerchantSlot[];
  orders: MerchantOrder[];
}

export interface MerchantStats {
  todayOrders: number;
  todayRevenue: number;
  todayNet?: number;
  pending: number;
  open: number;
}

export interface DeliveryDetail {
  id: string;
  senderId: string;
  courierId?: string | null;
  serviceType: string;
  status: string;
  pickupAddress: string;
  dropoffAddress: string;
  dropoffLat: number;
  dropoffLng: number;
  fare: number | string;
  codAmount?: number | string | null;
  paymentMethod: string;
  codCollected: boolean;
  merchantOrderId?: string | null;
  trackingToken: string;
  deliveredAt?: string | null;
  settledAt?: string | null;
  createdAt: string;
}

export interface NewSlotInput {
  day: number;
  startMin: number;
  endMin: number;
  capacity: number;
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

/** Typed API failure so screens can branch on the HTTP status. */
export class MerchantApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'MerchantApiError';
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Short human reference used in lists and titles (#A1B2C3D4). */
export function orderShortId(id: string): string {
  return `#${id.slice(-8).toUpperCase()}`;
}

/** Mirrors apps/backend/src/routes/food-cancel.ts (CREATED/CONFIRMED only). */
export function isMerchantCancelable(status: string): boolean {
  return status === 'CREATED' || status === 'CONFIRMED';
}

// ---------------------------------------------------------------------------
// Merchant endpoints
// ---------------------------------------------------------------------------

/** GET /merchants/me — full store (items, slots, 20 most recent orders).
 *  Returns null when the signed-in user has not registered a store (404). */
export async function fetchMerchantMe(): Promise<MerchantProfile | null> {
  const res = await apiRequest<{ merchant: MerchantProfile }>('/merchants/me');
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new MerchantApiError(res.status, res.error ?? 'Could not load your store');
  }
  return res.data.merchant;
}

/** GET /merchants/me/orders?status=… — owner order inbox (newest first). */
export async function fetchMerchantOrders(status?: string): Promise<MerchantOrder[]> {
  const query = status && status !== 'ALL' ? `?status=${encodeURIComponent(status)}` : '';
  const res = await apiRequest<{ orders: MerchantOrder[] }>(`/merchants/me/orders${query}`);
  if (!res.ok) {
    throw new MerchantApiError(res.status, res.error ?? 'Could not load orders');
  }
  return res.data.orders;
}

/** GET /merchants/me/stats — today's orders/revenue, pending and open counts. */
export async function fetchMerchantStats(): Promise<MerchantStats> {
  const res = await apiRequest<{ stats: MerchantStats }>('/merchants/me/stats');
  if (!res.ok) {
    throw new MerchantApiError(res.status, res.error ?? 'Could not load today stats');
  }
  return res.data.stats;
}

/**
 * GET one order. The backend has no single-order endpoint, so the detail is
 * resolved from the owner inbox (limit 200 is the server maximum).
 */
export async function fetchMerchantOrder(id: string): Promise<MerchantOrder> {
  const orders = await fetchMerchantOrders();
  const order = orders.find((o) => o.id === id);
  if (!order) {
    throw new MerchantApiError(404, 'Order not found');
  }
  return order;
}

/** GET /deliveries/:id — linked courier delivery (merchant is the sender). */
export async function fetchDelivery(id: string): Promise<DeliveryDetail> {
  const res = await apiRequest<{ delivery: DeliveryDetail }>(`/deliveries/${id}`);
  if (!res.ok) {
    throw new MerchantApiError(res.status, res.error ?? 'Could not load the delivery');
  }
  return res.data.delivery;
}

export type MerchantOrderAction = 'accept' | 'ready' | 'cancel';

/** POST /merchants/me/orders/:id/accept|ready|cancel (strict transitions). */
export async function runOrderAction(
  orderId: string,
  action: MerchantOrderAction,
): Promise<MerchantOrder> {
  const res = await apiRequest<{ order: MerchantOrder }>(
    `/merchants/me/orders/${orderId}/${action}`,
    { method: 'POST' },
  );
  if (!res.ok) {
    throw new MerchantApiError(res.status, res.error ?? 'Could not update the order');
  }
  return res.data.order;
}

/** POST /merchants/:id/slots — owner-scoped slot creation. */
export async function addMerchantSlot(
  merchantId: string,
  input: NewSlotInput,
): Promise<MerchantSlot> {
  const res = await apiRequest<{ slot: MerchantSlot }>(`/merchants/${merchantId}/slots`, {
    method: 'POST',
    body: input,
  });
  if (!res.ok) {
    throw new MerchantApiError(res.status, res.error ?? 'Could not add the slot');
  }
  return res.data.slot;
}
