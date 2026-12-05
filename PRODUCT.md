# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Blendsy serves four distinct user roles, each operating in a strictly separated portal backed by server-side RBAC (inferred from codebase; commercial priority across D2C vs. B2B vs. Creator is not explicitly ranked):

- **D2C Customers**: Home cooks and spice buyers browsing single-origin spices and regional masalas, formulating custom jars in the 3D Blend Lab, managing pantry refills and subscriptions, exploring farm-to-kitchen stories in Fresh Gallery, and following spice creators.
- **B2B Buyers**: Restaurants, foodservice kitchens, distributors, and private-label partners sourcing wholesale lots, requesting quotes and samples, tracking COA quality/traceability, and submitting custom manufacturing requests.
- **Verified Creators**: Admin-approved culinary creators and spice specialists with verified invitations managing their Creator Studio, submitting custom blends for approval, tracking views/orders/commissions, and publishing collections and stories.
- **Admin & Staff Operators**: Internal Blendsy operators managing orders, products, inventory, raw materials, custom blends, B2B accounts, creators, editorial CMS banners, subscriptions, analytics, staff permissions, and audit logs.

## Product Purpose

Blendsy is a multi-portal Indian spice and custom-blending commerce platform (`blendsy-app`) combining small-batch stone-milled single-origin spices, interactive 3D custom masala formulation, farm-to-kitchen origin storytelling, creator-curated collections, and B2B wholesale/private-label procurement under one brand.

## Positioning

*(Inferred from codebase and product assets — not separately confirmed by user)*:

- Interactive **3D Blend Lab** (`public/blend-lab.html`) enabling customers to select packaging (Glass Jar, Aroma-Lock Pouch, Chef's Reserve Jar), combine whole spices and powders by gram weight, preview 3D pouring and blending, personalise jar labels, and order their custom masala.
- Direct farm-to-kitchen origin transparency showcased in **Fresh Gallery** alongside small-batch stone milling and verified creator signature blends.
- Unified commerce and operations backbone spanning D2C, B2B wholesale/custom manufacturing, Creator Studio, and Admin Command Centre.

## Operating Context

- **D2C & B2B Web App**: Desktop collapsible icon-only sidebar + mobile navigation drawer and bottom tab bar (`Home`, `Explore`, `Blend Lab`, `My Pantry`, `Fresh Gallery` in D2C; `Overview`, `Catalogue`, `Bulk Orders`, `Inventory`, `Support` in B2B).
- **Creator Studio (`/creator`)**: Dedicated workspace gated to admin-approved, email-verified creators; ordinary customer accounts are denied access.
- **Admin Portal (`/admin`)**: Dedicated staff/admin command centre with role-based permissions and audit logging.
- **Client Presentation Demo Mode**: Reversible feature flag (`BLENDSY_DEMO_MODE` / `DEFAULT_DEMO_MODE` in `server/demoModeConfig.mjs`) that displays a three-card entrance page (`Blendsy Demo Login`) for Admin, Creator, and User demos using isolated demo accounts while keeping the original email/mobile login workflow intact.

## Capabilities and Constraints

- **Zero-Deletion Feature Preservation Policy** *(Confirmed)*: Enhancement work must preserve every existing feature, page, route, navigation item, workflow, backend API, database schema, permission check, and authentic brand asset across D2C, B2B, Creator Studio, and Admin Portal. Never remove controls or features because they appear crowded or hard to fit on mobile—redesign their layout instead. If a proposed change conflicts with preserving an existing feature, stop and request explicit approval before proceeding.
- **Strict Portal Separation & Backend RBAC** *(Confirmed)*: D2C, B2B, Creator, and Admin architectures must remain strictly separate with server-side session cookies (`HttpOnly`) and RBAC enforcement.
- **Reversible Demo Mode + Original Auth** *(Confirmed)*: Client Demo Mode (`BLENDSY_DEMO_MODE`) must remain cleanly toggleable without modifying or breaking the original email/mobile authentication and role-routing workflow. Demo Admin accounts have destructive delete actions restricted (`403 Forbidden`).
- **Authentic Photography Only** *(Confirmed)*: Always use authentic Blendsy product, packaging, and farm-harvest imagery; never replace real brand assets with generic stock or AI-generated substitutes.
- **Mobile-First + Full Desktop Responsiveness** *(Confirmed)*: Every portal and workflow (including 3D Blend Lab, Fresh Gallery, Cart/Checkout, and Admin/B2B tables) must work cleanly from narrow mobile (`320px–430px`) through desktop (`1024px–1440px`) with zero horizontal overflow.
- **Local Runtime Stack**: React 18 + Vite frontend (`npm run build`), Node.js HTTP/API server (`node server/index.mjs`) with embedded SQLite (`server/data/blendsy.db`), and Playwright E2E regression tests.
- **Undecided / Open**: Primary commercial launch priority between D2C, B2B, and Creator channels, and external deployment/hosting target remain open.

## Brand Commitments

- **Brand Name & Mark**: Blendsy (`public/products/blendsy-logo.png` and tightly-cropped header mark `public/images/blendsy-header-mark.png`).
- **Authentic Visual Assets**: Real Blendsy jar/pouch product photography (`public/products/`), farm-to-kitchen harvest photography (`public/images/fresh-gallery/`), warm spice footer photograph (`public/images/blendsy-footer-spice-bg.png`), and animated `.mp4` navigation icons (`public/animated icon/`).
- **Identity Preservation**: Preserve Blendsy's established brand identity across all portals rather than introducing unrelated visual styles.

## Evidence on Hand

- **Live Local Application & Database**: `server/index.mjs` + `server/db.mjs` with seeded D2C/B2B products, ingredients, orders, creators, editorial banners (`content_banners`), and notifications (`user_notifications`).
- **Authentic Media Assets**:
  - Product & packaging photography in `public/products/`
  - Farm, cultivation, and harvest photography in `public/images/fresh-gallery/`
  - Footer spice photography in `public/images/blendsy-footer-spice-bg.png`
  - Animated navigation icons in `public/animated icon/`
  - Interactive 3D Blend Lab in `public/blend-lab.html`
- **Automated Regression Suites**:
  - `tests/demo-login-mode.spec.js` (Demo Mode E2E & RBAC isolation)
  - `tests/common-login-role-routing.spec.js` (Original Mode login & role-based routing)
- **Absences**: No external customer testimonials, press quotes, third-party certifications beyond seeded COA data, or live production analytics are on hand—future work must not fabricate them.

## Product Principles

1. **Preserve Role Boundaries**: Never merge or leak navigation, data, or permissions across D2C, B2B, Creator, and Admin portals.
2. **Protect Both Auth Workflows**: Keep Client Demo Mode cleanly isolated behind `BLENDSY_DEMO_MODE` so reverting to original email-based RBAC login is always a single-flag switch.
3. **Lead With Authentic Provenance**: Showcase real Blendsy spice, packaging, and harvest photography rather than generic placeholders.
4. **Equal Craft on Mobile and Desktop**: Treat mobile (`320px–430px`) and desktop (`1024px–1440px`) as first-class experiences across every portal, drawer, modal, and data table.
5. **Real Functionality Over Static Mockups**: Keep interactive flows—3D Blend Lab pouring/blending, Notifications read/unread, Cart/Checkout, Creator Studio submissions, and Admin operations—backed by real state and APIs.
