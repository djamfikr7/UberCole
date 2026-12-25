import { randomUUID } from 'crypto';
import type { Chromosome } from '../types/index.js';

export function getSeedScenarios(): Chromosome[] {
  return [
    happyPathScenario(),
    customerCancellationScenario(),
    driverRejectionScenario(),
    paymentFailureScenario(),
    merchantDelayScenario(),
    concurrentLoadScenario(),
    gpsDriftScenario(),
    networkDisconnectScenario(),
    partialFulfillmentScenario(),
    surgePricingScenario(),
  ];
}

function createChromosome(genes: Array<{ actor: string; action: string; parameters?: Record<string, unknown>; delay_ms?: number }>): Chromosome {
  return {
    id: randomUUID(),
    generation: 0,
    genes: genes.map((g) => ({
      id: randomUUID(),
      actor: g.actor as any,
      action: g.action,
      parameters: g.parameters || {},
      timing: {
        delay_ms: g.delay_ms || 0,
        timeout_ms: 15000,
      },
      inject_fault: null,
    })),
    metadata: {
      createdAt: new Date().toISOString(),
      parentIds: null,
      mutationCount: 0,
      crossoverPoint: null,
    },
  };
}

function happyPathScenario(): Chromosome {
  return createChromosome([
    { actor: 'customer', action: 'login', parameters: { valid: true } },
    { actor: 'customer', action: 'search_restaurant', parameters: { query: 'pizza' } },
    { actor: 'customer', action: 'add_to_cart', parameters: { quantity: 2 } },
    { actor: 'customer', action: 'select_address', parameters: { type: 'saved' } },
    { actor: 'customer', action: 'place_order', parameters: { payment_method: 'card' } },
    { actor: 'merchant', action: 'login', parameters: { valid: true }, delay_ms: 1000 },
    { actor: 'merchant', action: 'accept_order', delay_ms: 2000 },
    { actor: 'merchant', action: 'mark_preparing', delay_ms: 3000 },
    { actor: 'merchant', action: 'mark_ready', delay_ms: 5000 },
    { actor: 'driver', action: 'login', parameters: { valid: true }, delay_ms: 2000 },
    { actor: 'driver', action: 'go_online', delay_ms: 1000 },
    { actor: 'driver', action: 'accept_dispatch', delay_ms: 3000 },
    { actor: 'driver', action: 'navigate_to_pickup', delay_ms: 3000 },
    { actor: 'driver', action: 'confirm_pickup', delay_ms: 1000 },
    { actor: 'driver', action: 'simulate_ride', delay_ms: 5000 },
    { actor: 'driver', action: 'confirm_delivery', delay_ms: 1000 },
    { actor: 'customer', action: 'rate_driver', parameters: { rating: 5 }, delay_ms: 2000 },
  ]);
}

function customerCancellationScenario(): Chromosome {
  return createChromosome([
    { actor: 'customer', action: 'login', parameters: { valid: true } },
    { actor: 'customer', action: 'search_restaurant', parameters: { query: 'burger' } },
    { actor: 'customer', action: 'add_to_cart', parameters: { quantity: 1 } },
    { actor: 'customer', action: 'place_order', parameters: { payment_method: 'card' } },
    { actor: 'merchant', action: 'login', parameters: { valid: true }, delay_ms: 1000 },
    { actor: 'merchant', action: 'accept_order', delay_ms: 2000 },
    { actor: 'customer', action: 'cancel_order', parameters: { reason: 'too_slow' }, delay_ms: 5000 },
    { actor: 'admin', action: 'login', parameters: { valid: true }, delay_ms: 1000 },
    { actor: 'admin', action: 'process_refund', parameters: { order_id: 'latest' } },
  ]);
}

function driverRejectionScenario(): Chromosome {
  return createChromosome([
    { actor: 'customer', action: 'login', parameters: { valid: true } },
    { actor: 'customer', action: 'place_order', parameters: { payment_method: 'card' } },
    { actor: 'merchant', action: 'login', parameters: { valid: true }, delay_ms: 1000 },
    { actor: 'merchant', action: 'accept_order', delay_ms: 2000 },
    { actor: 'merchant', action: 'mark_ready', delay_ms: 5000 },
    { actor: 'driver', action: 'login', parameters: { valid: true }, delay_ms: 2000 },
    { actor: 'driver', action: 'reject_dispatch', parameters: { reason: 'too_far' }, delay_ms: 2000 },
    { actor: 'driver', action: 'go_online', delay_ms: 1000 },
    { actor: 'driver', action: 'accept_dispatch', delay_ms: 5000 },
  ]);
}

