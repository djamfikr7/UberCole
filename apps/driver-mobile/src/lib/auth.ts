import { create } from 'zustand';
import { api, ApiError, registerDeviceToken, unregisterDeviceToken } from './api-client';
import { secureGet, secureSet, secureDelete } from './secure-storage';
import { disconnectDriverSocket, initDriverSocket, useDriverStore } from '../store/driver-store';
import { stopDriverTracking } from './background-location';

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
      // The socket is a module singleton torn down on logout. Re-create it
      // with the fresh JWT so trip:offer / negotiation:offer / driver:location
      // start flowing immediately after sign-in (the root layout only inits
      // once at cold start when there may be no token yet).
      void initDriverSocket();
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
    // Leave ONLINE and stop the foreground GPS service BEFORE tearing down the
    // socket, so the backend records the driver offline and no background task
    // resurrects the socket after sign-out.
    const state = useDriverStore.getState();
    if (state.status !== 'OFFLINE') {
      await state.setStatus('OFFLINE');
    }
    await stopDriverTracking();
    // Tear down the socket singleton so the next login starts clean
    disconnectDriverSocket();
    // Clear all driver session state so negotiationOffer/chosenTripId from the
    // previous account cannot leak into the next login.
    useDriverStore.setState({
      status: 'OFFLINE',
      currentOffer: null,
      offerExpiresAt: null,
      negotiationOffer: null,
      chosenTripId: null,
      riderLocation: null,
      statusRejection: null,
    });
    // disconnectDriverSocket() clears the last reported GPS fix.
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
    } catch (err) {
      // Only clear tokens on an auth failure. Transient NETWORK_ERROR / 5xx
      // must keep the persisted session so the driver can restore offline.
      const unauthorized =
        (err instanceof ApiError && (err.status === 401 || err.status === 403)) ||
        (err instanceof ApiError && err.code === 'UNAUTHORIZED');
      if (!unauthorized) {
        set({ isLoading: false });
        return;
      }
      await secureDelete('driver_access_token');
      await secureDelete('driver_refresh_token');
      set({ user: null, isLoading: false });
    }
  },
}));
