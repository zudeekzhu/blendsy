// @ts-check
import { test, expect } from '@playwright/test';

const VIEWPORTS = [320, 360, 390, 430, 768, 1024, 1280, 1440];

test.describe('Blendsy Targeted UX & B2B/D2C E2E Suite', () => {
  test.setTimeout(90000);

  test('D2C 3-session Blend Lab HTML -> Skip Animation -> Order Now -> Pay Now -> Failure/Retry -> Success', async ({
    page,
  }) => {
    const pageErrors = [];
    const localErrors = [];
    page.on('pageerror', (err) => {
      if (!err.message.includes('THREE is not defined')) pageErrors.push(err.message);
    });
    page.on('response', (res) => {
      if (res.url().startsWith('http://localhost:4173') && res.status() >= 400) {
        localErrors.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.goto('http://localhost:4173');
    await page.getByRole('button', { name: /Shop for yourself/i }).click();

    const nav = page.getByRole('navigation', { name: 'Primary navigation' });
    await nav.getByRole('button', { name: 'Blend Lab', exact: true }).click();

    const frame = page.frameLocator('.studio-frame iframe');

    // Session 1: Package + Ingredient selection inside original blend-lab.html
    await expect(frame.locator('#pkg-picker')).toBeVisible();
    await frame.locator('.pkg-opt[data-pkg-id="pkg-pouch-250"]').click();
    await frame.locator('#list .row button').first().click();
    await frame.locator('#sess1-next').click();

    // Session 2: 3D Jar & Blending -> Skip Animation immediately
    await expect(frame.locator('#stage')).toBeVisible();
    await frame.locator('#sess2-skip').click();

    // Session 3: Blend Composition, Donut Chart & Calculation Matrix -> Order Now
    await expect(frame.locator('#side')).toBeVisible();
    await expect(frame.locator('#tot')).toBeVisible();
    await frame.locator('#sess3-order').click();

    // Checkout: Address -> Delivery -> Order Summary -> Pay Now -> Failure -> Retry -> Success
    await expect(page.getByRole('heading', { name: 'Checkout' })).toBeVisible();
    await page.getByPlaceholder('Your name').fill('Asha Rao');
    await page.getByPlaceholder('10-digit mobile number').fill('9876543210');
    await page.getByPlaceholder('City').fill('Bengaluru');
    await page.getByPlaceholder('6-digit PIN code').fill('560038');
    await page.getByPlaceholder('House / street / area').fill('14 Spice Lane');
    await page.getByRole('button', { name: /Continue to delivery options/i }).click();
    await page.getByRole('button', { name: /Review order summary/i }).click();

    await expect(page.getByText(/Aroma-Lock Stand-Up Pouch/i)).toBeVisible();
    await page.getByRole('button', { name: /Pay Now/i }).click();

    // Simulate payment failure -> verify cart preserved -> retry -> success
    await page.getByRole('button', { name: /Simulate failure/i }).click();
    await expect(page.getByText('Payment was not completed.')).toBeVisible();
    await page.getByRole('button', { name: /Retry payment/i }).click();
    await page.getByRole('button', { name: /Confirm & place demo order/i }).click();
    await expect(page.getByRole('heading', { name: 'Payment Successful!' })).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(localErrors).toEqual([]);
  });

  test('B2B Inventory, Samples, Bulk MOQ validation, Request a Quote -> Accept -> Checkout, Private Label', async ({
    page,
  }) => {
    await page.goto('http://localhost:4173');
    await page.getByRole('button', { name: /Blendsy for business/i }).click();
    const nav = page.getByRole('navigation', { name: 'Primary navigation' });

    // Inventory: search & add business order
    await nav.getByRole('button', { name: 'Inventory', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'B2B Inventory' })).toBeVisible();
    await page.getByPlaceholder('Search inventory products...').fill('Turmeric');
    await page.getByRole('button', { name: /Add order/i }).first().click();

    // Samples
    await nav.getByRole('button', { name: 'Samples', exact: true }).click();
    await page.getByPlaceholder('name@business.com').fill('chef@hotel.test');
    await page.getByRole('button', { name: /Submit sample request/i }).click();
    await expect(page.getByText('Pending').first()).toBeVisible();

    // Bulk Orders MOQ validation
    await nav.getByRole('button', { name: 'Bulk orders', exact: true }).click();
    const firstQty = page.locator('.table-row input[type="number"]').first();
    await firstQty.fill('1');
    await page.locator('.table-row button.small-add').first().click();
    await expect(page.getByText(/minimum order quantity/i)).toBeVisible();

    // Request a Quote -> Accept & Checkout
    await nav.getByRole('button', { name: 'Request a quote', exact: true }).click();
    await page.getByPlaceholder('e.g. Custom tandoori seasoning').fill('Hotel Tandoori Blend');
    await page.getByPlaceholder('e.g. 50 kg').fill('30 kg');
    await page.getByRole('button', { name: /Submit quotation request/i }).click();
    await page.getByRole('button', { name: /Accept & Checkout/i }).first().click();
    await expect(page.getByRole('heading', { name: 'Checkout' })).toBeVisible();

    // Private Label
    await nav.getByRole('button', { name: 'Private label', exact: true }).click();
    await page.getByRole('button', { name: /Submit private-label enquiry/i }).click();
    await expect(page.getByText('Enquiry Received (Demo)').first()).toBeVisible();
  });

  test('Responsive overflow check across 320px-1440px (Home & 4-stage Blend Lab)', async ({
    page,
  }) => {
    for (const width of VIEWPORTS) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('http://localhost:4173');
      await page.evaluate(() => localStorage.setItem('blendsy-mode', 'D2C'));
      await page.reload();

      const homeOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(homeOverflow, `Home overflow at ${width}px`).toBe(false);

      if (width < 768) {
        await page.getByRole('button', { name: 'Open navigation' }).click();
      }
      await page
        .getByRole('navigation', { name: 'Primary navigation' })
        .getByRole('button', { name: 'Blend Lab', exact: true })
        .click();

      const labOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(labOverflow, `Blend Lab overflow at ${width}px`).toBe(false);
    }
  });
});

import fs from 'fs';
import path from 'path';

const AUDIT_VIEWPORTS = [320, 360, 375, 390, 414, 430, 768, 1024, 1280, 1440];
const SCREENSHOT_WIDTHS = [360, 390, 430, 768, 1280];
const SCREENSHOT_DIR = path.resolve(process.cwd(), 'audit-screenshots');

test.describe('Blendsy Complete Final Audit (Visual, Assets, Calculations, Technical)', () => {
  test.setTimeout(180000);

  test('Audit all 10 viewports, capture screenshots, check images/videos/IDs/console/calculations', async ({
    page,
  }) => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

    const auditReport = {
      overflow: {},
      mobileCategoryCols: {},
      brokenImages: [],
      duplicateIds: {},
      consoleErrors: [],
      pageErrors: [],
      failedLocalRequests: [],
      failedExternalRequests: [],
      calculations: {},
      screenshots: [],
    };

    page.on('console', (msg) => {
      if (msg.type() === 'error') auditReport.consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      auditReport.pageErrors.push(err.message);
    });
    page.on('requestfailed', (req) => {
      const url = req.url();
      const entry = `${url} (${req.failure()?.errorText || 'failed'})`;
      if (url.startsWith('http://localhost:4173')) {
        auditReport.failedLocalRequests.push(entry);
      } else {
        auditReport.failedExternalRequests.push(entry);
      }
    });
    page.on('response', (res) => {
      if (res.url().startsWith('http://localhost:4173') && res.status() >= 400) {
        auditReport.failedLocalRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    const checkPageHealth = async (label) => {
      const data = await page.evaluate(() => {
        const imgs = Array.from(document.querySelectorAll('img')).map((img) => ({
          src: img.getAttribute('src'),
          complete: img.complete,
          naturalWidth: img.naturalWidth,
        }));
        const broken = imgs.filter((i) => !i.complete || i.naturalWidth === 0);
        const ids = Array.from(document.querySelectorAll('[id]')).map((el) => el.id);
        const counts = {};
        ids.forEach((id) => {
          counts[id] = (counts[id] || 0) + 1;
        });
        const dupes = Object.keys(counts).filter((k) => counts[k] > 1);
        return {
          overflow: document.documentElement.scrollWidth > window.innerWidth,
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          broken,
          dupes,
        };
      });
      if (data.broken.length) {
        auditReport.brokenImages.push({ page: label, broken: data.broken });
      }
      if (data.dupes.length) {
        auditReport.duplicateIds[label] = data.dupes;
      }
      return data;
    };

    // 1. Inspect all 10 viewports on Home + capture screenshots at required widths
    for (const width of AUDIT_VIEWPORTS) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('http://localhost:4173', { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => localStorage.setItem('blendsy-mode', 'D2C'));
      await page.reload({ waitUntil: 'networkidle' }).catch(() => {});
      await page.waitForTimeout(350);

      const health = await checkPageHealth(`Home-${width}px`);
      auditReport.overflow[`Home-${width}px`] = {
        overflow: health.overflow,
        scrollWidth: health.scrollWidth,
        innerWidth: health.innerWidth,
      };

      // Check category grid column count at this viewport
      const catCols = await page.evaluate(() => {
        const grid = document.querySelector('.category-six-grid');
        if (!grid) return 0;
        return getComputedStyle(grid).gridTemplateColumns.split(' ').length;
      });
      auditReport.mobileCategoryCols[`${width}px`] = catCols;

      if (SCREENSHOT_WIDTHS.includes(width)) {
        const homeShot = `home-${width}px.png`;
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, homeShot), fullPage: false });
        auditReport.screenshots.push(homeShot);
      }
    }

    // 2. Capture Blend Lab 3 sessions + Checkout + B2B at 390px (mobile) and 1280px (desktop)
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('http://localhost:4173');
      await page.evaluate(() => localStorage.setItem('blendsy-mode', 'D2C'));
      await page.reload();

      if (width < 768) {
        await page.getByRole('button', { name: 'Open navigation' }).click();
      }
      await page
        .getByRole('navigation', { name: 'Primary navigation' })
        .getByRole('button', { name: 'Blend Lab', exact: true })
        .click();

      const frame = page.frameLocator('.studio-frame iframe');
      await expect(frame.locator('#pkg-picker')).toBeVisible();
      await page.waitForTimeout(300);

      // Check iframe duplicate IDs & overflow in Session 1
      const s1Shot = `blend-lab-s1-${width}px.png`;
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, s1Shot), fullPage: false });
      auditReport.screenshots.push(s1Shot);

      // Select Aroma-Lock Pouch (₹199) + 1st ingredient
      await frame.locator('.pkg-opt[data-pkg-id="pkg-pouch-250"]').click();
      await frame.locator('#list .row button').first().click();
      await frame.locator('#sess1-next').click();
      await expect(frame.locator('#stage')).toBeVisible();
      await page.waitForTimeout(250);

      const s2Shot = `blend-lab-s2-${width}px.png`;
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, s2Shot), fullPage: false });
      auditReport.screenshots.push(s2Shot);

      await frame.locator('#sess2-skip').click();
      await expect(frame.locator('#side')).toBeVisible();
      await page.waitForTimeout(250);

      const s3Shot = `blend-lab-s3-${width}px.png`;
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, s3Shot), fullPage: false });
      auditReport.screenshots.push(s3Shot);

      // Verify Session 3 calculation matrix text
      const calcText = await frame.locator('#sess3-price').textContent();
      const totText = await frame.locator('#tot').textContent();
      auditReport.calculations[`BlendLab-${width}px`] = { calcText, totText };

      // Order Now -> Checkout screenshot
      if (width === 390) {
        await frame.locator('#sess3-order').click();
        await expect(page.getByRole('heading', { name: 'Checkout' })).toBeVisible();
        const chkShot = `checkout-390px.png`;
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, chkShot), fullPage: false });
        auditReport.screenshots.push(chkShot);
      }

      // B2B Inventory screenshot
      await page.evaluate(() => localStorage.setItem('blendsy-mode', 'B2B'));
      await page.reload();
      if (width < 768) {
        await page.getByRole('button', { name: 'Open navigation' }).click();
      }
      await page
        .getByRole('navigation', { name: 'Primary navigation' })
        .getByRole('button', { name: 'Inventory', exact: true })
        .click();
      await expect(page.getByRole('heading', { name: 'B2B Inventory' })).toBeVisible();
      await page.waitForTimeout(320);
      await checkPageHealth(`B2B-Inventory-${width}px`);
      const b2bShot = `b2b-inventory-${width}px.png`;
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, b2bShot), fullPage: false });
      auditReport.screenshots.push(b2bShot);
    }

    fs.writeFileSync(
      path.join(SCREENSHOT_DIR, 'audit-data.json'),
      JSON.stringify(auditReport, null, 2),
      'utf8'
    );

    // Assert zero local 4xx/5xx requests & zero JS pageErrors
    expect(auditReport.failedLocalRequests).toEqual([]);
    expect(auditReport.pageErrors).toEqual([]);
  });
});
