` urh# BLENDSY — TWO-PORTAL ARCHITECTURE, DATABASE SCHEMA & API PLAN (PHASE 1)

**Date:** 2026-11-27  
**Scope:** Architectural blueprint for separating **BLENDSY Customer Portal (`/`)** and **BLENDSY Admin Portal (`/admin/*`)** on the same domain, backed by a real Node.js REST API and persistent relational SQLite database.

---

## 1. Existing Repository & Stack Inspection

- **Frontend**: React `18.3.1`, Vite `6.0.5`, `lucide-react` `0.468.0`, Playwright `1.65.1` (`package.json`, `"type": "module"`).
- **Runtime**: Node.js `v24.20.0` (verified built-in `node:sqlite` `DatabaseSync`, `node:crypto` `scryptSync` + `timingSafeEqual`, `node:http`).
- **Current Routing**: React `page` state in `src/main.jsx` (no URL routing, no `vite.config.js`).
- **Current Data Layer**: 100% client-side `localStorage` across `blendsy-cart`, `blendsy-orders`, `blendsy-users`, `blendsy-inventory`, `blendsy-rfqs`, `blendsy-samples`, `blendsy-private-label`, `blendsy-creators`, `blendsy-community-posts`, `blendsy-b2b-*`, and static `src/data/catalog.js` (where all 14 standard D2C SKUs currently have `price: null`).

---

## 2. Backend & Database Technology Choice

| Layer | Technology | Rationale |
|---|---|---|
| **API Server** | Node.js 24 native ESM HTTP server (`server/index.mjs`) | Zero external npm install risk, fast startup, full control over CORS, `HttpOnly` cookies, multipart/base64 file uploads, JSON validation, and production SPA static serving. |
| **Database** | Built-in `node:sqlite` (`server/data/blendsy.db`) | True ACID relational SQLite database with `PRAGMA foreign_keys = ON`, indexed tables, transactions, and zero native C++ (`node-gyp`) compilation issues on Windows. Schema is standard SQL—cleanly portable to PostgreSQL later. |
| **Auth & Security** | `crypto.scryptSync` (salted) + `crypto.timingSafeEqual` + server-side `admin_sessions` table + `HttpOnly; SameSite=Lax; Path=/` cookie | Never stores plaintext passwords, never trusts `localStorage` or frontend route hiding, enforces server-side RBAC on every `/api/admin/*` route, supports session expiry & logout revocation. |
| **Secrets** | `.env` / environment variables (`BLENDSY_ADMIN_EMAIL`, `BLENDSY_ADMIN_PASSWORD`, `BLENDSY_SESSION_SECRET`, `PORT`) | Credentials and secrets are never exposed in frontend code or `dist/`. |
| **Dev & Prod Serving** | `vite.config.js` proxies `/api/*` and `/uploads/*` to `http://localhost:4000`; in production, `server/index.mjs` serves `dist/` with SPA fallback for `/` and `/admin/*`. | Single domain (`blendsy.com/` and `blendsy.com/admin/*`), direct URLs and page refreshes work seamlessly. |

---

## 3. Two-Portal URL & Layout Separation

### Customer Portal (`/` — Existing Application Preserved)
- Root entry: `src/main.jsx` checks `window.location.pathname.startsWith('/admin')`.
- When pathname is **not** `/admin*`, it mounts the existing `<CustomerApp />` (100% preserving D2C & B2B layouts, styling, animations, Blend Lab, and routes).
- **Zero admin links, zero admin sidebar items, zero admin buttons** exist anywhere in the Customer Portal.
- Customer Portal fetches live **Products & Prices**, **Active Offers**, **Approved Creators**, **Quality COAs**, and syncs **Orders**, **Support Tickets**, **B2B RFQs/Enquiries**, and **Custom Blends** with the backend API so admin changes reflect immediately in the customer app!

### Admin Portal (`/admin/*` — Completely Separate Application)
- Entry point: `src/admin/AdminApp.jsx` + dedicated stylesheet `src/admin/admin.css` (lazy-loaded or cleanly isolated under `.admin-shell`).
- **Routes (URL History API, refresh-safe)**:
  - `/admin` → redirects to `/admin/dashboard` (if authenticated) or `/admin/login` (if unauthenticated)
  - `/admin/login` → Separate Admin Login screen (no public registration)
  - `/admin/dashboard` → Business Command Centre (DB-backed KPIs, charts, alerts, activity)
  - `/admin/products` → Product, Spice Spec, Pricing (D2C + Wholesale + MOQ + Tiers), Images & Publish Control
  - `/admin/orders` → Central D2C & B2B Order Management, 7-stage status updates, cancellations, returns, invoices
  - `/admin/inventory` → Ingredients, Batches/Lots, Receive/Adjust/Wastage, Stock Movement History, Low-Stock Alerts
  - `/admin/customers` → Customer Directory, Profile, Order History, Suspend/Reactivate
  - `/admin/b2b` → B2B Registrations & KYC Approval, RFQs/Quotations, Samples, Private Label, Manufacturing, Export
  - `/admin/creators` → Creator Applications (Approve/Reject), Creator Directory, Blends, Commissions/Payouts
  - `/admin/blends` → Blend Lab Custom Formulations Review, Approval, Batch Assignment & Production Status
  - `/admin/payments` → Transactions, Failed Payments, Refund Approvals, Financial Documents
  - `/admin/shipping` → Courier Assignment, AWB Tracking, Dispatch & Delivery Status History
  - `/admin/quality` → Batch/Lot Registry, Lab Test Parameters, COA Upload & Customer Portal Linking
  - `/admin/community` → Community Post Moderation, Reports, Product Reviews Moderation
  - `/admin/support` → Unified Support Inbox (D2C Help & Support + B2B Tickets + Careers) with Replies & Assignment
  - `/admin/offers` → Discount Codes, Validity, Min Order Value, Usage Limits, Homepage Campaigns
  - `/admin/reports` → Date-Filtered Sales, Revenue, D2C vs B2B, Inventory & CSV Export
  - `/admin/settings` → Admin Profile, Password Update, Role-Based Staff Accounts, Login History & Audit Logs

---

## 4. Relational Database Schema (`server/data/blendsy.db`)

1. **`admin_users`**: `id, name, email (UNIQUE), password_hash, role ('super_admin'|'ops'|'catalog'|'support'), active, last_login_at, created_at`
2. **`admin_sessions`**: `token (PK), admin_id (FK), expires_at, ip, user_agent, created_at`
3. **`admin_audit_logs`**: `id, admin_id (FK), admin_email, action, entity_type, entity_id, details_json, created_at`
4. **`products`**: `id, sku (UNIQUE), name, kind, unit, pack_sizes_json, heat, note, origin, grade, variety, processing_type, mesh_size, moisture_spec, storage_info, image, gallery_json, color, palette, price (REAL NOT NULL > 0 for purchasable), mrp, discount_price, wholesale_price, moq_kg, tier25_price, tier50_price, stock_qty, min_stock_level, purchasable, bestseller, featured, published, created_at, updated_at`
5. **`ingredients`**: `id, name, category, image, supplier, purchase_cost, available_qty, unit, min_stock_level, active, updated_at`
6. **`inventory_batches`**: `id, batch_code (UNIQUE), lot_number, product_id (FK nullable), ingredient_id (FK nullable), supplier, origin, grade, received_date, expiry_date, qty_received, qty_remaining, quality_status, moisture_result, volatile_oil, aflatoxin, micro_status, coa_url, coa_filename, created_at`
7. **`stock_movements`**: `id, ingredient_id, product_id, batch_id, movement_type ('receive'|'adjust'|'order_deduct'|'damage'|'wastage'|'transfer'), qty_delta, note, actor, created_at`
8. **`customers`**: `id, name, email (UNIQUE), phone, address, city, pin, password_hash, status ('active'|'suspended'), created_at`
9. **`orders`**: `id (e.g. BL-XXXXXX), channel ('D2C'|'B2B'), customer_id, customer_name, customer_email, customer_phone, delivery_json, delivery_option, subtotal, discount, gst_tax, delivery_fee, total, coupon_code, payment_method, payment_status ('Pending'|'Successful'|'Failed'|'Refunded'|'Partially Refunded'|'COD'), fulfilment_status, tracking_step (0–6), courier, awb_number, estimated_delivery, internal_notes, created_at, updated_at`
10. **`order_items`**: `id, order_id (FK), product_id, name, unit, qty, unit_price, custom_blend_json`
11. **`order_status_history`**: `id, order_id (FK), status, note, actor, created_at`
12. **`payments_refunds`**: `id, order_id (FK), transaction_ref, amount, method, status, refund_status, refund_reason, refund_amount, created_at, updated_at`
13. **`b2b_businesses`**: `id, company_name, business_type, contact_name, email, phone, gstin, fssai, address, kyc_status ('pending'|'approved'|'rejected'|'info_requested'), kyc_notes, docs_json, account_status, created_at, updated_at`
14. **`b2b_requests`**: `id, request_type ('rfq'|'sample'|'private_label'|'manufacturing'|'export'|'partner'), business_id, title, payload_json, quoted_rate, counter_rate, status, admin_notes, created_at, updated_at`
15. **`creators`**: `id, name, handle, email, avatar, speciality, location, bio, social_links, commission_rate, approval_status ('pending'|'approved'|'rejected'), rejection_reason, total_earnings, created_at`
16. **`custom_blends`**: `id, blend_name, owner_type ('customer'|'creator'|'b2b'), owner_name, owner_id, package_name, total_grams, price, composition_json, approval_status ('submitted'|'approved'|'rejected'|'in_production'), production_status, batch_id, order_id, admin_notes, created_at`
17. **`community_posts`**: `id, author_name, author_handle, category, caption, image, likes, reported, status ('published'|'hidden'|'removed'), created_at`
18. **`product_reviews`**: `id, product_id (FK), customer_name, rating, comment, verified_purchase, status ('pending'|'approved'|'rejected'), admin_reply, created_at`
19. **`offers`**: `id, code (UNIQUE), title, discount_type ('percent'|'fixed'), discount_value, min_order_value, max_uses, used_count, starts_at, ends_at, active, created_at`
20. **`support_tickets`**: `id, source ('D2C'|'B2B'|'Careers'), name, email, category, priority, subject, reference_id, message, assigned_admin, status ('New'|'Open'|'In progress'|'Waiting for customer'|'Resolved'|'Closed'), replies_json, internal_notes, created_at, updated_at`

---

## 5. REST API Plan

### Public / Customer Portal API (`/api/*`)
- `GET /api/health` — Server & DB health check
- `GET /api/catalog` — Live published products (with validated D2C & wholesale prices), active offers, approved creators, and published quality COAs
- `POST /api/coupons/validate` — Server-side coupon validation (`code`, `subtotal`)
- `POST /api/orders` — Server-validated order creation (rejects any standard SKU with missing/invalid price `<= 0` or insufficient stock; deducts stock & logs movement!)
- `GET /api/orders?email=&channel=` — Fetch customer/B2B orders with live admin-updated status, courier, and AWB tracking
- `POST /api/b2b/requests` — Submit RFQ, Sample, Private Label, Manufacturing, Export, or Partner request directly to DB
- `GET /api/b2b/requests` — Fetch live B2B request statuses & admin quotations
- `POST /api/creators/apply` — Submit Creator application to DB
- `POST /api/blends` — Save custom Blend Lab formulation to DB
- `POST /api/support/tickets` — Submit D2C Help & Support, B2B Support Centre, or Careers enquiry to DB (fixes the audit's broken Help & Support form!)
- `GET /api/support/tickets?email=` — View ticket status & admin replies

### Protected Admin API (`/api/admin/*` — Requires Valid `HttpOnly` Admin Session Cookie)
- `POST /api/admin/auth/login` · `POST /api/admin/auth/logout` · `GET /api/admin/auth/me` · `POST /api/admin/auth/change-password`
- `GET /api/admin/dashboard?range=&channel=` — Live DB-aggregated KPIs, alerts, revenue series, D2C vs B2B split, top products, recent orders/enquiries/audit logs
- `GET/POST /api/admin/products` · `PATCH/DELETE /api/admin/products/:id` · `POST /api/admin/upload` (images & COA PDFs)
- `GET /api/admin/orders` · `PATCH /api/admin/orders/:id` (status, courier, AWB, internal notes, cancel, return, refund)
- `GET/POST /api/admin/ingredients` · `PATCH/DELETE /api/admin/ingredients/:id` · `POST /api/admin/inventory/movements` · `GET /api/admin/inventory/movements`
- `GET/POST /api/admin/batches` · `PATCH /api/admin/batches/:id` (Quality & COA management)
- `GET /api/admin/customers` · `PATCH /api/admin/customers/:id` (status active/suspended, permitted profile updates)
- `GET/POST /api/admin/b2b/businesses` · `PATCH /api/admin/b2b/businesses/:id` (KYC approve/reject)
- `GET /api/admin/b2b/requests` · `PATCH /api/admin/b2b/requests/:id` (send quote, update status)
- `GET /api/admin/creators` · `PATCH /api/admin/creators/:id` (approve/reject/commission)
- `GET /api/admin/blends` · `PATCH /api/admin/blends/:id` (approve/reject/production status/batch link)
- `GET /api/admin/payments` · `PATCH /api/admin/payments/:id` (refund approval/status)
- `GET /api/admin/community` · `PATCH /api/admin/community/:id` · `GET /api/admin/reviews` · `PATCH /api/admin/reviews/:id`
- `GET /api/admin/support` · `PATCH /api/admin/support/:id` (reply, assign, priority, status, internal notes)
- `GET/POST /api/admin/offers` · `PATCH/DELETE /api/admin/offers/:id`
- `GET /api/admin/reports?range=&type=` · `GET /api/admin/reports/export.csv`
- `GET/POST /api/admin/users` · `PATCH /api/admin/users/:id` · `GET /api/admin/audit-logs`

---

## 6. Phased Execution Plan

- **Phase 1 (Complete)**: Project inspection, architecture, SQLite schema, and REST API plan (`BLENDSY_TWO_PORTAL_ARCHITECTURE.md`).
- **Phase 2**: Backend foundation (`server/db.mjs`, `server/auth.mjs`, `server/index.mjs`, `vite.config.js`, seeded initial 14 priced products + ingredients + batches + offers + default super-admin from env vars).
- **Phase 3**: Separate URL routing (`/` vs `/admin/*`), secure Admin Login screen, Admin Layout Shell, and server-side RBAC protection.
- **Phase 4**: Admin Dashboard + Product & Catalogue Management + Order Management + Inventory & Ingredients + Shipping & Payments.
- **Phase 5**: Connect Customer Portal to live API (live DB product prices, server-validated checkout blocking invalid/missing prices, live order tracking sync, real `Help & support` ticket submission).
- **Phase 6**: Customers, B2B KYC & RFQs, Creators, Custom Blends, Quality & COAs, Community & Reviews, Support Inbox, Offers, Reports (with CSV export), and Admin Users & Audit Logs.
- **Phase 7**: End-to-end functional, security (unauthorized `/admin` & `/api/admin/*` rejection), live Admin→Customer reflection, and desktop/mobile responsive verification.
