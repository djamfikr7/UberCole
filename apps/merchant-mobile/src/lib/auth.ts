/**
 * auth.ts — Auth store for UberCole Merchant Mobile.
 *
 * Mirror of the rider app store (zustand): bootstrap/login/register/logout
 * with expo-secure-store (web: localStorage) token persistence. Registration
 * defaults to role MERCHANT (backend UserRole now includes MERCHANT).
 */

import { create } from 'zustand';
import { Platform } from 'react-native';
import { apiRequest, setTokens, clearTokens, registerDeviceToken, unregisterDeviceToken } from './api-client';

// Web-compatible secure storage (mirrors the rider app helper).
const secureGet = async (key: string): Promise<string | null> => {
  if (Platform.OS === 'web') {
    return typeof window !== 'undefined' ? localStorage.getItem(key) : null;
  }
  const SecureStore = await import('expo-secure-store');
  return SecureStore.getItemAsync(key);
};

export interface User {
  id: string;
  fullName: string;
  email?: string | null;
  phone?: string | null;
  role: 'RIDER' | 'DRIVER' | 'ADMIN' | 'DISPATCHER' | 'MERCHANT';
}

interface AuthState {
  user: User | null;
  isLoading: boolean;
  isAuthenticating: boolean;
  error: string | null;

  bootstrap: () => Promise<void>;
  login: (payload: { email?: string; phone?: string; password: string }) => Promise<boolean>;
  register: (payload: {
    email?: string;
    phone?: string;
    password: string;
    fullName: string;
    role?: 'RIDER' | 'DRIVER' | 'MERCHANT';
  }) => Promise<boolean>;
  logout: () => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>()((set) => ({
  user: null,
  isLoading: true,
  isAuthenticating: false,
  error: null,

  bootstrap: async () => {
    try {
      const accessToken = await secureGet('ubercole_access_token');
      if (!accessToken) {
        set({ isLoading: false, user: null });
        return;
      }
      const { ok, data } = await apiRequest<{ user: User }>('/auth/me');
      if (ok && data.user) {
        set({ user: data.user, isLoading: false });
        void registerDeviceToken(); // G2: re-attach this install's push token
      } else {
        await clearTokens();
        set({ user: null, isLoading: false });
      }
    } catch {
      set({ user: null, isLoading: false });
    }
  },

  login: async (payload) => {
    set({ isAuthenticating: true, error: null });
    try {
      const { ok, data, error } = await apiRequest<{
        user: User;
        accessToken: string;
        refreshToken: string;
      }>('/auth/login', { method: 'POST', body: payload, noAuth: true });
      if (ok) {
        await setTokens(data.accessToken, data.refreshToken);
        set({ user: data.user, isAuthenticating: false });
        void registerDeviceToken(); // G2: push token
        return true;
      }
      set({ error: error || 'Login failed', isAuthenticating: false });
      return false;
    } catch (e: unknown) {
      set({ error: e instanceof Error ? e.message : 'Network error', isAuthenticating: false });
      return false;
    }
  },

  register: async (payload) => {
    set({ isAuthenticating: true, error: null });
    try {
      const { ok, data, error } = await apiRequest<{
        user: User;
        accessToken: string;
        refreshToken: string;
      }>('/auth/register', {
        method: 'POST',
        body: { ...payload, role: payload.role || 'MERCHANT' },
        noAuth: true,
      });
      if (ok) {
        await setTokens(data.accessToken, data.refreshToken);
        set({ user: data.user, isAuthenticating: false });
        void registerDeviceToken(); // G2: push token
        return true;
      }
      set({ error: error || 'Registration failed', isAuthenticating: false });
      return false;
    } catch (e: unknown) {
      set({ error: e instanceof Error ? e.message : 'Network error', isAuthenticating: false });
      return false;
    }
  },

  logout: async () => {
    const refreshToken = await secureGet('ubercole_refresh_token');
    void unregisterDeviceToken(); // G2: detach this install's push token
    try {
      await apiRequest('/auth/logout', {
        method: 'POST',
        body: refreshToken ? { refreshToken } : undefined,
      });
    } catch {
      /* best-effort revoke */
    }
    await clearTokens();
    set({ user: null });
  },

  clearError: () => set({ error: null }),
}));
