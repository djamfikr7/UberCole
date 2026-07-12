'use client';

import { api } from '@/lib/api-client';

/** Session helpers — separate from the reactive Zustand store (sync, non-reactive). */
export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('access_token');
}
export function setTokens(access: string, refresh: string) {
  localStorage.setItem('access_token', access);
  localStorage.setItem('refresh_token', refresh);
}
export function clearTokens() {
  localStorage.removeItem('access_token');
  localStorage.removeItem('refresh_token');
  document.cookie = `access_token=; Path=/; Max-Age=0`;
}

export async function logout() {
  try {
    const rt = localStorage.getItem('refresh_token');
    await api.post('/api/v1/auth/logout', { refreshToken: rt });
  } catch (_e) {
    void _e; /* ignore server-side logout errors */
  }
  clearTokens();
}
