---
name: Blendsy Design System
description: Natural spice art direction and multi-portal visual system for Blendsy (D2C, B2B, Creator Studio, Admin Portal, and Demo Entrance).
colors:
  chilli-red: "#B83225"
  chilli-red-deep: "#96261B"
  turmeric-gold: "#D99B28"
  pistachio-green: "#65734A"
  roasted-cumin: "#633D2D"
  deep-herb: "#263C32"
  espresso: "#30241C"
  soft-charcoal: "#2A211B"
  warm-cream: "#F6F0E4"
  paper: "#FBF8F2"
  natural-grain: "#E8DCC3"
  line: "#DCD0BC"
  muted-ink: "#66564B"
  cardamom-surface: "#E7ECE2"
  saffron-surface: "#F2E7CF"
  juniper-surface: "#E1EAE5"
  admin-canvas: "#F6F0E4"
  admin-sidebar: "#29201D"
typography:
  display:
    fontFamily: "'Comfortaa', sans-serif"
    fontSize: "2.75rem"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "'Comfortaa', sans-serif"
    fontSize: "1.75rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  title:
    fontFamily: "'Comfortaa', sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: 1.3
  body:
    fontFamily: "'Comfortaa', sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "'Comfortaa', sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "0.02em"
rounded:
  sm: "4px"
  md: "8px"
  lg: "12px"
  pill: "999px"
spacing:
  space-1: "4px"
  space-2: "8px"
  space-3: "12px"
  space-4: "16px"
  space-6: "24px"
  space-8: "32px"
  space-12: "48px"
  space-16: "64px"
components:
  button-primary:
    backgroundColor: "{colors.chilli-red}"
    textColor: "#FFFFFF"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "13px 20px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.chilli-red-deep}"
    textColor: "#FFFFFF"
  button-secondary:
    backgroundColor: "{colors.natural-grain}"
    textColor: "{colors.espresso}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "12px 18px"
    height: "44px"
  card-surface:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.espresso}"
    rounded: "{rounded.md}"
    padding: "18px"
  badge-count:
    backgroundColor: "{colors.chilli-red}"
    textColor: "#FFFFFF"
    rounded: "{rounded.pill}"
    padding: "0 6px"
    height: "20px"
---

## Overview

Blendsy's design language is rooted in **warm Indian spice provenance**—pairing tactile cream parchment (`#F6F0E4`) and deep roasted espresso (`#30241C`) with restrained spice-derived accents (Chilli Red, Turmeric Gold, Pistachio Green, Deep Herb) and real product, packaging, and farm-harvest photography.

All four separated portals—**D2C Storefront**, **B2B Procurement Workspace**, **Creator Studio**, and **Admin Command Centre**—plus the temporary **Client Demo Login** share this single brand identity while preserving distinct information architectures and visual densities suited to each user's job:

- **D2C & Fresh Gallery (Experience / Persuade)**: Warm, editorial, photography-forward, generous breathing room.
- **3D Blend Lab (Experience / Operate)**: Tactile studio workbench with immediate progression from package selection to 3D jar pouring and label customisation.
- **B2B, Creator Studio & Admin Portal (Operate)**: Structured operational clarity, scannable KPIs, crisp tables, and calm neutral surfaces where data and actions lead.

## Colors

All colour tokens live in `src/styles/tokens.css`. Never introduce arbitrary purples, neon blues, pure `#000000` black boxes, or off-brand gradients.

- **Primary Action**: Chilli Red (`#B83225`, hover `#96261B`) reserved strictly for primary CTAs, active destructive/urgent badges, and key navigation indicators.
- **Secondary / Structural Anchors**: Deep Espresso (`#30241C`) and Deep Herb (`#263C32`) for hero containers, dark sidebar chrome (`#29201D` in Admin), and high-contrast text.
- **Supporting Spice Tints**: Turmeric Gold (`#D99B28`) for verified/editorial highlights and focus rings; Cardamom (`#E7ECE2`), Saffron (`#F2E7CF`), and Juniper (`#E1EAE5`) soft tints for KPI cards and status surfaces.
- **Canvas & Borders**: Warm Cream (`#F6F0E4`) page canvas, Warm Paper (`#FBF8F2`) elevated cards, Natural Grain (`#E8DCC3`) secondary chips/surfaces, and `#DCD0BC` hairline dividers.
- **Contrast Discipline**: Minimum `4.5:1` for body text (`#30241C` and `#66564B` on cream/paper). Text overlaid on photography (Fresh Gallery, Hero banners) must sit on a dark gradient scrim (`rgba(20,15,11,0.38)` → `rgba(20,15,11,0.90)`) with `#FFFDF9` / `#F6F0E4` text.

## Typography

Blendsy uses a **single brand font family**: **`Comfortaa`** (`400`, `500`, `600`, `700`) globally via `--font-brand`.

