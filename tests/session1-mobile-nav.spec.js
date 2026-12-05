import { test, expect } from '@playwright/test';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4021';
const SHOT_DIR = process.env.SHOT_DIR || '';

test.describe('SESSION 1 — All 6 Corrections & Multi-Portal Regression Suite', () => {
  test('1. Mobile (320, 360, 375, 390, 412, 430): Unified Drawer Scroll, Touch Targets, ARIA/Focus/Escape, Readable Bottom Nav Labels', async ({ browser }) => {
    const viewports = [
      { width: 320, height: 680 },
      { width: 360, height: 740 },
      { width: 375, height: 812 },
      { width: 390, height: 844 },
      { width: 412, height: 915 },
      { width: 430, height: 932 },
    ];

    for (const vp of viewports) {
      const ctx = await browser.newContext({ viewport: vp });
      const page = await ctx.newPage();
      const pageErrors = [];
      page.on('pageerror', (e) => pageErrors.push(e.message));

      await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
      await page.getByTestId('demo-enter-user').click();
      await expect(page.locator('nav.mobile-bottom-nav')).toBeVisible({ timeout: 12000 });

      // Zero horizontal overflow
      const overflowPx = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflowPx).toBeLessThanOrEqual(1);

      // Correction 3: Logo & Avatar touch targets >= 38px (and >= 40px at >=375px)
      const logoBox = await page.locator('.topbar .mobile-header-logo').boundingBox();
      const avatarBox = await page.locator('.top-actions .avatar').boundingBox();
      const expectedMin = vp.width <= 360 ? 38 : 40;
      expect(logoBox.width).toBeGreaterThanOrEqual(expectedMin);
      expect(logoBox.height).toBeGreaterThanOrEqual(expectedMin);
      expect(avatarBox.width).toBeGreaterThanOrEqual(expectedMin);
      expect(avatarBox.height).toBeGreaterThanOrEqual(expectedMin);

      // Correction 5: Bottom nav labels readable (>= 10px at 320px, >= 10.5px at >= 360px) & 5 tabs
      const tabs = page.locator('nav.mobile-bottom-nav .mob-tab-btn');
      await expect(tabs).toHaveCount(5);
      expect((await tabs.locator('.mob-tab-label').allTextContents()).map((s) => s.trim())).toEqual([
        'Home', 'Explore', 'Blend Lab', 'Blendio', 'Creator',
      ]);
      const labelFontPx = await tabs.first().locator('.mob-tab-label').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      expect(labelFontPx).toBeGreaterThanOrEqual(vp.width <= 340 ? 10 : 10.5);

      // Capture mobile home screenshots at 320px and 390px
      if (SHOT_DIR && (vp.width === 320 || vp.width === 390)) {
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${SHOT_DIR}/s1-fix-${vp.width}-home.png`, fullPage: false });
      }

      // Correction 4: ARIA attributes before opening drawer
      const ham = page.getByTestId('hamburger-menu-btn');
      await expect(ham).toHaveAttribute('aria-controls', 'blendsy-nav-drawer');
      await expect(ham).toHaveAttribute('aria-expanded', 'false');

      // Open drawer -> verify ARIA, dialog role, focus moves inside drawer
      await ham.click();
      const sidebar = page.getByTestId('app-sidebar');
      await expect(sidebar).toHaveClass(/open/);
      await expect(sidebar).toHaveAttribute('id', 'blendsy-nav-drawer');
      await expect(sidebar).toHaveAttribute('aria-label', 'Main navigation');
      await expect(sidebar).toHaveAttribute('role', 'dialog');
      await expect(sidebar).toHaveAttribute('aria-modal', 'true');
      await expect(ham).toHaveAttribute('aria-expanded', 'true');

      // Focus moved into drawer (close button)
      await page.waitForTimeout(100);
      const focusInDrawer = await page.evaluate(() => document.querySelector('#blendsy-nav-drawer')?.contains(document.activeElement));
      expect(focusInDrawer).toBe(true);

      // Correction 2: Unified single scrollable drawer container (no inner nav overflow trap) + no duplicate .help-card in D2C
      await expect(sidebar.locator('.help-card')).toHaveCount(0);
      const drawerScrollState = await page.evaluate(() => {
        const sb = document.querySelector('#blendsy-nav-drawer');
        const nav = sb.querySelector('nav');
        sb.scrollTop = sb.scrollHeight;
        return {
          navOverflowY: getComputedStyle(nav).overflowY,
          scrolledTop: sb.scrollTop,
        };
      });
      expect(drawerScrollState.navOverflowY).toBe('visible');
      if (vp.height <= 850) {
        expect(drawerScrollState.scrolledTop).toBeGreaterThan(0);
      }

      if (SHOT_DIR && vp.width === 390) {
        await page.evaluate(() => { document.querySelector('#blendsy-nav-drawer').scrollTop = 0; });
        await page.waitForTimeout(200);
        await page.screenshot({ path: `${SHOT_DIR}/s1-fix-390-drawer.png`, fullPage: false });
      }

      // Correction 4: Escape closes drawer and restores focus to hamburger button
      await page.keyboard.press('Escape');
      await expect(sidebar).not.toHaveClass(/open/);
      await expect(ham).toHaveAttribute('aria-expanded', 'false');
      const focusRestored = await page.evaluate(() => document.activeElement === document.querySelector('[data-testid="hamburger-menu-btn"]'));
      expect(focusRestored).toBe(true);

      expect(pageErrors).toEqual([]);
      await ctx.close();
    }
  });

  test('2. Correction 1 & 6: Tablet (768px) & Desktop (1024px) Breakpoint Alignment, Collapsible Sidebar, No Duplicate Logo, Zero Extra Bottom Padding', async ({ browser }) => {
    for (const vp of [{ width: 768, height: 1024 }, { width: 1024, height: 768 }]) {
      const ctx = await browser.newContext({ viewport: vp });
      const page = await ctx.newPage();
      const pageErrors = [];
      page.on('pageerror', (e) => pageErrors.push(e.message));

      await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
      await page.getByTestId('demo-enter-user').click();
      await expect(page.locator('header.topbar')).toBeVisible({ timeout: 12000 });

      // Correction 6: Zero extra bottom-nav padding on tablet/desktop
      const mainPadBottom = await page.locator('.main-area').evaluate((el) => parseFloat(getComputedStyle(el).paddingBottom || '0'));
      expect(mainPadBottom).toBe(0);

      // Correction 1: At 768px, hamburger collapses/expands docked sidebar (does NOT open overlapping mobile drawer)
      const ham = page.getByTestId('hamburger-menu-btn');
      const sidebar = page.getByTestId('app-sidebar');
      await expect(ham).toHaveAttribute('aria-expanded', 'true');
      await ham.click();
      await expect(sidebar).toHaveClass(/collapsed/);
      await expect(sidebar).not.toHaveClass(/open/);
      await expect(ham).toHaveAttribute('aria-expanded', 'false');
      await ham.click();
      await expect(sidebar).not.toHaveClass(/collapsed/);
      await expect(ham).toHaveAttribute('aria-expanded', 'true');

      if (SHOT_DIR) {
        await page.waitForTimeout(350);
        await page.screenshot({ path: `${SHOT_DIR}/s1-fix-${vp.width}-view.png`, fullPage: false });
      }

      expect(pageErrors).toEqual([]);
      await ctx.close();
    }
  });

  test('3. Multi-Portal Regression Check: D2C, B2B, Creator, and Admin all remain intact', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));

    // D2C + B2B switch
    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('demo-enter-user').click();
    await expect(page.locator('nav.mobile-bottom-nav')).toBeVisible({ timeout: 12000 });
    await page.getByTestId('hamburger-menu-btn').click();
    await page.getByTestId('app-sidebar').getByRole('button', { name: /^B2B$/i }).click();
    // B2B keeps its own 5-tab bar (Catalogue, Orders, Bulk, Inventory, Support)
    const b2bLabels = (await page.locator('nav.mobile-bottom-nav .mob-tab-label').allTextContents()).map((s) => s.trim());
    expect(b2bLabels).toEqual(['Catalogue', 'Orders', 'Bulk', 'Inventory', 'Support']);
    // B2B drawer retains its help-card
    await page.getByTestId('hamburger-menu-btn').click();
    await expect(page.getByTestId('app-sidebar').locator('.help-card')).toHaveCount(1);
    await page.keyboard.press('Escape');

    // Creator portal
    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    // Clear session via logout endpoint
    await ctx.request.post(`${BASE}/api/auth/logout`);
    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('demo-enter-creator').click();
    await page.waitForURL('**/creator', { timeout: 12000 });
    await expect(page.locator('main.main-area')).toContainText(/Creator/i);

    // Admin portal
    await ctx.request.post(`${BASE}/api/auth/logout`);
    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('demo-enter-admin').click();
    await page.waitForURL('**/admin/dashboard', { timeout: 12000 });
    await expect(page.locator('.admin-shell')).toBeVisible();

    expect(pageErrors).toEqual([]);
    await ctx.close();
  });
});
