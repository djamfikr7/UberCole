import * as SecureStore from 'expo-secure-store';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3001';

const REQUEST_TIMEOUT_MS = 10_000;
const MAX_GET_RETRIES = 2;
const RETRY_BASE_MS = 300;

export class ApiError extends Error {
  constructor(public code: string, message: string, public status: number) { super(message); }
}

/** Called when the access token cannot be refreshed (F12: no handshake loop). */
let onSessionExpired: (() => void) | null = null;
export function setSessionExpiredHandler(handler: (() => void) | null): void {
  onSessionExpired = handler;
}
function signalSessionExpired(): void {
  onSessionExpired?.();
}

/** fetch() with a hard timeout. RN has no AbortSignal.timeout, so use an
 *  AbortController + setTimeout (cleared once the request settles). */
async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs: number = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Exponential backoff (300ms * 2^attempt) plus random jitter. */
function backoffDelay(attempt: number): number {
  return RETRY_BASE_MS * 2 ** attempt + Math.floor(Math.random() * 100);
}

let refreshInFlight: Promise<string | null> | null = null;

/** Single-flight refresh — concurrent 401 callers share one in-flight request. */
function refreshAccessToken(): Promise<string | null> {
  if (!refreshInFlight) {
    refreshInFlight = tryRefresh().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

export async function getToken(): Promise<string> {
  if (typeof window !== 'undefined' && window.localStorage) {
    return localStorage.getItem('driver_access_token') ?? '';
  }
  return (await SecureStore.getItemAsync('driver_access_token')) ?? '';
}

/** JWT expiry (epoch ms) read without verifying the signature, or null. */
function jwtExpiresAt(token: string): number | null {
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const json = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
    return typeof json.exp === 'number' ? json.exp * 1000 : null;
  } catch {
    return null;
  }
}

/**
 * Access token guaranteed usable for a socket handshake. The Socket.IO
 * client keeps its handshake auth for every reconnect attempt, so a token
 * captured once at startup expires after 15 minutes and every later
 * reconnect is rejected while the REST client (which refreshes on 401)
 * keeps working. Refresh shortly before expiry instead.
 */
export async function getValidAccessToken(): Promise<string> {
  const token = await getToken();
  const expiresAt = token ? jwtExpiresAt(token) : null;
  if (!token || (expiresAt !== null && expiresAt - Date.now() < 60_000)) {
    const refreshed = await refreshAccessToken();
    if (!refreshed) {
      signalSessionExpired();
      throw new ApiError('SESSION_EXPIRED', 'Session expired — please sign in again.', 401);
    }
    return refreshed;
  }
  return token;
}

async function getRefreshToken(): Promise<string> {
  if (typeof window !== 'undefined' && window.localStorage) {
    return localStorage.getItem('driver_refresh_token') ?? '';
  }
  return (await SecureStore.getItemAsync('driver_refresh_token')) ?? '';
}

async function setTokens(accessToken: string, refreshToken: string): Promise<void> {
  if (typeof window !== 'undefined' && window.localStorage) {
    localStorage.setItem('driver_access_token', accessToken);
    localStorage.setItem('driver_refresh_token', refreshToken);
  } else {
    await SecureStore.setItemAsync('driver_access_token', accessToken);
    await SecureStore.setItemAsync('driver_refresh_token', refreshToken);
  }
}

async function tryRefresh(): Promise<string | null> {
  const refreshToken = await getRefreshToken();
  if (!refreshToken) return null;
  try {
    const res = await fetchWithTimeout(`${API_URL}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) return null;
    // Guard the refresh body — a non-JSON response just fails the refresh.
    const data = await res.json().catch(() => null);
    if (!data || typeof data.accessToken !== 'string' || typeof data.refreshToken !== 'string') {
      return null;
    }
    await setTokens(data.accessToken, data.refreshToken);
    return data.accessToken;
  } catch {
    return null;
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const token = await getToken();
  // Use null (not undefined) for body so the fetch signature is satisfied
  // under exactOptionalPropertyTypes (BodyInit | null).
  const bodyPayload: string | null = body !== undefined && body !== null ? JSON.stringify(body) : null;

  // Only send Content-Type when there IS a body — Fastify rejects
  // "Body cannot be empty when content-type is set to application/json"
  // on bodyless POSTs (deliveries assign/pickup/deliver, jobs, etc.).
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  if (bodyPayload !== null) headers['Content-Type'] = 'application/json';

  const maxRetries = method === 'GET' ? MAX_GET_RETRIES : 0;
  let refreshed = false;

  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetchWithTimeout(`${API_URL}${path}`, {
        method,
        headers,
        body: bodyPayload,
      });
    } catch {
      // Network error / timeout — retry GETs with backoff, then fail typed.
      if (attempt < maxRetries) {
        await sleep(backoffDelay(attempt));
        continue;
      }
      throw new ApiError('NETWORK_ERROR', 'Unable to reach server. Check your connection.', 0);
    }

    // Auto-refresh on 401 (single-flight) — retry once with the fresh token.
    if (res.status === 401 && !refreshed) {
      const newToken = await refreshAccessToken();
      if (newToken) {
        headers['Authorization'] = `Bearer ${newToken}`;
        refreshed = true;
        continue;
      }
    }

    // Transient HTTP failures — retry GETs only (never 4xx except 429).
    if (attempt < maxRetries && (res.status === 429 || res.status >= 500)) {
      await sleep(backoffDelay(attempt));
      continue;
    }

    // JSON parse guard — a non-JSON body on a 2xx is a protocol violation;
    // on an error response fall back to the HTTP error below.
    let json: { error?: { code?: string; message?: string } | string; message?: string; data?: unknown } = {};
    if (res.status !== 204) {
      try {
        json = await res.json();
      } catch {
        if (res.ok) {
          throw new ApiError('BAD_RESPONSE', 'Server returned an unreadable response.', res.status);
        }
      }
    }
    if (!res.ok) {
      const err = json.error;
      const errCode = typeof err === 'string' ? err : (err?.code ?? 'UNKNOWN');
      const errMsg = typeof err === 'string' ? (json.message ?? res.statusText) : (err?.message ?? json.message ?? res.statusText);
      throw new ApiError(errCode, errMsg, res.status);
    }
    return (json.data ?? json) as T;
  }
}

export const api = {
  get: <T>(p: string) => request<T>('GET', p),
  post: <T>(p: string, b?: unknown) => request<T>('POST', p, b),
  patch: <T>(p: string, b?: unknown) => request<T>('PATCH', p, b),
  del: <T>(p: string, b?: unknown) => request<T>('DELETE', p, b),
};

// ---------------------------------------------------------------------------
// G2: push device-token registration (fire-and-forget, non-fatal)
// ---------------------------------------------------------------------------

const DEVICE_ID_KEY = 'driver_device_id';

async function secureRead(key: string): Promise<string | null> {
  if (typeof window !== 'undefined' && window.localStorage) {
    return localStorage.getItem(key);
  }
  return SecureStore.getItemAsync(key);
}

async function secureWrite(key: string, value: string): Promise<void> {
  if (typeof window !== 'undefined' && window.localStorage) {
    localStorage.setItem(key, value);
  } else {
    await SecureStore.setItemAsync(key, value);
  }
}

async function getOrCreateDeviceId(): Promise<string> {
  const existing = await secureRead(DEVICE_ID_KEY);
  if (existing) return existing;
  const id = `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  await secureWrite(DEVICE_ID_KEY, id);
  return id;
}

/** Register this install's push token with the backend (G2). Never throws. */
export async function registerDeviceToken(): Promise<void> {
  try {
    const token = await getOrCreateDeviceId();
    await api.post('/api/v1/notifications/device-token', {
      token,
      platform: typeof window !== 'undefined' && window.document ? 'WEB' : 'ANDROID',
    });
  } catch {
    // Non-fatal: offline or backend down — retried on next login/restore.
  }
}

/** Remove this install's push token on logout (G2). Never throws. */
export async function unregisterDeviceToken(): Promise<void> {
  try {
    const token = await secureRead(DEVICE_ID_KEY);
    if (!token) return;
    await api.del('/api/v1/notifications/device-token', { token });
  } catch {
    // Non-fatal.
  }
}
