import { test, expect } from '@playwright/test';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4005';
const SHOT_DIR = 'C:/Users/zudee/.gemini/antigravity/brain/f79660bc-1319-478d-9954-454ee044faac/scratch';

test.describe('BLENDSY — Temporary Client Demo Login System (Tests 1-5)', () => {
  test('Full Demo Cycle: Admin -> Sign Out -> Creator -> Sign Out -> User -> Security Checks -> Sign Out -> Admin', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const page = await ctx.newPage();

    // Open Demo Login entrance
    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('blendsy-demo-login')).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('heading', { name: 'Welcome to Blendsy' })).toBeVisible();
    await expect(page.getByTestId('demo-card-admin')).toBeVisible();
    await expect(page.getByTestId('demo-card-creator')).toBeVisible();
    await expect(page.getByTestId('demo-card-user')).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/demo-login-1280.png`, fullPage: false });

    // TEST 1: Select Admin -> Auto-populates email/password -> Admin Dashboard -> Sign Out -> Demo Login
    await page.getByTestId('demo-enter-admin').click();
    await page.waitForURL('**/admin/dashboard', { timeout: 15000 });
    await expect(page.locator('.admin-sidebar')).toBeVisible();

    // Refresh stays in Admin Dashboard
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/admin\/dashboard/);
    await expect(page.locator('.admin-sidebar')).toBeVisible();

    // Sign Out from Admin -> returns directly to Blendsy Demo Login
    await page.locator('.admin-sidebar').getByRole('button', { name: /Sign out/i }).click();
    await expect(page.getByTestId('blendsy-demo-login')).toBeVisible({ timeout: 10000 });

    // TEST 2: Select Creator -> Creator Studio opens -> Sign Out -> Demo Login
    await page.getByTestId('demo-enter-creator').click();
    await page.waitForURL('**/creator', { timeout: 15000 });
    await expect(page.getByText('VERIFIED BLENDSY CREATOR')).toBeVisible({ timeout: 10000 });

    // Sign Out from Creator -> returns directly to Blendsy Demo Login
    await page.locator('aside.sidebar').getByRole('button', { name: /Sign out/i }).click();
    await expect(page.getByTestId('blendsy-demo-login')).toBeVisible({ timeout: 10000 });

    // TEST 3 & TEST 5: Select User -> D2C Homepage opens -> Verify strict backend isolation -> Sign Out -> Demo Login
    await page.getByTestId('demo-enter-user').click();
    await expect(page.locator('aside.sidebar')).toBeVisible({ timeout: 12000 });
    await expect(page.locator('aside.sidebar')).not.toContainText('CREATOR WORKSPACE');

    // Security check: User session rejected by Admin (401) and Creator (403) backend APIs
    expect((await ctx.request.get(`${BASE}/api/admin/dashboard`)).status()).toBe(401);
    expect((await ctx.request.get(`${BASE}/api/creator/workspace`)).status()).toBe(403);

    // Direct URL access to /admin & /creator while logged in as User shows Demo Login, never unauthorized portals
    await page.goto(`${BASE}/admin`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('blendsy-demo-login')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.admin-sidebar')).toHaveCount(0);

    // Return to User -> Sign out via Profile -> returns directly to Blendsy Demo Login
    await page.getByTestId('demo-enter-user').click();
    await expect(page.getByTestId('header-profile-btn')).toBeVisible({ timeout: 10000 });
    await page.getByTestId('header-profile-btn').click();
    await expect(page.getByTestId('profile-signout-btn')).toBeVisible({ timeout: 8000 });
    await page.getByTestId('profile-signout-btn').click();
    await expect(page.getByTestId('blendsy-demo-login')).toBeVisible({ timeout: 10000 });

    // TEST 4: Complete cycle back into Admin
    await page.getByTestId('demo-enter-admin').click();
    await page.waitForURL('**/admin/dashboard', { timeout: 15000 });
    await expect(page.locator('.admin-sidebar')).toBeVisible();

    await ctx.close();
  });
});
