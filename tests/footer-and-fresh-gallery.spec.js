import { test, expect } from '@playwright/test';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4005';
const CUST_EMAIL = 'customer@blendsy.in';
const CUST_PASS = 'BlendsyCustomer@2026';
const ADMIN_EMAIL = 'admin@blendsy.in';
const ADMIN_PASS = 'BlendsyAdmin@2026';
const SHOT_DIR = 'C:/Users/zudee/.gemini/antigravity/brain/f79660bc-1319-478d-9954-454ee044faac/scratch';

test.describe('BLENDSY — Footer Spice Image Fix & Fresh Gallery Editorial Page', () => {
  test('1. Footer asset loads (200), appears exclusively on footer, Fresh Gallery works via nav, footer, direct URL & refresh (Desktop + Mobile)', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const page = await ctx.newPage();

    // Verify footer image asset is directly servable (HTTP 200)
    const imgRes = await ctx.request.get(`${BASE}/images/blendsy-footer-spice-bg.png`);
    expect(imgRes.status()).toBe(200);

    // Login as Customer
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.locator('.auth-card input[type="email"]').fill(CUST_EMAIL);
    await page.locator('.auth-card input[type="password"]').fill(CUST_PASS);
    await page.locator('.auth-card button[type="submit"]').click();
    await expect(page.locator('aside.sidebar')).toBeVisible({ timeout: 12000 });

    // Check Footer background image & capture desktop footer screenshot
    const footerInfo = await page.evaluate(() => {
      const footer = document.querySelector('footer.footer');
      const before = getComputedStyle(footer, '::before');
      const link = footer.querySelector('button');
      return {
        beforeBg: before.backgroundImage,
        beforeSize: before.backgroundSize,
        footerOpacity: parseFloat(getComputedStyle(footer).opacity),
        linkOpacity: parseFloat(getComputedStyle(link).opacity),
        bodyBg: getComputedStyle(document.body).backgroundImage,
      };
    });
    expect(footerInfo.beforeBg).toContain('/images/blendsy-footer-spice-bg.png');
    expect(footerInfo.beforeSize).toBe('cover');
    expect(footerInfo.footerOpacity).toBe(1);
    expect(footerInfo.linkOpacity).toBe(1);
    expect(footerInfo.bodyBg).not.toContain('blendsy-footer-spice-bg.png');

    await page.locator('footer.footer').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.locator('footer.footer').screenshot({ path: `${SHOT_DIR}/footer-fixed-1280.png` });

    // Open Fresh Gallery via sidebar navigation
    await page.locator('aside.sidebar').getByRole('button', { name: 'Fresh Gallery', exact: true }).click();
    await expect(page).toHaveURL(/\/fresh-gallery$/);
    await expect(page.getByRole('heading', { name: 'From the Earth, Full of Flavour' })).toBeVisible({ timeout: 8000 });

    // Verify refresh persistence on /fresh-gallery
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page).toHaveURL(/\/fresh-gallery$/);
    await expect(page.getByRole('heading', { name: 'From the Earth, Full of Flavour' })).toBeVisible({ timeout: 8000 });

    // Verify all 7 sections render
    for (const heading of [
      'From the Earth, Full of Flavour',
      'Where Flavour Begins',
      'The Harvest',
      'Freshly Gathered',
      'The Art of Preparation',
      'A World of Spices',
      'The Blendsy Collection',
    ]) {
      await expect(page.getByRole('heading', { name: heading })).toBeVisible();
    }

    await page.screenshot({ path: `${SHOT_DIR}/fresh-gallery-hero-1280.png`, fullPage: false });

    // Scroll through page so lazy images load, then verify ZERO broken images
    await page.evaluate(async () => {
      const h = document.body.scrollHeight;
      for (let y = 0; y <= h; y += 500) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 60));
      }
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(400);

    const brokenImages = await page.evaluate(() => {
      const imgs = Array.from(document.querySelectorAll('[data-testid="fresh-gallery-page"] img'));
      return imgs
        .filter((img) => !img.complete || img.naturalWidth === 0)
        .map((img) => img.getAttribute('src'));
    });
    expect(brokenImages).toEqual([]);

    // Capture Harvest section screenshot
    await page.getByRole('heading', { name: 'The Harvest' }).scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${SHOT_DIR}/fresh-gallery-harvest-1280.png`, fullPage: false });

    // Verify Desktop zero horizontal overflow
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2)).toBe(false);

    // Verify Explore Products CTA works
    await page.getByTestId('fg-explore-products-btn').scrollIntoViewIfNeeded();
    await page.getByTestId('fg-explore-products-btn').click();
    await expect(page.getByRole('heading', { name: /Find your kind of flavour/i })).toBeVisible({ timeout: 8000 });

    // Verify Footer Fresh Gallery link returns to /fresh-gallery
    await page.locator('footer.footer').getByRole('button', { name: 'Fresh Gallery', exact: true }).click();
    await expect(page).toHaveURL(/\/fresh-gallery$/);
    await expect(page.getByTestId('fresh-gallery-page')).toBeVisible();

    // Verify Mobile (390px) layout & zero horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${SHOT_DIR}/fresh-gallery-390.png`, fullPage: false });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2)).toBe(false);

    await ctx.close();
  });

  test('2. Admin Portal Footer displays the subtle spice background image cleanly', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const page = await ctx.newPage();

    await page.goto(`${BASE}/admin`, { waitUntil: 'networkidle' });
    await page.locator('.auth-card input[type="email"]').fill(ADMIN_EMAIL);
    await page.locator('.auth-card input[type="password"]').fill(ADMIN_PASS);
    await page.locator('.auth-card button[type="submit"]').click();
    await page.waitForURL('**/admin/dashboard', { timeout: 15000 });
    await expect(page.locator('footer.admin-footer')).toBeVisible({ timeout: 10000 });

    const admFooterBg = await page.evaluate(() => getComputedStyle(document.querySelector('footer.admin-footer'), '::before').backgroundImage);
    expect(admFooterBg).toContain('/images/blendsy-footer-spice-bg.png');
    await ctx.close();
  });
});
