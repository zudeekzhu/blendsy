import { test, expect } from '@playwright/test';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4005';
const ADMIN_EMAIL = 'admin@blendsy.in';
const ADMIN_PASS = 'BlendsyAdmin@2026';
const SHOT_DIR = 'C:/Users/zudee/.gemini/antigravity/brain/f79660bc-1319-478d-9954-454ee044faac/scratch';

const uid = Date.now().toString().slice(-5);
const CUST_A_EMAIL = `sub.creator.a.${uid}@blendsy.in`;
const CUST_B_EMAIL = `creator.b.${uid}@blendsy.in`;
const PASS = 'BlendsyTest@2026';

let createdEditorialId = null;
let publishedCreatorProductId = null;
let adminAddedProductId = null;

test.describe.serial('BLENDSY Growth Modules — Subscriptions, Creator Marketplace, Analytics & Editorial Lookbook', () => {
  test.afterAll(async ({ request }) => {
    try {
      await request.post(`${BASE}/api/admin/auth/login`, {
        data: { email: ADMIN_EMAIL, password: ADMIN_PASS },
      });
      if (createdEditorialId) {
        await request.delete(`${BASE}/api/admin/editorial/${createdEditorialId}`);
      }
      if (publishedCreatorProductId) {
        await request.patch(`${BASE}/api/admin/products/${publishedCreatorProductId}`, {
          data: { published: false, archived: true },
        });
      }
      if (adminAddedProductId) {
        await request.patch(`${BASE}/api/admin/products/${adminAddedProductId}`, {
          data: { published: false, archived: true },
        });
      }
    } catch {
      // Best-effort cleanup
    }
  });

  test('1. Customer Pantry Subscriptions: Plans, Explicit Consent Checkout, Lifecycle (Pause/Resume/Skip/Modify/Cancel) & Ownership Isolation', async ({ browser }) => {
    const ctxA = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const ctxB = await browser.newContext();

    // Register Customer A & Customer B
    const regA = await ctxA.request.post(`${BASE}/api/auth/register`, {
      data: { name: `Ananya Sub ${uid}`, email: CUST_A_EMAIL, password: PASS, phone: '9876543210', address: '42 Indiranagar', city: 'Bengaluru', pin: '560038' },
    });
    expect(regA.status()).toBe(201);

    const regB = await ctxB.request.post(`${BASE}/api/auth/register`, {
      data: { name: `Vikram Other ${uid}`, email: CUST_B_EMAIL, password: PASS },
    });
    expect(regB.status()).toBe(201);

    // Fetch active subscription plans (Monthly, 3 Months, 6 Months, 1 Year)
    const plansRes = await ctxA.request.get(`${BASE}/api/subscriptions/plans`);
    expect(plansRes.status()).toBe(200);
    const plansData = await plansRes.json();
    expect(plansData.plans.length).toBeGreaterThanOrEqual(4);
    const threeMonthPlan = plansData.plans.find((p) => p.slug === '3-months') || plansData.plans[0];

    // Reject subscription without explicit consent
    const noConsentRes = await ctxA.request.post(`${BASE}/api/subscriptions`, {
      data: { productId: 3, planId: threeMonthPlan.id, frequency: 'Every 30 days', quantity: 2, consentGiven: false },
    });
    expect(noConsentRes.status()).toBe(400);

    // Create subscription with explicit consent
    const createSub = await ctxA.request.post(`${BASE}/api/subscriptions`, {
      data: {
        productId: 3,
        planId: threeMonthPlan.id,
        frequency: 'Every 30 days',
        quantity: 2,
        deliveryAddress: { name: 'Ananya', phone: '9876543210', address: '42 Indiranagar', city: 'Bengaluru', pin: '560038' },
        consentGiven: true,
      },
    });
    expect(createSub.status()).toBe(201);
    const subCreated = await createSub.json();
    expect(subCreated.id).toMatch(/^SUB-/);
    expect(subCreated.orderId).toMatch(/^ORD-SUB-/);
    expect(subCreated.status).toBe('Active');

    // Ownership isolation: Customer B CANNOT modify Customer A's subscription
    const crossPatch = await ctxB.request.patch(`${BASE}/api/subscriptions/${subCreated.id}`, {
      data: { action: 'cancel' },
    });
    expect(crossPatch.status()).toBe(403);

    // Customer A: Pause -> Resume -> Skip -> Modify Qty & Frequency -> Cancel
    expect((await ctxA.request.patch(`${BASE}/api/subscriptions/${subCreated.id}`, { data: { action: 'pause' } })).status()).toBe(200);
    expect((await ctxA.request.patch(`${BASE}/api/subscriptions/${subCreated.id}`, { data: { action: 'resume' } })).status()).toBe(200);
    expect((await ctxA.request.patch(`${BASE}/api/subscriptions/${subCreated.id}`, { data: { action: 'skip' } })).status()).toBe(200);
    const modRes = await ctxA.request.patch(`${BASE}/api/subscriptions/${subCreated.id}`, {
      data: { quantity: 3, frequency: 'Every 45 days' },
    });
    expect(modRes.status()).toBe(200);
    const modJson = await modRes.json();
    expect(modJson.subscription.quantity).toBe(3);
    expect(modJson.subscription.frequency).toBe('Every 45 days');

    const mySubs = await (await ctxA.request.get(`${BASE}/api/subscriptions/my`)).json();
    expect(mySubs.subscriptions.some((s) => s.id === subCreated.id)).toBe(true);
    expect(mySubs.subscriptions[0].deliveries.some((d) => d.status === 'Skipped')).toBe(true);

    expect((await ctxA.request.patch(`${BASE}/api/subscriptions/${subCreated.id}`, { data: { action: 'cancel' } })).status()).toBe(200);

    await ctxA.close();
    await ctxB.close();
  });

  test('2. Creator Submission -> Admin Changes Requested -> Creator Resubmit -> Admin Approve & Publish -> Live Analytics Tracking & Isolation', async ({ browser }) => {
    const creatorACtx = await browser.newContext();
    const creatorBCtx = await browser.newContext();
    const adminCtx = await browser.newContext({ viewport: { width: 1280, height: 820 } });

    // Login Creator A, Creator B, and Super Admin
    expect((await creatorACtx.request.post(`${BASE}/api/auth/login`, { data: { email: CUST_A_EMAIL, password: PASS } })).status()).toBe(200);
    expect((await creatorBCtx.request.post(`${BASE}/api/auth/login`, { data: { email: CUST_B_EMAIL, password: PASS } })).status()).toBe(200);
    expect((await adminCtx.request.post(`${BASE}/api/admin/auth/login`, { data: { email: ADMIN_EMAIL, password: ADMIN_PASS } })).status()).toBe(200);

    // Admin approves & verifies Creator A and Creator B so they hold Verified Creator access
    expect((await adminCtx.request.post(`${BASE}/api/admin/creators`, { data: { name: `Ananya Sub ${uid}`, email: CUST_A_EMAIL, verifiedEmail: true, sendInvite: false } })).status()).toBe(201);
    expect((await adminCtx.request.post(`${BASE}/api/admin/creators`, { data: { name: `Vikram Other ${uid}`, email: CUST_B_EMAIL, verifiedEmail: true, sendInvite: false } })).status()).toBe(201);

    // Creator A saves Draft first
    const draftRes = await creatorACtx.request.post(`${BASE}/api/creator/products`, {
      data: {
        name: `Coorg Smoked Pepper Roast ${uid}`,
        description: 'Small-batch roasted Wayanad pepper and toasted coriander.',
        category: 'Regional & Traditional',
        ingredients: ['Tellicherry Pepper', 'Coriander', 'Curry Leaves'],
        suggestedPrice: 289,
        variants: [{ pack: '100 g Glass Jar', price: 289 }],
        usp: 'Cast-iron slow roasted in Coorg',
        saveAsDraft: true,
      },
    });
    expect(draftRes.status()).toBe(201);
    const sub = (await draftRes.json()).submission;
    expect(sub.status).toBe('Draft');

    // Creator A submits Draft for Approval
    const submitRes = await creatorACtx.request.patch(`${BASE}/api/creator/products/${sub.id}`, {
      data: { submitForApproval: true },
    });
    expect(submitRes.status()).toBe(200);
    expect((await submitRes.json()).submission.status).toBe('Submitted');

    // Creator B CANNOT edit Creator A's submission (403)
    const crossEdit = await creatorBCtx.request.patch(`${BASE}/api/creator/products/${sub.id}`, {
      data: { name: 'Hijacked Blend' },
    });
    expect(crossEdit.status()).toBe(403);

    // Admin requests changes with feedback
    const reqChanges = await adminCtx.request.patch(`${BASE}/api/admin/creators/submissions/${sub.id}`, {
      data: { status: 'Changes Requested', adminFeedback: 'Please add recipe suggestions and exact roast profile.' },
    });
    expect(reqChanges.status()).toBe(200);
    expect((await reqChanges.json()).submission.status).toBe('Changes Requested');

    // Creator A applies corrections and resubmits
    const resubmit = await creatorACtx.request.patch(`${BASE}/api/creator/products/${sub.id}`, {
      data: {
        description: 'Small-batch cast-iron roasted Wayanad pepper with aromatic coriander and curry leaves.',
        recipeSuggestions: ['Coorg Pepper Chicken', 'Mushroom Pepper Fry'],
        resubmit: true,
      },
    });
    expect(resubmit.status()).toBe(200);
    expect((await resubmit.json()).submission.status).toBe('Submitted');

    // Admin edits approved price & publishes to live customer catalogue
    const publishRes = await adminCtx.request.patch(`${BASE}/api/admin/creators/submissions/${sub.id}`, {
      data: { status: 'Published', approvedPrice: 299 },
    });
    expect(publishRes.status()).toBe(200);
    const pubData = await publishRes.json();
    expect(pubData.submission.status).toBe('Published');
    publishedCreatorProductId = pubData.publishedProductId;
    expect(publishedCreatorProductId).toBeTruthy();

    // Verify published creator product appears in live /api/catalog with sourceType='creator'
    const catalogRes = await (await creatorACtx.request.get(`${BASE}/api/catalog`)).json();
    const liveCreatorProd = catalogRes.products.find((p) => p.id === publishedCreatorProductId);
    expect(liveCreatorProd).toBeTruthy();
    expect(liveCreatorProd.sourceType).toBe('creator');

    // Track real funnel events: view -> click -> add_to_cart -> real order purchase
    expect((await creatorACtx.request.post(`${BASE}/api/analytics/track`, { data: { eventType: 'product_view', productId: publishedCreatorProductId } })).status()).toBe(201);
    expect((await creatorACtx.request.post(`${BASE}/api/analytics/track`, { data: { eventType: 'product_click', productId: publishedCreatorProductId } })).status()).toBe(201);
    expect((await creatorACtx.request.post(`${BASE}/api/analytics/track`, { data: { eventType: 'add_to_cart', productId: publishedCreatorProductId } })).status()).toBe(201);

    const orderRes = await creatorBCtx.request.post(`${BASE}/api/orders`, {
      data: {
        channel: 'D2C',
        customerName: 'Vikram Buyer',
        customerEmail: CUST_B_EMAIL,
        paymentMethod: 'UPI',
        delivery: { address: '12 MG Road', city: 'Bengaluru', pin: '560001' },
        items: [{ productId: publishedCreatorProductId, name: liveCreatorProd.name, qty: 2, unit: '100 g Glass Jar' }],
      },
    });
    expect(orderRes.status()).toBe(201);

    // Creator A sees real tracked funnel, revenue & commission!
    const analyticsA = await (await creatorACtx.request.get(`${BASE}/api/creator/analytics?range=30d`)).json();
    expect(analyticsA.overview.views).toBeGreaterThanOrEqual(1);
    expect(analyticsA.overview.clicks).toBeGreaterThanOrEqual(1);
    expect(analyticsA.overview.addToCarts).toBeGreaterThanOrEqual(1);
    expect(analyticsA.overview.purchases).toBeGreaterThanOrEqual(1);
    expect(analyticsA.overview.revenue).toBeGreaterThan(0);
    expect(analyticsA.commissions.totalEarned).toBeGreaterThan(0);

    // Strict Creator Analytics Isolation: Creator B CANNOT query Creator A's analytics (403)
    const isolatedRes = await creatorBCtx.request.get(`${BASE}/api/creator/analytics?creatorId=${encodeURIComponent(analyticsA.creator.id)}`);
    expect(isolatedRes.status()).toBe(403);

    // Creator B's own analytics must show 0 revenue (zero leakage)
    const analyticsB = await (await creatorBCtx.request.get(`${BASE}/api/creator/analytics?range=30d`)).json();
    expect(analyticsB.overview.revenue).toBe(0);

    // Admin independent Add Product (Admin-Created sourceType)
    const adminAddRes = await adminCtx.request.post(`${BASE}/api/admin/products`, {
      data: {
        name: `Admin Heirloom Saffron Blend ${uid}`,
        kind: 'Signature Masalas',
        sourceType: 'admin',
        price: 399,
        stockQty: 30,
        published: true,
      },
    });
    expect(adminAddRes.status()).toBe(201);
    const adminProd = (await adminAddRes.json()).product;
    adminAddedProductId = adminProd.id;
    expect(adminProd.sourceType).toBe('admin');

    // Admin Creator Management UI screenshot
    await adminCtx.addInitScript(() => sessionStorage.setItem('blendsy_tab_verified', '1'));
    const adminPage = await adminCtx.newPage();
    await adminPage.goto(`${BASE}/admin/creators`, { waitUntil: 'networkidle' });
    await expect(adminPage.locator('h1')).toContainText('Creator Management');
    await adminPage.screenshot({ path: `${SHOT_DIR}/admin-creator-queue-1280.png`, fullPage: false });

    await creatorACtx.close();
    await creatorBCtx.close();
    await adminCtx.close();
  });

  test('3. Admin Editorial Lookbook Creation & Publishing -> Customer Explore Interactive Discovery, Product Links & Mobile Responsiveness', async ({ browser }) => {
    const adminCtx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    expect((await adminCtx.request.post(`${BASE}/api/admin/auth/login`, { data: { email: ADMIN_EMAIL, password: ADMIN_PASS } })).status()).toBe(200);

    const storyTitle = `Winter Malabar Harvest Story ${uid}`;
    const createEd = await adminCtx.request.post(`${BASE}/api/admin/editorial`, {
      data: {
        title: storyTitle,
        category: 'Seasonal Collections',
        intro: 'Discover freshly stone-milled Malabar peppercorns paired with heirloom turmeric.',
        content: 'Harvested at peak ripeness and sun-cured on bamboo mats for unmistakable warmth.',
        coverImage: '/products/pepper.webp',
        featuredIngredients: ['Tellicherry Pepper', 'Lakadong Turmeric'],
        relatedRecipes: ['Malabar Pepper Roast'],
        relatedProductIds: [3, 7],
        collectionCta: 'Shop Winter Harvest',
        status: 'published',
      },
    });
    expect(createEd.status()).toBe(201);
    const createdStory = (await createEd.json()).story;
    createdEditorialId = createdStory.id;

    // Customer portal: authenticate customer -> switch to D2C if creator -> open Explore, verify new published editorial story appears
    const custCtx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    await custCtx.request.post(`${BASE}/api/auth/login`, { data: { email: CUST_B_EMAIL, password: PASS } });
    await custCtx.addInitScript(() => sessionStorage.setItem('blendsy_tab_verified', '1'));
    const page = await custCtx.newPage();
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.locator('.mode-switch').getByRole('button', { name: 'D2C', exact: true }).click();
    await page.waitForTimeout(300);

    const navExplore = page.getByRole('button', { name: /^Explore$/i }).first();
    await navExplore.click();

    await page.waitForTimeout(500);
    await expect(page.getByText(storyTitle).first()).toBeVisible({ timeout: 10000 });
    await page.getByText(storyTitle).first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOT_DIR}/explore-editorial-1280.png`, fullPage: false });

    // Open Story Reader and verify linked product CTA works
    await page.getByText(storyTitle).first().click();
    await expect(page.getByText('Featured Products in This Story')).toBeVisible({ timeout: 5000 });
    await page.getByRole('button', { name: /View/i }).first().click();
    await page.waitForTimeout(400);

    // Mobile responsiveness check (390px) — zero horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);
    const overflow390 = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
    expect(overflow390).toBe(false);

    await custCtx.close();
    await adminCtx.close();
  });
});
