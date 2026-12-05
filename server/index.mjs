import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { initDatabase, UPLOADS_DIR } from './db.mjs';
import {
  checkLoginRateLimit,
  clearFailedLogins,
  clearSessionCookie,
  createAdminSession,
  getAuthenticatedAdmin,
  getAuthenticatedUser,
  hashPassword,
  recordAuditLog,
  recordFailedLogin,
  revokeAdminSession,
  setSessionCookie,
  verifyPassword,
} from './auth.mjs';
import {
  getActiveStorefrontContent,
  handleContentAndAnalyticsAdmin,
  handlePublicEvents,
} from './contentAnalyticsRoutes.mjs';
import { handleUserAuthAndSync } from './userAuthRoutes.mjs';
import { dispatchNotification, handlePaymentsAndLifecycle } from './paymentsAndLifecycleRoutes.mjs';
import { buildExecutiveBI } from './biAnalyticsEngine.mjs';
import {
  buildAdminClientPayload,
  enforceAdminPermission,
  handleStaffLogin,
  handleStaffRbacRoutes,
  hasPermission,
  logStaffLoginAttempt,
  seedDefaultStaffRoles,
} from './staffRbacRoutes.mjs';
import {
  handleAdminGrowthRoutes,
  handlePublicGrowthRoutes,
  recordOrderCreatorAttribution,
} from './growthModulesRoutes.mjs';

const PORT = Number(process.env.PORT || 4000);
const DIST_DIR = path.resolve(process.cwd(), 'dist');
const db = initDatabase();
seedDefaultStaffRoles(db);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
};

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function readBody(req, maxBytes = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function parseProductRow(p) {
  return {
    id: p.id,
    sku: p.sku,
    name: p.name,
    kind: p.kind,
    collections: JSON.parse(p.collections_json || '[]'),
    unit: p.unit,
    packSizes: JSON.parse(p.pack_sizes_json || '["100 g"]'),
    heat: p.heat,
    note: p.note,
    description: p.description,
    origin: p.origin,
    grade: p.grade,
    variety: p.variety,
    processingType: p.processing_type,
    meshSize: p.mesh_size,
    moistureSpec: p.moisture_spec,
    storageInfo: p.storage_info,
    image: p.image,
    gallery: JSON.parse(p.gallery_json || '[]'),
    color: p.color,
    palette: p.palette,
    price: Number(p.price),
    mrp: p.mrp ? Number(p.mrp) : null,
    discountPrice: p.discount_price ? Number(p.discount_price) : null,
    wholesalePrice: Number(p.wholesale_price),
    moqKg: Number(p.moq_kg),
    moq: `${p.moq_kg} kg`,
    tier25Price: p.tier25_price ? Number(p.tier25_price) : Math.round(p.wholesale_price * 0.92),
    tier50Price: p.tier50_price ? Number(p.tier50_price) : Math.round(p.wholesale_price * 0.85),
    stockQty: Number(p.stock_qty),
    minStockLevel: Number(p.min_stock_level),
    inStock: Number(p.stock_qty) > 0,
    purchasable: Boolean(p.purchasable),
    bestseller: Boolean(p.bestseller),
    featured: Boolean(p.featured),
    sourceType: p.source_type || 'admin',
    creatorId: p.creator_id || '',
    creatorName: p.creator_name || '',
    submissionId: p.submission_id || null,
    videoUrl: p.video_url || '',
    benefits: JSON.parse(p.benefits_json || '[]'),
    recipes: JSON.parse(p.recipes_json || '[]'),
    usp: p.usp || '',
    archived: Boolean(p.archived),
    trending: Boolean(p.trending),
    d2cExclusive: Boolean(p.d2c_exclusive),
    b2bHighlight: Boolean(p.b2b_highlight),
    subcategory: p.subcategory || '',
    promoStartsAt: p.promo_starts_at || '',
    promoEndsAt: p.promo_ends_at || '',
    seoTitle: p.seo_title || '',
    seoDescription: p.seo_description || '',
    published: Boolean(p.published),
    updatedAt: p.updated_at,
  };
}

function serveStaticFile(res, filePath) {
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) return false;
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'X-Content-Type-Options': 'nosniff',
  });
  fs.createReadStream(filePath).pipe(res);
  return true;
}

