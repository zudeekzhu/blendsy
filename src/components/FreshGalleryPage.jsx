import React from 'react';
import { money, purchasableProducts } from '../data/catalog';

const BENTO_JOURNEY_TILES = [
  {
    id: 'plants-growing',
    category: 'Plants Growing',
    title: 'Shaded Cardamom & Pepper Forests',
    desc: 'Cardamom clumps thrive under Western Ghats shade while black pepper vines climb tall forest trees.',
    image: '/images/fresh-gallery/cardamom-pepper-forest.jpg',
    alt: 'Blendsy spice plants growing in shaded green forest plantation',
    span: 'bento-span-7 bento-tall',
  },
  {
    id: 'spice-cultivation',
    category: 'Spice Cultivation',
    title: 'Sun-Warmed Chilli Fields',
    desc: 'Crimson chillies ripen slowly in open red-earth rows, deepening colour and natural warmth.',
    image: '/images/fresh-gallery/growing-chilli-field.jpg',
    alt: 'Red and green chilli cultivation in fertile red-earth rows',
    span: 'bento-span-5 bento-tall',
  },
  {
    id: 'harvest-session',
    category: 'Harvesting Session',
    title: 'Hand-Picking Ripe Red Chillies',
    desc: 'Farmers select fully crimson pods by hand across multiple passes at peak harvest ripeness.',
    image: '/images/fresh-gallery/harvest-chilli-woman.png',
    alt: 'Farmer hand-picking fresh ripe red chillies into a harvest cloth',
    span: 'bento-span-6 bento-feature',
    testId: 'harvest-session-card',
  },
  {
    id: 'picking-fresh',
    category: 'Picking Fresh Spices',
    title: 'Lifting Golden Turmeric Roots',
    desc: 'Broad green leaves shelter golden rhizomes underground for nine months before harvest.',
    image: '/images/fresh-gallery/harvest-turmeric-roots.jpg',
    alt: 'Freshly lifted golden turmeric rhizomes held above rich dark soil',
    span: 'bento-span-6 bento-feature',
  },
  {
    id: 'harvest-baskets',
    category: 'Harvesting Session',
    title: 'Woven Baskets in the Sun',
    desc: 'Freshly picked chillies move straight from sunlit rows into breathable woven baskets.',
    image: '/images/fresh-gallery/harvest-chilli-baskets.jpg',
    alt: 'Women farmers collecting freshly picked chillies in woven baskets',
    span: 'bento-span-4 bento-med',
  },
  {
    id: 'cardamom-grove',
    category: 'Spice Cultivation',
    title: 'Monsoon Cardamom Groves',
    desc: 'Terraced paths wind through towering aromatic stalks where emerald pods form near the earth.',
    image: '/images/fresh-gallery/cardamom-grove-walk.jpg',
    alt: 'Farmer walking through tall green cardamom plantation rows',
    span: 'bento-span-4 bento-med',
  },
  {
    id: 'turmeric-field-check',
    category: 'Picking Fresh Spices',
    title: 'Field-Side Turmeric Inspection',
    desc: 'Whole rhizome clusters are examined right in the field for deep golden colour and aroma.',
    image: '/images/fresh-gallery/turmeric-inspection.jpg',
    alt: 'Farmer inspecting freshly dug golden turmeric clusters in the field',
    span: 'bento-span-4 bento-med',
  },
];

const BENTO_RAW_AND_CRAFT = [
  {
    id: 'raw-chillies',
    category: 'Raw Spices',
    title: 'Sun-Ripened Red Chillies',
    desc: 'Glossy crimson skins carrying bright fruitiness and clean, layered heat.',
    image: '/products/chilli raw picture.webp',
    alt: 'Close-up of raw red chillies',
    span: 'bento-span-5 bento-med',
  },
  {
    id: 'raw-pepper',
    category: 'Raw Spices',
    title: 'Malabar Black Peppercorns',
    desc: 'Wrinkled sun-cured berries bursting with sharp, citrusy volatile oils.',
    image: '/products/image-15.jpg',
    alt: 'Close-up texture of whole black peppercorns',
    span: 'bento-span-3 bento-med',
  },
  {
    id: 'raw-cardamom',
    category: 'Raw Spices',
    title: 'Whole Green Cardamom',
    desc: 'Plump emerald pods enclosing sweet, camphor-bright seeds.',
    image: '/products/elachim-transparent-background_1085577-59732.jpg',
    alt: 'Whole green cardamom pods',
    span: 'bento-span-4 bento-med',
  },
  {
    id: 'processing',
    category: 'Spice Processing',
    title: 'Sorting, Sun-Drying & Roasting',
    desc: 'Whole spices are cleaned, sorted, and gently toasted to awaken essential oils without scorching.',
    image: '/products/image-14.jpg',
    alt: 'Sorted vibrant whole spices and spice mounds ready for roasting',
    span: 'bento-span-7 bento-feature',
  },
  {
    id: 'powders',
    category: 'Raw to Powder',
    title: 'Low-Heat Grinding into Fine Powders',
    desc: 'Fibrous seeds, roots, and pods transform into luminous, free-flowing single-origin powders.',
    image: '/products/image-19.jpg',
    alt: 'Bowls of freshly milled turmeric, chilli, and coriander powders',
    span: 'bento-span-5 bento-feature',
  },
  {
    id: 'blending-journey',
    category: 'Blendsy Preparation',
    title: 'Measured Ratios & Small-Batch Blending',
    desc: 'Balanced regional masalas come together before sealing into airtight jars and pouches.',
    image: '/products/image-11.jpg',
    alt: 'Platter of whole spices and freshly blended masalas',
    span: 'bento-span-6 bento-med',
  },
  {
    id: 'kitchen-finish',
    category: 'Blendsy Preparation',
    title: 'From Earth to Your Everyday Pan',
    desc: 'Freshly ground aromatics bloom the moment they touch warm oil in your kitchen.',
    image: '/products/image-10.jpg',
    alt: 'Hand sprinkling freshly toasted spices over a warm skillet',
    span: 'bento-span-6 bento-med',
  },
];

