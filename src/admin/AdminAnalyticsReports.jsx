import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  BarChart3,
  BookmarkPlus,
  Download,
  FileText,
  Flame,
  Printer,
  RefreshCw,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { adminFetch, inr } from './adminApi';

const REPORT_TYPES = [
  { id: 'executive', label: 'Executive Overview' },
  { id: 'sales', label: 'Sales Reports' },
  { id: 'd2c', label: 'D2C Reports' },
  { id: 'b2b', label: 'B2B Reports' },
  { id: 'products', label: 'Product Reports' },
  { id: 'customers', label: 'Customer Reports' },
  { id: 'inventory', label: 'Inventory Reports' },
  { id: 'campaigns', label: 'Campaign Reports' },
  { id: 'finance', label: 'Finance Reports' },
  { id: 'fulfilment', label: 'Fulfilment Reports' },
];

function AnalyticsTrendSvg({ series = [], metric = 'revenue' }) {
  const w = 640;
  const h = 210;
  const padL = 52;
  const padR = 14;
  const padT = 16;
  const padB = 30;
  const cw = w - padL - padR;
  const ch = h - padT - padB;
  const vals = series.map((s) => (metric === 'orders' ? s.orders : s.total));
  const hasData = vals.some((v) => v > 0);
  const maxVal = hasData ? Math.max(...vals, 1) : (metric === 'orders' ? 4 : 1000);
  const pts = (arr) =>
    arr.map((v, i) => ({
      x: padL + (i / Math.max(1, arr.length - 1)) * cw,
      y: padT + ch - (v / maxVal) * ch,
    }));
  const main = pts(vals);
  const d2c = pts(series.map((s) => s.d2c));
  const b2b = pts(series.map((s) => s.b2b));
  const line = (arr) => arr.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  return (
    <div className="adm-chart-shell">
      <svg viewBox={`0 0 ${w} ${h}`} className="adm-chart-svg" role="img" aria-label="Sales analytics trend">
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const y = padT + ch - t * ch;
          const v = Math.round(maxVal * t);
          return (
            <g key={t}>
              <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#EFE7DC" />
              <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#8C7D70">
                {metric === 'orders' ? v : v >= 1000 ? `₹${(v / 1000).toFixed(1)}k` : `₹${v}`}
              </text>
            </g>
          );
        })}
        {metric === 'revenue' && d2c.length > 1 && <polyline fill="none" stroke="#416B60" strokeWidth="1.8" strokeDasharray="4 3" points={line(d2c)} />}
        {metric === 'revenue' && b2b.length > 1 && <polyline fill="none" stroke="#29201D" strokeWidth="1.8" strokeDasharray="2 3" points={line(b2b)} />}
        {main.length > 1 && <polyline fill="none" stroke="#B64B35" strokeWidth="2.5" points={line(main)} />}
        {main.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r="3" fill="#B64B35" stroke="#fff" strokeWidth="1.5" />
            <text x={p.x} y={h - 8} textAnchor="middle" fontSize="9.5" fill="#8C7D70">{series[i]?.label}</text>
          </g>
        ))}
      </svg>
      {!hasData && (
        <div className="adm-chart-empty-note">
          No recorded {metric === 'orders' ? 'orders' : 'sales'} in this period yet. Live D2C &amp; B2B transactions will populate this chart automatically.
        </div>
      )}
    </div>
  );
}

/* ==========================================================================
   1. BUSINESS INTELLIGENCE & ANALYTICS WORKSPACE
   ========================================================================== */
