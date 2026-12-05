import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  Check,
  Download,
  Factory,
  FileCheck2,
  Globe2,
  Headphones,
  LifeBuoy,
  MapPin,
  Network,
  PackageCheck,
  Search,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import { purchasableProducts } from '../data/catalog';
import { Empty, Field, Metric, MobileBottomSheet, PageIntro } from './SharedUI';

const safeRead = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

/* ==========================================================================
   13. BUSINESS PARTNER NETWORK
   ========================================================================== */
const PARTNER_DIRECTORY = [
  {
    id: 'prt-1',
    name: 'Malabar Spice Growers Collective',
    type: 'Origin Farm Collective',
    region: 'Wayanad & Idukki, Kerala',
    speciality: 'Green Cardamom, Tellicherry Black Pepper, Cloves',
    certifications: ['Spices Board India', 'Organic NPOP'],
    moq: '25 kg',
    leadTime: '4–6 days',
    verified: true,
  },
  {
    id: 'prt-2',
    name: 'Guntur Sun-Dried Chilli Exchange',
    type: 'Raw Spice Supplier',
    region: 'Guntur, Andhra Pradesh',
    speciality: 'Byadgi, Teja & Kashmiri Whole & Crushed Chillies',
    certifications: ['FSSAI', 'ISO 22000', 'ASTA Cleanliness'],
    moq: '50 kg',
    leadTime: '5–7 days',
    verified: true,
  },
  {
    id: 'prt-3',
    name: 'Deccan Aroma Packaging Works',
    type: 'Packaging Partner',
    region: 'Bengaluru, Karnataka',
    speciality: 'Borosilicate Spice Jars, Matte Kraft Foil Pouches, Tin Canisters',
    certifications: ['ISO 9001', 'Food-Grade BRC'],
    moq: '500 units',
    leadTime: '10–14 days',
    verified: true,
  },
  {
    id: 'prt-4',
    name: 'Sahyadri Cold-Chain & Freight',
    type: 'Logistics & Fulfilment',
    region: 'Pan-India & Port Freight',
    speciality: 'Moisture-controlled B2B spice transit & export container booking',
    certifications: ['ISO 9001', 'AEO Logistics'],
    moq: '100 kg',
    leadTime: '2–5 days',
    verified: true,
  },
];

