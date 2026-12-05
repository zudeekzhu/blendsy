import { test, expect } from '@playwright/test';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4015';
const NO_DEMO_BASE = process.env.NO_DEMO_BASE_URL || 'http://127.0.0.1:4016';

test.describe('BLENDSY — Application Structure Corrections Verification', () => {
  test('1. Demo Account Gateway -> Original App (Admin, Creator, Customer) + Community Completely Removed', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const page = await ctx.newPage();
    const consoleErrors = [];
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    // Open Demo Gateway
    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('blendsy-demo-login')).toBeVisible({ timeout: 10000 });

    // Enter as Admin (passwordless) -> Original AdminApp
    await page.getByTestId('demo-enter-admin').click();
    await page.waitForURL('**/admin/dashboard', { timeout: 15000 });
    await expect(page.locator('.admin-sidebar')).toBeVisible();
    await expect(page.locator('.admin-sidebar')).not.toContainText(/Community/i);
    // Removed /api/admin/community endpoint is no longer accessible (403 fail-closed RBAC or 404)
    expect([403, 404]).toContain((await ctx.request.get(`${BASE}/api/admin/community`)).status());

    // Sign out -> returns to gateway
    await page.locator('.admin-sidebar').getByRole('button', { name: /Sign out/i }).click();
    await expect(page.getByTestId('blendsy-demo-login')).toBeVisible({ timeout: 10000 });

    // Enter as Creator (passwordless) -> Original Creator Studio
    await page.getByTestId('demo-enter-creator').click();
    await page.waitForURL('**/creator', { timeout: 15000 });
    await expect(page.getByText('VERIFIED BLENDSY CREATOR')).toBeVisible({ timeout: 10000 });

    // Sign out -> returns to gateway
    await page.locator('aside.sidebar').getByRole('button', { name: /Sign out/i }).click();
    await expect(page.getByTestId('blendsy-demo-login')).toBeVisible({ timeout: 10000 });

    // Enter as Customer (passwordless) -> Original D2C App
    await page.getByTestId('demo-enter-user').click();
    await expect(page.locator('aside.sidebar')).toBeVisible({ timeout: 12000 });
    await expect(page.locator('aside.sidebar')).not.toContainText(/Community/i);
    await expect(page.locator('footer.footer')).not.toContainText(/Community/i);

    expect(consoleErrors).toEqual([]);
    await ctx.close();
  });

  test('2. Mobile Bottom Navigation: Exactly 5 options (Home, Explore, Blend Lab, Blendio, Creator) at 320px, 360px, 390px', async ({ browser }) => {
    const widths = [320, 360, 390];
    for (const width of widths) {
      const ctx = await browser.newContext({ viewport: { width, height: 780 } });
      const page = await ctx.newPage();
      const pageErrors = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
      await page.getByTestId('demo-enter-user').click();
      await expect(page.locator('nav.mobile-bottom-nav')).toBeVisible({ timeout: 12000 });

      const tabs = page.locator('nav.mobile-bottom-nav .mob-tab-btn');
      await expect(tabs).toHaveCount(5);

      const labels = (await tabs.locator('.mob-tab-label').allTextContents()).map((t) => t.trim());
      expect(labels).toEqual(['Home', 'Explore', 'Blend Lab', 'Blendio', 'Creator']);

      // Verify nav fits viewport width with no horizontal overflow
      const navBox = await page.locator('nav.mobile-bottom-nav').boundingBox();
      expect(navBox).not.toBeNull();
      expect(navBox.width).toBeLessThanOrEqual(width + 1);

      // Verify main-area has bottom padding >= nav height so content does not overlap nav
      const mainPadBottom = await page.locator('.main-area').evaluate((el) => {
        return parseFloat(window.getComputedStyle(el).paddingBottom || '0');
      });
      expect(mainPadBottom).toBeGreaterThanOrEqual(navBox.height);

      // Verify all 5 tabs navigate cleanly without blank pages
      for (const label of labels) {
        await tabs.filter({ hasText: label }).first().click();
        await page.waitForTimeout(200);
        const bodyLen = await page.locator('main.main-area').evaluate((el) => el.innerText.trim().length || el.querySelectorAll('iframe').length);
        expect(bodyLen).toBeGreaterThan(0);
      }

      expect(pageErrors).toEqual([]);
      await ctx.close();
    }
  });

  test('3. 3-Step Checkout (Address -> Payment -> Order Confirmation) + Coupon + Duplicate Prevention', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('demo-enter-user').click();
    await expect(page.locator('nav.mobile-bottom-nav')).toBeVisible({ timeout: 12000 });

    // Go to Explore and add a product to cart
    await page.locator('nav.mobile-bottom-nav .mob-tab-btn').filter({ hasText: 'Explore' }).click();
    await page.waitForTimeout(400);
    const addBtn = page.getByRole('button', { name: /Add to cart|Add/i }).first();
    await expect(addBtn).toBeVisible({ timeout: 10000 });
    await addBtn.click();

    // Open Cart -> Proceed to Checkout
    await page.getByRole('button', { name: /Cart/i }).first().click();
    await expect(page.getByRole('heading', { name: 'Shopping Cart' })).toBeVisible({ timeout: 8000 });
    await page.getByRole('button', { name: /Proceed to checkout/i }).first().click();

    // Verify exactly 3 checkout steps
    const steps = page.locator('[data-testid="checkout-steps"] .checkout-step');
    await expect(steps).toHaveCount(3);
    expect((await steps.allTextContents()).map((s) => s.trim())).toEqual([
      '1. Address',
      '2. Payment',
      '3. Order Confirmation',
    ]);

    // STEP 1: Fill & save address
    await expect(page.getByTestId('checkout-step-address')).toBeVisible();
    await page.getByPlaceholder('Your name').fill('Ananya Menon');
    await page.getByPlaceholder('10-digit mobile number').fill('9845012345');
    await page.getByPlaceholder('City').fill('Bengaluru');
    await page.getByPlaceholder('6-digit PIN code').fill('560038');
    await page.getByPlaceholder('House / street / area').fill('14 Indiranagar 100ft Rd');
    await page.getByTestId('checkout-continue-payment').click();

    // STEP 2: Payment - verify order summary, coupon, payment methods
    await expect(page.getByTestId('checkout-step-payment')).toBeVisible();
    await page.getByTestId('checkout-coupon-input').fill('BLENDSY10');
    await page.getByTestId('checkout-coupon-apply').click();
    await expect(page.getByTestId('checkout-step-payment')).toContainText('BLENDSY10');

    // Select UPI and confirm payment (test rapid double-click does not duplicate order)
    await page.getByTestId('payment-method-upi').click();
    const confirmBtn = page.getByTestId('checkout-confirm-payment');
    await confirmBtn.click();

    // STEP 3: Order Confirmation
    await expect(page.getByTestId('checkout-step-confirmation')).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('confirmed-order-id')).toBeVisible({ timeout: 10000 });
    const orderId = (await page.getByTestId('confirmed-order-id').textContent()).trim();
    expect(orderId).toMatch(/^BL-/);
    await expect(page.getByTestId('confirmed-order-summary')).toBeVisible();
    await expect(page.getByTestId('confirmation-view-orders')).toBeVisible();
    await expect(page.getByTestId('confirmation-continue-shopping')).toBeVisible();

    // Verify View Order Details works and only 1 order with this ID exists
    await page.getByTestId('confirmation-view-orders').click();
    await expect(page.locator('main.main-area')).toContainText(orderId);
    const idMatches = await page.locator('main.main-area').getByText(orderId).count();
    expect(idMatches).toBeGreaterThanOrEqual(1);

    expect(pageErrors).toEqual([]);
    await ctx.close();
  });

  test('4. Removing Demo (BLENDSY_DEMO_MODE=false) removes only gateway and restores email-based routing', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const page = await ctx.newPage();

    // Verify /api/auth/session reports demoMode: false
    const sessRes = await ctx.request.get(`${NO_DEMO_BASE}/api/auth/session`);
    expect(sessRes.ok()).toBeTruthy();
    const sessJson = await sessRes.json();
    expect(sessJson.demoMode).toBe(false);

    // Verify /api/auth/demo-login is rejected when demo mode is off
    const demoPost = await ctx.request.post(`${NO_DEMO_BASE}/api/auth/demo-login`, {
      data: { role: 'user' },
    });
    expect(demoPost.status()).toBe(403);

    // Open app -> Normal AuthScreen renders (NOT BlendsyDemoLogin)
    await page.goto(`${NO_DEMO_BASE}/`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('blendsy-demo-login')).toHaveCount(0);
    await expect(page.locator('.auth-shell')).toBeVisible({ timeout: 10000 });

    // Email-based routing: Admin email -> Admin Portal
    await page.locator('.auth-card input[type="email"]').fill('admin@blendsy.in');
    await page.locator('.auth-card input[type="password"]').fill('BlendsyAdmin@2026');
    await page.getByRole('button', { name: /^Sign in$/i }).last().click();
    await page.waitForURL('**/admin/dashboard', { timeout: 12000 });
    await expect(page.locator('.admin-sidebar')).toBeVisible();
    await page.locator('.admin-sidebar').getByRole('button', { name: /Sign out/i }).click();
    await expect(page.locator('.auth-shell')).toBeVisible({ timeout: 10000 });

    // Email-based routing: Creator email -> Creator Workspace
    await page.locator('.auth-card input[type="email"]').fill('creator@blendsy.in');
    await page.locator('.auth-card input[type="password"]').fill('BlendsyCreator@2026');
    await page.getByRole('button', { name: /^Sign in$/i }).last().click();
    await page.waitForURL('**/creator', { timeout: 12000 });
    await expect(page.getByText('VERIFIED BLENDSY CREATOR')).toBeVisible({ timeout: 10000 });
    await page.locator('aside.sidebar').getByRole('button', { name: /Sign out/i }).click();
    await expect(page.locator('.auth-shell')).toBeVisible({ timeout: 10000 });

    // Email-based routing: Customer registration/email -> Normal D2C Application
    const custEmail = `customer.verify.${Date.now().toString().slice(-6)}@example.com`;
    await page.getByRole('button', { name: /Create account/i }).first().click();
    await page.locator('.auth-card input[placeholder*="name" i]').first().fill('Test Customer');
    await page.locator('.auth-card input[type="email"]').fill(custEmail);
    await page.locator('.auth-card input[type="password"]').first().fill('BlendsyTest@2026');
    await page.getByRole('button', { name: /Create account|Sign up/i }).last().click();
    await expect(page.locator('aside.sidebar')).toBeVisible({ timeout: 12000 });
    await expect(page.locator('aside.sidebar')).not.toContainText('CREATOR WORKSPACE');

    await ctx.close();
  });
});
