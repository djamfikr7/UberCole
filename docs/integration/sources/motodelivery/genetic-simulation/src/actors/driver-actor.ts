import { BaseActor } from './base-actor.js';

export class DriverActor extends BaseActor {
  async login(params: Record<string, unknown>): Promise<void> {
    const valid = params.valid as boolean;
    const phone = (params.phone as string) || '+255700000002';
    const password = (params.password as string) || 'Test123!';

    await this.ctx.page.goto(`${this.ctx.baseUrl}`);
    await this.ctx.page.waitForTimeout(2000);

    const inputs = this.ctx.page.locator('input');
    const inputCount = await inputs.count();
    if (inputCount >= 2) {
      await inputs.nth(0).fill(phone);
      await inputs.nth(1).fill(valid ? password : 'wrongpassword');
      const buttons = this.ctx.page.locator('button');
      if (await buttons.count() > 0) await buttons.nth(0).click();
    } else {
      const apiResult = await this.flutterLogin(phone, valid ? password : 'wrongpassword');
      if (apiResult && valid) {
        await this.ctx.page.goto(`${this.ctx.baseUrl}`);
        await this.ctx.page.waitForTimeout(2000);
      }
    }

    await this.ctx.page.waitForTimeout(1500);
    this.setState(valid ? 'logged_in' : 'login_failed');
    this.log('info', 'login', `Driver login ${valid ? 'succeeded' : 'failed'}`, { phone, valid });
  }

  async go_online(params: Record<string, unknown>): Promise<void> {
    const lat = (params.lat as number) || 36.7538;
    const lng = (params.lng as number) || 3.0588;
    const onlineButton = this.ctx.page.locator('button').filter({ hasText: /Go Online|Online/i }).first();
    if (await onlineButton.count() === 0) {
      await this.apiCall('PUT', '/api/v1/deliverers/status', { is_online: true, lat, lng });
      this.setState('online');
      this.log('info', 'go_online', `Driver went online via API at ${lat},${lng}`, { lat, lng });
      return;
    }
    await onlineButton.click();
    await this.ctx.page.evaluate(({ latitude, longitude }) => {
      (navigator as any).geolocation.getCurrentPosition = (success: any) => {
        success({
          coords: { latitude, longitude, accuracy: 10, altitude: null, altitudeAccuracy: null, heading: null, speed: null },
          timestamp: Date.now(),
        });
      };
    }, { latitude: lat, longitude: lng });
    await this.ctx.page.waitForTimeout(1000);
    this.setState('online');
    this.log('info', 'go_online', `Driver went online at ${lat},${lng}`, { lat, lng });
  }

  async go_offline(_params: Record<string, unknown>): Promise<void> {
    const offlineButton = this.ctx.page.locator('button').filter({ hasText: /Go Offline|Offline/i }).first();
    if (await offlineButton.count() === 0) {
      await this.apiCall('PUT', '/api/v1/deliverers/status', { is_online: false });
      this.setState('offline');
      this.log('info', 'go_offline', 'Driver went offline via API');
      return;
    }
    await offlineButton.click();
    await this.ctx.page.waitForTimeout(800);
    this.setState('offline');
    this.log('info', 'go_offline', 'Driver went offline');
  }

  async accept_dispatch(params: Record<string, unknown>): Promise<void> {
    const responseTimeMs = (params.response_time_ms as number) || 2000;
    await this.ctx.page.waitForTimeout(responseTimeMs);
    const acceptButton = this.ctx.page.locator('button').filter({ hasText: /Accept/i }).first();
    if (await acceptButton.count() === 0) {
      await this.apiCall('PUT', '/api/v1/deliverers/dispatch/accept', { order_id: params.order_id || 'any' });
      this.setState('dispatch_accepted');
      this.log('info', 'accept_dispatch', `Accepted dispatch via API after ${responseTimeMs}ms`, { responseTimeMs });
      return;
    }
    await acceptButton.click();
    await this.ctx.page.waitForTimeout(1000);
    this.setState('dispatch_accepted');
    this.log('info', 'accept_dispatch', `Accepted dispatch after ${responseTimeMs}ms`, { responseTimeMs });
  }

