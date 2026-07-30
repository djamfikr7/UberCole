/**
 * @ubercole/shared — Analytics Tracking
 *
 * Platform-agnostic analytics event definitions and tracking interface.
 * Implementations can plug in Mixpanel, Amplitude, Firebase, or a custom backend.
 */

/* ─── Event Taxonomy ─── */

export type AnalyticsCategory =
  | 'auth'
  | 'trip'
  | 'payment'
  | 'driver'
  | 'rider'
  | 'navigation'
  | 'error'
  | 'performance'
  | 'engagement';

export interface AnalyticsEvent {
  name: string;
  category: AnalyticsCategory;
  properties?: Record<string, string | number | boolean | null> | undefined;
  timestamp?: number | undefined;
  userId?: string | undefined;
  sessionId?: string | undefined;
  platform?: 'rider-ios' | 'rider-android' | 'driver-ios' | 'driver-android' | 'admin-web' | 'dispatcher-web' | undefined;
}

/* ─── Standard Event Names ─── */

export const EVENTS = {
  // Auth
  LOGIN_STARTED: 'login_started',
  LOGIN_SUCCESS: 'login_success',
  LOGIN_FAILED: 'login_failed',
  LOGOUT: 'logout',
  REGISTER_STARTED: 'register_started',
  REGISTER_SUCCESS: 'register_success',

  // Trip lifecycle
  TRIP_REQUESTED: 'trip_requested',
  TRIP_MATCHED: 'trip_matched',
  TRIP_DRIVER_ARRIVED: 'trip_driver_arrived',
  TRIP_STARTED: 'trip_started',
  TRIP_COMPLETED: 'trip_completed',
  TRIP_CANCELLED: 'trip_cancelled',
  TRIP_RATED: 'trip_rated',

  // Payment
  PAYMENT_INITIATED: 'payment_initiated',
  PAYMENT_COMPLETED: 'payment_completed',
  PAYMENT_FAILED: 'payment_failed',
  WALLET_TOPUP: 'wallet_topup',
  PAYOUT_REQUESTED: 'payout_requested',

  // Driver
  DRIVER_ONLINE: 'driver_online',
  DRIVER_OFFLINE: 'driver_offline',
  OFFER_RECEIVED: 'offer_received',
  OFFER_ACCEPTED: 'offer_accepted',
  OFFER_DECLINED: 'offer_declined',

  // Navigation / Screen views
  SCREEN_VIEW: 'screen_view',
  DEEP_LINK_OPENED: 'deep_link_opened',

  // Errors
  API_ERROR: 'api_error',
  CRASH: 'crash',

  // Engagement
  NOTIFICATION_OPENED: 'notification_opened',
  PROMO_APPLIED: 'promo_applied',
  SUPPORT_TICKET_CREATED: 'support_ticket_created',
} as const;

/* ─── Tracker Interface ─── */

export interface AnalyticsTracker {
  track(event: AnalyticsEvent): void;
  identify(userId: string, traits?: Record<string, unknown>): void;
  setSessionId(sessionId: string): void;
  flush(): Promise<void>;
}

/**
 * No-op tracker (default). Replace with a real implementation at app startup.
 */
export class NoopTracker implements AnalyticsTracker {
  track(_event: AnalyticsEvent): void { /* no-op */ }
  identify(_userId: string, _traits?: Record<string, unknown>): void { /* no-op */ }
  setSessionId(_sessionId: string): void { /* no-op */ }
  async flush(): Promise<void> { /* no-op */ }
}

/**
 * Console tracker for development — logs events to console.
 */
export class ConsoleTracker implements AnalyticsTracker {
  track(event: AnalyticsEvent): void {
    console.log(`[Analytics] ${event.category}/${event.name}`, event.properties ?? '');
  }
  identify(userId: string, traits?: Record<string, unknown>): void {
    console.log(`[Analytics] identify: ${userId}`, traits ?? '');
  }
  setSessionId(sessionId: string): void {
    console.log(`[Analytics] session: ${sessionId}`);
  }
  async flush(): Promise<void> { /* no-op */ }
}

/**
 * Batched HTTP tracker — sends events to the backend analytics endpoint.
 */
export class HttpTracker implements AnalyticsTracker {
  private queue: AnalyticsEvent[] = [];
  private userId?: string;
  private sessionId?: string;
  private flushInterval: ReturnType<typeof setInterval> | null = null;

  constructor(
    private endpoint: string,
    private platform: AnalyticsEvent['platform'],
    private batchSize = 10,
    private intervalMs = 30000,
  ) {
    this.flushInterval = setInterval(() => this.flush(), this.intervalMs);
  }

  track(event: AnalyticsEvent): void {
    this.queue.push({
      ...event,
      userId: event.userId ?? this.userId,
      sessionId: event.sessionId ?? this.sessionId,
      platform: event.platform ?? this.platform,
      timestamp: event.timestamp ?? Date.now(),
    });
    if (this.queue.length >= this.batchSize) this.flush();
  }

  identify(userId: string, _traits?: Record<string, unknown>): void {
    this.userId = userId;
  }

  setSessionId(sessionId: string): void {
    this.sessionId = sessionId;
  }

  async flush(): Promise<void> {
    if (this.queue.length === 0) return;
    const batch = this.queue.splice(0);
    try {
      await fetch(this.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ events: batch }),
      });
    } catch {
      // Re-queue on failure (cap at 100 to prevent memory leak)
      this.queue = [...batch.slice(-100), ...this.queue];
    }
  }

  destroy(): void {
    if (this.flushInterval) clearInterval(this.flushInterval);
    this.flush();
  }
}

/* ─── Singleton accessor ─── */

let _tracker: AnalyticsTracker = new NoopTracker();

export function setTracker(tracker: AnalyticsTracker): void {
  _tracker = tracker;
}

export function getTracker(): AnalyticsTracker {
  return _tracker;
}

/** Convenience: track an event using the global tracker */
export function trackEvent(name: string, category: AnalyticsCategory, properties?: AnalyticsEvent['properties']): void {
  const event: AnalyticsEvent = { name, category };
  if (properties !== undefined) event.properties = properties;
  _tracker.track(event);
}

/** Convenience: track a screen view */
export function trackScreen(screenName: string, properties?: Record<string, string | number>): void {
  trackEvent(EVENTS.SCREEN_VIEW, 'navigation', { screen: screenName, ...properties });
}
