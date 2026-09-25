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
  status?: number;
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
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        controller.abort();
        const timeoutError = new Error('TIMEOUT');
        timeoutError.name = 'AbortError';
        reject(timeoutError);
      }, timeoutMs);
    });
    try {
      const token = options.getToken
        ? await Promise.race([options.getToken(), timeoutPromise])
        : undefined;
      const normalizedBase = options.baseUrl.replace(/\/+$/, '');
      const normalizedPath = path.startsWith('/') ? path : `/${path}`;
      const url = `${normalizedBase}/api/v1${normalizedPath}`;
      const headers: Record<string, string> = {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };
      if (body !== undefined) {
        headers['Content-Type'] = 'application/json';
      }
      const res = (await Promise.race([
        fetchImpl(url, {
          method,
          signal: controller.signal,
          headers,
          ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        }),
        timeoutPromise,
      ])) as Response;
      const status = res.status;
      let data: T;
      if (status === 204) {
        data = undefined as unknown as T;
      } else {
        const contentType = res.headers?.get?.('content-type') ?? '';
        const contentLength = res.headers?.get?.('content-length') ?? '';
        if (contentLength === '0' || !contentType.includes('application/json')) {
          data = undefined as unknown as T;
        } else {
          try {
            data = (await res.json()) as T;
          } catch {
            data = undefined as unknown as T;
          }
        }
      }
      if (!res.ok) {
        let error = `HTTP_${status}`;
        if (
          data !== null &&
          typeof data === 'object' &&
          typeof (data as unknown as Record<string, unknown>).error === 'string'
        ) {
          error = (data as unknown as { error: string }).error;
        }
        return { ok: false, data, error, status };
      }
      return { ok: true, data, status };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return { ok: false, data: {} as T, error: 'TIMEOUT' };
      }
      return { ok: false, data: {} as T, error: err instanceof Error ? err.message || 'NETWORK_ERROR' : 'NETWORK_ERROR' };
    } finally {
      if (timeoutId !== undefined) clearTimeout(timeoutId);
    }
  }
  return {
    baseUrl: options.baseUrl,
    get: <T>(path: string) => request<T>('GET', path),
    post: <T>(path: string, body?: unknown) => request<T>('POST', path, body),
  };
}
