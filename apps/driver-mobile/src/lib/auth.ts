import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';
import { api, ApiError } from './api-client';

export type DriverRole = 'RIDER' | 'DRIVER' | 'ADMIN' | 'DISPATCHER';
interface User { id: string; email: string; phone?: string; fullName: string; role: DriverRole; }

interface AuthState {
  user: User | null;
  isLoading: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  restore: () => Promise<void>;
}

export const useAuth = create<AuthState>((set) => ({
  user: null, isLoading: false, error: null,

  async login(email, password) {
    set({ isLoading: true, error: null });
    try {
      const res = await api.post<{ user: User; accessToken: string; refreshToken: string }>(
        '/api/v1/auth/login', { email, password }
      );
      await SecureStore.setItemAsync('driver_access_token', res.accessToken);
      await SecureStore.setItemAsync('driver_refresh_token', res.refreshToken);
      set({ user: res.user, isLoading: false });
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : 'Login failed';
      set({ isLoading: false, error: msg });
      throw e;
    }
  },

  async logout() {
    await SecureStore.deleteItemAsync('driver_access_token');
    await SecureStore.deleteItemAsync('driver_refresh_token');
    set({ user: null });
  },

  async restore() {
    const token = await SecureStore.getItemAsync('driver_access_token');
    if (token) set({ user: { id: '', email: '', fullName: '', role: 'DRIVER' } });
  },
}));
