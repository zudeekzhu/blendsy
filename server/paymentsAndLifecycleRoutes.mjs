import crypto from 'node:crypto';
import { getAuthenticatedAdmin, getAuthenticatedUser } from './auth.mjs';

const PAYMENT_SECRET =
  process.env.RAZORPAY_KEY_SECRET ||
  process.env.STRIPE_WEBHOOK_SECRET ||
  process.env.BLENDSY_SANDBOX_PAYMENT_SECRET ||
  'blendsy-sandbox-hmac-dev-only';

const PAYMENT_MODE = process.env.RAZORPAY_KEY_SECRET
  ? 'razorpay'
  : process.env.STRIPE_WEBHOOK_SECRET
  ? 'stripe'
  : 'sandbox';

export function dispatchNotification(db, { channel = 'email', recipient, eventType, subject, payload = {} }) {
  const now = new Date().toISOString();
  const webhookUrl = channel === 'sms' ? process.env.SMS_WEBHOOK_URL : process.env.SMTP_WEBHOOK_URL;
  const deliveryStatus = webhookUrl ? 'queued_webhook' : 'logged_fallback_no_provider';
  try {
    db.prepare(`
      INSERT INTO notification_logs (channel, recipient, event_type, subject, payload_json, delivery_status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(channel, String(recipient || ''), eventType, subject, JSON.stringify(payload), deliveryStatus, now);
  } catch {
    // Non-fatal notification log fallback
  }
  if (webhookUrl) {
    fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel, recipient, eventType, subject, payload, at: now }),
    }).catch(() => {});
  }
  return { deliveryStatus, mode: webhookUrl ? 'live_webhook' : 'fallback_logged' };
}

export function computePaymentSignature(intentId, orderId, amount) {
  return crypto
    .createHmac('sha256', PAYMENT_SECRET)
    .update(`${intentId}|${orderId}|${Number(amount)}`)
    .digest('hex');
}

export async function handlePaymentsAndLifecycle(req, res, pathname, method, db, readBody, sendJson) {
  // ---------------- 1. PAYMENT INTENT CREATION (IDEMPOTENT) ----------------
  if (pathname === '/api/payments/create-intent' && method === 'POST') {
    const b = await readBody(req);
    const amount = Number(b.amount);
    const orderId = String(b.orderId || '').trim();
    const idempotencyKey = String(b.idempotencyKey || '').trim() || null;
    if (!Number.isFinite(amount) || amount <= 0) {
      return sendJson(res, 400, { error: 'Valid positive payment amount is required.' });
    }

    if (idempotencyKey) {
      const existing = db.prepare('SELECT * FROM payment_intents WHERE idempotency_key = ?').get(idempotencyKey);
      if (existing) {
        return sendJson(res, 200, {
          intent: existing,
          replayed: true,
          mode: PAYMENT_MODE,
          ...(PAYMENT_MODE === 'sandbox'
            ? { sandboxSignature: computePaymentSignature(existing.id, existing.order_id || '', existing.amount) }
            : {}),
        });
      }
    }

    const user = getAuthenticatedUser(db, req);
    const id = `pi_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO payment_intents (id, order_id, user_id, amount, currency, provider, status, idempotency_key, signature_verified, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'INR', ?, 'created', ?, 0, ?, ?)
    `).run(id, orderId || null, user?.id || null, amount, PAYMENT_MODE, idempotencyKey, now, now);

    return sendJson(res, 201, {
      intent: { id, order_id: orderId || null, amount, currency: 'INR', provider: PAYMENT_MODE, status: 'created' },
      mode: PAYMENT_MODE,
      ...(PAYMENT_MODE === 'sandbox'
        ? { sandboxSignature: computePaymentSignature(id, orderId, amount) }
        : {}),
    });
  }

  // ---------------- 2. PAYMENT SIGNATURE VERIFICATION (HMAC-SHA256) ----------------
  if (pathname === '/api/payments/verify' && method === 'POST') {
    const b = await readBody(req);
    const intentId = String(b.intentId || '').trim();
    const orderId = String(b.orderId || '').trim();
    const signature = String(b.signature || '').trim();
    const outcome = String(b.outcome || 'successful').toLowerCase(); // successful | failed | cancelled | pending

    const intent = db.prepare('SELECT * FROM payment_intents WHERE id = ?').get(intentId);
    if (!intent) return sendJson(res, 404, { error: 'Payment intent not found.' });

    // Prevent duplicate payment processing
    if (intent.status === 'successful' && intent.signature_verified === 1) {
      return sendJson(res, 200, { ok: true, alreadyVerified: true, status: intent.status, mode: PAYMENT_MODE });
    }

    const expected = computePaymentSignature(intent.id, orderId || intent.order_id || '', intent.amount);
    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    const validSig = sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);

    if (!validSig) {
      return sendJson(res, 400, { error: 'Invalid payment signature. Verification rejected.' });
    }

    const now = new Date().toISOString();
    const nextStatus = ['successful', 'failed', 'cancelled', 'pending'].includes(outcome) ? outcome : 'failed';
    db.prepare('UPDATE payment_intents SET status = ?, order_id = ?, signature_verified = 1, updated_at = ? WHERE id = ?').run(
      nextStatus,
      orderId || intent.order_id,
      now,
      intent.id
    );

    const targetOrderId = orderId || intent.order_id;
    if (targetOrderId) {
      const orderPaymentStatus =
        nextStatus === 'successful'
          ? PAYMENT_MODE === 'sandbox'
            ? 'Sandbox Verified'
            : 'Successful'
          : nextStatus === 'failed'
          ? 'Failed'
          : nextStatus === 'cancelled'
          ? 'Cancelled'
          : 'Pending';
      db.prepare('UPDATE orders SET payment_status = ?, updated_at = ? WHERE id = ?').run(orderPaymentStatus, now, targetOrderId);
      db.prepare('UPDATE payments_refunds SET status = ?, updated_at = ? WHERE order_id = ?').run(orderPaymentStatus, now, targetOrderId);
    }

    return sendJson(res, 200, { ok: true, verified: true, status: nextStatus, mode: PAYMENT_MODE });
  }

  // ---------------- 3. CUSTOMER ORDER CANCELLATION + STOCK RESTORATION + REFUND ----------------
  const cancelMatch = pathname.match(/^\/api\/customer\/orders\/([^/]+)\/cancel$/);
  if (cancelMatch && method === 'POST') {
    const user = getAuthenticatedUser(db, req);
    if (!user) return sendJson(res, 401, { error: 'Authentication required.' });
    const id = decodeURIComponent(cancelMatch[1]);
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    if (!order) return sendJson(res, 404, { error: 'Order not found.' });
    if (order.customer_id !== user.id) {
      return sendJson(res, 403, { error: 'Forbidden: cannot cancel another customer\'s order.' });
    }
    if (['Delivered', 'Cancelled'].includes(order.fulfilment_status)) {
      return sendJson(res, 400, { error: `Order cannot be cancelled in "${order.fulfilment_status}" state.` });
    }

    const b = await readBody(req);
    const reason = String(b.reason || 'Cancelled by customer').trim();
    const now = new Date().toISOString();

    db.exec('BEGIN');
    try {
      db.prepare("UPDATE orders SET fulfilment_status = 'Cancelled', updated_at = ? WHERE id = ?").run(now, id);
      const items = db.prepare('SELECT product_id, qty FROM order_items WHERE order_id = ?').all(id);
      for (const it of items) {
        if (it.product_id) {
          db.prepare('UPDATE products SET stock_qty = stock_qty + ?, updated_at = ? WHERE id = ?').run(
            Number(it.qty || 0),
            now,
            it.product_id
          );
        }
      }
      db.prepare(
        "UPDATE payments_refunds SET refund_status = 'Requested', refund_reason = ?, refund_amount = ?, updated_at = ? WHERE order_id = ?"
      ).run(reason, Number(order.total || 0), now, id);
      db.prepare(
        'INSERT INTO order_status_history (order_id, status, note, actor, created_at) VALUES (?, ?, ?, ?, ?)'
      ).run(id, 'Cancelled', reason, user.email, now);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    dispatchNotification(db, {
      channel: 'email',
      recipient: user.email,
      eventType: 'ORDER_CANCELLED',
      subject: `BLENDSY Order ${id} Cancelled & Refund Initiated`,
      payload: { orderId: id, reason, refundAmount: order.total },
    });

    return sendJson(res, 200, { ok: true, orderId: id, status: 'Cancelled', refundStatus: 'Requested' });
  }

  // ---------------- 4. SERVER-GENERATED INVOICE (STRICT OWNER OR ADMIN) ----------------
  const invMatch = pathname.match(/^\/api\/customer\/orders\/([^/]+)\/invoice$/);
  if (invMatch && method === 'GET') {
    const user = getAuthenticatedUser(db, req);
    const admin = getAuthenticatedAdmin(db, req);
    if (!user && !admin) return sendJson(res, 401, { error: 'Authentication required.' });

    const id = decodeURIComponent(invMatch[1]);
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    if (!order) return sendJson(res, 404, { error: 'Order not found.' });
    if (!admin && order.customer_id !== user.id) {
      return sendJson(res, 403, { error: 'Forbidden: cannot access another customer\'s invoice.' });
    }
    const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(id);
    return sendJson(res, 200, {
      invoice: {
        invoiceNumber: `INV-${order.id}`,
        issuedAt: order.created_at,
        seller: { name: 'BLENDSY Spice Craft Pvt Ltd', gstin: '29AABCB2026B1Z4', state: 'Karnataka, India' },
        buyer: { name: order.customer_name, email: order.customer_email, phone: order.customer_phone, delivery: JSON.parse(order.delivery_json || '{}') },
        channel: order.channel,
        items,
        subtotal: order.subtotal,
        discount: order.discount,
        gstTax: order.gst_tax,
        deliveryFee: order.delivery_fee,
        total: order.total,
        paymentMethod: order.payment_method,
        paymentStatus: order.payment_status,
      },
    });
  }

  // ---------------- 5. B2B QUOTATION ACCEPT / REJECT & CONVERT TO ORDER ----------------
  const b2bDecMatch = pathname.match(/^\/api\/b2b\/me\/requests\/([^/]+)\/decision$/);
  if (b2bDecMatch && method === 'POST') {
    const user = getAuthenticatedUser(db, req);
    if (!user) return sendJson(res, 401, { error: 'Authentication required.' });
    if (user.role !== 'b2b' || !user.businessId) {
      return sendJson(res, 403, { error: 'Forbidden: B2B business account required.' });
    }

    const id = decodeURIComponent(b2bDecMatch[1]);
    const rfq = db.prepare('SELECT * FROM b2b_requests WHERE id = ?').get(id);
    if (!rfq) return sendJson(res, 404, { error: 'RFQ not found.' });
    if (rfq.business_id !== user.businessId) {
      return sendJson(res, 403, { error: 'Forbidden: cannot act on another business\'s quotation.' });
    }

    const b = await readBody(req);
    const decision = String(b.decision || '').toLowerCase(); // accept | reject | convert
    if (!['accept', 'reject', 'convert'].includes(decision)) {
      return sendJson(res, 400, { error: 'Decision must be accept, reject, or convert.' });
    }

    const now = new Date().toISOString();
    const history = JSON.parse(rfq.negotiation_json || '[]');
    history.push({ actor: user.email, decision, note: String(b.note || ''), at: now });

    if (decision === 'reject') {
      db.prepare(
        "UPDATE b2b_requests SET status = 'Rejected', pipeline_stage = 'Rejected', negotiation_json = ?, updated_at = ? WHERE id = ?"
      ).run(JSON.stringify(history), now, id);
      return sendJson(res, 200, { ok: true, status: 'Rejected' });
    }

    if (decision === 'accept') {
      db.prepare(
        "UPDATE b2b_requests SET status = 'Accepted', pipeline_stage = 'Accepted', negotiation_json = ?, updated_at = ? WHERE id = ?"
      ).run(JSON.stringify(history), now, id);
      return sendJson(res, 200, { ok: true, status: 'Accepted' });
    }

    // decision === 'convert' -> Create real B2B Order in SQLite inside a transaction
    const payload = JSON.parse(rfq.payload_json || '{}');
    const qtyKg = Math.max(1, Number(payload.quantityKg || 25));
    const unitRate = Number(rfq.quoted_rate || 500);
    const subtotal = Number(rfq.quoted_amount || unitRate * qtyKg);
    const gstTax = Math.round((subtotal * Number(rfq.tax_rate || 5)) / 100);
    const total = subtotal + gstTax;
    const orderId = `BL-B2B-${Date.now().toString().slice(-6)}`;

    db.exec('BEGIN');
    try {
      db.prepare(`
        INSERT INTO orders (
          id, channel, customer_id, customer_name, customer_email, customer_phone,
          delivery_json, delivery_option, subtotal, discount, gst_tax, delivery_fee, total,
          coupon_code, payment_method, payment_status, fulfilment_status, tracking_step,
          estimated_delivery, created_at, updated_at
        ) VALUES (?, 'B2B', ?, ?, ?, ?, ?, 'freight', ?, 0, ?, 0, ?, '', 'Invoice / NEFT', 'Pending', 'Order Placed', 0, ?, ?, ?)
      `).run(
        orderId,
        user.id,
        user.business?.company_name || user.name,
        user.email,
        user.phone || '',
        JSON.stringify({ address: rfq.shipping_destination || user.address || 'B2B Warehouse' }),
        subtotal,
        gstTax,
        total,
        new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
        now,
        now
      );

      db.prepare(
        'INSERT INTO order_items (order_id, product_id, name, unit, qty, unit_price, custom_blend_json) VALUES (?, NULL, ?, ?, ?, ?, NULL)'
      ).run(orderId, rfq.title || 'B2B Quoted Lot', `${qtyKg} kg bulk`, 1, subtotal);

      db.prepare(
        "INSERT INTO payments_refunds (id, order_id, customer_name, amount, method, status, created_at, updated_at) VALUES (?, ?, ?, ?, 'Invoice / NEFT', 'Pending', ?, ?)"
      ).run(`PAY-${Date.now().toString().slice(-6)}`, orderId, user.business?.company_name || user.name, total, now, now);

      db.prepare(
        "UPDATE b2b_requests SET status = 'Converted', pipeline_stage = 'Converted to order', negotiation_json = ?, updated_at = ? WHERE id = ?"
      ).run(JSON.stringify(history), now, id);

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    dispatchNotification(db, {
      channel: 'email',
      recipient: user.email,
      eventType: 'B2B_ORDER_CONVERTED',
      subject: `BLENDSY B2B Order ${orderId} Confirmed from RFQ ${id}`,
      payload: { orderId, rfqId: id, total },
    });

    return sendJson(res, 201, { ok: true, orderId, rfqId: id, total, status: 'Converted' });
  }

  return null;
}
