import { createHmac } from "crypto";

export const BASE_URL = process.env.RIDEX_API_URL || "http://localhost:8000";
export const JWT_SECRET = process.env.JWT_SECRET || "ridex-jwt-secret-dev-key";
export const ADMIN_JWT_SECRET =
  process.env.JWT_SECRET || "admin-service-secret-key";
export const STEP_TIMEOUT = 10000;

function base64UrlEncode(data: string): string {
  return Buffer.from(data).toString("base64url");
}

export function signJWT(
  payload: Record<string, unknown>,
  secret: string,
  expiresInSec = 3600,
): string {
  const header = { alg: "HS256", typ: "JWT" };
  const now = Math.floor(Date.now() / 1000);
  const fullPayload = { ...payload, iat: now, exp: now + expiresInSec };

  const headerB64 = base64UrlEncode(JSON.stringify(header));
  const payloadB64 = base64UrlEncode(JSON.stringify(fullPayload));
  const signature = createHmac("sha256", secret)
    .update(`${headerB64}.${payloadB64}`)
    .digest("base64url");

  return `${headerB64}.${payloadB64}.${signature}`;
}

export function generateGatewayToken(
  userId: string,
  role: string,
  email?: string,
): string {
  return signJWT({ userId, role, email }, JWT_SECRET);
}

export function generateAdminToken(
  adminId: string,
  role: "ADMIN" | "SUPER_ADMIN" | "SUPPORT",
  email?: string,
): string {
  return signJWT(
    { sub: adminId, role, email: email || "admin@ridex.io" },
    ADMIN_JWT_SECRET,
  );
}

export function generateDualToken(
  userId: string,
  role: string,
  email?: string,
): string {
  return signJWT(
    { userId, sub: userId, role, email: email || "user@ridex.io" },
    JWT_SECRET,
  );
}

export function generateExpiredToken(userId: string, role: string): string {
  return signJWT(
    { userId, role, email: "expired@ridex.io" },
    JWT_SECRET,
    -3600,
  );
}

export function generateWrongSecretToken(userId: string, role: string): string {
  return signJWT(
    { userId, role, email: "wrong@ridex.io" },
    "completely-different-secret",
  );
}

export interface StepResult {
  name: string;
  passed: boolean;
  durationMs: number;
  status: number;
  message: string;
}

export async function step(
  name: string,
  fn: () => Promise<{ status: number; body: unknown }>,
): Promise<StepResult> {
  const start = Date.now();
  try {
    const { status, body } = await fn();
    const duration = Date.now() - start;
    const passed = status >= 200 && status < 300;
    const result: StepResult = {
      name,
      passed,
      durationMs: duration,
      status,
      message: passed ? "PASS" : `FAIL (HTTP ${status})`,
    };
    printResult(result);
    return result;
  } catch (err: any) {
    const duration = Date.now() - start;
    const result: StepResult = {
      name,
      passed: false,
      durationMs: duration,
      status: 0,
      message: `ERROR: ${err.message}`,
    };
    printResult(result);
    return result;
  }
}

function printResult(r: StepResult) {
  const icon = r.passed ? "✓" : "✗";
  const color = r.passed ? "\x1b[32m" : "\x1b[31m";
  const reset = "\x1b[0m";
  console.log(
    `  ${color}${icon}${reset} ${r.name}  ${r.message}  HTTP ${r.status || "N/A"}  ${r.durationMs}ms`,
  );
}

export function printHeader(title: string) {
  console.log(`\n${"═".repeat(70)}`);
  console.log(`  ${title}`);
  console.log(`${"═".repeat(70)}`);
}

export function printSummary(results: StepResult[]) {
  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  const total = results.length;
  const totalMs = results.reduce((s, r) => s + r.durationMs, 0);
  console.log(`\n${"─".repeat(70)}`);
  console.log(
    `  Results: ${passed}/${total} passed, ${failed} failed  (${totalMs}ms total)`,
  );
  console.log(`${"─".repeat(70)}\n`);
}

export async function apiRequest(
  method: string,
  path: string,
  options: {
    token?: string;
    body?: unknown;
    headers?: Record<string, string>;
  } = {},
): Promise<{ status: number; body: unknown }> {
  const url = `${BASE_URL}${path}`;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...options.headers,
  };
  if (options.token) {
    headers["Authorization"] = `Bearer ${options.token}`;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), STEP_TIMEOUT);

  try {
    const res = await fetch(url, {
      method,
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
    let body: unknown;
    const text = await res.text();
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
    return { status: res.status, body };
  } finally {
    clearTimeout(timeout);
  }
}

export const SURGE_ZONE_POLYGON = {
  type: "Polygon" as const,
  coordinates: [
    [
      [-73.9857, 40.7484],
      [-73.9857, 40.7584],
      [-73.9757, 40.7584],
      [-73.9757, 40.7484],
      [-73.9857, 40.7484],
    ],
  ],
};

export const OUTSIDE_ZONE_COORDS = { lat: 40.7128, lng: -74.006 };
export const INSIDE_ZONE_COORDS = { lat: 40.7534, lng: -73.9807 };
export const ZONE_EDGE_COORDS = { lat: 40.7484, lng: -73.9857 };
