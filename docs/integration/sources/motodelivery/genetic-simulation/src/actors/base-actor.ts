import type { BrowserContext, Page, ConsoleMessage, Locator } from '@playwright/test';
import type { LogEntry, ExceptionRecord, ConsoleRecord, ApiErrorRecord } from '../types/index.js';

export interface ActorContext {
  context: BrowserContext;
  page: Page;
  actorType: string;
  actorId: string;
  baseUrl: string;
}

export abstract class BaseActor {
  protected ctx: ActorContext;
  protected logs: LogEntry[] = [];
  protected exceptions: ExceptionRecord[] = [];
  protected consoleErrors: ConsoleRecord[] = [];
  protected apiErrors: ApiErrorRecord[] = [];
  protected state: string = 'initial';
  private refreshTimer: ReturnType<typeof setInterval> | null = null;
  private accessToken: string | null = null;
  private refreshTokenValue: string | null = null;
  private tokenExpiryTime: number = 0;
  private backendUrl: string = process.env.BACKEND_URL || 'http://localhost:3000';

  constructor(ctx: ActorContext) {
    this.ctx = ctx;
    this.setupListeners();
  }

  // ==================== LISTENERS ====================

  private setupListeners(): void {
    this.ctx.page.on('pageerror', (err) => {
      this.exceptions.push({
        message: err.message,
        stack: err.stack,
        timestamp: new Date().toISOString(),
        stepIndex: -1,
      });
    });

    this.ctx.page.on('console', (msg: ConsoleMessage) => {
      if (msg.type() === 'error' || msg.type() === 'warning') {
        this.consoleErrors.push({
          type: msg.type() as 'error' | 'warn' | 'log',
          message: msg.text(),
          timestamp: new Date().toISOString(),
          stepIndex: -1,
        });
      }
    });

    this.ctx.page.on('response', (response) => {
      if (response.status() >= 400) {
        const request = response.request();
        this.apiErrors.push({
          method: request.method(),
          url: request.url(),
          status: response.status(),
          timestamp: new Date().toISOString(),
          stepIndex: -1,
        });
      }
    });
  }

  // ==================== LOGGING & SCREENSHOTS ====================

