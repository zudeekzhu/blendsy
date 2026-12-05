import fs from 'node:fs';
import path from 'node:path';
import { UPLOADS_DIR } from './db.mjs';
import { recordAuditLog } from './auth.mjs';

const PUBLIC_PRODUCTS_DIR = path.resolve(process.cwd(), 'public', 'products');

function todayYmd() {
  return new Date().toISOString().slice(0, 10);
}

export function isItemActiveNow(status, startsAt, endsAt) {
  const today = todayYmd();
  if (status === 'paused' || status === 'draft' || status === 'archived' || status === 'expired') return false;
  if (status === 'scheduled') {
    if (startsAt && today < startsAt.slice(0, 10)) return false;
    if (endsAt && today > endsAt.slice(0, 10)) return false;
    return true;
  }
  if (status === 'live') {
    if (endsAt && today > endsAt.slice(0, 10)) return false;
    return true;
  }
  return false;
}

export function getActiveStorefrontContent(db, parseProductRow) {
  const rawBanners = db
    .prepare('SELECT * FROM content_banners ORDER BY priority ASC, updated_at DESC')
    .all();
  const activeBanners = rawBanners.filter((b) => isItemActiveNow(b.status, b.starts_at, b.ends_at));

  const productsById = new Map(
    db
      .prepare('SELECT * FROM products WHERE published = 1')
      .all()
      .map((row) => {
        const parsed = parseProductRow(row);
        return [parsed.id, parsed];
      })
  );

  const rawCollections = db
    .prepare('SELECT * FROM merchandising_collections ORDER BY priority ASC, updated_at DESC')
    .all();

  const activeCollections = rawCollections
    .filter((c) => isItemActiveNow(c.status, c.starts_at, c.ends_at))
    .map((c) => {
      const items = JSON.parse(c.items_json || '[]')
        .sort((a, b) => Number(a.order || 0) - Number(b.order || 0))
        .map((it) => {
          const prod = productsById.get(Number(it.productId));
          if (!prod) return null;
          return {
            ...prod,
            promoLabel: it.label || '',
            promoImage: it.promoImage || '',
            merchOrder: Number(it.order || 0),
          };
        })
        .filter(Boolean);
      return {
        id: c.id,
        slug: c.slug,
        title: c.title,
        collectionType: c.collection_type,
        portal: c.portal,
        subtitle: c.subtitle,
        startsAt: c.starts_at,
        endsAt: c.ends_at,
        items,
      };
    });

  return { banners: activeBanners, collections: activeCollections };
}

export async function handlePublicEvents(req, res, db, readBody, sendJson) {
  const b = await readBody(req);
  const eventType = String(b.eventType || '').trim();
  const allowed = ['banner_impression', 'banner_click', 'product_view', 'add_to_cart', 'purchase'];
  if (!allowed.includes(eventType)) {
    return sendJson(res, 400, { error: 'Invalid eventType.' });
  }
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO content_events (event_type, portal, entity_type, entity_id, product_id, revenue, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    eventType,
    String(b.portal || 'D2C').toUpperCase(),
    String(b.entityType || 'banner'),
    String(b.entityId || ''),
    b.productId ? Number(b.productId) : null,
    Number(b.revenue || 0),
    now
  );
  return sendJson(res, 201, { ok: true });
}

function datesOverlap(s1, e1, s2, e2) {
  const aStart = s1 || '0000-01-01';
  const aEnd = e1 || '9999-12-31';
  const bStart = s2 || '0000-01-01';
  const bEnd = e2 || '9999-12-31';
  return aStart <= bEnd && bStart <= aEnd;
}

