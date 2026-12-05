import { test, expect } from '@playwright/test';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4005';
const CUST_EMAIL = 'customer@blendsy.in';
const CUST_PASS = 'BlendsyCustomer@2026';
const SHOT_DIR = 'C:/Users/zudee/.gemini/antigravity/brain/f79660bc-1319-478d-9954-454ee044faac/scratch';

test.describe('BLENDSY — Creator Discovery Hub & Natural Spice Art Direction (Desktop + Mobile)', () => {
  test('Complete Creator Hub workflow, Profile Messaging, Filters, Homepage & Mobile Fit', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const page = await ctx.newPage();

    // 1. Login via Common Login Screen
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.locator('.auth-card input[type="email"]').fill(CUST_EMAIL);
    await page.locator('.auth-card input[type="password"]').fill(CUST_PASS);
    await page.locator('.auth-card button[type="submit"]').click();
    await expect(page.locator('aside.sidebar')).toBeVisible({ timeout: 12000 });

    // 2. Verify Homepage art direction & zero overflow on Desktop
    await expect(page.getByRole('heading', { name: 'Flavour in Motion' })).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/home-refined-1280.png`, fullPage: false });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2)).toBe(false);

    // 3. Open Blend Creators -> Verify Creator Discovery & Spice Experience Hub
    await page.locator('aside.sidebar').getByRole('button', { name: 'Blend Creators', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Discover Creators' })).toBeVisible({ timeout: 8000 });
    await expect(page.getByText('Creator Spotlight')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Explore Creator Blends' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'New From Your Creators' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Creator Stories' })).toBeVisible();

    // Featured Creators horizontal rail: max 5 cards, NO numeric IDs or demo/test junk
    const railCards = page.locator('[data-testid="discover-creators-rail"] .creator-discover-card');
    const cardCount = await railCards.count();
    expect(cardCount).toBeGreaterThanOrEqual(1);
    expect(cardCount).toBeLessThanOrEqual(5);
    const railText = await page.locator('[data-testid="discover-creators-rail"]').innerText();
    expect(railText).not.toMatch(/\b\d{4,}\b/);
    expect(railText).not.toMatch(/Demo Creator|Spoof/i);

    await page.screenshot({ path: `${SHOT_DIR}/creator-hub-1280.png`, fullPage: false });

    // Test Explore Creator Blends filters
    for (const f of ['Trending', 'New Launches', 'Most Loved', 'Regional', 'Traditional', 'All']) {
      await page.locator('.chips').getByRole('button', { name: f, exact: true }).click();
    }

    // Test View All Creators modal
    await page.getByTestId('view-all-creators-btn').click();
    await expect(page.getByRole('heading', { name: 'All Blendsy Creators' })).toBeVisible();
    await page.locator('.creator-dir-modal .icon-btn').click();

    // Test Follow toggle on first featured creator
    const firstFollowBtn = railCards.first().getByRole('button', { name: /^(Follow|Following)$/ });
    const beforeLabel = await firstFollowBtn.innerText();
    await firstFollowBtn.click();
    await expect(firstFollowBtn).not.toHaveText(beforeLabel);

    // 4. Open Creator Profile -> Verify Profile, Follow, Message Creator, Collection, Recipes
    await railCards.first().getByRole('button', { name: 'View Profile' }).click();
    await expect(page.getByRole('button', { name: /Message Creator/i })).toBeVisible({ timeout: 8000 });
    await expect(page.getByRole('heading', { name: /Masala Collection/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Recipes & Signature Pairings/i })).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/creator-profile-1280.png`, fullPage: false });

    // Send a real persisted message to the creator
    await page.getByRole('button', { name: /Message Creator/i }).click();
    const noteText = `Love your Malabar pepper roast! Any pairing tip for paneer? (${Date.now()})`;
    await page.locator('.creator-msg-modal textarea').fill(noteText);
    await page.locator('.creator-msg-modal button[type="submit"]').click();
    await expect(page.locator('.creator-msg-history')).toContainText(noteText, { timeout: 8000 });
    await page.locator('.creator-msg-modal .icon-btn').click();

    // 5. Check Explore & Mobile (390px) responsiveness on Creator Hub
    await page.locator('aside.sidebar').getByRole('button', { name: 'Blend Creators', exact: true }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${SHOT_DIR}/creator-hub-390.png`, fullPage: false });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2)).toBe(false);

    await ctx.close();
  });
});
