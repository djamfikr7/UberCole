import type { Page } from '@playwright/test';

/**
 * Login credentials for different actor types used in simulation
 */
export const SIMULATION_ACCOUNTS: Record<string, { phone: string; email: string; password: string }> = {
  // Seed customers
  customer: { phone: '+981000001', email: 'customer1@velocity.app', password: 'Test123!' },
  customer2: { phone: '+981000002', email: 'customer2@velocity.app', password: 'Test123!' },
  customer_guest: { phone: '+981000003', email: 'guest@velocity.app', password: 'Test123!' },
  // Seed deliverers
  driver: { phone: '+991777731450', email: 'rider1@velocity.app', password: 'Test123!' },
  driver2: { phone: '+991777731451', email: 'rider2@velocity.app', password: 'Test123!' },
  driver3: { phone: '+991777731452', email: 'rider3@velocity.app', password: 'Test123!' },
  // Seed merchants
  merchant: { phone: '+98700000001', email: 'merchant1@velocity.app', password: 'Test123!' },
  merchant2: { phone: '+98700000002', email: 'merchant2@velocity.app', password: 'Test123!' },
  merchant3: { phone: '+98700000003', email: 'merchant3@velocity.app', password: 'Test123!' },
  // Seed admins
  admin: { phone: '+984400001', email: 'admin@velocity.app', password: 'Test123!' },
  admin2: { phone: '+984400002', email: 'superadmin@velocity.app', password: 'Test123!' },
};

/**
 * Interface for extracted tokens from the page's localStorage or API response.
 */
export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  userId?: string;
  role?: string;
  expiresAt?: number;
}

/**
 * Extracts JWT tokens from the page after a successful login.
 * This method checks both localStorage and window.__auth tokens.
 */
export async function extractTokens(page: Page): Promise<AuthTokens | null> {
  return page.evaluate(() => {
    // Try to get from window.__auth (injected by the app)
    const w = window as any;
    if (w.__auth && w.__auth.tokens) {
      return {
        accessToken: w.__auth.tokens.accessToken,
        refreshToken: w.__auth.tokens.refreshToken,
        userId: w.__auth.user?.id,
        role: w.__auth.user?.role,
        expiresAt: w.__auth.tokens.expiresAt,
      };
    }

    // Fallback: extract from localStorage
    const accessToken = localStorage.getItem('access_token') || localStorage.getItem('token') || localStorage.getItem('jwt');
    const refreshToken = localStorage.getItem('refresh_token');
    const userId = localStorage.getItem('user_id');
    const role = localStorage.getItem('user_role');
    const expiresAt = localStorage.getItem('token_expiry');

    if (accessToken) {
      return {
        accessToken,
        refreshToken: refreshToken || accessToken,
        userId,
        role,
        expiresAt: expiresAt ? parseInt(expiresAt, 10) : undefined,
      };
    }

    return null;
  });
}

/**
 * Stores tokens in the page for authentication.
 */
export async function storeTokens(page: Page, tokens: AuthTokens): Promise<void> {
  await page.evaluate((t) => {
    localStorage.setItem('access_token', t.accessToken);
    localStorage.setItem('refresh_token', t.refreshToken);
    if (t.userId) localStorage.setItem('user_id', t.userId);
    if (t.role) localStorage.setItem('user_role', t.role);

    // Also set on window for easy access
    const w = window as any;
    w.__auth = w.__auth || {};
    w.__auth.tokens = { accessToken: t.accessToken, refreshToken: t.refreshToken, expiresAt: t.expiresAt };
  }, tokens);
}

/**
 * Clear all authentication data from the page.
 */
export async function clearTokens(page: Page): Promise<void> {
  await page.evaluate(() => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('token');
    localStorage.removeItem('jwt');
    localStorage.removeItem('user_id');
    localStorage.removeItem('user_role');
    localStorage.removeItem('token_expiry');
    delete (window as any).__auth;
  });
}

/**
 * Attempt to refresh tokens via the backend API.
 */
export async function refreshTokens(page: Page, backendUrl: string): Promise<AuthTokens | null> {
  return page.evaluate(async (url) => {
    const refreshToken = localStorage.getItem('refresh_token');
    if (!refreshToken) return null;

    try {
      const response = await fetch(`${url}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });

      if (!response.ok) return null;

      const data = await response.json();
      if (data.tokens) {
        localStorage.setItem('access_token', data.tokens.accessToken);
        localStorage.setItem('refresh_token', data.tokens.refreshToken || refreshToken);
        if (data.user?.id) localStorage.setItem('user_id', data.user.id);
        if (data.user?.role) localStorage.setItem('user_role', data.user.role);
        return {
          accessToken: data.tokens.accessToken,
          refreshToken: data.tokens.refreshToken || refreshToken,
          userId: data.user?.id,
          role: data.user?.role,
        };
      }
    } catch (e) {
      console.warn('Failed to refresh tokens:', e);
    }
    return null;
  }, backendUrl);
}

/**
 * Inject the auth helper as a script into the page for continuous use.
 */
export async function injectAuthHelper(page: Page): Promise<void> {
  await page.addInitScript(() => {
    (window as any).__authHelper = {
      getAccessToken: () => localStorage.getItem('access_token'),
      getRefreshToken: () => localStorage.getItem('refresh_token'),
      setTokens: (access: string, refresh: string) => {
        localStorage.setItem('access_token', access);
        localStorage.setItem('refresh_token', refresh);
      },
      clearTokens: () => {
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
      },
    };
  });
}
