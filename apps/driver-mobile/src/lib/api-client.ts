const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3001';

export class ApiError extends Error {
  constructor(public code: string, message: string, public status: number) { super(message); }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  // Web-compatible token storage
  let token = '';
  if (typeof window !== 'undefined' && window.localStorage) {
    token = localStorage.getItem('driver_access_token') ?? '';
  } else {
    const SecureStore = (await import('expo-secure-store')).default;
    token = (await SecureStore.getItemAsync('driver_access_token')) ?? '';
  }
  // Use null (not undefined) for body so the fetch signature is satisfied
  // under exactOptionalPropertyTypes (BodyInit | null).
  const bodyPayload: string | null = body !== null ? JSON.stringify(body) : null;

  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: bodyPayload,
  });
  const json = res.status === 204 ? {} : await res.json();
  if (!res.ok) {
    throw new ApiError(json?.error?.code ?? 'UNKNOWN', json?.error?.message ?? res.statusText, res.status);
  }
  return (json.data ?? json) as T;
}

export const api = {
  get: <T>(p: string) => request<T>('GET', p),
  post: <T>(p: string, b?: unknown) => request<T>('POST', p, b),
  patch: <T>(p: string, b?: unknown) => request<T>('PATCH', p, b),
};
