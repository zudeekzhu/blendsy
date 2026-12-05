# BLENDSY — COMPLETE PAGE-BY-PAGE UI/UX, FUNCTIONALITY & SYSTEM AUDIT

**Audit Date:** 2026-11-27  
**Auditor Role:** Senior UI/UX Designer, Product Manager, Full-Stack Developer & QA Engineer  
**Audit Mode:** Strictly read-only inspection + live headless Chromium Playwright testing against the production build (`vite preview --port 4173`). Zero source files, styles, routes, or components were modified during this audit.

---

## 1. Executive Summary

Blendsy is a rich, well-branded **frontend React + Vite prototype** combining a D2C spice storefront, a standalone 3-session interactive 3D Blend Lab (`public/blend-lab.html`), a Creator Marketplace, a Digital Spice Pantry, a Community/Blendio discovery hub, and a 16-route B2B Wholesale & Procurement Workspace.

**Verified Strengths:**
- **Zero horizontal overflow** across all 8 tested viewports (`320px`, `375px`, `390px`, `430px`, `768px`, `1024px`, `1280px`, `1440px`).
- **Zero broken images**, **zero duplicate DOM IDs**, and **zero JavaScript `pageerror` exceptions** on audited routes.
- Strong visual identity (warm cream/marble aesthetic, terracotta/cocoa palette, Fraunces + DM Sans typography, animated hero bars, animated `.mp4` navigation icons, and a cohesive mobile app shell with bottom tabs, contextual stack back navigation, top tabs, and swipe-to-dismiss bottom sheets).
- Core interactive frontend workflows (Explore, Product Details, Cart, Checkout/Sandbox Payment retry, 3-session Blend Lab, Pantry, Community, Creators, and all 16 B2B routes) operate cleanly in local browser state.

**Critical Blockers Preventing Production Launch:**
1. **No Backend Server, Database, or Real Payment Gateway**: Auth (`simpleHash` in `localStorage`), Payments (sandbox simulation), Order Tracking, ERP Inventory, Creator Approvals, B2B KYC, Quotes, and Support Tickets all run strictly in browser `localStorage`.
2. **Unpriced Standard D2C SKUs (`price: null`)**: All 14 standard purchasable SKUs in `src/data/catalog.js` have `price: null` (`"Price on request"`), resulting in `₹0` / pending-quote checkout totals for standard catalog purchases.
3. **State-Only Routing (No URL History)**: Navigation relies solely on React `page` state in `src/main.jsx` (`window.history` / `react-router` is not used), breaking browser Back/Forward, shareable deep links, and page reload persistence.
4. **Unwired `Help & support` Form**: Inputs on `Help & support` (`src/main.jsx:1332–1356`) are uncontrolled with no validation or persistence—clicking `Send message` only displays a toast.

---

## 2. Phase 1 — Master Page & Component Inventory

### A. Entry, Auth & Account Pages
| # | Page / Modal | Route Key / Trigger | Source File | Connected? |
|---|---|---|---|---|
| 1 | Welcome / Landing | `Welcome` | `src/main.jsx` | Yes |
| 2 | Authentication (Sign In / Register / Forgot / Reset) | `authMode = true` | `src/components/AuthAndOnboarding.jsx` | Yes |
| 3 | Experience Switcher Modal (D2C / B2B) | `showExpModal = true` | `src/components/AuthAndOnboarding.jsx` | Yes |
| 4 | Notifications Popover Drawer | `showNotifDrawer = true` | `src/main.jsx` | Yes |
| 5 | Profile (D2C Account) | `Profile` | `src/components/D2CPages.jsx` | Yes |
| 6 | My Card & Saved Payments | `Payment` | `src/components/MyCardPage.jsx` | Yes |

### B. D2C Customer Pages (18 Routes)
| # | Page | Route Key | Source File | Connected? |
|---|---|---|---|---|
| 7 | Homepage | `Home` | `src/components/HomeShowcase.jsx` | Yes |
| 8 | Explore / Product Listing | `Explore` | `src/components/D2CPages.jsx` | Yes |
| 9 | Product Details | `Product details` | `src/components/D2CPages.jsx` | Yes |
| 10 | Blend Lab (3-Session 3D Studio) | `Blend Lab` | `public/blend-lab.html` (iframe in `src/main.jsx`) | Yes |
| 11 | Blendio (Video Reels & Stories) | `Blendio` | `src/components/D2CPages.jsx` | Yes |
| 12 | Blend Creators Marketplace | `Blend Creators` | `src/components/CreatorPages.jsx` | Yes |
| 13 | Creator Profile | `Creator profile` | `src/components/CreatorPages.jsx` | Yes |
| 14 | Creator Registration | `Creator registration` | `src/components/CreatorPages.jsx` | Yes |
| 15 | Creator Dashboard | `Creator dashboard` | `src/components/CreatorPages.jsx` | Yes |
| 16 | My Blend (Saved Custom Blends) | `My Blend` | `src/components/D2CPages.jsx` | Yes |
| 17 | My Pantry (Digital Spice Cabinet) | `My Pantry` | `src/components/MyPantryPage.jsx` | Yes |
| 18 | My Wishlist | `My Wishlist` | `src/components/WishlistPage.jsx` | Yes |
| 19 | Recipes Listing | `Recipes` | `src/components/D2CPages.jsx` | Yes |
| 20 | Recipe Details | `Recipe details` | `src/components/D2CPages.jsx` | Yes |
| 21 | Community Table | `Community` | `src/components/CommunityPage.jsx` | Yes |
| 22 | Shopping Cart | `Cart` | `src/components/CartCheckoutAndOrders.jsx` | Yes |
| 23 | 5-Step Checkout & Payment Prototype | `Checkout` | `src/components/CartCheckoutAndOrders.jsx` | Yes |
| 24 | My Orders (7 Tabs + 7-Stage Tracker) | `My Orders` | `src/components/CartCheckoutAndOrders.jsx` | Yes |

