/**
 * auth.ts — Authentication state & actions for UberCole Rider Mobile.
 *
 * Uses Zustand for reactive auth state and expo-secure-store for token
 * persistence. Mirrors the backend auth contract:
 * - POST /api/v1/auth/register  { email?, phone?, password, fullName, role }
 * - POST /api/v1/auth/login     { email?, phone?, password }
 * - POST /api/v1/auth/refresh   { refreshToken }
 * - POST /api/v1/auth/logout    { refreshToken? } (authenticated)
 */

import { create } from 'zustand';
import { Platform } from 'react-native';
import {
  apiRequest,
  setTokens,
  clearTokens,
  registerDeviceToken,
  unregisterDeviceToken,
} from './api-client';

// Web-compatible secure storage: use SecureStore on native, localStorage on web
const secureGet = async (key: string): Promise<string | null> => {
  if (Platform.OS === 'web') {
    return typeof window !== 'undefined' ? localStorage.getItem(key) : null;
  }
  const SecureStore = await import('expo-secure-store');
  return SecureStore.getItemAsync(key);
};

// NOTE: `secureSet` / `secureDelete` kept as helpers for future use; tokens
// currently flow through `setTokens`/`clearTokens` in api-client.ts.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const secureSet = async (key: string, value: string): Promise<void> => {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') localStorage.setItem(key, value);
    return;
  }
  const SecureStore = await import('expo-secure-store');
  await SecureStore.setItemAsync(key, value);
};

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const secureDelete = async (key: string): Promise<void> => {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') localStorage.removeItem(key);
    return;
  }
  const SecureStore = await import('expo-secure-store');
  await SecureStore.deleteItemAsync(key);
};

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface User {
  id: string;
  email: string | null;
  phone: string | null;
  fullName: string;
  role: 'RIDER' | 'DRIVER';
}

interface AuthState {
  /** Currently authenticated user, null when logged out. */
  user: User | null;
  /** True while checking stored tokens on app start. */
  isLoading: boolean;
  /** True during login/register network calls. */
  isAuthenticating: boolean;
  /** Last error message (login/register failures). */
  error: string | null;

  // Actions
  /** Bootstrap: check stored tokens, fetch /auth/me. */
  bootstrap: () => Promise<void>;
  /** POST /auth/login — sets tokens + user on success. */
  login: (payload: { email?: string; phone?: string; password: string }) => Promise<boolean>;
  /** POST /auth/register — sets tokens + user on success. */
  register: (payload: {
    email?: string;
    phone?: string;
    password: string;
    fullName: string;
    role?: 'RIDER' | 'DRIVER';
  }) => Promise<boolean>;
  /** POST /auth/logout — revokes refresh token, clears storage. */
  logout: () => Promise<void>;
  /** Clear transient error. */
  clearError: () => void;
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

export const useAuthStore = create<AuthState>()((set) => ({
  user: null,
  isLoading: true,
  isAuthenticating: false,
  error: null,

  // -------------------------------------------------------------------------
  // Bootstrap — called once from _layout on mount
  // -------------------------------------------------------------------------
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
        // Token expired or invalid — clear
        await clearTokens();
        set({ user: null, isLoading: false });
      }
    } catch {
      set({ user: null, isLoading: false });
    }
  },

  // -------------------------------------------------------------------------
  // Login
  // -------------------------------------------------------------------------
  login: async (payload) => {
    set({ isAuthenticating: true, error: null });

    try {
      const { ok, data, error } = await apiRequest<{
        user: User;
        accessToken: string;
        refreshToken: string;
      }>('/auth/login', {
        method: 'POST',
        body: payload,
        noAuth: true,
      });

      if (ok) {
        await setTokens(data.accessToken, data.refreshToken);
        set({ user: data.user, isAuthenticating: false });
        void registerDeviceToken(); // G2: push token
        return true;
      }

      set({ error: error || 'Login failed', isAuthenticating: false });
      return false;
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Network error';
      set({ error: msg, isAuthenticating: false });
      return false;
    }
  },

  // -------------------------------------------------------------------------
  // Register
  // -------------------------------------------------------------------------
  register: async (payload) => {
    set({ isAuthenticating: true, error: null });

    try {
      const { ok, data, error } = await apiRequest<{
        user: User;
        accessToken: string;
        refreshToken: string;
      }>('/auth/register', {
        method: 'POST',
        body: { ...payload, role: payload.role || 'RIDER' },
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
      const msg = e instanceof Error ? e.message : 'Network error';
      set({ error: msg, isAuthenticating: false });
      return false;
    }
  },

  // -------------------------------------------------------------------------
  // Logout
  // -------------------------------------------------------------------------
  logout: async () => {
    const refreshToken = await secureGet('ubercole_refresh_token');
    void unregisterDeviceToken(); // G2: detach this install's push token

    try {
      await apiRequest('/auth/logout', {
        method: 'POST',
        body: refreshToken ? { refreshToken } : undefined,
      });
    } catch {
      // Fire-and-forget — clear local state even if server call fails
    }

    await clearTokens();
    set({ user: null, error: null });
  },

  // -------------------------------------------------------------------------
  // Clear error
  // -------------------------------------------------------------------------
  clearError: () => set({ error: null }),
}));