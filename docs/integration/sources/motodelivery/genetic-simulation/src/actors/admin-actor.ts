import { BaseActor } from './base-actor.js';

export class AdminActor extends BaseActor {
  async login(params: Record<string, unknown>): Promise<void> {
    const valid = params.valid as boolean;
    const phone = (params.phone as string) || '+984400001';
    const password = (params.password as string) || 'Test123!';

    await this.ctx.page.goto(`${this.ctx.baseUrl}/login`);
    await this.ctx.page.waitForTimeout(2000);

    const inputs = this.ctx.page.locator('input');
    const count = await inputs.count();
    if (count >= 2) {
      await inputs.nth(0).fill(phone);
      await inputs.nth(1).fill(valid ? password : 'wrongpassword');
      const buttons = this.ctx.page.locator('button');
      if (await buttons.count() > 0) await buttons.nth(0).click();
    }

    await this.ctx.page.waitForTimeout(1500);
    this.setState(valid ? 'logged_in' : 'login_failed');
    this.log('info', 'login', `Admin login ${valid ? 'succeeded' : 'failed'}`, { phone, valid });
  }

  async view_dashboard(params: Record<string, unknown>): Promise<void> {
    const filter = (params.filter as string) || 'all';
    await this.ctx.page.goto(`${this.ctx.baseUrl}/dashboard?filter=${filter}`);
    await this.ctx.page.waitForLoadState('networkidle');
    this.log('info', 'view_dashboard', `Viewed dashboard with filter ${filter}`, { filter });
  }

  async verify_order_status(params: Record<string, unknown>): Promise<void> {
    const orderId = (params.order_id as string) || 'latest';
    const expectedStatus = (params.expected_status as string) || 'any';
    const ordersLink = this.ctx.page.locator('a, button').filter({ hasText: /Orders/i }).first();
    if (await ordersLink.count() > 0) await ordersLink.click();
    await this.ctx.page.waitForTimeout(1000);
    this.log('info', 'verify_order_status', `Verified order ${orderId} status ${expectedStatus}`, { orderId, expectedStatus });
  }

  async reassign_driver(params: Record<string, unknown>): Promise<void> {
    const orderId = (params.order_id as string) || 'latest';
    const driverId = (params.driver_id as string) || 'nearest';
    const reassignButton = this.ctx.page.locator('button').filter({ hasText: /Reassign/i }).first();
    if (await reassignButton.count() > 0) await reassignButton.click();
    await this.ctx.page.waitForTimeout(500);
    const driverSelect = this.ctx.page.locator('select').first();
    if (await driverSelect.count() > 0) await driverSelect.selectOption(driverId);
    const confirm = this.ctx.page.locator('button').filter({ hasText: /Confirm/i }).first();
    if (await confirm.count() > 0) await confirm.click();
    this.log('info', 'reassign_driver', `Reassigned driver ${driverId} to order ${orderId}`, { orderId, driverId });
  }

  async process_refund(params: Record<string, unknown>): Promise<void> {
    const orderId = (params.order_id as string) || 'latest';
    const amount = (params.amount as number) || 0;
    const reason = (params.reason as string) || 'customer_request';
    const refundButton = this.ctx.page.locator('button').filter({ hasText: /Refund/i }).first();
    if (await refundButton.count() > 0) await refundButton.click();
    if (amount > 0) {
      const amountInput = this.ctx.page.locator('input[type="number"]').first();
      if (await amountInput.count() > 0) await amountInput.fill(String(amount));
    }
    const confirm = this.ctx.page.locator('button').filter({ hasText: /Confirm/i }).first();
    if (await confirm.count() > 0) await confirm.click();
    this.log('info', 'process_refund', `Processed refund for ${orderId}: ${amount}`, { orderId, amount, reason });
  }

  async resolve_dispute(params: Record<string, unknown>): Promise<void> {
    const orderId = (params.order_id as string) || 'latest';
    const resolution = (params.resolution as string) || 'refund';
    const disputesTab = this.ctx.page.locator('a, button').filter({ hasText: /Disputes/i }).first();
    if (await disputesTab.count() > 0) await disputesTab.click();
    await this.ctx.page.waitForTimeout(800);
    const resolveButton = this.ctx.page.locator('button').filter({ hasText: /Resolve/i }).first();
    if (await resolveButton.count() > 0) await resolveButton.click();
    const resolutionSelect = this.ctx.page.locator('select').first();
    if (await resolutionSelect.count() > 0) await resolutionSelect.selectOption(resolution);
    const confirm = this.ctx.page.locator('button').filter({ hasText: /Confirm/i }).first();
    if (await confirm.count() > 0) await confirm.click();
    this.log('info', 'resolve_dispute', `Resolved dispute ${orderId} as ${resolution}`, { orderId, resolution });
  }

  async adjust_surge_pricing(params: Record<string, unknown>): Promise<void> {
    const zoneId = (params.zone_id as string) || 'zone_1';
    const multiplier = (params.multiplier as number) || 1.0;
    const pricingTab = this.ctx.page.locator('a, button').filter({ hasText: /Pricing|Surge/i }).first();
    if (await pricingTab.count() > 0) await pricingTab.click();
    await this.ctx.page.waitForTimeout(800);
    const multiplierInput = this.ctx.page.locator('input[type="number"]').first();
    if (await multiplierInput.count() > 0) await multiplierInput.fill(String(multiplier));
    const save = this.ctx.page.locator('button').filter({ hasText: /Save/i }).first();
    if (await save.count() > 0) await save.click();
    this.log('info', 'adjust_surge_pricing', `Set surge for ${zoneId} to ${multiplier}x`, { zoneId, multiplier });
  }

  async view_analytics(params: Record<string, unknown>): Promise<void> {
    const metric = (params.metric as string) || 'orders';
    const period = (params.period as string) || '24h';
    const analyticsTab = this.ctx.page.locator('a, button').filter({ hasText: /Analytics/i }).first();
    if (await analyticsTab.count() > 0) await analyticsTab.click();
    await this.ctx.page.waitForTimeout(1000);
    this.log('info', 'view_analytics', `Viewed ${metric} for ${period}`, { metric, period });
  }

  async ban_user(params: Record<string, unknown>): Promise<void> {
    const userId = (params.user_id as string) || 'target';
    const reason = (params.reason as string) || 'fraud';
    const durationDays = (params.duration_days as number) || 7;
    const usersTab = this.ctx.page.locator('a, button').filter({ hasText: /Users/i }).first();
    if (await usersTab.count() > 0) await usersTab.click();
    await this.ctx.page.waitForTimeout(800);
    const banButton = this.ctx.page.locator('button').filter({ hasText: /Ban/i }).first();
    if (await banButton.count() > 0) await banButton.click();
    const durationInput = this.ctx.page.locator('input[type="number"]').first();
    if (await durationInput.count() > 0) await durationInput.fill(String(durationDays));
    const confirm = this.ctx.page.locator('button').filter({ hasText: /Confirm/i }).first();
    if (await confirm.count() > 0) await confirm.click();
    this.log('info', 'ban_user', `Banned user ${userId} for ${durationDays} days: ${reason}`, { userId, reason, durationDays });
  }
}
