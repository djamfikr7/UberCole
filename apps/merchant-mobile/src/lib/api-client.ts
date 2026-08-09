/**
 * api-client.ts — HTTP fetch wrapper for UberCole Rider Mobile.
 *
 * Features:
 *  - Reads JWT access token from expo-secure-store on every request.
 *  - Auto-attempts refresh on 401 (calls POST /auth/refresh).
 *  - Sets Authorization: Bearer <token> header.
 *  - Base URL reads EXPO_PUBLIC_API_URL with localhost fallback.
 *
 * Every endpoint is relative to /api/v1.
 */

import { Platform } from 'react-native';

const TOKEN_KEY = 'ubercole_access_token';
const REFRESH_KEY = 'ubercole_refresh_token';

// Web-compatible secure storage
async function secureGet(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return typeof window !== 'undefined' ? localStorage.getItem(key) : null;
  }
  const SecureStore = await import('expo-secure-store');
  return SecureStore.getItemAsync(key);
}

async function secureSet(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') localStorage.setItem(key, value);
    return;
  }
  const SecureStore = await import('expo-secure-store');
  await SecureStore.setItemAsync(key, value);
}

async function secureDelete(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') localStorage.removeItem(key);
    return;
  }
  const SecureStore = await import('expo-secure-store');
  await SecureStore.deleteItemAsync(key);
}

const BASE_URL =
  (process.env as Record<string, string>).EXPO_PUBLIC_API_URL || 'http://localhost:3001';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function getAccessToken(): Promise<string | null> {
  return secureGet(TOKEN_KEY);
}

async function getRefreshToken(): Promise<string | null> {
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
// Refresh logic
// ---------------------------------------------------------------------------

async function tryRefresh(): Promise<string | null> {
  const refreshToken = await getRefreshToken();
  if (!refreshToken) return null;

  try {
    const res = await fetch(`${BASE_URL}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });

    if (!res.ok) return null;

    const data = await res.json();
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
  error?: string;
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
  const bodyPayload: string | null = body !== null ? JSON.stringify(body) : null;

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

  // First attempt. Use null (not undefined) for body so the fetch signature
  // is satisfied under exactOptionalPropertyTypes (BodyInit | null).
  let res = await fetch(url, {
    method,
    headers: reqHeaders,
    body: bodyPayload,
  });

  // Auto-refresh on 401
  if (res.status === 401 && !noAuth) {
    const newToken = await tryRefresh();
    if (newToken) {
      reqHeaders['Authorization'] = `Bearer ${newToken}`;
      res = await fetch(url, {
        method,
        headers: reqHeaders,
        body: bodyPayload,
      });
    }
  }

  const json = await res.json().catch(() => ({}));
  const ok = res.status >= 200 && res.status < 300;

  return {
    ok,
    status: res.status,
    data: json as T,
    error: !ok ? (json.message || json.error || `HTTP ${res.status}`) : undefined,
  };
}