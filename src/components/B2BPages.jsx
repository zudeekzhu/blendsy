import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Boxes,
  Building2,
  Check,
  Copy,
  Download,
  FileText,
  FlaskConical,
  ImagePlus,
  Package,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { money, purchasableProducts } from '../data/catalog';
import { AnimatedIcon, Empty, Field, Metric, MobileBottomSheet, PageIntro, ProductArt, ProductGrid } from './SharedUI';

const getMoqKg = (p) => parseInt(p.moq || '5', 10) || 5;
const getBulkRatePerKg = (p) => (p.kind === 'Signature Masalas' ? 620 : p.kind === 'Whole Spices' ? 780 : 480);
const getProductSpecs = (p) => ({
  origin: p.origin || 'Single-region Indian origin lots',
  grade: p.kind === 'Whole Spices' ? 'Grade-A Bold / Sortex 99.5%' : 'Commercial Foodservice Grade-1',
  moisture: p.kind === 'Whole Spices' ? '≤ 10.0%' : '≤ 8.5%',
  mesh: p.kind === 'Whole Spices' ? 'Whole cleaned pods / seeds' : '40–60 mesh uniform grind',
  shelfLife: '12 months (cool, dry storage)',
  certs: ['FSSAI', 'ISO 22000', 'Spices Board'],
});

export function BusinessOverviewPage({
  orders,
  rfqs,
  customBlends,
  inventory,
  go,
  add,
  saved,
  toggleSave,
  onOpenProduct,
  liveProducts,
  liveBanners = [],
  liveCollections = [],
  trackEvent,
}) {
  const b2bHero = liveBanners.find((b) => b.portal === 'B2B' && b.placement === 'b2b_hero');
  const b2bPromo = liveBanners.find((b) => b.portal === 'B2B' && b.placement === 'b2b_promo');
  const b2bCampaign = liveBanners.find((b) => b.portal === 'B2B' && b.placement === 'b2b_campaign');
  const b2bCollection = liveCollections.find((c) => (c.portal === 'B2B' || c.portal === 'BOTH') && c.items?.length > 0);
  const b2bItems = b2bCollection?.items?.length
    ? b2bCollection.items
    : (liveProducts && liveProducts.length > 0 ? liveProducts : purchasableProducts).slice(0, 4);

  const lowStockCount = inventory.filter(
    (i) => i.available !== '' && Number(i.available) <= Number(i.reorderAt || 5)
  ).length;
  const totalPurchases = orders.reduce((s, o) => s + (Number(o.total) || 0), 0);
  const pendingPayments = orders
    .filter((o) => o.paymentState === 'To Pay')
    .reduce((s, o) => s + (Number(o.total) || 0), 0);

  return (
    <>
      <section data-placement="b2b_hero" className="business-hero" style={b2bHero?.bg_color ? { background: b2bHero.bg_color } : undefined}>
        <div>
          <span className="eyebrow">BLENDSY FOR BUSINESS</span>
          <h1>
            {b2bHero?.title || (
              <>
                Your business,
                <br />
                <em>better seasoned.</em>
              </>
            )}
          </h1>
          <p>
            {b2bHero?.subtitle ||
              'One dependable procurement workspace for wholesale spices, custom formulations, samples, quality traceability and private label production.'}
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn light"
              onClick={() => {
                if (b2bHero) trackEvent?.('banner_click', 'banner', b2bHero.id);
                go(b2bHero?.cta_target || 'Wholesale catalogue');
              }}
            >
              {b2bHero?.cta_text || 'Browse wholesale'} <ArrowRight size={16} />
            </button>
            <button
              type="button"
              className="btn ghost-light"
              onClick={() => go('Custom Manufacturing Requests')}
            >
              Contract manufacturing
            </button>
          </div>
        </div>
        {b2bHero?.desktop_image ? (
          <img
            src={b2bHero.desktop_image}
            alt={b2bHero.alt_text || b2bHero.title}
            style={{ width: 140, height: 140, borderRadius: 14, objectFit: 'cover', border: '2px solid rgba(255,255,255,0.2)' }}
          />
        ) : (
          <div className="business-stamp">
            <Building2 size={38} />
            <span>
              BUILT FOR
              <br />
              YOUR BUSINESS
            </span>
          </div>
        )}
      </section>

      {(b2bPromo || b2bCampaign) && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16, marginBottom: 20 }}>
          {[b2bPromo, b2bCampaign].filter(Boolean).map((bn) => (
            <section
              key={bn.id}
              data-placement={bn.placement}
              style={{
                background: bn.bg_color || '#3A2A22',
                color: '#FFFFFF',
                borderRadius: 14,
                padding: 18,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 14,
              }}
            >
              <div>
                <h3 style={{ margin: '0 0 6px', fontSize: 17, color: 'inherit' }}>{bn.title}</h3>
                {bn.subtitle && <p style={{ margin: '0 0 10px', fontSize: 12.5, opacity: 0.88 }}>{bn.subtitle}</p>}
                {bn.cta_text && (
                  <button type="button" className="btn light sm" onClick={() => go(bn.cta_target || 'Wholesale catalogue')}>
                    {bn.cta_text}
                  </button>
                )}
              </div>
              {bn.desktop_image && (
                <img src={bn.desktop_image} alt={bn.title} style={{ width: 84, height: 84, borderRadius: 10, objectFit: 'cover', flexShrink: 0 }} />
              )}
            </section>
          ))}
        </div>
      )}

      <div className="metric-grid">
        <Metric label="Total purchases" value={totalPurchases ? money(totalPurchases) : '₹0'} tone="juniper" />
        <Metric label="Recorded orders" value={orders.length} tone="cardamom" />
        <Metric label="Open quotations" value={rfqs.length} tone="saffron" />
        <Metric label="Pending payments" value={pendingPayments ? money(pendingPayments) : '₹0'} tone="sumac" />
      </div>

      <div className="b2b-activity-strip">
        <div>
          <span className="eyebrow">DASHBOARD ACTIVITY</span>
          <p className="muted tiny" style={{ margin: '4px 0 0' }}>
            {orders.length} orders · {rfqs.length} quotations · {customBlends.length} formulations · {lowStockCount} low-stock alerts
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn light sm" onClick={() => go('Orders & invoices')}>
            Payments &amp; Invoices
          </button>
          <button type="button" className="btn light sm" onClick={() => go('Quality & Traceability')}>
            Quality &amp; COAs
          </button>
        </div>
      </div>

      <div className="section-head">
        <div>
          <span className="eyebrow">PROCUREMENT SHORTCUTS</span>
          <h2>Your business workflows</h2>
        </div>
      </div>
      <div className="quick-grid">
        {[
          ['Bulk orders', 'MOQ & tiered wholesale basket', ShoppingBag, 'Bulk orders', '/animated icon/bulk order.mp4'],
          ['Custom formulation', 'Create a repeatable blend', FlaskConical, 'Blend Lab', '/animated icon/blend lab.mp4'],
          ['Request a quote', 'Accept custom tier pricing', FileText, 'Request a quote', '/animated icon/request quote.mp4'],
          ['Private label', 'Upload artwork & launch pack', Sparkles, 'Private label', '/animated icon/private label.mp4'],
        ].map(([a, b, I, p, animSrc]) => (
          <button type="button" className="quick-card" key={a} onClick={() => go(p)}>
            <AnimatedIcon src={animSrc} fallback={I} size={28} active />
            <b>{a}</b>
            <span>{b}</span>
            <ArrowUpRight size={16} />
          </button>
        ))}
      </div>

      <div className="section-head">
        <div>
          <span className="eyebrow">POPULAR WITH BUSINESSES</span>
          <h2>{b2bCollection?.title || 'Wholesale essentials'}</h2>
        </div>
        <button
          type="button"
          className="text-link"
          onClick={() => go('Wholesale catalogue')}
        >
          Full catalogue <ArrowRight size={15} />
        </button>
      </div>
      <ProductGrid
        items={b2bItems}
        add={add}
        saved={saved}
        toggleSave={toggleSave}
        b2b
        onOpen={onOpenProduct}
      />
    </>
  );
}

