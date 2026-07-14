'use client';

import { create } from 'zustand';
import { api, ApiError } from '@/lib/api-client';

interface User {
  id: string; email: string; phone?: string; fullName: string;
  role: 'RIDER' | 'DRIVER' | 'ADMIN' | 'DISPATCHER';
}

interface AuthState {
  user: User | null;
  accessToken: string | null;
  isLoading: boolean;
  error: string | null;
  login: (creds: { email: string; password: string }) => Promise<void>;
  logout: () => Promise<void>;
  loadFromStorage: () => void;
}

export const useAuth = create<AuthState>((set) => ({
  user: null,
  accessToken: null,
  isLoading: false,
  error: null,

  async login(creds) {
    set({ isLoading: true, error: null });
    try {
      const res = await api.post<{ user: User; accessToken: string; refreshToken: string }>('/api/v1/auth/login', creds);
      if (typeof window !== 'undefined') {
        localStorage.setItem('access_token', res.accessToken);
        localStorage.setItem('refresh_token', res.refreshToken);
        // Set cookie for Next.js middleware (server-side auth check)
        document.cookie = `access_token=${res.accessToken}; path=/; max-age=${60 * 60 * 24 * 7}; SameSite=Lax`;
      }
      set({ user: res.user, accessToken: res.accessToken, isLoading: false });
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : 'Login failed';
      set({ isLoading: false, error: msg });
      throw e;
    }
  },

  async logout() {
    try {
      const refreshToken = typeof window !== 'undefined' ? localStorage.getItem('refresh_token') : null;
      await api.post('/api/v1/auth/logout', { refreshToken });
    } catch { /* ignore logout network errors */ }
    if (typeof window !== 'undefined') {
      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');
      document.cookie = 'access_token=; path=/; max-age=0';
    }
    set({ user: null, accessToken: null });
  },

  loadFromStorage() {
    if (typeof window === 'undefined') return;
    const token = localStorage.getItem('access_token');
    if (token) set({ accessToken: token });
  },
}));
