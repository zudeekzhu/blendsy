import React, { useState } from 'react';
import { Check, FileUp, Layers, Leaf, ShieldCheck, Users } from 'lucide-react';
import { Field, PageIntro } from './SharedUI';

export function CareersPage({ setToast }) {
  const [showGeneralForm, setShowGeneralForm] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', phone: '', link: '', intro: '' });
  const [resumeName, setResumeName] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const submitGeneral = (e) => {
    e.preventDefault();
    setError('');
    if (!form.name.trim() || !form.email.includes('@') || !form.intro.trim()) {
      setError('Please enter your name, a valid email, and a short introduction.');
      return;
    }
    const existing = JSON.parse(localStorage.getItem('blendsy-career-apps') || '[]');
    existing.unshift({
      id: 'APP-' + Date.now().toString().slice(-5),
      ...form,
      resumeName: resumeName || 'Not attached',
      status: 'Saved Locally (Demo — Backend HR API Not Connected)',
    });
    localStorage.setItem('blendsy-career-apps', JSON.stringify(existing));
    setSubmitted(true);
    setToast('General application recorded locally (demo).');
  };

  return (
    <>
      <section className="careers-hero">
        <span className="eyebrow">CAREERS AT BLENDSY</span>
        <h1>Build Something Flavourful With Us.</h1>
        <p>
          We are building a warm, transparent spice and culinary platform connecting whole-spice
          craftsmanship, 3D custom blending, and home creators.
        </p>
      </section>

      <div className="why-grid" style={{ marginBottom: 32 }}>
        <div className="why-card tone-cardamom">
          <Leaf size={22} />
          <h3>Our Mission</h3>
          <p>Make fresh, traceable, customisable spices accessible to every kind of kitchen.</p>
        </div>
        <div className="why-card tone-saffron">
          <Users size={22} />
          <h3>Working at Blendsy</h3>
          <p>Small, high-ownership teams across culinary R&amp;D, product design, and sourcing.</p>
        </div>
        <div className="why-card tone-juniper">
          <Layers size={22} />
          <h3>Teams &amp; Departments</h3>
          <p>Culinary &amp; Blending, Supply Chain, Product Engineering, and Creator Partnerships.</p>
        </div>
      </div>

      <section className="form-card" style={{ maxWidth: '100%', marginBottom: 24 }}>
        <span className="eyebrow">CURRENT OPENINGS</span>
        <h2>Open Positions</h2>
        <p className="muted" style={{ margin: '8px 0 18px' }}>
          No open positions right now. We&apos;d still love to hear from you.
        </p>
        <button
          type="button"
          className="btn primary"
          onClick={() => {
            setShowGeneralForm((s) => !s);
            setSubmitted(false);
          }}
        >
          Send a General Application
        </button>
      </section>

      {showGeneralForm && (
        <section className="form-card">
          {submitted ? (
            <div>
              <div className="success-icon">
                <Check size={28} />
              </div>
              <h3>Application Recorded (Demo)</h3>
              <p className="muted tiny">
                Your general application has been saved locally. Live HR backend integration is
                required before production recruiting.
              </p>
            </div>
          ) : (
            <form onSubmit={submitGeneral}>
              <h3>General Application</h3>
              <div className="form-grid" style={{ marginTop: 14 }}>
                <Field
                  label="Full name *"
                  placeholder="Your name"
                  value={form.name}
                  onChange={(v) => setForm({ ...form, name: v })}
                />
                <Field
                  label="Email address *"
                  type="email"
                  placeholder="you@example.com"
                  value={form.email}
                  onChange={(v) => setForm({ ...form, email: v })}
                />
                <Field
                  label="Phone number"
                  placeholder="Mobile number"
                  value={form.phone}
                  onChange={(v) => setForm({ ...form, phone: v })}
                />
                <Field
                  label="Portfolio or LinkedIn"
                  placeholder="https://linkedin.com/in/..."
                  value={form.link}
                  onChange={(v) => setForm({ ...form, link: v })}
                />
                <div className="field wide">
                  <label>Resume (PDF / DOCX)</label>
                  <label className="upload-btn">
                    <FileUp size={15} /> {resumeName || 'Attach resume'}
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx"
                      style={{ display: 'none' }}
                      onChange={(e) => setResumeName(e.target.files?.[0]?.name || '')}
                    />
                  </label>
                </div>
                <div className="field wide">
                  <label>Short introduction *</label>
                  <textarea
                    rows="3"
                    value={form.intro}
                    onChange={(e) => setForm({ ...form, intro: e.target.value })}
                    placeholder="Tell us about your craft and what you'd like to build at Blendsy..."
                  />
                </div>
              </div>
              {error && <div className="auth-error" style={{ marginBottom: 12 }}>{error}</div>}
              <button type="submit" className="btn primary">
                Submit general application
              </button>
            </form>
          )}
        </section>
      )}
    </>
  );
}

