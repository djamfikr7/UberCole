export const orderLifecycleStates = [
  'initial',
  'logged_in',
  'login_failed',
  'has_cart_items',
  'order_placed',
  'order_accepted',
  'preparing',
  'ready',
  'online',
  'offline',
  'dispatch_accepted',
  'dispatch_rejected',
  'at_pickup',
  'picked_up',
  'in_transit',
  'delivered',
  'order_cancelled',
  'cancelled_after_pickup',
] as const;

export type OrderState = typeof orderLifecycleStates[number];

export function isValidTransition(from: OrderState, to: OrderState): boolean {
  const transitions: Record<OrderState, OrderState[]> = {
    initial: ['logged_in', 'login_failed'],
    logged_in: ['has_cart_items', 'online', 'order_placed'],
    login_failed: ['initial'],
    has_cart_items: ['order_placed'],
    order_placed: ['order_accepted', 'order_cancelled', 'preparing'],
    order_accepted: ['preparing', 'order_cancelled'],
    preparing: ['ready', 'order_cancelled'],
    ready: ['dispatch_accepted', 'order_cancelled'],
    online: ['dispatch_accepted', 'dispatch_rejected', 'offline'],
    offline: ['online'],
    dispatch_accepted: ['at_pickup', 'dispatch_rejected'],
    dispatch_rejected: ['online', 'dispatch_accepted'],
    at_pickup: ['picked_up'],
    picked_up: ['in_transit', 'cancelled_after_pickup'],
    in_transit: ['delivered'],
    delivered: ['initial'],
    order_cancelled: ['initial'],
    cancelled_after_pickup: ['initial'],
  };
  return transitions[from]?.includes(to) ?? false;
}
