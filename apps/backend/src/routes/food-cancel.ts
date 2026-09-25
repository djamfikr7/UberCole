/**
 * food-cancel.ts — pure cancel guards for merchant food orders (ADR-0019).
 *
 * Extracted for testability so route logic and unit tests share one source
 * of truth (no guard-drift between handler and tests).
 */

/** Only CREATED/CONFIRMED orders may be merchant-cancelled. */
export function canMerchantCancel(orderStatus: string): boolean {
  return orderStatus === 'CREATED' || orderStatus === 'CONFIRMED';
}

/**
 * Whether cancelling the order should cascade to the linked courier delivery.
 * True only while the courier has not yet picked up (REQUESTED/ASSIGNED).
 * PICKED_UP/DELIVERED must block the cancel; CANCELLED/null need no action.
 */
export function shouldCascadeCancel(deliveryStatus: string | null): boolean {
  return deliveryStatus === 'REQUESTED' || deliveryStatus === 'ASSIGNED';
}
