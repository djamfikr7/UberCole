// Locator helper methods are inherited from BaseActor
import { BaseActor } from './base-actor.js';

export class CustomerActor extends BaseActor {
  async login(params: Record<string, unknown>): Promise<void> {
    const valid = params.valid as boolean;
    const phone = (params.phone as string) || '+255700000001';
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
      // Flutter CanvasKit fallback: use direct API login
      const apiResult = await this.flutterLogin(phone, valid ? password : 'wrongpassword');
      if (apiResult && valid) {
        await this.ctx.page.goto(`${this.ctx.baseUrl}`);
        await this.ctx.page.waitForTimeout(2000);
      }
    }

    await this.ctx.page.waitForTimeout(1500);
    this.setState(valid ? 'logged_in' : 'login_failed');
    this.log('info', 'login', `Customer login ${valid ? 'succeeded' : 'failed'}`, { phone, valid });
  }

  async search_restaurant(params: Record<string, unknown>): Promise<void> {
    const query = (params.query as string) || 'noodle';
    const searchInput = this.ctx.page.getByPlaceholder('Search') || this.ctx.page.locator('input').first();
    if (await searchInput.count() === 0) {
      await this.apiCall('GET', `/api/v1/restaurants?q=${encodeURIComponent(query)}`);
      this.log('info', 'search_restaurant', `Searched via API for "${query}"`, { query });
      return;
    }
    await this.safeFill(searchInput, query);
    await this.ctx.page.keyboard.press('Enter');
    await this.ctx.page.waitForTimeout(1500);
    this.log('info', 'search_restaurant', `Searched for "${query}"`, { query });
  }

  async browse_menu(params: Record<string, unknown>): Promise<void> {
    const scrollCount = (params.scroll_count as number) || 2;
    const menuItems = this.ctx.page.locator('.menu-item, [data-testid="menu-item"], .food-card').first();
    if (await menuItems.count() === 0) {
      await this.apiCall('GET', '/api/v1/menu?restaurant_id=any');
      this.log('info', 'browse_menu', `Browsed menu via API`, { scrollCount });
      return;
    }
    for (let i = 0; i < scrollCount; i++) {
      await this.ctx.page.evaluate(() => { window.scrollBy(0, 400); });
      await this.ctx.page.waitForTimeout(300);
    }
    this.log('info', 'browse_menu', `Scrolled ${scrollCount} times`, { scrollCount });
  }

  async add_to_cart(params: Record<string, unknown>): Promise<void> {
    const random = (params.random as boolean) || false;
    const quantity = (params.quantity as number) || 1;
    const itemIndex = (params.item_index as number) || 0;

    const addButtons = this.ctx.page.locator('button').filter({ hasText: /Add|\+/ });
    const count = await addButtons.count();
    if (count === 0) {
      await this.apiCall('POST', '/api/v1/cart/items', { menu_item_id: 'any', quantity });
      this.setState('has_cart_items');
      this.log('info', 'add_to_cart', `Added ${quantity} via API`, { quantity });
      return;
    }
    const targetIndex = random ? Math.floor(Math.random() * count) : Math.min(itemIndex, count - 1);
    for (let i = 0; i < quantity; i++) {
      await addButtons.nth(targetIndex).click();
      await this.ctx.page.waitForTimeout(300);
    }
    this.setState('has_cart_items');
    this.log('info', 'add_to_cart', `Added ${quantity} of item ${targetIndex}`, { targetIndex, quantity });
  }

  async remove_from_cart(params: Record<string, unknown>): Promise<void> {
    const itemIndex = (params.item_index as number) || 0;
    const removeButtons = this.ctx.page.locator('button').filter({ hasText: /Remove|-/ });
    if (await removeButtons.count() <= itemIndex) {
      await this.apiCall('DELETE', `/api/v1/cart/items/${itemIndex}`);
      this.log('info', 'remove_from_cart', `Removed item ${itemIndex} via API`, { itemIndex });
      return;
    }
    await removeButtons.nth(itemIndex).click();
    await this.ctx.page.waitForTimeout(500);
    this.log('info', 'remove_from_cart', `Removed item ${itemIndex}`, { itemIndex });
  }

  async apply_coupon(params: Record<string, unknown>): Promise<void> {
    const code = (params.code as string) || 'WELCOME10';
    const couponInput = this.ctx.page.getByPlaceholder('Coupon') || this.ctx.page.locator('input').last();
    if (await couponInput.count() === 0) {
      await this.apiCall('POST', '/api/v1/cart/coupon', { code });
      this.log('info', 'apply_coupon', `Applied coupon ${code} via API`, { code });
      return;
    }
    await this.safeFill(couponInput, code);
    const applyButton = this.ctx.page.locator('button').filter({ hasText: /Apply/i }).first();
    if (await applyButton.count() > 0) await applyButton.click();
    await this.ctx.page.waitForTimeout(800);
    this.log('info', 'apply_coupon', `Applied coupon ${code}`, { code });
  }

  async select_address(params: Record<string, unknown>): Promise<void> {
    const type = (params.type as string) || 'saved';
    const addressText = (params.address_text as string) || 'Algiers Center';
    if (type === 'saved') {
      const savedAddresses = this.ctx.page.locator('[data-testid="saved-address"], .address-item');
      if (await savedAddresses.count() === 0) {
        await this.apiCall('POST', '/api/v1/addresses/select', { type, address_text: addressText });
        this.log('info', 'select_address', `Selected ${type} address via API`, { type, addressText });
        return;
      }
      await savedAddresses.first().click();
    } else {
      const addressInput = this.ctx.page.getByPlaceholder('Address') || this.ctx.page.locator('textarea, input').last();
      if (await addressInput.count() === 0) {
        await this.apiCall('POST', '/api/v1/addresses/select', { type, address_text: addressText });
        this.log('info', 'select_address', `Selected ${type} address via API`, { type, addressText });
        return;
      }
      await this.safeFill(addressInput, addressText);
    }
    await this.ctx.page.waitForTimeout(800);
    this.log('info', 'select_address', `Selected ${type} address`, { type, addressText });
  }

  async place_order(params: Record<string, unknown>): Promise<void> {
    const paymentMethod = (params.payment_method as string) || 'card';
    const placeButton = this.ctx.page.locator('button').filter({ hasText: /Place Order|Checkout|Confirm/i }).first();
    if (await placeButton.count() === 0) {
      await this.apiCall('POST', '/api/v1/orders', { payment_method: paymentMethod, items: [{ menu_item_id: 'seed-1', quantity: 1 }] });
      this.log('info', 'place_order', `Order placed via API (${paymentMethod})`, { paymentMethod });
      this.setState('order_placed');
      return;
    }
    await placeButton.click();
    await this.ctx.page.waitForTimeout(2000);
    this.setState('order_placed');
    this.log('info', 'place_order', `Order placed with ${paymentMethod}`, { paymentMethod });
  }

  async track_order(_params: Record<string, unknown>): Promise<void> {
    const trackButton = this.ctx.page.locator('button').filter({ hasText: /Track/i }).first();
    if (await trackButton.count() === 0) {
      await this.apiCall('GET', '/api/v1/orders/track');
      this.log('info', 'track_order', 'Tracking order via API');
      return;
    }
    await trackButton.click();
    await this.ctx.page.waitForTimeout(1500);
    this.log('info', 'track_order', 'Tracking order');
  }

  async cancel_order(params: Record<string, unknown>): Promise<void> {
    const reason = (params.reason as string) || 'changed_mind';
    const cancelButton = this.ctx.page.locator('button').filter({ hasText: /Cancel/i }).first();
    if (await cancelButton.count() === 0) {
      await this.apiCall('PUT', '/api/v1/orders/cancel', { reason });
      this.setState('order_cancelled');
      this.log('info', 'cancel_order', `Cancelled order via API: ${reason}`, { reason });
      return;
    }
    await cancelButton.click();
    await this.ctx.page.waitForTimeout(500);
    const confirmButton = this.ctx.page.locator('button').filter({ hasText: /Yes|Confirm/i }).first();
    if (await confirmButton.count() > 0) await confirmButton.click();
    this.setState('order_cancelled');
    this.log('info', 'cancel_order', `Cancelled order: ${reason}`, { reason });
  }

  async rate_driver(params: Record<string, unknown>): Promise<void> {
    const rating = (params.rating as number) || 5;
    const text = (params.text as string) || 'Great service!';
    const stars = this.ctx.page.locator('[data-testid="star"], .star, button').filter({ hasText: /★/ });
    if (await stars.count() < rating) {
      await this.apiCall('POST', '/api/v1/orders/rate', { rating, text });
      this.log('info', 'rate_driver', `Rated driver ${rating} stars via API`, { rating, text });
      return;
    }
    await stars.nth(rating - 1).click();
    const commentBox = this.ctx.page.locator('textarea').first();
    if (await commentBox.count() > 0) await commentBox.fill(text);
    const submit = this.ctx.page.locator('button').filter({ hasText: /Submit/i }).first();
    if (await submit.count() > 0) await submit.click();
    await this.ctx.page.waitForTimeout(800);
    this.log('info', 'rate_driver', `Rated driver ${rating} stars`, { rating, text });
  }

  async report_issue(params: Record<string, unknown>): Promise<void> {
    const issueType = (params.issue_type as string) || 'wrong_item';
    const description = (params.description as string) || 'Received wrong item';
    const reportButton = this.ctx.page.locator('button').filter({ hasText: /Report/i }).first();
    if (await reportButton.count() === 0) {
      await this.apiCall('POST', '/api/v1/customers/reports', { issue_type: issueType, description });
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

  async retry_payment(params: Record<string, unknown>): Promise<void> {
    const paymentMethod = (params.payment_method as string) || 'card';
    const retryButton = this.ctx.page.locator('button').filter({ hasText: /Retry|Pay Now/i }).first();
    if (await retryButton.count() === 0) {
      await this.apiCall('POST', '/api/v1/orders/retry-payment', { payment_method: paymentMethod });
      this.log('info', 'retry_payment', `Retried payment via API with ${paymentMethod}`, { paymentMethod });
      return;
    }
    await retryButton.click();
    await this.ctx.page.waitForTimeout(2000);
    this.log('info', 'retry_payment', `Retried payment with ${paymentMethod}`, { paymentMethod });
  }

  async invalid_api_call(params: Record<string, unknown>): Promise<void> {
    const type = (params.type as string) || 'random';

    const attackMap: Record<string, { method: string; path: string; body?: unknown }> = {
      bad_auth: { method: 'POST', path: '/api/v1/auth/login', body: { phone: '000000000000', password: 'garbage' } },
      missing_field: { method: 'POST', path: '/api/v1/orders', body: {} },
      wrong_method: { method: 'DELETE', path: '/api/v1/orders/active' },
      random: { method: 'POST', path: '/api/v1/orders', body: { invalid_field: 'xxx' } },
    };
    const attack = attackMap[type] || attackMap.random!;
    await this.apiCall(attack.method, attack.path, attack.body as Record<string, unknown> | undefined);
    this.log('warn', 'invalid_api_call', `Triggered ${type} API error`, { type });
  }
}
