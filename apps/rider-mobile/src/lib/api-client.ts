/**
 * api-client.ts — HTTP fetch wrapper for UberCole Rider Mobile.
 *
 * Features:
 *  - Reads JWT access token from expo-secure-store on every request.
 *  - Auto-attempts refresh on 401 (calls POST /auth/refresh).
 *  - Sets Authorization: Bearer <token> header.
 *  - Base URL reads EXPO_PUBLIC_API_URL with localhost fallback.
 *  - 10s fetch timeout via AbortController + setTimeout (RN lacks
 *    AbortSignal.timeout) — network errors surface as ApiError('NETWORK_ERROR').
 *  - Retries GETs (max 2) on 429 / 5xx / network errors with exponential
 *    backoff + jitter; single-flight 401 refresh prevents token-rotation races.
 *
 * Every endpoint is relative to /api/v1.
 */

import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';

const REQUEST_TIMEOUT_MS = 10_000;
const MAX_GET_RETRIES = 2;
const RETRY_BASE_MS = 300;

/** Typed API error — screens can branch on `code` instead of raw TypeError. */
export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
  ) {
    super(message);
  }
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
 * Access token guaranteed usable for a Socket.IO handshake. The socket client
 * keeps its handshake auth for every reconnect attempt, so a token captured
 * once at startup expires after 15 min and later reconnects are rejected while
 * the REST client (which refreshes on 401) keeps working. Refresh before expiry.
 */
export async function getValidAccessToken(): Promise<string> {
  const token = await getAccessToken();
  const expiresAt = token ? jwtExpiresAt(token) : null;
  if (!token || (expiresAt !== null && expiresAt - Date.now() < 60_000)) {
    return (await refreshAccessToken()) ?? token ?? '';
  }
  return token;
}

const TOKEN_KEY = 'ubercole_access_token';
const REFRESH_KEY = 'ubercole_refresh_token';

// Web-compatible secure storage
async function secureGet(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return typeof window !== 'undefined' ? localStorage.getItem(key) : null;
  }
  return SecureStore.getItemAsync(key);
}

async function secureSet(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') localStorage.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function secureDelete(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') localStorage.removeItem(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

const BASE_URL =
  process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3001';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export async function getAccessToken(): Promise<string | null> {
  return secureGet(TOKEN_KEY);
}

/** Stored refresh token for the current device (used by session management). */
export async function getRefreshToken(): Promise<string | null> {
  return secureGet(REFRESH_KEY);
}

export async function setTokens(
  accessToken: string,
  refreshToken: string,
): Promise<void> {
  await secureSet(TOKEN_KEY, accessToken);
  await secureSet(REFRESH_KEY, refreshToken);
}

export async function clearTokens(): Promise<void> {
  await secureDelete(TOKEN_KEY);
  await secureDelete(REFRESH_KEY);
}

// ---------------------------------------------------------------------------
// G2: push device-token registration (fire-and-forget, non-fatal)
// ---------------------------------------------------------------------------

const DEVICE_ID_KEY = 'ubercole_device_id';
const EXPO_TOKEN_RE = /^Expo(?:nent)?PushToken\[.+\]$/;

// Show incoming push banners while the app is in the foreground (M-05).
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowAlert: true, shouldPlaySound: true, shouldSetBadge: true }),
});

async function getExpoPushToken(): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== 'granted') return null;
  const easExtra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  const projectId = easExtra?.eas?.projectId;
  const { data } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
  return EXPO_TOKEN_RE.test(data) ? data : null;
}

/** Register this install's real Expo push token with the backend (M-05). Never throws. */
export async function registerDeviceToken(): Promise<void> {
  try {
    const token = await getExpoPushToken();
    if (!token) return; // permission denied / web — never register a fake dev-... ID
    await apiRequest('/notifications/device-token', {
      method: 'POST',
      body: { token, platform: Platform.OS === 'ios' ? 'IOS' : 'ANDROID' },
    });
    await secureSet(DEVICE_ID_KEY, token);
  } catch {
    // Non-fatal: offline or backend down — retried on next login/restore.
  }
}

/** Remove this install's push token on logout (G2). Never throws. */
export async function unregisterDeviceToken(): Promise<void> {
  try {
    const token = await secureGet(DEVICE_ID_KEY);
    if (!token) return;
    await apiRequest('/notifications/device-token', {
      method: 'DELETE',
      body: { token },
    });
    await secureDelete(DEVICE_ID_KEY);
  } catch {
    // Non-fatal.
  }
}

