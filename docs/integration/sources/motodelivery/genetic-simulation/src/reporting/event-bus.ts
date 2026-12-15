import { EventEmitter } from 'events';

export interface ExecutionEvent {
  type: 'chromosome_start' | 'chromosome_complete' | 'step_start' | 'step_complete' | 'fault_injected' | 'bug_found' | 'generation_start' | 'generation_complete' | 'evolution_complete' | 'system_log';
  timestamp: string;
  data: Record<string, unknown>;
}

export class EvolutionEventBus extends EventEmitter {
  private static instance: EvolutionEventBus;

  static getInstance(): EvolutionEventBus {
    if (!EvolutionEventBus.instance) {
      EvolutionEventBus.instance = new EvolutionEventBus();
    }
    return EvolutionEventBus.instance;
  }

  emitEvent(event: ExecutionEvent): void {
    this.emit('event', event);
    this.emit(event.type, event);
  }

  onEvent(callback: (event: ExecutionEvent) => void): void {
    this.on('event', callback);
  }

  // @ts-ignore - custom signature override
  removeListener(callback: (event: ExecutionEvent) => void): void {
    this.off('event', callback as (...args: unknown[]) => void);
  }
}