export function AdminAnalyticsWorkspace({ navigate, onPromoteProduct, setToast }) {
  const [range, setRange] = useState('30d');
  const [channel, setChannel] = useState('ALL');
  const [metric, setMetric] = useState('revenue');
  const [section, setSection] = useState('overview');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = async (r = range, ch = channel) => {
    setLoading(true);
    try {
      const res = await adminFetch(`/api/admin/analytics/full?range=${r}&channel=${ch}`);
      setData(res);
    } catch (err) {
      setToast(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(range, channel); }, [range, channel]);

  if (loading && !data) return <div className="adm-loading-state">Loading business intelligence...</div>;
  if (!data) return null;

  const { executive, series, revenueByCategory, products, b2b, inventory, campaigns, payments, fulfilment } = data;

  return (
    <div className="adm-dashboard">
      <div className="adm-intro-bar">
        <div>
          <span className="adm-eyebrow">BUSINESS INTELLIGENCE</span>
          <h1>Analytics &amp; Performance</h1>
          <p>Real-time sales trends, product velocity, customer retention, B2B conversion, and campaign attribution.</p>
        </div>
        <div className="adm-intro-controls">
          <div className="adm-seg-group">
            {['ALL', 'D2C', 'B2B'].map((ch) => (
              <button key={ch} type="button" className={channel === ch ? 'active' : ''} onClick={() => setChannel(ch)}>
                {ch === 'ALL' ? 'All Channels' : ch}
              </button>
            ))}
          </div>
          <div className="adm-seg-group">
            {['7d', '30d', '90d', '12m'].map((r) => (
              <button key={r} type="button" className={range === r ? 'active' : ''} onClick={() => setRange(r)}>{r}</button>
            ))}
          </div>
          <button type="button" className="adm-icon-btn" onClick={() => load()} title="Refresh analytics"><RefreshCw size={15} /></button>
        </div>
      </div>

      <div className="cs-tabs">
        {[
          ['overview', 'Executive & Sales'],
          ['products', 'Product Performance'],
          ['b2b', 'B2B & Wholesale'],
          ['campaigns', 'Campaign Attribution'],
          ['operations', 'Inventory, Payments & Fulfilment'],
        ].map(([id, lbl]) => (
          <button key={id} type="button" className={section === id ? 'active' : ''} onClick={() => setSection(id)}>
            {lbl}
          </button>
        ))}
      </div>

      {section === 'overview' && (
        <>
          <section className="adm-kpi-grid">
            <div className="adm-kpi-card">
              <div className="adm-kpi-top"><span className="adm-kpi-label">TOTAL REVENUE ({range})</span></div>
              <div className="adm-kpi-mid"><strong>{inr(executive.totalRevenue)}</strong></div>
              <div className="adm-kpi-foot">
                <span>Prior period: {inr(executive.prevRevenue)}</span>
                <em className={`adm-delta ${executive.revenueChangePct === null ? 'neutral' : executive.revenueChangePct >= 0 ? 'up' : 'down'}`}>
                  {executive.revenueChangePct === null ? 'No prior data' : `${executive.revenueChangePct >= 0 ? '+' : ''}${executive.revenueChangePct}%`}
                </em>
              </div>
            </div>
            <div className="adm-kpi-card">
              <div className="adm-kpi-top"><span className="adm-kpi-label">TOTAL ORDERS &amp; AOV</span></div>
              <div className="adm-kpi-mid"><strong>{executive.totalOrders}</strong></div>
              <div className="adm-kpi-foot">
                <span>Average Order Value: <b>{inr(executive.aov)}</b></span>
              </div>
            </div>
            <div className="adm-kpi-card">
              <div className="adm-kpi-top"><span className="adm-kpi-label">D2C vs B2B SPLIT</span></div>
              <div className="adm-kpi-mid"><strong>{inr(executive.d2cRevenue)}</strong></div>
              <div className="adm-kpi-foot">
                <span>D2C ({executive.d2cOrders}) · B2B {inr(executive.b2bRevenue)} ({executive.b2bOrders})</span>
              </div>
            </div>
            <div className="adm-kpi-card">
              <div className="adm-kpi-top"><span className="adm-kpi-label">CUSTOMER RETENTION</span></div>
              <div className="adm-kpi-mid"><strong>{executive.repeatRate}%</strong></div>
              <div className="adm-kpi-foot">
                <span>New: {executive.newCustomers} · Est. LTV: {inr(executive.ltv)}</span>
              </div>
            </div>
          </section>

          <section className="adm-two-col">
            <div className="adm-card">
              <div className="adm-card-head">
                <div>
                  <span className="adm-eyebrow">SALES VELOCITY</span>
                  <h2>Revenue &amp; Order Growth</h2>
                </div>
                <div className="adm-seg-group">
                  <button type="button" className={metric === 'revenue' ? 'active' : ''} onClick={() => setMetric('revenue')}>Revenue</button>
                  <button type="button" className={metric === 'orders' ? 'active' : ''} onClick={() => setMetric('orders')}>Orders</button>
                </div>
              </div>
              <AnalyticsTrendSvg series={series} metric={metric} />
            </div>

            <div className="adm-card">
              <div className="adm-card-head">
                <div>
                  <span className="adm-eyebrow">CATEGORY MIX</span>
                  <h2>Revenue by Product Category</h2>
                </div>
                <button type="button" className="adm-link-btn" onClick={() => navigate('/admin/reports')}>
                  Full Reports <ArrowUpRight size={14} />
                </button>
              </div>
              {revenueByCategory.length === 0 ? (
                <div className="adm-empty-banner compact">No category sales recorded in this period yet.</div>
              ) : (
                <div className="adm-prod-list">
                  {revenueByCategory.map((c) => {
                    const max = Math.max(...revenueByCategory.map((x) => x.revenue), 1);
                    return (
                      <div key={c.category}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
                          <b>{c.category}</b>
                          <b>{inr(c.revenue)}</b>
                        </div>
                        <div className="adm-mini-bar"><i style={{ width: `${Math.round((c.revenue / max) * 100)}%` }} /></div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </>
      )}

      {section === 'products' && (
        <section className="adm-two-col">
          <div className="adm-card">
            <div className="adm-card-head">
              <div>
                <span className="adm-eyebrow">TOP PERFORMING SKUS</span>
                <h2>Top Products by Revenue</h2>
              </div>
            </div>
            {products.topByRevenue.length === 0 ? (
              <div className="adm-empty-banner compact">No product sales recorded in this period yet. Low-stock products are listed on the right for proactive promotion or restocking.</div>
            ) : (
              <div className="adm-prod-list">
                {products.topByRevenue.map((p) => (
                  <div key={p.name} className="adm-prod-row">
                    <img src={p.image} alt={p.name} className="admin-thumb" />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <b>{p.name}</b>
                      <div style={{ fontSize: 12, color: '#7D6E63' }}>{p.units} units · {inr(p.revenue)} · Stock {p.stockQty}</div>
                    </div>
                    {p.productId && (
                      <button type="button" className="admin-btn sm primary" onClick={() => onPromoteProduct(p)}>
                        <Flame size={12} /> Promote in Content Studio
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="adm-card">
            <div className="adm-card-head">
              <div>
                <span className="adm-eyebrow">ACTIONABLE SKU INSIGHTS</span>
                <h2>Low Stock &amp; Promotion Candidates</h2>
              </div>
            </div>
            <div className="adm-prod-list">
              {products.lowStockHighDemand.map((p) => (
                <div key={p.productId} className="adm-prod-row">
                  <img src={p.image} alt={p.name} className="admin-thumb" />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <b>{p.name}</b>
                    <div style={{ fontSize: 12, color: '#7D6E63' }}>Stock: <b style={{ color: '#B64B35' }}>{p.stockQty}</b> (min {p.minStockLevel}) · {p.units} sold</div>
                  </div>
                  <button type="button" className="admin-btn sm" onClick={() => onPromoteProduct(p)}>
                    <Flame size={12} /> Promote
                  </button>
                </div>
              ))}
            </div>

            {products.declining.length > 0 && (
              <div style={{ marginTop: 16 }}>
                <span className="adm-eyebrow"><TrendingDown size={12} /> DECLINING SALES</span>
                <div className="adm-prod-list" style={{ marginTop: 8 }}>
                  {products.declining.map((p) => (
                    <div key={p.name} className="adm-prod-row">
                      <b>{p.name}</b>
                      <span className="admin-pill red">{p.growthPct}%</span>
                      {p.productId && <button type="button" className="admin-btn sm" onClick={() => onPromoteProduct(p)}>Promote</button>}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {products.growing.length > 0 && (
              <div style={{ marginTop: 16 }}>
                <span className="adm-eyebrow"><TrendingUp size={12} /> FAST GROWING</span>
                <div className="adm-prod-list" style={{ marginTop: 8 }}>
                  {products.growing.map((p) => (
                    <div key={p.name} className="adm-prod-row">
                      <b>{p.name}</b>
                      <span className="admin-pill green">+{p.growthPct}%</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {section === 'b2b' && (
        <div className="adm-card">
          <div className="adm-card-head">
            <div><span className="adm-eyebrow">WHOLESALE &amp; PROCUREMENT</span><h2>B2B Performance Intelligence</h2></div>
            <button type="button" className="adm-link-btn" onClick={() => navigate('/admin/b2b')}>Open B2B Directory <ArrowUpRight size={14} /></button>
          </div>
          <div className="adm-inv-metrics" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
            <div><span>Registered Businesses</span><b>{b2b.totalBusinesses}</b></div>
            <div><span>Approved KYC</span><b>{b2b.approvedBusinesses}</b></div>
            <div><span>Pending KYC</span><b>{b2b.pendingKyc}</b></div>
            <div><span>Total RFQs</span><b>{b2b.totalRfqs}</b></div>
            <div><span>Quotation Acceptance</span><b>{b2b.acceptanceRate}%</b></div>
            <div><span>Avg Quote Value</span><b>{inr(b2b.avgQuotationValue)}</b></div>
            <div><span>Converted RFQs</span><b>{b2b.convertedRfqs}</b></div>
            <div><span>Wholesale Revenue</span><b>{inr(b2b.wholesaleOrderValue)}</b></div>
          </div>
        </div>
      )}

      {section === 'campaigns' && (
        <div className="adm-card">
          <div className="adm-card-head">
            <div><span className="adm-eyebrow">TRACKED EVENTS (D2C &amp; B2B)</span><h2>Campaign &amp; Banner Attribution</h2></div>
            <button type="button" className="adm-link-btn" onClick={() => navigate('/admin/content')}>Open Content Studio <ArrowUpRight size={14} /></button>
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr><th>Campaign</th><th>Type</th><th>Portal</th><th>Status</th><th>Views / Impressions</th><th>Clicks</th><th>CTR</th><th>Add to Cart</th><th>Purchases</th><th>Attributed Revenue</th></tr>
              </thead>
              <tbody>
                {campaigns.map((c) => (
                  <tr key={`${c.entityType}-${c.id}`}>
                    <td><b>{c.title}</b></td>
                    <td>{c.entityType}</td>
                    <td><span className="admin-pill">{c.portal}</span></td>
                    <td><span className="admin-pill">{c.status}</span></td>
                    <td>{c.impressions}</td>
                    <td>{c.clicks}</td>
                    <td>{c.ctr}%</td>
                    <td>{c.addToCarts}</td>
                    <td>{c.purchases}</td>
                    <td><b>{inr(c.attributedRevenue)}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {section === 'operations' && (
        <section className="adm-two-col">
          <div className="adm-card">
            <div className="adm-card-head">
              <div><span className="adm-eyebrow">STOCK VALUATION</span><h2>Inventory Analytics</h2></div>
            </div>
            <div className="adm-inv-metrics">
              <div><span>Total Stock Value</span><b>{inr(inventory.totalStockValue)}</b></div>
              <div><span>Raw Ingredients Value</span><b>{inr(inventory.ingredientStockValue)}</b></div>
              <div><span>Finished Goods Value</span><b>{inr(inventory.finishedStockValue)}</b></div>
              <div><span>Low Stock Ingredients</span><b>{inventory.lowStockIngredients}</b></div>
              <div><span>Low Stock Products</span><b>{inventory.lowStockProducts}</b></div>
              <div><span>Wastage / Damage Logs</span><b>{inventory.wastageCount}</b></div>
            </div>
          </div>
          <div className="adm-card">
            <div className="adm-card-head">
              <div><span className="adm-eyebrow">FINANCE &amp; FULFILMENT</span><h2>Payments &amp; Delivery Health</h2></div>
            </div>
            <div className="adm-inv-metrics">
              <div><span>Successful Payments</span><b>{payments.successful}</b></div>
              <div><span>Failed Payments</span><b>{payments.failed}</b></div>
              <div><span>Refunded Value</span><b>{inr(payments.refundedAmount)}</b></div>
              <div><span>GST Collected</span><b>{inr(payments.gstCollected)}</b></div>
              <div><span>Delivered Orders</span><b>{fulfilment.delivered}</b></div>
              <div><span>Cancelled / Returned</span><b>{fulfilment.cancelled + fulfilment.returned}</b></div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

/* ==========================================================================
   2. DEDICATED REPORTS & EXPORTS WORKSPACE
   ========================================================================== */
export function AdminReportsWorkspace({ setToast }) {
  const [type, setType] = useState('executive');
  const [range, setRange] = useState('30d');
  const [channel, setChannel] = useState('ALL');
  const [report, setReport] = useState(null);
  const [saved, setSaved] = useState([]);
  const [saveName, setSaveName] = useState('');
  const [cadence, setCadence] = useState('none');
  const [loading, setLoading] = useState(true);

  const loadReport = async (t = type, r = range, ch = channel) => {
    setLoading(true);
    try {
      const [rep, sv] = await Promise.all([
        adminFetch(`/api/admin/reports/generate?type=${t}&range=${r}&channel=${ch}`),
        adminFetch('/api/admin/reports/saved'),
      ]);
      setReport(rep);
      setSaved(sv.saved || []);
    } catch (err) {
      setToast(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadReport(type, range, channel); }, [type, range, channel]);

  const exportCsv = () => {
    if (!report || !report.rows.length) {
      setToast('No database records exist for this filter — refusing to generate an empty/fake CSV.');
      return;
    }
    const escape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [report.columns.map(escape).join(','), ...report.rows.map((r) => r.map(escape).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `blendsy-${type}-report-${range}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setToast(`Exported ${report.rows.length} rows to CSV.`);
  };

  const saveCurrentReport = async (e) => {
    e.preventDefault();
    if (!saveName.trim()) {
      setToast('Enter a name for this saved report.');
      return;
    }
    await adminFetch('/api/admin/reports/saved', {
      method: 'POST',
      body: { name: saveName.trim(), reportType: type, filters: { range, channel }, scheduleCadence: cadence },
    });
    setSaveName('');
    setToast('Saved report filter & schedule.');
    await loadReport();
  };

  return (
    <div className="adm-dashboard">
      <div className="adm-intro-bar">
        <div>
          <span className="adm-eyebrow">BUSINESS REPORTING</span>
          <h1>Reports &amp; Exports</h1>
          <p>Generate, filter, save, schedule, and export audited reports directly from BLENDSY&apos;s SQLite database.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="admin-btn primary" onClick={exportCsv}>
            <Download size={14} /> Export CSV
          </button>
          <button type="button" className="admin-btn" onClick={() => window.print()}>
            <Printer size={14} /> Print / PDF Report
          </button>
        </div>
      </div>

      {/* 10 Report Category Pills */}
      <div className="cs-tabs">
        {REPORT_TYPES.map((rt) => (
          <button key={rt.id} type="button" className={type === rt.id ? 'active' : ''} onClick={() => setType(rt.id)}>
            <FileText size={13} /> {rt.label}
          </button>
        ))}
      </div>

      <div className="adm-card">
        <div className="adm-card-head">
          <div>
            <span className="adm-eyebrow">GENERATED FROM LIVE SQLITE DATA</span>
            <h2>{REPORT_TYPES.find((r) => r.id === type)?.label}</h2>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <div className="adm-seg-group">
              {['ALL', 'D2C', 'B2B'].map((ch) => (
                <button key={ch} type="button" className={channel === ch ? 'active' : ''} onClick={() => setChannel(ch)}>{ch}</button>
              ))}
            </div>
            <div className="adm-seg-group">
              {['7d', '30d', '90d', '12m'].map((r) => (
                <button key={r} type="button" className={range === r ? 'active' : ''} onClick={() => setRange(r)}>{r}</button>
              ))}
            </div>
          </div>
        </div>

        {loading ? (
          <div className="adm-loading-state">Generating report...</div>
        ) : !report || report.rows.length === 0 ? (
          <div className="adm-empty-banner">
            <BarChart3 size={22} />
            <div>
              <b>Insufficient database records for this report window</b>
              <p>BLENDSY never fabricates report numbers. Try expanding the date range (e.g. 90d or 12m) or wait for recorded transactions.</p>
            </div>
          </div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>{report.columns.map((c) => <th key={c}>{c}</th>)}</tr>
              </thead>
              <tbody>
                {report.rows.map((row, rIdx) => (
                  <tr key={rIdx}>
                    {row.map((cell, cIdx) => <td key={cIdx}>{cell}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Save & Schedule Reports */}
      <div className="adm-card">
        <div className="adm-card-head">
          <div>
            <span className="adm-eyebrow">SAVED FILTERS &amp; RECURRING SCHEDULES</span>
            <h2>Saved Report Presets</h2>
          </div>
        </div>
        <form onSubmit={saveCurrentReport} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
          <input
            value={saveName}
            onChange={(e) => setSaveName(e.target.value)}
            placeholder="Preset name (e.g. Weekly B2B Wholesale Report)"
            style={{ flex: 1, minWidth: 220, height: 36, borderRadius: 8, border: '1px solid #E9E0D5', padding: '0 12px', fontSize: 13 }}
          />
          <select value={cadence} onChange={(e) => setCadence(e.target.value)} style={{ height: 36, borderRadius: 8, border: '1px solid #E9E0D5', padding: '0 10px', fontSize: 13 }}>
            <option value="none">On-demand only</option>
            <option value="weekly">Weekly schedule</option>
            <option value="monthly">Monthly schedule</option>
          </select>
          <button type="submit" className="admin-btn sm primary"><BookmarkPlus size={13} /> Save Preset</button>
        </form>
        {saved.length === 0 ? (
          <div className="adm-empty-banner compact">No saved report presets yet.</div>
        ) : (
          <div className="adm-prod-list">
            {saved.map((s) => {
              const f = JSON.parse(s.filters_json || '{}');
              return (
                <div key={s.id} className="adm-prod-row">
                  <div style={{ flex: 1 }}>
                    <b>{s.name}</b>
                    <div style={{ fontSize: 12, color: '#7D6E63' }}>
                      {s.report_type} · {f.range || '30d'} · {f.channel || 'ALL'} · Schedule: {s.schedule_cadence}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="admin-btn sm"
                    onClick={() => {
                      setType(s.report_type);
                      setRange(f.range || '30d');
                      setChannel(f.channel || 'ALL');
                    }}
                  >
                    Load
                  </button>
                  <button
                    type="button"
                    className="admin-btn sm danger"
                    onClick={async () => {
                      await adminFetch(`/api/admin/reports/saved/${s.id}`, { method: 'DELETE' });
                      await loadReport();
                    }}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
