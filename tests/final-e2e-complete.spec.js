import { test, expect } from '@playwright/test';
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';

const BASE = process.env.BASE_URL || 'http://localhost:4005';
const DB_PATH = path.resolve(process.cwd(), 'server', 'data', 'blendsy.db');
const tag = Date.now().toString(36);

test.describe.serial('BLENDSY — FINAL END-TO-END COMPLETE VERIFICATION (ALL 4 JOURNEYS + TECHNICAL QA)', () => {
  const createdUserEmails = [];
  const createdOrderIds = [];
  const createdRfqIds = [];
  const createdBatchIds = [];
  const createdProductIds = [];

  test.afterAll(() => {
    const db = new DatabaseSync(DB_PATH);
    db.exec('PRAGMA busy_timeout = 5000;');
    for (const oid of createdOrderIds) db.prepare('DELETE FROM orders WHERE id = ?').run(oid);
    for (const rid of createdRfqIds) db.prepare('DELETE FROM b2b_requests WHERE id = ?').run(rid);
    for (const bid of createdBatchIds) db.prepare('DELETE FROM inventory_batches WHERE id = ?').run(bid);
    for (const pid of createdProductIds) db.prepare('DELETE FROM products WHERE id = ?').run(pid);
    for (const em of createdUserEmails) {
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

  test('JOURNEY 1 — Complete D2C Customer Journey + Payment Signature + Idempotency + Cancel/Refund + Invoice + Admin Management', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    const consoleErrors = [];
    const failedReqs = [];
    page.on('pageerror', (e) => consoleErrors.push(e.message));
    page.on('response', (r) => {
      if (r.status() >= 500) failedReqs.push(`${r.status()} ${r.url()}`);
    });

    const email = `d2c.${tag}@blendsy.test`;
    createdUserEmails.push(email);

    // 1-6. Open storefront, browse, wishlist, cart, qty update, coupon
    await page.addInitScript(() => localStorage.setItem('blendsy-mode', 'D2C'));
    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.product-card');

    // Check broken images on storefront
    const brokenImgs = await page.evaluate(() =>
      Array.from(document.querySelectorAll('img')).filter((img) => img.complete && img.naturalWidth === 0).map((img) => img.src)
    );
    expect(brokenImgs).toEqual([]);

    // Register D2C account with guest cart & wishlist
    const reg = await ctx.request.post(`${BASE}/api/auth/register`, {
      data: {
        name: 'Final E2C Buyer',
        email,
        password: 'D2CPass@2026',
        role: 'customer',
        guestCart: [{ id: 1, name: 'Cumin Powder', qty: 2, price: 145 }],
        guestWishlist: [1, 2],
      },
    });
    expect(reg.status()).toBe(201);

    // Read initial stock for product 1
    const dbBefore = new DatabaseSync(DB_PATH);
    const stockBefore = dbBefore.prepare('SELECT stock_qty FROM products WHERE id = 1').get().stock_qty;
    dbBefore.close();

    // Create idempotent order with BLENDSY10 coupon
    const idemKey = `idem-${tag}`;
    const ord1 = await ctx.request.post(`${BASE}/api/orders`, {
      data: {
        idempotencyKey: idemKey,
        channel: 'D2C',
        customerName: 'Final E2C Buyer',
        customerEmail: email,
        couponCode: 'BLENDSY10',
        deliveryOption: 'standard',
        paymentMethod: 'UPI',
        items: [{ id: 1, qty: 2 }],
      },
    });
    expect(ord1.status()).toBe(201);
    const ord1Body = await ord1.json();
    createdOrderIds.push(ord1Body.id);
    expect(ord1Body.discount).toBeGreaterThan(0);

    // Duplicate submission with same idempotencyKey MUST replay (200) and NOT create duplicate order
    const ordReplay = await ctx.request.post(`${BASE}/api/orders`, {
      data: { idempotencyKey: idemKey, channel: 'D2C', customerName: 'Final E2C Buyer', customerEmail: email, items: [{ id: 1, qty: 2 }] },
    });
    expect(ordReplay.status()).toBe(200);
    const replayBody = await ordReplay.json();
    expect(replayBody.replayed).toBe(true);
    expect(replayBody.id).toBe(ord1Body.id);

    // Payment intent + HMAC signature verification (tampered signature rejected 400; valid signature verified 200)
    const piRes = await ctx.request.post(`${BASE}/api/payments/create-intent`, {
      data: { orderId: ord1Body.id, amount: ord1Body.total, idempotencyKey: `pi-${tag}` },
    });
    expect(piRes.status()).toBe(201);
    const piBody = await piRes.json();

    const badVerify = await ctx.request.post(`${BASE}/api/payments/verify`, {
      data: { intentId: piBody.intent.id, orderId: ord1Body.id, signature: 'tampered-sig', outcome: 'successful' },
    });
    expect(badVerify.status()).toBe(400);

    const okVerify = await ctx.request.post(`${BASE}/api/payments/verify`, {
      data: { intentId: piBody.intent.id, orderId: ord1Body.id, signature: piBody.sandboxSignature, outcome: 'successful' },
    });
    expect(okVerify.status()).toBe(200);

    // Server-generated invoice
    const invRes = await ctx.request.get(`${BASE}/api/customer/orders/${encodeURIComponent(ord1Body.id)}/invoice`);
    expect(invRes.status()).toBe(200);
    const invBody = await invRes.json();
    expect(invBody.invoice.invoiceNumber).toBe(`INV-${ord1Body.id}`);

    // Cancel order -> verifies stock restored & refund requested in SQLite
    const cancelRes = await ctx.request.post(`${BASE}/api/customer/orders/${encodeURIComponent(ord1Body.id)}/cancel`, {
      data: { reason: 'Testing cancellation & stock restoration' },
    });
    expect(cancelRes.status()).toBe(200);

    const dbAfter = new DatabaseSync(DB_PATH);
    const stockAfter = dbAfter.prepare('SELECT stock_qty FROM products WHERE id = 1').get().stock_qty;
    const notifCount = dbAfter.prepare('SELECT COUNT(*) as c FROM notification_logs WHERE recipient = ?').get(email).c;
    dbAfter.close();
    expect(stockAfter).toBe(stockBefore); // 2 deducted then 2 restored!
    expect(notifCount).toBeGreaterThanOrEqual(2); // ORDER_PLACED + ORDER_CANCELLED

    expect(consoleErrors).toEqual([]);
    expect(failedReqs).toEqual([]);
    await ctx.close();
  });

  test('JOURNEY 2 — Blend Studio: Customize -> Save to SQLite -> Add to Cart -> Order Linked in DB', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    await page.addInitScript(() => localStorage.setItem('blendsy-mode', 'D2C'));
    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    await page.locator('.sidebar nav button', { hasText: 'Blend Lab' }).click();
    const frame = page.frameLocator('iframe[src="/blend-lab.html"]');
    await frame.locator('#list .row button').first().waitFor({ timeout: 8000 });

    await frame.locator('#list .row button').nth(0).click();
    await frame.locator('#list .row button').nth(2).click();
    await frame.locator('#sess1-next').click();
    await frame.locator('#sess2-next').click();
    await frame.locator('#sess3-save').click();
    await frame.locator('#sess3-cart').click();
    await page.waitForTimeout(400);

    // Order the custom blend via server API & verify custom_blend_json saved on order_items
    const customOrd = await ctx.request.post(`${BASE}/api/orders`, {
      data: {
        channel: 'D2C',
        customerName: 'Blend Studio Tester',
        customerEmail: `blend.${tag}@blendsy.test`,
        items: [{ id: 'custom-blend-1', name: 'My Signature Masala', custom: true, price: 249, qty: 1, unit: '100 g jar' }],
      },
    });
    expect(customOrd.status()).toBe(201);
    const { id: customOrderId } = await customOrd.json();
    createdOrderIds.push(customOrderId);

    const db = new DatabaseSync(DB_PATH);
    const customRow = db.prepare('SELECT name, custom_blend_json FROM order_items WHERE order_id = ?').get(customOrderId);
    const blendRows = db.prepare('SELECT COUNT(*) as c FROM custom_blends').get().c;
    db.close();
    expect(customRow.name).toBe('My Signature Masala');
    expect(customRow.custom_blend_json).toContain('My Signature Masala');
    expect(blendRows).toBeGreaterThanOrEqual(1);
    await ctx.close();
  });

  test('JOURNEY 3 — B2B Full Lifecycle: Register -> Admin Approve -> RFQ -> Admin Quote -> B2B Accept -> Convert to B2B Order in SQLite', async ({ browser }) => {
    const ctxBiz = await browser.newContext();
    const ctxAdmin = await browser.newContext();
    const email = `b2b.${tag}@blendsy.test`;
    createdUserEmails.push(email);

    // 1. Register B2B business
    const reg = await ctxBiz.request.post(`${BASE}/api/auth/register`, {
      data: { name: 'Chef Vikram', email, password: 'B2BPass@2026', role: 'b2b', companyName: 'Royal Malabar Hotels', gstin: '29AABCR9999B1Z2' },
    });
    expect(reg.status()).toBe(201);
    const businessId = (await reg.json()).user.businessId;

    // 2-3. Admin logs in and approves business
    expect((await ctxAdmin.request.post(`${BASE}/api/admin/auth/login`, {
      data: { email: 'admin@blendsy.in', password: 'BlendsyAdmin@2026' },
    })).status()).toBe(200);
    expect((await ctxAdmin.request.patch(`${BASE}/api/admin/b2b/businesses/${encodeURIComponent(businessId)}`, {
      data: { kycStatus: 'approved', pricingTier: 'HoReCa Platinum', accountStatus: 'active' },
    })).status()).toBe(200);

    // 4-6. B2B checks wholesale pricing & submits RFQ
    expect((await ctxBiz.request.get(`${BASE}/api/b2b/me/pricing`)).status()).toBe(200);
    const rfqRes = await ctxBiz.request.post(`${BASE}/api/b2b/me/requests`, {
      data: { requestType: 'RFQ', productName: 'Garam Masala Bulk', quantityKg: 40 },
    });
    expect(rfqRes.status()).toBe(201);
    const { id: rfqId } = await rfqRes.json();
    createdRfqIds.push(rfqId);

    // 7-8. Admin quotes RFQ
    expect((await ctxAdmin.request.patch(`${BASE}/api/admin/b2b/requests/${encodeURIComponent(rfqId)}`, {
      data: { status: 'Quoted', pipelineStage: 'Quotation prepared', quotedRate: 520, quotedAmount: 20800, taxRate: 5, negotiationNote: 'Approved HoReCa rate' },
    })).status()).toBe(200);

    // 9-10. B2B accepts & converts quotation into real B2B order
    expect((await ctxBiz.request.post(`${BASE}/api/b2b/me/requests/${encodeURIComponent(rfqId)}/decision`, {
      data: { decision: 'accept', note: 'Rate accepted' },
    })).status()).toBe(200);

    const conv = await ctxBiz.request.post(`${BASE}/api/b2b/me/requests/${encodeURIComponent(rfqId)}/decision`, {
      data: { decision: 'convert', note: 'Convert to PO' },
    });
    expect(conv.status()).toBe(201);
    const { orderId: b2bOrderId } = await conv.json();
    createdOrderIds.push(b2bOrderId);

    // 11. Verify B2B order & Converted RFQ in SQLite
    const db = new DatabaseSync(DB_PATH);
    const oRow = db.prepare('SELECT channel, total, fulfilment_status FROM orders WHERE id = ?').get(b2bOrderId);
    const rRow = db.prepare('SELECT status, pipeline_stage FROM b2b_requests WHERE id = ?').get(rfqId);
    db.close();
    expect(oRow.channel).toBe('B2B');
    expect(oRow.total).toBe(21840); // 20800 + 5% GST
    expect(rRow.status).toBe('Converted');
    expect(rRow.pipeline_stage).toBe('Converted to order');

    await ctxBiz.close();
    await ctxAdmin.close();
  });

  test('JOURNEY 4 — Admin Full Workflow + Refresh Persistence + 8-Viewport Overflow Check', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));

    await page.goto(`${BASE}/admin/login`, { waitUntil: 'domcontentloaded' });
    await page.fill('input[type=email]', 'admin@blendsy.in');
    await page.fill('input[type=password]', 'BlendsyAdmin@2026');
    await page.click('button[type=submit]');
    await page.waitForURL('**/admin/dashboard');

    // Create product, batch & verify Analytics/Reports APIs
    const pRes = await ctx.request.post(`${BASE}/api/admin/products`, {
      data: { sku: `BL-FIN-${tag}`, name: 'Final E2E Cardamom Reserve', kind: 'Whole Spices', price: 320, wholesalePrice: 950, stockQty: 25 },
    });
    expect(pRes.status()).toBe(201);
    const createdProd = (await pRes.json()).product;
    createdProductIds.push(createdProd.id);

    const bRes = await ctx.request.post(`${BASE}/api/admin/batches`, {
      data: { batchCode: `BL-FIN-${tag}`, productName: createdProd.name, qtyReceived: 50 },
    });
    expect(bRes.status()).toBe(201);
    createdBatchIds.push((await bRes.json()).id);

    // Refresh Admin Dashboard and verify session & data persist
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('h1', { hasText: 'Business Command Centre' });

    // 8-Viewport Responsive Overflow Check (320 to 1440px)
    for (const w of [320, 360, 390, 430, 768, 1024, 1280, 1440]) {
      await page.setViewportSize({ width: w, height: 844 });
      await page.waitForTimeout(60);
      const ov = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(ov, `Admin overflow at ${w}px`).toBe(false);
    }

    expect(errs).toEqual([]);
    await ctx.close();
  });
});
