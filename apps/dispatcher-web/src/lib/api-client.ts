const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

async function refreshToken(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  const rt = localStorage.getItem('dispatcher_refresh_token');
  if (!rt) return null;
  try {
    const res = await fetch(`${API_URL}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: rt }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const newToken = json.accessToken ?? json.data?.accessToken;
    if (newToken) {
      localStorage.setItem('dispatcher_access_token', newToken);
      localStorage.setItem('dispatcher_refresh_token', json.refreshToken ?? rt);
    }
    return newToken ?? null;
  } catch {
    return null;
  }
}

export class ApiError extends Error {
  constructor(public code: string, message: string, public status: number) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown, _retried = false): Promise<T> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('dispatcher_access_token') : null;
  const bodyPayload: string | null = body !== null ? JSON.stringify(body) : null;
  // Only send Content-Type when there IS a body — Fastify rejects empty JSON bodies
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  if (bodyPayload !== null) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    ...(bodyPayload !== null ? { body: bodyPayload } : {}),
  });
  // Auto-refresh on 401 (keeps long-lived dispatcher sessions alive)
  if (res.status === 401 && !_retried && typeof window !== 'undefined') {
    const newToken = await refreshToken();
    if (newToken) {
      return request<T>(method, path, body, true);
    }
    localStorage.removeItem('dispatcher_access_token');
    localStorage.removeItem('dispatcher_refresh_token');
    if (window.location.pathname !== '/login') {
      window.location.href = '/login';
    }
  }
  const text = await res.text();
  const json = text ? JSON.parse(text) : {};
  if (!res.ok) {
    throw new ApiError(json?.error?.code ?? 'UNKNOWN', json?.error?.message ?? res.statusText, res.status);
  }
  return (json.data ?? json) as T;
}

export const api = {
  get: <T>(p: string) => request<T>('GET', p),
  post: <T>(p: string, b?: unknown) => request<T>('POST', p, b),
  patch: <T>(p: string, b?: unknown) => request<T>('PATCH', p, b),
  baseUrl: API_URL,
};