// ---------------------------------------------------------------------------
// Transport helpers
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Refresh logic (single-flight)
// ---------------------------------------------------------------------------

let refreshInFlight: Promise<string | null> | null = null;

/** Share ONE in-flight refresh — parallel 401 callers await the same promise
 *  instead of each rotating the refresh token (prevents the rotation race). */
function refreshAccessToken(): Promise<string | null> {
  if (!refreshInFlight) {
    refreshInFlight = tryRefresh().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

async function tryRefresh(): Promise<string | null> {
  const refreshToken = await getRefreshToken();
  if (!refreshToken) return null;

  try {
    const res = await fetchWithTimeout(`${BASE_URL}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });

    if (!res.ok) return null;

    // Guard the refresh body too — a non-JSON response just fails the refresh.
    const data = await res.json().catch(() => null);
    if (
      !data ||
      typeof data.accessToken !== 'string' ||
      typeof data.refreshToken !== 'string'
    ) {
      return null;
    }
    await setTokens(data.accessToken, data.refreshToken);
    return data.accessToken;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Main request function
// ---------------------------------------------------------------------------

interface ApiRequestOptions {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
  // Skip auth header (for login/register)
  noAuth?: boolean;
}

export interface ApiResponse<T = unknown> {
  ok: boolean;
  status: number;
  data: T;
  /** Machine-readable error code (string `error` or `error.code`), on failure. */
  error?: string;
  /** Human-readable error message, on failure. */
  message?: string;
}

export async function apiRequest<T = unknown>(
  path: string,
  opts: ApiRequestOptions = {},
): Promise<ApiResponse<T>> {
  const { method = 'GET', body, headers = {}, noAuth = false } = opts;

  const url = `${BASE_URL}/api/v1${path}`;

  // Only send Content-Type when there IS a body — Fastify rejects
  // "Body cannot be empty when content-type is set to application/json"
  // on bodyless POSTs (e.g. negotiation withdraw).
  const bodyPayload =
    body !== undefined && body !== null ? JSON.stringify(body) : null;

  const reqHeaders: Record<string, string> = {
    ...headers,
  };
  if (bodyPayload !== null) reqHeaders['Content-Type'] = 'application/json';

  if (!noAuth) {
    const token = await getAccessToken();
    if (token) {
      reqHeaders['Authorization'] = `Bearer ${token}`;
    }
  }

  const maxRetries = method === 'GET' ? MAX_GET_RETRIES : 0;
  let refreshed = false;

  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetchWithTimeout(url, {
        method,
        headers: reqHeaders,
        body: bodyPayload,
      });
    } catch {
      // Network error / timeout — retry GETs with backoff, then fail typed.
      if (attempt < maxRetries) {
        await sleep(backoffDelay(attempt));
        continue;
      }
      throw new ApiError(
        'NETWORK_ERROR',
        'Unable to reach server. Check your connection.',
        0,
      );
    }

    // Auto-refresh on 401 (single-flight) — retry this request once with the
    // new token; never rotate the refresh token twice in parallel.
    if (res.status === 401 && !noAuth && !refreshed) {
      const newToken = await refreshAccessToken();
      if (newToken) {
        reqHeaders['Authorization'] = `Bearer ${newToken}`;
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
    let json: Record<string, unknown> = {};
    try {
      json = (res.status === 204 ? {} : await res.json()) as Record<string, unknown>;
    } catch {
      if (res.status >= 200 && res.status < 300) {
        throw new ApiError(
          'BAD_RESPONSE',
          'Server returned an unreadable response.',
          res.status,
        );
      }
    }

    const ok = res.status >= 200 && res.status < 300;
    // Backend sends either `{ error: { code, message } }` (AppError handler)
    // or `{ error: 'CODE', message }` (e.g. 409 ACTIVE_TRIP_EXISTS).
    // `error` is always the machine code; `message` is the text.
    const rawError = json.error as { code?: unknown; message?: unknown } | string | undefined;
    const errCode =
      typeof rawError === 'string'
        ? rawError
        : typeof rawError?.code === 'string'
          ? rawError.code
          : undefined;
    const errMsg =
      (typeof json.message === 'string' ? json.message : undefined) ??
      (typeof rawError === 'string'
        ? undefined
        : typeof rawError?.message === 'string'
          ? rawError.message
          : undefined) ??
      errCode ??
      `HTTP ${res.status}`;

    return {
      ok,
      status: res.status,
      data: json as T,
      ...(!ok
        ? { error: errCode ?? `HTTP ${res.status}`, message: errMsg }
        : {}),
    };
  }
}