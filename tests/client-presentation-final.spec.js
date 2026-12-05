import { test, expect } from '@playwright/test';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4005';
const CUST_EMAIL = 'customer@blendsy.in';
const CUST_PASS = 'BlendsyCustomer@2026';
const SHOT_DIR = 'C:/Users/zudee/.gemini/antigravity/brain/f79660bc-1319-478d-9954-454ee044faac/scratch';

test.describe('BLENDSY — Client Presentation Final E2E Verification', () => {
  test('1. Desktop Hamburger Icon-Only Collapse + Navigation Persistence + Original 3D Blend Lab (Grams -> 3D Jar Pour -> Back & Update -> Re-Pour) + Cart Delete + Mobile Drawer & Fresh Gallery', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const page = await ctx.newPage();

    const consoleErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // Login
    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    await page.locator('.auth-card input[type="email"]').fill(CUST_EMAIL);
    await page.locator('.auth-card input[type="password"]').fill(CUST_PASS);
    await page.locator('.auth-card button[type="submit"]').click();
    await expect(page.getByTestId('app-sidebar')).toBeVisible({ timeout: 12000 });

    // A. DESKTOP HAMBURGER COLLAPSE -> ICON-ONLY -> MAIN CONTENT EXPANDS -> PERSISTS AFTER NAV -> EXPANDS AGAIN
    const expandedSidebarW = await page.getByTestId('app-sidebar').evaluate((el) => el.getBoundingClientRect().width);
    const expandedMainW = await page.locator('.main-area').evaluate((el) => el.getBoundingClientRect().width);
    expect(expandedSidebarW).toBeGreaterThan(200);

    await page.getByTestId('hamburger-menu-btn').click();
    await page.waitForTimeout(200);

    const collapsedSidebarW = await page.getByTestId('app-sidebar').evaluate((el) => el.getBoundingClientRect().width);
    const collapsedMainW = await page.locator('.main-area').evaluate((el) => el.getBoundingClientRect().width);
    expect(collapsedSidebarW).toBeLessThanOrEqual(80);
    expect(collapsedMainW).toBeGreaterThan(expandedMainW + 100);

    // Nav labels hidden in collapsed mode, tooltips present
    const firstLabelDisplay = await page.locator('aside.sidebar .nav-item span').first().evaluate((el) => getComputedStyle(el).display);
    expect(firstLabelDisplay).toBe('none');
    expect(await page.locator('aside.sidebar .nav-item[title="Explore"]').count()).toBe(1);

    await page.screenshot({ path: `${SHOT_DIR}/final-hamburger-collapsed-1280.png`, fullPage: false });

    // Click icon while collapsed -> navigates to Explore AND stays collapsed!
    await page.locator('aside.sidebar .nav-item[title="Explore"]').click();
    await expect(page.getByRole('heading', { name: /Find your kind of flavour/i })).toBeVisible({ timeout: 8000 });
    expect(await page.getByTestId('app-sidebar').evaluate((el) => el.getBoundingClientRect().width)).toBeLessThanOrEqual(80);

    // Expand again -> full sidebar restored
    await page.getByTestId('hamburger-menu-btn').click();
    await page.waitForTimeout(200);
    expect(await page.getByTestId('app-sidebar').evaluate((el) => el.getBoundingClientRect().width)).toBeGreaterThan(200);

    // B. RESTORED ORIGINAL 3D BLEND LAB: Select ingredients -> Check grams on card -> Next -> 3D Jar Pour -> Back -> Change grams -> Next -> Verify updated jar summary
    await page.locator('aside.sidebar .nav-item[title="Blend Lab"]').click();
    await expect(page.getByTestId('blend-lab-iframe')).toBeVisible({ timeout: 10000 });

    const frame = page.frameLocator('[data-testid="blend-lab-iframe"]');
    await expect(frame.locator('#list .row').first()).toBeVisible({ timeout: 12000 });

    // Add first two spices by clicking +
    await frame.locator('#list .row').nth(0).locator('button').first().click();
    await frame.locator('#list .row').nth(1).locator('button').first().click();

    // Verify gram badges appear directly on both selected ingredient cards & selected summary bar
    await expect(frame.locator('#list .row').nth(0).locator('.ing-gram-badge')).toBeVisible();
    await expect(frame.locator('#list .row').nth(1).locator('.ing-gram-badge')).toBeVisible();
    const initialGramBadge = await frame.locator('#list .row').nth(0).locator('.ing-gram-badge').innerText();
    expect(initialGramBadge).toMatch(/\d+\s*g/);

    // Click + again on first ingredient -> gram quantity increases!
    await frame.locator('#list .row').nth(0).locator('button[data-a="i"]').click();
    const increasedGramBadge = await frame.locator('#list .row').nth(0).locator('.ing-gram-badge').innerText();
    expect(parseInt(increasedGramBadge, 10)).toBeGreaterThan(parseInt(initialGramBadge, 10));

    await page.screenshot({ path: `${SHOT_DIR}/final-blendlab-s1-1280.png`, fullPage: false });

    // Click Next -> Transfer to Session 2 (3D Glass Jar + Pouring Animation + Live Jar Gram Summary)
    await frame.locator('#sess1-next').click();
    await expect(frame.locator('#stage')).toBeVisible({ timeout: 8000 });
    await expect(frame.locator('#c')).toBeVisible();
    await expect(frame.locator('#jar-live-grams')).toBeVisible({ timeout: 8000 });
    const jarSummaryBefore = await frame.locator('#jar-live-grams').innerText();
    expect(jarSummaryBefore).toContain(increasedGramBadge.replace(' ', ''));

    await page.waitForTimeout(500);
    await page.screenshot({ path: `${SHOT_DIR}/final-blendlab-3djar-1280.png`, fullPage: false });

    // Go Back to Session 1, decrease first ingredient, click Next -> verify 3D Jar summary updates!
    await frame.locator('#sess2-back').click();
    await expect(frame.locator('#list .row').first()).toBeVisible({ timeout: 8000 });
    await frame.locator('#list .row').nth(0).locator('button[data-a="d"]').click();
    const decreasedGramBadge = await frame.locator('#list .row').nth(0).locator('.ing-gram-badge').innerText();
    expect(parseInt(decreasedGramBadge, 10)).toBeLessThan(parseInt(increasedGramBadge, 10));

    await frame.locator('#sess1-next').click();
    await expect(frame.locator('#jar-live-grams')).toContainText(decreasedGramBadge.replace(' ', ''), { timeout: 8000 });

    // Advance to Session 3 -> verify original donut chart/side panel & order buttons exist
    await frame.locator('#sess2-next').click();
    await expect(frame.locator('#side')).toBeVisible({ timeout: 8000 });
    await expect(frame.locator('#tot')).toContainText('Total weight');

    // C. CART WORKFLOW: Add product -> Open Cart -> Verify clearly visible Delete/Remove button -> Delete item -> Total updates
    await page.locator('aside.sidebar .nav-item[title="Explore"]').click();
    await expect(page.locator('.product-card .add-btn').first()).toBeVisible({ timeout: 8000 });
    await page.locator('.product-card .add-btn').first().click();
    await page.locator('.cart-top').click();
    await expect(page.getByRole('heading', { name: 'Shopping Cart' })).toBeVisible({ timeout: 8000 });

    const cartCountBefore = await page.locator('.cart-item').count();
    expect(cartCountBefore).toBeGreaterThanOrEqual(1);
    await expect(page.locator('.cart-delete-btn').first()).toBeVisible();
    await page.locator('.cart-delete-btn').first().click();
    await expect(page.locator('.cart-item')).toHaveCount(cartCountBefore - 1);

    // D. MOBILE (390px): Hamburger Drawer, Fresh Gallery visibility & zero overflow, Mobile Blend Lab
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(200);

    // Open mobile hamburger drawer -> navigate to Fresh Gallery -> drawer closes & all Bento images visible!
    await page.getByTestId('hamburger-menu-btn').click();
    await expect(page.getByTestId('app-sidebar')).toHaveClass(/open/);
    await page.locator('aside.sidebar .nav-item[title="Fresh Gallery"]').click();
    await expect(page.getByTestId('app-sidebar')).not.toHaveClass(/open/);
    await expect(page.getByTestId('fresh-gallery-bento')).toBeVisible({ timeout: 8000 });

    const mobTileHeight = await page.locator('.fg-bento-tile').first().evaluate((el) => el.getBoundingClientRect().height);
    expect(mobTileHeight).toBeGreaterThanOrEqual(240);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2)).toBe(false);
    await page.screenshot({ path: `${SHOT_DIR}/final-fresh-gallery-390.png`, fullPage: false });

    // Mobile Blend Lab check (compact cards + zero horizontal overflow)
    await page.locator('.mobile-bottom-nav').getByRole('button', { name: /Blend Lab/i }).click();
    await expect(page.getByTestId('blend-lab-iframe')).toBeVisible({ timeout: 8000 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOT_DIR}/final-blendlab-390.png`, fullPage: false });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2)).toBe(false);

    // Verify no uncaught page/API console errors (ignore harmless offline font/media noise)
    const realErrors = consoleErrors.filter((e) => !/fonts\.googleapis|ERR_INTERNET_DISCONNECTED|net::ERR_/i.test(e));
    expect(realErrors).toEqual([]);

    await ctx.close();
  });
});