### C. B2B Business Workspace Pages (16 Routes across 4 Sidebar Groups)
| # | Group | Page | Route Key | Source File | Connected? |
|---|---|---|---|---|---|
| 25 | BUSINESS | Business Overview & Dashboard | `Business overview` | `src/components/B2BPages.jsx` | Yes |
| 26 | BUSINESS | Business Profile & KYC | `Business profile` | `src/components/B2BPages.jsx` | Yes |
| 27 | BUSINESS | Business Partner Network | `Business Partner Network` | `src/components/B2BNewPages.jsx` | Yes |
| 28 | PRODUCTS & CUSTOMIZATION | Wholesale Catalogue & Spec Centre | `Wholesale catalogue` | `src/components/B2BPages.jsx` | Yes |
| 29 | PRODUCTS & CUSTOMIZATION | Blend Lab (B2B Blend Studio) | `Blend Lab` | `public/blend-lab.html` + `src/main.jsx` | Yes |
| 30 | PRODUCTS & CUSTOMIZATION | Formulations Management | `Formulations` | `src/components/B2BPages.jsx` | Yes |
| 31 | PRODUCTS & CUSTOMIZATION | Private Label Studio | `Private label` | `src/components/B2BPages.jsx` | Yes |
| 32 | PRODUCTS & CUSTOMIZATION | Custom Manufacturing Requests | `Custom Manufacturing Requests` | `src/components/B2BNewPages.jsx` | Yes |
| 33 | PRODUCTS & CUSTOMIZATION | Quality & Traceability | `Quality & Traceability` | `src/components/B2BNewPages.jsx` | Yes |
| 34 | PROCUREMENT | Bulk Orders & Smart Procurement | `Bulk orders` | `src/components/B2BPages.jsx` | Yes |
| 35 | PROCUREMENT | Request a Quote & Negotiation | `Request a quote` | `src/components/B2BPages.jsx` | Yes |
| 36 | PROCUREMENT | Samples & Evaluation | `Samples` | `src/components/B2BPages.jsx` | Yes |
| 37 | PROCUREMENT | Orders & Invoices | `Orders & invoices` | `src/components/B2BPages.jsx` | Yes |
| 38 | PROCUREMENT | Inventory & Warehouse | `Inventory` | `src/components/B2BPages.jsx` | Yes |
| 39 | BUSINESS GROWTH | Distributor & Export Partnerships | `Distributor & Export Partnerships` | `src/components/B2BNewPages.jsx` | Yes |
| 40 | BUSINESS GROWTH | Business Support Centre | `Business Support Centre` | `src/components/B2BNewPages.jsx` | Yes |

### D. Company, Legal & Support Pages (8 Routes)
| # | Page | Route Key | Source File | Connected? |
|---|---|---|---|---|
| 41 | Careers | `Careers` | `src/components/CareersAndInfoPages.jsx` | Yes (Footer) |
| 42 | About Us | `About Us` | `src/components/CareersAndInfoPages.jsx` | Yes (Footer) |
| 43 | FAQs | `FAQs` | `src/components/CareersAndInfoPages.jsx` | Yes (Footer) |
| 44 | Shipping | `Shipping` | `src/components/CareersAndInfoPages.jsx` | Yes (Footer) |
| 45 | Returns | `Returns` | `src/components/CareersAndInfoPages.jsx` | Yes (Footer) |
| 46 | Privacy Policy | `Privacy Policy` | `src/components/CareersAndInfoPages.jsx` | Yes (Footer) |
| 47 | Terms & Conditions | `Terms & Conditions` | `src/components/CareersAndInfoPages.jsx` | Yes (Footer) |
| 48 | Help & Support | `Help & support` | `src/main.jsx` (inline) | Yes (Sidebar & Footer) |

