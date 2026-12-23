import { create } from 'zustand';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { api, ApiError, registerDeviceToken, unregisterDeviceToken } from './api-client';
import { disconnectDriverSocket } from '../store/driver-store';

// Web-compatible secure storage
export async function secureGet(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return typeof window !== 'undefined' ? localStorage.getItem(key) : null;
  }
  return SecureStore.getItemAsync(key);
}

export async function secureSet(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') localStorage.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

export async function secureDelete(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') localStorage.removeItem(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export type DriverRole = 'RIDER' | 'DRIVER' | 'ADMIN' | 'DISPATCHER';
interface User { id: string; email: string; phone?: string; fullName: string; role: DriverRole; }

interface AuthState {
  user: User | null;
  isLoading: boolean;
  isAuthenticating: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  restore: () => Promise<void>;
}

export const useAuth = create<AuthState>((set) => ({
  user: null, isLoading: true, isAuthenticating: false, error: null,

  async login(email, password) {
    set({ isAuthenticating: true, error: null });
    try {
      const res = await api.post<{ user: User; accessToken: string; refreshToken: string }>(
        '/api/v1/auth/login', { email, password }
      );
      await secureSet('driver_access_token', res.accessToken);
      await secureSet('driver_refresh_token', res.refreshToken);
      set({ user: res.user, isLoading: false, isAuthenticating: false });
      void registerDeviceToken(); // G2: push token
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : 'Login failed';
      set({ isLoading: false, isAuthenticating: false, error: msg });
      throw e;
    }
  },

  async logout() {
    // Call backend to revoke refresh token
    const refreshToken = await secureGet('driver_refresh_token');
    void unregisterDeviceToken(); // G2: detach this install's push token
    try {
      await api.post('/api/v1/auth/logout', { refreshToken });
    } catch {
      // Fire-and-forget — clear local state even if server call fails
    }
    // Tear down the socket singleton so the next login starts clean
    disconnectDriverSocket();
    await secureDelete('driver_access_token');
    await secureDelete('driver_refresh_token');
    set({ user: null });
  },

  async restore() {
    const token = await secureGet('driver_access_token');
    if (!token) {
      set({ isLoading: false, user: null });
      return;
    }
    try {
      // Fetch real user profile from backend
      const res = await api.get<{ user: User }>('/api/v1/auth/me');
      set({ user: res.user, isLoading: false });
      void registerDeviceToken(); // G2: re-attach this install's push token
    } catch (e) {
      // Only a rejected token (401/403) means the session is really dead.
      // A network/server hiccup must NOT erase the tokens - otherwise a
      // briefly unreachable backend permanently logs the driver out (F4).
      const status = e instanceof ApiError ? e.status : 0;
      if (status === 401 || status === 403) {
        await secureDelete('driver_access_token');
        await secureDelete('driver_refresh_token');
      }
      set({ user: null, isLoading: false });
    }
  },
}));
