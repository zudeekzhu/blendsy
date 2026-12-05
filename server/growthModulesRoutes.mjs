import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { getAuthenticatedUser, hashPassword, recordAuditLog } from './auth.mjs';
import { UPLOADS_DIR } from './db.mjs';

export const EDITORIAL_CATEGORIES = [
  'Spice Stories',
  'Flavour of the Month',
  'The Art of Blending',
  'Regional Flavours',
  'Recipe Editorials',
  'Behind the Blend',
  'Seasonal Collections',
];

export const SUBMISSION_STATUSES = [
  'Draft',
  'Submitted',
  'Under Review',
  'Changes Requested',
  'Approved',
  'Rejected',
  'Published',
];

const FREQ_DAYS = {
  'Every 15 days': 15,
  'Every 30 days': 30,
  'Every 45 days': 45,
  'Every 60 days': 60,
  'Every 90 days': 90,
};

function addDaysIso(baseDate, days) {
  const d = new Date(baseDate);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function safeJson(str, fallback) {
  try {
    return str ? JSON.parse(str) : fallback;
  } catch {
    return fallback;
  }
}

function parseSubmission(row, history = []) {
  return {
    id: row.id,
    creatorId: row.creator_id,
    creatorUserId: row.creator_user_id,
    creatorName: row.creator_name,
    creatorEmail: row.creator_email,
    status: row.status,
    name: row.name,
    description: row.description,
    category: row.category,
    ingredients: safeJson(row.ingredients_json, []),
    images: safeJson(row.images_json, []),
    videoUrl: row.video_url || '',
    variants: safeJson(row.variants_json, []),
    suggestedPrice: Number(row.suggested_price || 0),
    approvedPrice: row.approved_price != null ? Number(row.approved_price) : null,
    benefits: safeJson(row.benefits_json, []),
    recipeSuggestions: safeJson(row.recipe_suggestions_json, []),
    usp: row.usp || '',
    creatorNotes: row.creator_notes || '',
    adminFeedback: row.admin_feedback || '',
    rejectionReason: row.rejection_reason || '',
    publishedProductId: row.published_product_id || null,
    reviewedBy: row.reviewed_by || '',
    originalSubmission: safeJson(row.original_json, {}),
    revisedVersion: safeJson(row.revised_json, {}),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    approvalHistory: history.map((h) => ({
      id: h.id,
      fromStatus: h.from_status,
      toStatus: h.to_status,
      actorType: h.actor_type,
      actorEmail: h.actor_email,
      comment: h.comment,
      createdAt: h.created_at,
    })),
  };
}

function parseEditorial(row, db) {
  const productIds = safeJson(row.related_product_ids_json, []);
  let relatedProducts = [];
  if (productIds.length > 0 && db) {
    const placeholders = productIds.map(() => '?').join(',');
    relatedProducts = db
      .prepare(
        `SELECT id, sku, name, kind, unit, price, mrp, image, heat, note, origin, stock_qty, source_type, creator_name
         FROM products WHERE id IN (${placeholders}) AND published = 1 AND archived = 0`
      )
      .all(...productIds);
  }
  return {
    id: row.id,
    slug: row.slug,
    category: row.category,
    title: row.title,
    intro: row.intro,
    content: row.content,
    coverImage: row.cover_image,
    gallery: safeJson(row.gallery_json, []),
    videoUrl: row.video_url || '',
    featuredIngredients: safeJson(row.featured_ingredients_json, []),
    relatedRecipes: safeJson(row.related_recipes_json, []),
    relatedProductIds: productIds,
    relatedProducts,
    collectionCta: row.collection_cta || 'Shop This Collection',
    status: row.status,
    scheduledAt: row.scheduled_at || '',
    publishedAt: row.published_at || '',
    author: row.author || 'Blendsy Editorial',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function requireVerifiedCreator(db, req, res, sendJson) {
  const user = getAuthenticatedUser(db, req);
  if (!user) {
    sendJson(res, 401, { error: 'Authentication required.' });
    return null;
  }
  if (!user.isVerifiedCreator || !user.creatorProfile) {
    sendJson(res, 403, { error: 'Verified Creator access required. Only admin-approved creators can access Creator Workspace.' });
    return null;
  }
  return { user, creator: user.creatorProfile };
}

function computeCreatorAnalytics(db, { creatorId = null, startIso, endIso, prevStartIso, prevEndIso }) {
  const whereCreator = creatorId ? 'AND creator_id = ?' : '';
  const argsCur = creatorId ? [startIso, endIso, creatorId] : [startIso, endIso];
  const argsPrev = creatorId ? [prevStartIso, prevEndIso, creatorId] : [prevStartIso, prevEndIso];

  const curEvents = db
    .prepare(`SELECT * FROM creator_analytics_events WHERE created_at >= ? AND created_at <= ? ${whereCreator}`)
    .all(...argsCur);
  const prevEvents = db
    .prepare(`SELECT * FROM creator_analytics_events WHERE created_at >= ? AND created_at <= ? ${whereCreator}`)
    .all(...argsPrev);

  const summarize = (events) => {
    const views = events.filter((e) => e.event_type === 'product_view').length;
    const clicks = events.filter((e) => e.event_type === 'product_click').length;
    const addToCarts = events.filter((e) => e.event_type === 'add_to_cart').length;
    const purchases = events.filter((e) => e.event_type === 'purchase').length;
    const likes = events.filter((e) => e.event_type === 'like').length;
    const saves = events.filter((e) => e.event_type === 'save').length;
    const shares = events.filter((e) => e.event_type === 'share').length;
    const postVisits = events.filter((e) => e.event_type === 'post_visit').length;
    const revenue = events
      .filter((e) => e.event_type === 'purchase')
      .reduce((s, e) => s + Number(e.revenue || 0), 0);
    const visitorCounts = new Map();
    for (const e of events) {
      const vid = e.visitor_id || e.user_id || `anon-${e.id}`;
      visitorCounts.set(vid, (visitorCounts.get(vid) || 0) + 1);
    }
    const uniqueVisitors = visitorCounts.size;
    const returningVisitors = [...visitorCounts.values()].filter((c) => c > 1).length;
    const conversionRate = views > 0 ? Number(((purchases / views) * 100).toFixed(2)) : 0;
    return {
      views,
      uniqueVisitors,
      returningVisitors,
      clicks,
      addToCarts,
      purchases,
      conversionRate,
      revenue: Number(revenue.toFixed(2)),
      likes,
      saves,
      shares,
      postVisits,
      engagementTotal: likes + saves + shares,
    };
  };

  const cur = summarize(curEvents);
  const prev = summarize(prevEvents);

  const pctDelta = (c, p) => {
    if (p === 0) return c > 0 ? 100 : 0;
    return Number((((c - p) / p) * 100).toFixed(1));
  };

  // Product-level breakdown
  const prodRows = creatorId
    ? db.prepare('SELECT id, name, kind, price, image, stock_qty FROM products WHERE creator_id = ?').all(creatorId)
    : db.prepare("SELECT id, name, kind, price, image, stock_qty, creator_name FROM products WHERE source_type = 'creator'").all();

  const productAnalytics = prodRows.map((p) => {
    const pe = curEvents.filter((e) => Number(e.product_id) === Number(p.id));
    const views = pe.filter((e) => e.event_type === 'product_view').length;
    const clicks = pe.filter((e) => e.event_type === 'product_click').length;
    const addToCarts = pe.filter((e) => e.event_type === 'add_to_cart').length;
    const sales = pe.filter((e) => e.event_type === 'purchase').length;
    const revenue = pe.filter((e) => e.event_type === 'purchase').reduce((s, e) => s + Number(e.revenue || 0), 0);
    const conv = views > 0 ? Number(((sales / views) * 100).toFixed(2)) : 0;
    let reviewStats = { cnt: 0, avg_rating: null };
    try {
      reviewStats =
        db.prepare('SELECT COUNT(*) as cnt, AVG(rating) as avg_rating FROM product_reviews WHERE product_id = ?').get(p.id) ||
        reviewStats;
    } catch {
      reviewStats = { cnt: 0, avg_rating: null };
    }
    return {
      productId: p.id,
      name: p.name,
      category: p.kind,
      price: p.price,
      image: p.image,
      creatorName: p.creator_name || '',
      views,
      clicks,
      addToCarts,
      sales,
      revenue: Number(revenue.toFixed(2)),
      conversionRate: conv,
      avgRating: reviewStats?.avg_rating ? Number(reviewStats.avg_rating.toFixed(1)) : null,
      reviewCount: reviewStats?.cnt || 0,
    };
  });

  // Daily series for charts
  const dailyMap = new Map();
  for (const e of curEvents) {
    const day = String(e.created_at || '').slice(0, 10);
    if (!day) continue;
    if (!dailyMap.has(day)) {
      dailyMap.set(day, { date: day, views: 0, clicks: 0, addToCarts: 0, purchases: 0, revenue: 0 });
    }
    const bucket = dailyMap.get(day);
    if (e.event_type === 'product_view') bucket.views += 1;
    if (e.event_type === 'product_click') bucket.clicks += 1;
    if (e.event_type === 'add_to_cart') bucket.addToCarts += 1;
    if (e.event_type === 'purchase') {
      bucket.purchases += 1;
      bucket.revenue += Number(e.revenue || 0);
    }
  }
  const dailySeries = [...dailyMap.values()].sort((a, b) => a.date.localeCompare(b.date));

  // Commissions & Payouts
  const commRows = creatorId
    ? db.prepare('SELECT * FROM creator_commissions WHERE creator_id = ? ORDER BY created_at DESC').all(creatorId)
    : db.prepare('SELECT * FROM creator_commissions ORDER BY created_at DESC').all();
  const totalCommission = commRows.reduce((s, c) => s + Number(c.commission_amount || 0), 0);
  const pendingPayouts = commRows
    .filter((c) => c.payout_status === 'Pending')
    .reduce((s, c) => s + Number(c.commission_amount || 0), 0);
  const completedPayouts = commRows
    .filter((c) => c.payout_status === 'Completed')
    .reduce((s, c) => s + Number(c.commission_amount || 0), 0);

  // Actionable Insights derived strictly from real data
  const insights = [];
  if (cur.views === 0) {
    insights.push({
      type: 'info',
      title: 'Start Driving Traffic to Your Blends',
      detail: 'No product views recorded in this date range yet. Share your published blend link or submit a new signature masala to begin tracking live conversion metrics.',
    });
  } else {
    if (cur.views > 0 && cur.addToCarts === 0) {
      insights.push({
        type: 'warning',
        title: 'Views Without Add-to-Cart Activity',
        detail: `Your products received ${cur.views} view(s) but 0 cart additions. Consider refining product photography, pack variants, or recipe suggestions.`,
      });
    }
    if (cur.addToCarts > cur.purchases && cur.addToCarts > 0) {
      insights.push({
        type: 'tip',
        title: 'Cart-to-Checkout Opportunity',
        detail: `${cur.addToCarts} cart addition(s) resulted in ${cur.purchases} completed purchase(s). Adding clear tasting notes and pairing tips improves checkout completion.`,
      });
    }
    const topProd = [...productAnalytics].sort((a, b) => b.views - a.views)[0];
    if (topProd && topProd.views > 0) {
      insights.push({
        type: 'success',
        title: `Top Performing Blend: ${topProd.name}`,
        detail: `${topProd.name} leads with ${topProd.views} view(s), ${topProd.addToCarts} cart add(s), and ₹${topProd.revenue.toLocaleString('en-IN')} in tracked revenue.`,
      });
    }
  }

  return {
    overview: {
      ...cur,
      growth: {
        viewsPct: pctDelta(cur.views, prev.views),
        visitorsPct: pctDelta(cur.uniqueVisitors, prev.uniqueVisitors),
        purchasesPct: pctDelta(cur.purchases, prev.purchases),
        revenuePct: pctDelta(cur.revenue, prev.revenue),
      },
      previousPeriod: prev,
    },
    funnel: [
      { stage: 'Product Views', count: cur.views },
      { stage: 'Product Clicks', count: cur.clicks },
      { stage: 'Add to Cart', count: cur.addToCarts },
      { stage: 'Purchase', count: cur.purchases },
    ],
    products: productAnalytics,
    dailySeries,
    commissions: {
      totalEarned: Number(totalCommission.toFixed(2)),
      pendingPayouts: Number(pendingPayouts.toFixed(2)),
      completedPayouts: Number(completedPayouts.toFixed(2)),
      records: commRows.slice(0, 25),
    },
    insights,
  };
}

function resolveDateRange(searchParams) {
  const range = searchParams.get('range') || '30d';
  const now = new Date();
  let start;
  let end = new Date(now);
  if (range === 'custom' && searchParams.get('startDate') && searchParams.get('endDate')) {
    start = new Date(`${searchParams.get('startDate')}T00:00:00.000Z`);
    end = new Date(`${searchParams.get('endDate')}T23:59:59.999Z`);
  } else {
    const days = range === '7d' ? 7 : range === '90d' ? 90 : 30;
    start = new Date(now.getTime() - days * 86400000);
  }
  const spanMs = Math.max(86400000, end.getTime() - start.getTime());
  const prevEnd = new Date(start.getTime() - 1);
  const prevStart = new Date(prevEnd.getTime() - spanMs);
  return {
    range,
    startIso: start.toISOString(),
    endIso: end.toISOString(),
    prevStartIso: prevStart.toISOString(),
    prevEndIso: prevEnd.toISOString(),
  };
}

export function recordOrderCreatorAttribution(db, { orderId, items = [], userId = '' }) {
  const now = new Date().toISOString();
  for (const it of items) {
    if (!it.productId) continue;
    const prod = db.prepare('SELECT id, name, creator_id, source_type FROM products WHERE id = ?').get(it.productId);
    if (!prod || !prod.creator_id) continue;
    const gross = Number(it.unitPrice || it.price || 0) * Number(it.qty || 1);
    const rate = 0.15;
    const comm = Number((gross * rate).toFixed(2));
    db.prepare(
      `INSERT INTO creator_analytics_events (creator_id, product_id, visitor_id, user_id, event_type, revenue, order_id, meta_json, created_at)
       VALUES (?, ?, ?, ?, 'purchase', ?, ?, ?, ?)`
    ).run(prod.creator_id, prod.id, userId || 'customer', userId || '', gross, orderId, JSON.stringify({ qty: it.qty || 1 }), now);
    db.prepare(
      `INSERT INTO creator_commissions (creator_id, order_id, product_id, product_name, gross_amount, commission_rate, commission_amount, payout_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'Pending', ?)`
    ).run(prod.creator_id, orderId, prod.id, prod.name, gross, rate, comm, now);
  }
}

export async function handlePublicGrowthRoutes(req, res, pathname, method, searchParams, db, readBody, sendJson) {
  // =========================================================================
  // MODULE 1: SUBSCRIPTION PLANS & CUSTOMER SUBSCRIPTIONS
  // =========================================================================
  if (pathname === '/api/subscriptions/plans' && method === 'GET') {
    const plans = db.prepare('SELECT * FROM subscription_plans WHERE active = 1 ORDER BY duration_months ASC').all();
    const razorpayConfigured = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
    return sendJson(res, 200, {
      plans,
      paymentIntegration: {
        provider: razorpayConfigured ? 'razorpay' : 'pay_per_cycle',
        recurringMandateSupported: razorpayConfigured,
        notice: razorpayConfigured
          ? 'Recurring billing via Razorpay Subscriptions requires explicit mandate authorization.'
          : 'Live recurring mandate gateway is not configured in this environment. Subscriptions are created with explicit consent in Pay-Per-Cycle / Renewal Reminder mode (no simulated recurring charges).',
      },
    });
  }

  if (pathname === '/api/subscriptions/my' && method === 'GET') {
    const user = getAuthenticatedUser(db, req);
    if (!user) return sendJson(res, 401, { error: 'Please sign in to view your subscriptions.' });
    const subs = db
      .prepare('SELECT * FROM customer_subscriptions WHERE user_id = ? ORDER BY created_at DESC')
      .all(user.id)
      .map((s) => {
        const deliveries = db
          .prepare('SELECT * FROM subscription_deliveries WHERE subscription_id = ? ORDER BY scheduled_date DESC')
          .all(s.id);
        return {
          ...s,
          deliveryAddress: safeJson(s.delivery_address_json, {}),
          consentGiven: Boolean(s.consent_given),
          reminderEnabled: Boolean(s.reminder_enabled),
          skipNext: Boolean(s.skip_next),
          deliveries,
        };
      });
    return sendJson(res, 200, { subscriptions: subs });
  }

  if (pathname === '/api/subscriptions' && method === 'POST') {
    const user = getAuthenticatedUser(db, req);
    if (!user) return sendJson(res, 401, { error: 'Please sign in to create a subscription.' });
    const b = await readBody(req);
    if (!b.consentGiven) {
      return sendJson(res, 400, { error: 'Explicit customer consent is required before activating a subscription.' });
    }
    const plan = db.prepare('SELECT * FROM subscription_plans WHERE id = ? AND active = 1').get(Number(b.planId));
    if (!plan) return sendJson(res, 400, { error: 'Selected subscription plan is invalid or inactive.' });

    const prod = b.productId
      ? db.prepare('SELECT * FROM products WHERE id = ?').get(Number(b.productId))
      : db.prepare('SELECT * FROM products WHERE lower(name) = ? LIMIT 1').get(String(b.productName || '').toLowerCase());
    if (!prod) return sendJson(res, 404, { error: 'Product not found in Blendsy catalogue.' });

    const qty = Math.max(1, Math.min(20, Number(b.quantity || 1)));
    const freq = FREQ_DAYS[b.frequency] ? b.frequency : plan.default_frequency || 'Every 30 days';
    const address = b.deliveryAddress && typeof b.deliveryAddress === 'object' ? b.deliveryAddress : {
      name: user.name,
      phone: user.phone || '',
      address: user.address || '',
      city: user.city || '',
      pin: user.pin || '',
    };
    if (!String(address.address || '').trim()) {
      return sendJson(res, 400, { error: 'Delivery address is required for subscription deliveries.' });
    }

    const unitPrice = Number(prod.discount_price || prod.price);
    const gross = unitPrice * qty;
    const discountAmt = Number(((gross * Number(plan.discount_percent || 0)) / 100).toFixed(2));
    const cycleTotal = Number((gross - discountAmt).toFixed(2));
    const now = new Date().toISOString();
    const daysStep = FREQ_DAYS[freq] || 30;
    const nextBillingDate = addDaysIso(now, daysStep);
    const nextDeliveryDate = addDaysIso(now, 3);
    const subId = 'SUB-' + Date.now().toString().slice(-6);
    const razorpayConfigured = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);

    // Create initial order record linked to existing orders system (honest Pending status — never simulated Paid)
    const orderId = 'ORD-SUB-' + Date.now().toString().slice(-6);
    const gst = Number((cycleTotal * 0.05).toFixed(2));
    const grandTotal = Number((cycleTotal + gst).toFixed(2));

    db.prepare(
      `INSERT INTO orders (
        id, channel, customer_id, customer_name, customer_email, customer_phone,
        delivery_json, delivery_option, subtotal, discount, gst_tax, delivery_fee, total,
        coupon_code, payment_method, payment_status, fulfilment_status, tracking_step,
        internal_notes, created_at, updated_at
      ) VALUES (?, 'D2C', ?, ?, ?, ?, ?, 'standard', ?, ?, ?, 0, ?, ?, ?, 'Pending', 'Pending', 0, ?, ?, ?)`
    ).run(
      orderId,
      user.id,
      address.name || user.name,
      user.email,
      address.phone || user.phone || '',
      JSON.stringify(address),
      gross,
      discountAmt,
      gst,
      grandTotal,
      `SUB-${plan.slug.toUpperCase()}`,
      razorpayConfigured ? 'Razorpay Mandate' : 'Pay-Per-Cycle',
      `Initial cycle for subscription ${subId} (${plan.name}, ${freq})`,
      now,
      now
    );

    db.prepare(
      'INSERT INTO order_items (order_id, product_id, name, unit, qty, unit_price) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(orderId, prod.id, prod.name, prod.unit || '100 g', qty, unitPrice);

    db.prepare(
      `INSERT INTO customer_subscriptions (
        id, user_id, customer_email, customer_name, product_id, product_name, product_image,
        plan_id, plan_name, duration_months, frequency, quantity, unit_price, discount_percent,
        cycle_total, delivery_address_json, status, consent_given, consent_timestamp,
        payment_provider, payment_mandate_status, next_billing_date, next_delivery_date,
        reminder_enabled, skip_next, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active', 1, ?, ?, ?, ?, ?, 1, 0, ?, ?)`
    ).run(
      subId,
      user.id,
      user.email,
      user.name,
      prod.id,
      prod.name,
      prod.image || '',
      plan.id,
      plan.name,
      plan.duration_months,
      freq,
      qty,
      unitPrice,
      plan.discount_percent,
      grandTotal,
      JSON.stringify(address),
      now,
      razorpayConfigured ? 'razorpay' : 'pay_per_cycle',
      razorpayConfigured ? 'mandate_pending' : 'pay_per_cycle_consent',
      nextBillingDate,
      nextDeliveryDate,
      now,
      now
    );

    db.prepare(
      `INSERT INTO subscription_deliveries (subscription_id, order_id, scheduled_date, status, amount, note, created_at)
       VALUES (?, ?, ?, 'Ordered', ?, ?, ?)`
    ).run(subId, orderId, nextDeliveryDate, grandTotal, 'Initial subscription cycle order placed (awaiting payment verification).', now);

    db.prepare(
      `INSERT INTO subscription_deliveries (subscription_id, order_id, scheduled_date, status, amount, note, created_at)
       VALUES (?, '', ?, 'Scheduled', ?, 'Upcoming replenishment cycle', ?)`
    ).run(subId, nextBillingDate, grandTotal, now);

    return sendJson(res, 201, {
      id: subId,
      orderId,
      status: 'Active',
      cycleTotal: grandTotal,
      nextBillingDate,
      nextDeliveryDate,
      paymentMandateStatus: razorpayConfigured ? 'mandate_pending' : 'pay_per_cycle_consent',
    });
  }

  const subMatch = pathname.match(/^\/api\/subscriptions\/([^/]+)$/);
  if (subMatch && method === 'PATCH') {
    const user = getAuthenticatedUser(db, req);
    if (!user) return sendJson(res, 401, { error: 'Authentication required.' });
    const subId = decodeURIComponent(subMatch[1]);
    const sub = db.prepare('SELECT * FROM customer_subscriptions WHERE id = ?').get(subId);
    if (!sub) return sendJson(res, 404, { error: 'Subscription not found.' });
    if (sub.user_id !== user.id) {
      return sendJson(res, 403, { error: 'You can only manage your own subscriptions.' });
    }

    const b = await readBody(req);
    const now = new Date().toISOString();
    let status = sub.status;
    let qty = sub.quantity;
    let frequency = sub.frequency;
    let nextBilling = sub.next_billing_date;
    let nextDelivery = sub.next_delivery_date;
    let skipNext = sub.skip_next;
    let reminderEnabled = sub.reminder_enabled;
    let addressJson = sub.delivery_address_json;

    if (b.action === 'pause') status = 'Paused';
    if (b.action === 'resume') status = 'Active';
    if (b.action === 'cancel') status = 'Cancelled';
    if (b.action === 'skip') {
      const step = FREQ_DAYS[frequency] || 30;
      nextBilling = addDaysIso(nextBilling, step);
      nextDelivery = addDaysIso(nextDelivery, step);
      skipNext = 1;
      db.prepare(
        `INSERT INTO subscription_deliveries (subscription_id, order_id, scheduled_date, status, amount, note, created_at)
         VALUES (?, '', ?, 'Skipped', 0, 'Skipped by customer', ?)`
      ).run(subId, sub.next_delivery_date, now);
    }
    if (b.quantity !== undefined) qty = Math.max(1, Math.min(20, Number(b.quantity) || 1));
    if (b.frequency && FREQ_DAYS[b.frequency]) frequency = b.frequency;
    if (b.reminderEnabled !== undefined) reminderEnabled = b.reminderEnabled ? 1 : 0;
    if (b.deliveryAddress && typeof b.deliveryAddress === 'object') {
      addressJson = JSON.stringify(b.deliveryAddress);
    }

    const gross = Number(sub.unit_price) * qty;
    const disc = Number(((gross * Number(sub.discount_percent || 0)) / 100).toFixed(2));
    const cycleTotal = Number(((gross - disc) * 1.05).toFixed(2));

    db.prepare(
      `UPDATE customer_subscriptions
       SET status = ?, quantity = ?, frequency = ?, cycle_total = ?, delivery_address_json = ?,
           next_billing_date = ?, next_delivery_date = ?, reminder_enabled = ?, skip_next = ?, updated_at = ?
       WHERE id = ?`
    ).run(status, qty, frequency, cycleTotal, addressJson, nextBilling, nextDelivery, reminderEnabled, skipNext, now, subId);

    const updated = db.prepare('SELECT * FROM customer_subscriptions WHERE id = ?').get(subId);
    return sendJson(res, 200, {
      subscription: {
        ...updated,
        deliveryAddress: safeJson(updated.delivery_address_json, {}),
        reminderEnabled: Boolean(updated.reminder_enabled),
        skipNext: Boolean(updated.skip_next),
      },
    });
  }

  // =========================================================================
  // MODULE 7: CREATOR INVITATION ACCEPTANCE & 11-SECTION VERIFIED WORKSPACE
  // =========================================================================
  if (pathname === '/api/creator/accept-invite' && method === 'POST') {
    const user = getAuthenticatedUser(db, req);
    if (!user) return sendJson(res, 401, { error: 'Please sign in with your invited email address first.' });
    const b = await readBody(req);
    const rawToken = String(b.inviteToken || '').trim();
    if (!rawToken) return sendJson(res, 400, { error: 'Invitation token is required.' });
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const invited = db
      .prepare("SELECT * FROM creators WHERE lower(email) = ? AND invite_token_hash = ? AND invite_token_hash != ''")
      .get(String(user.email || '').toLowerCase(), tokenHash);
    if (!invited) {
      return sendJson(res, 403, { error: 'Invalid or expired creator invitation token for this email.' });
    }
    if (invited.account_status !== 'active') {
      return sendJson(res, 403, { error: 'This creator account has been deactivated by an administrator.' });
    }
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE creators
       SET user_id = ?, verified_email = 1, invitation_status = 'accepted', approval_status = 'approved',
           invite_token_hash = '', last_login_at = ?
       WHERE id = ?`
    ).run(user.id, now, invited.id);
    const updatedCreator = db.prepare('SELECT * FROM creators WHERE id = ?').get(invited.id);
    return sendJson(res, 200, { ok: true, creator: updatedCreator });
  }

  if (pathname === '/api/creator/workspace' && method === 'GET') {
    const auth = requireVerifiedCreator(db, req, res, sendJson);
    if (!auth) return;
    const { user, creator } = auth;
    const dates = resolveDateRange(searchParams);
    const analytics = computeCreatorAnalytics(db, { creatorId: creator.id, ...dates });

    const subRows = db
      .prepare('SELECT * FROM creator_product_submissions WHERE creator_id = ? OR creator_user_id = ? ORDER BY updated_at DESC')
      .all(creator.id, user.id);
    const submissions = subRows.map((r) => {
      const hist = db.prepare('SELECT * FROM product_approval_history WHERE submission_id = ? ORDER BY id DESC').all(r.id);
      return parseSubmission(r, hist);
    });

    const collections = db
      .prepare('SELECT * FROM creator_collections WHERE creator_id = ? ORDER BY updated_at DESC')
      .all(creator.id)
      .map((c) => ({ ...c, productIds: safeJson(c.product_ids_json, []) }));

    const campaigns = db
      .prepare('SELECT * FROM creator_campaigns WHERE creator_id = ? ORDER BY updated_at DESC')
      .all(creator.id);

    const recentHistory = db
      .prepare(
        `SELECT h.*, s.name as product_name
         FROM product_approval_history h
         JOIN creator_product_submissions s ON s.id = h.submission_id
         WHERE s.creator_id = ? OR s.creator_user_id = ?
         ORDER BY h.id DESC LIMIT 15`
      )
      .all(creator.id, user.id);

    const notifications = [];
    for (const s of submissions) {
      if (s.status === 'Changes Requested') {
        notifications.push({
          id: `chg-${s.id}`,
          type: 'warning',
          title: `Changes requested on "${s.name}"`,
          message: s.adminFeedback || 'Please review admin feedback and resubmit.',
          createdAt: s.updatedAt,
        });
      } else if (s.status === 'Published') {
        notifications.push({
          id: `pub-${s.id}`,
          type: 'success',
          title: `"${s.name}" is Published & Live!`,
          message: `Live in Blendsy Storefront (Catalogue #${s.publishedProductId}).`,
          createdAt: s.updatedAt,
        });
      }
    }
    if (analytics.commissions.pendingPayouts > 0) {
      notifications.push({
        id: 'comm-pending',
        type: 'info',
        title: `₹${analytics.commissions.pendingPayouts.toLocaleString('en-IN')} in pending creator commissions`,
        message: 'Earned from verified customer orders of your published blends.',
        createdAt: new Date().toISOString(),
      });
    }

    return sendJson(res, 200, {
      creator,
      submissions,
      collections,
      campaigns,
      notifications,
      recentActivities: recentHistory,
      analytics,
    });
  }

  if (pathname === '/api/creator/collections' && method === 'POST') {
    const auth = requireVerifiedCreator(db, req, res, sendJson);
    if (!auth) return;
    const b = await readBody(req);
    const title = String(b.title || '').trim();
    if (!title) return sendJson(res, 400, { error: 'Collection title is required.' });
    const now = new Date().toISOString();
    const r = db
      .prepare('INSERT INTO creator_collections (creator_id, title, description, product_ids_json, active, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?)')
      .run(auth.creator.id, title, String(b.description || ''), JSON.stringify(Array.isArray(b.productIds) ? b.productIds : []), now, now);
    return sendJson(res, 201, { id: Number(r.lastInsertRowid), title });
  }

  const collDelMatch = pathname.match(/^\/api\/creator\/collections\/(\d+)$/);
  if (collDelMatch && method === 'DELETE') {
    const auth = requireVerifiedCreator(db, req, res, sendJson);
    if (!auth) return;
    db.prepare('DELETE FROM creator_collections WHERE id = ? AND creator_id = ?').run(Number(collDelMatch[1]), auth.creator.id);
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === '/api/creator/campaigns' && method === 'POST') {
    const auth = requireVerifiedCreator(db, req, res, sendJson);
    if (!auth) return;
    const b = await readBody(req);
    const title = String(b.title || '').trim();
    if (!title) return sendJson(res, 400, { error: 'Campaign title is required.' });
    const now = new Date().toISOString();
    const r = db
      .prepare('INSERT INTO creator_campaigns (creator_id, title, campaign_type, discount_code, status, starts_at, ends_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(
        auth.creator.id,
        title,
        String(b.campaignType || 'Seasonal Drop'),
        String(b.discountCode || '').toUpperCase(),
        String(b.status || 'Active'),
        String(b.startsAt || ''),
        String(b.endsAt || ''),
        now,
        now
      );
    return sendJson(res, 201, { id: Number(r.lastInsertRowid), title });
  }

  if (pathname === '/api/creator/profile' && method === 'PATCH') {
    const auth = requireVerifiedCreator(db, req, res, sendJson);
    if (!auth) return;
    const b = await readBody(req);
    const cur = db.prepare('SELECT * FROM creators WHERE id = ?').get(auth.creator.id);
    db.prepare(
      'UPDATE creators SET name = ?, speciality = ?, location = ?, bio = ?, social_links = ?, avatar = ? WHERE id = ?'
    ).run(
      b.name !== undefined ? String(b.name).trim() || cur.name : cur.name,
      b.speciality ?? cur.speciality,
      b.location ?? cur.location,
      b.bio ?? cur.bio,
      b.socialLinks ?? cur.social_links,
      b.avatar ?? cur.avatar,
      auth.creator.id
    );
    return sendJson(res, 200, { ok: true, creator: db.prepare('SELECT * FROM creators WHERE id = ?').get(auth.creator.id) });
  }

  // =========================================================================
  // MODULE 2: CREATOR MEDIA UPLOAD & PRODUCT SUBMISSIONS (STRICT VERIFIED GATE)
  // =========================================================================
  if (pathname === '/api/creator/upload' && method === 'POST') {
    const auth = requireVerifiedCreator(db, req, res, sendJson);
    if (!auth) return;
    const body = await readBody(req, 15 * 1024 * 1024);
    const dataUrl = String(body.dataUrl || '');
    const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) return sendJson(res, 400, { error: 'Invalid base64 media dataUrl.' });
    const mime = match[1];
    const allowedExt = {
      'image/png': '.png',
      'image/jpeg': '.jpg',
      'image/webp': '.webp',
      'video/mp4': '.mp4',
      'video/webm': '.webm',
    };
    const ext = allowedExt[mime];
    if (!ext) return sendJson(res, 400, { error: 'Only PNG, JPG, WEBP images or MP4/WEBM videos are allowed.' });
    const safeName = `creator-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
    fs.writeFileSync(path.join(UPLOADS_DIR, safeName), Buffer.from(match[2], 'base64'));
    return sendJson(res, 201, { url: `/uploads/${safeName}`, filename: safeName, mime });
  }

  if (pathname === '/api/creator/products' && method === 'GET') {
    const auth = requireVerifiedCreator(db, req, res, sendJson);
    if (!auth) return;
    const { user, creator } = auth;
    const rows = db
      .prepare('SELECT * FROM creator_product_submissions WHERE creator_id = ? OR creator_user_id = ? ORDER BY updated_at DESC')
      .all(creator.id, user.id);
    const submissions = rows.map((r) => {
      const history = db
        .prepare('SELECT * FROM product_approval_history WHERE submission_id = ? ORDER BY id DESC')
        .all(r.id);
      return parseSubmission(r, history);
    });
    return sendJson(res, 200, { creator, submissions });
  }

  if (pathname === '/api/creator/products' && method === 'POST') {
    const auth = requireVerifiedCreator(db, req, res, sendJson);
    if (!auth) return;
    const { user, creator } = auth;
    const b = await readBody(req);
    const name = String(b.name || '').trim();
    if (!name) return sendJson(res, 400, { error: 'Product name is required.' });
    const status = b.saveAsDraft ? 'Draft' : 'Submitted';
    if (status === 'Submitted' && (!String(b.description || '').trim() || !Number(b.suggestedPrice))) {
      return sendJson(res, 400, { error: 'Description and suggested price are required to submit for approval.' });
    }
    const now = new Date().toISOString();
    const ingredients = Array.isArray(b.ingredients)
      ? b.ingredients
      : String(b.ingredients || '').split(',').map((s) => s.trim()).filter(Boolean);
    const images = Array.isArray(b.images) && b.images.length > 0
      ? b.images
      : ['/products/garam masala.png'];
    const variants = Array.isArray(b.variants) && b.variants.length > 0
      ? b.variants
      : [{ pack: '100 g Glass Jar', price: Number(b.suggestedPrice || 249) }];
    const benefits = Array.isArray(b.benefits)
      ? b.benefits
      : String(b.benefits || '').split('\n').map((s) => s.trim()).filter(Boolean);
    const recipeSuggestions = Array.isArray(b.recipeSuggestions)
      ? b.recipeSuggestions
      : String(b.recipeSuggestions || '').split('\n').map((s) => s.trim()).filter(Boolean);

    const snapshot = {
      name,
      description: String(b.description || '').trim(),
      category: String(b.category || 'Regional & Traditional'),
      ingredients,
      images,
      videoUrl: String(b.videoUrl || '').trim(),
      variants,
      suggestedPrice: Number(b.suggestedPrice || 0),
      benefits,
      recipeSuggestions,
      usp: String(b.usp || '').trim(),
      creatorNotes: String(b.creatorNotes || '').trim(),
    };

    const r = db
      .prepare(
        `INSERT INTO creator_product_submissions (
          creator_id, creator_user_id, creator_name, creator_email, status,
          original_json, revised_json, name, description, category,
          ingredients_json, images_json, video_url, variants_json, suggested_price,
          benefits_json, recipe_suggestions_json, usp, creator_notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        creator.id,
        user.id,
        creator.name,
        user.email,
        status,
        JSON.stringify(snapshot),
        JSON.stringify(snapshot),
        snapshot.name,
        snapshot.description,
        snapshot.category,
        JSON.stringify(ingredients),
        JSON.stringify(images),
        snapshot.videoUrl,
        JSON.stringify(variants),
        snapshot.suggestedPrice,
        JSON.stringify(benefits),
        JSON.stringify(recipeSuggestions),
        snapshot.usp,
        snapshot.creatorNotes,
        now,
        now
      );

    const subId = Number(r.lastInsertRowid);
    db.prepare(
      `INSERT INTO product_approval_history (submission_id, from_status, to_status, actor_type, actor_email, comment, snapshot_json, created_at)
       VALUES (?, '', ?, 'creator', ?, ?, ?, ?)`
    ).run(subId, status, user.email, status === 'Draft' ? 'Draft saved by creator' : 'Submitted for admin review', JSON.stringify(snapshot), now);

    const created = db.prepare('SELECT * FROM creator_product_submissions WHERE id = ?').get(subId);
    const hist = db.prepare('SELECT * FROM product_approval_history WHERE submission_id = ? ORDER BY id DESC').all(subId);
    return sendJson(res, 201, { submission: parseSubmission(created, hist) });
  }

  const creatorSubMatch = pathname.match(/^\/api\/creator\/products\/(\d+)$/);
  if (creatorSubMatch && method === 'PATCH') {
    const auth = requireVerifiedCreator(db, req, res, sendJson);
    if (!auth) return;
    const { user } = auth;
    const subId = Number(creatorSubMatch[1]);
    const existing = db.prepare('SELECT * FROM creator_product_submissions WHERE id = ?').get(subId);
    if (!existing) return sendJson(res, 404, { error: 'Submission not found.' });
    if (existing.creator_user_id !== user.id) {
      return sendJson(res, 403, { error: 'You can only edit your own product submissions.' });
    }
    if (!['Draft', 'Changes Requested'].includes(existing.status)) {
      return sendJson(res, 400, { error: `Cannot edit submission while status is ${existing.status}.` });
    }

    const b = await readBody(req);
    const now = new Date().toISOString();
    const nextStatus = b.resubmit || b.submitForApproval ? 'Submitted' : existing.status;

    const name = b.name !== undefined ? String(b.name).trim() : existing.name;
    const description = b.description !== undefined ? String(b.description).trim() : existing.description;
    const category = b.category !== undefined ? String(b.category) : existing.category;
    const ingredients = b.ingredients !== undefined
      ? (Array.isArray(b.ingredients) ? b.ingredients : String(b.ingredients).split(',').map((s) => s.trim()).filter(Boolean))
      : safeJson(existing.ingredients_json, []);
    const images = b.images !== undefined ? b.images : safeJson(existing.images_json, []);
    const videoUrl = b.videoUrl !== undefined ? String(b.videoUrl).trim() : existing.video_url;
    const variants = b.variants !== undefined ? b.variants : safeJson(existing.variants_json, []);
    const suggestedPrice = b.suggestedPrice !== undefined ? Number(b.suggestedPrice) : Number(existing.suggested_price);
    const benefits = b.benefits !== undefined
      ? (Array.isArray(b.benefits) ? b.benefits : String(b.benefits).split('\n').map((s) => s.trim()).filter(Boolean))
      : safeJson(existing.benefits_json, []);
    const recipeSuggestions = b.recipeSuggestions !== undefined
      ? (Array.isArray(b.recipeSuggestions) ? b.recipeSuggestions : String(b.recipeSuggestions).split('\n').map((s) => s.trim()).filter(Boolean))
      : safeJson(existing.recipe_suggestions_json, []);
    const usp = b.usp !== undefined ? String(b.usp).trim() : existing.usp;
    const creatorNotes = b.creatorNotes !== undefined ? String(b.creatorNotes).trim() : existing.creator_notes;

    const revised = {
      name, description, category, ingredients, images, videoUrl, variants, suggestedPrice, benefits, recipeSuggestions, usp, creatorNotes,
    };

    db.prepare(
      `UPDATE creator_product_submissions
       SET status = ?, revised_json = ?, name = ?, description = ?, category = ?,
           ingredients_json = ?, images_json = ?, video_url = ?, variants_json = ?,
           suggested_price = ?, benefits_json = ?, recipe_suggestions_json = ?,
           usp = ?, creator_notes = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      nextStatus,
      JSON.stringify(revised),
      name,
      description,
      category,
      JSON.stringify(ingredients),
      JSON.stringify(images),
      videoUrl,
      JSON.stringify(variants),
      suggestedPrice,
      JSON.stringify(benefits),
      JSON.stringify(recipeSuggestions),
      usp,
      creatorNotes,
      now,
      subId
    );

    db.prepare(
      `INSERT INTO product_approval_history (submission_id, from_status, to_status, actor_type, actor_email, comment, snapshot_json, created_at)
       VALUES (?, ?, ?, 'creator', ?, ?, ?, ?)`
    ).run(
      subId,
      existing.status,
      nextStatus,
      user.email,
      b.resubmit ? 'Creator applied requested corrections and resubmitted for approval' : 'Creator updated draft',
      JSON.stringify(revised),
      now
    );

    const updated = db.prepare('SELECT * FROM creator_product_submissions WHERE id = ?').get(subId);
    const hist = db.prepare('SELECT * FROM product_approval_history WHERE submission_id = ? ORDER BY id DESC').all(subId);
    return sendJson(res, 200, { submission: parseSubmission(updated, hist) });
  }

  // =========================================================================
  // MODULE 4: REAL PRODUCT & CREATOR ANALYTICS TRACKING + ISOLATED DASHBOARD
  // =========================================================================
  if (pathname === '/api/analytics/track' && method === 'POST') {
    const b = await readBody(req);
    const allowed = ['product_view', 'product_click', 'add_to_cart', 'purchase', 'like', 'save', 'share', 'post_visit'];
    const eventType = String(b.eventType || '');
    if (!allowed.includes(eventType)) {
      return sendJson(res, 400, { error: 'Invalid analytics eventType.' });
    }
    const user = getAuthenticatedUser(db, req);
    let creatorId = String(b.creatorId || '');
    const productId = b.productId ? Number(b.productId) : null;
    if (!creatorId && productId) {
      const p = db.prepare('SELECT creator_id FROM products WHERE id = ?').get(productId);
      creatorId = p?.creator_id || 'platform';
    }
    if (!creatorId) creatorId = 'platform';

    const now = new Date().toISOString();
    const r = db
      .prepare(
        `INSERT INTO creator_analytics_events (creator_id, product_id, submission_id, visitor_id, user_id, event_type, revenue, order_id, meta_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        creatorId,
        productId,
        b.submissionId ? Number(b.submissionId) : null,
        String(b.visitorId || user?.id || req.socket?.remoteAddress || 'guest'),
        user?.id || '',
        eventType,
        Number(b.revenue || 0),
        String(b.orderId || ''),
        JSON.stringify(b.meta || {}),
        now
      );
    return sendJson(res, 201, { ok: true, id: Number(r.lastInsertRowid), creatorId });
  }

  if (pathname === '/api/creator/analytics' && method === 'GET') {
    const auth = requireVerifiedCreator(db, req, res, sendJson);
    if (!auth) return;
    const { creator } = auth;

    // Strict creator isolation: reject attempts to inspect another creator's analytics
    const requestedCreatorId = searchParams.get('creatorId');
    if (requestedCreatorId && requestedCreatorId !== creator.id) {
      return sendJson(res, 403, { error: 'Access denied. Creators can only view their own analytics.' });
    }

    const dates = resolveDateRange(searchParams);
    const analytics = computeCreatorAnalytics(db, {
      creatorId: creator.id,
      ...dates,
    });
    return sendJson(res, 200, {
      creator: { id: creator.id, name: creator.name, handle: creator.handle },
      range: dates.range,
      ...analytics,
    });
  }

  // =========================================================================
  // MODULE 5: PUBLIC EDITORIAL LOOKBOOK
  // =========================================================================
  if (pathname === '/api/editorial' && method === 'GET') {
    const now = new Date().toISOString();
    // Auto-surface scheduled stories whose scheduled_at has arrived
    const rows = db
      .prepare(
        `SELECT * FROM editorial_stories
         WHERE status = 'published' OR (status = 'scheduled' AND scheduled_at != '' AND scheduled_at <= ?)
         ORDER BY id DESC`
      )
      .all(now);
    return sendJson(res, 200, {
      categories: EDITORIAL_CATEGORIES,
      stories: rows.map((r) => parseEditorial(r, db)),
    });
  }

  const edPublicMatch = pathname.match(/^\/api\/editorial\/([^/]+)$/);
  if (edPublicMatch && method === 'GET') {
    const key = decodeURIComponent(edPublicMatch[1]);
    const now = new Date().toISOString();
    const row = /^\d+$/.test(key)
      ? db.prepare("SELECT * FROM editorial_stories WHERE id = ? AND (status = 'published' OR (status = 'scheduled' AND scheduled_at <= ?))").get(Number(key), now)
      : db.prepare("SELECT * FROM editorial_stories WHERE slug = ? AND (status = 'published' OR (status = 'scheduled' AND scheduled_at <= ?))").get(key, now);
    if (!row) return sendJson(res, 404, { error: 'Editorial story not found.' });
    return sendJson(res, 200, { story: parseEditorial(row, db) });
  }

  return null;
}

