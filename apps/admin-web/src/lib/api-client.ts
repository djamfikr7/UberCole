const API_URL = process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : '');

const REQUEST_TIMEOUT_MS = 10_000;
const MAX_GET_RETRIES = 2;
const RETRY_BASE_MS = 300;

export class ApiError extends Error {
  constructor(public code: string, message: string, public status: number, public details?: unknown) {
    super(message);
  }
}

/** fetch() with a hard 10s timeout (AbortController + setTimeout, cleared after). */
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

/**
 * F-05: the `access_token` cookie is only a presence gate for the Next.js
 * middleware, so its lifetime must track the access token (15 min), not 7
 * days. A 7-day cookie kept "logged-in" state alive for days after the token
 * had expired, which surfaced as a hard bounce to /forbidden on the next API
 * call. Refresh rotates the cookie with the token.
 */
export const SESSION_COOKIE_MAX_AGE_SEC = 15 * 60;

/**
 * F-04: server-stored KYC documents are referenced as `kyc/<key>`. Resolve
 * them to the authenticated download endpoint (JWT via ?token for <img>/<a>),
 * never to a public permanent URL. External https URLs pass through.
 */
export function kycDocumentUrl(fileUrl: string): string {
  if (!fileUrl.startsWith('kyc/')) return fileUrl;
  const token = typeof window !== 'undefined' ? localStorage.getItem('access_token') : null;
  const key = encodeURIComponent(fileUrl.slice(4));
  return `${API_URL}/api/v1/verification/files/${key}${token ? `?token=${encodeURIComponent(token)}` : ''}`;
}

/** Write (or clear, with null) the middleware presence cookie. */
export function setAccessCookie(token: string | null): void {
  if (typeof document === 'undefined') return;
  document.cookie = token
    ? `access_token=${token}; path=/; max-age=${SESSION_COOKIE_MAX_AGE_SEC}; SameSite=Lax`
    : 'access_token=; path=/; max-age=0';
}

/** Single-flight refresh — concurrent 401 callers share one in-flight request. */
function refreshTokenSingleFlight(): Promise<string | null> {
  if (!refreshInFlight) {
    refreshInFlight = refreshToken().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

async function refreshToken(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  const rt = localStorage.getItem('refresh_token');
  if (!rt) return null;
  try {
    const res = await fetchWithTimeout(`${API_URL}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: rt }),
    });
    if (!res.ok) return null;
    // Guard the refresh body — a non-JSON response just fails the refresh.
    const json = await res.json().catch(() => null);
    const newToken = json?.accessToken ?? json?.data?.accessToken;
    const newRefreshToken = json?.refreshToken ?? json?.data?.refreshToken;
    if (newToken) {
      localStorage.setItem('access_token', newToken);
      setAccessCookie(newToken);
      if (newRefreshToken) localStorage.setItem('refresh_token', newRefreshToken);
    }
    return newToken ?? null;
  } catch {
    return null;
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const maxRetries = method === 'GET' ? MAX_GET_RETRIES : 0;
  // Only send Content-Type when there IS a body — Fastify rejects empty JSON bodies
  const bodyPayload: string | null = body !== undefined && body !== null ? JSON.stringify(body) : null;
  let token = typeof window !== 'undefined' ? localStorage.getItem('access_token') : null;
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  if (bodyPayload !== null) headers['Content-Type'] = 'application/json';
  let refreshed = false;

  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetchWithTimeout(`${API_URL}${path}`, {
        method,
        headers,
        ...(bodyPayload !== null ? { body: bodyPayload } : {}),
      });
    } catch {
      // Network error / timeout — retry GETs with backoff, then fail typed.
      if (attempt < maxRetries) {
        await sleep(backoffDelay(attempt));
        continue;
      }
      throw new ApiError('NETWORK_ERROR', 'Unable to reach server. Check your connection.', 0);
    }

    // Auto-refresh on 401 (single-flight) — retry this request once with the
    // new token; never rotate the refresh token twice in parallel.
    if (res.status === 401 && !refreshed && typeof window !== 'undefined') {
      const newToken = await refreshTokenSingleFlight();
      if (newToken) {
        token = newToken;
        headers['Authorization'] = `Bearer ${newToken}`;
        refreshed = true;
        continue;
      }
      // Refresh failed — clear tokens and redirect to login
      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');
      setAccessCookie(null);
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
      throw new ApiError('UNAUTHORIZED', 'Session expired', 401);
    }

    // Transient HTTP failures — retry GETs only (never 4xx except 429).
    if (attempt < maxRetries && (res.status === 429 || res.status >= 500)) {
      await sleep(backoffDelay(attempt));
      continue;
    }

    // JSON parse guard — a non-JSON body on a 2xx is a protocol violation;
    // on an error response fall back to the HTTP error below.
    // Backend envelope is flat: { error: 'CODE', message } (Zod adds details).
    // Some legacy paths send nested { error: { code, message } } — handle both.
    let json: { error?: string | { code?: string; message?: string; details?: unknown }; message?: string; data?: unknown } = {};
    const text = await res.text();
    if (text) {
      try {
        json = JSON.parse(text);
      } catch {
        if (res.ok) {
          throw new ApiError('BAD_RESPONSE', 'Server returned an unreadable response.', res.status);
        }
      }
    }
    if (!res.ok) {
      const code = typeof json?.error === 'string' ? json.error : (json?.error?.code ?? 'UNKNOWN');
      const nestedMessage = typeof json?.error === 'object' ? json?.error?.message : undefined;
      const nestedDetails = typeof json?.error === 'object' ? json?.error?.details : undefined;
      // Keep the whole parsed body as details when the envelope has no explicit
      // details: some endpoints answer an error status with a report payload
      // (e.g. audit-chain verify returns its break list with 409).
      const details = nestedDetails ?? (Object.keys(json ?? {}).length > 0 ? json : undefined);
      throw new ApiError(code, json?.message ?? nestedMessage ?? res.statusText, res.status, details);
    }
    return (json.data ?? json) as T;
  }
}

export const api = {
  get: <T>(p: string) => request<T>('GET', p),
  post: <T>(p: string, b?: unknown) => request<T>('POST', p, b),
  patch: <T>(p: string, b?: unknown) => request<T>('PATCH', p, b),
  put: <T>(p: string, b?: unknown) => request<T>('PUT', p, b),
  delete: <T>(p: string) => request<T>('DELETE', p),
  baseUrl: API_URL,
};