import { test, expect } from '@playwright/test';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4005';
const CUST_EMAIL = 'customer@blendsy.in';
const CUST_PHONE = '9876543210';
const CUST_PASS = 'BlendsyCustomer@2026';
const ADMIN_EMAIL = 'admin@blendsy.in';
const ADMIN_PASS = 'BlendsyAdmin@2026';
const CREATOR_EMAIL = 'creator@blendsy.in';
const CREATOR_PASS = 'BlendsyCreator@2026';
const SHOT_DIR = 'C:/Users/zudee/.gemini/antigravity/brain/f79660bc-1319-478d-9954-454ee044faac/scratch';

test.describe('BLENDSY — Master Corrections Complete E2E Verification', () => {
  test('1. Login Page: Centered Logo, Mobile Number Login, Email Login & Role-Based Routing', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const page = await ctx.newPage();

    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await expect(page.getByTestId('login-centered-logo')).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/master-login-1280.png`, fullPage: false });

    // Switch to Mobile Number login -> validate bad phone -> sign in with valid mobile number
    await page.getByTestId('login-method-phone').click();
    await page.locator('.auth-card input[type="tel"]').fill('123');
    await page.locator('.auth-card input[type="password"]').fill(CUST_PASS);
    await page.locator('.auth-card button[type="submit"]').click();
    await expect(page.locator('.auth-error')).toContainText(/valid 10-digit mobile number/i);

    await page.locator('.auth-card input[type="tel"]').fill(CUST_PHONE);
    await page.locator('.auth-card button[type="submit"]').click();
    await expect(page.locator('aside.sidebar')).toBeVisible({ timeout: 12000 });

    // Sign out from inside Profile (NOT navigation bar)
    await page.getByTestId('header-profile-btn').click();
    await expect(page.getByTestId('profile-signout-btn')).toBeVisible({ timeout: 8000 });
    await page.getByTestId('profile-signout-btn').click();
    await expect(page.locator('.auth-card')).toBeVisible({ timeout: 8000 });

    // Verify Admin & Creator email routing preserved
    await page.getByTestId('login-method-email').click();
    await page.locator('.auth-card input[type="email"]').fill(ADMIN_EMAIL);
    await page.locator('.auth-card input[type="password"]').fill(ADMIN_PASS);
    await page.locator('.auth-card button[type="submit"]').click();
    await page.waitForURL('**/admin/dashboard', { timeout: 12000 });
    await page.locator('.admin-sidebar').getByRole('button', { name: /Sign out/i }).click();
    await expect(page.locator('.auth-card')).toBeVisible({ timeout: 8000 });

    await page.locator('.auth-card input[type="email"]').fill(CREATOR_EMAIL);
    await page.locator('.auth-card input[type="password"]').fill(CREATOR_PASS);
    await page.locator('.auth-card button[type="submit"]').click();
    await page.waitForURL('**/creator', { timeout: 12000 });
    await expect(page.getByText('VERIFIED BLENDSY CREATOR')).toBeVisible({ timeout: 10000 });

    await ctx.close();
  });

  test('2. Spice Lab (Horizontal Packages, Added Items in Grams, Animation), All Notifications, Fresh Gallery Bento & Mobile Header/Nav', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const page = await ctx.newPage();

    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.locator('.auth-card input[type="email"]').fill(CUST_EMAIL);
    await page.locator('.auth-card input[type="password"]').fill(CUST_PASS);
    await page.locator('.auth-card button[type="submit"]').click();
    await expect(page.locator('aside.sidebar')).toBeVisible({ timeout: 12000 });

    // A. SPICE LAB: Horizontal packages, Added Items in Grams, live animation, qty +/- & remove
    await page.locator('aside.sidebar').getByRole('button', { name: 'Blend Lab', exact: true }).click();
    await expect(page.getByTestId('spice-lab-package-row')).toBeVisible({ timeout: 8000 });
    await expect(page.getByTestId('added-items-grams')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Added Items in Grams' })).toBeVisible();

    // Verify packages are laid out horizontally (same top Y on desktop)
    const pkgTops = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('[data-testid="spice-lab-package-row"] .pkg-card'));
      return cards.map((c) => Math.round(c.getBoundingClientRect().top));
    });
    expect(pkgTops.length).toBe(3);
    expect(Math.max(...pkgTops) - Math.min(...pkgTops)).toBeLessThanOrEqual(4);

    // Select second package
    await page.locator('[data-testid="spice-lab-package-row"] .pkg-card').nth(1).click();
    await expect(page.locator('[data-testid="spice-lab-package-row"] .pkg-card').nth(1)).toHaveClass(/selected/);

    // Check initial total grams (50 g), add a new ingredient -> verify animation & total grams increases to 70 g
    await expect(page.getByTestId('total-blend-weight')).toContainText('50 g');
    await page.locator('.lab-ingredient-grid .lab-ing-card button:has-text("Add")').first().click();
    await expect(page.getByTestId('spice-add-animation')).toBeVisible({ timeout: 2000 });
    await expect(page.getByTestId('total-blend-weight')).toContainText('70 g');

    // Increase first added ingredient by +5g -> 75 g
    await page.locator('[data-testid="added-items-grams"] button[aria-label^="Increase"]').first().click();
    await expect(page.getByTestId('total-blend-weight')).toContainText('75 g');

    await page.screenshot({ path: `${SHOT_DIR}/master-spicelab-1280.png`, fullPage: false });

    // B. ALL NOTIFICATIONS DEDICATED PAGE (no floating popover, tabs, mark read, persistence)
    await page.getByTestId('header-notif-bell').click();
    await expect(page).toHaveURL(/\/notifications$/);
    await expect(page.getByTestId('all-notifications-page')).toBeVisible({ timeout: 8000 });
    await expect(page.locator('.notif-popover')).toHaveCount(0);

    await page.getByTestId('notif-tab-unread').click();
    await page.getByTestId('notif-tab-read').click();
    await page.getByTestId('notif-tab-all').click();
    await page.screenshot({ path: `${SHOT_DIR}/master-notifications-1280.png`, fullPage: false });

    // Mark All as Read -> badge disappears -> persists after refresh
    if (await page.getByTestId('mark-all-read-btn').isEnabled()) {
      await page.getByTestId('mark-all-read-btn').click();
      await expect(page.getByTestId('notif-unread-badge')).toHaveCount(0);
    }
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page).toHaveURL(/\/notifications$/);
    await expect(page.getByTestId('notif-unread-badge')).toHaveCount(0);

    // C. FRESH GALLERY BENTO GRID & HARVEST TEXT CONTRAST
    await page.locator('aside.sidebar').getByRole('button', { name: 'Fresh Gallery', exact: true }).click();
    await expect(page.getByTestId('fresh-gallery-bento')).toBeVisible({ timeout: 8000 });
    await expect(page.getByTestId('harvest-session-card')).toBeVisible();

    const harvestStyle = await page.evaluate(() => {
      const h3 = document.querySelector('[data-testid="harvest-session-card"] h3');
      const cs = getComputedStyle(h3);
      return { color: cs.color, opacity: parseFloat(cs.opacity) };
    });
    expect(harvestStyle.color).toBe('rgb(255, 253, 249)');
    expect(harvestStyle.opacity).toBe(1);

    await page.getByTestId('harvest-session-card').scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${SHOT_DIR}/master-fresh-bento-1280.png`, fullPage: false });

    // D. MOBILE HEADER, MOBILE NAVIGATION (NO BLACK BLEND LAB BG, NO DUPLICATE PROFILE, NO SIGNOUT IN NAV)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    await expect(page.locator('.mobile-header-logo')).toBeVisible();
    await expect(page.locator('.mobile-menu')).toBeVisible();
    await expect(page.locator('.search-top')).toBeVisible();
    await expect(page.locator('.cart-top')).toBeVisible();
    await expect(page.getByTestId('header-notif-bell')).toBeVisible();
    await expect(page.getByTestId('header-profile-btn')).toBeVisible();

    // Verify no Profile button in bottom bar (eliminates duplicate Profile on mobile)
    const bottomLabels = await page.locator('.mobile-bottom-nav .mob-tab-label').allInnerTexts();
    expect(bottomLabels.filter((t) => /profile/i.test(t)).length).toBe(0);

    // Select Blend Lab in mobile bottom bar -> verify NO black background!
    await page.locator('.mobile-bottom-nav').getByRole('button', { name: /Blend Lab/i }).click();
    await page.waitForTimeout(200);
    const blendLabBg = await page.evaluate(() =>
      getComputedStyle(document.querySelector('.mob-tab-btn.is-center.active .mob-tab-icon')).backgroundColor
    );
    expect(blendLabBg).not.toBe('rgb(0, 0, 0)');
    expect(blendLabBg).not.toBe('rgb(48, 36, 28)');

    await page.screenshot({ path: `${SHOT_DIR}/master-mobile-spicelab-390.png`, fullPage: false });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2)).toBe(false);

    await ctx.close();
  });
});
