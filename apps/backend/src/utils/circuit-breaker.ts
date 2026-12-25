/**
 * UberCole Circuit Breaker Utility
 * 
 * Spec §25.1 (RES-1 through RES-3):
 * - Circuit breaker on all external service calls
 * - Retry with exponential backoff (max 3 retries)
 * - Timeout on all I/O operations (configurable per operation)
 * 
 * States: CLOSED (normal) → OPEN (failing) → HALF_OPEN (testing recovery)
 */

export interface CircuitBreakerOptions {
  failureThreshold: number;   // failures before opening (default 5)
  resetTimeoutMs: number;     // time before half-open (default 30s)
  timeoutMs: number;          // per-call timeout (default 10s)
  maxRetries: number;         // retry attempts (default 3)
}

const DEFAULT_OPTIONS: CircuitBreakerOptions = {
  failureThreshold: 5,
  resetTimeoutMs: 30000,
  timeoutMs: 10000,
  maxRetries: 3,
};

type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export class CircuitBreaker {
  private state: CircuitState = 'CLOSED';
  private failureCount = 0;
  private lastFailureTime = 0;
  private readonly name: string;
  private readonly opts: CircuitBreakerOptions;

  constructor(name: string, opts: Partial<CircuitBreakerOptions> = {}) {
    this.name = name;
    this.opts = { ...DEFAULT_OPTIONS, ...opts };
  }

  async exec<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state === 'OPEN') {
      if (Date.now() - this.lastFailureTime >= this.opts.resetTimeoutMs) {
        this.state = 'HALF_OPEN';
      } else {
        throw new Error(`CircuitBreaker[${this.name}]: circuit OPEN — service unavailable`);
      }
    }

    let lastError: Error | undefined;
    for (let attempt = 0; attempt <= this.opts.maxRetries; attempt++) {
      try {
        const result = await this.withTimeout(fn());
        this.onSuccess();
        return result;
      } catch (err) {
        lastError = err as Error;
        if (attempt < this.opts.maxRetries) {
          // Exponential backoff with jitter
          const delay = Math.min(1000 * Math.pow(2, attempt) + Math.random() * 500, 10000);
          await new Promise(r => setTimeout(r, delay));
        }
      }
    }

    this.onFailure();
    throw lastError;
  }

  getState(): CircuitState { return this.state; }
  getFailureCount(): number { return this.failureCount; }

  private onSuccess() {
    this.failureCount = 0;
    this.state = 'CLOSED';
  }

  private onFailure() {
    this.failureCount++;
    this.lastFailureTime = Date.now();
    if (this.failureCount >= this.opts.failureThreshold) {
      this.state = 'OPEN';
    }
  }

  private withTimeout<T>(promise: Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`CircuitBreaker[${this.name}]: timeout after ${this.opts.timeoutMs}ms`)), this.opts.timeoutMs);
      promise.then(r => { clearTimeout(timer); resolve(r); }).catch(e => { clearTimeout(timer); reject(e); });
    });
  }
}

// ─── Pre-configured breakers for external services ───────────
// maxRetries: 0 — the maps service already retries internally (local → public
// fallback), so breaker-level retries would only multiply outage latency.
// failureThreshold: 3 consecutive failures opens the circuit; the default
// resetTimeoutMs (30s) governs the half-open probe interval.
export const photonBreaker = new CircuitBreaker('photon', {
  timeoutMs: 5000,
  failureThreshold: 3,
  maxRetries: 0,
});
export const osrmBreaker = new CircuitBreaker('osrm', {
  timeoutMs: 8000,
  failureThreshold: 3,
  maxRetries: 0,
});
// The public OSRM demo is a different upstream than the local container: a
// dead local instance must not open the breaker for the fallback (it did,
// which silently degraded every route to a straight line).
export const osrmFallbackBreaker = new CircuitBreaker('osrm-fallback', {
  timeoutMs: 8000,
  failureThreshold: 3,
  maxRetries: 0,
});
