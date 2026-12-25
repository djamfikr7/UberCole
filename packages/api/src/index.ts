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
