const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export class ApiError extends Error {
  constructor(public code: string, message: string, public status: number, public details?: unknown) {
    super(message);
  }
}

async function refreshToken(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  const rt = localStorage.getItem('refresh_token');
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
      localStorage.setItem('access_token', newToken);
      document.cookie = `access_token=${newToken}; path=/; max-age=${60 * 60 * 24 * 7}; SameSite=Lax`;
    }
    return newToken ?? null;
  } catch {
    return null;
  }
}

async function request<T>(method: string, path: string, body?: unknown, _retried = false): Promise<T> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('access_token') : null;
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  // Auto-refresh on 401
  if (res.status === 401 && !_retried && typeof window !== 'undefined') {
    const newToken = await refreshToken();
    if (newToken) {
      return request<T>(method, path, body, true);
    }
    // Refresh failed — clear tokens and redirect to login
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    document.cookie = 'access_token=; path=/; max-age=0';
    if (window.location.pathname !== '/login') {
      window.location.href = '/login';
    }
    throw new ApiError('UNAUTHORIZED', 'Session expired', 401);
  }

  const text = await res.text();
  const json = text ? JSON.parse(text) : {};
  if (!res.ok) {
    throw new ApiError(
      json?.error?.code ?? 'UNKNOWN',
      json?.error?.message ?? res.statusText,
      res.status,
      json?.error?.details
    );
  }
  return (json.data ?? json) as T;
}

export const api = {
  get: <T>(p: string) => request<T>('GET', p),
  post: <T>(p: string, b?: unknown) => request<T>('POST', p, b),
  patch: <T>(p: string, b?: unknown) => request<T>('PATCH', p, b),
  put: <T>(p: string, b?: unknown) => request<T>('PUT', p, b),
  delete: <T>(p: string) => request<T>('DELETE', p),
  baseUrl: API_URL,
};