### E. Shared Components, Drawers & Bottom Sheets
- `src/components/SharedUI.jsx`: `Logo`, `AnimatedIcon`, `PageIntro`, `ProductArt`, `ProductGrid`, `ProductShelf`, `Empty`, `Field`, `Metric`, `MobileTopTabs`, `MobileBottomSheet`.
- `src/main.jsx`: Desktop collapsible `.sidebar` / mobile slide-in drawer, compact `.topbar` with contextual `.mobile-back-btn`, `.mobile-bottom-nav` (D2C & B2B 5-tab bars), `.b2b-mobile-tabs-wrap`, `.site-footer`, `.toast`.

### F. Unconnected / Orphaned Code Discovered
- **`src/components/BlendLabFlow.jsx`** (`20.7 KB`): Exists in codebase, never imported or rendered anywhere (superseded by the restored 3-session `public/blend-lab.html`).

### G. Missing Pages Required for Production Completeness
1. **Admin Portal** (separate role-gated app/route for SKU pricing, order fulfilment, KYC/creator approvals, RFQ quoting, COA uploads, and support tickets).
2. **Dedicated B2B Registration / KYC Onboarding Flow** (distinct from consumer signup).
3. **Dedicated Global Search Results Page** (topbar search icon currently redirects to `Explore` or `Wholesale catalogue`).
4. **Order Confirmation / Receipt Permalink Page** (currently transient Step 5 inside Checkout).
5. **404 / Fallback Route Page** (needed once URL routing is introduced).

---

## 3. Master Issue Register

| Page | Issue | Category | Severity | Evidence | Recommended Fix |
|---|---|---|---|---|---|
| Auth (`AuthScreen`) | Local-only `localStorage` auth using non-cryptographic `simpleHash`; no JWT/session, email verification, or real password reset | Security / Backend | **Critical** | `src/components/AuthAndOnboarding.jsx:5–113` | Replace with backend Auth (Firebase Auth / Auth0 / Supabase / Node+bcrypt+JWT) and real email OTP/reset links. |
| Checkout & Payment | Payment is a frontend sandbox simulation; no Razorpay/Stripe SDK, server order creation, or webhook signature verification | Payment / Backend | **Critical** | `src/components/CartCheckoutAndOrders.jsx:139–181` | Implement server `/api/payments/create-order` & `/api/payments/verify` with Razorpay/Stripe and idempotency keys. |
| Explore / Catalog / Cart | All 14 standard D2C SKUs have `price: null` (`"Price on request"`), yielding `₹0` checkout totals for standard catalog items | Commerce / Data | **Critical** | `src/data/catalog.js:23–249` | Populate confirmed SKU MRP/selling prices from backend catalog DB before launch. |
| Global Navigation (`main.jsx`) | React state-only routing (`page` state); browser Back/Forward, deep links, and page refreshes reset to `Home`/`Business overview` | Architecture / UX | **High** | `src/main.jsx:107–109, 220–248` | Adopt `react-router-dom` with semantic URLs (`/explore`, `/product/:id`, `/b2b/inventory`, etc.). |
| Help & Support (`main.jsx`) | Form inputs (`Your email`, `Topic`, `Message`) are uncontrolled with no validation, state, or persistence; `Send message` only shows a toast | Broken Interaction | **High** | `src/main.jsx:1332–1356` | Bind controlled state, add validation, persist tickets, or route to a unified support backend endpoint. |
| Codebase (`BlendLabFlow.jsx`) | Orphaned `20.7 KB` component (`src/components/BlendLabFlow.jsx`) unused in navigation | Maintainability | **High** | `src/components/BlendLabFlow.jsx` (0 imports) | Archive or delete unused `BlendLabFlow.jsx` to avoid developer confusion. |
| Product Details | No verified customer reviews, star ratings, or review submission form; only static product description | Missing Feature | **Medium** | `src/components/D2CPages.jsx:162–315` | Add verified-buyer ratings & review list/submission backed by orders API. |
| Global Mobile (`320–430px`) | 38–39 secondary buttons/links (`.save-btn` 28px, `.text-link` 29px, `Get support` 20px) are below 44px touch-target guidelines | Accessibility / Mobile | **Medium** | Live Playwright audit (`smallTouchCount: 38–39`) | Increase hit-area padding (`min-height: 36–44px`) on `.save-btn` and `.text-link` on touch viewports. |
| Blend Lab (`blend-lab.html`) | Loads `three.min.js` from external `cdnjs.cloudflare.com`; offline/restricted networks fall back to 2D placeholder | Reliability | **Medium** | `public/blend-lab.html` CDN `<script>` | Bundle `three.min.js` locally in `public/vendor/three.min.js`. |
| Homepage / All Pages | Google Fonts (`Fraunces`, `DM Sans`) load externally; offline environments fall back to system fonts | Performance / Assets | **Low** | `index.html` / offline test logs (`ERR_NAME_NOT_RESOLVED`) | Self-host WOFF2 font files via `@fontsource` or `public/fonts/`. |
| Public Assets (`public/`) | Typo filenames (`belndsy jar.jpeg`, `buisness partner network.mp4`, `quality and tracability.mp4`, `blensy video.mp4`) and unused superseded media (`blendsy-hero.mp4`, `chilli raw picture.webp`) remain in `public/` | Asset Hygiene / Bundle | **Low** | `public/` directory listing | Clean up unused legacy media and normalize filenames (updating references together). |
| B2B Orders / Quotes / Quality | PDF downloads (`Invoice`, `Download Quote`, `Download COA Summary`) currently export `.txt` summaries or toast stubs rather than formatted GST PDFs | Missing Feature | **Medium** | `B2BPages.jsx`, `B2BNewPages.jsx` | Generate real GST-compliant PDF documents via backend PDF service. |

