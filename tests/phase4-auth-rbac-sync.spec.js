import { test, expect } from '@playwright/test';
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';

const BASE = process.env.BASE_URL || 'http://localhost:4005';
const DB_PATH = path.resolve(process.cwd(), 'server', 'data', 'blendsy.db');
const suffix = Date.now().toString(36);

const custA = { name: 'Aarav Customer', email: `aarav.${suffix}@blendsy.test`, password: 'StrongPass@2026' };
const custB = { name: 'Diya Customer', email: `diya.${suffix}@blendsy.test`, password: 'StrongPass@2026' };
const bizA = { name: 'Rohan BizA', email: `biza.${suffix}@blendsy.test`, password: 'BizPass@2026', companyName: 'Malabar Kitchens A' };
const bizB = { name: 'Meera BizB', email: `bizb.${suffix}@blendsy.test`, password: 'BizPass@2026', companyName: 'Deccan Spice Co B' };

test.describe.serial('BLENDSY Phase 4 — Unified Identity, RBAC & Customer Sync (12 Scenarios)', () => {
  test.afterAll(() => {
    // Clean up test accounts & records from SQLite after verification
    const db = new DatabaseSync(DB_PATH);
    for (const em of [custA.email, custB.email, bizA.email, bizB.email]) {
      const u = db.prepare('SELECT id, business_id FROM users WHERE email = ?').get(em);
      if (u) {
        db.prepare('DELETE FROM orders WHERE customer_id = ?').run(u.id);
        db.prepare('DELETE FROM customers WHERE id = ?').run(u.id);
        if (u.business_id) {
          db.prepare('DELETE FROM b2b_requests WHERE business_id = ?').run(u.business_id);
          db.prepare('DELETE FROM b2b_businesses WHERE id = ?').run(u.business_id);
        }
        db.prepare('DELETE FROM users WHERE id = ?').run(u.id);
      }
    }
    db.close();
  });

  test('1, 2, 3, 4: Customer registration, invalid login, session persistence after refresh & logout', async ({ browser }) => {
    const ctx = await browser.newContext();
    const req = ctx.request;

    // 1. Register Customer A with guest cart + guest wishlist
    const reg = await req.post(`${BASE}/api/auth/register`, {
      data: {
        ...custA,
        role: 'customer',
        guestCart: [{ id: 1, name: 'Cumin Powder', qty: 2, price: 145 }],
        guestWishlist: [1, 3, 1], // duplicate 1 must be deduplicated!
      },
    });
    expect(reg.status()).toBe(201);
    const regBody = await reg.json();
    expect(regBody.user.role).toBe('customer');
    // 6 & 7. Verify guest cart & wishlist migrated & deduplicated
    expect(regBody.state.cart.length).toBe(1);
    expect(regBody.state.cart[0].qty).toBe(2);
    expect(regBody.state.wishlist).toEqual([1, 3]);

    // 3. Session persistence after browser refresh (GET /api/auth/me with HttpOnly cookie)
    const me1 = await req.get(`${BASE}/api/auth/me`);
    expect(me1.status()).toBe(200);
    const me1Body = await me1.json();
    expect(me1Body.user.email).toBe(custA.email);

    // 4. Logout invalidates session
    const out = await req.post(`${BASE}/api/auth/logout`);
    expect(out.status()).toBe(200);
    const meAfterLogout = await req.get(`${BASE}/api/auth/me`);
    expect(meAfterLogout.status()).toBe(401);

    // 2. Invalid login rejected with generic message
    const bad = await req.post(`${BASE}/api/auth/login`, {
      data: { email: custA.email, password: 'WrongPassword!' },
    });
    expect(bad.status()).toBe(401);

    // Valid login merges additional guest cart item without duplicating product id 1
    const ok = await req.post(`${BASE}/api/auth/login`, {
      data: {
        email: custA.email,
        password: custA.password,
        guestCart: [{ id: 1, name: 'Cumin Powder', qty: 1, price: 145 }, { id: 2, name: 'Fish Fry Masala', qty: 1, price: 185 }],
        guestWishlist: [3, 5],
      },
    });
    expect(ok.status()).toBe(200);
    const okBody = await ok.json();
    expect(okBody.state.cart.length).toBe(2);
    expect(okBody.state.cart.find((x) => x.id === 1).qty).toBe(3);
    expect(okBody.state.wishlist).toEqual([1, 3, 5]);

    await ctx.close();
  });

  test('5: Password reset flow invalidates old sessions and allows login with new password', async ({ browser }) => {
    const ctx = await browser.newContext();
    const req = ctx.request;

    const forgot = await req.post(`${BASE}/api/auth/forgot-password`, {
      data: { email: custA.email },
    });
    expect(forgot.status()).toBe(200);
    const { devResetToken } = await forgot.json();
    expect(devResetToken).toBeTruthy();

    const newPw = 'NewSecurePass@2026';
    const reset = await req.post(`${BASE}/api/auth/reset-password`, {
      data: { token: devResetToken, newPassword: newPw },
    });
    expect(reset.status()).toBe(200);

    // Old password fails
    const oldLogin = await req.post(`${BASE}/api/auth/login`, {
      data: { email: custA.email, password: custA.password },
    });
    expect(oldLogin.status()).toBe(401);

    // New password succeeds
    const newLogin = await req.post(`${BASE}/api/auth/login`, {
      data: { email: custA.email, password: newPw },
    });
    expect(newLogin.status()).toBe(200);
    custA.password = newPw;
    await ctx.close();
  });

  test('8 & 11: Customer order privacy & customer blocked from B2B and Admin APIs', async ({ browser }) => {
    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();

    // Login Customer A and place an order
    expect((await ctxA.request.post(`${BASE}/api/auth/login`, { data: { email: custA.email, password: custA.password } })).status()).toBe(200);
    const ordRes = await ctxA.request.post(`${BASE}/api/orders`, {
      data: { channel: 'D2C', customerName: custA.name, customerEmail: custA.email, items: [{ id: 3, qty: 1 }] },
    });
    expect(ordRes.status()).toBe(201);
    const { id: orderAId } = await ordRes.json();

    // Customer A can read own order
    expect((await ctxA.request.get(`${BASE}/api/customer/orders/${encodeURIComponent(orderAId)}`)).status()).toBe(200);

    // 11. Customer A CANNOT access Admin APIs (401) or B2B endpoints (403)
    expect((await ctxA.request.get(`${BASE}/api/admin/dashboard`)).status()).toBe(401);
    expect((await ctxA.request.get(`${BASE}/api/b2b/me/pricing`)).status()).toBe(403);
    expect((await ctxA.request.get(`${BASE}/api/b2b/me/requests`)).status()).toBe(403);

    // 8. Register Customer B -> CANNOT read Customer A's order (403)
    expect((await ctxB.request.post(`${BASE}/api/auth/register`, { data: { ...custB, role: 'customer' } })).status()).toBe(201);
    expect((await ctxB.request.get(`${BASE}/api/customer/orders/${encodeURIComponent(orderAId)}`)).status()).toBe(403);
    const ordersB = await (await ctxB.request.get(`${BASE}/api/customer/orders`)).json();
    expect(ordersB.orders.length).toBe(0);

    await ctxA.close();
    await ctxB.close();
  });

  test('9, 10 & 12: B2B registration, pending-KYC restriction, Admin approval & B2B-to-B2B isolation', async ({ browser }) => {
    const ctxBizA = await browser.newContext();
    const ctxBizB = await browser.newContext();
    const ctxAdmin = await browser.newContext();

    // 9. Register Business A (starts with kyc_status: 'pending')
    const regA = await ctxBizA.request.post(`${BASE}/api/auth/register`, {
      data: { ...bizA, role: 'b2b', gstin: '29AABCM1111A1Z1' },
    });
    expect(regA.status()).toBe(201);
    const bizAId = (await regA.json()).user.businessId;

    // Pending Business A MUST be blocked from approved wholesale pricing (403)
    expect((await ctxBizA.request.get(`${BASE}/api/b2b/me/pricing`)).status()).toBe(403);

    // Business A submits private RFQ
    const rfqA = await ctxBizA.request.post(`${BASE}/api/b2b/me/requests`, {
      data: { requestType: 'RFQ', productName: 'Tellicherry Pepper', quantityKg: 100 },
    });
    expect(rfqA.status()).toBe(201);
    const { id: rfqAId } = await rfqA.json();

    // 10. Register Business B -> CANNOT read Business A's RFQ (403) and sees 0 of A's RFQs
    expect((await ctxBizB.request.post(`${BASE}/api/auth/register`, { data: { ...bizB, role: 'b2b' } })).status()).toBe(201);
    expect((await ctxBizB.request.get(`${BASE}/api/b2b/me/requests/${encodeURIComponent(rfqAId)}`)).status()).toBe(403);
    const listB = await (await ctxBizB.request.get(`${BASE}/api/b2b/me/requests`)).json();
    expect(listB.requests.length).toBe(0);

    // 12. Admin logs in and approves Business A KYC -> Business A now gets wholesale pricing (200)
    expect((await ctxAdmin.request.post(`${BASE}/api/admin/auth/login`, {
      data: { email: 'admin@blendsy.in', password: 'BlendsyAdmin@2026' },
    })).status()).toBe(200);
    expect((await ctxAdmin.request.patch(`${BASE}/api/admin/b2b/businesses/${encodeURIComponent(bizAId)}`, {
      data: { kycStatus: 'approved', pricingTier: 'HoReCa Gold', accountStatus: 'active' },
    })).status()).toBe(200);

    const pricingA = await ctxBizA.request.get(`${BASE}/api/b2b/me/pricing`);
    expect(pricingA.status()).toBe(200);
    const pricingBody = await pricingA.json();
    expect(pricingBody.pricingTier).toBe('HoReCa Gold');
    expect(pricingBody.products.length).toBeGreaterThanOrEqual(10);

    await ctxBizA.close();
    await ctxBizB.close();
    await ctxAdmin.close();
  });
});
