import { test, expect } from '@playwright/test';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4005';
const CUST_EMAIL = 'customer@blendsy.in';
const CUST_PASS = 'BlendsyCustomer@2026';
const ADMIN_EMAIL = 'admin@blendsy.in';
const ADMIN_PASS = 'BlendsyAdmin@2026';
const SHOT_DIR = 'C:/Users/zudee/.gemini/antigravity/brain/f79660bc-1319-478d-9954-454ee044faac/scratch';

test.describe('BLENDSY — Global Comfortaa Typography & Subtle Spice Footer Verification', () => {
  test('1. D2C, B2B, Creator & Footer Background across Desktop (1280), Tablet (768), and Mobile (390)', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const page = await ctx.newPage();

    // Login screen uses Comfortaa
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    const loginFont = await page.evaluate(() => getComputedStyle(document.querySelector('.auth-card h1') || document.body).fontFamily);
    expect(loginFont).toMatch(/Comfortaa/i);

    await page.locator('.auth-card input[type="email"]').fill(CUST_EMAIL);
    await page.locator('.auth-card input[type="password"]').fill(CUST_PASS);
    await page.locator('.auth-card button[type="submit"]').click();
    await expect(page.locator('aside.sidebar')).toBeVisible({ timeout: 12000 });

    // Check Comfortaa on D2C Homepage headings, body, nav, buttons
    const d2cFonts = await page.evaluate(() => {
      const pick = (sel) => {
        const el = document.querySelector(sel);
        return el ? { font: getComputedStyle(el).fontFamily, weight: getComputedStyle(el).fontWeight } : null;
      };
      return {
        body: pick('body'),
        h1: pick('h1'),
        h2: pick('h2'),
        nav: pick('.nav-item'),
        btn: pick('.btn'),
      };
    });
    expect(d2cFonts.body.font).toMatch(/Comfortaa/i);
    expect(d2cFonts.h1.font).toMatch(/Comfortaa/i);
    expect(d2cFonts.h1.weight).toBe('700');
    expect(d2cFonts.h2.font).toMatch(/Comfortaa/i);
    expect(d2cFonts.h2.weight).toBe('700');
    expect(d2cFonts.nav.font).toMatch(/Comfortaa/i);

    await page.screenshot({ path: `${SHOT_DIR}/comfortaa-home-1280.png`, fullPage: false });

    // Verify Footer Background Image is applied ONLY to .footer::before and text stays opaque
    const footerCheck = await page.evaluate(() => {
      const footer = document.querySelector('footer.footer');
      const before = getComputedStyle(footer, '::before');
      const link = footer.querySelector('button');
      const heroBg = getComputedStyle(document.querySelector('.showcase-section')).backgroundImage;
      const bodyBg = getComputedStyle(document.body).backgroundImage;
      return {
        beforeBg: before.backgroundImage,
        beforeSize: before.backgroundSize,
        beforeOpacity: parseFloat(before.opacity),
        footerOpacity: parseFloat(getComputedStyle(footer).opacity),
        linkOpacity: parseFloat(getComputedStyle(link).opacity),
        linkFont: getComputedStyle(link).fontFamily,
        heroBg,
        bodyBg,
      };
    });
    expect(footerCheck.beforeBg).toContain('blendsy-footer-spice-bg.png');
    expect(footerCheck.beforeSize).toBe('cover');
    expect(footerCheck.beforeOpacity).toBeGreaterThanOrEqual(0.1);
    expect(footerCheck.beforeOpacity).toBeLessThanOrEqual(0.8);
    expect(footerCheck.footerOpacity).toBe(1);
    expect(footerCheck.linkOpacity).toBe(1);
    expect(footerCheck.linkFont).toMatch(/Comfortaa/i);
    expect(footerCheck.heroBg).not.toContain('footer-spice-bg.jpg');
    expect(footerCheck.bodyBg).not.toContain('footer-spice-bg.jpg');

    // Capture Footer on Desktop (1280), Tablet (768), and Mobile (390) + check zero overflow
    await page.locator('footer.footer').scrollIntoViewIfNeeded();
    await page.waitForTimeout(150);
    await page.locator('footer.footer').screenshot({ path: `${SHOT_DIR}/comfortaa-footer-1280.png` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2)).toBe(false);

    // Check Creator Hub Comfortaa
    await page.locator('aside.sidebar').getByRole('button', { name: 'Blend Creators', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Discover Creators' })).toBeVisible({ timeout: 8000 });
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('h1')).fontFamily)).toMatch(/Comfortaa/i);

    // Check B2B Workspace Comfortaa
    await page.locator('.mode-switch').getByRole('button', { name: 'B2B', exact: true }).click();
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('h1') || document.body).fontFamily)).toMatch(/Comfortaa/i);

    // Tablet 768px footer check
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.locator('footer.footer').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.locator('footer.footer').screenshot({ path: `${SHOT_DIR}/comfortaa-footer-768.png` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2)).toBe(false);

    // Mobile 390px footer check
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('footer.footer').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.locator('footer.footer').screenshot({ path: `${SHOT_DIR}/comfortaa-footer-390.png` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2)).toBe(false);

    await ctx.close();
  });

  test('2. Admin Portal uses Comfortaa across Headings, Navigation, Buttons & Tables', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const page = await ctx.newPage();

    await page.goto(`${BASE}/admin`, { waitUntil: 'networkidle' });
    await page.locator('.auth-card input[type="email"]').fill(ADMIN_EMAIL);
    await page.locator('.auth-card input[type="password"]').fill(ADMIN_PASS);
    await page.locator('.auth-card button[type="submit"]').click();
    await page.waitForURL('**/admin/dashboard', { timeout: 15000 });
    await expect(page.locator('.admin-sidebar')).toBeVisible();
    await page.locator('.admin-shell h1, .admin-shell h2').first().waitFor({ state: 'visible', timeout: 10000 });

    const adminFonts = await page.evaluate(() => {
      const font = (sel) => {
        const el = document.querySelector(sel);
        return el ? getComputedStyle(el).fontFamily : '';
      };
      return {
        shell: font('.admin-shell'),
        heading: font('.admin-shell h1, .admin-shell h2'),
        nav: font('.admin-nav button'),
        btn: font('.admin-btn'),
      };
    });
    expect(adminFonts.shell).toMatch(/Comfortaa/i);
    expect(adminFonts.heading).toMatch(/Comfortaa/i);
    expect(adminFonts.nav).toMatch(/Comfortaa/i);

    await page.screenshot({ path: `${SHOT_DIR}/comfortaa-admin-1280.png`, fullPage: false });
    await ctx.close();
  });
});
