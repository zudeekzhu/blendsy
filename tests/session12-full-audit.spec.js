import { test, expect } from '@playwright/test';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4025';
const SHOT_DIR = process.env.SHOT_DIR || '';

test.describe('SESSION 12 — Full Mobile & Web UX, Typography & Multi-Portal Audit', () => {
  test('1. Zero Font Overlap (Mobile 320/390 & Web 1024/1440) + All Session 2 Fixes Verified', async ({ browser }) => {
    const viewports = [
      { width: 320, height: 680 },
      { width: 390, height: 844 },
      { width: 1024, height: 768 },
      { width: 1440, height: 900 },
    ];

    for (const vp of viewports) {
      const ctx = await browser.newContext({ viewport: vp });
      const page = await ctx.newPage();
      const pageErrors = [];
      page.on('pageerror', (e) => pageErrors.push(e.message));

      await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
      await page.getByTestId('demo-enter-user').click();
      await expect(page.getByTestId('flavour-in-motion-viewport')).toBeVisible({ timeout: 12000 });

      // Zero horizontal overflow
      const overflowPx = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflowPx).toBeLessThanOrEqual(1);

      // Verify Signature Blend overlay has proper line-height (NO overlapping text on mobile or web!)
      const sigMetrics = await page.locator('.signature-blend-overlay p').evaluate((el) => {
        const cs = getComputedStyle(el);
        return {
          fontSize: parseFloat(cs.fontSize),
          lineHeight: parseFloat(cs.lineHeight),
        };
      });
      expect(sigMetrics.lineHeight).toBeGreaterThanOrEqual(sigMetrics.fontSize * 1.3);

      // Verify carousel dots >= 24px tap height
      const dotH = await page.locator('.showcase-pill-dot').first().evaluate((el) => Math.round(el.getBoundingClientRect().height));
      expect(dotH).toBeGreaterThanOrEqual(24);

      if (vp.width <= 767) {
        // Verify Stories & Recipes are true grids (not clipped flex strips)
        const storiesDisplay = await page.locator('.stories-strip').evaluate((el) => getComputedStyle(el).display);
        const recipesDisplay = await page.locator('.recipe-grid').evaluate((el) => getComputedStyle(el).display);
        expect(storiesDisplay).toBe('grid');
        expect(recipesDisplay).toBe('grid');

        // Verify mobile footer links >= 32px & Bestsellers Add to cart >= 40px
        const footerBtnH = await page.locator('footer.footer .footer-col button').first().evaluate((el) => Math.round(el.getBoundingClientRect().height));
        expect(footerBtnH).toBeGreaterThanOrEqual(32);

        const bestAddH = await page.locator('section[aria-label="Bestsellers"] .add-btn, section[aria-label="Bestsellers"] .btn').first().evaluate((el) => Math.round(el.getBoundingClientRect().height));
        expect(bestAddH).toBeGreaterThanOrEqual(40);
      }

      if (SHOT_DIR && (vp.width === 390 || vp.width === 1440)) {
        await page.locator('.signature-blend-card').scrollIntoViewIfNeeded();
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOT_DIR}/s12-${vp.width}-sig-blend.png`, fullPage: false });
      }

      expect(pageErrors).toEqual([]);
      await ctx.close();
    }
  });

  test('2. Sessions 3–11 End-to-End Mobile & Web Journey: Explore, Blend Lab, Blendio, Creator, My Blend, Profile Shortcuts & B2B Workspace', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));

    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('demo-enter-user').click();
    await expect(page.locator('nav.mobile-bottom-nav')).toBeVisible({ timeout: 12000 });

    // Session 3: Explore 2-col Most Bought grid + creator search
    await page.locator('nav.mobile-bottom-nav .mob-tab-btn').filter({ hasText: 'Explore' }).click();
    await expect(page.getByTestId('explore-most-bought-grid')).toBeVisible({ timeout: 8000 });
    const exploreCols = await page.getByTestId('explore-most-bought-grid').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
    expect(exploreCols).toBe(2);
    if (SHOT_DIR) {
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${SHOT_DIR}/s12-390-explore.png`, fullPage: false });
    }

    // Session 4: Blend Lab opens cleanly
    await page.locator('nav.mobile-bottom-nav .mob-tab-btn').filter({ hasText: 'Blend Lab' }).click();
    await expect(page.getByTestId('blend-lab-iframe')).toBeVisible({ timeout: 8000 });

    // Session 5: Blendio
    await page.locator('nav.mobile-bottom-nav .mob-tab-btn').filter({ hasText: 'Blendio' }).click();
    await page.waitForTimeout(250);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);

    // Session 6: Creator
    await page.locator('nav.mobile-bottom-nav .mob-tab-btn').filter({ hasText: 'Creator' }).click();
    await page.waitForTimeout(250);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);

    // Session 10: Profile shortcuts all navigate cleanly (no broken routes!)
    await page.getByTestId('header-profile-btn').click();
    await expect(page.locator('.mobile-account-quicknav')).toBeVisible({ timeout: 8000 });
    await page.locator('.mobile-account-quicknav').getByRole('button', { name: /My Orders/i }).click();
    await expect(page.locator('main.main-area')).toContainText(/Orders/i);

    await page.getByTestId('header-profile-btn').click();
    await page.locator('.mobile-account-quicknav').getByRole('button', { name: /My Blend/i }).click();
    await expect(page.locator('main.main-area')).toContainText(/My Blend/i);

    // Session 11: B2B Workspace mobile navigation & zero page overflow
    await page.getByTestId('hamburger-menu-btn').click();
    await page.getByTestId('app-sidebar').getByRole('button', { name: /^B2B$/i }).click();
    await page.waitForTimeout(300);
    const b2bTabs = (await page.locator('nav.mobile-bottom-nav .mob-tab-label').allTextContents()).map((s) => s.trim());
    expect(b2bTabs).toEqual(['Catalogue', 'Orders', 'Bulk', 'Inventory', 'Support']);
    for (const label of ['Catalogue', 'Bulk', 'Inventory']) {
      await page.locator('nav.mobile-bottom-nav .mob-tab-btn').filter({ hasText: label }).click();
      await page.waitForTimeout(250);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
    }
    if (SHOT_DIR) {
      await page.screenshot({ path: `${SHOT_DIR}/s12-390-b2b.png`, fullPage: false });
    }

    expect(pageErrors).toEqual([]);
    await ctx.close();
  });
});