---

## 4. Phase 2 — Page-by-Page Audit Report

### 1. Welcome & Auth (`Welcome`, `AuthScreen`, `ExperienceSwitcherModal`)
1. **Current functionality**: Branded entry screen (`Shop for yourself` / `Blendsy for business`), local Sign In / Create Account / Forgot / Reset tabs, password visibility toggle, guest continue, experience switcher modal.
2. **Missing functionality**: Real OAuth/SSO, email verification, server-issued JWT sessions, B2B-specific registration with GSTIN.
3. **Broken interactions**: None in local demo mode (note: in automated test `J1`, `ExperienceSwitcherModal` button timing/flow should be verified with explicit `data-testid`s).
4. **UI/UX problems**: Clear `"Demo Local Auth"` badge is honest; password reset skips real email verification.
5. **Mobile-specific issues**: Clean vertical stacking; no overflow at `320–430px`.
6. **Recommended improvements**: Add explicit B2B signup path, inline password strength meter, and real auth provider.
7. **Dependencies & API requirements**: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `GET /api/auth/me`.

### 2. Homepage (`HomeShowcase.jsx`)
1. **Current functionality**: 4-slide animated `Flavour in Motion` hero bar (`1140×386` `.mp4` videos, auto-slide, swipe, arrows, dots, double-tap pause), `Shop by Category` (`3×2` mobile / `6×1` desktop), `Bestsellers` horizontal shelf, animated `create your blend.mp4` banner, `Created for Every Kind of Kitchen` (`2×2` mobile / `4×1` desktop), `Happy Creators` banner, `blensy video.mp4` product reveal hero, `Blendsy Stories & Blendio` carousel, animated `not just your spice box.mp4` banner, `Recipes` carousel, `Customer Experiences`, `Final CTA`, 6-column footer.
2. **Missing functionality**: Live personalised recommendations, verified customer testimonials feed (`Customer Experiences` is currently a placeholder).
3. **Broken interactions**: None verified.
4. **UI/UX problems**: Simultaneous autoplay of 20+ `.mp4` icons + 6 large `.mp4` banners/hero videos increases initial bandwidth and mobile battery usage.
5. **Mobile-specific issues**: Zero overflow (`320–430px`); `.save-btn` (`28px`) and `.text-link` (`29px`) touch targets are slightly below `44px`.
6. **Recommended improvements**: Use `IntersectionObserver` to play below-the-fold hero/banner videos when near viewport; populate verified reviews once backend is live.
7. **Dependencies & API requirements**: `GET /api/home/featured`, `GET /api/products?bestseller=true`, `GET /api/reviews?featured=true`.

### 3. Explore & Product Listing (`ExplorePage` in `D2CPages.jsx`)
1. **Current functionality**: Live search, single-row category chips, desktop Heat/Sort selects, mobile `Filter & Sort` swipe-to-dismiss bottom sheet, 2-column compact mobile product grid, wishlist save toggle, Add to Cart, separate Editorial Spice Stories grid.
2. **Missing functionality**: Pagination / infinite scroll (loads all 14 SKUs at once), price-range filter (blocked by `price: null`), star ratings on cards.
3. **Broken interactions**: None verified (`J2` passed).
4. **UI/UX problems**: `"Price on request"` on every standard product weakens D2C conversion readiness.
5. **Mobile-specific issues**: Clean 2-column grid at `320–430px`, zero overflow; heart save button `28px`.
6. **Recommended improvements**: Add real SKU pricing, ratings, and server-side search/filter pagination.
7. **Dependencies & API requirements**: `GET /api/products?q=&category=&heat=&sort=&page=`.

