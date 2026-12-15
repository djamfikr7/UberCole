import { BaseActor } from './base-actor.js';

export class MerchantActor extends BaseActor {
  async login(params: Record<string, unknown>): Promise<void> {
    const valid = params.valid as boolean;
    const phoneOrEmail = (params.email as string) || (params.phone as string) || '+255700000003';
    const password = (params.password as string) || 'Test123!';

    await this.ctx.page.goto(`${this.ctx.baseUrl}/login`);
    await this.ctx.page.waitForTimeout(2000);

    const inputs = this.ctx.page.locator('input');
    const inputCount = await inputs.count();
    if (inputCount >= 2) {
      await inputs.nth(0).fill(phoneOrEmail);
      await inputs.nth(1).fill(valid ? password : 'wrongpassword');
      const buttons = this.ctx.page.locator('button');
      if (await buttons.count() > 0) await buttons.nth(0).click();
    } else {
      const apiResult = await this.flutterLogin(phoneOrEmail, valid ? password : 'wrongpassword');
      if (apiResult && valid) {
        await this.ctx.page.goto(`${this.ctx.baseUrl}`);
        await this.ctx.page.waitForTimeout(2000);
      }
    }

    await this.ctx.page.waitForTimeout(1500);
    this.setState(valid ? 'logged_in' : 'login_failed');
    this.log('info', 'login', `Merchant login ${valid ? 'succeeded' : 'failed'}`, { phone: phoneOrEmail, valid });
  }

  async accept_order(params: Record<string, unknown>): Promise<void> {
    const delayMs = (params.delay_ms as number) || 3000;
    await this.ctx.page.waitForTimeout(delayMs);
    const acceptButton = this.ctx.page.locator('button').filter({ hasText: /Accept/i }).first();
    if (await acceptButton.count() === 0) {
      await this.apiCall('PUT', '/api/v1/merchants/orders/accept', { order_id: params.order_id || 'seed-order-1' });
      this.setState('order_accepted');
      this.log('info', 'accept_order', 'Accepted order via API', { delayMs });
      return;
    }
    await acceptButton.click();
    await this.ctx.page.waitForTimeout(1000);
    this.setState('order_accepted');
    this.log('info', 'accept_order', 'Accepted order', { delayMs });
  }

  async reject_order(params: Record<string, unknown>): Promise<void> {
    const reason = (params.reason as string) || 'out_of_stock';
    const rejectButton = this.ctx.page.locator('button').filter({ hasText: /Reject|Decline/i }).first();
    if (await rejectButton.count() === 0) {
      await this.apiCall('PUT', '/api/v1/merchants/orders/reject', { reason });
      this.setState('order_rejected');
      this.log('info', 'reject_order', `Rejected order via API: ${reason}`, { reason });
      return;
    }
    await rejectButton.click();
    await this.ctx.page.waitForTimeout(800);
    this.setState('order_rejected');
    this.log('info', 'reject_order', `Rejected order: ${reason}`, { reason });
  }

  async mark_preparing(params: Record<string, unknown>): Promise<void> {
    const delayMs = (params.delay_ms as number) || 5000;
    await this.ctx.page.waitForTimeout(delayMs);
    const prepButton = this.ctx.page.locator('button').filter({ hasText: /Preparing|Start/i }).first();
    if (await prepButton.count() === 0) {
      await this.apiCall('PUT', '/api/v1/merchants/orders/preparing', { delay_ms: delayMs });
      this.setState('preparing');
      this.log('info', 'mark_preparing', 'Marked preparing via API', { delayMs });
      return;
    }
    await prepButton.click();
    await this.ctx.page.waitForTimeout(800);
    this.setState('preparing');
    this.log('info', 'mark_preparing', 'Marked preparing', { delayMs });
  }

  async mark_ready(params: Record<string, unknown>): Promise<void> {
    const delayMs = (params.delay_ms as number) || 2000;
    await this.ctx.page.waitForTimeout(delayMs);
    const readyButton = this.ctx.page.locator('button').filter({ hasText: /Ready|Done/i }).first();
    if (await readyButton.count() === 0) {
      await this.apiCall('PUT', '/api/v1/merchants/orders/ready', { delay_ms: delayMs });
      this.setState('ready');
      this.log('info', 'mark_ready', 'Marked ready via API', { delayMs });
      return;
    }
    await readyButton.click();
    await this.ctx.page.waitForTimeout(800);
    this.setState('ready');
    this.log('info', 'mark_ready', 'Marked ready', { delayMs });
  }