async function handleApi(req, res, urlObj) {
  const { pathname, searchParams } = urlObj;
  const method = req.method || 'GET';

  // ---------------- HEALTH ----------------
  if (pathname === '/api/health' && method === 'GET') {
    return sendJson(res, 200, { ok: true, db: 'sqlite', time: new Date().toISOString() });
  }

  // ---------------- PAYMENTS, INVOICES, CANCELLATION & B2B CONVERSION ----------------
  if (
    pathname.startsWith('/api/payments/') ||
    pathname.endsWith('/cancel') ||
    pathname.endsWith('/invoice') ||
    pathname.endsWith('/decision')
  ) {
    const handled = await handlePaymentsAndLifecycle(req, res, pathname, method, db, readBody, sendJson);
    if (handled !== null) return handled;
  }

  // ---------------- CUSTOMER & B2B AUTH, RBAC & STATE SYNC ----------------
  if (
    pathname.startsWith('/api/auth/') ||
    pathname.startsWith('/api/customer/') ||
    pathname.startsWith('/api/b2b/me/') ||
    pathname.startsWith('/api/notifications')
  ) {
    const handled = await handleUserAuthAndSync(req, res, pathname, method, db, readBody, sendJson);
    if (handled !== null) return handled;
  }

  // ---------------- PUBLIC / CUSTOMER CATALOG ----------------
  if (pathname === '/api/catalog' && method === 'GET') {
    const products = db
      .prepare('SELECT * FROM products WHERE published = 1 AND archived = 0 ORDER BY id ASC')
      .all()
      .map(parseProductRow);
    const offers = db
      .prepare('SELECT id, code, title, discount_type, discount_value, min_order_value, ends_at FROM offers WHERE active = 1')
      .all();
    const rawCreators = db
      .prepare(
        "SELECT id, name, handle, email, avatar, speciality, location, bio, approval_status, account_status FROM creators WHERE approval_status = 'approved' AND COALESCE(account_status, 'active') = 'active' ORDER BY CASE WHEN id IN ('creator-meera','creator-arjun','creator-kavya') THEN 0 ELSE 1 END ASC, created_at DESC"
      )
      .all();
    const seenCreatorNames = new Set();
    const creators = [];
    for (const c of rawCreators) {
      const emailLow = String(c.email || '').toLowerCase();
      const nameRaw = String(c.name || '').trim();
      // Exclude automated test/spoof/demo placeholder rows from customer-facing Creator Hub
      if (
        c.id === 'creator-demo-df77' ||
        /^demo creator$/i.test(nameRaw) ||
        /^creator (pending|rejected|approved)$/i.test(nameRaw) ||
        /spoof|sub\.creator\.|creator\.b\.|chef\.invited\.|pending\.creator\.|rejected\.creator\.|deactivated\.creator\./i.test(emailLow) ||
        /\b\d{4,}\b/.test(nameRaw)
      ) {
        continue;
      }
      const cleanName = nameRaw.replace(/\s+#?\d{3,}$/g, '').trim();
      const key = cleanName.toLowerCase();
      if (!cleanName || seenCreatorNames.has(key)) continue;
      seenCreatorNames.add(key);
      creators.push({
        id: c.id,
        name: cleanName,
        handle: c.handle || '@' + cleanName.toLowerCase().replace(/\s+/g, '.'),
        avatar: c.avatar || '/products/image-10.jpg',
        speciality: c.speciality || 'Regional Indian Masalas',
        location: String(c.location || '').replace(/\s*\(demo\)/gi, '').trim(),
        bio: c.bio || '',
        approval_status: c.approval_status,
      });
    }
    let creatorBlends = [];
    try {
      const approvedCreatorProducts = db
        .prepare(
          `SELECT cp.id, cp.creator_id, cp.name, cp.category, cp.price, cp.weight_grams, cp.ingredients_json, cp.story, cp.image, cp.status, cp.created_at,
                  c.name AS creator_name, c.avatar AS creator_avatar
           FROM creator_products cp
           LEFT JOIN creators c ON c.id = cp.creator_id
           WHERE cp.status IN ('Approved', 'Published') AND COALESCE(c.account_status, 'active') = 'active'
           ORDER BY cp.created_at DESC`
        )
        .all();
      creatorBlends = approvedCreatorProducts
        .filter((row) => !/\b\d{4,}\b/.test(String(row.creator_name || '')))
        .map((row) => {
          let ingredients = [];
          try {
            ingredients = JSON.parse(row.ingredients_json || '[]');
          } catch {
            ingredients = [];
          }
          return {
            id: row.id,
            creatorId: row.creator_id,
            creatorName: String(row.creator_name || 'Blendsy Creator').replace(/\s+#?\d{3,}$/g, '').trim(),
            creatorAvatar: row.creator_avatar || '/products/image-10.jpg',
            name: row.name,
            kind: row.category || 'Regional',
            collectionTag: 'New Launches',
            unit: `${row.weight_grams || 100} g`,
            packSizes: [`${row.weight_grams || 100} g`, '250 g'],
            heat: 'Medium',
            note: row.story || 'Small-batch creator masala crafted with traceable whole spices.',
            ingredients: Array.isArray(ingredients) ? ingredients : [],
            image: row.image || '/products/garam masala.png',
            price: Number(row.price || 249),
            inStock: true,
            status: 'Approved',
            createdAt: row.created_at,
          };
        });
    } catch {
      creatorBlends = [];
    }
    const batches = db
      .prepare("SELECT batch_code, lot_number, product_name, origin, grade, received_date, expiry_date, moisture_result, volatile_oil, aflatoxin, micro_status, coa_url, coa_filename FROM inventory_batches WHERE quality_status = 'Approved' ORDER BY id DESC")
      .all();
    const storefront = getActiveStorefrontContent(db, parseProductRow);
    return sendJson(res, 200, {
      products,
      offers,
      creators,
      creatorBlends,
      batches,
      banners: storefront.banners,
      collections: storefront.collections,
    });
  }

  // ---------------- PUBLIC STOREFRONT EVENT TRACKING ----------------
  if (pathname === '/api/events' && method === 'POST') {
    return handlePublicEvents(req, res, db, readBody, sendJson);
  }

  // ---------------- PUBLIC COUPON VALIDATION ----------------
  if (pathname === '/api/coupons/validate' && method === 'POST') {
    const body = await readBody(req);
    const code = String(body.code || '').trim().toUpperCase();
    const subtotal = Number(body.subtotal || 0);
    const offer = db.prepare('SELECT * FROM offers WHERE code = ? AND active = 1').get(code);
    if (!offer) return sendJson(res, 404, { error: 'Invalid or inactive coupon code.' });
    if (offer.used_count >= offer.max_uses) return sendJson(res, 400, { error: 'Coupon usage limit reached.' });
    if (subtotal < Number(offer.min_order_value || 0)) {
      return sendJson(res, 400, { error: `Minimum order of ₹${offer.min_order_value} required.` });
    }
    const discount =
      offer.discount_type === 'fixed'
        ? Math.min(subtotal, Number(offer.discount_value))
        : Math.round((subtotal * Number(offer.discount_value)) / 100);
    return sendJson(res, 200, { valid: true, code: offer.code, title: offer.title, discount });
  }

  // ---------------- PUBLIC CUSTOMER ORDER CREATION (SERVER-VALIDATED PRICING + IDEMPOTENCY) ----------------
  if (pathname === '/api/orders' && method === 'POST') {
    const body = await readBody(req);
    const idempotencyKey = String(body.idempotencyKey || '').trim();
    if (idempotencyKey) {
      const existingOrder = db.prepare('SELECT id, total, subtotal, discount, gst_tax, delivery_fee, payment_status, fulfilment_status FROM orders WHERE idempotency_key = ?').get(idempotencyKey);
      if (existingOrder) {
        return sendJson(res, 200, {
          id: existingOrder.id,
          orderId: existingOrder.id,
          replayed: true,
          subtotal: existingOrder.subtotal,
          discount: existingOrder.discount,
          gstTax: existingOrder.gst_tax,
          deliveryFee: existingOrder.delivery_fee,
          total: existingOrder.total,
          paymentStatus: existingOrder.payment_status,
          fulfilmentStatus: existingOrder.fulfilment_status,
        });
      }
    }
    const items = Array.isArray(body.items) ? body.items : [];
    if (items.length === 0) return sendJson(res, 400, { error: 'Order must contain at least one item.' });

    const validatedItems = [];
    let subtotal = 0;

    for (const item of items) {
      const qty = Math.max(1, parseInt(item.qty, 10) || 1);
      if (item.custom || String(item.id || '').startsWith('quote-') || String(item.id || '').startsWith('custom-')) {
        const unitPrice = Number(item.price);
        if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
          return sendJson(res, 400, { error: `Invalid price for custom/quoted item "${item.name}".` });
        }
        validatedItems.push({ productId: null, name: item.name, unit: item.unit || '100 g', qty, unitPrice, custom: item });
        subtotal += unitPrice * qty;
      } else {
        const prod = db.prepare('SELECT * FROM products WHERE id = ? AND published = 1 AND archived = 0').get(Number(item.id || item.productId));
        if (!prod) return sendJson(res, 400, { error: `Product "${item.name || item.id}" is unavailable.` });
        const effectivePrice =
          body.channel === 'B2B'
            ? Number(prod.wholesale_price)
            : Number(prod.discount_price || prod.price);
        if (!Number.isFinite(effectivePrice) || effectivePrice <= 0) {
          return sendJson(res, 400, { error: `Product "${prod.name}" has no valid price configured.` });
        }
        if (Number(prod.stock_qty) < qty) {
          return sendJson(res, 400, { error: `Insufficient stock for "${prod.name}" (available: ${prod.stock_qty}).` });
        }
        validatedItems.push({ productId: prod.id, name: prod.name, unit: item.unit || prod.unit, qty, unitPrice: effectivePrice, custom: null });
        subtotal += effectivePrice * qty;
      }
    }

    let discount = 0;
    const couponCode = String(body.couponCode || '').trim().toUpperCase();
    if (couponCode) {
      const offer = db.prepare('SELECT * FROM offers WHERE code = ? AND active = 1').get(couponCode);
      if (offer && subtotal >= Number(offer.min_order_value || 0)) {
        discount =
          offer.discount_type === 'fixed'
            ? Math.min(subtotal, Number(offer.discount_value))
            : Math.round((subtotal * Number(offer.discount_value)) / 100);
        db.prepare('UPDATE offers SET used_count = used_count + 1 WHERE id = ?').run(offer.id);
      }
    }

    const deliveryOption = body.deliveryOption === 'express' ? 'express' : 'standard';
    const deliveryFee = deliveryOption === 'express' ? 99 : subtotal >= 499 ? 0 : 49;
    const taxable = Math.max(0, subtotal - discount);
    const gstTax = Math.round(taxable * 0.05);
    const total = taxable + gstTax + deliveryFee;

    const now = new Date().toISOString();
    const orderId = 'BL-' + Date.now().toString().slice(-6);
    const customerName = String(body.delivery?.name || body.customerName || 'Guest Customer').trim();
    const customerEmail = String(body.delivery?.email || body.customerEmail || '').trim().toLowerCase();
    const customerPhone = String(body.delivery?.phone || '').trim();
    const channel = body.channel === 'B2B' ? 'B2B' : 'D2C';
    const paymentMethod = String(body.paymentMethod || 'UPI');
    const paymentStatus = body.paymentState === 'To Pay' ? 'Pending' : paymentMethod === 'Cash on Delivery' ? 'COD' : 'Pending Verification';
    const fulfilmentStatus = 'Order Placed';

    // Associate order with authenticated user if logged in; otherwise upsert guest customer by email
    const sessionUser = getAuthenticatedUser(db, req);
    let customerId = sessionUser ? sessionUser.id : null;
    if (!customerId && customerEmail) {
      const existing = db.prepare('SELECT id FROM customers WHERE email = ?').get(customerEmail);
      if (existing) {
        customerId = existing.id;
      } else {
        customerId = 'CUST-' + Date.now().toString().slice(-5);
        db.prepare(
          'INSERT INTO customers (id, name, email, phone, address, city, pin, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        ).run(
          customerId,
          customerName,
          customerEmail,
          customerPhone,
          String(body.delivery?.address || ''),
          String(body.delivery?.city || ''),
          String(body.delivery?.pin || ''),
          'active',
          now
        );
      }
    }

    db.prepare(`
      INSERT INTO orders (
        id, channel, customer_id, customer_name, customer_email, customer_phone,
        delivery_json, delivery_option, subtotal, discount, gst_tax, delivery_fee, total,
        coupon_code, payment_method, payment_status, fulfilment_status, tracking_step,
        estimated_delivery, idempotency_key, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)
    `).run(
      orderId, channel, customerId, customerName, customerEmail, customerPhone,
      JSON.stringify(body.delivery || {}), deliveryOption, subtotal, discount, gstTax, deliveryFee, total,
      couponCode, paymentMethod, paymentStatus, fulfilmentStatus,
      new Date(Date.now() + (deliveryOption === 'express' ? 2 : 4) * 86400000).toLocaleDateString('en-IN'),
      idempotencyKey, now, now
    );
    if (customerEmail) {
      dispatchNotification(db, {
        channel: 'email',
        recipient: customerEmail,
        eventType: 'ORDER_PLACED',
        subject: `BLENDSY Order ${orderId} Confirmed`,
        payload: { orderId, total, channel },
      });
    }

    const insertItem = db.prepare(
      'INSERT INTO order_items (order_id, product_id, name, unit, qty, unit_price, custom_blend_json) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    const deductStock = db.prepare('UPDATE products SET stock_qty = MAX(0, stock_qty - ?), updated_at = ? WHERE id = ?');
    const logMove = db.prepare(
      'INSERT INTO stock_movements (product_id, item_name, movement_type, qty_delta, unit, note, actor, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );

    for (const it of validatedItems) {
      insertItem.run(orderId, it.productId, it.name, it.unit, it.qty, it.unitPrice, it.custom ? JSON.stringify(it.custom) : null);
      if (it.productId) {
        deductStock.run(it.qty, now, it.productId);
        logMove.run(it.productId, it.name, 'order_deduct', -it.qty, it.unit, `Order ${orderId}`, customerName, now);
      }
    }

    db.prepare('INSERT INTO order_status_history (order_id, status, note, actor, created_at) VALUES (?, ?, ?, ?, ?)').run(
      orderId, fulfilmentStatus, 'Order received by server', customerName, now
    );
    db.prepare(
      'INSERT INTO payments_refunds (id, order_id, customer_name, amount, method, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run('TXN-' + Date.now().toString().slice(-6), orderId, customerName, total, paymentMethod, paymentStatus, now, now);

    // Record real creator analytics purchase attribution & commissions when creator products are ordered
    recordOrderCreatorAttribution(db, { orderId, items: validatedItems, userId: customerId || '' });

    return sendJson(res, 201, {
      id: orderId,
      channel,
      subtotal,
      discount,
      gstTax,
      deliveryFee,
      total,
      paymentStatus,
      fulfilmentStatus,
      trackingStep: 0,
      createdAt: now,
    });
  }

  // ---------------- PUBLIC ORDER LOOKUP ----------------
  if (pathname === '/api/orders' && method === 'GET') {
    const email = (searchParams.get('email') || '').trim().toLowerCase();
    const rows = email
      ? db.prepare('SELECT * FROM orders WHERE customer_email = ? ORDER BY created_at DESC LIMIT 50').all(email)
      : db.prepare('SELECT * FROM orders ORDER BY created_at DESC LIMIT 50').all();
    const itemsStmt = db.prepare('SELECT * FROM order_items WHERE order_id = ?');
    const orders = rows.map((o) => ({
      ...o,
      delivery: JSON.parse(o.delivery_json || '{}'),
      items: itemsStmt.all(o.id),
    }));
    return sendJson(res, 200, { orders });
  }

  // ---------------- PUBLIC B2B REQUESTS, CREATORS, BLENDS, SUPPORT ----------------
  if (pathname === '/api/b2b/requests' && method === 'POST') {
    const body = await readBody(req);
    const now = new Date().toISOString();
    const id = 'REQ-' + Date.now().toString().slice(-5);
    db.prepare(
      'INSERT INTO b2b_requests (id, request_type, business_name, contact_email, title, payload_json, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      id,
      String(body.requestType || 'rfq'),
      String(body.businessName || 'B2B Partner'),
      String(body.contactEmail || ''),
      String(body.title || 'B2B Request'),
      JSON.stringify(body.payload || {}),
      'Pending',
      now,
      now
    );
    return sendJson(res, 201, { id, status: 'Pending', createdAt: now });
  }

  if (pathname === '/api/b2b/requests' && method === 'GET') {
    const rows = db.prepare('SELECT * FROM b2b_requests ORDER BY created_at DESC LIMIT 100').all();
    return sendJson(res, 200, { requests: rows });
  }

  if (pathname === '/api/creators/apply' && method === 'POST') {
    const body = await readBody(req);
    if (!String(body.name || '').trim()) return sendJson(res, 400, { error: 'Creator name required.' });
    const now = new Date().toISOString();
    const id = 'creator-' + Date.now();
    const handle = '@' + String(body.name).trim().toLowerCase().replace(/\s+/g, '.');
    db.prepare(
      'INSERT INTO creators (id, name, handle, email, avatar, speciality, location, bio, social_links, approval_status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      id,
      String(body.name).trim(),
      handle,
      String(body.email || ''),
      String(body.avatar || '/products/image-10.jpg'),
      String(body.speciality || ''),
      String(body.location || ''),
      String(body.bio || ''),
      String(body.socialLinks || ''),
      'pending',
      now
    );
    return sendJson(res, 201, { id, handle, approvalStatus: 'pending' });
  }

  // Customer-to-Creator Messaging (persisted in SQLite)
  const creatorMsgMatch = pathname.match(/^\/api\/creators\/([^/]+)\/messages$/);
  if (creatorMsgMatch) {
    const creatorId = decodeURIComponent(creatorMsgMatch[1]);
    db.exec(`
      CREATE TABLE IF NOT EXISTS creator_messages (
        id TEXT PRIMARY KEY,
        creator_id TEXT NOT NULL,
        sender_name TEXT NOT NULL,
        sender_email TEXT,
        message TEXT NOT NULL,
        created_at TEXT NOT NULL
      )
    `);
    if (method === 'GET') {
      const messages = db
        .prepare('SELECT id, creator_id, sender_name, message, created_at FROM creator_messages WHERE creator_id = ? ORDER BY created_at DESC LIMIT 20')
        .all(creatorId);
      return sendJson(res, 200, { messages });
    }
    if (method === 'POST') {
      const body = await readBody(req);
      const text = String(body.message || '').trim();
      const senderName = String(body.senderName || 'Blendsy Customer').trim();
      const senderEmail = String(body.senderEmail || '').trim();
      if (!text) return sendJson(res, 400, { error: 'Please write a message before sending.' });
      const id = 'CMSG-' + Date.now().toString(36).toUpperCase();
      const createdAt = new Date().toISOString();
      db.prepare(
        'INSERT INTO creator_messages (id, creator_id, sender_name, sender_email, message, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(id, creatorId, senderName, senderEmail, text, createdAt);
      return sendJson(res, 201, { id, creatorId, senderName, message: text, createdAt });
    }
  }

  if (pathname === '/api/blends' && method === 'POST') {
    const body = await readBody(req);
    const now = new Date().toISOString();
    const id = 'BLD-' + Date.now().toString().slice(-6);
    db.prepare(
      'INSERT INTO custom_blends (id, blend_name, owner_type, owner_name, package_name, total_grams, price, composition_json, approval_status, production_status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      id,
      String(body.name || 'Custom Blend'),
      String(body.ownerType || 'customer'),
      String(body.ownerName || 'Customer'),
      String(body.packageName || 'Signature Glass Jar'),
      Number(body.totalGrams || 100),
      Number(body.price || 199),
      JSON.stringify(body.ingredients || []),
      'submitted',
      'Queued',
      now
    );
    return sendJson(res, 201, { id, status: 'submitted' });
  }

  if (pathname === '/api/support/tickets' && method === 'POST') {
    const body = await readBody(req);
    const email = String(body.email || '').trim();
    const subject = String(body.subject || body.topic || '').trim();
    const message = String(body.message || '').trim();
    if (!email || !email.includes('@') || !subject || !message) {
      return sendJson(res, 400, { error: 'Valid email, subject/topic, and message are required.' });
    }
    const now = new Date().toISOString();
    const id = 'TKT-' + Date.now().toString().slice(-5);
    db.prepare(
      'INSERT INTO support_tickets (id, source, name, email, category, priority, subject, reference_id, message, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      id,
      String(body.source || 'D2C'),
      String(body.name || ''),
      email,
      String(body.category || 'General'),
      String(body.priority || 'Standard (24h)'),
      subject,
      String(body.reference || ''),
      message,
      'New',
      now,
      now
    );
    return sendJson(res, 201, { id, status: 'New', createdAt: now });
  }

  if (pathname === '/api/support/tickets' && method === 'GET') {
    const email = (searchParams.get('email') || '').trim().toLowerCase();
    const rows = email
      ? db.prepare('SELECT id, source, category, priority, subject, status, replies_json, created_at, updated_at FROM support_tickets WHERE lower(email) = ? ORDER BY created_at DESC').all(email)
      : [];
    return sendJson(res, 200, { tickets: rows.map((t) => ({ ...t, replies: JSON.parse(t.replies_json || '[]') })) });
  }

  // =========================================================================
  // PUBLIC / CUSTOMER GROWTH MODULES (SUBSCRIPTIONS, CREATOR STUDIO, ANALYTICS, EDITORIAL)
  // =========================================================================
  const publicGrowthHandled = await handlePublicGrowthRoutes(
    req, res, pathname, method, searchParams, db, readBody, sendJson
  );
  if (publicGrowthHandled !== null) return publicGrowthHandled;

  // =========================================================================
  // ADMIN AUTHENTICATION (PUBLIC LOGIN ONLY — NO PUBLIC REGISTRATION)
  // =========================================================================
  if (pathname === '/api/admin/auth/login' && method === 'POST') {
    const body = await readBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!email || !password) return sendJson(res, 400, { error: 'Email and password are required.' });

    const rateKey = `admin:${req.socket?.remoteAddress || 'local'}:${email}`;
    const rl = checkLoginRateLimit(rateKey);
    if (!rl.allowed) {
      return sendJson(res, 429, { error: `Too many failed attempts. Retry in ${rl.retryAfterSec}s.` });
    }

    const admin = db.prepare('SELECT * FROM admin_users WHERE email = ?').get(email);
    if (!admin || !admin.active || !verifyPassword(password, admin.password_hash)) {
      recordFailedLogin(rateKey);
      logStaffLoginAttempt(db, {
        adminId: admin?.id || null,
        email,
        employeeId: admin?.employee_id || '',
        status: admin && !admin.active ? 'blocked_inactive' : 'failed_password',
        req,
      });
      return sendJson(res, 401, { error: 'Invalid administrator credentials.' });
    }
    clearFailedLogins(rateKey);
    revokeAdminSession(db, req);
    const session = createAdminSession(db, admin.id, req);
    setSessionCookie(res, session.token);
    logStaffLoginAttempt(db, {
      adminId: admin.id,
      email: admin.email,
      employeeId: admin.employee_id || '',
      status: 'success',
      req,
    });
    recordAuditLog(db, admin, 'ADMIN_LOGIN', 'admin_user', admin.id, { ip: req.socket?.remoteAddress || '' });
    return sendJson(res, 200, {
      admin: buildAdminClientPayload(db, admin),
      expiresAt: session.expiresAt,
    });
  }

  if (pathname === '/api/admin/auth/staff-login' && method === 'POST') {
    return await handleStaffLogin(req, res, db, readBody, sendJson);
  }

  if (pathname === '/api/admin/auth/logout' && method === 'POST') {
    const admin = getAuthenticatedAdmin(db, req);
    if (admin) recordAuditLog(db, admin, 'ADMIN_LOGOUT', 'admin_user', admin.id, {});
    revokeAdminSession(db, req);
    clearSessionCookie(res);
    return sendJson(res, 200, { ok: true });
  }

  // =========================================================================
  // PROTECTED ADMIN API GATE — EVERY /api/admin/* ROUTE REQUIRES VALID SESSION
  // AND SERVER-SIDE RBAC PERMISSION VALIDATION
  // =========================================================================
  if (pathname.startsWith('/api/admin/')) {
    const admin = getAuthenticatedAdmin(db, req);
    if (!admin) {
      return sendJson(res, 401, { error: 'Administrator authentication required.' });
    }

    const permCheck = enforceAdminPermission(admin, pathname, method);
    if (!permCheck.allowed) {
      return sendJson(res, 403, { error: permCheck.reason });
    }

    if (pathname === '/api/admin/auth/me' && method === 'GET') {
      return sendJson(res, 200, {
        admin: {
          id: admin.id,
          name: admin.name,
          email: admin.email,
          role: admin.role,
          isStaff: admin.isStaff,
          isSuperAdmin: admin.isSuperAdmin,
          employeeId: admin.employeeId,
          phone: admin.phone,
          avatar: admin.avatar,
          department: admin.department,
          designation: admin.designation,
          joiningDate: admin.joiningDate,
          roleId: admin.roleId,
          roleName: admin.roleName,
          permissions: admin.permissions,
          lastLoginAt: admin.lastLoginAt,
        },
      });
    }

    // Staff Management, Custom Roles & Staff Self-Dashboard
    const staffHandled = await handleStaffRbacRoutes(
      req, res, pathname, method, searchParams, db, admin, readBody, sendJson
    );
    if (staffHandled !== null) return staffHandled;

    // Admin Subscriptions, Creator Submission Queue, Platform Analytics & Editorial CMS
    const adminGrowthHandled = await handleAdminGrowthRoutes(
      req, res, pathname, method, searchParams, db, admin, readBody, sendJson
    );
    if (adminGrowthHandled !== null) return adminGrowthHandled;

    if (pathname === '/api/admin/auth/change-password' && method === 'POST') {
      const body = await readBody(req);
      const cur = String(body.currentPassword || '');
      const next = String(body.newPassword || '');
      if (next.length < 8) return sendJson(res, 400, { error: 'New password must be at least 8 characters.' });
      const row = db.prepare('SELECT * FROM admin_users WHERE id = ?').get(admin.id);
      if (!verifyPassword(cur, row.password_hash)) return sendJson(res, 400, { error: 'Current password is incorrect.' });
      db.prepare('UPDATE admin_users SET password_hash = ? WHERE id = ?').run(hashPassword(next), admin.id);
      recordAuditLog(db, admin, 'CHANGE_PASSWORD', 'admin_user', admin.id, {});
      return sendJson(res, 200, { ok: true });
    }

    // ---------------- FILE UPLOAD (IMAGES & COA PDFs) ----------------
    if (pathname === '/api/admin/upload' && method === 'POST') {
      const body = await readBody(req);
      const dataUrl = String(body.dataUrl || '');
      const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
      if (!match) return sendJson(res, 400, { error: 'Invalid base64 dataUrl.' });
      const mime = match[1];
      const allowedExt = {
        'image/png': '.png',
        'image/jpeg': '.jpg',
        'image/webp': '.webp',
        'video/mp4': '.mp4',
        'video/webm': '.webm',
        'application/pdf': '.pdf',
      };
      const ext = allowedExt[mime];
      if (!ext) return sendJson(res, 400, { error: 'Only PNG, JPG, WEBP, MP4, WEBM, or PDF files are allowed.' });
      const safeName = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
      fs.writeFileSync(path.join(UPLOADS_DIR, safeName), Buffer.from(match[2], 'base64'));
      recordAuditLog(db, admin, 'UPLOAD_FILE', 'upload', safeName, { mime });
      return sendJson(res, 201, { url: `/uploads/${safeName}`, filename: safeName });
    }

    // ---------------- GLOBAL ADMIN SEARCH ----------------
    if (pathname === '/api/admin/search' && method === 'GET') {
      const q = (searchParams.get('q') || '').trim();
      if (!q) return sendJson(res, 200, { orders: [], products: [], customers: [], businesses: [] });
      const like = `%${q}%`;
      const orders = hasPermission(admin, 'orders', 'view')
        ? db
          .prepare('SELECT id, customer_name, channel, total, fulfilment_status FROM orders WHERE id LIKE ? OR customer_name LIKE ? OR customer_email LIKE ? LIMIT 5')
          .all(like, like, like)
        : [];
      const products = hasPermission(admin, 'products', 'view')
        ? db
          .prepare('SELECT id, sku, name, kind, price, stock_qty, image FROM products WHERE name LIKE ? OR sku LIKE ? OR kind LIKE ? LIMIT 5')
          .all(like, like, like)
        : [];
      const customers = hasPermission(admin, 'customers', 'view')
        ? db
          .prepare('SELECT id, name, email, city, status FROM customers WHERE name LIKE ? OR email LIKE ? OR phone LIKE ? LIMIT 5')
          .all(like, like, like)
        : [];
      const businesses = hasPermission(admin, 'customers', 'view')
        ? db
          .prepare('SELECT id, company_name, contact_name, email, kyc_status FROM b2b_businesses WHERE company_name LIKE ? OR contact_name LIKE ? OR gstin LIKE ? LIMIT 5')
          .all(like, like, like)
        : [];
      return sendJson(res, 200, { orders, products, customers, businesses });
    }

    // ---------------- EXECUTIVE BI & DAILY SALES ENGINE ----------------
    if (pathname === '/api/admin/bi' && method === 'GET') {
      const preset = searchParams.get('preset') || '30d';
      const startDate = searchParams.get('startDate') || '';
      const endDate = searchParams.get('endDate') || '';
      const channel = searchParams.get('channel') || 'ALL';
      return sendJson(res, 200, buildExecutiveBI(db, { preset, startDate, endDate, channel }));
    }

    // ---------------- DASHBOARD ----------------
    if (pathname === '/api/admin/dashboard' && method === 'GET') {
      const channel = searchParams.get('channel') || 'ALL';
      const range = searchParams.get('range') || '30d';
      const daysMap = { '7d': 7, '30d': 30, '90d': 90, '12m': 365 };
      const rangeDays = daysMap[range] || 30;
      const nowMs = Date.now();
      const cutoffIso = new Date(nowMs - rangeDays * 86400000).toISOString();
      const prevCutoffIso = new Date(nowMs - rangeDays * 2 * 86400000).toISOString();

      const allOrdersRaw = db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all();
      const channelOrders =
        channel === 'D2C' || channel === 'B2B'
          ? allOrdersRaw.filter((o) => o.channel === channel)
          : allOrdersRaw;
      const orders = channelOrders.filter((o) => o.created_at >= cutoffIso);
      const prevOrders = channelOrders.filter((o) => o.created_at >= prevCutoffIso && o.created_at < cutoffIso);

      const todayPrefix = new Date().toISOString().slice(0, 10);
      const monthPrefix = new Date().toISOString().slice(0, 7);

      const sumRev = (arr) =>
        arr.filter((o) => o.fulfilment_status !== 'Cancelled').reduce((s, o) => s + Number(o.total || 0), 0);

      const totalRevenue = sumRev(orders);
      const prevPeriodRevenue = sumRev(prevOrders);
      const revenueChangePct =
        prevPeriodRevenue > 0 ? Math.round(((totalRevenue - prevPeriodRevenue) / prevPeriodRevenue) * 100) : null;
      const todayRevenue = sumRev(channelOrders.filter((o) => o.created_at.startsWith(todayPrefix)));
      const monthlyRevenue = sumRev(channelOrders.filter((o) => o.created_at.startsWith(monthPrefix)));

      const d2cOrdersInPeriod = allOrdersRaw.filter((o) => o.channel === 'D2C' && o.created_at >= cutoffIso);
      const b2bOrdersInPeriod = allOrdersRaw.filter((o) => o.channel === 'B2B' && o.created_at >= cutoffIso);
      const d2cRevenue = sumRev(d2cOrdersInPeriod);
      const b2bRevenue = sumRev(b2bOrdersInPeriod);

      // Build real time-series buckets from DB orders
      const series = [];
      if (range === '12m') {
        const now = new Date();
        for (let i = 11; i >= 0; i -= 1) {
          const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
          const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
          const label = d.toLocaleDateString('en-IN', { month: 'short' });
          const bucket = channelOrders.filter((o) => o.created_at.startsWith(ym));
          series.push({
            label,
            total: sumRev(bucket),
            d2c: sumRev(bucket.filter((o) => o.channel === 'D2C')),
            b2b: sumRev(bucket.filter((o) => o.channel === 'B2B')),
            orders: bucket.length,
          });
        }
      } else {
        const buckets = range === '7d' ? 7 : range === '90d' ? 12 : 10;
        const stepDays = rangeDays / buckets;
        for (let i = 0; i < buckets; i += 1) {
          const start = new Date(nowMs - (rangeDays - i * stepDays) * 86400000);
          const end = new Date(nowMs - (rangeDays - (i + 1) * stepDays) * 86400000);
          const sIso = start.toISOString();
          const eIso = i === buckets - 1 ? new Date(nowMs + 60000).toISOString() : end.toISOString();
          const bucket = channelOrders.filter((o) => o.created_at >= sIso && o.created_at < eIso);
          const label = start.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
          series.push({
            label,
            total: sumRev(bucket),
            d2c: sumRev(bucket.filter((o) => o.channel === 'D2C')),
            b2b: sumRev(bucket.filter((o) => o.channel === 'B2B')),
            orders: bucket.length,
          });
        }
      }

      const orderBreakdown = {
        newOrders: orders.filter((o) => o.fulfilment_status === 'Order Placed').length,
        pendingConfirmation: orders.filter((o) => o.fulfilment_status === 'Pending' || o.fulfilment_status === 'Payment Confirmed').length,
        processing: orders.filter((o) => o.fulfilment_status === 'Order Processing').length,
        readyToDispatch: orders.filter((o) => o.fulfilment_status === 'Packed').length,
        shipped: orders.filter((o) => o.fulfilment_status === 'Shipped' || o.fulfilment_status === 'Out for Delivery').length,
        delivered: orders.filter((o) => o.fulfilment_status === 'Delivered').length,
        cancelled: orders.filter((o) => o.fulfilment_status === 'Cancelled' || o.fulfilment_status === 'Returned').length,
      };

      const totalCustomers = db.prepare('SELECT COUNT(*) as c FROM customers').get().c;
      const newCustomers = db.prepare('SELECT COUNT(*) as c FROM customers WHERE created_at >= ?').get(cutoffIso).c;
      const returningCustomers = db
        .prepare('SELECT COUNT(*) as c FROM (SELECT customer_id FROM orders WHERE customer_id IS NOT NULL GROUP BY customer_id HAVING COUNT(*) > 1)')
        .get().c;

      const totalBusinesses = db.prepare('SELECT COUNT(*) as c FROM b2b_businesses').get().c;
      const approvedBusinesses = db.prepare("SELECT COUNT(*) as c FROM b2b_businesses WHERE kyc_status = 'approved'").get().c;
      const newBusinesses = db.prepare('SELECT COUNT(*) as c FROM b2b_businesses WHERE created_at >= ?').get(cutoffIso).c;
      const pendingB2bKyc = db.prepare("SELECT COUNT(*) as c FROM b2b_businesses WHERE kyc_status = 'pending'").get().c;
      const pendingB2bEnquiries = db.prepare("SELECT COUNT(*) as c FROM b2b_requests WHERE status = 'Pending'").get().c;

      const counts = {
        totalOrders: orders.length,
        pendingOrders: orderBreakdown.newOrders + orderBreakdown.pendingConfirmation,
        processingOrders: orderBreakdown.processing + orderBreakdown.readyToDispatch + orderBreakdown.shipped,
        deliveredOrders: orderBreakdown.delivered,
        cancelledOrders: orderBreakdown.cancelled,
        totalCustomers,
        newCustomers,
        returningCustomers,
        totalBusinesses,
        approvedBusinesses,
        newBusinesses,
        pendingB2bKyc,
        pendingB2bEnquiries,
        d2cOrders: d2cOrdersInPeriod.length,
        b2bOrders: b2bOrdersInPeriod.length,
      };

      const lowStockList = db
        .prepare('SELECT id, name, category, available_qty, min_stock_level, unit FROM ingredients WHERE available_qty <= min_stock_level AND active = 1 ORDER BY available_qty ASC LIMIT 6')
        .all();

      const inventoryHealth = {
        totalIngredients: db.prepare('SELECT COUNT(*) as c FROM ingredients WHERE active = 1').get().c,
        lowStockIngredients: db.prepare('SELECT COUNT(*) as c FROM ingredients WHERE available_qty <= min_stock_level AND available_qty > 0 AND active = 1').get().c,
        outOfStockIngredients: db.prepare('SELECT COUNT(*) as c FROM ingredients WHERE available_qty <= 0 AND active = 1').get().c,
        activeSkus: db.prepare('SELECT COUNT(*) as c FROM products WHERE published = 1').get().c,
        lowStockProducts: db.prepare('SELECT COUNT(*) as c FROM products WHERE stock_qty <= min_stock_level AND published = 1').get().c,
        batchesAwaitingCoa: db.prepare("SELECT COUNT(*) as c FROM inventory_batches WHERE coa_url = '' OR coa_url IS NULL").get().c,
        lowStockList,
      };

      const alerts = {
        lowStockIngredients: inventoryHealth.lowStockIngredients + inventoryHealth.outOfStockIngredients,
        lowStockProducts: inventoryHealth.lowStockProducts,
        outOfStockProducts: db.prepare('SELECT COUNT(*) as c FROM products WHERE stock_qty <= 0 AND published = 1').get().c,
        pendingPayments: db.prepare("SELECT COUNT(*) as c FROM payments_refunds WHERE status IN ('Pending', 'Pending Verification')").get().c,
        pendingRefunds: db.prepare("SELECT COUNT(*) as c FROM payments_refunds WHERE refund_status = 'Requested'").get().c,
        pendingB2bKyc,
        pendingCreators: db.prepare("SELECT COUNT(*) as c FROM creators WHERE approval_status = 'pending'").get().c,
        pendingBlends: db.prepare("SELECT COUNT(*) as c FROM custom_blends WHERE approval_status = 'submitted'").get().c,
        pendingRfqs: pendingB2bEnquiries,
        openTickets: db.prepare("SELECT COUNT(*) as c FROM support_tickets WHERE status IN ('New', 'Open', 'In progress')").get().c,
        batchesMissingCoa: inventoryHealth.batchesAwaitingCoa,
      };

      const bestSellers = db
        .prepare(`
          SELECT oi.name, SUM(oi.qty) as units, SUM(oi.qty * oi.unit_price) as revenue,
                 COALESCE(p.image, '/products/garam masala.png') as image,
                 COALESCE(p.stock_qty, 0) as stock_qty,
                 COALESCE(p.min_stock_level, 10) as min_stock_level
          FROM order_items oi
          LEFT JOIN products p ON p.id = oi.product_id
          GROUP BY oi.name
          ORDER BY revenue DESC
          LIMIT 6
        `)
        .all();

      const recentOrders = orders.slice(0, 7);
      const recentCustomers = db.prepare('SELECT id, name, email, city, status, created_at FROM customers ORDER BY created_at DESC LIMIT 6').all();
      const recentB2b = db.prepare('SELECT * FROM b2b_requests ORDER BY created_at DESC LIMIT 6').all();
      const recentActivity = db.prepare('SELECT * FROM admin_audit_logs ORDER BY id DESC LIMIT 10').all();
      const storefront = getActiveStorefrontContent(db, parseProductRow);
      const upcomingCampaigns = [
        ...db.prepare("SELECT id, title, portal, placement, status, starts_at, ends_at FROM content_banners WHERE status = 'scheduled' ORDER BY starts_at ASC LIMIT 4").all().map((b) => ({ ...b, kind: 'Banner' })),
        ...db.prepare("SELECT id, title, portal, collection_type as placement, status, starts_at, ends_at FROM merchandising_collections WHERE status = 'scheduled' ORDER BY starts_at ASC LIMIT 4").all().map((c) => ({ ...c, kind: 'Collection' })),
      ];

      return sendJson(res, 200, {
        range,
        channel,
        lastUpdated: new Date().toISOString(),
        revenue: { totalRevenue, prevPeriodRevenue, revenueChangePct, todayRevenue, monthlyRevenue, d2cRevenue, b2bRevenue },
        series,
        orderBreakdown,
        counts,
        inventoryHealth,
        alerts,
        bestSellers,
        recentOrders,
        recentCustomers,
        recentB2b,
        recentActivity,
        activeBanners: storefront.banners,
        activeCollections: storefront.collections,
        upcomingCampaigns,
      });
    }

    // ---------------- PRODUCTS CRUD ----------------
    if (pathname === '/api/admin/products' && method === 'GET') {
      const rows = db.prepare('SELECT * FROM products ORDER BY id ASC').all().map(parseProductRow);
      return sendJson(res, 200, { products: rows });
    }

    if (pathname === '/api/admin/products' && method === 'POST') {
      const b = await readBody(req);
      const name = String(b.name || '').trim();
      const price = Number(b.price);
      if (!name) return sendJson(res, 400, { error: 'Product name is required.' });
      if (!Number.isFinite(price) || price <= 0) return sendJson(res, 400, { error: 'Valid selling price (> 0) is required.' });
      const now = new Date().toISOString();
      const sku = String(b.sku || `BL-SKU-${Date.now().toString().slice(-4)}`).trim();
      const wholesale = Number(b.wholesalePrice || 480);
      const resInsert = db.prepare(`
        INSERT INTO products (
          sku, name, kind, unit, pack_sizes_json, heat, note, description, origin, grade, variety,
          processing_type, mesh_size, moisture_spec, storage_info, image, gallery_json, video_url, color, palette,
          price, mrp, discount_price, wholesale_price, moq_kg, tier25_price, tier50_price,
          stock_qty, min_stock_level, purchasable, bestseller, featured, published, archived,
          source_type, creator_id, creator_name, usp, benefits_json, recipes_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        sku, name, String(b.kind || 'Signature Masalas'), String(b.unit || '100 g'),
        JSON.stringify(Array.isArray(b.packSizes) ? b.packSizes : ['100 g', '250 g']),
        String(b.heat || 'Medium'), String(b.note || ''), String(b.description || b.note || ''),
        String(b.origin || ''), String(b.grade || 'Grade-1'), String(b.variety || ''),
        String(b.processingType || 'Small-batch stone milled'), String(b.meshSize || '40-60 mesh'),
        String(b.moistureSpec || '<= 8.5%'), String(b.storageInfo || 'Cool, dry airtight container'),
        String(b.image || '/products/garam masala.png'),
        JSON.stringify(Array.isArray(b.gallery) ? b.gallery : []),
        String(b.videoUrl || ''),
        String(b.color || '#6E432C'), String(b.palette || 'cacao'),
        price, b.mrp ? Number(b.mrp) : null, b.discountPrice ? Number(b.discountPrice) : null,
        wholesale, Math.max(1, Number(b.moqKg || 5)),
        Math.round(wholesale * 0.92), Math.round(wholesale * 0.85),
        Math.max(0, Number(b.stockQty ?? 25)), Math.max(0, Number(b.minStockLevel ?? 10)),
        b.bestseller ? 1 : 0, b.featured ? 1 : 0, b.published === false ? 0 : 1, b.archived ? 1 : 0,
        b.sourceType === 'creator' ? 'creator' : 'admin',
        String(b.creatorId || ''),
        String(b.creatorName || ''),
        String(b.usp || ''),
        JSON.stringify(Array.isArray(b.benefits) ? b.benefits : []),
        JSON.stringify(Array.isArray(b.recipes) ? b.recipes : []),
        now, now
      );
      const created = parseProductRow(db.prepare('SELECT * FROM products WHERE id = ?').get(resInsert.lastInsertRowid));
      recordAuditLog(db, admin, 'CREATE_PRODUCT', 'product', created.id, { name: created.name, price: created.price });
      return sendJson(res, 201, { product: created });
    }

    const prodMatch = pathname.match(/^\/api\/admin\/products\/(\d+)$/);
    if (prodMatch && method === 'PATCH') {
      const id = Number(prodMatch[1]);
      const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
      if (!existing) return sendJson(res, 404, { error: 'Product not found.' });
      const b = await readBody(req);
      const nextPrice = b.price !== undefined ? Number(b.price) : Number(existing.price);
      if (!Number.isFinite(nextPrice) || nextPrice <= 0) {
        return sendJson(res, 400, { error: 'Selling price must be greater than 0.' });
      }
      const nextWholesale = b.wholesalePrice !== undefined ? Number(b.wholesalePrice) : Number(existing.wholesale_price);
      const now = new Date().toISOString();
      db.prepare(`
        UPDATE products SET
          name = ?, kind = ?, subcategory = ?, unit = ?, pack_sizes_json = ?, heat = ?, note = ?, description = ?, origin = ?, grade = ?,
          mesh_size = ?, moisture_spec = ?, image = ?, gallery_json = ?, price = ?, mrp = ?, discount_price = ?,
          wholesale_price = ?, moq_kg = ?, tier25_price = ?, tier50_price = ?,
          stock_qty = ?, min_stock_level = ?, bestseller = ?, featured = ?, trending = ?, d2c_exclusive = ?, b2b_highlight = ?,
          promo_starts_at = ?, promo_ends_at = ?, seo_title = ?, seo_description = ?, published = ?, archived = ?,
          source_type = ?, creator_name = ?, video_url = ?, usp = ?, updated_at = ?
        WHERE id = ?
      `).run(
        b.name ?? existing.name,
        b.kind ?? existing.kind,
        b.subcategory ?? existing.subcategory ?? '',
        b.unit ?? existing.unit,
        Array.isArray(b.packSizes) ? JSON.stringify(b.packSizes) : existing.pack_sizes_json,
        b.heat ?? existing.heat,
        b.note ?? existing.note,
        b.description ?? existing.description,
        b.origin ?? existing.origin,
        b.grade ?? existing.grade,
        b.meshSize ?? existing.mesh_size,
        b.moistureSpec ?? existing.moisture_spec,
        b.image ?? existing.image,
        Array.isArray(b.gallery) ? JSON.stringify(b.gallery) : existing.gallery_json,
        nextPrice,
        b.mrp !== undefined ? (b.mrp === '' || b.mrp === null ? null : Number(b.mrp)) : existing.mrp,
        b.discountPrice !== undefined ? (b.discountPrice === '' || b.discountPrice === null ? null : Number(b.discountPrice)) : existing.discount_price,
        nextWholesale,
        b.moqKg !== undefined ? Math.max(1, Number(b.moqKg)) : existing.moq_kg,
        Math.round(nextWholesale * 0.92),
        Math.round(nextWholesale * 0.85),
        b.stockQty !== undefined ? Math.max(0, Number(b.stockQty)) : existing.stock_qty,
        b.minStockLevel !== undefined ? Math.max(0, Number(b.minStockLevel)) : existing.min_stock_level,
        b.bestseller !== undefined ? (b.bestseller ? 1 : 0) : existing.bestseller,
        b.featured !== undefined ? (b.featured ? 1 : 0) : existing.featured,
        b.trending !== undefined ? (b.trending ? 1 : 0) : (existing.trending ?? 0),
        b.d2cExclusive !== undefined ? (b.d2cExclusive ? 1 : 0) : (existing.d2c_exclusive ?? 0),
        b.b2bHighlight !== undefined ? (b.b2bHighlight ? 1 : 0) : (existing.b2b_highlight ?? 0),
        b.promoStartsAt ?? existing.promo_starts_at ?? '',
        b.promoEndsAt ?? existing.promo_ends_at ?? '',
        b.seoTitle ?? existing.seo_title ?? '',
        b.seoDescription ?? existing.seo_description ?? '',
        b.published !== undefined ? (b.published ? 1 : 0) : existing.published,
        b.archived !== undefined ? (b.archived ? 1 : 0) : (existing.archived ?? 0),
        b.sourceType ?? existing.source_type ?? 'admin',
        b.creatorName ?? existing.creator_name ?? '',
        b.videoUrl ?? existing.video_url ?? '',
        b.usp ?? existing.usp ?? '',
        now,
        id
      );
      const updated = parseProductRow(db.prepare('SELECT * FROM products WHERE id = ?').get(id));
      recordAuditLog(db, admin, 'UPDATE_PRODUCT', 'product', id, { oldPrice: existing.price, newPrice: updated.price, stockQty: updated.stockQty, published: updated.published });
      return sendJson(res, 200, { product: updated });
    }

    if (prodMatch && method === 'DELETE') {
      const id = Number(prodMatch[1]);
      const existing = db.prepare('SELECT name FROM products WHERE id = ?').get(id);
      if (!existing) return sendJson(res, 404, { error: 'Product not found.' });
      db.prepare('DELETE FROM products WHERE id = ?').run(id);
      recordAuditLog(db, admin, 'DELETE_PRODUCT', 'product', id, { name: existing.name });
      return sendJson(res, 200, { ok: true });
    }

    // ---------------- ORDERS & SHIPPING ----------------
    if (pathname === '/api/admin/orders' && method === 'GET') {
      const rows = db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all();
      const itemsStmt = db.prepare('SELECT * FROM order_items WHERE order_id = ?');
      const histStmt = db.prepare('SELECT * FROM order_status_history WHERE order_id = ? ORDER BY id ASC');
      const orders = rows.map((o) => ({
        ...o,
        delivery: JSON.parse(o.delivery_json || '{}'),
        items: itemsStmt.all(o.id),
        history: histStmt.all(o.id),
      }));
      return sendJson(res, 200, { orders });
    }

    const orderMatch = pathname.match(/^\/api\/admin\/orders\/([^/]+)$/);
    if (orderMatch && method === 'PATCH') {
      const id = decodeURIComponent(orderMatch[1]);
      const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
      if (!existing) return sendJson(res, 404, { error: 'Order not found.' });
      const b = await readBody(req);
      const now = new Date().toISOString();
      const stageMap = {
        'Order Placed': 0,
        'Payment Confirmed': 1,
        'Order Processing': 2,
        Packed: 3,
        Shipped: 4,
        'Out for Delivery': 5,
        Delivered: 6,
      };
      const nextStatus = b.fulfilmentStatus || existing.fulfilment_status;
      const nextStep = b.trackingStep !== undefined ? Number(b.trackingStep) : stageMap[nextStatus] ?? existing.tracking_step;
      const nextPayStatus = b.paymentStatus || existing.payment_status;

      db.prepare(`
        UPDATE orders SET
          fulfilment_status = ?, tracking_step = ?, payment_status = ?,
          courier = ?, awb_number = ?, estimated_delivery = ?, internal_notes = ?, updated_at = ?
        WHERE id = ?
      `).run(
        nextStatus, nextStep, nextPayStatus,
        b.courier ?? existing.courier,
        b.awbNumber ?? existing.awb_number,
        b.estimatedDelivery ?? existing.estimated_delivery,
        b.internalNotes ?? existing.internal_notes,
        now, id
      );
      db.prepare('INSERT INTO order_status_history (order_id, status, note, actor, created_at) VALUES (?, ?, ?, ?, ?)').run(
        id, nextStatus, String(b.statusNote || b.internalNotes || `Updated by ${admin.name}`), admin.email, now
      );
      if (b.paymentStatus) {
        db.prepare('UPDATE payments_refunds SET status = ?, updated_at = ? WHERE order_id = ?').run(nextPayStatus, now, id);
      }
      recordAuditLog(db, admin, 'UPDATE_ORDER', 'order', id, { from: existing.fulfilment_status, to: nextStatus, courier: b.courier, awb: b.awbNumber });
      return sendJson(res, 200, { ok: true });
    }

    // ---------------- INVENTORY & INGREDIENTS ----------------
    if (pathname === '/api/admin/ingredients' && method === 'GET') {
      const ingredients = db.prepare('SELECT * FROM ingredients ORDER BY id ASC').all();
      const movements = db.prepare('SELECT * FROM stock_movements ORDER BY id DESC LIMIT 100').all();
      return sendJson(res, 200, { ingredients, movements });
    }

    if (pathname === '/api/admin/ingredients' && method === 'POST') {
      const b = await readBody(req);
      if (!String(b.name || '').trim()) return sendJson(res, 400, { error: 'Ingredient name required.' });
      const now = new Date().toISOString();
      const r = db.prepare(
        'INSERT INTO ingredients (name, category, image, supplier, purchase_cost, available_qty, unit, min_stock_level, active, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)'
      ).run(
        String(b.name).trim(), String(b.category || 'Whole Spices'), String(b.image || ''),
        String(b.supplier || ''), Number(b.purchaseCost || 300), Number(b.availableQty || 0),
        String(b.unit || 'kg'), Number(b.minStockLevel || 10), now
      );
      recordAuditLog(db, admin, 'CREATE_INGREDIENT', 'ingredient', r.lastInsertRowid, { name: b.name });
      return sendJson(res, 201, { id: r.lastInsertRowid });
    }

    if (pathname === '/api/admin/inventory/movements' && method === 'POST') {
      const b = await readBody(req);
      const ingredientId = b.ingredientId ? Number(b.ingredientId) : null;
      const productId = b.productId ? Number(b.productId) : null;
      const movementType = String(b.movementType || 'receive');
      let qty = Number(b.qty || 0);
      if (!Number.isFinite(qty) || qty === 0) return sendJson(res, 400, { error: 'Non-zero quantity required.' });
      if (['damage', 'wastage', 'order_deduct'].includes(movementType) && qty > 0) qty = -qty;
      const now = new Date().toISOString();
      let itemName = String(b.itemName || 'Stock Item');
      let unit = 'kg';

      if (ingredientId) {
        const ing = db.prepare('SELECT * FROM ingredients WHERE id = ?').get(ingredientId);
        if (!ing) return sendJson(res, 404, { error: 'Ingredient not found.' });
        itemName = ing.name;
        unit = ing.unit;
        db.prepare('UPDATE ingredients SET available_qty = MAX(0, available_qty + ?), updated_at = ? WHERE id = ?').run(qty, now, ingredientId);
      } else if (productId) {
        const prod = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
        if (!prod) return sendJson(res, 404, { error: 'Product not found.' });
        itemName = prod.name;
        unit = prod.unit;
        db.prepare('UPDATE products SET stock_qty = MAX(0, stock_qty + ?), updated_at = ? WHERE id = ?').run(Math.round(qty), now, productId);
      }

      db.prepare(
        'INSERT INTO stock_movements (ingredient_id, product_id, item_name, movement_type, qty_delta, unit, note, actor, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(ingredientId, productId, itemName, movementType, qty, unit, String(b.note || ''), admin.email, now);
      recordAuditLog(db, admin, 'STOCK_MOVEMENT', ingredientId ? 'ingredient' : 'product', ingredientId || productId, { movementType, qty, itemName });
      return sendJson(res, 201, { ok: true });
    }

    // ---------------- QUALITY & BATCHES ----------------
    if (pathname === '/api/admin/batches' && method === 'GET') {
      return sendJson(res, 200, { batches: db.prepare('SELECT * FROM inventory_batches ORDER BY id DESC').all() });
    }

    if (pathname === '/api/admin/batches' && method === 'POST') {
      const b = await readBody(req);
      if (!String(b.batchCode || '').trim() || !String(b.productName || '').trim()) {
        return sendJson(res, 400, { error: 'Batch code and product name required.' });
      }
      const now = new Date().toISOString();
      const r = db.prepare(`
        INSERT INTO inventory_batches (
          batch_code, lot_number, product_name, supplier, origin, grade,
          received_date, expiry_date, qty_received, qty_remaining, quality_status,
          moisture_result, volatile_oil, aflatoxin, micro_status, coa_url, coa_filename, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        String(b.batchCode).trim(), String(b.lotNumber || b.batchCode), String(b.productName).trim(),
        String(b.supplier || ''), String(b.origin || ''), String(b.grade || 'Grade-A'),
        String(b.receivedDate || now.slice(0, 10)), String(b.expiryDate || '2027-12-31'),
        Number(b.qtyReceived || 100), Number(b.qtyReceived || 100), String(b.qualityStatus || 'Pending Inspection'),
        String(b.moistureResult || '7.5%'), String(b.volatileOil || '2.8% v/w'),
        String(b.aflatoxin || 'Not Detected (< 2 ppb)'), String(b.microStatus || 'PASS · NABL Lab'),
        String(b.coaUrl || ''), String(b.coaFilename || ''), now
      );
      recordAuditLog(db, admin, 'CREATE_BATCH', 'batch', b.batchCode, { product: b.productName });
      return sendJson(res, 201, { id: r.lastInsertRowid });
    }

    const batchMatch = pathname.match(/^\/api\/admin\/batches\/(\d+)$/);
    if (batchMatch && method === 'PATCH') {
      const id = Number(batchMatch[1]);
      const existing = db.prepare('SELECT * FROM inventory_batches WHERE id = ?').get(id);
      if (!existing) return sendJson(res, 404, { error: 'Batch not found.' });
      const b = await readBody(req);
      db.prepare(
        'UPDATE inventory_batches SET quality_status = ?, coa_url = ?, coa_filename = ?, moisture_result = ?, micro_status = ? WHERE id = ?'
      ).run(
        b.qualityStatus ?? existing.quality_status,
        b.coaUrl ?? existing.coa_url,
        b.coaFilename ?? existing.coa_filename,
        b.moistureResult ?? existing.moisture_result,
        b.microStatus ?? existing.micro_status,
        id
      );
      recordAuditLog(db, admin, 'UPDATE_BATCH', 'batch', id, { qualityStatus: b.qualityStatus, coaUrl: b.coaUrl });
      return sendJson(res, 200, { ok: true });
    }

    // ---------------- CUSTOMERS ----------------
    if (pathname === '/api/admin/customers' && method === 'GET') {
      const customers = db.prepare(`
        SELECT c.*, COUNT(o.id) as total_orders, COALESCE(SUM(o.total), 0) as total_spending
        FROM customers c
        LEFT JOIN orders o ON o.customer_id = c.id
        GROUP BY c.id
        ORDER BY c.created_at DESC
      `).all();
      return sendJson(res, 200, { customers });
    }

    const custMatch = pathname.match(/^\/api\/admin\/customers\/([^/]+)$/);
    if (custMatch && method === 'PATCH') {
      const id = decodeURIComponent(custMatch[1]);
      const b = await readBody(req);
      db.prepare('UPDATE customers SET status = ? WHERE id = ?').run(String(b.status || 'active'), id);
      recordAuditLog(db, admin, 'UPDATE_CUSTOMER_STATUS', 'customer', id, { status: b.status });
      return sendJson(res, 200, { ok: true });
    }

    // ---------------- B2B BUSINESSES & REQUESTS ----------------
    if (pathname === '/api/admin/b2b' && method === 'GET') {
      const businesses = db.prepare('SELECT * FROM b2b_businesses ORDER BY created_at DESC').all().map((b) => ({
        ...b,
        docs: JSON.parse(b.docs_json || '[]'),
      }));
      const requests = db.prepare('SELECT * FROM b2b_requests ORDER BY created_at DESC').all().map((r) => ({
        ...r,
        payload: JSON.parse(r.payload_json || '{}'),
      }));
      return sendJson(res, 200, { businesses, requests });
    }

    const bizMatch = pathname.match(/^\/api\/admin\/b2b\/businesses\/([^/]+)$/);
    if (bizMatch && method === 'PATCH') {
      const id = decodeURIComponent(bizMatch[1]);
      const existing = db.prepare('SELECT * FROM b2b_businesses WHERE id = ?').get(id);
      if (!existing) return sendJson(res, 404, { error: 'Business not found.' });
      const b = await readBody(req);
      db.prepare(`
        UPDATE b2b_businesses
        SET kyc_status = ?, kyc_notes = ?, account_status = ?, pricing_tier = ?, rejection_reason = ?, internal_notes = ?, updated_at = ?
        WHERE id = ?
      `).run(
        b.kycStatus ?? existing.kyc_status,
        b.kycNotes ?? existing.kyc_notes ?? '',
        b.accountStatus ?? existing.account_status,
        b.pricingTier ?? existing.pricing_tier ?? 'Standard Wholesale',
        b.rejectionReason ?? existing.rejection_reason ?? '',
        b.internalNotes ?? existing.internal_notes ?? '',
        new Date().toISOString(),
        id
      );
      recordAuditLog(db, admin, 'UPDATE_B2B_KYC', 'b2b_business', id, { kycStatus: b.kycStatus ?? existing.kyc_status, pricingTier: b.pricingTier });
      return sendJson(res, 200, { ok: true });
    }

    const reqMatch = pathname.match(/^\/api\/admin\/b2b\/requests\/([^/]+)$/);
    if (reqMatch && method === 'PATCH') {
      const id = decodeURIComponent(reqMatch[1]);
      const existing = db.prepare('SELECT * FROM b2b_requests WHERE id = ?').get(id);
      if (!existing) return sendJson(res, 404, { error: 'B2B request not found.' });
      const b = await readBody(req);
      const now = new Date().toISOString();
      const history = JSON.parse(existing.negotiation_json || '[]');
      if (b.negotiationNote) {
        history.push({ actor: admin.email, note: String(b.negotiationNote), rate: b.quotedRate ?? existing.quoted_rate, at: now });
      }
      db.prepare(`
        UPDATE b2b_requests
        SET quoted_rate = ?, status = ?, admin_notes = ?, pipeline_stage = ?, quoted_amount = ?, valid_until = ?, tax_rate = ?, shipping_destination = ?, negotiation_json = ?, updated_at = ?
        WHERE id = ?
      `).run(
        b.quotedRate !== undefined && b.quotedRate !== '' ? Number(b.quotedRate) : existing.quoted_rate,
        b.status ?? existing.status,
        b.adminNotes ?? existing.admin_notes ?? '',
        b.pipelineStage ?? existing.pipeline_stage ?? 'Quotation prepared',
        b.quotedAmount !== undefined && b.quotedAmount !== '' ? Number(b.quotedAmount) : (existing.quoted_amount ?? 0),
        b.validUntil ?? existing.valid_until ?? '',
        b.taxRate !== undefined ? Number(b.taxRate) : (existing.tax_rate ?? 5),
        b.shippingDestination ?? existing.shipping_destination ?? '',
        JSON.stringify(history),
        now,
        id
      );
      recordAuditLog(db, admin, 'UPDATE_B2B_REQUEST', 'b2b_request', id, { status: b.status ?? existing.status, quotedRate: b.quotedRate, pipelineStage: b.pipelineStage });
      return sendJson(res, 200, { ok: true });
    }

    // ---------------- CREATORS ----------------
    if (pathname === '/api/admin/creators' && method === 'GET') {
      return sendJson(res, 200, { creators: db.prepare('SELECT * FROM creators ORDER BY created_at DESC').all() });
    }

    const crMatch = pathname.match(/^\/api\/admin\/creators\/([^/]+)$/);
    if (crMatch && method === 'PATCH') {
      const id = decodeURIComponent(crMatch[1]);
      const existing = db.prepare('SELECT * FROM creators WHERE id = ?').get(id);
      if (!existing) return sendJson(res, 404, { error: 'Creator not found.' });
      const b = await readBody(req);
      db.prepare(
        'UPDATE creators SET approval_status = ?, rejection_reason = ?, commission_rate = ? WHERE id = ?'
      ).run(
        b.approvalStatus ?? existing.approval_status,
        b.rejectionReason ?? existing.rejection_reason,
        b.commissionRate !== undefined ? Number(b.commissionRate) : existing.commission_rate,
        id
      );
      recordAuditLog(db, admin, 'UPDATE_CREATOR', 'creator', id, { approvalStatus: b.approvalStatus });
      return sendJson(res, 200, { ok: true });
    }

    // ---------------- CUSTOM BLENDS ----------------
    if (pathname === '/api/admin/blends' && method === 'GET') {
      const blends = db.prepare('SELECT * FROM custom_blends ORDER BY created_at DESC').all().map((x) => ({
        ...x,
        composition: JSON.parse(x.composition_json || '[]'),
      }));
      return sendJson(res, 200, { blends });
    }

    const blendMatch = pathname.match(/^\/api\/admin\/blends\/([^/]+)$/);
    if (blendMatch && method === 'PATCH') {
      const id = decodeURIComponent(blendMatch[1]);
      const existing = db.prepare('SELECT * FROM custom_blends WHERE id = ?').get(id);
      if (!existing) return sendJson(res, 404, { error: 'Blend not found.' });
      const b = await readBody(req);
      db.prepare(
        'UPDATE custom_blends SET approval_status = ?, production_status = ?, batch_id = ?, admin_notes = ? WHERE id = ?'
      ).run(
        b.approvalStatus ?? existing.approval_status,
        b.productionStatus ?? existing.production_status,
        b.batchId ?? existing.batch_id,
        b.adminNotes ?? existing.admin_notes,
        id
      );
      recordAuditLog(db, admin, 'UPDATE_BLEND', 'custom_blend', id, { approvalStatus: b.approvalStatus, productionStatus: b.productionStatus });
      return sendJson(res, 200, { ok: true });
    }

    // ---------------- PAYMENTS & REFUNDS ----------------
    if (pathname === '/api/admin/payments' && method === 'GET') {
      return sendJson(res, 200, { payments: db.prepare('SELECT * FROM payments_refunds ORDER BY created_at DESC').all() });
    }

    const payMatch = pathname.match(/^\/api\/admin\/payments\/([^/]+)$/);
    if (payMatch && method === 'PATCH') {
      const id = decodeURIComponent(payMatch[1]);
      const existing = db.prepare('SELECT * FROM payments_refunds WHERE id = ?').get(id);
      if (!existing) return sendJson(res, 404, { error: 'Transaction not found.' });
      const b = await readBody(req);
      const now = new Date().toISOString();
      db.prepare('UPDATE payments_refunds SET status = ?, refund_status = ?, refund_reason = ?, refund_amount = ?, updated_at = ? WHERE id = ?').run(
        b.status ?? existing.status,
        b.refundStatus ?? existing.refund_status,
        b.refundReason ?? existing.refund_reason,
        b.refundAmount !== undefined ? Number(b.refundAmount) : existing.refund_amount,
        now,
        id
      );
      recordAuditLog(db, admin, 'UPDATE_PAYMENT', 'payment', id, { status: b.status, refundStatus: b.refundStatus });
      return sendJson(res, 200, { ok: true });
    }

    // ---------------- SUPPORT TICKETS ----------------
    if (pathname === '/api/admin/support' && method === 'GET') {
      const tickets = db.prepare('SELECT * FROM support_tickets ORDER BY created_at DESC').all().map((t) => ({
        ...t,
        replies: JSON.parse(t.replies_json || '[]'),
      }));
      return sendJson(res, 200, { tickets });
    }

    const tktMatch = pathname.match(/^\/api\/admin\/support\/([^/]+)$/);
    if (tktMatch && method === 'PATCH') {
      const id = decodeURIComponent(tktMatch[1]);
      const existing = db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(id);
      if (!existing) return sendJson(res, 404, { error: 'Ticket not found.' });
      const b = await readBody(req);
      const now = new Date().toISOString();
      const replies = JSON.parse(existing.replies_json || '[]');
      if (String(b.replyText || '').trim()) {
        replies.push({ author: admin.name, email: admin.email, text: String(b.replyText).trim(), at: now });
      }
      db.prepare(
        'UPDATE support_tickets SET status = ?, priority = ?, assigned_admin = ?, internal_notes = ?, replies_json = ?, updated_at = ? WHERE id = ?'
      ).run(
        b.status ?? existing.status,
        b.priority ?? existing.priority,
        b.assignedAdmin ?? existing.assigned_admin,
        b.internalNotes ?? existing.internal_notes,
        JSON.stringify(replies),
        now,
        id
      );
      recordAuditLog(db, admin, 'UPDATE_TICKET', 'support_ticket', id, { status: b.status, replied: Boolean(b.replyText) });
      return sendJson(res, 200, { ok: true, replies });
    }

    // ---------------- OFFERS & CAMPAIGNS ----------------
    if (pathname === '/api/admin/offers' && method === 'GET') {
      return sendJson(res, 200, { offers: db.prepare('SELECT * FROM offers ORDER BY id DESC').all() });
    }

    if (pathname === '/api/admin/offers' && method === 'POST') {
      const b = await readBody(req);
      const code = String(b.code || '').trim().toUpperCase();
      if (!code || !Number(b.discountValue)) return sendJson(res, 400, { error: 'Offer code and discount value required.' });
      const now = new Date().toISOString();
      const r = db.prepare(
        'INSERT INTO offers (code, title, discount_type, discount_value, min_order_value, max_uses, starts_at, ends_at, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)'
      ).run(
        code, String(b.title || code), String(b.discountType || 'percent'), Number(b.discountValue),
        Number(b.minOrderValue || 0), Number(b.maxUses || 1000), String(b.startsAt || ''), String(b.endsAt || ''), now
      );
      recordAuditLog(db, admin, 'CREATE_OFFER', 'offer', code, { discountValue: b.discountValue });
      return sendJson(res, 201, { id: r.lastInsertRowid });
    }

    const offerMatch = pathname.match(/^\/api\/admin\/offers\/(\d+)$/);
    if (offerMatch && method === 'PATCH') {
      const id = Number(offerMatch[1]);
      const b = await readBody(req);
      db.prepare('UPDATE offers SET active = ? WHERE id = ?').run(b.active ? 1 : 0, id);
      recordAuditLog(db, admin, 'TOGGLE_OFFER', 'offer', id, { active: Boolean(b.active) });
      return sendJson(res, 200, { ok: true });
    }

    // ---------------- REPORTS & CSV EXPORT ----------------
    if (pathname === '/api/admin/reports/export.csv' && method === 'GET') {
      const rows = db.prepare('SELECT id, channel, customer_name, customer_email, subtotal, discount, gst_tax, delivery_fee, total, payment_status, fulfilment_status, created_at FROM orders ORDER BY created_at DESC').all();
      const header = 'OrderID,Channel,Customer,Email,Subtotal,Discount,GST,Shipping,Total,PaymentStatus,FulfilmentStatus,CreatedAt';
      const csvLines = rows.map((r) =>
        [r.id, r.channel, r.customer_name, r.customer_email, r.subtotal, r.discount, r.gst_tax, r.delivery_fee, r.total, r.payment_status, r.fulfilment_status, r.created_at]
          .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
          .join(',')
      );
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="blendsy-orders-report.csv"',
      });
      return res.end([header, ...csvLines].join('\n'));
    }

    // ---------------- ADMIN USERS & AUDIT LOGS ----------------
    if (pathname === '/api/admin/users' && method === 'GET') {
      const users = db.prepare('SELECT id, name, email, role, active, last_login_at, created_at FROM admin_users ORDER BY id ASC').all();
      const logs = db.prepare('SELECT * FROM admin_audit_logs ORDER BY id DESC LIMIT 60').all();
      return sendJson(res, 200, { users, logs });
    }

    if (pathname === '/api/admin/users' && method === 'POST') {
      if (admin.role !== 'super_admin') return sendJson(res, 403, { error: 'Only super_admin can create admin accounts.' });
      const b = await readBody(req);
      const email = String(b.email || '').trim().toLowerCase();
      const password = String(b.password || '');
      if (!email.includes('@') || password.length < 8) return sendJson(res, 400, { error: 'Valid email and password (8+ chars) required.' });
      const now = new Date().toISOString();
      const r = db.prepare(
        'INSERT INTO admin_users (name, email, password_hash, role, active, created_at) VALUES (?, ?, ?, ?, 1, ?)'
      ).run(String(b.name || 'Blendsy Staff'), email, hashPassword(password), String(b.role || 'ops'), now);
      recordAuditLog(db, admin, 'CREATE_ADMIN_USER', 'admin_user', r.lastInsertRowid, { email, role: b.role });
      return sendJson(res, 201, { id: r.lastInsertRowid });
    }

    const contentAnalyticsHandled = await handleContentAndAnalyticsAdmin(
      req, res, pathname, method, searchParams, db, admin, readBody, sendJson
    );
    if (contentAnalyticsHandled !== null) return contentAnalyticsHandled;

    return sendJson(res, 404, { error: 'Admin API endpoint not found.' });
  }

  return sendJson(res, 404, { error: 'API endpoint not found.' });
}

const server = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const { pathname } = urlObj;

    if (pathname.startsWith('/api/')) {
      return await handleApi(req, res, urlObj);
    }

    if (pathname.startsWith('/uploads/')) {
      const rel = path.basename(pathname);
      if (serveStaticFile(res, path.join(UPLOADS_DIR, rel))) return;
      res.writeHead(404);
      return res.end('File not found');
    }

    // Serve built dist/ static files & SPA fallback for both / and /admin/*
    if (fs.existsSync(DIST_DIR)) {
      const candidate = path.join(DIST_DIR, decodeURIComponent(pathname));
      if (pathname !== '/' && candidate.startsWith(DIST_DIR) && serveStaticFile(res, candidate)) {
        return;
      }
      if (serveStaticFile(res, path.join(DIST_DIR, 'index.html'))) return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Build dist/ first with npm run build, or run Vite dev server.');
  } catch (err) {
    sendJson(res, 500, { error: err.message || 'Internal server error' });
  }
});

server.listen(PORT, () => {
  console.log(`Blendsy API & Portal Server listening on http://localhost:${PORT}`);
});
