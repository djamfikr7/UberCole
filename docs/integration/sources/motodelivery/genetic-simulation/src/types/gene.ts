export type ActorType = 'customer' | 'driver' | 'merchant' | 'admin' | 'system';

export interface GeneTiming {
  delay_ms: number;
  timeout_ms: number;
}

export interface FaultInjection {
  type: string;
  target?: ActorType;
  duration_ms?: number;
  probability?: number;
  parameters?: Record<string, unknown>;
}

export interface Gene {
  id: string;
  actor: ActorType;
  action: string;
  parameters: Record<string, unknown>;
  timing: GeneTiming;
  inject_fault: FaultInjection | null;
}

export interface GeneDefinition {
  action: string;
  actor: ActorType;
  parameterSchema: Record<string, 'string' | 'number' | 'boolean' | 'array' | 'object'>;
  defaultParameters: Record<string, unknown>;
  validValues?: Record<string, unknown[]>;
  dependencies?: string[];
  exclusiveWith?: string[];
}