const INFO_CONTENT = {
  'About Us': {
    eyebrow: 'OUR STORY',
    title: 'About Blendsy',
    body: 'Blendsy brings together whole-spice sourcing, regional Indian masalas, an interactive 3D Blend Lab, and a creator marketplace—designed for both home kitchens and B2B culinary partners.',
  },
  FAQs: {
    eyebrow: 'HELP CENTRE',
    title: 'Frequently Asked Questions',
    body: 'All orders, payments, and tracking updates in this build run in a safe local sandbox mode. Use Blend Lab to customise your spice ratios and preview your 3D jar or pouch before adding to cart.',
  },
  Shipping: {
    eyebrow: 'DELIVERY POLICY',
    title: 'Shipping & Dispatch',
    body: 'Standard delivery estimates 3–5 business days; express dispatch estimates 1–2 business days. Live courier API integration is pending.',
  },
  Returns: {
    eyebrow: 'RETURNS & REFUNDS',
    title: 'Returns & Refund Policy',
    body: 'Delivered orders eligible under product policy can initiate a return request directly from My Orders → Order Details.',
  },
  'Privacy Policy': {
    eyebrow: 'PRIVACY & SECURITY',
    title: 'Privacy Policy',
    body: 'Blendsy never stores raw card numbers or CVV codes. Account passwords in this prototype use client-side salted hashing and never store plaintext secrets.',
  },
  'Terms & Conditions': {
    eyebrow: 'LEGAL',
    title: 'Terms & Conditions',
    body: 'This application is an interactive commerce prototype. Final B2B pricing, MOQs, and production timelines are confirmed via official quotation.',
  },
};

export function CompanyInfoPage({ page, go }) {
  const info = INFO_CONTENT[page] || INFO_CONTENT['About Us'];
  if (page === 'About Us') {
    return (
      <div className="story-editorial-spread">
        <section className="story-hero-split">
          <div>
            <h1>Whole spices, milled the way Indian kitchens actually cook.</h1>
            <p className="story-lead">
              Blendsy began with a simple frustration: supermarket spice jars sit in warehouses for
              months until their volatile oils fade. We partner directly with single-origin estates
              across Malabar, Guntur, Unjha, and Lakadong—roasting and milling in small batches,
              and opening our 3D Blend Lab so every home cook and chef can dial in their exact aroma.
            </p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 20 }}>
              <button type="button" className="btn primary" onClick={() => go('Explore')}>
                Explore the Spice Shelf
              </button>
              <button type="button" className="btn light" onClick={() => go('Blend Lab')}>
                Open Blend Lab
              </button>
            </div>
          </div>
          <div className="story-hero-mosaic">
            <img src="/products/chilli raw picture.webp" alt="Sun-dried red chillies" />
            <img src="/products/pepper.webp" alt="Malabar black peppercorns" />
            <img src="/products/turmeric powder.png" alt="Heirloom turmeric" />
            <img src="/products/belndsy jar.jpeg" alt="Blendsy glass spice jar" />
          </div>
        </section>

        <section className="story-pillars-band">
          <article>
            <h3>Single-harvest traceability</h3>
            <p>Every jar carries its harvest lot, volatile oil check, and roast date—never anonymous warehouse dust.</p>
          </article>
          <article>
            <h3>Cold-milled in small batches</h3>
            <p>Slow stone and cold grinding keeps aromatic terpenes intact so a single spoon transforms a curry.</p>
          </article>
          <article>
            <h3>Built for home cooks &amp; creators</h3>
            <p>From 100 g glass jars and custom Blend Lab mixes to regional creator masalas and B2B kitchen packs.</p>
          </article>
        </section>
      </div>
    );
  }
  return (
    <>
      <PageIntro title={info.title} desc={info.body} />
      <div className="form-card">
        <div className="security-banner" style={{ marginBottom: 16 }}>
          <ShieldCheck size={18} />
          <span>Need specific help with an order or business enquiry?</span>
        </div>
        <button type="button" className="btn primary" onClick={() => go('Help & support')}>
          Contact Us
        </button>
      </div>
    </>
  );
}
