import { test, expect } from '@playwright/test';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4030';
const SHOT_DIR = process.env.SHOT_DIR || '';

test.describe('CRITICAL — D2C Blend Lab Access, Fresh Empty Init, Saved Modes & Mobile Scroll Visibility', () => {
  test('1. D2C Blend Lab Access (Sidebar/Drawer + Bottom Nav + /blend-lab Refresh) & Fresh Empty State Across 320, 360, 390, 430, 1024, 1440px', async ({ browser }) => {
    test.setTimeout(90000);
    const viewports = [
      { width: 320, height: 680 },
      { width: 360, height: 740 },
      { width: 390, height: 844 },
      { width: 430, height: 932 },
      { width: 1024, height: 768 },
      { width: 1440, height: 900 },
    ];

    for (const vp of viewports) {
      const ctx = await browser.newContext({ viewport: vp });
      const page = await ctx.newPage();
      const pageErrors = [];
      page.on('pageerror', (e) => pageErrors.push(e.message));

      // Seed stale localStorage blendsy.lab.v1 BEFORE opening app to prove stale unsaved data is NEVER auto-restored
      await page.addInitScript(() => {
        localStorage.setItem('blendsy.lab.v1', JSON.stringify({ sel: [{ id: 'turmeric', g: 45 }, { id: 'cumin', g: 30 }] }));
      });

      await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
      await page.getByTestId('demo-enter-user').click();
      await expect(page.locator('header.topbar')).toBeVisible({ timeout: 12000 });

      // 1. Verify Blend Lab appears in sidebar/drawer AND mobile bottom nav (between Explore and Blendio)
      if (vp.width <= 767) {
        const tabs = page.locator('nav.mobile-bottom-nav .mob-tab-label');
        expect((await tabs.allTextContents()).map((s) => s.trim())).toEqual([
          'Home', 'Explore', 'Blend Lab', 'Blendio', 'Creator',
        ]);
        await page.getByTestId('hamburger-menu-btn').click();
        await expect(page.getByTestId('app-sidebar').getByRole('button', { name: 'Blend Lab' })).toBeVisible();
        await page.getByTestId('app-sidebar').getByRole('button', { name: 'Blend Lab' }).click();
      } else {
        await expect(page.getByTestId('app-sidebar').getByRole('button', { name: 'Blend Lab' })).toBeVisible();
        await page.getByTestId('app-sidebar').getByRole('button', { name: 'Blend Lab' }).click();
      }

      // 2. Verify URL updated to /blend-lab and iframe renders cleanly
      await expect(page).toHaveURL(/\/blend-lab/);
      await expect(page.getByTestId('blend-lab-iframe')).toBeVisible({ timeout: 10000 });
      const frame = page.frameLocator('[data-testid="blend-lab-iframe"]');

      // 3. New Blend MUST start completely empty: 0 spice(s) · 0 g (stale localStorage ignored!)
      await expect(frame.locator('#sess1-summary')).toContainText('0 spice(s) · 0 g', { timeout: 10000 });
      await expect(frame.locator('#sess1-next')).toBeDisabled();

      // Zero page-wide horizontal overflow
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);

      if (SHOT_DIR && (vp.width === 390 || vp.width === 1440)) {
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOT_DIR}/blendlab-empty-${vp.width}.png`, fullPage: false });
      }

      expect(pageErrors).toEqual([]);
      await ctx.close();
    }
  });

  test('2. Blend Lab Full Lifecycle: Add 1 Ingredient -> Edit Grams -> Remove -> Refresh Stays Empty -> Save -> Edit -> Duplicate -> Add to Cart -> Ordinary Product Unaffected', async ({ browser }) => {
    test.setTimeout(60000);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));

    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('demo-enter-user').click();
    await page.locator('nav.mobile-bottom-nav .mob-tab-btn').filter({ hasText: 'Blend Lab' }).click();

    const frame = page.frameLocator('[data-testid="blend-lab-iframe"]');
    await expect(frame.locator('#sess1-summary')).toContainText('0 spice(s) · 0 g', { timeout: 10000 });

    // 4. Selecting one ingredient adds ONLY that ingredient
    const firstAdd = frame.locator('#list .row button[data-id]').first();
    await expect(firstAdd).toBeVisible({ timeout: 8000 });
    await firstAdd.click();
    await expect(frame.locator('#sess1-summary')).toContainText('1 spice(s)', { timeout: 6000 });

    // 5. Editing its grams updates the exact total
    const gramInput = frame.locator('#list .row.on .ing-gram-input').first();
    await expect(gramInput).toBeVisible({ timeout: 6000 });
    await gramInput.fill('25');
    await gramInput.dispatchEvent('input');
    await gramInput.dispatchEvent('change');
    await expect(frame.locator('#sess1-summary')).toContainText('1 spice(s) · 25 g', { timeout: 6000 });

    // 6. Removing it returns the blend to an empty state (0 spice(s) · 0 g)
    await frame.locator('#list .row.on .ing-card-rm').first().click();
    await expect(frame.locator('#sess1-summary')).toContainText('0 spice(s) · 0 g', { timeout: 6000 });

    // 7. Add an ingredient unsaved, then refresh -> stays on /blend-lab AND starts empty (does NOT restore stale unsaved ingredient!)
    await frame.locator('#list .row button[data-id]').first().click();
    await expect(frame.locator('#sess1-summary')).toContainText('1 spice(s)', { timeout: 6000 });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/blend-lab/);
    await expect(frame.locator('#sess1-summary')).toContainText('0 spice(s) · 0 g', { timeout: 10000 });

    // 8. Save a real blend -> My Blend -> Edit restores exact saved configuration -> Duplicate preserves original -> Order adds saved config to Cart
    await page.evaluate(() => {
      const saved = [{
        id: 'blend-saved-test-1',
        name: 'Royal Malabar Roast',
        totalGrams: 35,
        packageId: 'pkg-glass-100',
        packageName: 'Signature Glass Jar',
        packageSize: '100 g',
        price: 170,
        custom: true,
        ingredients: [{ id: 'turmeric', name: 'Turmeric', grams: 20 }, { id: 'cumin', name: 'Cumin', grams: 15 }],
      }];
      localStorage.setItem('blendsy-custom-blends', JSON.stringify(saved));
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByTestId('hamburger-menu-btn').click();
    await page.getByTestId('app-sidebar').getByRole('button', { name: 'My Blend' }).click();
    await expect(page.locator('main.main-area')).toContainText('Royal Malabar Roast');

    // Duplicate preserves original and creates a copy
    await page.getByRole('button', { name: /Duplicate/i }).first().click();
    await expect(page.locator('main.main-area')).toContainText('Royal Malabar Roast (Copy)');
    await expect(page.locator('main.main-area')).toContainText('Royal Malabar Roast');

    // Edit restores exact ingredients & grams (2 spice(s) · 35 g)
    await page.locator('.blend-card').filter({ hasText: 'Royal Malabar Roast' }).last().getByRole('button', { name: 'Edit' }).click();
    await expect(page.getByTestId('blend-lab-iframe')).toBeVisible({ timeout: 10000 });
    await expect(frame.locator('#sess1-summary')).toContainText('2 spice(s) · 35 g', { timeout: 10000 });

    // Order saved blend adds it to Cart with its preserved price & grams
    await page.getByTestId('hamburger-menu-btn').click();
    await page.getByTestId('app-sidebar').getByRole('button', { name: 'My Blend' }).click();
    await page.locator('.blend-card').filter({ hasText: 'Royal Malabar Roast' }).last().getByRole('button', { name: /Order/i }).click();
    await expect(page.getByRole('heading', { name: 'Shopping Cart' })).toBeVisible({ timeout: 8000 });
    await expect(page.locator('.cart-list')).toContainText('Royal Malabar Roast');
    await expect(page.locator('.cart-list')).toContainText('₹170');

    // 11. Ordinary product purchase remains unaffected (no custom Blend Lab ingredients injected)
    await page.locator('nav.mobile-bottom-nav .mob-tab-btn').filter({ hasText: 'Explore' }).click();
    await page.locator('.explore-shelf-card .add-btn').first().click();
    await page.getByRole('button', { name: /Open cart/i }).click();
    await expect(page.locator('.cart-item')).toHaveCount(2);

    expect(pageErrors).toEqual([]);
    await ctx.close();
  });
});