export function BusinessPartnerNetworkPage({ go, setToast }) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');
  const [selectedPartner, setSelectedPartner] = useState(null);
  const [note, setNote] = useState('');
  const [connections, setConnections] = useState(() => safeRead('blendsy-b2b-partners', []));

  const types = ['All', 'Origin Farm Collective', 'Raw Spice Supplier', 'Packaging Partner', 'Logistics & Fulfilment'];

  const visible = useMemo(
    () =>
      PARTNER_DIRECTORY.filter(
        (p) =>
          (typeFilter === 'All' || p.type === typeFilter) &&
          `${p.name} ${p.region} ${p.speciality}`.toLowerCase().includes(search.toLowerCase())
      ),
    [search, typeFilter]
  );

  const requestIntro = (partner) => {
    const entry = {
      id: 'CON-' + Date.now().toString().slice(-4),
      partnerId: partner.id,
      partnerName: partner.name,
      type: partner.type,
      note: note.trim() || 'Interested in commercial supply partnership.',
      date: new Date().toLocaleDateString('en-IN'),
      status: 'Introduction Requested (Demo)',
    };
    const next = [entry, ...connections];
    setConnections(next);
    localStorage.setItem('blendsy-b2b-partners', JSON.stringify(next));
    setNote('');
    setSelectedPartner(null);
    setToast(`Introduction request sent for ${partner.name}.`);
  };

  return (
    <>
      <PageIntro
        eyebrow="VETTED ECOSYSTEM"
        title="Business Partner Network"
        desc="Connect with verified origin spice collectives, food-grade packaging vendors, and B2B logistics partners."
        action={
          <button type="button" className="btn light" onClick={() => go('Distributor & Export Partnerships')}>
            Export &amp; Distribution <ArrowRight size={15} />
          </button>
        }
      />

      <div className="metric-grid" style={{ marginBottom: 18 }}>
        <Metric label="Verified partners" value={PARTNER_DIRECTORY.length} tone="juniper" />
        <Metric label="Origin collectives" value={2} tone="cardamom" />
        <Metric label="Your introductions" value={connections.length} tone="saffron" />
        <Metric label="Avg. response SLA" value="24 hrs" tone="sumac" />
      </div>

      <div className="catalog-tools">
        <div className="searchbox">
          <Search size={17} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search partner name, region, or spice..."
            aria-label="Search partners"
          />
        </div>
        <div className="chips">
          {types.map((t) => (
            <button
              key={t}
              type="button"
              className={typeFilter === t ? 'chip active' : 'chip'}
              onClick={() => setTypeFilter(t)}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <Empty
          title="No matching partners"
          desc="Try clearing your search or selecting another partner category."
          action="Reset filters"
          onAction={() => {
            setSearch('');
            setTypeFilter('All');
          }}
        />
      ) : (
        <div className="b2b-card-grid">
          {visible.map((p) => (
            <article className="b2b-feature-card" key={p.id}>
              <div className="b2b-card-top">
                <span className="pill-badge">{p.type}</span>
                <span className="b2b-verified-tag">
                  <ShieldCheck size={13} /> Verified (Demo)
                </span>
              </div>
              <h3>{p.name}</h3>
              <p className="muted tiny" style={{ display: 'flex', alignItems: 'center', gap: 5, margin: '2px 0 8px' }}>
                <MapPin size={13} /> {p.region}
              </p>
              <p className="b2b-card-desc">{p.speciality}</p>
              <div className="b2b-meta-pills">
                <span>MOQ: {p.moq}</span>
                <span>Lead: {p.leadTime}</span>
                {p.certifications.map((c) => (
                  <span key={c}>{c}</span>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                <button
                  type="button"
                  className="btn primary sm"
                  onClick={() => setSelectedPartner(p)}
                >
                  Request introduction <ArrowRight size={14} />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {connections.length > 0 && (
        <section style={{ marginTop: 24 }}>
          <div className="section-head">
            <div>
              <span className="eyebrow">ACTIVE CONNECTIONS</span>
              <h2>Your partner requests</h2>
            </div>
          </div>
          {connections.map((c) => (
            <div className="order-card" key={c.id}>
              <div>
                <span className="eyebrow num-tabular">{c.id} · {c.date}</span>
                <h3>{c.partnerName}</h3>
                <span className="muted tiny">{c.type} — {c.note}</span>
              </div>
              <span className="pill-badge">{c.status}</span>
            </div>
          ))}
        </section>
      )}

      <MobileBottomSheet
        open={Boolean(selectedPartner)}
        onClose={() => setSelectedPartner(null)}
        title={selectedPartner ? `Connect with ${selectedPartner.name}` : 'Partner Introduction'}
        footer={
          selectedPartner && (
            <button
              type="button"
              className="btn primary full"
              onClick={() => requestIntro(selectedPartner)}
            >
              Send introduction request <ArrowRight size={15} />
            </button>
          )
        }
      >
        {selectedPartner && (
          <>
            <p className="muted tiny" style={{ margin: 0 }}>
              {selectedPartner.type} · {selectedPartner.region} · MOQ {selectedPartner.moq}
            </p>
            <div className="field">
              <label>Your requirement note</label>
              <textarea
                rows="3"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Share volume needs, grade preference, or delivery schedule..."
              />
            </div>
            <p className="muted tiny" style={{ margin: 0 }}>
              Demo mode: partner CRM handoff requires backend API integration.
            </p>
          </>
        )}
      </MobileBottomSheet>
    </>
  );
}

/* ==========================================================================
   14. CUSTOM MANUFACTURING REQUESTS
   ========================================================================== */
export function CustomManufacturingPage({ customBlends, go, setToast }) {
  const [requests, setRequests] = useState(() => safeRead('blendsy-b2b-mfg', []));
  const [form, setForm] = useState({
    projectName: '',
    baseBlend: customBlends?.[0]?.name || 'Custom Commercial Formulation',
    batchKg: '250',
    grindSpec: 'Fine (60 mesh)',
    roastLevel: 'Medium Slow-Roast',
    packaging: '25 kg Foil-Lined Master Bags',
    certs: 'FSSAI + COA Mandatory',
    targetDate: '',
    notes: '',
  });
  const [error, setError] = useState('');

  const submitRequest = () => {
    setError('');
    if (!form.projectName.trim()) {
      setError('Enter a project or formulation name.');
      return;
    }
    const kg = Number(form.batchKg);
    if (!Number.isFinite(kg) || kg < 50) {
      setError('Contract manufacturing minimum batch volume is 50 kg.');
      return;
    }
    const entry = {
      id: 'MFG-' + Date.now().toString().slice(-5),
      ...form,
      batchKg: kg,
      date: new Date().toLocaleDateString('en-IN'),
      status: 'Engineering Review (Demo)',
    };
    const next = [entry, ...requests];
    setRequests(next);
    localStorage.setItem('blendsy-b2b-mfg', JSON.stringify(next));
    setForm({ ...form, projectName: '', notes: '' });
    setToast(`Manufacturing brief ${entry.id} submitted.`);
  };

  return (
    <>
      <PageIntro
        eyebrow="CONTRACT & TOLL MANUFACTURING"
        title="Custom Manufacturing Requests"
        desc="Commission custom roasting, cryogenic milling, contract blending and bulk industrial packing under strict NDA."
        action={
          <button type="button" className="btn light" onClick={() => go('Blend Lab')}>
            <Sparkles size={15} /> Prototype in Blend Lab
          </button>
        }
      />

      <div className="form-card">
        <h3>Submit a manufacturing brief</h3>
        {error && <div className="auth-error" style={{ marginBottom: 12 }}>{error}</div>}
        <div className="form-grid">
          <Field
            label="Project / SKU name *"
            placeholder="e.g. QSR Smoky Peri-Peri Dust"
            value={form.projectName}
            onChange={(v) => setForm({ ...form, projectName: v })}
          />
          <Field
            label="Reference formulation"
            placeholder="Saved formulation or new brief"
            value={form.baseBlend}
            onChange={(v) => setForm({ ...form, baseBlend: v })}
          />
          <Field
            label="Batch volume (kg, min 50 kg) *"
            type="number"
            placeholder="250"
            value={form.batchKg}
            onChange={(v) => setForm({ ...form, batchKg: v })}
          />
          <div className="field">
            <label>Grind / Mesh specification</label>
            <select
              value={form.grindSpec}
              onChange={(e) => setForm({ ...form, grindSpec: e.target.value })}
            >
              <option>Coarse Crushed (16–20 mesh)</option>
              <option>Standard Ground (40 mesh)</option>
              <option>Fine (60 mesh)</option>
              <option>Cryo-Milled Ultra-Fine (80 mesh)</option>
            </select>
          </div>
          <div className="field">
            <label>Roast profile</label>
            <select
              value={form.roastLevel}
              onChange={(e) => setForm({ ...form, roastLevel: e.target.value })}
            >
              <option>Raw / Unroasted</option>
              <option>Light Aromatic Roast</option>
              <option>Medium Slow-Roast</option>
              <option>Dark Heritage Roast</option>
            </select>
          </div>
          <Field
            label="Industrial packaging"
            value={form.packaging}
            onChange={(v) => setForm({ ...form, packaging: v })}
          />
          <Field
            label="Compliance & QA requirements"
            value={form.certs}
            onChange={(v) => setForm({ ...form, certs: v })}
          />
          <Field
            label="Target dispatch date"
            type="date"
            value={form.targetDate}
            onChange={(v) => setForm({ ...form, targetDate: v })}
          />
          <div className="field wide">
            <label>Technical process notes &amp; NDA details</label>
            <textarea
              rows="3"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Moisture cap, steam sterilization, allergen controls, shelf-life targets..."
            />
          </div>
        </div>
        <button type="button" className="btn primary" onClick={submitRequest}>
          <Factory size={16} /> Submit manufacturing request
        </button>
        <p className="muted tiny" style={{ marginTop: 10 }}>
          Prototype mode: production scheduling &amp; NDA signing require backend ERP/document integration.
        </p>
      </div>

      <div className="section-head" style={{ marginTop: 22 }}>
        <div>
          <span className="eyebrow">PRODUCTION PIPELINE</span>
          <h2>Your manufacturing briefs</h2>
        </div>
      </div>
      {requests.length === 0 ? (
        <Empty
          title="No manufacturing requests yet"
          desc="Submit a commercial production brief above to receive batch feasibility and costing."
        />
      ) : (
        requests.map((r) => (
          <div className="order-card" key={r.id}>
            <div>
              <span className="eyebrow num-tabular">{r.id} · {r.date}</span>
              <h3>{r.projectName}</h3>
              <span className="muted tiny">
                {r.batchKg} kg · {r.grindSpec} · {r.roastLevel} · {r.packaging}
              </span>
            </div>
            <span className="pill-badge">{r.status}</span>
          </div>
        ))
      )}
    </>
  );
}

/* ==========================================================================
   15. QUALITY & TRACEABILITY
   ========================================================================== */
const TRACE_BATCHES = [
  {
    lotId: 'BL-LOT-2611-GM01',
    product: 'Garam Masala',
    origin: 'Idukki & Unjha Single-Origin Lots',
    harvestDate: 'Oct 2026',
    milledDate: '18 Nov 2026',
    expiryDate: 'Nov 2027',
    moisture: '7.4% (Spec ≤ 9%)',
    volatileOil: '2.8% v/w',
    aflatoxin: 'Not Detected (< 2 ppb)',
    microStatus: 'PASS · ISO 22000 Lab',
  },
  {
    lotId: 'BL-LOT-2611-CM04',
    product: 'Cumin Powder',
    origin: 'Unjha, Gujarat (99.5% Sortex)',
    harvestDate: 'Sep 2026',
    milledDate: '20 Nov 2026',
    expiryDate: 'Nov 2027',
    moisture: '6.8% (Spec ≤ 9%)',
    volatileOil: '3.1% v/w',
    aflatoxin: 'Not Detected (< 2 ppb)',
    microStatus: 'PASS · FSSAI NABL Lab',
  },
  {
    lotId: 'BL-LOT-2611-RC09',
    product: 'Red Chilli Powder',
    origin: 'Guntur & Byadgi, AP/KA',
    harvestDate: 'Oct 2026',
    milledDate: '22 Nov 2026',
    expiryDate: 'Nov 2027',
    moisture: '8.1% (Spec ≤ 10%)',
    volatileOil: 'ASTA Colour 118',
    aflatoxin: 'Not Detected (< 4 ppb)',
    microStatus: 'PASS · Steam Sterilized',
  },
];

export function QualityTraceabilityPage({ setToast }) {
  const [lotQuery, setLotQuery] = useState('');

  const filteredLots = useMemo(
    () =>
      TRACE_BATCHES.filter((b) =>
        `${b.lotId} ${b.product} ${b.origin}`.toLowerCase().includes(lotQuery.toLowerCase())
      ),
    [lotQuery]
  );

  const downloadCoa = (lot) => {
    const content = [
      'BLENDSY — CERTIFICATE OF ANALYSIS (DEMO SUMMARY)',
      `Lot ID: ${lot.lotId}`,
      `Product: ${lot.product}`,
      `Origin: ${lot.origin}`,
      `Harvest: ${lot.harvestDate} | Milled: ${lot.milledDate} | Best Before: ${lot.expiryDate}`,
      `Moisture: ${lot.moisture}`,
      `Essential Oil / Colour: ${lot.volatileOil}`,
      `Aflatoxin: ${lot.aflatoxin}`,
      `Microbiological QA: ${lot.microStatus}`,
    ].join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${lot.lotId}-COA.txt`;
    a.click();
    URL.revokeObjectURL(url);
    setToast(`Downloaded COA summary for ${lot.lotId}.`);
  };

  return (
    <>
      <PageIntro
        eyebrow="FARM-TO-BATCH ASSURANCE"
        title="Quality & Traceability"
        desc="Inspect batch lot provenance, NABL lab Certificates of Analysis (COA), and food-safety certifications."
      />

      <div className="metric-grid" style={{ marginBottom: 18 }}>
        <Metric label="Certifications" value="FSSAI · ISO" tone="cardamom" />
        <Metric label="Lot traceability" value="100%" tone="juniper" />
        <Metric label="Active sample COAs" value={TRACE_BATCHES.length} tone="saffron" />
        <Metric label="Sterilization" value="Steam / ETO-Free" tone="sumac" />
      </div>

      <div className="catalog-tools">
        <div className="searchbox">
          <Search size={17} />
          <input
            value={lotQuery}
            onChange={(e) => setLotQuery(e.target.value)}
            placeholder="Lookup by Batch Lot ID (e.g. BL-LOT-2611-GM01) or spice..."
            aria-label="Search batch lot"
          />
        </div>
      </div>

      <div className="b2b-card-grid">
        {filteredLots.length === 0 ? (
          <Empty
            title="No matching batch lot"
            desc="Try searching BL-LOT-2611 or a spice name like Garam Masala."
            action="Show all lots"
            onAction={() => setLotQuery('')}
          />
        ) : (
          filteredLots.map((lot) => (
            <article className="b2b-feature-card" key={lot.lotId}>
              <div className="b2b-card-top">
                <span className="eyebrow num-tabular">{lot.lotId}</span>
                <span className="b2b-verified-tag">
                  <FileCheck2 size={13} /> {lot.microStatus}
                </span>
              </div>
              <h3>{lot.product}</h3>
              <p className="muted tiny" style={{ margin: '2px 0 10px' }}>
                Origin: {lot.origin} · Harvest {lot.harvestDate} · Best before {lot.expiryDate}
              </p>
              <div className="b2b-spec-kv">
                <div><span>Moisture</span><b>{lot.moisture}</b></div>
                <div><span>Oil / Colour</span><b>{lot.volatileOil}</b></div>
                <div><span>Aflatoxin</span><b>{lot.aflatoxin}</b></div>
                <div><span>Milled</span><b>{lot.milledDate}</b></div>
              </div>
              <button
                type="button"
                className="btn light sm"
                style={{ marginTop: 12 }}
                onClick={() => downloadCoa(lot)}
              >
                <Download size={14} /> Download COA Summary
              </button>
            </article>
          ))
        )}
      </div>

      <div className="inventory-note" style={{ marginTop: 20 }}>
        <Award size={20} />
        <div>
          <b>Compliance Standards (Demo QA Registry)</b>
          <p>
            FSSAI Central License · ISO 22000:2018 · HACCP · Spices Board of India Exporter. Live
            NABL lab ERP feed will sync automatically once backend integration is connected.
          </p>
        </div>
      </div>
    </>
  );
}

/* ==========================================================================
   16. DISTRIBUTOR & EXPORT PARTNERSHIPS
   ========================================================================== */
export function DistributorExportPage({ setToast }) {
  const [applications, setApplications] = useState(() => safeRead('blendsy-b2b-export', []));
  const [form, setForm] = useState({
    company: '',
    channel: 'Regional Distributor (India)',
    region: '',
    volume: '500 kg – 2 MT / quarter',
    incoterm: 'FOB (Nhava Sheva / Cochin)',
    contact: '',
    notes: '',
  });
  const [error, setError] = useState('');

  const submitApplication = () => {
    setError('');
    if (!form.company.trim() || !form.region.trim() || !form.contact.trim()) {
      setError('Enter company name, target territory/country, and contact email or phone.');
      return;
    }
    const entry = {
      id: 'EXP-' + Date.now().toString().slice(-5),
      ...form,
      date: new Date().toLocaleDateString('en-IN'),
      status: 'Under Trade Review (Demo)',
    };
    const next = [entry, ...applications];
    setApplications(next);
    localStorage.setItem('blendsy-b2b-export', JSON.stringify(next));
    setForm({ ...form, company: '', region: '', contact: '', notes: '' });
    setToast(`Partnership application ${entry.id} submitted.`);
  };

  return (
    <>
      <PageIntro
        eyebrow="GLOBAL TRADE & DISTRIBUTION"
        title="Distributor & Export Partnerships"
        desc="Partner with Blendsy for regional retail distribution, HoReCa supply, or international export containers."
      />

      <div className="b2b-card-grid" style={{ marginBottom: 20 }}>
        <div className="b2b-feature-card">
          <Globe2 size={22} />
          <h3>Export Documentation Ready</h3>
          <p className="b2b-card-desc">
            Phytosanitary Certificate, Certificate of Origin, HS Code 0910/0904 packing lists,
            and ASTA/EU MRL compliant batches.
          </p>
        </div>
        <div className="b2b-feature-card">
          <Truck size={22} />
          <h3>Flexible Trade Terms</h3>
          <p className="b2b-card-desc">
            LCL pallet shipments from 250 kg or full 20ft FCL containers under EXW, FOB, or CIF
            terms from Cochin &amp; Nhava Sheva ports.
          </p>
        </div>
      </div>

      <div className="form-card">
        <h3>Apply for Distribution or Export</h3>
        {error && <div className="auth-error" style={{ marginBottom: 12 }}>{error}</div>}
        <div className="form-grid">
          <Field
            label="Company / Trading House *"
            placeholder="Legal entity name"
            value={form.company}
            onChange={(v) => setForm({ ...form, company: v })}
          />
          <div className="field">
            <label>Partnership type</label>
            <select
              value={form.channel}
              onChange={(e) => setForm({ ...form, channel: e.target.value })}
            >
              <option>Regional Distributor (India)</option>
              <option>HoReCa / Foodservice Distributor</option>
              <option>International Importer / Export</option>
              <option>Modern Trade / Retail Chain</option>
            </select>
          </div>
          <Field
            label="Territory / Destination country *"
            placeholder="e.g. UAE, UK, USA, or South India"
            value={form.region}
            onChange={(v) => setForm({ ...form, region: v })}
          />
          <Field
            label="Projected quarterly volume"
            value={form.volume}
            onChange={(v) => setForm({ ...form, volume: v })}
          />
          <div className="field">
            <label>Preferred Incoterm</label>
            <select
              value={form.incoterm}
              onChange={(e) => setForm({ ...form, incoterm: e.target.value })}
            >
              <option>EXW (Ex-Works Factory)</option>
              <option>FOB (Nhava Sheva / Cochin)</option>
              <option>CIF (Destination Port)</option>
              <option>Domestic Delivered (India)</option>
            </select>
          </div>
          <Field
            label="Business email / WhatsApp *"
            placeholder="trade@company.com"
            value={form.contact}
            onChange={(v) => setForm({ ...form, contact: v })}
          />
          <div className="field wide">
            <label>SKU focus &amp; compliance notes</label>
            <textarea
              rows="3"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Target retail packs, bulk sacks, FDA/EU/Halal requirements..."
            />
          </div>
        </div>
        <button type="button" className="btn primary" onClick={submitApplication}>
          Submit partnership application <ArrowRight size={16} />
        </button>
      </div>

      {applications.length > 0 && (
        <section style={{ marginTop: 22 }}>
          <div className="section-head">
            <div>
              <span className="eyebrow">APPLICATIONS</span>
              <h2>Your trade enquiries</h2>
            </div>
          </div>
          {applications.map((a) => (
            <div className="order-card" key={a.id}>
              <div>
                <span className="eyebrow num-tabular">{a.id} · {a.date}</span>
                <h3>{a.company} — {a.region}</h3>
                <span className="muted tiny">{a.channel} · {a.volume} · {a.incoterm}</span>
              </div>
              <span className="pill-badge">{a.status}</span>
            </div>
          ))}
        </section>
      )}
    </>
  );
}

/* ==========================================================================
   17. BUSINESS SUPPORT CENTRE
   ========================================================================== */
export function BusinessSupportCentrePage({ go, setToast }) {
  const [tickets, setTickets] = useState(() => safeRead('blendsy-b2b-tickets', []));
  const [form, setForm] = useState({
    category: 'Order & Dispatch',
    priority: 'Standard (24h)',
    subject: '',
    reference: '',
    message: '',
  });
  const [error, setError] = useState('');

  const submitTicket = () => {
    setError('');
    if (!form.subject.trim() || !form.message.trim()) {
      setError('Enter a subject and description to raise a support ticket.');
      return;
    }
    const entry = {
      id: 'TKT-' + Date.now().toString().slice(-5),
      ...form,
      date: new Date().toLocaleDateString('en-IN'),
      status: 'Open (Demo)',
    };
    const next = [entry, ...tickets];
    setTickets(next);
    localStorage.setItem('blendsy-b2b-tickets', JSON.stringify(next));
    setForm({ ...form, subject: '', reference: '', message: '' });
    setToast(`Support ticket ${entry.id} logged.`);
  };

  const resolveTicket = (id) => {
    const next = tickets.map((t) => (t.id === id ? { ...t, status: 'Resolved' } : t));
    setTickets(next);
    localStorage.setItem('blendsy-b2b-tickets', JSON.stringify(next));
    setToast(`Ticket ${id} marked resolved.`);
  };

  return (
    <>
      <PageIntro
        eyebrow="DEDICATED B2B DESK"
        title="Business Support Centre"
        desc="Raise priority procurement, billing, quality, or logistics tickets and track SLA responses."
        action={
          <button type="button" className="btn light" onClick={() => go('Orders & invoices')}>
            View Orders &amp; Invoices
          </button>
        }
      />

      <div className="b2b-card-grid" style={{ marginBottom: 18 }}>
        <div className="b2b-feature-card">
          <Headphones size={20} />
          <h3>Dedicated Account Desk</h3>
          <p className="b2b-card-desc">
            Mon–Sat · 9:00 AM – 7:00 PM IST · b2b-desk@blendsy.in (Demo contact)
          </p>
        </div>
        <div className="b2b-feature-card">
          <LifeBuoy size={20} />
          <h3>Quick Self-Service</h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
            <button type="button" className="btn light sm" onClick={() => go('Quality & Traceability')}>
              Download COAs
            </button>
            <button type="button" className="btn light sm" onClick={() => go('Request a quote')}>
              Track Quotes
            </button>
            <button type="button" className="btn light sm" onClick={() => go('Samples')}>
              Track Samples
            </button>
          </div>
        </div>
      </div>

      <div className="form-card">
        <h3>Raise a B2B Support Ticket</h3>
        {error && <div className="auth-error" style={{ marginBottom: 12 }}>{error}</div>}
        <div className="form-grid">
          <div className="field">
            <label>Category</label>
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            >
              <option>Order &amp; Dispatch</option>
              <option>Billing &amp; GST Invoices</option>
              <option>Quality &amp; COA Request</option>
              <option>Private Label &amp; Artwork</option>
              <option>Account &amp; Verification</option>
            </select>
          </div>
          <div className="field">
            <label>Priority</label>
            <select
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value })}
            >
              <option>Standard (24h)</option>
              <option>High (4h SLA)</option>
              <option>Urgent Dispatch Issue</option>
            </select>
          </div>
          <Field
            label="Subject *"
            placeholder="Brief summary of your issue"
            value={form.subject}
            onChange={(v) => setForm({ ...form, subject: v })}
          />
          <Field
            label="Order / RFQ / Lot Reference (optional)"
            placeholder="e.g. BL-123456 or RFQ-1024"
            value={form.reference}
            onChange={(v) => setForm({ ...form, reference: v })}
          />
          <div className="field wide">
            <label>Details *</label>
            <textarea
              rows="3"
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              placeholder="Describe the assistance needed..."
            />
          </div>
        </div>
        <button type="button" className="btn primary" onClick={submitTicket}>
          <Check size={16} /> Submit support ticket
        </button>
      </div>

      <div className="section-head" style={{ marginTop: 22 }}>
        <div>
          <span className="eyebrow">TICKET HISTORY</span>
          <h2>Your B2B support tickets</h2>
        </div>
      </div>
      {tickets.length === 0 ? (
        <Empty
          title="No open support tickets"
          desc="Need help with a wholesale shipment, invoice, or specification? Raise a ticket above."
        />
      ) : (
        tickets.map((t) => (
          <div className="order-card" key={t.id}>
            <div>
              <span className="eyebrow num-tabular">{t.id} · {t.date} · {t.priority}</span>
              <h3>{t.subject}</h3>
              <span className="muted tiny">
                {t.category}{t.reference ? ` · Ref: ${t.reference}` : ''} — {t.message}
              </span>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <span className="pill-badge">{t.status}</span>
              {t.status !== 'Resolved' && (
                <button
                  type="button"
                  className="btn light sm"
                  onClick={() => resolveTicket(t.id)}
                >
                  Mark resolved
                </button>
              )}
            </div>
          </div>
        ))
      )}
    </>
  );
}
