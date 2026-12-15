// ── RideX Test Helpers ──────────────────────────────────────────────────────
// Shared utilities for journey tests

const API_BASE = process.env.RIDEX_API_URL || "http://localhost:8000";

// ── Colors ──────────────────────────────────────────────────────────────────
export const C = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  magenta: "\x1b[35m",
  cyan: "\x1b[36m",
  gray: "\x1b[90m",
  bgGreen: "\x1b[42m",
  bgRed: "\x1b[41m",
  bgYellow: "\x1b[43m",
};

// ── Sleep ───────────────────────────────────────────────────────────────────
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ── API Call ────────────────────────────────────────────────────────────────
export async function apiCall<T = any>(
  method: string,
  path: string,
  body?: unknown,
  token?: string,
  retries = 3,
  retryDelay = 1000,
): Promise<{ status: number; data: T; headers: Headers }> {
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const url = `${API_BASE}${path}`;
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };

      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }

      const opts: RequestInit = {
        method,
        headers,
      };

      if (body && method !== "GET") {
        opts.body = JSON.stringify(body);
      }

      const res = await fetch(url, opts);
      const data = await res.json().catch(() => ({}));

      return {
        status: res.status,
        data: data as T,
        headers: res.headers,
      };
    } catch (err: any) {
      lastError = err;
      if (attempt < retries) {
        await sleep(retryDelay * attempt);
      }
    }
  }

  throw new Error(
    `API call failed after ${retries} retries: ${method} ${path} — ${lastError?.message}`,
  );
}

// ── Wait For ────────────────────────────────────────────────────────────────
export async function waitFor<T>(
  condition: () => Promise<T | null> | T | null,
  timeout = 30000,
  interval = 1000,
): Promise<T> {
  const start = Date.now();

  while (Date.now() - start < timeout) {
    const result = await condition();
    if (result !== null && result !== undefined) {
      return result as T;
    }
    await sleep(interval);
  }

  throw new Error(`waitFor timed out after ${timeout}ms`);
}

// ── Generate Test User ──────────────────────────────────────────────────────
let userCounter = 0;

export function generateTestUser(prefix = "testuser"): {
  email: string;
  phone: string;
  name: string;
  password: string;
} {
  userCounter++;
  const ts = Date.now().toString(36);
  return {
    email: `${prefix}_${ts}_${userCounter}@ridex.test`,
    phone: `+1555${String(1000000 + Math.floor(Math.random() * 9000000))}`,
    name: `${prefix.charAt(0).toUpperCase() + prefix.slice(1)} User ${userCounter}`,
    password: `TestPass123!_${ts}`,
  };
}

// ── Generate Test Coordinates ───────────────────────────────────────────────
export function generateTestCoords(
  centerLat = 40.7128,
  centerLng = -74.006,
  radiusKm = 5,
): { lat: number; lng: number } {
  const r = radiusKm / 111.32;
  const lat = centerLat + (Math.random() - 0.5) * 2 * r;
  const lng =
    centerLng +
    ((Math.random() - 0.5) * 2 * r) / Math.cos((centerLat * Math.PI) / 180);
  return { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
}

// ── Log Step ────────────────────────────────────────────────────────────────
export function logStep(
  num: number,
  total: number,
  name: string,
  result: "pass" | "fail" | "skip",
  detail?: string,
): void {
  const icon =
    result === "pass"
      ? `${C.green}✓${C.reset}`
      : result === "fail"
        ? `${C.red}✗${C.reset}`
        : `${C.gray}○${C.reset}`;
  const stepStr = `STEP ${num}/${total}`.padEnd(12);
  const nameStr = `${C.bold}${name}${C.reset}`;
  const detailStr = detail ? ` ${C.gray}— ${detail}${C.reset}` : "";

  console.log(`  ${icon} ${C.dim}${stepStr}${C.reset} ${nameStr}${detailStr}`);
}

// ── Log Summary ─────────────────────────────────────────────────────────────
export function logSummary(
  journeyName: string,
  results: { name: string; result: "pass" | "fail" | "skip" }[],
  totalTimeMs: number,
): void {
  const passed = results.filter((r) => r.result === "pass").length;
  const failed = results.filter((r) => r.result === "fail").length;
  const total = results.length;
  const timeStr =
    totalTimeMs < 1000
      ? `${totalTimeMs}ms`
      : `${(totalTimeMs / 1000).toFixed(1)}s`;

  console.log(`\n${C.bold}${C.cyan}── ${journeyName} Summary ──${C.reset}`);
  console.log(
    `  Steps: ${total} | Passed: ${C.green}${passed}${C.reset} | Failed: ${failed > 0 ? C.red : C.gray}${failed}${C.reset} | Time: ${timeStr}`,
  );

  console.log(`\n  Steps: ${total}`);
  console.log(`  Passed: ${passed}`);
  console.log(`  Failed: ${failed}`);
}

// ── Test Context ────────────────────────────────────────────────────────────
export class TestContext {
  public tokens: Map<string, string> = new Map();
  public createdResources: Array<{
    type: string;
    id: string;
    cleanup?: () => Promise<void>;
  }> = [];
  public metadata: Map<string, any> = new Map();
  public startTime: number = Date.now();

  constructor(public readonly journeyName: string) {}

  setToken(role: string, token: string): void {
    this.tokens.set(role, token);
  }

  getToken(role: string): string | undefined {
    return this.tokens.get(role);
  }

  requireToken(role: string): string {
    const token = this.getToken(role);
    if (!token) {
      throw new Error(`No auth token for role: ${role}`);
    }
    return token;
  }

  trackResource(type: string, id: string, cleanup?: () => Promise<void>): void {
    this.createdResources.push({ type, id, cleanup });
  }

  setMeta(key: string, value: any): void {
    this.metadata.set(key, value);
  }

  getMeta<T = any>(key: string): T | undefined {
    return this.metadata.get(key);
  }

  async cleanup(): Promise<void> {
    const errors: Error[] = [];

    for (const resource of this.createdResources.reverse()) {
      try {
        if (resource.cleanup) {
          await resource.cleanup();
        }
      } catch (err: any) {
        errors.push(
          new Error(
            `Cleanup failed for ${resource.type}/${resource.id}: ${err.message}`,
          ),
        );
      }
    }

    this.tokens.clear();
    this.createdResources = [];
    this.metadata.clear();

    if (errors.length > 0) {
      console.warn(
        `${C.yellow}Warning: ${errors.length} cleanup error(s):${C.reset}`,
        errors.map((e) => e.message).join(", "),
      );
    }
  }

  elapsedMs(): number {
    return Date.now() - this.startTime;
  }
}
