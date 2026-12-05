import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FastForward,
  FlaskConical,
  Minus,
  Package,
  Plus,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { money, purchasableProducts } from '../data/catalog';
import { AnimatedIcon } from './SharedUI';

export const BLEND_PACKAGES = [
  {
    id: 'pkg-glass-100',
    name: 'Signature Glass Jar',
    size: '100 g',
    capacity: 100,
    material: 'Borosilicate Glass + Cork Lid',
    price: 149,
    image: '/products/belndsy_jar-removebg-preview.png',
  },
  {
    id: 'pkg-pouch-250',
    name: 'Aroma-Lock Stand-Up Pouch',
    size: '250 g',
    capacity: 250,
    material: 'Kraft & Foil Barrier',
    price: 199,
    image: '/products/belndsy_pouch-removebg-preview.png',
  },
  {
    id: 'pkg-reserve-500',
    name: "Chef's Reserve Jar",
    size: '500 g',
    capacity: 500,
    material: 'Airtight Heavy Glass',
    price: 399,
    image: '/products/belndsy jar.jpeg',
  },
];

const LABEL_STYLES = ['Warm Cream', 'Kraft Heritage', 'Spice Red'];
const GRIND_MODES = ['Coarse', 'Medium', 'Fine'];

export function BlendLabFlow({
  mode,
  onOrderNow,
  onSaveBlend,
  setToast,
}) {
  const [stage, setStage] = useState(1); // 1: Package+Ingredients, 2: Blending Anim, 3: Customise, 4: Final Preview
  const [selectedPkg, setSelectedPkg] = useState(BLEND_PACKAGES[0]);
  const [catFilter, setCatFilter] = useState('All');
  const [selectedIngredients, setSelectedIngredients] = useState([
    { id: 7, name: 'Turmeric Powder', grams: 25, image: '/products/turmeric powder.png' },
    { id: 1, name: 'Cumin Powder', grams: 25, image: '/products/cumin powder.png' },
  ]);
  const [blendName, setBlendName] = useState('My Signature Masala');
  const [grindMode, setGrindMode] = useState('Medium');
  const [labelStyle, setLabelStyle] = useState('Warm Cream');
  const [batchQty, setBatchQty] = useState(1);
  const [show3DModal, setShow3DModal] = useState(false);
  const [addingAnim, setAddingAnim] = useState(null); // { id, name, image, key }

  // Guard against duplicate auto-advance from Stage 2
  const stage2DoneRef = useRef(false);
  const animTimerRef = useRef(null);

  const ingredientLibrary = purchasableProducts.filter((p) =>
    ['Whole Spices', 'Ground Spices', 'Signature Masalas'].includes(p.kind)
  );
  const visibleIngredients = ingredientLibrary.filter(
    (p) => catFilter === 'All' || p.kind === catFilter
  );

  const totalGrams = selectedIngredients.reduce((s, x) => s + x.grams, 0);
  const customisationCharge = Math.round(totalGrams * 0.6);
  const unitPrice = selectedPkg.price + customisationCharge;
  const finalPrice = unitPrice * batchQty;

  const triggerAddAnimation = (spice) => {
    if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
    setAddingAnim({ id: spice.id, name: spice.name, image: spice.image, key: Date.now() });
    animTimerRef.current = window.setTimeout(() => {
      setAddingAnim(null);
    }, 1150);
  };

  useEffect(() => {
    return () => {
      if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
    };
  }, []);

  const toggleIngredient = (p) => {
    setSelectedIngredients((old) => {
      if (old.some((x) => x.id === p.id)) {
        return old.filter((x) => x.id !== p.id);
      }
      triggerAddAnimation(p);
      return [...old, { id: p.id, name: p.name, grams: 20, image: p.image }];
    });
  };

  const updateGrams = (id, delta) => {
    setSelectedIngredients((old) =>
      old.map((x) =>
        x.id === id ? { ...x, grams: Math.max(5, Math.min(250, x.grams + delta)) } : x
      )
    );
  };

  const removeIngredient = (id) => {
    setSelectedIngredients((old) => old.filter((x) => x.id !== id));
  };

  const startBlendingStage = () => {
    if (!selectedPkg) {
      setToast('Select a package to continue.');
      return;
    }
    if (selectedIngredients.length === 0) {
      setToast('Select at least one spice ingredient.');
      return;
    }
    stage2DoneRef.current = false;
    setStage(2);
  };

  const advanceFromBlending = () => {
    if (stage2DoneRef.current) return;
    stage2DoneRef.current = true;
    setStage(3);
  };

  // Auto-advance Stage 2 naturally after 2.6s (never blocks user; Skip is immediate)
  useEffect(() => {
    if (stage !== 2) return undefined;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(
      () => advanceFromBlending(),
      reduced ? 400 : 2600
    );
    return () => window.clearTimeout(timer);
  }, [stage]);

  const handleOrderNow = () => {
    const ingredientsWithPct = selectedIngredients.map((i) => ({
      ...i,
      pct: totalGrams > 0 ? Math.round((i.grams / totalGrams) * 100) : 0,
    }));
    const customItem = {
      id: `blend-${Date.now()}`,
      name: blendName.trim() || 'Custom Blendsy Masala',
      kind: 'Custom Blend',
      custom: true,
      packageName: selectedPkg.name,
      packageSize: selectedPkg.size,
      packageMaterial: selectedPkg.material,
      unit: `${selectedPkg.size} · ${selectedPkg.name}`,
      image: selectedPkg.image,
      ingredients: ingredientsWithPct,
      totalGrams,
      grindMode,
      labelStyle,
      packagePrice: selectedPkg.price,
      customisationCharge,
      price: unitPrice,
      inStock: true,
    };
    onSaveBlend?.(customItem);
    onOrderNow(customItem, batchQty);
  };

  return (
    <div className="blend-lab-shell">
      <div className="blend-page-head">
        <div>
          <span className="eyebrow">
            {mode === 'B2B' ? 'B2B FORMULATION LAB' : 'THE BLEND LAB'}
          </span>
          <h1>
            {mode === 'B2B'
              ? 'Build a custom blend for your business.'
              : 'Craft your signature blend.'}
          </h1>
        </div>
        <button
          type="button"
          className="btn light sm"
          onClick={() => setShow3DModal((s) => !s)}
        >
          <FlaskConical size={15} /> {show3DModal ? 'Close 3D Jar View' : 'Open 3D Jar View'}
        </button>
      </div>

      {/* Stage Stepper */}
      <div className="checkout-steps num-tabular" role="tablist" aria-label="Blend Lab stages">
        {[
          [1, '1. Package & Ingredients'],
          [2, '2. Blending'],
          [3, '3. Customise'],
          [4, '4. Final Preview'],
        ].map(([num, label]) => (
          <button
            key={num}
            type="button"
            className={`checkout-step ${stage === num ? 'active' : stage > num ? 'done' : ''}`}
            onClick={() => {
              if (num === 2) startBlendingStage();
              else if (selectedIngredients.length > 0 || num === 1) setStage(num);
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Optional 3D HTML Blend Lab Drawer (preserves public/blend-lab.html without nesting it as the default page) */}
      {show3DModal && (
        <div className="studio-frame" style={{ marginBottom: 24 }}>
          <iframe title="Blendsy 3D Blend Lab" src="/blend-lab.html" />
        </div>
      )}

      {/* SECTION 1 — PACKAGE SELECTION + ADDED ITEMS IN GRAMS + INGREDIENT SELECTION */}
      {stage === 1 && (
        <div className="lab-stage">
          <section className="lab-card" aria-label="Choose Your Package">
            <div className="lab-section-title">
              <Package size={18} />
              <h2>Choose Your Package</h2>
            </div>
            <div className="pkg-grid pkg-horizontal-row" data-testid="spice-lab-package-row">
              {BLEND_PACKAGES.map((pkg) => {
                const active = selectedPkg.id === pkg.id;
                return (
                  <button
                    type="button"
                    key={pkg.id}
                    className={`pkg-card pkg-compact-card ${active ? 'selected' : ''}`}
                    onClick={() => setSelectedPkg(pkg)}
                    aria-pressed={active}
                  >
                    <img src={pkg.image} alt={pkg.name} />
                    <div className="pkg-info">
                      <b>{pkg.name}</b>
                      <span className="muted tiny">
                        {pkg.size} · Up to {pkg.capacity} g
                      </span>
                      <span className="muted tiny">{pkg.material}</span>
                      <strong className="num-tabular">{money(pkg.price)}</strong>
                    </div>
                    {active && (
                      <span className="pkg-check" aria-label="Selected">
                        <Check size={14} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* ADDED ITEMS IN GRAMS + LIVE INGREDIENT POUR ANIMATION */}
          <section className="lab-card lab-added-grams-card" aria-label="Added Items in Grams" data-testid="added-items-grams">
            <div className="lab-added-header">
              <div>
                <h2 style={{ margin: 0 }}>Added Items in Grams</h2>
                <p className="muted tiny" style={{ margin: '4px 0 0' }}>
                  Adjust gram quantities live or remove spices before blending.
                </p>
              </div>
              <div className="lab-blend-jar-stage" aria-live="polite">
                <div className={`lab-jar-vessel ${addingAnim ? 'is-receiving' : ''}`}>
                  <img src={selectedPkg.image} alt={selectedPkg.name} className="lab-jar-vessel-img" />
                  {addingAnim && (
                    <div key={addingAnim.key} className="lab-spice-drop-anim" data-testid="spice-add-animation">
                      <img src={addingAnim.image} alt={addingAnim.name} />
                      <span>+{addingAnim.name}</span>
                    </div>
                  )}
                </div>
                <div className="lab-total-weight-pill num-tabular" data-testid="total-blend-weight">
                  <span>Total Blend Weight</span>
                  <strong>{totalGrams} g</strong>
                  <small>{money(unitPrice)} / jar</small>
                </div>
              </div>
            </div>

            {selectedIngredients.length === 0 ? (
              <div className="lab-added-empty">
                No spices added yet. Choose ingredients below to begin building your blend.
              </div>
            ) : (
              <div className="lab-added-list">
                {selectedIngredients.map((item) => {
                  const pct = totalGrams > 0 ? Math.round((item.grams / totalGrams) * 100) : 0;
                  return (
                    <div className="lab-added-row" key={item.id} data-testid={`added-row-${item.id}`}>
                      <img src={item.image} alt={item.name} />
                      <div className="lab-added-info">
                        <b>{item.name}</b>
                        <span className="muted tiny num-tabular">{pct}% of blend</span>
                      </div>
                      <div className="lab-ing-controls">
                        <div className="qty-control">
                          <button
                            type="button"
                            aria-label={`Decrease ${item.name} grams`}
                            onClick={() => updateGrams(item.id, -5)}
                          >
                            <Minus size={13} />
                          </button>
                          <b className="num-tabular">{item.grams} g</b>
                          <button
                            type="button"
                            aria-label={`Increase ${item.name} grams`}
                            onClick={() => updateGrams(item.id, 5)}
                          >
                            <Plus size={13} />
                          </button>
                        </div>
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={`Remove ${item.name} from blend`}
                          onClick={() => removeIngredient(item.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="lab-card">
            <div className="lab-section-title">
              <SlidersHorizontal size={18} />
              <h2>Select Spice Ingredients</h2>
            </div>

            <div className="chips" style={{ marginBottom: 14 }}>
              {['All', 'Whole Spices', 'Ground Spices', 'Signature Masalas'].map((c) => (
                <button
                  type="button"
                  key={c}
                  className={catFilter === c ? 'chip active' : 'chip'}
                  onClick={() => setCatFilter(c)}
                >
                  {c}
                </button>
              ))}
            </div>

            <div className="lab-ingredient-grid">
              {visibleIngredients.map((p) => {
                const picked = selectedIngredients.find((x) => x.id === p.id);
                return (
                  <article
                    key={p.id}
                    className={`lab-ing-card ${picked ? 'selected' : ''}`}
                  >
                    <img src={p.image} alt={p.name} loading="lazy" />
                    <div className="lab-ing-copy">
                      <b>{p.name}</b>
                      <span className="muted tiny">{p.note}</span>
                    </div>
                    {picked ? (
                      <div className="lab-ing-controls">
                        <div className="qty-control">
                          <button
                            type="button"
                            aria-label={`Decrease ${p.name}`}
                            onClick={() => updateGrams(p.id, -5)}
                          >
                            <Minus size={13} />
                          </button>
                          <b className="num-tabular">{picked.grams}g</b>
                          <button
                            type="button"
                            aria-label={`Increase ${p.name}`}
                            onClick={() => updateGrams(p.id, 5)}
                          >
                            <Plus size={13} />
                          </button>
                        </div>
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={`Remove ${p.name}`}
                          onClick={() => removeIngredient(p.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="btn light sm"
                        onClick={() => toggleIngredient(p)}
                      >
                        <Plus size={14} /> Add
                      </button>
                    )}
                  </article>
                );
              })}
            </div>

            {/* Selected Summary Bar */}
            <div className="lab-summary-bar">
              <div className="num-tabular">
                <b>{selectedPkg.name}</b> ({selectedPkg.size}) ·{' '}
                <b>{selectedIngredients.length}</b> ingredients · <b>{totalGrams} g</b>
              </div>
              <button
                type="button"
                className="btn primary"
                disabled={selectedIngredients.length === 0}
                onClick={startBlendingStage}
              >
                Next: Blend Ingredients <ArrowRight size={16} />
              </button>
            </div>
          </section>
        </div>
      )}

      {/* SECTION 2 — BLENDING ANIMATION (AUTO-RUNS WITH IMMEDIATE SKIP) */}
      {stage === 2 && (
        <section className="lab-card lab-blending-stage" aria-label="Blending animation">
          <AnimatedIcon src="/animated icon/blend lab.mp4" fallback={FlaskConical} size={96} active />
          <span className="eyebrow">BLENDING IN PROGRESS</span>
          <h2>Mixing your {selectedIngredients.length} selected spices...</h2>
          <p className="muted">
            Combining{' '}
            {selectedIngredients.map((i) => `${i.name} (${i.grams}g)`).join(', ')} for your{' '}
            {selectedPkg.name}.
          </p>
          <div className="blend-progress-bar" aria-hidden="true">
            <i />
          </div>
          <div style={{ display: 'flex', gap: 12, marginTop: 18 }}>
            <button
              type="button"
              className="btn primary"
              onClick={advanceFromBlending}
            >
              <FastForward size={16} /> Skip Animation
            </button>
            <button
              type="button"
              className="btn light"
              onClick={() => setStage(1)}
            >
              Back
            </button>
          </div>
        </section>
      )}

      {/* SECTION 3 — BLEND CUSTOMISATION */}
      {stage === 3 && (
        <div className="lab-stage">
          <div className="lab-custom-grid">
            <section className="lab-card">
              <h2>Adjust Proportions &amp; Quantities</h2>
              <p className="muted tiny" style={{ marginBottom: 14 }}>
                Fine-tune each spice in grams. Proportions update live.
              </p>
              <div className="lab-prop-list">
                {selectedIngredients.map((item) => {
                  const pct = totalGrams > 0 ? Math.round((item.grams / totalGrams) * 100) : 0;
                  return (
                    <div className="lab-prop-row" key={item.id}>
                      <img src={item.image} alt={item.name} />
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <b>{item.name}</b>
                          <span className="num-tabular">
                            {item.grams} g ({pct}%)
                          </span>
                        </div>
                        <input
                          type="range"
                          min="5"
                          max="150"
                          step="5"
                          value={item.grams}
                          aria-label={`Grams for ${item.name}`}
                          onChange={(e) =>
                            setSelectedIngredients((old) =>
                              old.map((x) =>
                                x.id === item.id ? { ...x, grams: Number(e.target.value) } : x
                              )
                            )
                          }
                          style={{ width: '100%' }}
                        />
                      </div>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Remove ${item.name}`}
                        onClick={() => removeIngredient(item.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="lab-card">
              <h2>Personalise Your Blend</h2>
              <div className="field" style={{ marginBottom: 14 }}>
                <label>Blend Name</label>
                <input
                  value={blendName}
                  onChange={(e) => setBlendName(e.target.value)}
                  placeholder="Name your signature masala"
                />
              </div>

              <div className="field" style={{ marginBottom: 14 }}>
                <label>Grind Texture</label>
                <div className="chips" style={{ marginTop: 4 }}>
                  {GRIND_MODES.map((m) => (
                    <button
                      type="button"
                      key={m}
                      className={grindMode === m ? 'chip active' : 'chip'}
                      onClick={() => setGrindMode(m)}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field" style={{ marginBottom: 14 }}>
                <label>Label Style</label>
                <div className="chips" style={{ marginTop: 4 }}>
                  {LABEL_STYLES.map((st) => (
                    <button
                      type="button"
                      key={st}
                      className={labelStyle === st ? 'chip active' : 'chip'}
                      onClick={() => setLabelStyle(st)}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="lab-live-preview">
                <img src={selectedPkg.image} alt={selectedPkg.name} />
                <div>
                  <span className="eyebrow">LIVE LABEL PREVIEW</span>
                  <h3>{blendName || 'My Signature Masala'}</h3>
                  <span className="muted tiny num-tabular">
                    {selectedPkg.name} ({selectedPkg.size}) · {grindMode} grind · {labelStyle}
                  </span>
                </div>
              </div>
            </section>
          </div>

          <div className="lab-summary-bar">
            <button type="button" className="btn light" onClick={() => setStage(1)}>
              <ArrowLeft size={15} /> Back to Ingredients
            </button>
            <button
              type="button"
              className="btn primary"
              disabled={selectedIngredients.length === 0}
              onClick={() => setStage(4)}
            >
              Next: Final Preview <ArrowRight size={16} />
            </button>
          </div>
        </div>
      )}

      {/* SECTION 4 — FINAL PRODUCT PREVIEW */}
      {stage === 4 && (
        <section className="lab-card lab-final-preview">
          <div className="lab-final-grid">
            <div className="lab-final-visual">
              <img src={selectedPkg.image} alt={blendName} />
              <div className="lab-final-badge">{labelStyle}</div>
            </div>
            <div className="lab-final-details">
              <span className="eyebrow">FINAL PRODUCT PREVIEW</span>
              <h2>{blendName || 'My Signature Masala'}</h2>
              <p className="muted">
                {selectedPkg.name} · {selectedPkg.size} · {selectedPkg.material} · {grindMode} grind
              </p>

              <div className="lab-final-ingredients">
                <b>Composition ({totalGrams} g total):</b>
                <ul>
                  {selectedIngredients.map((i) => {
                    const pct = totalGrams > 0 ? Math.round((i.grams / totalGrams) * 100) : 0;
                    return (
                      <li key={i.id} className="num-tabular">
                        {i.name} — {i.grams} g ({pct}%)
                      </li>
                    );
                  })}
                </ul>
              </div>

              <div className="lab-final-qty-price num-tabular">
                <div className="qty-control">
                  <button
                    type="button"
                    aria-label="Decrease pack quantity"
                    onClick={() => setBatchQty((q) => Math.max(1, q - 1))}
                  >
                    <Minus size={14} />
                  </button>
                  <b>{batchQty}</b>
                  <button
                    type="button"
                    aria-label="Increase pack quantity"
                    onClick={() => setBatchQty((q) => q + 1)}
                  >
                    <Plus size={14} />
                  </button>
                </div>
                <div>
                  <span className="muted tiny" style={{ display: 'block' }}>
                    Final price (incl. package &amp; custom blend)
                  </span>
                  <strong style={{ fontSize: 22 }}>{money(finalPrice)}</strong>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 18 }}>
                <button type="button" className="btn light" onClick={() => setStage(3)}>
                  <ArrowLeft size={15} /> Back to Edit
                </button>
                <button type="button" className="btn primary" onClick={handleOrderNow}>
                  Order Now <ArrowRight size={16} />
                </button>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
