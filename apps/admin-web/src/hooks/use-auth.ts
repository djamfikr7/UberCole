'use client';

import { create } from 'zustand';
import { api, ApiError, setAccessCookie } from '@/lib/api-client';

interface User {
  id: string; email: string; phone?: string; fullName: string;
  role: 'RIDER' | 'DRIVER' | 'ADMIN' | 'DISPATCHER' | 'MERCHANT';
}

interface AuthState {
  user: User | null;
  accessToken: string | null;
  isLoading: boolean;
  error: string | null;
  login: (creds: { email: string; password: string }) => Promise<void>;
  logout: () => Promise<void>;
  /** Verify the stored token with /api/v1/auth/me and hydrate the user. */
  hydrate: () => Promise<User | null>;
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
      if (res.user.role !== 'ADMIN') {
        set({ isLoading: false, error: 'Admin access required' });
        throw new ApiError('FORBIDDEN', 'Admin access required', 403);
      }
      if (typeof window !== 'undefined') {
        localStorage.setItem('access_token', res.accessToken);
        localStorage.setItem('refresh_token', res.refreshToken);
        // Presence gate for the Next.js middleware (lifetime = access token).
        setAccessCookie(res.accessToken);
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
      setAccessCookie(null);
    }
    set({ user: null, accessToken: null });
  },

  async hydrate() {
    if (typeof window === 'undefined') return null;
    const token = localStorage.getItem('access_token');
    if (!token) return null;
    try {
      const res = await api.get<{ user: User }>('/api/v1/auth/me');
      const user = res.user;
      if (user?.role !== 'ADMIN') {
        set({ user: null, accessToken: null });
        return null;
      }
      set({ user, accessToken: token });
      return user;
    } catch (e) {
      // F-05: only an explicit auth rejection ends the session. A network blip
      // (status 0) or a 5xx used to wipe the user and bounce the admin to
      // /forbidden — "Admin access required" — when the API was merely
      // unreachable. Keep the session and let the next call retry.
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
        set({ user: null, accessToken: null });
        setAccessCookie(null);
        return null;
      }
      return null;
    }
  },
}));