### 4. Product Details (`ProductDetailsPage` in `D2CPages.jsx`)
1. **Current functionality**: Product gallery (`220px` `object-fit: cover` on mobile), pack-size selector, quantity stepper + sticky bottom mobile Add-to-Cart bar, Save to Pantry, Customise in Blend Lab CTA, contextual topbar Back button.
2. **Missing functionality**: Multiple gallery images/zoom, nutrition/ingredient breakdown table, customer reviews & ratings, stock count indicator, related products.
3. **Broken interactions**: None verified (`J2/J3` passed).
4. **UI/UX problems**: Duplicate Add-to-Cart button appears both inline in `.detail-actions` and in the sticky bottom bar on mobile.
5. **Mobile-specific issues**: Zero overflow; sticky bottom bar cleanly replaces bottom tab bar.
6. **Recommended improvements**: Hide inline Add-to-Cart on mobile when sticky bar is shown; add reviews & related spices.
7. **Dependencies & API requirements**: `GET /api/products/:id`, `GET /api/products/:id/reviews`, `POST /api/products/:id/reviews`.

### 5. Blend Lab (`public/blend-lab.html`)
1. **Current functionality**: Original 3-session interactive studio inside iframe — Session 1 (3 packages with photos/prices + ingredient search/categories/library), Session 2 (3D Three.js glass jar + pour/blend animation + `Skip Animation` + offline fallback), Session 3 (donut chart, gram/percentage controls, total weight & bulk volume matrix, Blend Guide, label designer, `Order Now →` postMessage to Checkout).
2. **Missing functionality**: Server-side saved custom blend persistence across devices, real-time ingredient stock availability, local bundled `three.min.js`.
3. **Broken interactions**: None in `tests/blendsy-e2e.spec.js` Test 1 (`PASS`).
4. **UI/UX problems**: Iframe isolation causes nested scrolling on some short mobile screens; external CDN dependency for Three.js.
5. **Mobile-specific issues**: Compact package cards and 2-column ingredient grid work cleanly with zero page overflow.
6. **Recommended improvements**: Bundle `three.min.js` locally; sync `postMessage` height dynamically to minimize nested iframe scroll.
7. **Dependencies & API requirements**: `GET /api/ingredients`, `POST /api/blends`, `POST /api/cart/custom-blend`.

### 6. Cart, Checkout & Payment (`CartAndCheckout` in `CartCheckoutAndOrders.jsx`)
1. **Current functionality**: Cart item list, qty steppers, Remove, Save for later, Move to Wishlist, coupon (`BLENDSY10`), GST (`5%`) & shipping (`₹49` / free `≥ ₹499` / express `₹99`), 5-step Checkout (Address validation → Delivery → Order Summary → Payment → Outcome), payment failure/cancellation/retry simulation, sticky mobile Cart CTA bar.
2. **Missing functionality**: Real payment gateway (Razorpay/Stripe/UPI intent), saved multiple delivery addresses, real-time PIN serviceability & courier ETA, server-side coupon validation.
3. **Broken interactions**: None in E2E (`tests/blendsy-e2e.spec.js` Test 1 passed).
4. **UI/UX problems**: Standard unpriced catalog items display `"Price pending confirmation"` and contribute `₹0` to payable total.
5. **Mobile-specific issues**: Compact cart cards & single-row checkout step pills work cleanly; zero overflow.
6. **Recommended improvements**: Integrate real payment gateway & server-side pricing validation; add address book selector.
7. **Dependencies & API requirements**: `POST /api/cart/validate`, `POST /api/coupons/apply`, `POST /api/orders`, `POST /api/payments/create-order`, `POST /api/payments/verify`.

### 7. My Orders (`OrdersPage` in `CartCheckoutAndOrders.jsx`)
1. **Current functionality**: 7 status tabs, 7-stage visual tracking bar, Cancel order with reason, Return request with reason, Buy Again reorder, Invoice action.
2. **Missing functionality**: Live courier AWB tracking (Shiprocket/Delhivery), real refund processing, downloadable GST PDF invoice.
3. **Broken interactions**: None verified.
4. **UI/UX problems**: Order status progression is simulated locally.
5. **Mobile-specific issues**: Clean stacking; zero overflow.
6. **Recommended improvements**: Connect courier webhook updates and server-generated PDF invoices.
7. **Dependencies & API requirements**: `GET /api/orders`, `POST /api/orders/:id/cancel`, `POST /api/orders/:id/return`, `GET /api/orders/:id/invoice.pdf`.

### 8. My Pantry (`MyPantryPage.jsx`)
1. **Current functionality**: Digital spice cabinet with expiry/low-stock summary metrics, search/category filters, Add ingredient form, qty adjustments, Mark Finished, Restock to Cart, Pantry-to-Blend-Studio shortcut, suggested recipes, mobile top tabs (`Ingredients | Saved Blends | Orders | Wishlist`).
2. **Missing functionality**: Auto-syncing delivered orders into Pantry, push/email expiry reminders, barcode/QR jar scan.
3. **Broken interactions**: None (`J8` passed: `4 → 5` items).
4. **UI/UX problems**: Starter sample pantry items are pre-seeded for demo clarity.
5. **Mobile-specific issues**: Compact 2×2 summary metrics & clean top tabs; zero overflow.
6. **Recommended improvements**: Auto-add delivered order items to Pantry; add expiry notification opt-in.
7. **Dependencies & API requirements**: `GET/POST/PATCH/DELETE /api/pantry`, `POST /api/notifications/expiry-alerts`.