  async reject_dispatch(params: Record<string, unknown>): Promise<void> {
    const reason = (params.reason as string) || 'too_far';
    const rejectButton = this.ctx.page.locator('button').filter({ hasText: /Reject|Decline/i }).first();
    if (await rejectButton.count() === 0) {
      await this.apiCall('PUT', '/api/v1/deliverers/dispatch/reject', { reason });
      this.setState('dispatch_rejected');
      this.log('info', 'reject_dispatch', `Rejected dispatch via API: ${reason}`, { reason });
      return;
    }
    await rejectButton.click();
    await this.ctx.page.waitForTimeout(800);
    this.setState('dispatch_rejected');
    this.log('info', 'reject_dispatch', `Rejected dispatch: ${reason}`, { reason });
  }

  async navigate_to_pickup(params: Record<string, unknown>): Promise<void> {
    const speed = (params.speed as string) || 'normal';
    const wrongTurn = (params.wrong_turn as boolean) || false;
    const traffic = (params.traffic as boolean) || false;
    const duration = speed === 'fast' ? 3000 : speed === 'slow' ? 8000 : 5000;
    await this.ctx.page.waitForTimeout(duration);
    if (wrongTurn) {
      this.log('warn', 'navigate_to_pickup', 'Simulated wrong turn');
    }
    if (traffic) {
      this.log('warn', 'navigate_to_pickup', 'Simulated traffic delay');
    }
    this.setState('at_pickup');
    this.log('info', 'navigate_to_pickup', `Navigated to pickup (${speed})`, { speed, wrongTurn, traffic });
  }

  async confirm_pickup(params: Record<string, unknown>): Promise<void> {
    const delayMs = (params.delay_ms as number) || 0;
    await this.ctx.page.waitForTimeout(delayMs);
    const confirmButton = this.ctx.page.locator('button').filter({ hasText: /Confirm Pickup|Picked Up/i }).first();
    if (await confirmButton.count() === 0) {
      await this.apiCall('PUT', '/api/v1/deliverers/pickup/confirm', { delay_ms: delayMs });
      this.setState('picked_up');
      this.log('info', 'confirm_pickup', 'Confirmed pickup via API', { delayMs });
      return;
    }
    await confirmButton.click();
    await this.ctx.page.waitForTimeout(1000);
    this.setState('picked_up');
    this.log('info', 'confirm_pickup', 'Confirmed pickup', { delayMs });
  }

  async simulate_ride(params: Record<string, unknown>): Promise<void> {
    const speed = (params.speed as string) || 'normal';
    const gpsDrift = (params.gps_drift as boolean) || false;
    const signalLoss = (params.signal_loss as boolean) || false;
    const duration = speed === 'fast' ? 5000 : speed === 'slow' ? 15000 : 8000;
    const navigationEl = this.ctx.page.locator('button').filter({ hasText: /Navigate|Start Ride|Directions/i }).first();
    if (await navigationEl.count() === 0) {
      await this.apiCall('PUT', '/api/v1/deliverers/ride/status', { status: 'in_transit' });
      this.setState('in_transit');
      this.log('info', 'simulate_ride', `Ride status updated via API (${speed})`, { speed, gpsDrift, signalLoss });
      return;
    }
    if (signalLoss) {
      await this.ctx.page.evaluate(() => {
        (navigator as any).geolocation.getCurrentPosition = (_: any, error: any) => {
          if (error) error({ code: 2, message: 'Position unavailable' });
        };
      });
    }
    await this.ctx.page.waitForTimeout(duration);
    this.setState('in_transit');
    this.log('info', 'simulate_ride', `Riding to delivery (${speed})`, { speed, gpsDrift, signalLoss });
  }