export async function handleAdminGrowthRoutes(req, res, pathname, method, searchParams, db, admin, readBody, sendJson) {
  // =========================================================================
  // ADMIN MODULE 1: SUBSCRIPTION PLANS & CUSTOMER SUBSCRIPTIONS
  // =========================================================================
  if (pathname === '/api/admin/subscriptions' && method === 'GET') {
    const plans = db.prepare('SELECT * FROM subscription_plans ORDER BY duration_months ASC').all();
    const subscriptions = db.prepare('SELECT * FROM customer_subscriptions ORDER BY created_at DESC').all().map((s) => ({
      ...s,
      deliveryAddress: safeJson(s.delivery_address_json, {}),
      deliveries: db.prepare('SELECT * FROM subscription_deliveries WHERE subscription_id = ? ORDER BY scheduled_date DESC').all(s.id),
    }));
    const activeCount = subscriptions.filter((s) => s.status === 'Active').length;
    const pausedCount = subscriptions.filter((s) => s.status === 'Paused').length;
    const cancelledCount = subscriptions.filter((s) => s.status === 'Cancelled').length;
    const recurringRunRate = subscriptions
      .filter((s) => s.status === 'Active')
      .reduce((sum, s) => sum + Number(s.cycle_total || 0), 0);
    return sendJson(res, 200, {
      summary: {
        totalSubscriptions: subscriptions.length,
        activeCount,
        pausedCount,
        cancelledCount,
        recurringRunRate: Number(recurringRunRate.toFixed(2)),
      },
      plans,
      subscriptions,
    });
  }

  if (pathname === '/api/admin/subscriptions/plans' && method === 'POST') {
    const b = await readBody(req);
    const name = String(b.name || '').trim();
    if (!name) return sendJson(res, 400, { error: 'Plan name is required.' });
    const slug = String(b.slug || name).toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const now = new Date().toISOString();
    const r = db
      .prepare(
        `INSERT INTO subscription_plans (slug, name, duration_months, discount_percent, default_frequency, description, active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        slug,
        name,
        Math.max(1, Number(b.durationMonths || 1)),
        Math.max(0, Math.min(60, Number(b.discountPercent || 5))),
        String(b.defaultFrequency || 'Every 30 days'),
        String(b.description || ''),
        b.active === false ? 0 : 1,
        now,
        now
      );
    recordAuditLog(db, admin, 'CREATE_SUBSCRIPTION_PLAN', 'subscription_plan', r.lastInsertRowid, { name });
    return sendJson(res, 201, { id: Number(r.lastInsertRowid) });
  }

  const planMatch = pathname.match(/^\/api\/admin\/subscriptions\/plans\/(\d+)$/);
  if (planMatch && method === 'PATCH') {
    const id = Number(planMatch[1]);
    const ex = db.prepare('SELECT * FROM subscription_plans WHERE id = ?').get(id);
    if (!ex) return sendJson(res, 404, { error: 'Plan not found.' });
    const b = await readBody(req);
    db.prepare(
      `UPDATE subscription_plans
       SET name = ?, duration_months = ?, discount_percent = ?, default_frequency = ?, description = ?, active = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      b.name !== undefined ? String(b.name).trim() : ex.name,
      b.durationMonths !== undefined ? Number(b.durationMonths) : ex.duration_months,
      b.discountPercent !== undefined ? Number(b.discountPercent) : ex.discount_percent,
      b.defaultFrequency !== undefined ? String(b.defaultFrequency) : ex.default_frequency,
      b.description !== undefined ? String(b.description) : ex.description,
      b.active !== undefined ? (b.active ? 1 : 0) : ex.active,
      new Date().toISOString(),
      id
    );
    recordAuditLog(db, admin, 'UPDATE_SUBSCRIPTION_PLAN', 'subscription_plan', id, { discountPercent: b.discountPercent, active: b.active });
    return sendJson(res, 200, { ok: true });
  }

  const adminSubMatch = pathname.match(/^\/api\/admin\/subscriptions\/([^/]+)$/);
  if (adminSubMatch && method === 'PATCH') {
    const subId = decodeURIComponent(adminSubMatch[1]);
    const ex = db.prepare('SELECT * FROM customer_subscriptions WHERE id = ?').get(subId);
    if (!ex) return sendJson(res, 404, { error: 'Subscription not found.' });
    const b = await readBody(req);
    db.prepare('UPDATE customer_subscriptions SET status = ?, updated_at = ? WHERE id = ?').run(
      String(b.status || ex.status),
      new Date().toISOString(),
      subId
    );
    recordAuditLog(db, admin, 'UPDATE_CUSTOMER_SUBSCRIPTION', 'subscription', subId, { status: b.status });
    return sendJson(res, 200, { ok: true });
  }

  // =========================================================================
  // ADMIN MODULE 7 & 8: CREATOR ACCESS MANAGEMENT, INVITATIONS, DIRECTORY & ANALYTICS
  // =========================================================================
  if (pathname === '/api/admin/creators' && method === 'POST') {
    const b = await readBody(req);
    const name = String(b.name || '').trim();
    const email = String(b.email || '').trim().toLowerCase();
    if (!name || !email.includes('@')) {
      return sendJson(res, 400, { error: 'Creator name and valid verified email address are required.' });
    }
    const existing = db.prepare('SELECT id FROM creators WHERE lower(email) = ?').get(email);
    if (existing) {
      return sendJson(res, 409, { error: 'A creator record with this email already exists.' });
    }

    const now = new Date().toISOString();
    const cid = 'creator-' + Date.now().toString(36) + '-' + crypto.randomBytes(2).toString('hex');
    const handle = String(b.handle || '@' + name.toLowerCase().replace(/[^a-z0-9]+/g, '.'));

    // Check if an authenticated user already exists with this email
    let existingUser = db.prepare('SELECT id FROM users WHERE lower(email) = ?').get(email);
    if (!existingUser && b.initialPassword && String(b.initialPassword).length >= 8) {
      const uid = `usr-${crypto.randomBytes(6).toString('hex')}`;
      db.prepare(
        'INSERT INTO users (id, role, name, email, password_hash, phone, active, created_at, updated_at) VALUES (?, \'customer\', ?, ?, ?, ?, 1, ?, ?)'
      ).run(uid, name, email, hashPassword(String(b.initialPassword)), String(b.phone || ''), now, now);
      db.prepare(
        "INSERT OR IGNORE INTO customers (id, name, email, phone, status, created_at) VALUES (?, ?, ?, ?, 'active', ?)"
      ).run(uid, name, email, String(b.phone || ''), now);
      db.prepare(
        "INSERT OR IGNORE INTO user_state (user_id, cart_json, wishlist_json, pantry_json, blends_json, updated_at) VALUES (?, '[]', '[]', '[]', '[]', ?)"
      ).run(uid, now);
      existingUser = { id: uid };
    }

    const sendInvite = Boolean(b.sendInvite);
    let rawInviteToken = '';
    let inviteTokenHash = '';
    if (sendInvite) {
      rawInviteToken = 'CRT-INV-' + crypto.randomBytes(16).toString('hex');
      inviteTokenHash = crypto.createHash('sha256').update(rawInviteToken).digest('hex');
    }

    // Only auto-bind & verify immediately when Admin explicitly creates with verifiedEmail=true AND user exists (and not invite-only)
    const autoVerifyBind = Boolean(b.verifiedEmail !== false && existingUser && !sendInvite);
    const boundUserId = autoVerifyBind ? existingUser.id : '';
    const verifiedEmailInt = autoVerifyBind ? 1 : 0;
    const invStatus = sendInvite ? 'invited' : (autoVerifyBind ? 'accepted' : 'not_sent');
    const approvalStatus = b.approvalStatus || 'approved';

    db.prepare(
      `INSERT INTO creators (
        id, name, handle, email, avatar, speciality, location, bio, social_links,
        approval_status, user_id, verified_email, invitation_status, invite_token_hash,
        invited_at, account_status, admin_notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`
    ).run(
      cid,
      name,
      handle,
      email,
      String(b.avatar || '/products/image-10.jpg'),
      String(b.speciality || 'Artisan Spice Blending'),
      String(b.location || 'India'),
      String(b.bio || ''),
      String(b.socialLinks || ''),
      approvalStatus,
      boundUserId,
      verifiedEmailInt,
      invStatus,
      inviteTokenHash,
      sendInvite ? now : '',
      String(b.adminNotes || ''),
      now
    );

    if (sendInvite) {
      try {
        db.prepare(
          'INSERT INTO notification_logs (channel, recipient, event_type, subject, payload_json, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
        ).run('email', email, 'CREATOR_INVITATION', 'You are invited to Blendsy Verified Creator Studio', JSON.stringify({ creatorId: cid, name }), 'sent', now);
      } catch {
        // non-blocking
      }
    }

    recordAuditLog(db, admin, 'ADD_CREATOR_ACCOUNT', 'creator', cid, { email, approvalStatus, invitationStatus: invStatus });
    return sendJson(res, 201, {
      id: cid,
      email,
      invitationStatus: invStatus,
      verifiedEmail: Boolean(verifiedEmailInt),
      inviteToken: rawInviteToken || undefined,
    });
  }

  const creatorInviteMatch = pathname.match(/^\/api\/admin\/creators\/([^/]+)\/invite$/);
  if (creatorInviteMatch && method === 'POST') {
    const cid = decodeURIComponent(creatorInviteMatch[1]);
    const existing = db.prepare('SELECT * FROM creators WHERE id = ?').get(cid);
    if (!existing) return sendJson(res, 404, { error: 'Creator not found.' });
    if (!existing.email) return sendJson(res, 400, { error: 'Creator record does not have an email address.' });
    const now = new Date().toISOString();
    const rawInviteToken = 'CRT-INV-' + crypto.randomBytes(16).toString('hex');
    const inviteTokenHash = crypto.createHash('sha256').update(rawInviteToken).digest('hex');

    db.prepare(
      "UPDATE creators SET invitation_status = 'invited', invite_token_hash = ?, invited_at = ?, approval_status = 'approved', account_status = 'active' WHERE id = ?"
    ).run(inviteTokenHash, now, cid);

    try {
      db.prepare(
        'INSERT INTO notification_logs (channel, recipient, event_type, subject, payload_json, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).run('email', existing.email, 'CREATOR_INVITATION', 'Invitation to Blendsy Verified Creator Workspace', JSON.stringify({ creatorId: cid }), 'sent', now);
    } catch {
      // non-blocking
    }

    recordAuditLog(db, admin, 'SEND_CREATOR_INVITE', 'creator', cid, { email: existing.email });
    return sendJson(res, 200, { ok: true, id: cid, invitationStatus: 'invited', inviteToken: rawInviteToken });
  }

  const adminCreatorPatchMatch = pathname.match(/^\/api\/admin\/creators\/([^/]+)$/);
  if (adminCreatorPatchMatch && pathname !== '/api/admin/creators/overview' && pathname !== '/api/admin/creators/submissions' && method === 'PATCH') {
    const cid = decodeURIComponent(adminCreatorPatchMatch[1]);
    const existing = db.prepare('SELECT * FROM creators WHERE id = ?').get(cid);
    if (!existing) return sendJson(res, 404, { error: 'Creator not found.' });
    const b = await readBody(req);

    const nextApproval = b.approvalStatus ?? existing.approval_status;
    const nextAccountStatus = b.accountStatus ?? existing.account_status ?? 'active';
    let nextVerified = b.verifiedEmail !== undefined ? (b.verifiedEmail ? 1 : 0) : (existing.verified_email ?? 0);
    let nextUserId = existing.user_id || '';
    let nextInvStatus = b.invitationStatus ?? existing.invitation_status ?? 'not_sent';

    // If Admin explicitly approves & verifies a creator whose customer account exists, bind user_id cleanly
    if (nextApproval === 'approved' && (b.verifyAndBind || b.verifiedEmail === true)) {
      const u = db.prepare('SELECT id FROM users WHERE lower(email) = ?').get(String(existing.email || '').toLowerCase());
      if (u) {
        nextUserId = u.id;
        nextVerified = 1;
        if (nextInvStatus === 'not_sent') nextInvStatus = 'accepted';
      }
    }

    db.prepare(
      `UPDATE creators
       SET name = ?, email = ?, speciality = ?, location = ?, bio = ?,
           approval_status = ?, account_status = ?, verified_email = ?,
           user_id = ?, invitation_status = ?, admin_notes = ?
       WHERE id = ?`
    ).run(
      b.name ?? existing.name,
      b.email !== undefined ? String(b.email).trim().toLowerCase() : existing.email,
      b.speciality ?? existing.speciality,
      b.location ?? existing.location,
      b.bio ?? existing.bio,
      nextApproval,
      nextAccountStatus,
      nextVerified,
      nextUserId,
      nextInvStatus,
      b.adminNotes ?? existing.admin_notes ?? '',
      cid
    );

    recordAuditLog(db, admin, nextAccountStatus === 'deactivated' ? 'REVOKE_CREATOR_ACCESS' : 'UPDATE_CREATOR', 'creator', cid, {
      approvalStatus: nextApproval,
      accountStatus: nextAccountStatus,
      verifiedEmail: Boolean(nextVerified),
    });
    return sendJson(res, 200, { ok: true, creator: db.prepare('SELECT * FROM creators WHERE id = ?').get(cid) });
  }

  if (pathname === '/api/admin/creators/overview' && method === 'GET') {
    const creators = db.prepare('SELECT * FROM creators ORDER BY created_at DESC').all();
    const submissions = db.prepare('SELECT * FROM creator_product_submissions ORDER BY updated_at DESC').all();
    const dates = resolveDateRange(searchParams);
    const platformAnalytics = computeCreatorAnalytics(db, { creatorId: null, ...dates });

    const creatorDirectory = creators.map((c) => {
      const cSubs = submissions.filter((s) => s.creator_id === c.id);
      const cComm = db
        .prepare('SELECT COALESCE(SUM(gross_amount), 0) as sales, COALESCE(SUM(commission_amount), 0) as commission FROM creator_commissions WHERE creator_id = ?')
        .get(c.id);
      const cViews = db
        .prepare("SELECT COUNT(*) as c FROM creator_analytics_events WHERE creator_id = ? AND event_type = 'product_view'")
        .get(c.id).c;
      return {
        id: c.id,
        name: c.name,
        handle: c.handle,
        email: c.email || '',
        avatar: c.avatar || '/products/image-10.jpg',
        speciality: c.speciality || '',
        location: c.location || '',
        bio: c.bio || '',
        approvalStatus: c.approval_status,
        accountStatus: c.account_status || 'active',
        verifiedEmail: Boolean(c.verified_email),
        invitationStatus: c.invitation_status || 'not_sent',
        invitedAt: c.invited_at || '',
        lastLoginAt: c.last_login_at || '',
        adminNotes: c.admin_notes || '',
        createdAt: c.created_at,
        submissionsCount: cSubs.length,
        publishedCount: cSubs.filter((s) => s.status === 'Published').length,
        views: Number(cViews || 0),
        totalSales: Number(cComm?.sales || 0),
        totalCommission: Number(cComm?.commission || 0),
      };
    });

    const topCreators = [...creatorDirectory]
      .sort((a, b) => b.totalSales - a.totalSales || b.views - a.views || b.publishedCount - a.publishedCount)
      .slice(0, 5);

    const topCreatorProducts = [...(platformAnalytics.products || [])]
      .sort((a, b) => b.revenue - a.revenue || b.views - a.views)
      .slice(0, 5);

    // Registration trend by month (last 6 months)
    const regByMonth = [];
    const now = new Date();
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const pref = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
      const regCount = creators.filter((c) => String(c.created_at || '').startsWith(pref)).length;
      const subCount = submissions.filter((s) => String(s.created_at || '').startsWith(pref)).length;
      const monthSales = db
        .prepare("SELECT COALESCE(SUM(gross_amount), 0) as s, COALESCE(SUM(commission_amount), 0) as cm FROM creator_commissions WHERE created_at LIKE ?")
        .get(`${pref}%`);
      regByMonth.push({
        month: label,
        registrations: regCount,
        submissions: subCount,
        sales: Number(monthSales?.s || 0),
        commissions: Number(monthSales?.cm || 0),
      });
    }

    const statusBreakdown = SUBMISSION_STATUSES.map((st) => ({
      status: st,
      count: submissions.filter((s) => s.status === st).length,
    }));

    const recentActivities = db
      .prepare(
        `SELECT h.id, h.to_status, h.actor_type, h.actor_email, h.comment, h.created_at, s.name as product_name, s.creator_name
         FROM product_approval_history h
         JOIN creator_product_submissions s ON s.id = h.submission_id
         ORDER BY h.id DESC LIMIT 12`
      )
      .all();

    const pendingActions = [
      ...creators
        .filter((c) => c.approval_status === 'pending')
        .map((c) => ({ id: `app-${c.id}`, kind: 'Creator Application', title: c.name, sub: c.email || c.handle, createdAt: c.created_at })),
      ...submissions
        .filter((s) => ['Submitted', 'Under Review'].includes(s.status))
        .map((s) => ({ id: `sub-${s.id}`, kind: 'Product Submission', title: s.name, sub: `By ${s.creator_name}`, createdAt: s.updated_at })),
    ];

    return sendJson(res, 200, {
      kpis: {
        totalCreators: creators.length,
        activeCreators: creators.filter((c) => c.approval_status === 'approved' && (c.account_status || 'active') === 'active').length,
        newApplications: creators.filter((c) => c.approval_status === 'pending').length,
        pendingSubmissions: submissions.filter((s) => ['Submitted', 'Under Review'].includes(s.status)).length,
        approvedProducts: submissions.filter((s) => ['Approved', 'Published'].includes(s.status)).length,
        rejectedProducts: submissions.filter((s) => s.status === 'Rejected').length,
        publishedProducts: submissions.filter((s) => s.status === 'Published').length,
        totalCreatorSales: platformAnalytics.overview.revenue,
        totalCommissions: platformAnalytics.commissions.totalEarned,
        revenueGrowthPct: platformAnalytics.overview.growth.revenuePct,
        viewsGrowthPct: platformAnalytics.overview.growth.viewsPct,
      },
      creatorDirectory,
      topCreators,
      topCreatorProducts,
      charts: {
        monthlyTrend: regByMonth,
        statusBreakdown,
      },
      recentActivities,
      pendingActions,
      platformAnalytics,
    });
  }

  if (pathname === '/api/admin/creators/submissions' && method === 'GET') {
    const rows = db.prepare('SELECT * FROM creator_product_submissions ORDER BY updated_at DESC').all();
    const submissions = rows.map((r) => {
      const history = db
        .prepare('SELECT * FROM product_approval_history WHERE submission_id = ? ORDER BY id DESC')
        .all(r.id);
      return parseSubmission(r, history);
    });
    return sendJson(res, 200, { submissions });
  }

  const adminSubQueueMatch = pathname.match(/^\/api\/admin\/creators\/submissions\/(\d+)$/);
  if (adminSubQueueMatch && method === 'PATCH') {
    const subId = Number(adminSubQueueMatch[1]);
    const existing = db.prepare('SELECT * FROM creator_product_submissions WHERE id = ?').get(subId);
    if (!existing) return sendJson(res, 404, { error: 'Creator submission not found.' });

    const b = await readBody(req);
    const now = new Date().toISOString();
    const nextStatus = SUBMISSION_STATUSES.includes(b.status) ? b.status : existing.status;

    const name = b.name !== undefined ? String(b.name).trim() : existing.name;
    const description = b.description !== undefined ? String(b.description).trim() : existing.description;
    const category = b.category !== undefined ? String(b.category) : existing.category;
    const images = b.images !== undefined ? b.images : safeJson(existing.images_json, []);
    const videoUrl = b.videoUrl !== undefined ? String(b.videoUrl).trim() : existing.video_url;
    const variants = b.variants !== undefined ? b.variants : safeJson(existing.variants_json, []);
    const approvedPrice = b.approvedPrice !== undefined
      ? Number(b.approvedPrice)
      : (existing.approved_price != null ? Number(existing.approved_price) : Number(existing.suggested_price));
    const adminFeedback = b.adminFeedback !== undefined ? String(b.adminFeedback).trim() : existing.admin_feedback;
    const rejectionReason = b.rejectionReason !== undefined ? String(b.rejectionReason).trim() : existing.rejection_reason;

    const revised = {
      name,
      description,
      category,
      images,
      videoUrl,
      variants,
      approvedPrice,
      ingredients: safeJson(existing.ingredients_json, []),
      benefits: safeJson(existing.benefits_json, []),
      recipeSuggestions: safeJson(existing.recipe_suggestions_json, []),
      usp: existing.usp,
    };

    let publishedProductId = existing.published_product_id || null;

    // When Published -> insert or update the live product in the main `products` table!
    if (nextStatus === 'Published') {
      const mainImage = Array.isArray(images) && images[0] ? images[0] : '/products/garam masala.png';
      const packSizes = Array.isArray(variants) && variants.length > 0
        ? variants.map((v) => (typeof v === 'string' ? v : v.pack || '100 g'))
        : ['100 g'];
      const unit = packSizes[0] || '100 g';
      const price = Math.max(1, Number(approvedPrice || existing.suggested_price || 199));

      if (publishedProductId) {
        db.prepare(
          `UPDATE products
           SET name = ?, kind = ?, unit = ?, pack_sizes_json = ?, note = ?, description = ?,
               image = ?, gallery_json = ?, video_url = ?, price = ?, published = 1, archived = 0,
               source_type = 'creator', creator_id = ?, creator_name = ?, submission_id = ?,
               benefits_json = ?, recipes_json = ?, usp = ?, updated_at = ?
           WHERE id = ?`
        ).run(
          name, category, unit, JSON.stringify(packSizes), description.slice(0, 160), description,
          mainImage, JSON.stringify(images), videoUrl, price,
          existing.creator_id, existing.creator_name, subId,
          existing.benefits_json, existing.recipe_suggestions_json, existing.usp, now, publishedProductId
        );
      } else {
        const sku = `CRT-${subId}-${Date.now().toString().slice(-4)}`;
        const ins = db.prepare(
          `INSERT INTO products (
            sku, name, kind, collections_json, unit, pack_sizes_json, heat, note, description,
            origin, grade, image, gallery_json, video_url, price, wholesale_price, stock_qty,
            min_stock_level, purchasable, published, archived, source_type, creator_id, creator_name,
            submission_id, benefits_json, recipes_json, usp, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'Medium', ?, ?, 'Creator Small Batch', 'Artisan Grade', ?, ?, ?, ?, ?, 40, 10, 1, 1, 0, 'creator', ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          sku,
          name,
          category,
          JSON.stringify(['Creator Blends', category]),
          unit,
          JSON.stringify(packSizes),
          description.slice(0, 160),
          description,
          mainImage,
          JSON.stringify(images),
          videoUrl,
          price,
          Math.round(price * 0.72),
          existing.creator_id,
          existing.creator_name,
          subId,
          existing.benefits_json,
          existing.recipe_suggestions_json,
          existing.usp,
          now,
          now
        );
        publishedProductId = Number(ins.lastInsertRowid);
      }
    }

    db.prepare(
      `UPDATE creator_product_submissions
       SET status = ?, revised_json = ?, name = ?, description = ?, category = ?,
           images_json = ?, video_url = ?, variants_json = ?, approved_price = ?,
           admin_feedback = ?, rejection_reason = ?, published_product_id = ?,
           reviewed_by = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      nextStatus,
      JSON.stringify(revised),
      name,
      description,
      category,
      JSON.stringify(images),
      videoUrl,
      JSON.stringify(variants),
      approvedPrice,
      adminFeedback,
      rejectionReason,
      publishedProductId,
      admin.email,
      now,
      subId
    );

    const comment =
      nextStatus === 'Changes Requested'
        ? adminFeedback || 'Changes requested by admin'
        : nextStatus === 'Rejected'
          ? rejectionReason || 'Rejected by admin'
          : nextStatus === 'Published'
            ? `Published to live catalogue (Product #${publishedProductId})`
            : `Status updated to ${nextStatus}`;

    db.prepare(
      `INSERT INTO product_approval_history (submission_id, from_status, to_status, actor_type, actor_email, comment, snapshot_json, created_at)
       VALUES (?, ?, ?, 'admin', ?, ?, ?, ?)`
    ).run(subId, existing.status, nextStatus, admin.email, comment, JSON.stringify(revised), now);

    recordAuditLog(db, admin, 'REVIEW_CREATOR_SUBMISSION', 'creator_submission', subId, {
      from: existing.status,
      to: nextStatus,
      publishedProductId,
    });

    const updated = db.prepare('SELECT * FROM creator_product_submissions WHERE id = ?').get(subId);
    const hist = db.prepare('SELECT * FROM product_approval_history WHERE submission_id = ? ORDER BY id DESC').all(subId);
    return sendJson(res, 200, { submission: parseSubmission(updated, hist), publishedProductId });
  }

  // =========================================================================
  // ADMIN MODULE 5: EDITORIAL LOOKBOOK CMS
  // =========================================================================
  if (pathname === '/api/admin/editorial' && method === 'GET') {
    const rows = db.prepare('SELECT * FROM editorial_stories ORDER BY id DESC').all();
    return sendJson(res, 200, {
      categories: EDITORIAL_CATEGORIES,
      stories: rows.map((r) => parseEditorial(r, db)),
    });
  }

  if (pathname === '/api/admin/editorial' && method === 'POST') {
    const b = await readBody(req);
    const title = String(b.title || '').trim();
    if (!title) return sendJson(res, 400, { error: 'Editorial title is required.' });
    const category = EDITORIAL_CATEGORIES.includes(b.category) ? b.category : 'Spice Stories';
    const baseSlug = String(b.slug || title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const slug = `${baseSlug || 'story'}-${Date.now().toString().slice(-4)}`;
    const now = new Date().toISOString();
    const status = ['draft', 'scheduled', 'published'].includes(b.status) ? b.status : 'draft';
    const publishedAt = status === 'published' ? now : '';
    const ingredients = Array.isArray(b.featuredIngredients)
      ? b.featuredIngredients
      : String(b.featuredIngredients || '').split(',').map((s) => s.trim()).filter(Boolean);
    const recipesList = Array.isArray(b.relatedRecipes)
      ? b.relatedRecipes
      : String(b.relatedRecipes || '').split(',').map((s) => s.trim()).filter(Boolean);
    const productIds = Array.isArray(b.relatedProductIds)
      ? b.relatedProductIds.map((x) => Number(x)).filter(Boolean)
      : [];

    const r = db
      .prepare(
        `INSERT INTO editorial_stories (
          slug, category, title, intro, content, cover_image, gallery_json, video_url,
          featured_ingredients_json, related_recipes_json, related_product_ids_json,
          collection_cta, status, scheduled_at, published_at, author, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        slug,
        category,
        title,
        String(b.intro || '').trim(),
        String(b.content || '').trim(),
        String(b.coverImage || '/products/garam masala.png').trim(),
        JSON.stringify(Array.isArray(b.gallery) ? b.gallery : []),
        String(b.videoUrl || '').trim(),
        JSON.stringify(ingredients),
        JSON.stringify(recipesList),
        JSON.stringify(productIds),
        String(b.collectionCta || 'Shop This Collection').trim(),
        status,
        String(b.scheduledAt || '').trim(),
        publishedAt,
        String(b.author || admin.name || 'Blendsy Editorial'),
        now,
        now
      );

    const id = Number(r.lastInsertRowid);
    recordAuditLog(db, admin, 'CREATE_EDITORIAL', 'editorial_story', id, { title, category, status });
    const row = db.prepare('SELECT * FROM editorial_stories WHERE id = ?').get(id);
    return sendJson(res, 201, { story: parseEditorial(row, db) });
  }

  const edAdminMatch = pathname.match(/^\/api\/admin\/editorial\/(\d+)$/);
  if (edAdminMatch && method === 'PATCH') {
    const id = Number(edAdminMatch[1]);
    const ex = db.prepare('SELECT * FROM editorial_stories WHERE id = ?').get(id);
    if (!ex) return sendJson(res, 404, { error: 'Editorial story not found.' });
    const b = await readBody(req);
    const now = new Date().toISOString();
    const status = ['draft', 'scheduled', 'published'].includes(b.status) ? b.status : ex.status;
    const publishedAt = status === 'published' ? (ex.published_at || now) : ex.published_at;
    const ingredients = b.featuredIngredients !== undefined
      ? (Array.isArray(b.featuredIngredients) ? b.featuredIngredients : String(b.featuredIngredients).split(',').map((s) => s.trim()).filter(Boolean))
      : safeJson(ex.featured_ingredients_json, []);
    const recipesList = b.relatedRecipes !== undefined
      ? (Array.isArray(b.relatedRecipes) ? b.relatedRecipes : String(b.relatedRecipes).split(',').map((s) => s.trim()).filter(Boolean))
      : safeJson(ex.related_recipes_json, []);
    const productIds = b.relatedProductIds !== undefined
      ? (Array.isArray(b.relatedProductIds) ? b.relatedProductIds.map((x) => Number(x)).filter(Boolean) : [])
      : safeJson(ex.related_product_ids_json, []);

    db.prepare(
      `UPDATE editorial_stories
       SET category = ?, title = ?, intro = ?, content = ?, cover_image = ?, gallery_json = ?,
           video_url = ?, featured_ingredients_json = ?, related_recipes_json = ?,
           related_product_ids_json = ?, collection_cta = ?, status = ?, scheduled_at = ?,
           published_at = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      b.category && EDITORIAL_CATEGORIES.includes(b.category) ? b.category : ex.category,
      b.title !== undefined ? String(b.title).trim() : ex.title,
      b.intro !== undefined ? String(b.intro).trim() : ex.intro,
      b.content !== undefined ? String(b.content).trim() : ex.content,
      b.coverImage !== undefined ? String(b.coverImage).trim() : ex.cover_image,
      b.gallery !== undefined ? JSON.stringify(b.gallery) : ex.gallery_json,
      b.videoUrl !== undefined ? String(b.videoUrl).trim() : ex.video_url,
      JSON.stringify(ingredients),
      JSON.stringify(recipesList),
      JSON.stringify(productIds),
      b.collectionCta !== undefined ? String(b.collectionCta).trim() : ex.collection_cta,
      status,
      b.scheduledAt !== undefined ? String(b.scheduledAt).trim() : ex.scheduled_at,
      publishedAt,
      now,
      id
    );
    recordAuditLog(db, admin, 'UPDATE_EDITORIAL', 'editorial_story', id, { status });
    const row = db.prepare('SELECT * FROM editorial_stories WHERE id = ?').get(id);
    return sendJson(res, 200, { story: parseEditorial(row, db) });
  }

  if (edAdminMatch && method === 'DELETE') {
    const id = Number(edAdminMatch[1]);
    db.prepare('DELETE FROM editorial_stories WHERE id = ?').run(id);
    recordAuditLog(db, admin, 'DELETE_EDITORIAL', 'editorial_story', id, {});
    return sendJson(res, 200, { ok: true });
  }

  return null;
}