  protected log(level: LogEntry['level'], action: string, message: string, data?: Record<string, unknown>): void {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      actor: this.ctx.actorType,
      action,
      message,
      data,
    };
    this.logs.push(entry);
  }

  protected async screenshot(name: string): Promise<string> {
    const path = `./reports/screenshots/${this.ctx.actorType}_${this.ctx.actorId}_${name}_${Date.now()}.png`;
    await this.ctx.page.screenshot({ path, fullPage: false });
    return path;
  }

  // ==================== LOCATOR HELPERS ====================

  protected async findByText(text: string, exact = false): Promise<Locator> {
    return this.ctx.page.getByText(text, { exact });
  }

  protected async findByRole(role: string, name?: string): Promise<Locator> {
    return this.ctx.page.getByRole(role as any, { name });
  }

  protected async findByPlaceholder(placeholder: string): Promise<Locator> {
    return this.ctx.page.getByPlaceholder(placeholder);
  }

  protected async findByLabel(label: string): Promise<Locator> {
    return this.ctx.page.getByLabel(label);
  }

  protected async safeClick(locator: Locator, timeout = 5000): Promise<void> {
    await locator.waitFor({ state: 'visible', timeout });
    await locator.click();
  }

  protected async safeFill(locator: Locator, value: string, timeout = 5000): Promise<void> {
    await locator.waitFor({ state: 'visible', timeout });
    await locator.fill(value);
  }

  protected async safeSelect(locator: Locator, value: string, timeout = 5000): Promise<void> {
    await locator.waitFor({ state: 'visible', timeout });
    await locator.selectOption(value);
  }

  // ==================== JWT TOKEN MANAGEMENT ====================

  /**
   * Set tokens after successful login and start auto-refresh timer.
   * Call this in your login() method after obtaining tokens.
   */
  protected setTokens(accessToken: string, refreshToken: string, expiresInSeconds: number = 900): void {
    this.accessToken = accessToken;
    this.refreshTokenValue = refreshToken;
    this.tokenExpiryTime = Date.now() + expiresInSeconds * 1000;
    this.startAutoRefresh();
    this.log('info', 'token_set', 'Tokens set with auto-refresh', {
      expiresIn: expiresInSeconds,
      expiryTime: new Date(this.tokenExpiryTime).toISOString(),
    });
  }

  /**
   * Retrieve stored access token (may trigger refresh if expired).
   */
  protected async getAccessToken(): Promise<string | null> {
    if (this.accessToken && Date.now() >= this.tokenExpiryTime - 60000) {
      // Token expires in < 60s, refresh now
      await this.performRefresh();
    }
    return this.accessToken;
  }

  /**
   * Perform a token refresh using the stored refresh token.
   */
  private async performRefresh(): Promise<boolean> {
    if (!this.refreshTokenValue) {
      this.log('warn', 'token_refresh', 'No refresh token available');
      return false;
    }
    try {
      this.log('info', 'token_refresh', 'Refreshing access token...');
      const response = await this.ctx.page.evaluate(async (data) => {
        const res = await fetch(`${data.url}/api/v1/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: data.rt }),
        });
        return res.json();
      }, { url: this.backendUrl, rt: this.refreshTokenValue });

      if (response.tokens?.accessToken) {
        this.accessToken = response.tokens.accessToken;
        this.refreshTokenValue = response.tokens.refreshToken || this.refreshTokenValue;
        this.tokenExpiryTime = Date.now() + 900 * 1000; // 15 min default
        this.log('info', 'token_refresh', 'Token refreshed successfully');
        return true;
      }
    } catch (err) {
      this.log('error', 'token_refresh', 'Token refresh failed', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
    return false;
  }

  /**
   * Start the auto-refresh timer that refreshes tokens before expiry.
   */
  private startAutoRefresh(): void {
    if (this.refreshTimer) clearInterval(this.refreshTimer);
    this.refreshTimer = setInterval(() => {
      if (this.accessToken && Date.now() >= this.tokenExpiryTime - 120000) {
        this.performRefresh().catch((err) => {
          this.log('error', 'auto_refresh', 'Auto-refresh failed', { error: String(err) });
        });
      }
    }, 60000); // Check every 60s
  }

  /**
   * Clean up the auto-refresh timer. Call this during cleanup.
   */
  protected stopAutoRefresh(): void {
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer);
      this.refreshTimer = null;
    }
    this.accessToken = null;
    this.refreshTokenValue = null;
    this.tokenExpiryTime = 0;
  }

  // ==================== FLUTTER CANVASKIT FALLBACK ====================

  protected async flutterLogin(phone: string, password: string): Promise<boolean> {
    const backendUrl = this.backendUrl;
    try {
      const response = await this.ctx.context.request.post(`${backendUrl}/api/v1/auth/login`, {
        headers: { 'Content-Type': 'application/json' },
        data: { phone, password },
      });
      const json = await response.json().catch(() => ({}));
      const status = response.status();
      const accessToken = (json as any).accessToken || (json as any).tokens?.accessToken;
      const refreshToken = (json as any).refreshToken || (json as any).tokens?.refreshToken;

      if (accessToken && status < 400) {
        // Also set in page localStorage so Flutter app can read it
        await this.ctx.page.evaluate((data) => {
          localStorage.setItem('access_token', data.at || '');
          localStorage.setItem('refresh_token', data.rt || '');
          localStorage.setItem('user', JSON.stringify(data.user || {}));
        }, { at: accessToken, rt: refreshToken, user: (json as any).user }).catch(() => {});
        this.setTokens(accessToken, refreshToken || '');
        this.log('info', 'flutter_login', 'Flutter API login succeeded', { status });
        return true;
      } else {
        this.log('warn', 'flutter_login', 'Flutter API login failed', { status, body: json });
        return false;
      }
    } catch (err) {
      this.log('error', 'flutter_login', 'Flutter API login exception', { error: err instanceof Error ? err.message : String(err) });
      return false;
    }
  }

  protected async apiCall(method: string, endpoint: string, body?: Record<string, unknown>): Promise<{ status: number; body: unknown }> {
    const backendUrl = this.backendUrl;
    const token = this.accessToken;
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const response = await this.ctx.context.request.fetch(`${backendUrl}${endpoint}`, {
        method: method as any,
        headers,
        data: body,
      });
      const status = response.status();
      const json = await response.json().catch(() => response.text().catch(() => ''));
      if (status >= 400) {
        this.apiErrors.push({
          method,
          url: `${backendUrl}${endpoint}`,
          status,
          timestamp: new Date().toISOString(),
          stepIndex: -1,
        });
      }
      return { status, body: json };
    } catch (err) {
      this.apiErrors.push({
        method,
        url: `${backendUrl}${endpoint}`,
        status: 0,
        timestamp: new Date().toISOString(),
        stepIndex: -1,
      });
      return { status: 0, body: { error: err instanceof Error ? err.message : String(err) } };
    }
  }

  protected async apiAction(method: string, endpoint: string, body?: Record<string, unknown>): Promise<{ status: number; body: unknown }> {
    return this.apiCall(method, endpoint, body);
  }

  /**
   * Deliberately make an invalid API call to trigger a 4xx/5xx response for fitness scoring.
   */
  protected async invalidApiCall(): Promise<{ status: number; body: unknown }> {
    const backendUrl = this.backendUrl;
    const invalidEndpoints = [
      { method: 'GET', path: '/api/v1/_invalid_endpoint_trigger_404' },
      { method: 'POST', path: '/api/v1/_invalid_endpoint_trigger_404', body: { garbage: true } },
      { method: 'DELETE', path: '/api/v1/auth/login', body: {} }, // wrong method
      { method: 'POST', path: '/api/v1/orders', body: { invalid_field: 'xxx' } }, // bad payload
    ];
    const target = invalidEndpoints[Math.floor(Math.random() * invalidEndpoints.length)]!;
    try {
      const response = await this.ctx.context.request.fetch(`${backendUrl}${target.path}`, {
        method: target.method as any,
        headers: { 'Content-Type': 'application/json' },
        data: target.body,
      });
      const status = response.status();
      const json = await response.json().catch(() => response.text().catch(() => ''));
      this.apiErrors.push({
        method: target.method,
        url: `${backendUrl}${target.path}`,
        status,
        timestamp: new Date().toISOString(),
        stepIndex: -1,
      });
      return { status, body: json };
    } catch (err) {
      this.apiErrors.push({
        method: target.method,
        url: `${backendUrl}${target.path}`,
        status: 0,
        timestamp: new Date().toISOString(),
        stepIndex: -1,
      });
      return { status: 0, body: { error: err instanceof Error ? err.message : String(err) } };
    }
  }

  // ==================== STATE MANAGEMENT ====================

  getState(): string {
    return this.state;
  }

  setState(state: string): void {
    this.state = state;
  }

  getLogs(): LogEntry[] {
    return this.logs;
  }

  getExceptions(): ExceptionRecord[] {
    return this.exceptions;
  }

  getConsoleErrors(): ConsoleRecord[] {
    return this.consoleErrors;
  }

  getApiErrors(): ApiErrorRecord[] {
    return this.apiErrors;
  }

  abstract login(params: Record<string, unknown>): Promise<void>;
}