### 9. My Blend, My Wishlist, My Card (`D2CPages.jsx`, `WishlistPage.jsx`, `MyCardPage.jsx`)
1. **Current functionality**: Manage saved custom blends (duplicate/delete/reorder), Wishlist filtering/sorting/move-to-cart, masked card/UPI demo references (safely never storing raw PAN/CVV).
2. **Missing functionality**: Cloud sync across devices, real gateway tokenized cards, back-in-stock email alerts.
3. **Broken interactions**: None verified.
4. **UI/UX problems**: Consistent with Blendsy design system.
5. **Mobile-specific issues**: Clean 2-column Wishlist grid; zero overflow.
6. **Recommended improvements**: Connect to user account API & payment tokenization vault.
7. **Dependencies & API requirements**: `/api/blends`, `/api/wishlist`, `/api/payment-methods` (gateway tokens only).

### 10. Blendio, Recipes, Community & Blend Creators (`D2CPages.jsx`, `CommunityPage.jsx`, `CreatorPages.jsx`)
1. **Current functionality**: Blendio vertical video/story discovery with likes/saves/comments; Recipes list & detail view with product links; Community post creation/like/comment/follow + mobile top tabs (`Feed | Creators | Blendio`); Blend Creators marketplace (`Happy Creators` banner, creator profiles, registration form, creator dashboard).
2. **Missing functionality**: Real media upload storage (CDN/S3), moderation queue, creator payout/commission ledger, verified buyer badges on community posts.
3. **Broken interactions**: None (`J10` Community post & `J11` Creator registration passed).
4. **UI/UX problems**: Demo creators and community posts are clearly labelled as demo content.
5. **Mobile-specific issues**: Compact cards and horizontal tabs; zero overflow.
6. **Recommended improvements**: Add creator earnings/payout backend and image compression on upload.
7. **Dependencies & API requirements**: `/api/reels`, `/api/recipes`, `/api/community/posts`, `/api/creators`, `/api/uploads/media`.

### 11. B2B Business Workspace — Existing 11 Pages (`B2BPages.jsx`, `main.jsx`)
- **Business Overview**: Integrated KPIs (purchases, orders, quotations, pending payments), activity strip, procurement shortcuts, wholesale essentials. *Needs:* Live ERP/ledger analytics API.
- **Wholesale Catalogue**: Search, category filter, Product Specification Centre bottom sheet (origin, grade, mesh, moisture, shelf life, certifications), Smart Bulk Pricing tier calculator (`8%` at 25+ kg, `15%` at 50+ kg). *Needs:* Live wholesale rate card API.
- **Bulk Orders**: Multi-SKU MOQ validation, tier discounts, Save Draft, Recurring Supply & Auto-Reorder schedules (`Weekly/Bi-Weekly/Monthly`). *Needs:* Cron/backend auto-order scheduler.
- **Blend Lab (B2B)**: Commercial Blend Studio header + shortcuts to Formulations & Contract Manufacturing. *Needs:* Commercial batch costing API.
- **Formulations**: Ingredient ratio breakdown, stage cycling (`Draft → Approved → In Production`), version duplication, repeat order. *Needs:* Versioned recipe IP database.
- **Request a Quote**: RFQ form, quotation history, counteroffer rate submission, Accept & Checkout, downloadable quote summary. *Needs:* Sales rep negotiation workflow & PDF generator.
- **Samples**: Sample request form, 4-stage tracker (`Pending → Approved → Dispatched → Delivered`), per-sample aroma/colour/grind feedback. *Needs:* Lab dispatch & courier API.
- **Private Label**: Live pack preview, logo/artwork upload, finish (`Matte Kraft / Gloss Foil / Embossed Gold`), accent colour swatches, Tin Canister option, enquiry log. *Needs:* Print-ready dieline & S3 artwork storage.
- **Orders & Invoices**: Total billed / Paid / Outstanding Balance KPIs, Paid/Pending filter, delivery status, Reorder, Invoice download. *Needs:* GST e-Invoicing & Tally/Zoho Books sync.
- **Inventory**: Warehouse selector, search/category filter, local stock input (`96px` wide, unclipped), batch & expiry metadata, low-stock alerts, stock adjustment log. *Needs:* Live ERP/WMS sync.
- **Business Profile**: Verification status banner, company details, GSTIN, Company Documents upload (GST/FSSAI/Incorporation), Procurement Team manager. *Needs:* Backend KYC verification & RBAC.

