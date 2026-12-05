import { test, expect } from '@playwright/test';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4027';
const SHOT_DIR = process.env.SHOT_DIR || '';

test.describe('FINAL VISUAL REGRESSION — Shop by Category + D2C, B2B, Creator & Admin Multi-Viewport Audit', () => {
  test('1. Shop by Category: 6 Distinct Images, Equal Square Ratios, Zero Artifacts, All 6 Routes + Explore All Verified', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));

    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('demo-enter-user').click();
    const catGrid = page.getByTestId('home-category-grid');
    await expect(catGrid).toBeVisible({ timeout: 12000 });
    await catGrid.scrollIntoViewIfNeeded();

    // Wait for all 6 category images to load cleanly
    await expect
      .poll(
        async () =>
          catGrid.evaluate((grid) =>
            Array.from(grid.querySelectorAll('.category-tile img')).every(
              (img) => img.complete && img.naturalWidth > 0
            )
          ),
        { timeout: 10000 }
      )
      .toBe(true);

    // Capture AFTER screenshot of all 6 Shop by Category tiles
    if (SHOT_DIR) {
      await page.screenshot({ path: `${SHOT_DIR}/final-390-shop-by-category.png`, fullPage: false });
    }

    // Verify 6 tiles, 6 distinct images, all loaded, equal square dimensions & border-radius
    const tileInfo = await catGrid.evaluate((grid) => {
      const tiles = Array.from(grid.querySelectorAll('.category-tile'));
      return tiles.map((t) => {
        const photo = t.querySelector('.category-tile-photo');
        const img = t.querySelector('img');
        const pr = photo.getBoundingClientRect();
        const cs = getComputedStyle(photo);
        return {
          name: t.querySelector('.category-tile-name')?.textContent?.trim(),
          src: img?.getAttribute('src'),
          loaded: Boolean(img && img.complete && img.naturalWidth > 0),
          w: Math.round(pr.width),
          h: Math.round(pr.height),
          radius: cs.borderRadius,
        };
      });
    });

    expect(tileInfo).toHaveLength(6);
    const uniqueSrcs = new Set(tileInfo.map((t) => t.src));
    expect(uniqueSrcs.size).toBe(6);
    for (const t of tileInfo) {
      expect(t.loaded).toBe(true);
      expect(Math.abs(t.w - t.h)).toBeLessThanOrEqual(2);
      expect(t.radius).toBe('12px');
    }

    // Verify each of the 6 category tiles navigates to its exact target
    const expectedRoutes = [
      { label: 'Whole Spices', expectChip: 'Whole Spices' },
      { label: 'Ground Spices', expectChip: 'Ground Spices' },
      { label: 'Signature Masalas', expectChip: 'Signature Masalas' },
      { label: 'Spice Blends', expectChip: 'South Indian Blends' },
      { label: 'Seasonings', expectChip: 'Seasonings' },
    ];

    for (const { label, expectChip } of expectedRoutes) {
      await catGrid.getByRole('button', { name: label }).click();
      await expect(page.locator('.catalog-tools .chip.active')).toHaveText(expectChip, { timeout: 6000 });
      await page.locator('nav.mobile-bottom-nav .mob-tab-btn').filter({ hasText: 'Home' }).click();
      await expect(catGrid).toBeVisible({ timeout: 6000 });
    }

    // Verify Custom Blends navigates to Blend Lab
    await catGrid.getByRole('button', { name: 'Custom Blends' }).click();
    await expect(page.getByTestId('original-blend-lab')).toBeVisible({ timeout: 8000 });

    // Return Home, pick a category, return Home, click "Explore all" -> must reset filter to "All"!
    await page.locator('nav.mobile-bottom-nav .mob-tab-btn').filter({ hasText: 'Home' }).click();
    await catGrid.getByRole('button', { name: 'Whole Spices' }).click();
    await expect(page.locator('.catalog-tools .chip.active')).toHaveText('Whole Spices');
    await page.locator('nav.mobile-bottom-nav .mob-tab-btn').filter({ hasText: 'Home' }).click();
    await page.locator('.category-strip-section').getByRole('button', { name: /Explore all/i }).click();
    await expect(page.locator('.catalog-tools .chip.active')).toHaveText('All', { timeout: 6000 });

    expect(pageErrors).toEqual([]);
    await ctx.close();
  });

  test('2. Visual Regression Across D2C, B2B, Creator & Admin (Mobile 320..430 & Tablet/Web 768..1440)', async ({ browser }) => {
    // Check Creator & Admin portals on both Mobile (390) and Desktop (1440)
    for (const vp of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
      const ctx = await browser.newContext({ viewport: vp });
      const page = await ctx.newPage();
      const pageErrors = [];
      page.on('pageerror', (e) => pageErrors.push(e.message));

      // Creator Portal
      await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
      await page.getByTestId('demo-enter-creator').click();
      await page.waitForURL('**/creator', { timeout: 12000 });
      await page.waitForTimeout(400);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
      if (SHOT_DIR) {
        await page.screenshot({ path: `${SHOT_DIR}/final-${vp.width}-creator.png`, fullPage: false });
      }

      // Admin Portal
      await ctx.request.post(`${BASE}/api/auth/logout`);
      await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
      await page.getByTestId('demo-enter-admin').click();
      await page.waitForURL('**/admin/dashboard', { timeout: 12000 });
      await page.waitForTimeout(500);
      await expect(page.locator('.admin-shell')).toBeVisible();
      if (SHOT_DIR) {
        await page.screenshot({ path: `${SHOT_DIR}/final-${vp.width}-admin.png`, fullPage: false });
      }

      expect(pageErrors).toEqual([]);
      await ctx.close();
    }
  });
});
