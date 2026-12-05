import { test, expect } from '@playwright/test';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4005';
const ADMIN_EMAIL = 'admin@blendsy.in';
const ADMIN_PASS = 'BlendsyAdmin@2026';
const DB_PATH = path.resolve(process.cwd(), 'server', 'data', 'blendsy.db');
const SHOT_DIR = 'C:/Users/zudee/.gemini/antigravity/brain/f79660bc-1319-478d-9954-454ee044faac/scratch';

const unique = Date.now().toString().slice(-5);
const STAFF_EMAIL = `rbac.staff.${unique}@blendsy.in`;
const STAFF_PASS = 'StaffPass@2026';
const STAFF_NAME = `Riya Verma ${unique}`;

let createdStaffId = null;
let createdEmpId = '';
let createdTaskId = null;

test.describe.serial('BLENDSY Staff Management & RBAC — 9-Scenario E2E Verification', () => {
  test.afterAll(async ({ request }) => {
    if (!createdStaffId) return;
    try {
      await request.post(`${BASE}/api/admin/auth/login`, {
        data: { email: ADMIN_EMAIL, password: ADMIN_PASS },
      });
      await request.delete(`${BASE}/api/admin/staff/${createdStaffId}`);
    } catch {
      // Best-effort cleanup
    }
  });

  test('Scenarios 1-9: Complete Staff Lifecycle, RBAC Enforcement, Immediate Updates, Revocation & Audit', async ({ browser }) => {
    const adminCtx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const adminPage = await adminCtx.newPage();

    // -----------------------------------------------------------------------
    // SCENARIO 1: Admin logs in, opens Staff Management, creates staff & task
    // -----------------------------------------------------------------------
    await adminPage.goto(`${BASE}/admin/login`, { waitUntil: 'networkidle' });
    await adminPage.fill('#admin-email', ADMIN_EMAIL);
    await adminPage.fill('#admin-password', ADMIN_PASS);
    await adminPage.click('button[type="submit"]');
    await adminPage.waitForURL('**/admin/dashboard', { timeout: 15000 });

    await adminPage.goto(`${BASE}/admin/staff`, { waitUntil: 'networkidle' });
    await expect(adminPage.locator('h1')).toContainText('Staff Management & RBAC');

    // Create staff account with ONLY products.view and orders.view
    const createRes = await adminCtx.request.post(`${BASE}/api/admin/staff`, {
      data: {
        name: STAFF_NAME,
        email: STAFF_EMAIL,
        password: STAFF_PASS,
        phone: '+91 98200 11223',
        department: 'Order Fulfilment',
        designation: 'Fulfilment Associate',
        permissions: {
          products: { view: true, create: false, edit: false, delete: false, export: false },
          orders: { view: true, create: false, edit: false, delete: false, export: false },
        },
      },
    });
    expect(createRes.status()).toBe(201);
    const created = await createRes.json();
    createdStaffId = created.id;
    createdEmpId = created.employeeId;
    expect(createdEmpId).toMatch(/^EMP-\d{4}-\d{3}$/);

    // Assign a task to the staff member
    const taskRes = await adminCtx.request.post(`${BASE}/api/admin/staff/${createdStaffId}/tasks`, {
      data: {
        title: 'Verify morning D2C spice dispatch labels',
        priority: 'High',
        dueDate: '2026-12-10',
      },
    });
    expect(taskRes.status()).toBe(201);
    createdTaskId = (await taskRes.json()).id;

    // Reload Staff Management UI to verify new employee appears and capture screenshot
    await adminPage.reload({ waitUntil: 'networkidle' });
    await expect(adminPage.locator('table')).toContainText(STAFF_NAME);
    await expect(adminPage.locator('table')).toContainText(createdEmpId);
    await adminPage.screenshot({ path: `${SHOT_DIR}/admin-staff-management-1280.png`, fullPage: false });

    // -----------------------------------------------------------------------
    // SCENARIO 2: Staff logs in independently via /admin/staff-login using Employee ID
    // -----------------------------------------------------------------------
    const staffCtx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const staffPage = await staffCtx.newPage();

    await staffPage.goto(`${BASE}/admin/staff-login`, { waitUntil: 'networkidle' });
    await expect(staffPage.locator('h1')).toContainText('Blendsy Staff Workspace');
    await staffPage.fill('#admin-email', createdEmpId);
    await staffPage.fill('#admin-password', STAFF_PASS);
    await staffPage.click('button[type="submit"]');
    await staffPage.waitForURL('**/admin/staff-dashboard', { timeout: 15000 });

    // -----------------------------------------------------------------------
    // SCENARIO 3: Staff sees ONLY authorized modules & personalized Staff Dashboard
    // -----------------------------------------------------------------------
    await expect(staffPage.locator('h1')).toContainText(`Welcome back, ${STAFF_NAME}`);
    await expect(staffPage.locator('main')).toContainText('Verify morning D2C spice dispatch labels');
    await expect(staffPage.locator('main')).toContainText(createdEmpId);

    const navText = await staffPage.locator('nav.admin-nav').innerText();
    expect(navText).toContain('My Workspace');
    expect(navText).toContain('Orders');
    expect(navText).toContain('Products');
    expect(navText).not.toContain('Staff & Permissions');
    expect(navText).not.toContain('Revenue Analytics');
    expect(navText).not.toContain('Reports & Exports');
    expect(navText).not.toContain('Settings');

    // Capture desktop & mobile screenshots + check zero horizontal overflow
    await staffPage.screenshot({ path: `${SHOT_DIR}/staff-dashboard-1280.png`, fullPage: false });
    const overflow1280 = await staffPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
    expect(overflow1280).toBe(false);

    await staffPage.setViewportSize({ width: 390, height: 844 });
    await staffPage.waitForTimeout(200);
    await staffPage.screenshot({ path: `${SHOT_DIR}/staff-dashboard-390.png`, fullPage: false });
    const overflow390 = await staffPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
    expect(overflow390).toBe(false);
    await staffPage.setViewportSize({ width: 1280, height: 820 });

    // -----------------------------------------------------------------------
    // SCENARIO 4: Staff attempts to access unauthorized pages via direct URL
    // -----------------------------------------------------------------------
    await staffPage.goto(`${BASE}/admin/staff`, { waitUntil: 'networkidle' });
    await expect(staffPage.getByTestId('access-restricted')).toBeVisible();

    await staffPage.goto(`${BASE}/admin/revenue`, { waitUntil: 'networkidle' });
    await expect(staffPage.getByTestId('access-restricted')).toBeVisible();

    // -----------------------------------------------------------------------
    // SCENARIO 5: Staff attempts unauthorized API requests directly (must get 403)
    // -----------------------------------------------------------------------
    const staffApiOverview = await staffCtx.request.get(`${BASE}/api/admin/staff/overview`);
    expect(staffApiOverview.status()).toBe(403);

    const staffApiCreateProduct = await staffCtx.request.post(`${BASE}/api/admin/products`, {
      data: { name: 'Unauthorized Spice', price: 100 },
    });
    expect(staffApiCreateProduct.status()).toBe(403);

    const staffApiDeleteProduct = await staffCtx.request.delete(`${BASE}/api/admin/products/1`);
    expect(staffApiDeleteProduct.status()).toBe(403);

    const staffApiSelfEscalate = await staffCtx.request.patch(`${BASE}/api/admin/staff/${createdStaffId}`, {
      data: { permissions: { staff_management: { view: true, edit: true } } },
    });
    expect(staffApiSelfEscalate.status()).toBe(403);

    // Authorized endpoints MUST succeed (200)
    expect((await staffCtx.request.get(`${BASE}/api/admin/orders`)).status()).toBe(200);
    expect((await staffCtx.request.get(`${BASE}/api/admin/products`)).status()).toBe(200);

    // Staff updates their own assigned task (allowed & logged)
    const selfTaskPatch = await staffCtx.request.patch(`${BASE}/api/admin/staff/me/tasks/${createdTaskId}`, {
      data: { status: 'Completed' },
    });
    expect(selfTaskPatch.status()).toBe(200);

    // -----------------------------------------------------------------------
    // SCENARIO 6: Admin modifies permissions (removes orders.view, adds products.edit)
    // -----------------------------------------------------------------------
    const patchPermRes = await adminCtx.request.patch(`${BASE}/api/admin/staff/${createdStaffId}`, {
      data: {
        permissions: {
          products: { view: true, create: false, edit: true, delete: false, export: false },
          orders: { view: false, create: false, edit: false, delete: false, export: false },
        },
      },
    });
    expect(patchPermRes.status()).toBe(200);

    // -----------------------------------------------------------------------
    // SCENARIO 7: Staff access updates IMMEDIATELY without re-login
    // -----------------------------------------------------------------------
    const ordersAfterRevoke = await staffCtx.request.get(`${BASE}/api/admin/orders`);
    expect(ordersAfterRevoke.status()).toBe(403);

    const meAfterUpdate = await staffCtx.request.get(`${BASE}/api/admin/auth/me`);
    expect(meAfterUpdate.status()).toBe(200);
    const meJson = await meAfterUpdate.json();
    expect(meJson.admin.permissions.products.edit).toBe(true);
    expect(meJson.admin.permissions.orders.view).toBe(false);

    await staffPage.goto(`${BASE}/admin/orders`, { waitUntil: 'networkidle' });
    await expect(staffPage.getByTestId('access-restricted')).toBeVisible();

    // -----------------------------------------------------------------------
    // SCENARIO 8: Admin deactivates account -> Immediate session revocation (401)
    // -----------------------------------------------------------------------
    const deactivateRes = await adminCtx.request.patch(`${BASE}/api/admin/staff/${createdStaffId}`, {
      data: { active: false },
    });
    expect(deactivateRes.status()).toBe(200);

    // Existing staff session must immediately receive 401
    const meAfterDeactivate = await staffCtx.request.get(`${BASE}/api/admin/auth/me`);
    expect(meAfterDeactivate.status()).toBe(401);

    const productsAfterDeactivate = await staffCtx.request.get(`${BASE}/api/admin/products`);
    expect(productsAfterDeactivate.status()).toBe(401);

    // Attempting to re-login while deactivated must return 401
    const reloginRes = await staffCtx.request.post(`${BASE}/api/admin/auth/staff-login`, {
      data: { identifier: createdEmpId, password: STAFF_PASS },
    });
    expect(reloginRes.status()).toBe(401);

    // -----------------------------------------------------------------------
    // SCENARIO 9: Audit Log & Login History verified directly in SQLite
    // -----------------------------------------------------------------------
    const db = new DatabaseSync(DB_PATH);
    const auditActions = db
      .prepare('SELECT action FROM admin_audit_logs WHERE entity_id = ? OR admin_id = ?')
      .all(String(createdStaffId), createdStaffId)
      .map((r) => r.action);
    expect(auditActions).toContain('CREATE_STAFF');
    expect(auditActions).toContain('STAFF_LOGIN');
    expect(auditActions).toContain('STAFF_UPDATE_TASK');
    expect(auditActions).toContain('UPDATE_STAFF_PERMISSIONS');
    expect(auditActions).toContain('DEACTIVATE_STAFF');

    const loginStatuses = db
      .prepare('SELECT status FROM staff_login_history WHERE admin_id = ?')
      .all(createdStaffId)
      .map((r) => r.status);
    expect(loginStatuses).toContain('success');
    expect(loginStatuses).toContain('blocked_inactive');
    db.close();

    await staffCtx.close();
    await adminCtx.close();
  });
});