### 12. B2B Business Workspace — 5 New Pages (`B2BNewPages.jsx`)
- **Business Partner Network**: Verified origin farm/packaging/logistics directory, search/category filters, partner introduction bottom sheet & request log. *Needs:* Partner CRM routing API.
- **Custom Manufacturing Requests**: Contract/toll manufacturing brief form (50 kg MOQ validation, grind mesh, roast profile, industrial packaging, compliance), pipeline tracker. *Needs:* Production scheduling & NDA e-sign API.
- **Quality & Traceability**: Lot ID lookup (`BL-LOT-2611-*`), NABL lab COA parameters (moisture, volatile oil, aflatoxin, micro status), downloadable COA summary. *Needs:* Live LIMS/NABL lab feed & PDF COA storage.
- **Distributor & Export Partnerships**: Export docs & Incoterms overview, validated trade partnership application & enquiry tracker. *Needs:* International trade CRM workflow.
- **Business Support Centre**: B2B SLA ticket desk (category, priority, reference, details), ticket history with Resolve action, self-service links. *Needs:* Helpdesk API (Freshdesk/Zendesk/custom ticketing).

### 13. Company, Legal & Support Pages (`CareersAndInfoPages.jsx`, `main.jsx`)
- **Careers**: Mission/culture cards + validated General Application form (saved locally). *Needs:* ATS/HR backend.
- **About Us, FAQs, Shipping, Returns, Privacy Policy, Terms & Conditions**: Static informational pages accessible via footer. *Needs:* Final legal counsel review before launch.
- **Help & Support (`main.jsx:1332–1356`)**: **Broken/dummy form** — inputs are uncontrolled and unvalidated; `Send message` only fires a toast without saving or validating input.

---

## 5. Phase 2 — Responsive Audit Results (`320px–1440px`)

Verified live via headless Chromium Playwright against `vite preview`:

| Viewport | `scrollWidth / innerWidth` | Horizontal Overflow | Broken Images | Duplicate IDs | Touch Targets `< 32px` | Notes |
|---|---|---|---|---|---|---|
| `320px` | `320 / 320` | **No** | `0` | `0` | `38` | `.save-btn` (`28px`), `.text-link` (`29px`), `Get support` (`20px`) |
| `375px` | `375 / 375` | **No** | `0` | `0` | `38` | Compact `3×2` categories, bottom tab bar aligned |
| `390px` | `390 / 390` | **No** | `0` | `0` | `39` | Primary mobile reference — clean `54px` header + bottom nav |
| `430px` | `430 / 430` | **No** | `0` | `0` | `39` | Balanced spacing, zero clipping |
| `768px` | `768 / 768` | **No** | `0` | `0` | `32` | Tablet layout transitions cleanly |
| `1024px` | `1024 / 1024` | **No** | `0` | `0` | `32` | Desktop sidebar & content grid balanced |
| `1280px` | `1280 / 1280` | **No** | `0` | `0` | `32` | Collapsible B2B sidebar & D2C sidebar scroll independently |
| `1440px` | `1440 / 1440` | **No** | `0` | `0` | `32` | Wide desktop layout intact |

---

## 6. Phase 3 — User Journey Test Results (All 14 Journeys)

| # | User Journey | Verification Status | Evidence & Notes |
|---|---|---|---|
| 1 | New customer registration → login | **PARTIAL (Local Demo)** | Code verified (`AuthAndOnboarding.jsx`); automated `J1` timed out on modal transition selector (needs explicit `data-testid`s); no real backend auth. |
| 2 | Browse products → Product details | **PASS** | Verified live (`J2_J3`: opened `Explore` → `Cumin Powder` details). |
| 3 | Product selection → Cart | **PASS** | Verified live (`J2_J3`: added to cart → `cartItems: 2` in Cart). |
| 4 | Cart → Checkout | **PASS (Sandbox)** | Verified in `tests/blendsy-e2e.spec.js` Test 1 (`PASS`); coupon `BLENDSY10` & GST math verified. |
| 5 | Checkout → Successful payment | **PASS (Sandbox Only)** | Verified in `tests/blendsy-e2e.spec.js` Test 1 (`Pay Now` → Failure → Retry → Success). **Live gateway NOT tested (not connected).** |
| 6 | Order confirmation → Order tracking | **PASS (Simulated)** | Verified `Track my order` → `My Orders` 7-stage tracker. **Live courier webhook NOT connected.** |
| 7 | Custom masala creation → Purchase | **PASS** | Verified in `tests/blendsy-e2e.spec.js` Test 1 (Blend Lab 3 sessions → Skip Animation → Order Now → Checkout). Online WebGL Three.js requires internet/local bundle. |
| 8 | Pantry management | **PASS** | Verified live (`J8`: added ingredient `4 → 5` cards, persisted locally). |
| 9 | Recipe discovery → Product purchase | **PARTIAL** | `Recipes` & `RecipeDetailPage` verified in code (`D2CPages.jsx`); automated `J9` timed out scrolling sidebar to `Recipes` link. |
| 10 | Community interaction & reviews | **PASS (Community) / MISSING (Product Reviews)** | Verified live (`J10`: created community post visible in feed). Product-page verified reviews do not exist yet. |
| 11 | Creator registration & workflow | **PASS (Demo)** | Verified live (`J11`: opened `Register as a Creator` from `Blend Creators`); dashboard & profile local persistence verified in code. |
| 12 | B2B registration → Business enquiry | **PARTIAL (Demo)** | No dedicated B2B registration screen; B2B workspace switch, `Business profile`, `Custom Manufacturing`, `Export`, and `Support Centre` verified live (`audit-b2b-upgrade.cjs`). |
| 13 | B2B product browsing → Bulk order | **PASS (Demo)** | Verified live (`J12_J13_J14`: Wholesale spec sheet, Bulk MOQ validation blocked `1 kg`, recurring Auto-Reorder schedule created). |
| 14 | B2B order management & repeat orders | **PASS (Demo)** | Verified live (`Request a quote` counteroffer saved; `Orders & invoices` renders KPIs & `Reorder` button once an order exists). |

