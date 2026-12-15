import type { BrowserContext, Page } from '@playwright/test';
import type { FaultInjection } from '../types/index.js';

export class FaultInjector {
  async inject(context: BrowserContext | Page, fault: FaultInjection, _actor: string): Promise<() => Promise<void>> {
    const target = 'pages' in context ? context.pages()[0] : context;
    if (!target) throw new Error('No page available for fault injection');

    switch (fault.type) {
      case 'network_delay':
        return this.injectNetworkDelay(target, fault.duration_ms || 5000);
      case 'network_disconnect':
        return this.injectNetworkDisconnect(target, fault.duration_ms || 15000);
      case 'websocket_disconnect':
        return this.injectWebSocketDisconnect(target, fault.duration_ms || 10000);
      case 'gps_drift':
        return this.injectGpsDrift(target, fault.parameters?.magnitude_meters as number || 500, fault.duration_ms || 60000);
      case 'gps_jump':
        return this.injectGpsJump(target, fault.parameters?.jump_distance_km as number || 10);
      case 'session_expire':
        return this.injectSessionExpire(target);
      case 'payment_gateway_timeout':
        return this.injectPaymentGatewayTimeout(target, fault.duration_ms || 30000);
      case 'payment_declined':
        return this.injectPaymentDeclined(target);
      case 'database_slow_query':
        return this.injectDatabaseSlowQuery(target, fault.duration_ms || 10000);
      case 'concurrent_order_flood':
        return this.injectConcurrentOrderFlood(target, fault.parameters?.count as number || 10);
      case 'driver_location_stale':
        return this.injectDriverLocationStale(target, fault.duration_ms || 120000);
      case 'clock_skew':
        return this.injectClockSkew(target, fault.parameters?.offset_seconds as number || 3600);
      default:
        return async () => {};
    }
  }

  private async injectNetworkDelay(page: Page, _durationMs: number): Promise<() => Promise<void>> {
    await page.route('**/*', async (route) => {
      await new Promise((r) => setTimeout(r, 2000));
      await route.continue();
    });
    return async () => {
      await page.unroute('**/*');
    };
  }

  private async injectNetworkDisconnect(page: Page, _durationMs: number): Promise<() => Promise<void>> {
    await page.context().setOffline(true);
    return async () => {
      await page.context().setOffline(false);
    };
  }

  private async injectWebSocketDisconnect(page: Page, _durationMs: number): Promise<() => Promise<void>> {
    await page.evaluate(() => {
      const originals = new Map<WebSocket, { close: typeof WebSocket.prototype.close; send: typeof WebSocket.prototype.send }>();
      const OriginalWebSocket = (window as any).WebSocket;
      (window as any).WebSocket = class extends OriginalWebSocket {
        constructor(url: string | URL, protocols?: string | string[]) {
          super(url, protocols);
          originals.set(this as any, { close: OriginalWebSocket.prototype.close, send: OriginalWebSocket.prototype.send });
        }
        close(code?: number, reason?: string): void {
          originals.get(this as any)?.close.call(this, code, reason);
        }
        send(_data: string | ArrayBufferLike | Blob | ArrayBufferView): void {
          // Drop messages
        }
      };
    });
    return async () => {
      await page.reload();
    };
  }

  private async injectGpsDrift(page: Page, magnitudeMeters: number, _durationMs: number): Promise<() => Promise<void>> {
    await page.evaluate((magnitude) => {
      const original = navigator.geolocation.getCurrentPosition;
      let offset = { lat: 0, lng: 0 };
      navigator.geolocation.getCurrentPosition = (success, error, options) => {
        offset.lat += (Math.random() - 0.5) * magnitude * 0.00001;
        offset.lng += (Math.random() - 0.5) * magnitude * 0.00001;
        original.call(navigator.geolocation, (pos) => {
          success({
            coords: {
              latitude: pos.coords.latitude + offset.lat,
              longitude: pos.coords.longitude + offset.lng,
              accuracy: pos.coords.accuracy,
              altitude: pos.coords.altitude,
              altitudeAccuracy: pos.coords.altitudeAccuracy,
              heading: pos.coords.heading,
              speed: pos.coords.speed,
            },
            timestamp: pos.timestamp,
          } as GeolocationPosition);
        }, error, options);
      };
    }, magnitudeMeters);
    return async () => {};
  }