  async delay_preparation(params: Record<string, unknown>): Promise<void> {
    const additionalMinutes = (params.additional_minutes as number) || 10;
    const delayButton = this.ctx.page.locator('button').filter({ hasText: /Delay/i }).first();
    if (await delayButton.count() === 0) {
      await this.apiCall('PUT', '/api/v1/merchants/orders/delay', { additional_minutes: additionalMinutes });
      this.log('info', 'delay_preparation', `Delayed via API by ${additionalMinutes} minutes`, { additionalMinutes });
      return;
    }
    await delayButton.click();
    const input = this.ctx.page.locator('input[type="number"]').first();
    if (await input.count() > 0) await input.fill(String(additionalMinutes));
    const confirm = this.ctx.page.locator('button').filter({ hasText: /Confirm/i }).first();
    if (await confirm.count() > 0) await confirm.click();
    this.log('info', 'delay_preparation', `Delayed by ${additionalMinutes} minutes`, { additionalMinutes });
  }

  async update_menu_item(params: Record<string, unknown>): Promise<void> {
    const itemId = (params.item_id as string) || 'item_1';
    const field = (params.field as string) || 'price';
    const value = (params.value as string) || '500';
    const menuTab = this.ctx.page.locator('button, a').filter({ hasText: /Menu/i }).first();
    if (await menuTab.count() === 0) {
      await this.apiCall('PUT', `/api/v1/merchants/menu/items/${itemId}`, { field, value });
      this.log('info', 'update_menu_item', `Updated ${itemId} ${field} to ${value} via API`, { itemId, field, value });
      return;
    }
    await menuTab.click();
    await this.ctx.page.waitForTimeout(800);
    const item = this.ctx.page.locator(`[data-testid="${itemId}"], .menu-item`).first();
    if (await item.count() > 0) {
      const editButton = item.locator('button').filter({ hasText: /Edit/i }).first();
      if (await editButton.count() > 0) await editButton.click();
      const fieldInput = this.ctx.page.locator(`input[name="${field}"]`).first() || this.ctx.page.locator('input').last();
      await fieldInput.fill(value);
      const save = this.ctx.page.locator('button').filter({ hasText: /Save/i }).first();
      if (await save.count() > 0) await save.click();
    } else {
      await this.apiCall('PUT', `/api/v1/merchants/menu/items/${itemId}`, { field, value });
      this.log('info', 'update_menu_item', `Updated ${itemId} ${field} to ${value} via API`, { itemId, field, value });
      return;
    }
    this.log('info', 'update_menu_item', `Updated ${itemId} ${field} to ${value}`, { itemId, field, value });
  }

  async partial_fulfillment(params: Record<string, unknown>): Promise<void> {
    const unavailableItems = (params.unavailable_items as string[]) || [];
    const reason = (params.reason as string) || 'out_of_stock';
    const partialButton = this.ctx.page.locator('button').filter({ hasText: /Partial/i }).first();
    if (await partialButton.count() === 0) {
      await this.apiCall('PUT', '/api/v1/merchants/orders/partial', { unavailable_items: unavailableItems, reason });
      this.log('info', 'partial_fulfillment', `Partial fulfillment via API: ${unavailableItems.join(', ')}`, { unavailableItems, reason });
      return;
    }
    await partialButton.click();
    for (const item of unavailableItems) {
      const checkbox = this.ctx.page.locator(`input[type="checkbox"][value="${item}"]`).first();
      if (await checkbox.count() > 0) await checkbox.check();
    }
    const confirm = this.ctx.page.locator('button').filter({ hasText: /Confirm/i }).first();
    if (await confirm.count() > 0) await confirm.click();
    this.log('info', 'partial_fulfillment', `Partial fulfillment: ${unavailableItems.join(', ')}`, { unavailableItems, reason });
  }

  async invalid_api_call(params: Record<string, unknown>): Promise<void> {
    const type = (params.type as string) || 'random';

    const attackMap: Record<string, { method: string; path: string; body?: unknown }> = {
      bad_auth: { method: 'POST', path: '/api/v1/auth/login', body: { phone: '000000000000', password: 'garbage' } },
      missing_field: { method: 'POST', path: '/api/v1/merchants/orders/accept', body: {} },
      wrong_method: { method: 'DELETE', path: '/api/v1/merchants/orders/active' },
      random: { method: 'PUT', path: '/api/v1/merchants/orders/ready', body: {} },
    };
    const attack = attackMap[type] || attackMap.random!;
    await this.apiCall(attack.method, attack.path, attack.body as Record<string, unknown> | undefined);
    this.log('warn', 'invalid_api_call', `Triggered ${type} API error`, { type });
  }
}