function paymentFailureScenario(): Chromosome {
  return createChromosome([
    { actor: 'customer', action: 'login', parameters: { valid: true } },
    { actor: 'customer', action: 'add_to_cart', parameters: { quantity: 3 } },
    { actor: 'customer', action: 'place_order', parameters: { payment_method: 'insufficient_funds' } },
    { actor: 'system', action: 'payment_declined', delay_ms: 1000 },
    { actor: 'customer', action: 'retry_payment', parameters: { payment_method: 'card' }, delay_ms: 5000 },
  ]);
}

function merchantDelayScenario(): Chromosome {
  return createChromosome([
    { actor: 'customer', action: 'login', parameters: { valid: true } },
    { actor: 'customer', action: 'place_order', parameters: { payment_method: 'card' } },
    { actor: 'merchant', action: 'login', parameters: { valid: true } },
    { actor: 'merchant', action: 'accept_order' },
    { actor: 'merchant', action: 'delay_preparation', parameters: { additional_minutes: 20 } },
    { actor: 'merchant', action: 'mark_preparing', delay_ms: 10000 },
    { actor: 'customer', action: 'track_order', delay_ms: 5000 },
  ]);
}

function concurrentLoadScenario(): Chromosome {
  return createChromosome([
    { actor: 'system', action: 'concurrent_order_flood', parameters: { count: 15, interval_ms: 100 } },
    { actor: 'customer', action: 'login', parameters: { valid: true } },
    { actor: 'customer', action: 'place_order', parameters: { payment_method: 'card' } },
    { actor: 'merchant', action: 'login', parameters: { valid: true } },
    { actor: 'merchant', action: 'accept_order' },
  ]);
}

function gpsDriftScenario(): Chromosome {
  return createChromosome([
    { actor: 'customer', action: 'login', parameters: { valid: true } },
    { actor: 'customer', action: 'place_order', parameters: { payment_method: 'card' } },
    { actor: 'merchant', action: 'login', parameters: { valid: true } },
    { actor: 'merchant', action: 'mark_ready' },
    { actor: 'driver', action: 'login', parameters: { valid: true } },
    { actor: 'driver', action: 'accept_dispatch' },
    { actor: 'system', action: 'gps_drift', parameters: { target: 'driver', magnitude_meters: 1000 }, delay_ms: 2000 },
    { actor: 'driver', action: 'simulate_ride', delay_ms: 5000 },
  ]);
}

function networkDisconnectScenario(): Chromosome {
  return createChromosome([
    { actor: 'customer', action: 'login', parameters: { valid: true } },
    { actor: 'customer', action: 'place_order', parameters: { payment_method: 'card' } },
    { actor: 'merchant', action: 'login', parameters: { valid: true } },
    { actor: 'merchant', action: 'accept_order' },
    { actor: 'system', action: 'network_disconnect', parameters: { target: 'merchant', duration_ms: 10000 }, delay_ms: 3000 },
    { actor: 'merchant', action: 'mark_ready', delay_ms: 15000 },
  ]);
}

function partialFulfillmentScenario(): Chromosome {
  return createChromosome([
    { actor: 'customer', action: 'login', parameters: { valid: true } },
    { actor: 'customer', action: 'add_to_cart', parameters: { quantity: 3 } },
    { actor: 'customer', action: 'place_order', parameters: { payment_method: 'card' } },
    { actor: 'merchant', action: 'login', parameters: { valid: true } },
    { actor: 'merchant', action: 'partial_fulfillment', parameters: { unavailable_items: ['item_2'], reason: 'out_of_stock' } },
    { actor: 'merchant', action: 'mark_ready' },
  ]);
}

function surgePricingScenario(): Chromosome {
  return createChromosome([
    { actor: 'admin', action: 'login', parameters: { valid: true } },
    { actor: 'admin', action: 'adjust_surge_pricing', parameters: { zone_id: 'zone_1', multiplier: 2.0 } },
    { actor: 'customer', action: 'login', parameters: { valid: true } },
    { actor: 'customer', action: 'place_order', parameters: { payment_method: 'card' } },
    { actor: 'admin', action: 'view_analytics', parameters: { metric: 'orders', period: '1h' } },
  ]);
}