  private async injectGpsJump(page: Page, jumpDistanceKm: number): Promise<() => Promise<void>> {
    await page.evaluate((km) => {
      const original = navigator.geolocation.getCurrentPosition;
      (navigator as any).geolocation.getCurrentPosition = (success: any, error: any, options: any) => {
        original.call((navigator as any).geolocation, (pos: any) => {
          const latJump = (Math.random() - 0.5) * km * 0.009;
          const lngJump = (Math.random() - 0.5) * km * 0.009;
          success({
            coords: {
              latitude: pos.coords.latitude + latJump,
              longitude: pos.coords.longitude + lngJump,
              accuracy: pos.coords.accuracy,
              altitude: pos.coords.altitude,
              altitudeAccuracy: pos.coords.altitudeAccuracy,
              heading: pos.coords.heading,
              speed: pos.coords.speed,
            },
            timestamp: pos.timestamp,
          });
        }, error, options);
      };
    }, jumpDistanceKm);
    return async () => {};
  }

  private async injectSessionExpire(page: Page): Promise<() => Promise<void>> {
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
      document.cookie.split(';').forEach((c: string) => {
        const [name] = c.split('=');
        document.cookie = `${name.trim()}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;`;
      });
    });
    return async () => {};
  }

  private async injectPaymentGatewayTimeout(page: Page, durationMs: number): Promise<() => Promise<void>> {
    await page.route(/payment|stripe|checkout|pay/, async (route) => {
      await new Promise((r) => setTimeout(r, durationMs));
      await route.fulfill({ status: 504, body: 'Gateway Timeout' });
    });
    return async () => {
      await page.unroute(/payment|stripe|checkout|pay/);
    };
  }

  private async injectPaymentDeclined(page: Page): Promise<() => Promise<void>> {
    await page.route(/payment|stripe|checkout|pay/, async (route) => {
      await route.fulfill({ status: 402, body: JSON.stringify({ error: 'payment_declined' }) });
    });
    return async () => {
      await page.unroute(/payment|stripe|checkout|pay/);
    };
  }

  private async injectDatabaseSlowQuery(page: Page, durationMs: number): Promise<() => Promise<void>> {
    await page.route(/api\/v1\/.*/, async (route) => {
      await new Promise((r) => setTimeout(r, durationMs));
      await route.continue();
    });
    return async () => {
      await page.unroute(/api\/v1\/.*/);
    };
  }

  private async injectConcurrentOrderFlood(page: Page, count: number): Promise<() => Promise<void>> {
    const promises: Promise<unknown>[] = [];
    for (let i = 0; i < count; i++) {
      promises.push(
        page.evaluate(() => {
          return fetch('/api/v1/orders', { method: 'POST', body: JSON.stringify({}) }).catch(() => {});
        })
      );
    }
    await Promise.all(promises);
    return async () => {};
  }

  private async injectDriverLocationStale(page: Page, _durationMs: number): Promise<() => Promise<void>> {
    await page.evaluate(() => {
      (navigator as any).geolocation.watchPosition = () => 0;
      (navigator as any).geolocation.clearWatch = () => {};
    });
    return async () => {};
  }

  private async injectClockSkew(page: Page, offsetSeconds: number): Promise<() => Promise<void>> {
    await page.evaluate((offset) => {
      const OriginalDate = Date;
      const skewedTime = Date.now() + offset * 1000;
      (window as any).Date = class extends OriginalDate {
        constructor(...args: any[]) {
          if (args.length === 0) {
            super(skewedTime);
          } else {
            super(...args as [any]);
          }
        }
        static now() {
          return OriginalDate.now() + offset * 1000;
        }
      };
    }, offsetSeconds);
    return async () => {};
  }
}
