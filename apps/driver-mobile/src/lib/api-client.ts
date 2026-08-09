const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3001';

export class ApiError extends Error {
  constructor(public code: string, message: string, public status: number) { super(message); }
}

async function getToken(): Promise<string> {
  if (typeof window !== 'undefined' && window.localStorage) {
    return localStorage.getItem('driver_access_token') ?? '';
  }
  const SecureStore = (await import('expo-secure-store')).default;
  return (await SecureStore.getItemAsync('driver_access_token')) ?? '';
}

async function getRefreshToken(): Promise<string> {
  if (typeof window !== 'undefined' && window.localStorage) {
    return localStorage.getItem('driver_refresh_token') ?? '';
  }
  const SecureStore = (await import('expo-secure-store')).default;
  return (await SecureStore.getItemAsync('driver_refresh_token')) ?? '';
}

async function setTokens(accessToken: string, refreshToken: string): Promise<void> {
  if (typeof window !== 'undefined' && window.localStorage) {
    localStorage.setItem('driver_access_token', accessToken);
    localStorage.setItem('driver_refresh_token', refreshToken);
  } else {
    const SecureStore = (await import('expo-secure-store')).default;
    await SecureStore.setItemAsync('driver_access_token', accessToken);
    await SecureStore.setItemAsync('driver_refresh_token', refreshToken);
  }
}

async function tryRefresh(): Promise<string | null> {
  const refreshToken = await getRefreshToken();
  if (!refreshToken) return null;
  try {
    const res = await fetch(`${API_URL}/api/v1/auth/refresh`, {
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

async function request<T>(method: string, path: string, body?: unknown, _retried = false): Promise<T> {
  const token = await getToken();
  // Use null (not undefined) for body so the fetch signature is satisfied
  // under exactOptionalPropertyTypes (BodyInit | null).
  const bodyPayload: string | null = body !== undefined && body !== null ? JSON.stringify(body) : null;

  // Only send Content-Type when there IS a body — Fastify rejects
  // "Body cannot be empty when content-type is set to application/json"
  // on bodyless POSTs (deliveries assign/pickup/deliver, jobs, etc.).
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  if (bodyPayload !== null) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: bodyPayload,
  });

  // Auto-refresh on 401
  if (res.status === 401 && !_retried) {
    const newToken = await tryRefresh();
    if (newToken) {
      return request<T>(method, path, body, true);
    }
  }

  const json = res.status === 204 ? {} : await res.json();
  if (!res.ok) {
    throw new ApiError(json?.error?.code ?? json?.error ?? 'UNKNOWN', json?.error?.message ?? json?.message ?? res.statusText, res.status);
  }
  return (json.data ?? json) as T;
}

export const api = {
  get: <T>(p: string) => request<T>('GET', p),
  post: <T>(p: string, b?: unknown) => request<T>('POST', p, b),
  patch: <T>(p: string, b?: unknown) => request<T>('PATCH', p, b),
};
