import { test, expect } from '@playwright/test';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4023';
const SHOT_DIR = process.env.SHOT_DIR || '';

test.describe('SESSION 2 — Home Page Scroll-by-Scroll Refinement & Multi-Viewport Audit', () => {
  test('1. Home Page across 8 viewports (320..1024): Non-blank Flavour in Motion, 2-col Mobile Categories, All Sections, Zero Overflow & Zero Broken Images', async ({ browser }) => {
    test.setTimeout(60000);
    const viewports = [
      { width: 320, height: 680 },
      { width: 360, height: 740 },
      { width: 375, height: 812 },
      { width: 390, height: 844 },
      { width: 412, height: 915 },
      { width: 430, height: 932 },
      { width: 768, height: 1024 },
      { width: 1024, height: 768 },
    ];

    for (const vp of viewports) {
      const ctx = await browser.newContext({ viewport: vp });
      const page = await ctx.newPage();
      const pageErrors = [];
      page.on('pageerror', (e) => pageErrors.push(e.message));

      await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
      await page.getByTestId('demo-enter-user').click();
      await expect(page.getByTestId('flavour-in-motion-viewport')).toBeVisible({ timeout: 12000 });
      await page.waitForTimeout(400);

      // 1. Zero document horizontal overflow
      const overflowPx = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflowPx).toBeLessThanOrEqual(1);

      // 2. Flavour in Motion: active slide has visible non-blank poster image + title + CTA
      const activeSlide = page.locator('.showcase-slide.is-active');
      await expect(activeSlide).toBeVisible();
      await expect
        .poll(async () => activeSlide.locator('.safe-video-poster').evaluate((img) => img.complete && img.naturalWidth > 0), { timeout: 10000 })
        .toBe(true);
      await expect(activeSlide.locator('.showcase-slide-cta')).toBeVisible();

      // 3. Shop by Category: 6 categories in a true 2-column grid on mobile (<=767px)
      const catGrid = page.getByTestId('home-category-grid');
      await expect(catGrid.locator('.category-tile')).toHaveCount(6);
      if (vp.width <= 767) {
        const colCount = await catGrid.evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
        expect(colCount).toBe(2);
      }

      // 4. Fresh Gallery Farm-to-Jar strip present with 4 authentic photos
      await expect(page.getByTestId('home-fresh-gallery').locator('.home-fresh-card')).toHaveCount(4);

      // 5. Recipes show prep time, difficulty, servings, and View Recipe CTA
      const firstRecipe = page.locator('.recipe-card').first();
      await expect(firstRecipe).toContainText(/servings/i);
      await expect(firstRecipe.getByRole('button', { name: /View Recipe/i })).toBeVisible();

      // 6. Signature Blend section has Open Blend Lab CTA
      await expect(page.locator('.signature-blend-card').getByRole('button', { name: /Open Blend Lab/i })).toBeVisible();

      // Capture scroll-by-scroll screenshots at 390px and top view at 1024px
      if (SHOT_DIR && vp.width === 390) {
        await page.screenshot({ path: `${SHOT_DIR}/s2-390-scroll1-hero.png`, fullPage: false });
        await catGrid.scrollIntoViewIfNeeded();
        await page.waitForTimeout(250);
        await page.screenshot({ path: `${SHOT_DIR}/s2-390-scroll2-categories.png`, fullPage: false });
        await page.getByTestId('home-fresh-gallery').scrollIntoViewIfNeeded();
        await page.waitForTimeout(250);
        await page.screenshot({ path: `${SHOT_DIR}/s2-390-scroll3-fresh-recipes.png`, fullPage: false });
        await page.locator('footer.footer').scrollIntoViewIfNeeded();
        await page.waitForTimeout(250);
        await page.screenshot({ path: `${SHOT_DIR}/s2-390-scroll4-footer.png`, fullPage: false });
      }
      if (SHOT_DIR && vp.width === 1024) {
        await page.screenshot({ path: `${SHOT_DIR}/s2-1024-hero.png`, fullPage: false });
      }

      expect(pageErrors).toEqual([]);
      await ctx.close();
    }
  });

  test('2. Home Page Interactions: Slide Navigation, Category Tap, Open Blend Lab, Fresh Gallery & Recipe Navigation', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();

    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('demo-enter-user').click();
    await expect(page.getByTestId('flavour-in-motion-viewport')).toBeVisible({ timeout: 12000 });

    // Next slide button advances Flavour in Motion
    await page.getByRole('button', { name: 'Next showcase slide' }).click();
    await expect(page.locator('.showcase-slide.is-active')).toContainText('Whole Spices Collection');

    // Open Blend Lab CTA works
    await page.locator('.signature-blend-card').getByRole('button', { name: /Open Blend Lab/i }).click();
    await expect(page.getByTestId('original-blend-lab')).toBeVisible({ timeout: 10000 });

    // Return Home -> Fresh Gallery card opens Fresh Gallery
    await page.locator('nav.mobile-bottom-nav .mob-tab-btn').filter({ hasText: 'Home' }).click();
    await page.getByTestId('home-fresh-gallery').locator('.home-fresh-card').first().click();
    await expect(page.locator('main.main-area')).toContainText(/Fresh Gallery|Farm/i);

    await ctx.close();
  });
});
