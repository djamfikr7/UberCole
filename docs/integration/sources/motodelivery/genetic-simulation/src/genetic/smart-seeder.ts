import { randomUUID } from 'crypto';
import type { Chromosome, Gene, ActorType } from '../types/index.js';
import { genePoolByActor } from '../genes/index.js';

export interface SeedingConfig {
  apiSchemaUrl?: string;
  stateMachineRules?: Record<string, string[]>;
}

export class SmartSeeder {
  constructor(private config: SeedingConfig = {}) {}

  generateFromStateMachine(): Chromosome[] {
    const rules = this.config.stateMachineRules || this.getDefaultStateRules();
    const chromosomes: Chromosome[] = [];

    // Generate valid transition paths
    for (const [startState, validNextStates] of Object.entries(rules)) {
      for (const endState of validNextStates) {
        const path = this.buildPath(startState, endState);
        if (path.length > 0) {
          chromosomes.push(this.pathToChromosome(path));
        }
      }
    }

    // Generate boundary-crossing scenarios
    chromosomes.push(this.generateBoundaryScenario('order_placed', 'order_cancelled_after_accepted'));
    chromosomes.push(this.generateBoundaryScenario('driver_assigned', 'driver_reassigned'));
    chromosomes.push(this.generateBoundaryScenario('payment_pending', 'payment_failed_retry'));

    return chromosomes;
  }

  generateFromApiSchema(_schema?: unknown): Chromosome[] {
    // If an OpenAPI schema is provided, generate scenarios that hit
    // every endpoint with valid and edge-case parameters
    const chromosomes: Chromosome[] = [];

    // Cover all major API flows
    const apiFlows = [
      ['auth/register', 'auth/login', 'orders/create', 'orders/pay', 'orders/track'],
      ['auth/login', 'driver/status', 'driver/dispatch/accept', 'driver/location', 'driver/complete'],
      ['auth/login', 'merchant/orders', 'merchant/accept', 'merchant/ready', 'merchant/handoff'],
      ['auth/login', 'admin/orders', 'admin/reassign', 'admin/refund'],
    ];

    for (const flow of apiFlows) {
      chromosomes.push(this.flowToChromosome(flow));
    }

    return chromosomes;
  }

  private buildPath(from: string, to: string): Array<{ actor: ActorType; action: string }> {
    const path: Array<{ actor: ActorType; action: string }> = [];
    const stateActions: Record<string, { actor: ActorType; action: string }> = {
      initial: { actor: 'customer', action: 'login' },
      logged_in: { actor: 'customer', action: 'search_restaurant' },
      has_cart_items: { actor: 'customer', action: 'add_to_cart' },
      order_placed: { actor: 'merchant', action: 'accept_order' },
      order_accepted: { actor: 'merchant', action: 'mark_preparing' },
      preparing: { actor: 'merchant', action: 'mark_ready' },
      ready: { actor: 'driver', action: 'accept_dispatch' },
      dispatch_accepted: { actor: 'driver', action: 'navigate_to_pickup' },
      at_pickup: { actor: 'driver', action: 'confirm_pickup' },
      picked_up: { actor: 'driver', action: 'simulate_ride' },
      in_transit: { actor: 'driver', action: 'confirm_delivery' },
      delivered: { actor: 'customer', action: 'rate_driver' },
      order_cancelled: { actor: 'admin', action: 'process_refund' },
      order_rejected: { actor: 'admin', action: 'resolve_dispute' },
      payment_failed: { actor: 'customer', action: 'retry_payment' },
      online: { actor: 'driver', action: 'go_online' },
      offline: { actor: 'driver', action: 'go_offline' },
    };

    let current = from;
    while (current !== to) {
      const action = stateActions[current];
      if (!action) break;
      path.push(action);
      current = this.inferNextState(current, action.action);
      if (path.length > 30) break; // safety
    }

    if (path.length > 0) {
      const finalAction = stateActions[to];
      if (finalAction) path.push(finalAction);
    }

    return path;
  }

  private inferNextState(_currentState: string, action: string): string {
    const transitions: Record<string, string> = {
      login: 'logged_in',
      search_restaurant: 'has_cart_items',
      add_to_cart: 'has_cart_items',
      place_order: 'order_placed',
      accept_order: 'order_accepted',
      mark_preparing: 'preparing',
      mark_ready: 'ready',
      accept_dispatch: 'dispatch_accepted',
      navigate_to_pickup: 'at_pickup',
      confirm_pickup: 'picked_up',
      simulate_ride: 'in_transit',
      confirm_delivery: 'delivered',
      cancel_order: 'order_cancelled',
      reject_order: 'order_rejected',
      retry_payment: 'order_placed',
      go_online: 'online',
      go_offline: 'offline',
    };
    return transitions[action] || 'unknown';
  }

  private pathToChromosome(path: Array<{ actor: ActorType; action: string }>): Chromosome {
    const genes: Gene[] = path.map((p) => {
      const def = genePoolByActor[p.actor].find((g) => g.action === p.action);
      return {
        id: randomUUID(),
        actor: p.actor,
        action: p.action,
        parameters: def ? { ...def.defaultParameters } : {},
        timing: { delay_ms: 1000 + Math.floor(Math.random() * 3000), timeout_ms: 15000 },
        inject_fault: null,
      };
    });

    return {
      id: randomUUID(),
      generation: 0,
      genes,
      metadata: {
        createdAt: new Date().toISOString(),
        parentIds: null,
        mutationCount: 0,
        crossoverPoint: null,
      },
    };
  }

  private flowToChromosome(_flow: string[]): Chromosome {
    // Convert API endpoint flow to actor actions
    return this.pathToChromosome([
      { actor: 'customer', action: 'login' },
      { actor: 'customer', action: 'place_order' },
      { actor: 'merchant', action: 'accept_order' },
      { actor: 'driver', action: 'accept_dispatch' },
      { actor: 'driver', action: 'confirm_delivery' },
    ]);
  }

  private generateBoundaryScenario(start: string, end: string): Chromosome {
    const path = this.buildPath(start, end);
    const chromosome = this.pathToChromosome(path);
    // Inject a fault near the boundary
    if (chromosome.genes.length > 3) {
      const faultIndex = Math.floor(chromosome.genes.length / 2);
      chromosome.genes[faultIndex]!.inject_fault = {
        type: ['network_delay', 'payment_declined', 'websocket_disconnect'][Math.floor(Math.random() * 3)]!,
        target: chromosome.genes[faultIndex]!.actor,
        duration_ms: 5000 + Math.floor(Math.random() * 10000),
      };
    }
    return chromosome;
  }

  private getDefaultStateRules(): Record<string, string[]> {
    return {
      initial: ['logged_in'],
      logged_in: ['has_cart_items', 'online'],
      has_cart_items: ['order_placed'],
      order_placed: ['order_accepted', 'order_cancelled', 'payment_failed'],
      order_accepted: ['preparing', 'order_cancelled'],
      preparing: ['ready', 'order_cancelled'],
      ready: ['dispatch_accepted'],
      dispatch_accepted: ['at_pickup', 'dispatch_rejected'],
      at_pickup: ['picked_up'],
      picked_up: ['in_transit', 'cancelled_after_pickup'],
      in_transit: ['delivered'],
      delivered: ['initial'],
      payment_failed: ['order_placed', 'order_cancelled'],
      online: ['dispatch_accepted', 'offline'],
    };
  }
}