  async confirm_delivery(params: Record<string, unknown>): Promise<void> {
    const delayMs = (params.delay_ms as number) || 0;
    const photoProof = (params.photo_proof as boolean) || true;
    await this.ctx.page.waitForTimeout(delayMs);
    if (photoProof) {
      this.log('info', 'confirm_delivery', 'Photo proof attached');
    }
    const confirmButton = this.ctx.page.locator('button').filter({ hasText: /Confirm Delivery|Delivered/i }).first();
    if (await confirmButton.count() === 0) {
      await this.apiCall('PUT', '/api/v1/deliverers/delivery/confirm', { photo_proof: photoProof });
      this.setState('delivered');
      this.log('info', 'confirm_delivery', 'Confirmed delivery via API', { delayMs, photoProof });
      return;
    }
    await confirmButton.click();
    await this.ctx.page.waitForTimeout(1000);
    this.setState('delivered');
    this.log('info', 'confirm_delivery', 'Confirmed delivery', { delayMs, photoProof });
  }

  async cancel_after_pickup(params: Record<string, unknown>): Promise<void> {
    const reason = (params.reason as string) || 'emergency';
    const cancelButton = this.ctx.page.locator('button').filter({ hasText: /Cancel/i }).first();
    if (await cancelButton.count() === 0) {
      await this.apiCall('PUT', '/api/v1/deliverers/orders/cancel', { reason });
      this.setState('cancelled_after_pickup');
      this.log('info', 'cancel_after_pickup', `Cancelled after pickup via API: ${reason}`, { reason });
      return;
    }
    await cancelButton.click();
    await this.ctx.page.waitForTimeout(500);
    const confirm = this.ctx.page.locator('button').filter({ hasText: /Yes|Confirm/i }).first();
    if (await confirm.count() > 0) await confirm.click();
    this.setState('cancelled_after_pickup');
    this.log('info', 'cancel_after_pickup', `Cancelled after pickup: ${reason}`, { reason });
  }

  async view_earnings(params: Record<string, unknown>): Promise<void> {
    const period = (params.period as string) || 'today';
    const earningsTab = this.ctx.page.locator('button, a').filter({ hasText: /Earnings/i }).first();
    if (await earningsTab.count() === 0) {
      await this.apiCall('GET', `/api/v1/deliverers/earnings?period=${period}`);
      this.log('info', 'view_earnings', `Viewed earnings via API for ${period}`, { period });
      return;
    }
    await earningsTab.click();
    await this.ctx.page.waitForTimeout(1000);
    this.log('info', 'view_earnings', `Viewed earnings for ${period}`, { period });
  }

  async report_issue(params: Record<string, unknown>): Promise<void> {
    const issueType = (params.issue_type as string) || 'customer_unavailable';
    const description = (params.description as string) || 'Customer not at location';
    const reportButton = this.ctx.page.locator('button').filter({ hasText: /Report/i }).first();
    if (await reportButton.count() === 0) {
      await this.apiCall('POST', '/api/v1/deliverers/reports', { issue_type: issueType, description });
      this.log('info', 'report_issue', `Reported issue via API: ${issueType}`, { issueType, description });
      return;
    }
    await reportButton.click();
    const descBox = this.ctx.page.locator('textarea').first();
    if (await descBox.count() > 0) await descBox.fill(description);
    const submit = this.ctx.page.locator('button').filter({ hasText: /Submit/i }).first();
    if (await submit.count() > 0) await submit.click();
    this.log('info', 'report_issue', `Reported issue: ${issueType}`, { issueType, description });
  }

  async invalid_api_call(params: Record<string, unknown>): Promise<void> {
    const type = (params.type as string) || 'random';

    const attackMap: Record<string, { method: string; path: string; body?: unknown }> = {
      bad_auth: { method: 'POST', path: '/api/v1/auth/login', body: { phone: '000000000000', password: 'garbage' } },
      missing_field: { method: 'POST', path: '/api/v1/deliverers/dispatch/accept', body: {} },
      wrong_method: { method: 'DELETE', path: '/api/v1/deliverers/status' },
      random: { method: 'PUT', path: '/api/v1/deliverers/status', body: { is_online: 'not_boolean' } },
    };
    const attack = attackMap[type] || attackMap.random!;
    await this.apiCall(attack.method, attack.path, attack.body as Record<string, unknown> | undefined);
    this.log('warn', 'invalid_api_call', `Triggered ${type} API error`, { type });
  }
}
