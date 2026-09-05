export const API_CLIENT_VERSION = '0.0.1';

export interface ApiClientOptions {
  baseUrl: string;
  getToken?: () => Promise<string | null>;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export interface ApiResult<T> {
  ok: boolean;
  data: T;
  error?: string;
}

export function createApiClient(options: ApiClientOptions): {
  baseUrl: string;
  get: <T>(path: string) => Promise<ApiResult<T>>;
  post: <T>(path: string, body?: unknown) => Promise<ApiResult<T>>;
} {
  const timeoutMs = options.timeoutMs ?? 10000;
  const fetchImpl = options.fetchImpl ?? fetch;
  async function request<T>(method: string, path: string, body?: unknown): Promise<ApiResult<T>> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const token = await options.getToken?.();
      const res = await fetchImpl(`${options.baseUrl}/api/v1${path}`, {
        method,
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
      const data = (await (res as Response).json()) as T;
      if (!(res as Response).ok) return { ok: false, data, error: 'REQUEST_FAILED' };
      return { ok: true, data };
    } catch (err) {
      return { ok: false, data: {} as T, error: err instanceof Error ? err.message : 'NETWORK_ERROR' };
    } finally {
      clearTimeout(timer);
    }
  }
  return {
    baseUrl: options.baseUrl,
    get: <T>(path: string) => request<T>('GET', path),
    post: <T>(path: string, body?: unknown) => request<T>('POST', path, body),
  };
}