- **Hierarchy through size, weight, and spacing—never extra fonts**:
  - Hero & Page Headings (`h1`): `700` Bold, tight leading (`1.08–1.15`).
  - Section Headings (`h2`) & Product Names: `700` Bold.
  - Subheadings & Navigation: `600` SemiBold.
  - Body Copy: `400` Regular, `14px` base, `1.55–1.65` line height.
  - Labels, Badges & Table Headers: `500–600`, **minimum `12px` for readable labels** (avoid `< 11px` micro-text on mobile).
- **KPI Metric Pattern**: Always stack big numeric values (`display: block; font-weight: 700; font-variant-numeric: tabular-nums;`) above their subtitle/link with `6px` vertical separation.

## Layout

- **Desktop Chrome**:
  - D2C / B2B / Creator: Collapsible left sidebar (full width → compact icon-only rail with hover tooltips) + sticky topbar (`[☰] [Blendsy Mark] [Breadcrumb] ... [Search] [Cart Pill] [Notifications] [Profile]`).
  - Admin Portal: Isolated dark left sidebar + executive topbar (`[Blendsy Mark] [Breadcrumb] [Global Search] [Date] [+ Add Product] [Notifications] [Profile]`).
- **Mobile Chrome (`<= 960px`)**:
  - Clean topbar (`[☰] [Blendsy Mark] ... [Search] [Cart Pill] [Notifications] [Profile]`) with zero redundant back arrows.
  - Slide-over navigation drawer + contextual bottom tab bar (D2C tabs in D2C, B2B tabs in B2B; never show D2C tabs inside Creator Studio).
  - **Card-first mobile data pattern**: Data tables (Admin Orders, Admin Products, B2B Wholesale Catalogue) must either adapt to stacked summary cards on `<= 640px` or provide a clear horizontal scroll cue without clipping critical price/status/action columns.
- **Promo Strip Scoping**: Show the promotional harvest strip on D2C discovery pages only—omit it on Cart/Checkout, Notifications, B2B Procurement, and Creator Studio to protect task focus.
- **Responsive Floors**: Zero horizontal overflow across `320px`, `360px`, `375px`, `390px`, `414px`, `768px`, `1024px`, `1280px`, and `1440px`.

## Elevation & Depth

Blendsy relies on **tonal layering and hairline borders (`1px solid #DCD0BC`)** first, using restrained warm-tinted shadows only for interactive elevation:

- `--shadow-sm`: `0 2px 10px rgba(48, 36, 28, 0.05)` — subtle cards and pills.
- `--shadow`: `0 8px 24px rgba(48, 36, 28, 0.08)` — popovers and hovered cards.
- `--shadow-lg`: `0 18px 42px rgba(48, 36, 28, 0.13)` — modals and drawers.

## Shapes

- **Restrained Architectural Radii**: `--radius-sm` (`4px`) for primary buttons and inputs, `--radius-md` (`8px`) for cards and content panels, `--radius-lg` (`12px`) for hero containers, and `--radius-pill` (`999px`) for filter chips, cart pills, and numeric count badges.
- **Photography Framing**: Consistent aspect ratios with `object-fit: cover` for editorial/hero photography and `object-fit: contain` for transparent jar/pouch product marks; never stretch images or use fake-checkerboard PNGs.

## Components

- **Buttons**: `min-height: 44px` on primary/secondary buttons (and `>= 40–44px` touch targets on mobile icon/filter controls), clear hover/disabled states, and `2px solid #D99B28` `:focus-visible` outlines.
- **Count Badges**: Flexible pill shape (`min-width: 20px; width: auto; padding: 0 6px; border-radius: 999px`) so 2- and 3-digit counts never clip.
- **Footer**: Shared across portals with the authentic warm spice background photograph (`public/images/blendsy-footer-spice-bg.png`) beneath a warm cream overlay preserving full text legibility.
- **Token Hygiene**: Prefer semantic CSS classes backed by `tokens.css` over ad-hoc inline `style={{ ... }}` blocks so colour, spacing, and mobile breakpoints stay consistent across portals.

## Do's and Don'ts

**Do:**
- Preserve all four portal architectures, RBAC boundaries, Client Demo Mode, original email/mobile auth, and every existing feature.
- Use authentic Blendsy product, packaging, and farm-harvest photography from `public/products/` and `public/images/`.
- Reflow dense multi-column rows (Cart items, Wholesale catalogue, Admin tables) into clean stacked mobile cards rather than squeezing desktop columns.

**Don't:**
- Introduce secondary font families, pure black backgrounds, generic AI gradients, or placeholder copy.
- Display D2C promotional banners or D2C bottom tabs inside B2B, Creator Studio, or Checkout flows.
- Hide or delete existing controls to solve visual crowding—redesign their spacing and hierarchy instead.