export function WholesaleCataloguePage({
  query,
  setQuery,
  category,
  setCategory,
  add,
  go,
  onOpenProduct,
}) {
  const [specProduct, setSpecProduct] = useState(null);
  const [tierKg, setTierKg] = useState(25);
  const categories = ['All', ...new Set(purchasableProducts.map((p) => p.kind))];
  const filtered = purchasableProducts.filter(
    (p) =>
      (category === 'All' || p.kind === category) &&
      `${p.name} ${p.kind} ${p.note}`.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <>
      <PageIntro
        eyebrow="WHOLESALE CATALOGUE & SPEC CENTRE"
        title="Reliable flavour, at scale."
        desc="Inspect full spice specifications, origin, certifications, MOQs and Smart Bulk Pricing tiers (25+ kg: 8% off, 50+ kg: 15% off)."
      />
      <div className="catalog-tools">
        <div className="searchbox">
          <Search size={17} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search wholesale products"
          />
        </div>
        <div className="chips">
          {categories.map((c) => (
            <button
              type="button"
              className={category === c ? 'chip active' : 'chip'}
              key={c}
              onClick={() => setCategory(c)}
            >
              {c}
            </button>
          ))}
        </div>
      </div>
      <div className="b2b-banner">
        <Package size={20} />
        <span>
          <b>Smart Bulk Pricing active:</b> 5–24 kg Standard · 25–49 kg (8% off) · 50+ kg (15% off).
        </span>
        <button type="button" onClick={() => go('Request a quote')}>
          Request quote <ArrowRight size={14} />
        </button>
      </div>

      <div className="table-card wholesale-specs">
        <div className="table-head">
          <b>Product &amp; Specs</b>
          <b>MOQ</b>
          <b>Tier Rates*</b>
          <b>Specs</b>
          <b />
        </div>
        {filtered.map((p) => {
          const rate = getBulkRatePerKg(p);
          const moq = getMoqKg(p);
          const tier25 = Math.round(rate * 0.92);
          const tier50 = Math.round(rate * 0.85);
          return (
            <div className="table-row" key={p.id}>
              <div className="table-product">
                <ProductArt product={p} />
                <div>
                  <b onClick={() => onOpenProduct(p)} style={{ cursor: 'pointer' }}>
                    {p.name}
                  </b>
                  <span className="muted tiny" style={{ display: 'block' }}>
                    {p.heat} · {p.kind} · FSSAI / ISO
                  </span>
                </div>
              </div>
              <span className="num-tabular">{moq} kg</span>
              <span className="num-tabular tiny">
                {money(rate)} · 25kg: {money(tier25)} · 50kg: {money(tier50)}
              </span>
              <button
                type="button"
                className="btn light sm"
                onClick={() => {
                  setTierKg(moq);
                  setSpecProduct(p);
                }}
              >
                View specs
              </button>
              <button
                type="button"
                className="small-add"
                onClick={() => add({ ...p, unit: '1 kg bulk', price: rate }, moq)}
              >
                <Plus size={14} /> Add MOQ
              </button>
            </div>
          );
        })}
      </div>

      <MobileBottomSheet
        open={Boolean(specProduct)}
        onClose={() => setSpecProduct(null)}
        title={specProduct ? `${specProduct.name} — Specification Sheet` : 'Product Specifications'}
        footer={
          specProduct && (() => {
            const base = getBulkRatePerKg(specProduct);
            const kg = Math.max(getMoqKg(specProduct), Number(tierKg) || getMoqKg(specProduct));
            const eff = Math.round(base * (kg >= 50 ? 0.85 : kg >= 25 ? 0.92 : 1));
            return (
              <button
                type="button"
                className="btn primary full"
                onClick={() => {
                  add({ ...specProduct, unit: '1 kg bulk', price: eff }, kg);
                  setSpecProduct(null);
                }}
              >
                Add {kg} kg at {money(eff)}/kg ({money(eff * kg)})
              </button>
            );
          })()
        }
      >
        {specProduct && (() => {
          const sp = getProductSpecs(specProduct);
          const base = getBulkRatePerKg(specProduct);
          return (
            <>
              <div className="b2b-spec-kv">
                <div><span>Origin</span><b>{sp.origin}</b></div>
                <div><span>Grade</span><b>{sp.grade}</b></div>
                <div><span>Mesh / Form</span><b>{sp.mesh}</b></div>
                <div><span>Moisture Spec</span><b>{sp.moisture}</b></div>
                <div><span>Shelf Life</span><b>{sp.shelfLife}</b></div>
                <div><span>Certifications</span><b>{sp.certs.join(', ')}</b></div>
              </div>
              <div className="sheet-section">
                <span className="sheet-label">Smart Bulk Pricing Calculator (kg)</span>
                <div className="sheet-pill-row">
                  {[getMoqKg(specProduct), 25, 50, 100].map((v) => (
                    <button
                      key={v}
                      type="button"
                      className={`chip ${Number(tierKg) === v ? 'active' : ''}`}
                      onClick={() => setTierKg(v)}
                    >
                      {v} kg ({v >= 50 ? '15% off' : v >= 25 ? '8% off' : 'Base'})
                    </button>
                  ))}
                </div>
                <span className="muted tiny">
                  Base: {money(base)}/kg · 25+ kg: {money(Math.round(base * 0.92))}/kg · 50+ kg: {money(Math.round(base * 0.85))}/kg
                </span>
              </div>
            </>
          );
        })()}
      </MobileBottomSheet>
    </>
  );
}

