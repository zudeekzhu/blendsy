import { test, expect } from '@playwright/test';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4005';
const ADMIN_EMAIL = 'admin@blendsy.in';
const ADMIN_PASS = 'BlendsyAdmin@2026';
const DEMO_CREATOR_EMAIL = 'creator@blendsy.in';
const DEMO_CREATOR_PASS = 'BlendsyCreator@2026';
const SHOT_DIR = 'C:/Users/zudee/.gemini/antigravity/brain/f79660bc-1319-478d-9954-454ee044faac/scratch';

const uid = Date.now().toString().slice(-5);
const PASS = 'CommonLogin@2026';
const CUST_GMAIL = `blendsy.customer.${uid}@gmail.com`;
const PENDING_CREATOR_EMAIL = `pending.creator.${uid}@gmail.com`;
const REJECTED_CREATOR_EMAIL = `rejected.creator.${uid}@gmail.com`;
const DEACTIVATED_CREATOR_EMAIL = `deactivated.creator.${uid}@gmail.com`;

test.describe.serial('BLENDSY — Common Login & Role-Based Workspace Routing (All 12 Mandatory Scenarios)', () => {
  test('1. Login-First Gate: Unauthenticated visits to /, /creator, and /admin show Common Login Screen (no role dropdown, no guest bypass)', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const page = await ctx.newPage();

    for (const path of ['/', '/creator', '/admin']) {
      await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
      await expect(page.locator('.auth-card')).toBeVisible({ timeout: 10000 });
      await expect(page.getByRole('button', { name: /^Sign in$/i }).last()).toBeVisible();
      // Must NOT have a "Continue as guest" button or role dropdown on login
      await expect(page.getByText('Continue as guest')).toHaveCount(0);
      await expect(page.locator('.auth-card select')).toHaveCount(0);
    }

    await page.screenshot({ path: `${SHOT_DIR}/common-login-screen-1280.png`, fullPage: false });

    // Incorrect password check
    await page.locator('.auth-card input[type="email"]').fill(ADMIN_EMAIL);
    await page.locator('.auth-card input[type="password"]').fill('WrongPass123!');
    await page.locator('.auth-card button[type="submit"]').click();
    await expect(page.locator('.auth-error')).toContainText(/Invalid email or password/i);

    await ctx.close();
  });

  test('2. Admin Login -> /admin Portal -> Refresh Persistence -> Logout -> Verified Creator Login -> /creator Workspace -> Refresh -> Direct /admin Blocked', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const page = await ctx.newPage();

    // A. Authorized Admin login through common login screen
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.locator('.auth-card input[type="email"]').fill(ADMIN_EMAIL);
    await page.locator('.auth-card input[type="password"]').fill(ADMIN_PASS);
    await page.locator('.auth-card button[type="submit"]').click();

    await page.waitForURL('**/admin/dashboard', { timeout: 15000 });
    await expect(page.locator('.admin-sidebar')).toBeVisible();

    // Refresh keeps Admin inside /admin/dashboard
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page).toHaveURL(/\/admin\/dashboard/);
    await expect(page.locator('.admin-sidebar')).toBeVisible();

    // Logout from Admin -> returns cleanly to common login screen at /
    await page.locator('.admin-side-foot').getByRole('button', { name: /Sign out/i }).click();
    await expect(page.locator('.auth-card')).toBeVisible({ timeout: 10000 });

    // B. Approved, Verified Creator login through the SAME common login screen
    await page.locator('.auth-card input[type="email"]').fill(DEMO_CREATOR_EMAIL);
    await page.locator('.auth-card input[type="password"]').fill(DEMO_CREATOR_PASS);
    await page.locator('.auth-card button[type="submit"]').click();

    await page.waitForURL('**/creator', { timeout: 15000 });
    await expect(page.getByText('VERIFIED BLENDSY CREATOR')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('aside.sidebar')).toContainText('CREATOR WORKSPACE');

    // Refresh keeps Creator inside /creator workspace
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page).toHaveURL(/\/creator/);
    await expect(page.getByText('VERIFIED BLENDSY CREATOR')).toBeVisible({ timeout: 10000 });

    // Creator trying to directly open /admin is blocked & shown the Admin login prompt + API returns 401
    await page.goto(`${BASE}/admin`, { waitUntil: 'networkidle' });
    await expect(page.locator('.auth-card')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.admin-sidebar')).toHaveCount(0);
    expect((await ctx.request.get(`${BASE}/api/admin/dashboard`)).status()).toBe(401);

    // Return to /creator and logout -> returns cleanly to common login screen
    await page.goto(`${BASE}/creator`, { waitUntil: 'networkidle' });
    await page.locator('aside.sidebar').getByRole('button', { name: /Sign out/i }).click();
    await expect(page.locator('.auth-card')).toBeVisible({ timeout: 10000 });

    await ctx.close();
  });

  test('3. Ordinary Customer Gmail Login -> D2C Homepage -> Direct /admin & /creator Blocked -> Pending, Rejected & Deactivated Creators Blocked + Data Preserved', async ({ browser }) => {
    const adminCtx = await browser.newContext();
    expect((await adminCtx.request.post(`${BASE}/api/admin/auth/login`, { data: { email: ADMIN_EMAIL, password: ADMIN_PASS } })).status()).toBe(200);

    // Create ordinary customer with a Gmail address + place an order to verify data preservation
    const custApiCtx = await browser.newContext();
    expect((await custApiCtx.request.post(`${BASE}/api/auth/register`, {
      data: { name: `Priya Customer ${uid}`, email: CUST_GMAIL, password: PASS },
    })).status()).toBe(201);
    expect((await custApiCtx.request.post(`${BASE}/api/orders`, {
      data: { channel: 'D2C', customerName: `Priya Customer ${uid}`, customerEmail: CUST_GMAIL, items: [{ id: 3, qty: 1 }] },
    })).status()).toBe(201);
    await custApiCtx.close();

    // Login via UI common login screen as ordinary Gmail customer
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const page = await ctx.newPage();
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.locator('.auth-card input[type="email"]').fill(CUST_GMAIL);
    await page.locator('.auth-card input[type="password"]').fill(PASS);
    await page.locator('.auth-card button[type="submit"]').click();

    await expect(page.locator('aside.sidebar')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('aside.sidebar')).not.toContainText('CREATOR WORKSPACE');
    await expect(page.locator('.mode-switch').getByRole('button', { name: 'Creator', exact: true })).toHaveCount(0);

    // Refresh keeps customer on D2C homepage
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.locator('aside.sidebar')).toBeVisible();

    // Direct /admin and /creator URL access blocked for customer -> shows Login screen so they can sign in with Admin/Creator email!
    await page.goto(`${BASE}/admin`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.auth-card')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.admin-sidebar')).toHaveCount(0);

    await page.goto(`${BASE}/creator`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.auth-card')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('aside.sidebar')).toHaveCount(0);

    // Backend API protection confirmed
    expect((await ctx.request.get(`${BASE}/api/admin/dashboard`)).status()).toBe(401);
    expect((await ctx.request.get(`${BASE}/api/creator/workspace`)).status()).toBe(403);

    // Customer's order history is preserved
    const ordData = await (await ctx.request.get(`${BASE}/api/customer/orders`)).json();
    expect(ordData.orders.length).toBeGreaterThanOrEqual(1);
    await ctx.close();

    // Test Pending, Rejected, and Deactivated Creator accounts — NONE may enter /creator or /api/creator/workspace!
    const statuses = [
      { email: PENDING_CREATOR_EMAIL, approvalStatus: 'pending', accountStatus: 'active' },
      { email: REJECTED_CREATOR_EMAIL, approvalStatus: 'rejected', accountStatus: 'active' },
      { email: DEACTIVATED_CREATOR_EMAIL, approvalStatus: 'approved', accountStatus: 'deactivated' },
    ];

    for (const st of statuses) {
      const c = await browser.newContext();
      expect((await c.request.post(`${BASE}/api/auth/register`, {
        data: { name: `Creator ${st.approvalStatus}`, email: st.email, password: PASS },
      })).status()).toBe(201);

      const crRes = await adminCtx.request.post(`${BASE}/api/admin/creators`, {
        data: { name: `Creator ${st.approvalStatus}`, email: st.email, approvalStatus: st.approvalStatus, verifiedEmail: true, sendInvite: false },
      });
      expect(crRes.status()).toBe(201);
      const { id: cid } = await crRes.json();

      if (st.accountStatus === 'deactivated') {
        expect((await adminCtx.request.patch(`${BASE}/api/admin/creators/${encodeURIComponent(cid)}`, {
          data: { accountStatus: 'deactivated' },
        })).status()).toBe(200);
      }

      // Login via common /api/auth/login -> must route to customer (/), NOT creator (/creator), and /api/creator/workspace -> 403!
      const loginRes = await c.request.post(`${BASE}/api/auth/login`, {
        data: { email: st.email, password: PASS },
      });
      expect(loginRes.status()).toBe(200);
      const loginJson = await loginRes.json();
      expect(loginJson.accountType).toBe('customer');
      expect(loginJson.redirectTo).toBe('/');
      expect(loginJson.user.isVerifiedCreator).toBe(false);
      expect((await c.request.get(`${BASE}/api/creator/workspace`)).status()).toBe(403);
      await c.close();
    }

    await adminCtx.close();
  });
});