function buildAnalytics(db, range = '30d', channel = 'ALL') {
  const daysMap = { '7d': 7, '30d': 30, '90d': 90, '12m': 365 };
  const rangeDays = daysMap[range] || 30;
  const nowMs = Date.now();
  const cutoffIso = new Date(nowMs - rangeDays * 86400000).toISOString();
  const prevCutoffIso = new Date(nowMs - rangeDays * 2 * 86400000).toISOString();

  const allOrders = db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all();
  const scopedOrders =
    channel === 'D2C' || channel === 'B2B'
      ? allOrders.filter((o) => o.channel === channel)
      : allOrders;

  const orders = scopedOrders.filter((o) => o.created_at >= cutoffIso);
  const prevOrders = scopedOrders.filter((o) => o.created_at >= prevCutoffIso && o.created_at < cutoffIso);

  const valid = (arr) => arr.filter((o) => o.fulfilment_status !== 'Cancelled');
  const sumRev = (arr) => valid(arr).reduce((s, o) => s + Number(o.total || 0), 0);

  const totalRevenue = sumRev(orders);
  const prevRevenue = sumRev(prevOrders);
  const revenueChangePct = prevRevenue > 0 ? Math.round(((totalRevenue - prevRevenue) / prevRevenue) * 100) : null;
  const totalOrders = orders.length;
  const prevOrderCount = prevOrders.length;
  const orderChangePct = prevOrderCount > 0 ? Math.round(((totalOrders - prevOrderCount) / prevOrderCount) * 100) : null;
  const aov = valid(orders).length > 0 ? Math.round(totalRevenue / valid(orders).length) : 0;

  const d2cOrders = allOrders.filter((o) => o.channel === 'D2C' && o.created_at >= cutoffIso);
  const b2bOrders = allOrders.filter((o) => o.channel === 'B2B' && o.created_at >= cutoffIso);
  const d2cRevenue = sumRev(d2cOrders);
  const b2bRevenue = sumRev(b2bOrders);

  // Customers
  const allCustomers = db.prepare('SELECT * FROM customers').all();
  const newCustomers = allCustomers.filter((c) => c.created_at >= cutoffIso).length;
  const ordersByEmail = {};
  for (const o of allOrders) {
    const key = (o.customer_email || o.customer_name || '').toLowerCase();
    if (!key) continue;
    ordersByEmail[key] = (ordersByEmail[key] || 0) + 1;
  }
  const uniqueBuyers = Object.keys(ordersByEmail).length;
  const repeatBuyers = Object.values(ordersByEmail).filter((n) => n >= 2).length;
  const repeatRate = uniqueBuyers > 0 ? Math.round((repeatBuyers / uniqueBuyers) * 100) : 0;
  const ltv = uniqueBuyers > 0 ? Math.round(sumRev(allOrders) / uniqueBuyers) : 0;

  // Time series (daily for 7d/30d, weekly for 90d, monthly for 12m)
  const series = [];
  if (range === '12m') {
    const now = new Date();
    for (let i = 11; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const pref = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const bucket = scopedOrders.filter((o) => o.created_at.startsWith(pref));
      series.push({
        label: d.toLocaleDateString('en-IN', { month: 'short' }),
        total: sumRev(bucket),
        d2c: sumRev(bucket.filter((o) => o.channel === 'D2C')),
        b2b: sumRev(bucket.filter((o) => o.channel === 'B2B')),
        orders: bucket.length,
      });
    }
  } else {
    const bucketCount = range === '7d' ? 7 : range === '30d' ? 10 : 12;
    const stepMs = (rangeDays * 86400000) / bucketCount;
    for (let i = 0; i < bucketCount; i += 1) {
      const sIso = new Date(nowMs - (bucketCount - i) * stepMs).toISOString();
      const eIso = new Date(nowMs - (bucketCount - i - 1) * stepMs).toISOString();
      const bucket = scopedOrders.filter((o) => o.created_at >= sIso && o.created_at < eIso);
      series.push({
        label: new Date(eIso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
        total: sumRev(bucket),
        d2c: sumRev(bucket.filter((o) => o.channel === 'D2C')),
        b2b: sumRev(bucket.filter((o) => o.channel === 'B2B')),
        orders: bucket.length,
      });
    }
  }

  // Product performance
  const allProducts = db.prepare('SELECT * FROM products ORDER BY id ASC').all();
  const productMap = new Map(allProducts.map((p) => [p.id, p]));
  const currItems = db.prepare(`
    SELECT oi.product_id, oi.name, SUM(oi.qty) as units, SUM(oi.qty * oi.unit_price) as revenue, o.channel
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    WHERE o.fulfilment_status != 'Cancelled' AND o.created_at >= ?
    GROUP BY oi.product_id, oi.name
  `).all(cutoffIso);

  const prevItems = db.prepare(`
    SELECT oi.product_id, oi.name, SUM(oi.qty) as units, SUM(oi.qty * oi.unit_price) as revenue
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    WHERE o.fulfilment_status != 'Cancelled' AND o.created_at >= ? AND o.created_at < ?
    GROUP BY oi.product_id, oi.name
  `).all(prevCutoffIso, cutoffIso);
  const prevByName = new Map(prevItems.map((p) => [p.name, p]));

  const viewEvents = db.prepare(`
    SELECT product_id, COUNT(*) as views
    FROM content_events
    WHERE event_type = 'product_view' AND created_at >= ? AND product_id IS NOT NULL
    GROUP BY product_id
  `).all(cutoffIso);
  const viewsByProdId = new Map(viewEvents.map((v) => [Number(v.product_id), Number(v.views)]));

  const enrichedProducts = currItems.map((it) => {
    const prod = productMap.get(Number(it.product_id));
    const prev = prevByName.get(it.name);
    const prevRev = Number(prev?.revenue || 0);
    const rev = Number(it.revenue || 0);
    const growthPct = prevRev > 0 ? Math.round(((rev - prevRev) / prevRev) * 100) : null;
    return {
      productId: it.product_id,
      name: it.name,
      kind: prod?.kind || 'Custom / Other',
      image: prod?.image || '/products/garam masala.png',
      stockQty: Number(prod?.stock_qty ?? 0),
      minStockLevel: Number(prod?.min_stock_level ?? 10),
      units: Number(it.units || 0),
      revenue: rev,
      prevRevenue: prevRev,
      growthPct,
      views: viewsByProdId.get(Number(it.product_id)) || 0,
    };
  });

  const topByRevenue = [...enrichedProducts].sort((a, b) => b.revenue - a.revenue).slice(0, 10);
  const topByUnits = [...enrichedProducts].sort((a, b) => b.units - a.units).slice(0, 10);
  const declining = enrichedProducts.filter((p) => p.growthPct !== null && p.growthPct < 0).sort((a, b) => a.growthPct - b.growthPct).slice(0, 6);
  const growing = enrichedProducts.filter((p) => p.growthPct !== null && p.growthPct > 0).sort((a, b) => b.growthPct - a.growthPct).slice(0, 6);
  const lowStockHighDemand = allProducts
    .filter((p) => Number(p.stock_qty) <= Number(p.min_stock_level) + 10)
    .map((p) => {
      const hit = enrichedProducts.find((e) => Number(e.productId) === p.id);
      return {
        productId: p.id,
        name: p.name,
        kind: p.kind,
        image: p.image,
        stockQty: Number(p.stock_qty),
        minStockLevel: Number(p.min_stock_level),
        units: hit?.units || 0,
        revenue: hit?.revenue || 0,
      };
    })
    .sort((a, b) => b.units - a.units || a.stockQty - b.stockQty)
    .slice(0, 6);

  const highViewLowConversion = allProducts
    .map((p) => {
      const views = viewsByProdId.get(p.id) || 0;
      const hit = enrichedProducts.find((e) => Number(e.productId) === p.id);
      return {
        productId: p.id,
        name: p.name,
        kind: p.kind,
        image: p.image,
        views,
        units: hit?.units || 0,
        conversionPct: views > 0 ? Math.round(((hit?.units || 0) / views) * 100) : 0,
      };
    })
    .filter((p) => p.views > 0)
    .sort((a, b) => b.views - a.views)
    .slice(0, 6);

  // Revenue by Category
  const catMap = {};
  for (const p of enrichedProducts) {
    catMap[p.kind] = (catMap[p.kind] || 0) + p.revenue;
  }
  const revenueByCategory = Object.entries(catMap)
    .map(([category, revenue]) => ({ category, revenue }))
    .sort((a, b) => b.revenue - a.revenue);

  // B2B Analytics
  const businesses = db.prepare('SELECT * FROM b2b_businesses').all();
  const rfqs = db.prepare('SELECT * FROM b2b_requests').all();
  const acceptedRfqs = rfqs.filter((r) => ['Accepted', 'Converted to order', 'Quoted'].includes(r.status) || ['Accepted', 'Converted to order'].includes(r.pipeline_stage));
  const convertedRfqs = rfqs.filter((r) => r.pipeline_stage === 'Converted to order' || r.status === 'Converted');
  const quotedVals = rfqs.map((r) => Number(r.quoted_amount || 0)).filter((v) => v > 0);
  const avgQuotationValue = quotedVals.length ? Math.round(quotedVals.reduce((a, b) => a + b, 0) / quotedVals.length) : 0;

  const b2bAnalytics = {
    totalBusinesses: businesses.length,
    approvedBusinesses: businesses.filter((b) => b.kyc_status === 'approved').length,
    pendingKyc: businesses.filter((b) => b.kyc_status === 'pending').length,
    totalRfqs: rfqs.length,
    acceptanceRate: rfqs.length ? Math.round((acceptedRfqs.length / rfqs.length) * 100) : 0,
    avgQuotationValue,
    convertedRfqs: convertedRfqs.length,
    wholesaleOrderValue: b2bRevenue,
    b2bOrderCount: b2bOrders.length,
  };

  // Inventory Analytics
  const ingredients = db.prepare('SELECT * FROM ingredients').all();
  const movements = db.prepare('SELECT * FROM stock_movements ORDER BY id DESC LIMIT 40').all();
  const ingredientStockValue = Math.round(ingredients.reduce((s, i) => s + Number(i.available_qty || 0) * Number(i.purchase_cost || 0), 0));
  const finishedStockValue = Math.round(allProducts.reduce((s, p) => s + Number(p.stock_qty || 0) * Number(p.price || 0), 0));
  const wastageEvents = movements.filter((m) => ['wastage', 'damaged'].includes(String(m.movement_type || '').toLowerCase()));

  const inventoryAnalytics = {
    ingredientCount: ingredients.length,
    lowStockIngredients: ingredients.filter((i) => Number(i.available_qty) <= Number(i.min_stock_level)).length,
    lowStockProducts: allProducts.filter((p) => Number(p.stock_qty) <= Number(p.min_stock_level)).length,
    ingredientStockValue,
    finishedStockValue,
    totalStockValue: ingredientStockValue + finishedStockValue,
    wastageCount: wastageEvents.length,
    recentMovements: movements.slice(0, 12),
  };

  // Campaign & Content Performance (real tracked events)
  const banners = db.prepare('SELECT id, title, portal, placement, status FROM content_banners').all();
  const collections = db.prepare('SELECT id, title, portal, collection_type, status FROM merchandising_collections').all();
  const events = db.prepare('SELECT * FROM content_events WHERE created_at >= ?').all(cutoffIso);

  const summarizeCampaign = (entityType, id, title, portal, placement, status) => {
    const mine = events.filter((e) => e.entity_type === entityType && String(e.entity_id) === String(id));
    const impressions = mine.filter((e) => e.event_type === 'banner_impression').length;
    const clicks = mine.filter((e) => e.event_type === 'banner_click').length;
    const productViews = mine.filter((e) => e.event_type === 'product_view').length;
    const addToCarts = mine.filter((e) => e.event_type === 'add_to_cart').length;
    const purchases = mine.filter((e) => e.event_type === 'purchase').length;
    const attributedRevenue = mine.filter((e) => e.event_type === 'purchase').reduce((s, e) => s + Number(e.revenue || 0), 0);
    return {
      id,
      entityType,
      title,
      portal,
      placement,
      status,
      impressions,
      clicks,
      ctr: impressions > 0 ? Number(((clicks / impressions) * 100).toFixed(1)) : 0,
      productViews,
      addToCarts,
      purchases,
      attributedRevenue,
    };
  };

  const campaignPerformance = [
    ...banners.map((b) => summarizeCampaign('banner', b.id, b.title, b.portal, b.placement, b.status)),
    ...collections.map((c) => summarizeCampaign('collection', c.id, c.title, c.portal, c.collection_type, c.status)),
  ];

  // Payments & Fulfilment
  const payments = db.prepare('SELECT * FROM payments_refunds WHERE created_at >= ?').all(cutoffIso);
  const paymentAnalytics = {
    totalTransactions: payments.length,
    successful: payments.filter((p) => p.status === 'Successful').length,
    failed: payments.filter((p) => p.status === 'Failed').length,
    refundedCount: payments.filter((p) => p.refund_status && p.refund_status !== 'None').length,
    refundedAmount: payments.reduce((s, p) => s + Number(p.refund_amount || 0), 0),
    gstCollected: orders.reduce((s, o) => s + Number(o.gst_tax || 0), 0),
  };

  const fulfilmentAnalytics = {
    placed: orders.filter((o) => ['Pending', 'Order Placed', 'Payment Confirmed'].includes(o.fulfilment_status)).length,
    processing: orders.filter((o) => ['Order Processing', 'Packed'].includes(o.fulfilment_status)).length,
    shipped: orders.filter((o) => ['Shipped', 'Out for Delivery'].includes(o.fulfilment_status)).length,
    delivered: orders.filter((o) => o.fulfilment_status === 'Delivered').length,
    cancelled: orders.filter((o) => o.fulfilment_status === 'Cancelled').length,
    returned: orders.filter((o) => o.fulfilment_status === 'Returned').length,
  };

  return {
    range,
    channel,
    generatedAt: new Date().toISOString(),
    executive: {
      totalRevenue,
      prevRevenue,
      revenueChangePct,
      totalOrders,
      orderChangePct,
      aov,
      d2cRevenue,
      b2bRevenue,
      d2cOrders: d2cOrders.length,
      b2bOrders: b2bOrders.length,
      newCustomers,
      totalCustomers: allCustomers.length,
      repeatBuyers,
      repeatRate,
      ltv,
    },
    series,
    revenueByCategory,
    products: {
      topByRevenue,
      topByUnits,
      declining,
      growing,
      lowStockHighDemand,
      highViewLowConversion,
    },
    b2b: b2bAnalytics,
    inventory: inventoryAnalytics,
    campaigns: campaignPerformance,
    payments: paymentAnalytics,
    fulfilment: fulfilmentAnalytics,
  };
}

export async function handleContentAndAnalyticsAdmin(req, res, pathname, method, searchParams, db, admin, readBody, sendJson) {
  // ---------------- CONTENT STUDIO: BANNERS & VERSION HISTORY ----------------
  if (pathname === '/api/admin/content/banners' && method === 'GET') {
    const rows = db.prepare('SELECT * FROM content_banners ORDER BY priority ASC, updated_at DESC').all();
    const verStmt = db.prepare('SELECT id, version_number, status, saved_by, created_at, snapshot_json FROM content_banner_versions WHERE banner_id = ? ORDER BY id DESC LIMIT 12');
    const banners = rows.map((b) => ({
      ...b,
      versions: verStmt.all(b.id).map((v) => ({
        id: v.id,
        versionNumber: v.version_number,
        status: v.status,
        savedBy: v.saved_by,
        createdAt: v.created_at,
        snapshot: JSON.parse(v.snapshot_json || '{}'),
      })),
    }));
    return sendJson(res, 200, { banners });
  }

  if (pathname === '/api/admin/content/banners' && method === 'POST') {
    const b = await readBody(req);
    const title = String(b.title || '').trim();
    if (!title) return sendJson(res, 400, { error: 'Banner heading/title is required.' });
    const portal = String(b.portal || 'D2C').toUpperCase();
    const placement = String(b.placement || 'd2c_hero');
    const status = String(b.status || 'draft');
    const startsAt = String(b.startsAt || '');
    const endsAt = String(b.endsAt || '');
    const desktopImage = String(b.desktopImage || '').trim();
    const mobileImage = String(b.mobileImage || desktopImage || '').trim();
    const videoUrl = String(b.videoUrl || '').trim();

    if (status === 'live' && placement !== 'shared_announcement' && !desktopImage && !videoUrl) {
      return sendJson(res, 400, { error: 'A desktop banner image or video is required before publishing live.' });
    }

    const now = new Date().toISOString();
    const publishedAt = status === 'live' ? now : '';
    const publishedBy = status === 'live' ? admin.email : '';
    const r = db.prepare(`
      INSERT INTO content_banners (
        portal, placement, title, subtitle, cta_text, cta_target,
        desktop_image, mobile_image, video_url, device_target, bg_color, text_align, image_position, alt_text,
        status, priority, starts_at, ends_at, updated_by, published_at, published_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      portal, placement, title, String(b.subtitle || ''), String(b.ctaText || 'Explore Now'),
      String(b.ctaTarget || 'Explore'), desktopImage, mobileImage, videoUrl, String(b.deviceTarget || 'all'),
      String(b.bgColor || '#29201D'), String(b.textAlign || 'left'), String(b.imagePosition || 'center'),
      String(b.altText || title), status, Number(b.priority || 1), startsAt, endsAt,
      admin.email, publishedAt, publishedBy, now, now
    );
    const bannerId = Number(r.lastInsertRowid);
    const createdRow = db.prepare('SELECT * FROM content_banners WHERE id = ?').get(bannerId);
    db.prepare(
      'INSERT INTO content_banner_versions (banner_id, version_number, snapshot_json, status, saved_by, created_at) VALUES (?, 1, ?, ?, ?, ?)'
    ).run(bannerId, JSON.stringify(createdRow), status, admin.email, now);

    recordAuditLog(db, admin, 'CREATE_BANNER', 'content_banner', bannerId, { title, portal, placement, status });
    return sendJson(res, 201, { id: bannerId });
  }

  const bannerRestoreMatch = pathname.match(/^\/api\/admin\/content\/banners\/(\d+)\/restore$/);
  if (bannerRestoreMatch && method === 'POST') {
    const id = Number(bannerRestoreMatch[1]);
    const existing = db.prepare('SELECT * FROM content_banners WHERE id = ?').get(id);
    if (!existing) return sendJson(res, 404, { error: 'Banner not found.' });
    const b = await readBody(req);
    const verRow = b.versionId
      ? db.prepare('SELECT * FROM content_banner_versions WHERE id = ? AND banner_id = ?').get(Number(b.versionId), id)
      : db.prepare('SELECT * FROM content_banner_versions WHERE banner_id = ? ORDER BY id DESC LIMIT 1').get(id);
    if (!verRow) return sendJson(res, 404, { error: 'No previous banner version available to restore.' });

    const now = new Date().toISOString();
    const maxV = db.prepare('SELECT COALESCE(MAX(version_number), 0) as m FROM content_banner_versions WHERE banner_id = ?').get(id).m;
    db.prepare(
      'INSERT INTO content_banner_versions (banner_id, version_number, snapshot_json, status, saved_by, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(id, maxV + 1, JSON.stringify(existing), existing.status, admin.email, now);

    const snap = JSON.parse(verRow.snapshot_json || '{}');
    db.prepare(`
      UPDATE content_banners SET
        title = ?, subtitle = ?, cta_text = ?, cta_target = ?,
        desktop_image = ?, mobile_image = ?, video_url = ?, device_target = ?,
        bg_color = ?, text_align = ?, image_position = ?, alt_text = ?,
        status = ?, updated_by = ?, updated_at = ?
      WHERE id = ?
    `).run(
      snap.title ?? existing.title,
      snap.subtitle ?? existing.subtitle,
      snap.cta_text ?? existing.cta_text,
      snap.cta_target ?? existing.cta_target,
      snap.desktop_image ?? existing.desktop_image,
      snap.mobile_image ?? existing.mobile_image,
      snap.video_url ?? existing.video_url ?? '',
      snap.device_target ?? existing.device_target ?? 'all',
      snap.bg_color ?? existing.bg_color,
      snap.text_align ?? existing.text_align,
      snap.image_position ?? existing.image_position,
      snap.alt_text ?? existing.alt_text,
      b.publishRestored ? 'live' : (snap.status || 'live'),
      admin.email,
      now,
      id
    );
    recordAuditLog(db, admin, 'RESTORE_BANNER_VERSION', 'content_banner', id, { restoredVersionId: verRow.id });
    return sendJson(res, 200, { ok: true, restoredFromVersion: verRow.version_number });
  }

  const bannerMatch = pathname.match(/^\/api\/admin\/content\/banners\/(\d+)$/);
  if (bannerMatch && method === 'PATCH') {
    const id = Number(bannerMatch[1]);
    const existing = db.prepare('SELECT * FROM content_banners WHERE id = ?').get(id);
    if (!existing) return sendJson(res, 404, { error: 'Banner not found.' });
    const b = await readBody(req);
    const now = new Date().toISOString();

    const nextStatus = b.status ?? existing.status;
    const nextDesktop = b.desktopImage !== undefined ? String(b.desktopImage).trim() : existing.desktop_image;
    const nextMobile = b.mobileImage !== undefined ? String(b.mobileImage).trim() : (existing.mobile_image || nextDesktop);
    const nextVideo = b.videoUrl !== undefined ? String(b.videoUrl).trim() : (existing.video_url || '');
    const nextPlacement = b.placement ?? existing.placement;

    if (nextStatus === 'live' && nextPlacement !== 'shared_announcement' && !nextDesktop && !nextVideo) {
      return sendJson(res, 400, { error: 'Cannot publish an empty banner position without an image or video.' });
    }

    // Snapshot previous state BEFORE overwriting so Restore Previous Banner always works!
    const maxV = db.prepare('SELECT COALESCE(MAX(version_number), 0) as m FROM content_banner_versions WHERE banner_id = ?').get(id).m;
    db.prepare(
      'INSERT INTO content_banner_versions (banner_id, version_number, snapshot_json, status, saved_by, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(id, maxV + 1, JSON.stringify(existing), existing.status, admin.email, now);

    const publishedAt = nextStatus === 'live' ? now : (existing.published_at || '');
    const publishedBy = nextStatus === 'live' ? admin.email : (existing.published_by || '');

    db.prepare(`
      UPDATE content_banners SET
        portal = ?, placement = ?, title = ?, subtitle = ?, cta_text = ?, cta_target = ?,
        desktop_image = ?, mobile_image = ?, video_url = ?, device_target = ?, bg_color = ?, text_align = ?, image_position = ?,
        alt_text = ?, status = ?, priority = ?, starts_at = ?, ends_at = ?, updated_by = ?,
        published_at = ?, published_by = ?, updated_at = ?
      WHERE id = ?
    `).run(
      b.portal ?? existing.portal,
      nextPlacement,
      b.title ?? existing.title,
      b.subtitle ?? existing.subtitle,
      b.ctaText ?? existing.cta_text,
      b.ctaTarget ?? existing.cta_target,
      nextDesktop,
      nextMobile,
      nextVideo,
      b.deviceTarget ?? existing.device_target ?? 'all',
      b.bgColor ?? existing.bg_color,
      b.textAlign ?? existing.text_align,
      b.imagePosition ?? existing.image_position,
      b.altText ?? existing.alt_text,
      nextStatus,
      b.priority !== undefined ? Number(b.priority) : existing.priority,
      b.startsAt ?? existing.starts_at,
      b.endsAt ?? existing.ends_at,
      admin.email,
      publishedAt,
      publishedBy,
      now,
      id
    );
    recordAuditLog(db, admin, nextStatus === 'live' ? 'PUBLISH_BANNER' : 'UPDATE_BANNER', 'content_banner', id, {
      placement: nextPlacement,
      status: nextStatus,
      title: b.title ?? existing.title,
    });
    return sendJson(res, 200, { ok: true, id, placement: nextPlacement, status: nextStatus });
  }

  if (bannerMatch && method === 'DELETE') {
    const id = Number(bannerMatch[1]);
    db.prepare('DELETE FROM content_banners WHERE id = ?').run(id);
    recordAuditLog(db, admin, 'DELETE_BANNER', 'content_banner', id, {});
    return sendJson(res, 200, { ok: true });
  }

  // ---------------- CONTENT STUDIO: MERCHANDISING COLLECTIONS ----------------
  if (pathname === '/api/admin/content/collections' && method === 'GET') {
    const rows = db.prepare('SELECT * FROM merchandising_collections ORDER BY priority ASC, updated_at DESC').all();
    const collections = rows.map((r) => ({ ...r, items: JSON.parse(r.items_json || '[]') }));
    return sendJson(res, 200, { collections });
  }

  if (pathname === '/api/admin/content/collections' && method === 'POST') {
    const b = await readBody(req);
    const title = String(b.title || '').trim();
    if (!title) return sendJson(res, 400, { error: 'Collection title is required.' });
    const slug =
      String(b.slug || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-') ||
      `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36).slice(-4)}`;
    const now = new Date().toISOString();
    const r = db.prepare(`
      INSERT INTO merchandising_collections (
        slug, title, collection_type, portal, subtitle, status, priority,
        starts_at, ends_at, items_json, updated_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      slug, title, String(b.collectionType || 'trending_week'), String(b.portal || 'D2C').toUpperCase(),
      String(b.subtitle || ''), String(b.status || 'draft'), Number(b.priority || 10),
      String(b.startsAt || ''), String(b.endsAt || ''), JSON.stringify(Array.isArray(b.items) ? b.items : []),
      admin.email, now, now
    );
    recordAuditLog(db, admin, 'CREATE_COLLECTION', 'merchandising_collection', r.lastInsertRowid, { title, portal: b.portal, status: b.status });
    return sendJson(res, 201, { id: r.lastInsertRowid, slug });
  }

  const collMatch = pathname.match(/^\/api\/admin\/content\/collections\/(\d+)$/);
  if (collMatch && method === 'PATCH') {
    const id = Number(collMatch[1]);
    const existing = db.prepare('SELECT * FROM merchandising_collections WHERE id = ?').get(id);
    if (!existing) return sendJson(res, 404, { error: 'Collection not found.' });
    const b = await readBody(req);
    const now = new Date().toISOString();
    db.prepare(`
      UPDATE merchandising_collections SET
        title = ?, collection_type = ?, portal = ?, subtitle = ?, status = ?, priority = ?,
        starts_at = ?, ends_at = ?, items_json = ?, updated_by = ?, updated_at = ?
      WHERE id = ?
    `).run(
      b.title ?? existing.title,
      b.collectionType ?? existing.collection_type,
      b.portal ?? existing.portal,
      b.subtitle ?? existing.subtitle,
      b.status ?? existing.status,
      b.priority !== undefined ? Number(b.priority) : existing.priority,
      b.startsAt ?? existing.starts_at,
      b.endsAt ?? existing.ends_at,
      Array.isArray(b.items) ? JSON.stringify(b.items) : existing.items_json,
      admin.email,
      now,
      id
    );
    recordAuditLog(db, admin, 'UPDATE_COLLECTION', 'merchandising_collection', id, { title: b.title ?? existing.title, status: b.status ?? existing.status });
    return sendJson(res, 200, { ok: true });
  }

  if (collMatch && method === 'DELETE') {
    const id = Number(collMatch[1]);
    db.prepare('DELETE FROM merchandising_collections WHERE id = ?').run(id);
    recordAuditLog(db, admin, 'DELETE_COLLECTION', 'merchandising_collection', id, {});
    return sendJson(res, 200, { ok: true });
  }

  // ---------------- CONTENT STUDIO: CALENDAR, PERFORMANCE & MEDIA LIBRARY ----------------
  if (pathname === '/api/admin/content/calendar' && method === 'GET') {
    const banners = db.prepare('SELECT id, title, portal, placement, status, priority, starts_at, ends_at FROM content_banners').all();
    const collections = db.prepare('SELECT id, title, portal, collection_type as placement, status, priority, starts_at, ends_at FROM merchandising_collections').all();
    const offers = db.prepare('SELECT id, title, code, active, starts_at, ends_at FROM offers').all();
    const items = [
      ...banners.map((b) => ({ ...b, kind: 'Banner' })),
      ...collections.map((c) => ({ ...c, kind: 'Merchandising Collection' })),
      ...offers.map((o) => ({ id: o.id, title: `${o.code} — ${o.title}`, portal: 'D2C', placement: 'Coupon / Offer', status: o.active ? 'live' : 'paused', priority: 5, starts_at: o.starts_at, ends_at: o.ends_at, kind: 'Offer' })),
    ];
    return sendJson(res, 200, { items });
  }

  if (pathname === '/api/admin/content/media' && method === 'GET') {
    const uploads = fs.existsSync(UPLOADS_DIR)
      ? fs.readdirSync(UPLOADS_DIR).filter((f) => /\.(png|jpe?g|webp|svg|mp4|webm)$/i.test(f)).map((f) => ({ name: f, url: `/uploads/${f}`, source: 'Uploaded' }))
      : [];
    const builtIn = fs.existsSync(PUBLIC_PRODUCTS_DIR)
      ? fs.readdirSync(PUBLIC_PRODUCTS_DIR).filter((f) => /\.(png|jpe?g|webp|svg|mp4|webm)$/i.test(f)).slice(0, 32).map((f) => ({ name: f, url: `/products/${f}`, source: 'Catalogue Asset' }))
      : [];
    return sendJson(res, 200, { media: [...uploads, ...builtIn] });
  }

  // ---------------- BUSINESS INTELLIGENCE ANALYTICS ----------------
  if (pathname === '/api/admin/analytics/full' && method === 'GET') {
    const range = searchParams.get('range') || '30d';
    const channel = searchParams.get('channel') || 'ALL';
    return sendJson(res, 200, buildAnalytics(db, range, channel));
  }

  // ---------------- REPORTS ENGINE ----------------
  if (pathname === '/api/admin/reports/generate' && method === 'GET') {
    const type = searchParams.get('type') || 'executive';
    const range = searchParams.get('range') || '30d';
    const channel = searchParams.get('channel') || 'ALL';
    const category = searchParams.get('category') || 'All';
    const analytics = buildAnalytics(db, range, channel);

    let columns = [];
    let rows = [];
    let summary = {};

    if (type === 'executive' || type === 'sales' || type === 'd2c' || type === 'finance' || type === 'fulfilment') {
      const ch = type === 'd2c' ? 'D2C' : channel;
      const daysMap = { '7d': 7, '30d': 30, '90d': 90, '12m': 365 };
      const cutoff = new Date(Date.now() - (daysMap[range] || 30) * 86400000).toISOString();
      const all = db.prepare('SELECT * FROM orders WHERE created_at >= ? ORDER BY created_at DESC').all(cutoff);
      const filtered = ch === 'ALL' ? all : all.filter((o) => o.channel === ch);
      columns = ['Order ID', 'Channel', 'Customer', 'Subtotal', 'Discount', 'GST', 'Total', 'Payment', 'Fulfilment', 'Date'];
      rows = filtered.map((o) => [o.id, o.channel, o.customer_name, o.subtotal, o.discount, o.gst_tax, o.total, o.payment_status, o.fulfilment_status, o.created_at.slice(0, 10)]);
      summary = {
        records: filtered.length,
        totalRevenue: filtered.filter((o) => o.fulfilment_status !== 'Cancelled').reduce((s, o) => s + Number(o.total || 0), 0),
        totalGst: filtered.reduce((s, o) => s + Number(o.gst_tax || 0), 0),
      };
    } else if (type === 'products') {
      const allProds = db.prepare('SELECT * FROM products ORDER BY id ASC').all();
      const filtered = category === 'All' ? allProds : allProds.filter((p) => p.kind === category);
      columns = ['SKU', 'Product', 'Category', 'D2C Price', 'Wholesale/kg', 'MOQ (kg)', 'Stock', 'Published'];
      rows = filtered.map((p) => [p.sku, p.name, p.kind, p.price, p.wholesale_price, p.moq_kg, p.stock_qty, p.published ? 'Yes' : 'No']);
      summary = { records: filtered.length, totalStockUnits: filtered.reduce((s, p) => s + Number(p.stock_qty || 0), 0) };
    } else if (type === 'customers') {
      const custs = db.prepare('SELECT * FROM customers ORDER BY created_at DESC').all();
      columns = ['Customer ID', 'Name', 'Email', 'Phone', 'City', 'Status', 'Joined'];
      rows = custs.map((c) => [c.id, c.name, c.email, c.phone, c.city, c.status, c.created_at.slice(0, 10)]);
      summary = { records: custs.length, repeatRate: `${analytics.executive.repeatRate}%` };
    } else if (type === 'b2b') {
      const biz = db.prepare('SELECT * FROM b2b_businesses ORDER BY created_at DESC').all();
      columns = ['Business ID', 'Company', 'Type', 'Contact', 'GSTIN', 'KYC Status', 'Pricing Tier', 'Status'];
      rows = biz.map((b) => [b.id, b.company_name, b.business_type, b.contact_name, b.gstin, b.kyc_status, b.pricing_tier || 'Standard Wholesale', b.account_status]);
      summary = { records: biz.length, totalRfqs: analytics.b2b.totalRfqs, wholesaleRevenue: analytics.b2b.wholesaleOrderValue };
    } else if (type === 'inventory') {
      const ings = db.prepare('SELECT * FROM ingredients ORDER BY name ASC').all();
      columns = ['Ingredient', 'Category', 'Origin', 'Supplier', 'Cost/unit', 'Available', 'Min Level', 'Stock Value'];
      rows = ings.map((i) => [i.name, i.category, i.origin || '', i.supplier, i.purchase_cost, `${i.available_qty} ${i.unit}`, i.min_stock_level, Math.round(Number(i.available_qty) * Number(i.purchase_cost))]);
      summary = { records: ings.length, stockValue: analytics.inventory.ingredientStockValue, lowStock: analytics.inventory.lowStockIngredients };
    } else if (type === 'campaigns') {
      columns = ['Campaign', 'Type', 'Portal', 'Placement', 'Status', 'Impressions', 'Clicks', 'CTR %', 'Purchases', 'Revenue'];
      rows = analytics.campaigns.map((c) => [c.title, c.entityType, c.portal, c.placement, c.status, c.impressions, c.clicks, c.ctr, c.purchases, c.attributedRevenue]);
      summary = { records: rows.length };
    }

    return sendJson(res, 200, { type, range, channel, category, generatedAt: new Date().toISOString(), columns, rows, summary, analytics });
  }

  if (pathname === '/api/admin/reports/saved' && method === 'GET') {
    return sendJson(res, 200, { saved: db.prepare('SELECT * FROM saved_reports ORDER BY id DESC').all() });
  }

  if (pathname === '/api/admin/reports/saved' && method === 'POST') {
    const b = await readBody(req);
    const name = String(b.name || '').trim();
    if (!name) return sendJson(res, 400, { error: 'Report name is required.' });
    const now = new Date().toISOString();
    const r = db.prepare(
      'INSERT INTO saved_reports (name, report_type, filters_json, schedule_cadence, last_run_at, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(name, String(b.reportType || 'executive'), JSON.stringify(b.filters || {}), String(b.scheduleCadence || 'none'), now, admin.email, now);
    recordAuditLog(db, admin, 'SAVE_REPORT', 'saved_report', r.lastInsertRowid, { name, reportType: b.reportType });
    return sendJson(res, 201, { id: r.lastInsertRowid });
  }

  const savedRepMatch = pathname.match(/^\/api\/admin\/reports\/saved\/(\d+)$/);
  if (savedRepMatch && method === 'DELETE') {
    db.prepare('DELETE FROM saved_reports WHERE id = ?').run(Number(savedRepMatch[1]));
    return sendJson(res, 200, { ok: true });
  }

  // ---------------- STORE SETTINGS (ROLE-GATED) ----------------
  if (pathname === '/api/admin/settings' && method === 'GET') {
    const rows = db.prepare('SELECT key, value_json, updated_by, updated_at FROM store_settings').all();
    const settings = {};
    for (const r of rows) settings[r.key] = JSON.parse(r.value_json || '{}');
    return sendJson(res, 200, { settings, role: admin.role });
  }

  if (pathname === '/api/admin/settings' && method === 'PATCH') {
    const b = await readBody(req);
    const section = String(b.section || 'store');
    if (['security', 'tax', 'payments'].includes(section) && admin.role !== 'super_admin') {
      return sendJson(res, 403, { error: 'Only super_admin can modify sensitive security, tax, or payment settings.' });
    }
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO store_settings (key, value_json, updated_by, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_by = excluded.updated_by, updated_at = excluded.updated_at
    `).run(section, JSON.stringify(b.value || {}), admin.email, now);
    recordAuditLog(db, admin, 'UPDATE_SETTINGS', 'store_settings', section, {});
    return sendJson(res, 200, { ok: true });
  }

  return null;
}