export function BulkOrdersPage({ add, go, setToast }) {
  const [quantities, setQuantities] = useState({});
  const [moqError, setMoqError] = useState('');
  const [drafts, setDrafts] = useState(() =>
    JSON.parse(localStorage.getItem('blendsy-b2b-drafts') || '[]')
  );
  const [schedules, setSchedules] = useState(() =>
    JSON.parse(localStorage.getItem('blendsy-b2b-schedules') || '[]')
  );
  const [schedSku, setSchedSku] = useState(purchasableProducts[0].name);
  const [schedQty, setSchedQty] = useState('25');
  const [schedCadence, setSchedCadence] = useState('Monthly');

  const addSchedule = () => {
    const qtyNum = Math.max(5, Number(schedQty) || 25);
    const entry = {
      id: 'SCH-' + Date.now().toString().slice(-4),
      sku: schedSku,
      qty: qtyNum,
      cadence: schedCadence,
      autoReorder: true,
      nextDispatch: new Date(Date.now() + 14 * 86400000).toLocaleDateString('en-IN'),
    };
    const next = [entry, ...schedules];
    setSchedules(next);
    localStorage.setItem('blendsy-b2b-schedules', JSON.stringify(next));
    setToast(`Recurring ${schedCadence} schedule created for ${schedSku}.`);
  };

  const toggleAutoReorder = (id) => {
    const next = schedules.map((s) => (s.id === id ? { ...s, autoReorder: !s.autoReorder } : s));
    setSchedules(next);
    localStorage.setItem('blendsy-b2b-schedules', JSON.stringify(next));
  };

  const addWithMoqCheck = (p) => {
    setMoqError('');
    const moq = getMoqKg(p);
    const q = Number(quantities[p.id] ?? moq);
    if (!Number.isFinite(q) || q < moq) {
      setMoqError(`${p.name} requires a minimum order quantity (MOQ) of ${moq} kg.`);
      return;
    }
    const baseRate = getBulkRatePerKg(p);
    const discountRate = q >= 50 ? 0.85 : q >= 25 ? 0.92 : 1;
    const unitPrice = Math.round(baseRate * discountRate);
    add({ ...p, unit: '1 kg bulk', price: unitPrice }, q);
  };

  const saveDraft = () => {
    const items = purchasableProducts
      .filter((p) => Number(quantities[p.id]) >= getMoqKg(p))
      .map((p) => ({ name: p.name, qty: Number(quantities[p.id]) }));
    if (items.length === 0) {
      setToast('Enter at least one valid MOQ quantity to save a draft.');
      return;
    }
    const next = [{ id: 'DFT-' + Date.now().toString().slice(-4), date: new Date().toLocaleDateString('en-IN'), items }, ...drafts];
    setDrafts(next);
    localStorage.setItem('blendsy-b2b-drafts', JSON.stringify(next));
    setToast('Bulk draft order saved.');
  };

  return (
    <>
      <PageIntro
        eyebrow="WHOLESALE PROCUREMENT"
        title="Bulk Orders"
        desc="Build multi-SKU wholesale orders with MOQ validation and automatic quantity-tier discounts (25+ kg: 8% off, 50+ kg: 15% off)."
      />
      {moqError && (
        <div className="auth-error" style={{ marginBottom: 14 }}>
          {moqError}
        </div>
      )}
      <div className="table-card">
        <div className="table-head">
          <b>Product</b>
          <b>MOQ</b>
          <b>Bulk rate/kg*</b>
          <b>Qty (kg)</b>
          <b />
        </div>
        {purchasableProducts.map((p) => {
          const moq = getMoqKg(p);
          const rate = getBulkRatePerKg(p);
          return (
            <div className="table-row" key={p.id}>
              <div className="table-product">
                <ProductArt product={p} />
                <b>{p.name}</b>
              </div>
              <span className="num-tabular">{moq} kg</span>
              <b className="num-tabular">{money(rate)}</b>
              <input
                aria-label={`Quantity in kg for ${p.name}`}
                type="number"
                min="1"
                value={quantities[p.id] ?? moq}
                onChange={(e) => setQuantities({ ...quantities, [p.id]: e.target.value })}
              />
              <button type="button" className="small-add" onClick={() => addWithMoqCheck(p)}>
                <Plus size={15} /> Add
              </button>
            </div>
          );
        })}
        <p className="muted tiny">
          *Demo wholesale tier rates. Final B2B pricing and freight are confirmed by quotation.
        </p>
      </div>

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 24 }}>
        <button type="button" className="btn primary" onClick={() => go('Cart')}>
          Proceed to B2B Checkout <ArrowRight size={16} />
        </button>
        <button type="button" className="btn light" onClick={saveDraft}>
          Save Draft Order
        </button>
      </div>

      {drafts.length > 0 && (
        <section style={{ marginBottom: 24 }}>
          <h3>Saved Draft Orders</h3>
          {drafts.map((d) => (
            <div className="order-card" key={d.id}>
              <div>
                <span className="eyebrow num-tabular">{d.id}</span>
                <p className="muted tiny" style={{ margin: '4px 0 0' }}>
                  {d.date} · {d.items.map((i) => `${i.name} (${i.qty} kg)`).join(', ')}
                </p>
              </div>
              <span className="pill-badge">Draft</span>
            </div>
          ))}
        </section>
      )}

      <section className="form-card" style={{ marginTop: 18 }}>
        <span className="eyebrow">SMART PROCUREMENT</span>
        <h3 style={{ margin: '4px 0 12px' }}>Recurring Supply &amp; Auto-Reorder</h3>
        <div className="form-grid">
          <div className="field">
            <label>Spice / Masala</label>
            <select value={schedSku} onChange={(e) => setSchedSku(e.target.value)}>
              {purchasableProducts.map((p) => (
                <option key={p.id} value={p.name}>{p.name}</option>
              ))}
            </select>
          </div>
          <Field label="Standing qty (kg)" type="number" value={schedQty} onChange={setSchedQty} />
          <div className="field">
            <label>Supply cadence</label>
            <select value={schedCadence} onChange={(e) => setSchedCadence(e.target.value)}>
              <option>Weekly</option>
              <option>Bi-Weekly</option>
              <option>Monthly</option>
            </select>
          </div>
        </div>
        <button type="button" className="btn light" onClick={addSchedule}>
          <Plus size={15} /> Create recurring schedule
        </button>
        {schedules.length > 0 && (
          <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
            {schedules.map((s) => (
              <div className="order-card" key={s.id}>
                <div>
                  <span className="eyebrow num-tabular">{s.id} · {s.cadence}</span>
                  <h3>{s.sku} ({s.qty} kg)</h3>
                  <span className="muted tiny">Next scheduled dispatch: {s.nextDispatch}</span>
                </div>
                <button
                  type="button"
                  className={`btn sm ${s.autoReorder ? 'primary' : 'light'}`}
                  onClick={() => toggleAutoReorder(s.id)}
                >
                  {s.autoReorder ? 'Auto-Reorder ON' : 'Auto-Reorder Paused'}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

export function FormulationsPage({
  customBlends,
  onDuplicateBlend,
  onDeleteBlend,
  onReorderBlend,
  goStudio,
}) {
  const [statuses, setStatuses] = useState(() =>
    JSON.parse(localStorage.getItem('blendsy-formulation-statuses') || '{}')
  );
  const cycleStatus = (id) => {
    const order = ['Draft', 'Approved', 'In Production'];
    const cur = statuses[id] || 'Draft';
    const next = { ...statuses, [id]: order[(order.indexOf(cur) + 1) % order.length] };
    setStatuses(next);
    localStorage.setItem('blendsy-formulation-statuses', JSON.stringify(next));
  };

  return (
    <>
      <PageIntro
        eyebrow="RECIPE & FORMULATION MANAGEMENT"
        title="Formulations, kept in order."
        desc="Manage saved business spice formulations, ingredient ratios, approval versions, and repeat production."
        action={
          <button type="button" className="btn primary" onClick={goStudio}>
            <Plus size={16} /> Create formulation
          </button>
        }
      />
      {customBlends.length === 0 ? (
        <Empty
          title="No saved formulations yet"
          desc="Start in Blend Lab to create a repeatable formulation for your business."
          action="Open Blend Lab"
          onAction={goStudio}
        />
      ) : (
        <div className="saved-grid">
          {customBlends.map((b, idx) => {
            const st = statuses[b.id] || b.status || 'Draft';
            const totalG =
              (Array.isArray(b.ingredients) && b.ingredients.reduce((s, i) => s + (Number(i.grams) || 0), 0)) ||
              b.totalGrams ||
              100;
            return (
              <article className="saved-card blend-card" key={b.id}>
                <div className="saved-head">
                  <b>{b.name}</b>
                  <span className="pill-badge num-tabular">v{b.version || idx + 1}.0</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span className="muted tiny">
                    Status: <b>{st}</b> · {totalG} g batch
                  </span>
                  <button type="button" className="text-link" style={{ fontSize: 11, padding: 0 }} onClick={() => cycleStatus(b.id)}>
                    Update stage
                  </button>
                </div>
                {Array.isArray(b.ingredients) && b.ingredients.length > 0 && (
                  <div className="b2b-ratio-list">
                    {b.ingredients.map((i) => {
                      const pct = Math.round(((Number(i.grams) || 0) / Math.max(1, totalG)) * 100);
                      return (
                        <div key={i.name} className="b2b-ratio-row">
                          <span>{i.name}</span>
                          <b className="num-tabular">{i.grams}g ({pct}%)</b>
                        </div>
                      );
                    })}
                  </div>
                )}
                <div className="saved-actions">
                  <button
                    type="button"
                    className="btn primary sm"
                    onClick={() => onReorderBlend(b)}
                  >
                    Repeat order
                  </button>
                  <button
                    type="button"
                    className="btn light sm"
                    onClick={() => onDuplicateBlend(b)}
                  >
                    <Copy size={13} /> New version
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label="Delete formulation"
                    onClick={() => onDeleteBlend(b.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}

export function RequestQuotePage({ form, setForm, rfqs, setRfqs, submitRfq, onAcceptQuoteToCheckout }) {
  const [counterInputs, setCounterInputs] = useState({});

  const acceptQuote = (rfq) => {
    const qtyNum = parseInt(rfq.quantity, 10) || 25;
    const agreedUnit = Number(rfq.counterRate) || Number(rfq.quotedUnitPrice) || 520;
    const next = rfqs.map((r) =>
      r.id === rfq.id ? { ...r, status: 'Accepted', quotedUnitPrice: agreedUnit } : r
    );
    setRfqs(next);
    localStorage.setItem('blendsy-rfqs', JSON.stringify(next));
    onAcceptQuoteToCheckout({
      id: `quote-${rfq.id}`,
      name: `${rfq.product} (Accepted Quote ${rfq.id})`,
      kind: 'Accepted B2B Quotation',
      unit: '1 kg bulk',
      price: agreedUnit,
      image: '/products/garam masala.png',
      inStock: true,
    }, qtyNum);
  };

  const sendCounterOffer = (rfq) => {
    const val = Number(counterInputs[rfq.id]);
    if (!Number.isFinite(val) || val < 100) return;
    const next = rfqs.map((r) =>
      r.id === rfq.id ? { ...r, counterRate: val, status: 'Counteroffer Sent (Demo)' } : r
    );
    setRfqs(next);
    localStorage.setItem('blendsy-rfqs', JSON.stringify(next));
  };

  const downloadQuoteSummary = (r) => {
    const rate = Number(r.counterRate) || Number(r.quotedUnitPrice) || 520;
    const qtyNum = parseInt(r.quantity, 10) || 25;
    const text = [
      'BLENDSY B2B — QUOTATION SUMMARY (DEMO)',
      `Reference: ${r.id}`,
      `Product: ${r.product}`,
      `Quantity: ${r.quantity}`,
      `Quoted Rate: ₹${rate}/kg`,
      `Estimated Value: ₹${(rate * qtyNum).toLocaleString('en-IN')}`,
      `Status: ${r.status}`,
    ].join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${r.id}-quotation.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <PageIntro
        eyebrow="QUOTATION PORTAL"
        title="Request a Quote"
        desc="Submit bulk or custom requirements, review quotations, and proceed directly to checkout at your accepted quotation price."
      />
      <div className="rfq-layout">
        <div className="form-card" style={{ margin: 0, maxWidth: 'none', width: '100%' }}>
          <div className="form-grid">
            <div className="field wide">
              <label>Product / blend required *</label>
              <input
                value={form.product || ''}
                onChange={(e) => setForm({ ...form, product: e.target.value })}
                placeholder="e.g. Custom tandoori seasoning"
              />
            </div>
            <Field
              label="Estimated quantity (kg) *"
              placeholder="e.g. 50 kg"
              value={form.quantity || ''}
              onChange={(v) => setForm({ ...form, quantity: v })}
            />
            <Field
              label="Packaging preference"
              placeholder="Bulk pouch / jar / custom"
              value={form.packaging || ''}
              onChange={(v) => setForm({ ...form, packaging: v })}
            />
            <Field
              label="Delivery city / PIN"
              placeholder="e.g. Bengaluru 560001"
              value={form.delivery || ''}
              onChange={(v) => setForm({ ...form, delivery: v })}
            />
            <Field
              label="Business contact / company"
              placeholder="Company name & phone"
              value={form.company || ''}
              onChange={(v) => setForm({ ...form, company: v })}
            />
            <div className="field wide">
              <label>Requirements and specifications</label>
              <textarea
                rows="3"
                value={form.notes || ''}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Flavour profile, heat level, ingredients, delivery needs..."
              />
            </div>
          </div>
          <button type="button" className="btn primary" onClick={submitRfq}>
            Submit quotation request <ArrowRight size={16} />
          </button>
        </div>

        <aside className="rfq-guide-card" aria-label="Wholesale procurement guide">
          <span className="eyebrow">WHOLESALE SLA &amp; TIERS</span>
          <h3>Direct Mill Procurement</h3>
          <div className="rfq-tier-list">
            <div className="rfq-tier-row">
              <span>5–24 kg Commercial</span>
              <b>Standard Rate</b>
            </div>
            <div className="rfq-tier-row">
              <span>25–49 kg Bulk Lot</span>
              <b>8% Off</b>
            </div>
            <div className="rfq-tier-row">
              <span>50+ kg Contract Lot</span>
              <b>15% Off</b>
            </div>
          </div>
          <ul className="rfq-sla-points">
            <li>ISO 22000 &amp; FSSAI batch COA included with every commercial shipment.</li>
            <li>Dedicated B2B quotation response within 24 business hours.</li>
            <li>Accept quotations directly into your B2B checkout at locked contract pricing.</li>
          </ul>
        </aside>
      </div>

      <div className="section-head">
        <div>
          <span className="eyebrow">YOUR REQUESTS</span>
          <h2>Quotation history</h2>
        </div>
      </div>
      {rfqs.length === 0 ? (
        <Empty
          title="No quotation requests yet"
          desc="Submitted RFQs will appear here with comparison, counteroffers, and PDF downloads."
        />
      ) : (
        rfqs.map((r) => {
          const activeRate = Number(r.counterRate) || Number(r.quotedUnitPrice) || 520;
          return (
            <div className="order-card" key={r.id} style={{ flexDirection: 'column', alignItems: 'stretch', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <span className="eyebrow num-tabular">{r.id}</span>
                  <h3>{r.product}</h3>
                  <span className="muted num-tabular">
                    Quantity: {r.quantity} · Active rate: {money(activeRate)}/kg
                    {r.counterRate ? ` (Counteroffer from ₹520/kg)` : ' (Quoted demo rate)'}
                  </span>
                </div>
                <span className="status">
                  <i /> {r.status}
                </span>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                {r.status !== 'Accepted' && (
                  <>
                    <input
                      type="number"
                      min="100"
                      placeholder="Counter ₹/kg"
                      value={counterInputs[r.id] || ''}
                      onChange={(e) => setCounterInputs({ ...counterInputs, [r.id]: e.target.value })}
                      style={{ width: 120, minHeight: 36, padding: '6px 10px', borderRadius: 8, border: '1px solid var(--line)' }}
                    />
                    <button
                      type="button"
                      className="btn light sm"
                      onClick={() => sendCounterOffer(r)}
                    >
                      Counteroffer
                    </button>
                    <button
                      type="button"
                      className="btn primary sm"
                      onClick={() => acceptQuote(r)}
                    >
                      Accept &amp; Checkout
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="text-link"
                  onClick={() => downloadQuoteSummary(r)}
                >
                  <Download size={14} /> Download Quote
                </button>
              </div>
            </div>
          );
        })
      )}
    </>
  );
}

const SAMPLE_STAGES = ['Pending', 'Approved', 'Dispatched', 'Delivered'];

export function SamplesPage({ samples, setSamples, setToast }) {
  const [form, setForm] = useState({
    product: purchasableProducts[0].name,
    qty: '250 g',
    pin: '',
    email: '',
    notes: '',
  });

  const submitSample = () => {
    if (!form.product.trim() || !form.email.trim()) {
      setToast('Enter a product and contact email to request a sample.');
      return;
    }
    const next = [
      {
        id: 'SMP-' + Date.now().toString().slice(-5),
        ...form,
        stageIdx: 0,
        status: SAMPLE_STAGES[0],
      },
      ...samples,
    ];
    setSamples(next);
    localStorage.setItem('blendsy-samples', JSON.stringify(next));
    setToast('Sample request submitted.');
  };

  const [feedbackDraft, setFeedbackDraft] = useState({});

  const saveSampleFeedback = (id) => {
    const text = (feedbackDraft[id] || '').trim();
    if (!text) return;
    const next = samples.map((s) => (s.id === id ? { ...s, feedback: text } : s));
    setSamples(next);
    localStorage.setItem('blendsy-samples', JSON.stringify(next));
    setToast('Sample evaluation feedback saved.');
  };

  const advanceSample = (id) => {
    const next = samples.map((s) => {
      if (s.id !== id) return s;
      const ni = Math.min(SAMPLE_STAGES.length - 1, (s.stageIdx || 0) + 1);
      return { ...s, stageIdx: ni, status: SAMPLE_STAGES[ni] };
    });
    setSamples(next);
    localStorage.setItem('blendsy-samples', JSON.stringify(next));
  };

  return (
    <>
      <PageIntro
        eyebrow="TRY BEFORE PRODUCTION"
        title="Sample Requests"
        desc="Evaluate aroma, colour and grind consistency before placing a bulk order."
      />
      <div className="form-card">
        <div className="form-grid">
          <div className="field">
            <label>Blend / product *</label>
            <select
              value={form.product}
              onChange={(e) => setForm({ ...form, product: e.target.value })}
            >
              {purchasableProducts.map((p) => (
                <option key={p.id} value={p.name}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <Field
            label="Sample quantity"
            placeholder="e.g. 250 g"
            value={form.qty}
            onChange={(v) => setForm({ ...form, qty: v })}
          />
          <Field
            label="Delivery PIN code"
            placeholder="6-digit PIN code"
            value={form.pin}
            onChange={(v) => setForm({ ...form, pin: v })}
          />
          <Field
            label="Contact email *"
            placeholder="name@business.com"
            value={form.email}
            onChange={(v) => setForm({ ...form, email: v })}
          />
          <div className="field wide">
            <label>Requirements / notes</label>
            <input
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Grind mesh, heat level, testing timeline..."
            />
          </div>
        </div>
        <button type="button" className="btn primary" onClick={submitSample}>
          Submit sample request <ArrowRight size={16} />
        </button>
      </div>
      {samples.length > 0 && (
        <div style={{ marginTop: 28 }}>
          <div className="section-head">
            <div>
              <span className="eyebrow">SAMPLE TRACKER</span>
              <h2>Your sample requests</h2>
            </div>
          </div>
          {samples.map((s) => (
            <div className="order-card" key={s.id} style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <span className="eyebrow num-tabular">{s.id}</span>
                  <h3>{s.product}</h3>
                  <span className="muted">
                    {s.qty} · {s.email}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                  <span className="pill-badge">{s.status}</span>
                  {(s.stageIdx || 0) < SAMPLE_STAGES.length - 1 && (
                    <button
                      type="button"
                      className="btn light sm"
                      onClick={() => advanceSample(s.id)}
                    >
                      Simulate next status
                    </button>
                  )}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  type="text"
                  placeholder={s.feedback ? `Feedback: ${s.feedback}` : 'Add aroma, colour & grind feedback...'}
                  value={feedbackDraft[s.id] ?? s.feedback ?? ''}
                  onChange={(e) => setFeedbackDraft({ ...feedbackDraft, [s.id]: e.target.value })}
                  style={{ flex: 1, minWidth: 180, minHeight: 36, padding: '6px 10px', borderRadius: 8, border: '1px solid var(--line)' }}
                />
                <button type="button" className="btn light sm" onClick={() => saveSampleFeedback(s.id)}>
                  Save feedback
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export function PrivateLabelPage({ setToast }) {
  const [brandName, setBrandName] = useState('HOUSE MASALA');
  const [product, setProduct] = useState(purchasableProducts[2].name);
  const [packaging, setPackaging] = useState('Glass Jar');
  const [packSize, setPackSize] = useState('100 g');
  const [finish, setFinish] = useState('Matte Kraft');
  const [accentColor, setAccentColor] = useState('#7B3423');
  const [qty, setQty] = useState('500 units');
  const [notes, setNotes] = useState('');
  const [artwork, setArtwork] = useState('');
  const [enquiries, setEnquiries] = useState(() =>
    JSON.parse(localStorage.getItem('blendsy-private-label') || '[]')
  );

  const handleArtwork = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => typeof r.result === 'string' && setArtwork(r.result);
    r.readAsDataURL(f);
  };

  const submitEnquiry = () => {
    if (!brandName.trim()) {
      setToast('Enter your brand name.');
      return;
    }
    const next = [
      {
        id: 'PL-' + Date.now().toString().slice(-5),
        brandName: brandName.trim(),
        product,
        packaging,
        packSize,
        qty,
        status: 'Enquiry Received (Demo)',
      },
      ...enquiries,
    ];
    setEnquiries(next);
    localStorage.setItem('blendsy-private-label', JSON.stringify(next));
    setToast('Private-label enquiry submitted.');
  };

  return (
    <>
      <PageIntro
        eyebrow="YOUR BRAND, OUR BLENDING"
        title="Private Label"
        desc="Choose your spice, packaging format, upload label artwork and submit your private-label enquiry."
      />
      <div className="private-grid">
        <div className="private-art">
          <div className="mock-pack" style={{ borderColor: accentColor, boxShadow: `0 10px 26px ${accentColor}22` }}>
            <span style={{ color: accentColor }}>{packaging.toUpperCase()} · {packSize} · {finish.toUpperCase()}</span>
            {artwork && (
              <img
                src={artwork}
                alt="Uploaded label artwork"
                style={{ width: 88, height: 88, objectFit: 'cover', borderRadius: 6 }}
              />
            )}
            <b style={{ color: accentColor }}>{brandName || 'YOUR BRAND'}</b>
            <small>{product.toUpperCase()}</small>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 12, justifyContent: 'center' }}>
            {['#7B3423', '#2D4B3E', '#A86E1A', '#2B2320'].map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`Label accent ${hex}`}
                onClick={() => setAccentColor(hex)}
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: '50%',
                  background: hex,
                  border: accentColor === hex ? '2px solid #000' : '2px solid #fff',
                  cursor: 'pointer',
                }}
              />
            ))}
          </div>
        </div>
        <div className="form-card">
          <h3>Start your private-label brief</h3>
          <div className="form-grid">
            <Field label="Brand name *" value={brandName} onChange={setBrandName} />
            <div className="field">
              <label>Spice / Masala</label>
              <select value={product} onChange={(e) => setProduct(e.target.value)}>
                {purchasableProducts.map((p) => (
                  <option key={p.id} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Packaging format</label>
              <select value={packaging} onChange={(e) => setPackaging(e.target.value)}>
                <option value="Glass Jar">Glass Jar</option>
                <option value="Stand-up Pouch">Stand-up Pouch</option>
                <option value="Bulk Sachet">Bulk Sachet</option>
                <option value="Tin Canister">Tin Canister</option>
              </select>
            </div>
            <div className="field">
              <label>Label finish</label>
              <select value={finish} onChange={(e) => setFinish(e.target.value)}>
                <option value="Matte Kraft">Matte Kraft</option>
                <option value="Gloss Foil">Gloss Foil</option>
                <option value="Embossed Gold">Embossed Gold</option>
              </select>
            </div>
            <Field label="Package size" value={packSize} onChange={setPackSize} />
            <Field label="Estimated quantity" value={qty} onChange={setQty} />
            <div className="field">
              <label>Upload label artwork</label>
              <label className="upload-btn">
                <ImagePlus size={15} /> {artwork ? 'Artwork uploaded' : 'Upload artwork'}
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={handleArtwork}
                />
              </label>
            </div>
            <div className="field wide">
              <label>Branding instructions</label>
              <textarea
                rows="2"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Finish, barcode, FSSAI / nutrition panel notes..."
              />
            </div>
          </div>
          <button type="button" className="btn primary" onClick={submitEnquiry}>
            Submit private-label enquiry <ArrowRight size={16} />
          </button>
        </div>
      </div>

      {enquiries.length > 0 && (
        <div style={{ marginTop: 24 }}>
          <h3>Your Private-Label Enquiries</h3>
          {enquiries.map((e) => (
            <div className="order-card" key={e.id}>
              <div>
                <span className="eyebrow num-tabular">{e.id}</span>
                <h3>{e.brandName} · {e.product}</h3>
                <span className="muted tiny">
                  {e.packaging} ({e.packSize}) · {e.qty}
                </span>
              </div>
              <span className="pill-badge">{e.status}</span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export function InventoryPage({ inventory, setInventory, add, setToast }) {
  const [search, setSearch] = useState('');
  const [cat, setCat] = useState('All');
  const [warehouse, setWarehouse] = useState('Main Warehouse');
  const [history, setHistory] = useState(() =>
    JSON.parse(localStorage.getItem('blendsy-inventory-history') || '[]')
  );

  const categories = useMemo(
    () => ['All', ...new Set(purchasableProducts.map((p) => p.kind))],
    []
  );

  const enriched = useMemo(() => {
    return purchasableProducts
      .map((p) => {
        const rec = inventory.find((r) => r.id === p.id);
        return {
          ...p,
          available: rec?.available ?? '',
          reserved: rec?.reserved ?? '',
          reorderAt: rec?.reorderAt ?? 5,
        };
      })
      .filter(
        (p) =>
          (cat === 'All' || p.kind === cat) &&
          `${p.name} ${p.kind}`.toLowerCase().includes(search.toLowerCase())
      );
  }, [cat, inventory, search]);

  const updateStock = (id, field, value) => {
    const exists = inventory.some((r) => r.id === id);
    const prod = purchasableProducts.find((p) => p.id === id);
    const next = exists
      ? inventory.map((row) => (row.id === id ? { ...row, [field]: value } : row))
      : [...inventory, { id, name: prod?.name || '', available: '', reserved: '', reorderAt: 5, [field]: value }];
    setInventory(next);
    localStorage.setItem('blendsy-inventory', JSON.stringify(next));
    const log = [
      {
        id: 'LOG-' + Date.now().toString().slice(-4),
        item: prod?.name || `SKU #${id}`,
        warehouse,
        value: `${value || '0'} kg`,
        time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      },
      ...history,
    ].slice(0, 12);
    setHistory(log);
    localStorage.setItem('blendsy-inventory-history', JSON.stringify(log));
  };

  return (
    <>
      <PageIntro
        eyebrow="STOCK & PROCUREMENT"
        title="B2B Inventory"
        desc="Inspect MOQ, bulk rates, quantity discounts and add wholesale stock directly to your business order."
      />
      <div className="inventory-note">
        <Boxes size={20} />
        <div>
          <b>Local inventory planning workspace (live ERP sync not connected)</b>
          <p>
            Search and filter products, enter local stock levels to preview low-stock alerts, or
            add MOQ batches directly to your B2B cart.
          </p>
        </div>
      </div>

      <div className="catalog-tools">
        <div className="tools-top">
          <div className="searchbox">
            <Search size={17} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search inventory products..."
              aria-label="Search inventory"
            />
          </div>
          <label className="inline-select">
            <span>Warehouse</span>
            <select value={warehouse} onChange={(e) => setWarehouse(e.target.value)}>
              <option>Main Warehouse</option>
              <option>Central Distribution Hub</option>
              <option>Cold Storage Unit</option>
            </select>
          </label>
        </div>
        <div className="chips">
          {categories.map((c) => (
            <button
              type="button"
              key={c}
              className={cat === c ? 'chip active' : 'chip'}
              onClick={() => setCat(c)}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      <div className="table-card">
        <div className="table-head">
          <b>Product</b>
          <b>Available (kg)</b>
          <b>MOQ &amp; Bulk Rate</b>
          <b>Status</b>
          <b />
        </div>
        {enriched.map((row) => {
          const avail = row.available === '' ? null : Number(row.available);
          const low = avail !== null && avail <= Number(row.reorderAt || 5);
          const moq = getMoqKg(row);
          const rate = getBulkRatePerKg(row);
          return (
            <div className="table-row" key={row.id}>
              <div className="table-product">
                <ProductArt product={row} />
                <div>
                  <b>{row.name}</b>
                  <span className="muted tiny" style={{ display: 'block' }}>
                    {row.kind} · Batch BL-{2600 + row.id} · Exp Nov 2027
                  </span>
                </div>
              </div>
              <input
                type="number"
                min="0"
                placeholder="Not set"
                value={row.available}
                onChange={(e) => updateStock(row.id, 'available', e.target.value)}
                aria-label={`Available stock for ${row.name}`}
              />
              <span className="num-tabular">
                MOQ {moq} kg · {money(rate)}/kg
              </span>
              <span className={low ? 'er' : 'muted'}>
                {avail === null ? 'Not connected' : low ? 'Low stock' : 'In stock'}
              </span>
              <button
                type="button"
                className="small-add"
                onClick={() => {
                  add({ ...row, unit: '1 kg bulk', price: rate }, moq);
                  setToast(`Added ${moq} kg ${row.name} to business order.`);
                }}
              >
                <Plus size={14} /> Add order
              </button>
            </div>
          );
        })}
      </div>

      {history.length > 0 && (
        <section style={{ marginTop: 22 }}>
          <div className="section-head">
            <div>
              <span className="eyebrow">STOCK AUDIT LOG</span>
              <h2>Recent stock adjustments</h2>
            </div>
          </div>
          {history.slice(0, 5).map((h) => (
            <div className="order-card" key={h.id}>
              <div>
                <b>{h.item}</b>
                <span className="muted tiny" style={{ display: 'block' }}>
                  {h.warehouse} · Updated to {h.value}
                </span>
              </div>
              <span className="muted tiny num-tabular">{h.time}</span>
            </div>
          ))}
        </section>
      )}
    </>
  );
}

export function B2BOrdersPage({ orders, go, onReorder, setToast }) {
  const [payFilter, setPayFilter] = useState('All');
  const totalBilled = orders.reduce((s, o) => s + (Number(o.total) || 0), 0);
  const outstanding = orders
    .filter((o) => o.paymentState === 'To Pay')
    .reduce((s, o) => s + (Number(o.total) || 0), 0);
  const paidTotal = Math.max(0, totalBilled - outstanding);
  const filtered = orders.filter((o) =>
    payFilter === 'All'
      ? true
      : payFilter === 'Pending'
      ? o.paymentState === 'To Pay'
      : o.paymentState !== 'To Pay'
  );

  return (
    <>
      <PageIntro
        eyebrow="PROCUREMENT, PAYMENTS & INVOICES"
        title="Orders and invoices."
        desc="Track wholesale deliveries, inspect payment history, monitor outstanding balances, and download GST invoices."
      />
      <div className="metric-grid" style={{ marginBottom: 18 }}>
        <Metric label="Total billed" value={money(totalBilled)} tone="juniper" />
        <Metric label="Paid amount" value={money(paidTotal)} tone="cardamom" />
        <Metric label="Outstanding balance" value={money(outstanding)} tone="sumac" />
        <Metric label="Total orders" value={orders.length} tone="saffron" />
      </div>
      <div className="chips" style={{ marginBottom: 14 }}>
        {['All', 'Paid', 'Pending'].map((f) => (
          <button
            key={f}
            type="button"
            className={payFilter === f ? 'chip active' : 'chip'}
            onClick={() => setPayFilter(f)}
          >
            {f}
          </button>
        ))}
      </div>
      {filtered.length ? (
        filtered.map((o) => (
          <div className="order-card" key={o.id}>
            <div>
              <span className="eyebrow num-tabular">{o.id}</span>
              <h3>
                {o.items.length} line items ·{' '}
                {o.unpricedCount > 0 ? 'Pending quotation' : money(o.total)}
              </h3>
              <span className="muted num-tabular">
                {o.date} · {o.paymentMethod || 'Demo'} · Delivery: {o.deliveryStatus || 'Order Placed'}
              </span>
            </div>
            <span className="status">
              <i /> {o.paymentStatus || o.status}
            </span>
            <div className="order-actions">
              <button type="button" className="btn light sm" onClick={() => onReorder(o)}>
                Reorder
              </button>
              <button
                type="button"
                className="text-link"
                onClick={() => setToast(`GST Invoice ${o.id} downloaded (demo).`)}
              >
                Invoice <Download size={15} />
              </button>
            </div>
          </div>
        ))
      ) : (
        <Empty
          title="No orders recorded"
          desc="Your wholesale procurement orders and invoice history will appear here."
          action="Browse catalogue"
          onAction={() => go('Wholesale catalogue')}
        />
      )}
    </>
  );
}

export function BusinessProfilePage({ business, setBusiness, setToast }) {
  const [docs, setDocs] = useState(() =>
    JSON.parse(localStorage.getItem('blendsy-b2b-docs') || '[]')
  );
  const [team, setTeam] = useState(() =>
    JSON.parse(
      localStorage.getItem('blendsy-b2b-team') ||
        JSON.stringify([{ id: 'tm-1', name: business.contact || 'Primary Buyer', role: 'Procurement Lead', email: business.email || 'buyer@business.com' }])
    )
  );
  const [memberName, setMemberName] = useState('');
  const [memberRole, setMemberRole] = useState('Operations Buyer');

  const uploadDoc = (docType, e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const next = [{ id: 'DOC-' + Date.now().toString().slice(-4), type: docType, fileName: f.name, status: 'Uploaded (Pending Backend Verification)' }, ...docs];
    setDocs(next);
    localStorage.setItem('blendsy-b2b-docs', JSON.stringify(next));
    setToast(`${docType} attached locally.`);
  };

  const addMember = () => {
    if (!memberName.trim()) return;
    const next = [...team, { id: 'tm-' + Date.now(), name: memberName.trim(), role: memberRole, email: '' }];
    setTeam(next);
    localStorage.setItem('blendsy-b2b-team', JSON.stringify(next));
    setMemberName('');
    setToast('Team member added.');
  };

  return (
    <>
      <PageIntro
        eyebrow="BUSINESS ACCOUNT & VERIFICATION"
        title="Your business details."
        desc="Manage business registration, KYC verification documents, organisation info and procurement team."
      />
      <div className="inventory-note" style={{ marginBottom: 18 }}>
        <Building2 size={20} />
        <div>
          <b>Verification Status: {business.gstin ? 'GSTIN Entered — Pending Backend KYC Review' : 'Unverified Sandbox Account'}</b>
          <p>Upload FSSAI / GST registration documents below. Automated verification activates once backend KYC is connected.</p>
        </div>
      </div>
      <div className="form-card">
        <div className="form-grid">
          <Field
            label="Business name"
            value={business.name}
            onChange={(v) => setBusiness({ ...business, name: v })}
          />
          <Field
            label="Business type"
            value={business.type}
            onChange={(v) => setBusiness({ ...business, type: v })}
          />
          <Field
            label="Contact person"
            placeholder="Full name"
            value={business.contact}
            onChange={(v) => setBusiness({ ...business, contact: v })}
          />
          <Field
            label="Business email"
            placeholder="name@business.com"
            value={business.email}
            onChange={(v) => setBusiness({ ...business, email: v })}
          />
          <Field
            label="Phone"
            placeholder="Mobile number"
            value={business.phone}
            onChange={(v) => setBusiness({ ...business, phone: v })}
          />
          <Field
            label="GSTIN (optional)"
            placeholder="GST identification number"
            value={business.gstin}
            onChange={(v) => setBusiness({ ...business, gstin: v })}
          />
          <div className="field wide">
            <label>Business address</label>
            <textarea
              rows="3"
              placeholder="Registered / delivery address"
              value={business.address || ''}
              onChange={(e) => setBusiness({ ...business, address: e.target.value })}
            />
          </div>
        </div>
        <button
          type="button"
          className="btn primary"
          onClick={() => {
            localStorage.setItem('blendsy-business', JSON.stringify(business));
            setToast('Business profile saved locally');
          }}
        >
          Save business profile <Check size={16} />
        </button>
      </div>

      <div className="b2b-card-grid" style={{ marginTop: 20 }}>
        <div className="form-card">
          <h3>Company Documents</h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
            {['GST Certificate', 'FSSAI License', 'Incorporation Cert'].map((d) => (
              <label key={d} className="upload-btn">
                <ImagePlus size={14} /> Upload {d}
                <input type="file" style={{ display: 'none' }} onChange={(e) => uploadDoc(d, e)} />
              </label>
            ))}
          </div>
          {docs.length === 0 ? (
            <p className="muted tiny">No documents uploaded yet.</p>
          ) : (
            docs.map((d) => (
              <div key={d.id} className="b2b-ratio-row">
                <span>{d.type} ({d.fileName})</span>
                <b className="tiny">{d.status}</b>
              </div>
            ))
          )}
        </div>

        <div className="form-card">
          <h3>Procurement Team</h3>
          <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
            <input
              type="text"
              placeholder="Team member name"
              value={memberName}
              onChange={(e) => setMemberName(e.target.value)}
              style={{ flex: 1, minWidth: 140, minHeight: 38, padding: '6px 10px', borderRadius: 8, border: '1px solid var(--line)' }}
            />
            <select
              value={memberRole}
              onChange={(e) => setMemberRole(e.target.value)}
              style={{ minHeight: 38, padding: '6px 10px', borderRadius: 8, border: '1px solid var(--line)' }}
            >
              <option>Procurement Lead</option>
              <option>Operations Buyer</option>
              <option>Quality Manager</option>
              <option>Finance / Accounts</option>
            </select>
            <button type="button" className="btn light sm" onClick={addMember}>
              <Plus size={14} /> Add
            </button>
          </div>
          {team.map((m) => (
            <div key={m.id} className="b2b-ratio-row">
              <span><b>{m.name}</b> · {m.role}</span>
              <span className="muted tiny">{m.email || 'Active'}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