---

## 7. Missing Feature & Broken Interaction Checklists

### Missing Feature Checklist
- [ ] Backend REST/GraphQL API + persistent PostgreSQL/Firestore database
- [ ] Real user authentication (JWT/OAuth, email verification, secure password hashing)
- [ ] Live Payment Gateway (Razorpay/Stripe server order creation + webhook verification)
- [ ] Confirmed D2C SKU prices in catalog (replace `price: null`)
- [ ] URL-based routing (`react-router-dom`) for deep links & browser history
- [ ] Verified Product Reviews & Star Ratings on Product Details
- [ ] Dedicated B2B Registration / KYC Onboarding flow
- [ ] Server-generated GST PDF Invoices, Quotation PDFs, and NABL COA PDFs
- [ ] Live Courier Tracking webhooks (Shiprocket/Delhivery) & ERP Inventory sync
- [ ] Local bundled `three.min.js` & self-hosted WOFF2 fonts

### Broken / Dummy Interaction Checklist
- [x] `Help & support` (`src/main.jsx:1332–1356`): Uncontrolled inputs, zero validation, toast-only submit.
- [x] `Orders & invoices` (`Invoice` button): Toast stub only (no real PDF generated).
- [x] `Customer Experiences` (Homepage): Placeholder copy ("arriving soon").
- [x] Orphaned `src/components/BlendLabFlow.jsx`: Unused file in codebase.

---

## 8. Admin Portal Requirements Discovered

To operate Blendsy D2C + B2B in production, an **Admin Portal** is required with these modules:
1. **Catalog & Pricing Manager**: Manage D2C SKU prices, pack sizes, stock flags, wholesale MOQ/tier rates, and spice specifications (origin, grade, mesh, moisture).
2. **Order Fulfilment & Logistics Console**: View D2C & B2B orders, update 7-stage delivery statuses, push courier AWB numbers, process cancellations/returns/refunds, and issue GST e-invoices.
3. **B2B RFQ, Manufacturing & Export Desk**: Review incoming RFQs, respond to counteroffers, approve custom manufacturing briefs, and onboard distributors/exporters.
4. **KYC, Creator & Partner Approvals**: Verify uploaded B2B GST/FSSAI documents, approve Creator Marketplace applications & custom blends, and manage Partner Network listings.
5. **Quality & COA Repository**: Upload batch lot IDs, NABL lab test parameters, and signed COA PDFs linked to `Quality & Traceability`.
6. **Support & Moderation Queue**: Manage B2B SLA tickets (`Business Support Centre`), D2C `Help & support` enquiries, community post moderation, and Careers applications.

---

## 9. Recommended Implementation Priority

| Priority | Phase | Scope |
|---|---|---|
| **P0 (Immediate Pre-Launch)** | Commerce & Core Reliability | Populate D2C SKU prices; connect real Backend Auth + Database; integrate live Razorpay/Stripe payment verification; fix `Help & support` controlled form & validation. |
| **P1 (High Impact UX/Arch)** | Routing, Assets & Accessibility | Migrate to `react-router-dom` URL routing; bundle `three.min.js` & fonts locally; increase mobile touch targets (`>= 40px`) on `.save-btn`/`.text-link`; remove orphaned `BlendLabFlow.jsx`. |
| **P2 (B2B & Operations)** | Admin Portal & Automation | Build Admin Portal (orders, RFQs, KYC, COAs, creator approvals); add real GST PDF generation; connect courier webhooks & ERP inventory sync. |
| **P3 (Growth & Polish)** | Conversion & Performance | Add verified Product Reviews & Ratings; lazy-play below-the-fold homepage videos via `IntersectionObserver`; clean up unused legacy media in `public/`. |