export function FreshGalleryPage({ liveProducts, onOpenProduct, go }) {
  const showcaseProducts = (liveProducts && liveProducts.length > 0 ? liveProducts : purchasableProducts).slice(0, 6);

  return (
    <div className="fg-page" data-testid="fresh-gallery-page">
      {/* SECTION 1 — HERO */}
      <section className="fg-hero" aria-label="From the Earth, Full of Flavour">
        <img
          src="/images/fresh-gallery/hero-plantation.jpg"
          alt="Sunlit Indian spice plantation at golden hour"
          className="fg-hero-img"
          loading="eager"
        />
        <div className="fg-hero-overlay" />
        <div className="fg-hero-content">
          <h1>From the Earth, Full of Flavour</h1>
          <p>
            Discover the beautiful journey of spices, from growing plants and fresh harvests to
            the flavours that reach your kitchen.
          </p>
        </div>
      </section>

      {/* SECTION 2 — BENTO GRID: CULTIVATION & HARVESTING SESSIONS */}
      <section className="fg-section" aria-label="Where Flavour Begins & The Harvest">
        <div className="fg-section-head">
          <h2>Where Flavour Begins &amp; The Harvest</h2>
          <p>
            Monsoon forest shade, open red-earth fields, and hand-picked harvesting sessions across
            India&apos;s spice-growing belts.
          </p>
        </div>

        <div className="fg-bento-grid" data-testid="fresh-gallery-bento">
          {BENTO_JOURNEY_TILES.map((tile) => (
            <figure
              key={tile.id}
              className={`fg-bento-tile ${tile.span}`}
              data-testid={tile.testId || undefined}
            >
              <img src={tile.image} alt={tile.alt} loading="eager" />
              <div className="fg-bento-scrim" />
              <figcaption className="fg-bento-caption">
                <span className="fg-bento-cat">{tile.category}</span>
                <h3>{tile.title}</h3>
                <p>{tile.desc}</p>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* SECTION 3 — BENTO GRID: RAW SPICES, PROCESSING & BLENDSY PREPARATION */}
      <section className="fg-section fg-band-grain" aria-label="Raw Spices & The Art of Preparation">
        <div className="fg-section-head">
          <h2>Raw Spices &amp; The Art of Preparation</h2>
          <p>
            From whole sun-dried botanicals to slow low-heat grinding and balanced small-batch
            blending.
          </p>
        </div>

        <div className="fg-bento-grid">
          {BENTO_RAW_AND_CRAFT.map((tile) => (
            <figure key={tile.id} className={`fg-bento-tile ${tile.span}`}>
              <img src={tile.image} alt={tile.alt} loading="eager" />
              <div className="fg-bento-scrim" />
              <figcaption className="fg-bento-caption">
                <span className="fg-bento-cat">{tile.category}</span>
                <h3>{tile.title}</h3>
                <p>{tile.desc}</p>
              </figcaption>
            </figure>
          ))}
        </div>

        <p className="fg-editorial-note">
          Editorial note: Agricultural and traditional processing photographs illustrate Indian
          spice heritage broadly; verified Blendsy product specs and batch details appear on each
          product page.
        </p>
      </section>

      {/* SECTION 4 — THE BLENDSY COLLECTION */}
      <section className="fg-section fg-band-espresso" aria-label="The Blendsy Collection">
        <div className="fg-section-head fg-collection-head">
          <div>
            <h2>The Blendsy Collection</h2>
            <p>
              Bring these natural spice traditions into your kitchen with our whole spices, ground
              essentials, and signature masalas.
            </p>
          </div>
          <button
            type="button"
            className="btn primary"
            onClick={() => go('Explore')}
            data-testid="fg-explore-products-btn"
          >
            Explore Products
          </button>
        </div>

        <div className="fg-collection-rail">
          {showcaseProducts.map((p) => (
            <article
              className="fg-collection-item"
              key={p.id}
              onClick={() => onOpenProduct(p)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onOpenProduct(p);
                }
              }}
            >
              <div className="fg-collection-img">
                <img src={p.image} alt={p.name} loading="lazy" />
              </div>
              <div className="fg-collection-copy">
                <h3>{p.name}</h3>
                <p>{p.note}</p>
                <span className="fg-collection-price num-tabular">
                  {p.unit} · {p.price ? money(p.price) : 'View details'}
                </span>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
