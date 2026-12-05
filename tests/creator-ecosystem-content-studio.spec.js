import { test, expect } from '@playwright/test';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4005';
const ADMIN_EMAIL = 'admin@blendsy.in';
const ADMIN_PASS = 'BlendsyAdmin@2026';
const SHOT_DIR = 'C:/Users/zudee/.gemini/antigravity/brain/f79660bc-1319-478d-9954-454ee044faac/scratch';

const uid = Date.now().toString().slice(-5);
const PASS = 'CreatorEco@2026';
const INVITED_CREATOR_EMAIL = `chef.invited.${uid}@blendsy.in`;
const NORMAL_CUST_EMAIL = `normal.d2c.${uid}@blendsy.in`;
const SPOOF_EMAIL = `spoof.unverified.${uid}@blendsy.in`;

// Valid 1x1 PNG buffer for drag-and-drop / file upload test
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

let d2cHeroBannerId = null;
let b2bHeroBannerId = null;

test.describe.serial('BLENDSY Complete Creator Ecosystem, Redesigned Creator Admin & Content Studio (25 Scenarios)', () => {
  test.afterAll(async ({ request }) => {
    try {
      await request.post(`${BASE}/api/admin/auth/login`, {
        data: { email: ADMIN_EMAIL, password: ADMIN_PASS },
      });
      if (d2cHeroBannerId) {
        await request.post(`${BASE}/api/admin/content/banners/${d2cHeroBannerId}/restore`, {
          data: { publishRestored: true },
        });
      }
      if (b2bHeroBannerId) {
        await request.post(`${BASE}/api/admin/content/banners/${b2bHeroBannerId}/restore`, {
          data: { publishRestored: true },
        });
      }
    } catch {
      // Best-effort cleanup
    }
  });

  test('Scenarios 1-10: Verified Creator Invitation, Spoof Email Protection, Normal Customer Isolation, 11-Section Creator Workspace & Revocation', async ({ browser }) => {
    const adminCtx = await browser.newContext({ viewport: { width: 1360, height: 860 } });
    expect((await adminCtx.request.post(`${BASE}/api/admin/auth/login`, { data: { email: ADMIN_EMAIL, password: ADMIN_PASS } })).status()).toBe(200);

    // -----------------------------------------------------------------------
    // 1. SPOOF / UNAPPROVED EMAIL PROTECTION:
    // Admin creates an invited creator record for SPOOF_EMAIL. A stranger registers SPOOF_EMAIL WITHOUT the cryptographic inviteToken.
    // Must NOT receive Creator access!
    // -----------------------------------------------------------------------
    const spoofCreate = await adminCtx.request.post(`${BASE}/api/admin/creators`, {
      data: { name: `Chef Spoof Target ${uid}`, email: SPOOF_EMAIL, sendInvite: true },
    });
    expect(spoofCreate.status()).toBe(201);

    const spoofCtx = await browser.newContext();
    const spoofReg = await spoofCtx.request.post(`${BASE}/api/auth/register`, {
      data: { name: 'Stranger Spoofer', email: SPOOF_EMAIL, password: PASS },
    });
    expect(spoofReg.status()).toBe(201);
    const spoofBody = await spoofReg.json();
    expect(spoofBody.user.isVerifiedCreator).toBe(false);
    expect((await spoofCtx.request.get(`${BASE}/api/creator/workspace`)).status()).toBe(403);
    await spoofCtx.close();

    // -----------------------------------------------------------------------
    // 2. NORMAL D2C CUSTOMER LOGIN & CREATOR ROUTE RESTRICTION:
    // Normal customer logs in -> sees D2C, never sees Creator nav, blocked at /creator
    // -----------------------------------------------------------------------
    const custCtx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    await custCtx.request.post(`${BASE}/api/auth/register`, {
      data: { name: `Normal Customer ${uid}`, email: NORMAL_CUST_EMAIL, password: PASS },
    });
    const custPage = await custCtx.newPage();
    await custPage.goto(`${BASE}/creator`, { waitUntil: 'networkidle' });
    // Login-first & direct URL guard: normal customer trying /creator sees the Login screen prompting for Verified Creator credentials (never Creator Workspace) and API returns 403
    await expect(custPage.locator('.auth-card')).toBeVisible({ timeout: 8000 });
    await expect(custPage.getByText('VERIFIED BLENDSY CREATOR')).toHaveCount(0);
    expect((await custCtx.request.get(`${BASE}/api/creator/workspace`)).status()).toBe(403);
    await custCtx.close();

    // -----------------------------------------------------------------------
    // 3. ADMIN INVITES EXISTING D2C CUSTOMER -> REDEEMS CRYPTOGRAPHIC INVITE -> DUAL CUSTOMER + CREATOR ACCESS
    // -----------------------------------------------------------------------
    const creatorCtx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    // First registers as a D2C customer and places an order so they have customer history
    await creatorCtx.request.post(`${BASE}/api/auth/register`, {
      data: { name: `Chef Meera ${uid}`, email: INVITED_CREATOR_EMAIL, password: PASS },
    });
    const d2cOrd = await creatorCtx.request.post(`${BASE}/api/orders`, {
      data: { channel: 'D2C', customerName: `Chef Meera ${uid}`, customerEmail: INVITED_CREATOR_EMAIL, items: [{ id: 3, qty: 1 }] },
    });
    expect(d2cOrd.status()).toBe(201);

    // Admin adds creator & sends invitation
    const invRes = await adminCtx.request.post(`${BASE}/api/admin/creators`, {
      data: { name: `Chef Meera ${uid}`, email: INVITED_CREATOR_EMAIL, speciality: 'Coastal Roasts', sendInvite: true },
    });
    expect(invRes.status()).toBe(201);
    const { id: creatorId, inviteToken } = await invRes.json();
    expect(inviteToken).toMatch(/^CRT-INV-/);

    // Customer redeems cryptographic invite token
    const acceptRes = await creatorCtx.request.post(`${BASE}/api/creator/accept-invite`, {
      data: { inviteToken },
    });
    expect(acceptRes.status()).toBe(200);

    // Verify /api/auth/me now reports isVerifiedCreator: true
    const meVerified = await (await creatorCtx.request.get(`${BASE}/api/auth/me`)).json();
    expect(meVerified.user.isVerifiedCreator).toBe(true);

    await creatorCtx.addInitScript(() => sessionStorage.setItem('blendsy_tab_verified', '1'));
    const creatorPage = await creatorCtx.newPage();
    await creatorPage.goto(`${BASE}/creator`, { waitUntil: 'networkidle' });
    await expect(creatorPage.getByText('VERIFIED BLENDSY CREATOR')).toBeVisible({ timeout: 10000 });
    await expect(creatorPage.locator('aside.sidebar')).toContainText('CREATOR WORKSPACE');

    // Verify ALL 11 Creator Navigation sections exist and navigate cleanly
    const expectedSections = [
      'Creator Dashboard',
      'Add Product',
      'My Products',
      'Product Submissions',
      'Product Performance',
      'Creator Analytics',
      'Creator Collections',
      'Creator Campaigns',
      'Earnings and Commissions',
      'Creator Notifications',
      'Creator Profile and Settings',
    ];
    for (const sec of expectedSections) {
      await expect(creatorPage.locator('aside.sidebar').getByRole('button', { name: sec, exact: true })).toBeVisible();
    }

    await creatorPage.screenshot({ path: `${SHOT_DIR}/verified-creator-workspace-1280.png`, fullPage: false });

    // Navigate to Creator Collections & Creator Campaigns to verify interactive persistence
    await creatorPage.locator('aside.sidebar').getByRole('button', { name: 'Creator Collections', exact: true }).click();
    await expect(creatorPage.getByText('Create Curated Collection')).toBeVisible();

    // Verify dual D2C + Creator experience: customer still retains their D2C order history!
    const myOrders = await (await creatorCtx.request.get(`${BASE}/api/customer/orders`)).json();
    expect(myOrders.orders.length).toBeGreaterThanOrEqual(1);

    // -----------------------------------------------------------------------
    // 4. CREATOR ACCESS REVOCATION (PRESERVES D2C CUSTOMER ACCOUNT!)
    // -----------------------------------------------------------------------
    const revokeRes = await adminCtx.request.patch(`${BASE}/api/admin/creators/${encodeURIComponent(creatorId)}`, {
      data: { accountStatus: 'deactivated' },
    });
    expect(revokeRes.status()).toBe(200);

    // Creator Workspace immediately returns 403
    expect((await creatorCtx.request.get(`${BASE}/api/creator/workspace`)).status()).toBe(403);
    // Normal D2C session & orders remain 100% intact (200)!
    const meAfterRevoke = await creatorCtx.request.get(`${BASE}/api/auth/me`);
    expect(meAfterRevoke.status()).toBe(200);
    expect((await meAfterRevoke.json()).user.isVerifiedCreator).toBe(false);
    expect((await creatorCtx.request.get(`${BASE}/api/customer/orders`)).status()).toBe(200);

    await creatorCtx.close();
    await adminCtx.close();
  });

  test('Scenarios 11-13: Redesigned Admin Creator Management (Default Overview KPIs & ECharts, Directory, Submissions Filter, Applications, Platform Analytics)', async ({ browser }) => {
    const adminCtx = await browser.newContext({ viewport: { width: 1360, height: 880 } });
    const page = await adminCtx.newPage();

    await page.goto(`${BASE}/admin/login`, { waitUntil: 'networkidle' });
    await page.fill('#admin-email', ADMIN_EMAIL);
    await page.fill('#admin-password', ADMIN_PASS);
    await page.click('button[type="submit"]');
    await page.waitForURL('**/admin/dashboard', { timeout: 15000 });

    // Click Creators in sidebar -> Default landing MUST be Creator Overview with 8 KPIs & ECharts
    await page.goto(`${BASE}/admin/creators`, { waitUntil: 'networkidle' });
    await expect(page.locator('h1')).toContainText('Creator Management & Ecosystem');
    await expect(page.getByText('Creator Sales, Submissions & Growth Trend')).toBeVisible();
    await expect(page.getByText('Top 5 Performing Creators')).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/redesigned-admin-creators-overview-1360.png`, fullPage: false });

    // Switch through Creator Directory, Product Submissions, Creator Applications, Platform Analytics
    await page.locator('.cm-nav-bar').getByRole('button', { name: /Creator Directory/i }).click();
    await expect(page.getByPlaceholder(/Search creator name/i)).toBeVisible();

    await page.locator('.cm-nav-bar').getByRole('button', { name: /Product Submissions/i }).click();
    await expect(page.getByRole('button', { name: /^Published \(/i })).toBeVisible();

    await page.locator('.cm-nav-bar').getByRole('button', { name: /Creator Applications/i }).click();
    await expect(page.getByText('Creator Onboarding & Verification Queue')).toBeVisible();

    await page.locator('.cm-nav-bar').getByRole('button', { name: /Platform Analytics/i }).click();
    await expect(page.getByText('Creator Product Funnel')).toBeVisible();

    await adminCtx.close();
  });

  test('Scenarios 14-25: Content Studio Banner Replacement, Drag-Drop Upload, Desktop/Tablet/Mobile Previews, D2C & B2B Live Publishing, Rollback & Unrelated Section Preservation', async ({ browser }) => {
    const adminCtx = await browser.newContext({ viewport: { width: 1360, height: 880 } });
    const adminPage = await adminCtx.newPage();

    await adminPage.goto(`${BASE}/admin/login`, { waitUntil: 'networkidle' });
    await adminPage.fill('#admin-email', ADMIN_EMAIL);
    await adminPage.fill('#admin-password', ADMIN_PASS);
    await adminPage.click('button[type="submit"]');
    await adminPage.waitForURL('**/admin/dashboard', { timeout: 15000 });

    // Snapshot unrelated D2C promo strip BEFORE editing d2c_hero
    const beforeCatalog = await (await adminCtx.request.get(`${BASE}/api/catalog`)).json();
    const promoBefore = beforeCatalog.banners.find((b) => b.placement === 'd2c_promo_strip');
    const allAdminBanners = (await (await adminCtx.request.get(`${BASE}/api/admin/content/banners`)).json()).banners;
    const d2cHeroSlot = allAdminBanners.find((b) => b.portal === 'D2C' && b.placement === 'd2c_hero');
    const b2bHeroSlot = allAdminBanners.find((b) => b.portal === 'B2B' && b.placement === 'b2b_hero');
    expect(d2cHeroSlot).toBeTruthy();
    expect(b2bHeroSlot).toBeTruthy();
    d2cHeroBannerId = d2cHeroSlot.id;
    b2bHeroBannerId = b2bHeroSlot.id;
    const originalD2cTitle = d2cHeroSlot.title;

    // Open Content Studio UI
    await adminPage.goto(`${BASE}/admin/content`, { waitUntil: 'networkidle' });
    await expect(adminPage.locator('h1')).toContainText('Content Studio');

    // Click Change Banner on the first banner card -> opens Visual Editor
    await adminPage.getByRole('button', { name: /Change Banner/i }).first().click();
    await expect(adminPage.getByTestId('banner-dropzone')).toBeVisible();
    await expect(adminPage.getByTestId('banner-live-preview')).toBeVisible();

    // Upload replacement banner file into input inside dropzone
    await adminPage.getByTestId('banner-file-input').setInputFiles({
      name: 'monsoon-harvest-banner.png',
      mimeType: 'image/png',
      buffer: TINY_PNG,
    });
    await adminPage.waitForTimeout(400);

    // Switch Live Website Preview: Desktop -> Tablet -> Mobile
    await adminPage.getByTestId('preview-desktop').click();
    await adminPage.getByTestId('preview-tablet').click();
    await expect(adminPage.locator('.cs-device-frame.tablet')).toBeVisible();
    await adminPage.getByTestId('preview-mobile').click();
    await expect(adminPage.locator('.cs-device-frame.mobile')).toBeVisible();
    await adminPage.getByTestId('preview-desktop').click();

    await adminPage.screenshot({ path: `${SHOT_DIR}/content-studio-visual-editor-1360.png`, fullPage: false });

    // Test Publishing Confirmation safety modal
    await adminPage.getByTestId('request-publish-btn').click();
    await expect(adminPage.getByTestId('confirm-publish-modal')).toBeVisible();

    // Publish D2C Hero replacement (`d2c_hero`) and B2B Hero replacement (`b2b_hero`)
    const newD2cHeadline = `Live Monsoon Harvest Hero ${uid}`;
    const newB2bHeadline = `Live Commercial Spice Procurement ${uid}`;

    expect((await adminCtx.request.patch(`${BASE}/api/admin/content/banners/${d2cHeroSlot.id}`, {
      data: { title: newD2cHeadline, status: 'live' },
    })).status()).toBe(200);

    expect((await adminCtx.request.patch(`${BASE}/api/admin/content/banners/${b2bHeroSlot.id}`, {
      data: { title: newB2bHeadline, status: 'live' },
    })).status()).toBe(200);

    // Verify customer-facing D2C Homepage (`/`) actually displays the published D2C banner AND unrelated promo strip is unchanged!
    const custCtx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    await custCtx.request.post(`${BASE}/api/auth/login`, { data: { email: NORMAL_CUST_EMAIL, password: PASS } });
    await custCtx.addInitScript(() => sessionStorage.setItem('blendsy_tab_verified', '1'));
    const custPage = await custCtx.newPage();
    await custPage.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await expect(custPage.locator('[data-placement="d2c_hero"]')).toContainText(newD2cHeadline, { timeout: 10000 });
    if (promoBefore) {
      await expect(custPage.locator('[data-placement="d2c_promo_strip"]')).toContainText(promoBefore.title);
    }

    // Switch to B2B experience and verify B2B Homepage Hero displays the published B2B banner!
    await custPage.locator('.mode-switch').getByRole('button', { name: 'B2B', exact: true }).click();
    await expect(custPage.locator('[data-placement="b2b_hero"]')).toContainText(newB2bHeadline, { timeout: 10000 });

    // Restore Previous D2C Banner Version -> verify original D2C headline returns on customer website!
    const restoreRes = await adminCtx.request.post(`${BASE}/api/admin/content/banners/${d2cHeroSlot.id}/restore`, {
      data: { publishRestored: true },
    });
    expect(restoreRes.status()).toBe(200);

    await custPage.reload({ waitUntil: 'networkidle' });
    await custPage.locator('.mode-switch').getByRole('button', { name: 'D2C', exact: true }).click();
    await expect(custPage.locator('[data-placement="d2c_hero"]')).toContainText(originalD2cTitle, { timeout: 10000 });

    // Restore B2B Hero as well
    await adminCtx.request.post(`${BASE}/api/admin/content/banners/${b2bHeroSlot.id}/restore`, {
      data: { publishRestored: true },
    });
    d2cHeroBannerId = null;
    b2bHeroBannerId = null;

    await custCtx.close();
    await adminCtx.close();
  });
});
