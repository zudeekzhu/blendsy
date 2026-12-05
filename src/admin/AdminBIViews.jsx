import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Clock,
  Download,
  Info,
  Package,
  TrendingDown,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { adminFetch, inr } from './adminApi';
import { AnimatedMetric, DateFilterBar, EChartBox } from './AdminCharts';

function DeltaBadge({ pct }) {
  if (pct === null || pct === undefined) return <span className="bi-delta neutral">No prior data</span>;
  const up = pct >= 0;
  return (
    <span className={`bi-delta ${up ? 'up' : 'down'}`}>
      {up ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
      {up ? '+' : ''}{pct}% vs prior
    </span>
  );
}

function useBIData(setToast) {
  const [preset, setPreset] = useState('30d');
  const [startDate, setStartDate] = useState(() => new Date(Date.now() - 14 * 86400000).toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [channel, setChannel] = useState('ALL');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = async (manual = false) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ preset, channel, _t: String(Date.now()) });
      if (preset === 'custom') {
        qs.set('startDate', startDate);
        qs.set('endDate', endDate);
      }
      const res = await adminFetch(`/api/admin/bi?${qs.toString()}`);
      setData(res);
      if (manual) setToast?.('Analytics synced with latest live data.');
    } catch (err) {
      setToast?.(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(false); }, [preset, startDate, endDate, channel]);

  return { preset, setPreset, startDate, setStartDate, endDate, setEndDate, channel, setChannel, data, loading, reload: () => load(true) };
}

function downloadCsv(filename, columns, rows, setToast) {
  if (!rows.length) {
    setToast?.('No records in the selected date range to export.');
    return;
  }
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [columns.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  setToast?.(`Exported ${rows.length} rows to ${filename}`);
}

/* ==========================================================================
   1. DAILY SALES ANALYTICS (/admin/daily-sales)
   ========================================================================== */
export function AdminDailySalesView({ setToast }) {
  const bi = useBIData(setToast);
  const { data } = bi;

  if (!data) return <div className="adm-loading-state">Loading daily sales analytics...</div>;
  const { dailySales, window: win } = data;
  const { dailySeries, highestDay, lowestDay, hourlyActivity, peakHour, performance, comparisons } = dailySales;
  const hasRev = dailySeries.some((d) => d.revenue > 0 || d.prevRevenue > 0);
  const hasOrders = dailySeries.some((d) => d.orders > 0);

  const dailyRevOption = {
    grid: { top: 28, right: 20, bottom: 32, left: 56 },
    legend: { top: 0, right: 0, textStyle: { fontSize: 12, color: '#6B5C53' } },
    tooltip: { trigger: 'axis' },
    xAxis: { type: 'category', data: dailySeries.map((d) => d.label), axisLine: { lineStyle: { color: '#E9E0D5' } }, axisLabel: { color: '#7D6E63', fontSize: 11 } },
    yAxis: { type: 'value', splitLine: { lineStyle: { color: '#F2EBE1' } }, axisLabel: { color: '#7D6E63', fontSize: 11, formatter: (v) => (v >= 1000 ? `₹${(v / 1000).toFixed(1)}k` : `₹${v}`) } },
    series: [
      { name: 'Current Period (₹)', type: 'bar', barMaxWidth: 26, itemStyle: { color: '#B64B35', borderRadius: [4, 4, 0, 0] }, data: dailySeries.map((d) => d.revenue) },
      { name: 'Previous Period (₹)', type: 'line', smooth: true, symbol: 'circle', symbolSize: 5, lineStyle: { width: 2, type: 'dashed', color: '#416B60' }, itemStyle: { color: '#416B60' }, data: dailySeries.map((d) => d.prevRevenue) },
    ],
  };

  const dailyOrdersOption = {
    grid: { top: 28, right: 20, bottom: 32, left: 42 },
    legend: { top: 0, right: 0, textStyle: { fontSize: 12, color: '#6B5C53' } },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    xAxis: { type: 'category', data: dailySeries.map((d) => d.label), axisLine: { lineStyle: { color: '#E9E0D5' } }, axisLabel: { color: '#7D6E63', fontSize: 11 } },
    yAxis: { type: 'value', minInterval: 1, splitLine: { lineStyle: { color: '#F2EBE1' } }, axisLabel: { color: '#7D6E63', fontSize: 11 } },
    series: [
      { name: 'Completed', type: 'bar', stack: 'ord', barMaxWidth: 22, itemStyle: { color: '#416B60' }, data: dailySeries.map((d) => d.completed) },
      { name: 'Pending / Active', type: 'bar', stack: 'ord', barMaxWidth: 22, itemStyle: { color: '#D98218' }, data: dailySeries.map((d) => d.pending) },
      { name: 'Cancelled', type: 'bar', stack: 'ord', barMaxWidth: 22, itemStyle: { color: '#C95D48', borderRadius: [4, 4, 0, 0] }, data: dailySeries.map((d) => d.cancelled) },
    ],
  };

  const hourlyOption = {
    grid: { top: 22, right: 20, bottom: 32, left: 42 },
    tooltip: { trigger: 'axis' },
    xAxis: { type: 'category', data: hourlyActivity.map((h) => h.hour), axisLine: { lineStyle: { color: '#E9E0D5' } }, axisLabel: { color: '#7D6E63', fontSize: 10.5, interval: 2 } },
    yAxis: { type: 'value', minInterval: 1, splitLine: { lineStyle: { color: '#F2EBE1' } }, axisLabel: { color: '#7D6E63', fontSize: 11 } },
    series: [
      {
        name: 'Orders Placed',
        type: 'line',
        smooth: true,
        areaStyle: { color: 'rgba(182, 75, 53, 0.14)' },
        lineStyle: { width: 2.5, color: '#B64B35' },
        itemStyle: { color: '#B64B35' },
        data: hourlyActivity.map((h) => h.orders),
      },
    ],
  };

  return (
    <div className="bi-page">
      <div className="adm-intro-bar">
        <div>
          <span className="adm-eyebrow">DAILY SALES ANALYTICS · {win.startYmd} → {win.endYmd}</span>
          <h1>Daily Sales Performance</h1>
          <p>Day-by-day revenue trends, order completion breakdown, period comparisons, and peak purchasing hours.</p>
        </div>
        <button
          type="button"
          className="admin-btn primary"
          onClick={() =>
            downloadCsv(
              `blendsy-daily-sales-${win.startYmd}.csv`,
              ['Date', 'Revenue (INR)', 'Prior Period (INR)', 'Total Orders', 'Completed', 'Pending', 'Cancelled'],
              dailySeries.map((d) => [d.date, d.revenue, d.prevRevenue, d.orders, d.completed, d.pending, d.cancelled]),
              setToast
            )
          }
        >
          <Download size={14} /> Export Daily Sales CSV
        </button>
      </div>

      <DateFilterBar {...bi} onRefresh={bi.reload} />

      {/* Sales Performance & Comparisons Strip */}
      <div className="bi-stat-strip">
        <div className="bi-stat-cell">
          <span>Today&apos;s Sales</span>
          <strong><AnimatedMetric value={performance.today} format="inr" /></strong>
          <DeltaBadge pct={comparisons.todayVsYesterdayPct} />
        </div>
        <div className="bi-stat-cell">
          <span>Yesterday</span>
          <strong><AnimatedMetric value={performance.yesterday} format="inr" /></strong>
          <small>Prior full day</small>
        </div>
        <div className="bi-stat-cell">
          <span>This Week</span>
          <strong><AnimatedMetric value={performance.thisWeek} format="inr" /></strong>
          <DeltaBadge pct={comparisons.weekVsPrevWeekPct} />
        </div>
        <div className="bi-stat-cell">
          <span>This Month</span>
          <strong><AnimatedMetric value={performance.thisMonth} format="inr" /></strong>
          <DeltaBadge pct={comparisons.monthVsLastMonthPct} />
        </div>
        <div className="bi-stat-cell">
          <span>Average Daily Revenue</span>
          <strong><AnimatedMetric value={performance.avgDailyRevenue} format="inr" /></strong>
          <small>Across {dailySeries.length} day(s)</small>
        </div>
        <div className="bi-stat-cell">
          <span>Best Sales Day</span>
          <strong>{highestDay ? inr(highestDay.revenue) : '—'}</strong>
          <small>{highestDay ? highestDay.label : 'No sales recorded yet'}</small>
        </div>
      </div>

      {/* Daily Revenue Chart */}
      <section className="bi-section-card">
        <div className="bi-section-head">
          <div>
            <h2>Daily Revenue Comparison</h2>
            <p>Actual daily revenue compared against the previous equivalent period.</p>
          </div>
          {highestDay && (
            <div className="bi-highlight-pills">
              <span className="admin-pill green">Highest: {highestDay.label} ({inr(highestDay.revenue)})</span>
              {lowestDay && <span className="admin-pill amber">Lowest Active: {lowestDay.label} ({inr(lowestDay.revenue)})</span>}
            </div>
          )}
        </div>
        <EChartBox option={dailyRevOption} height={310} empty={!hasRev} emptyText="No daily revenue recorded in this window yet. Orders placed on D2C or B2B will chart here automatically." />
      </section>

      {/* Daily Orders + Hourly Activity */}
      <div className="bi-two-col">
        <section className="bi-section-card">
          <div className="bi-section-head">
            <div>
              <h2>Daily Order Volume</h2>
              <p>Completed, active/pending, and cancelled orders each day.</p>
            </div>
          </div>
          <EChartBox option={dailyOrdersOption} height={270} empty={!hasOrders} emptyText="No orders placed during this date range." />
        </section>

        <section className="bi-section-card">
          <div className="bi-section-head">
            <div>
              <h2>Hourly Sales Activity</h2>
              <p>Order distribution across the 24-hour day to spot peak buying windows.</p>
            </div>
            {peakHour && (
              <span className="admin-pill green"><Clock size={12} /> Peak: {peakHour.hour} ({peakHour.orders} orders)</span>
            )}
          </div>
          <EChartBox option={hourlyOption} height={270} empty={!hasOrders} emptyText="Peak purchasing hours will appear once orders are recorded." />
        </section>
      </div>
    </div>
  );
}

/* ==========================================================================
   2. REVENUE & FINANCIAL ANALYTICS (/admin/revenue)
   ========================================================================== */
export function AdminRevenueAnalyticsView({ setToast }) {
  const bi = useBIData(setToast);
  const { data } = bi;
  if (!data) return <div className="adm-loading-state">Loading revenue analytics...</div>;

  const { financials, charts, window: win } = data;
  const { monthlySeries, categoryRevenue, paymentMethodDist, geoSales } = charts;

  const monthlyOpt = {
    grid: { top: 24, right: 20, bottom: 32, left: 56 },
    tooltip: { trigger: 'axis' },
    xAxis: { type: 'category', data: monthlySeries.map((m) => m.month), axisLine: { lineStyle: { color: '#E9E0D5' } }, axisLabel: { color: '#7D6E63', fontSize: 11 } },
    yAxis: { type: 'value', splitLine: { lineStyle: { color: '#F2EBE1' } }, axisLabel: { color: '#7D6E63', fontSize: 11, formatter: (v) => (v >= 1000 ? `₹${(v / 1000).toFixed(1)}k` : `₹${v}`) } },
    series: [{ name: 'Monthly Revenue', type: 'line', smooth: true, areaStyle: { color: 'rgba(65, 107, 96, 0.14)' }, lineStyle: { width: 2.5, color: '#416B60' }, itemStyle: { color: '#416B60' }, data: monthlySeries.map((m) => m.revenue) }],
  };

  const payOpt = {
    tooltip: { trigger: 'item', formatter: '{b}: ₹{c} ({d}%)' },
    legend: { bottom: 0, textStyle: { fontSize: 12, color: '#6B5C53' } },
    series: [{ type: 'pie', radius: ['48%', '74%'], center: ['50%', '44%'], label: { show: false }, data: paymentMethodDist }],
  };

  const catOpt = {
    grid: { top: 14, right: 24, bottom: 24, left: 120 },
    tooltip: { trigger: 'axis' },
    xAxis: { type: 'value', splitLine: { lineStyle: { color: '#F2EBE1' } }, axisLabel: { color: '#7D6E63', fontSize: 11 } },
    yAxis: { type: 'category', data: categoryRevenue.map((c) => c.category), axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: '#29201D', fontSize: 12 } },
    series: [{ name: 'Revenue', type: 'bar', barMaxWidth: 18, itemStyle: { color: '#B64B35', borderRadius: [0, 4, 4, 0] }, data: categoryRevenue.map((c) => c.revenue) }],
  };

  return (
    <div className="bi-page">
      <div className="adm-intro-bar">
        <div>
          <span className="adm-eyebrow">FINANCIAL INSIGHTS · {win.startYmd} → {win.endYmd}</span>
          <h1>Revenue Analytics</h1>
          <p>Clear separation between gross sales, discounts, refunds, shipping, GST tax collected, and net revenue.</p>
        </div>
      </div>

      <DateFilterBar {...bi} onRefresh={bi.reload} />

      <div className="bi-stat-strip">
        <div className="bi-stat-cell"><span>Gross Sales</span><strong><AnimatedMetric value={financials.grossSales} format="inr" /></strong><small>Item subtotals before discounts</small></div>
        <div className="bi-stat-cell"><span>Net Sales</span><strong style={{ color: '#416B60' }}><AnimatedMetric value={financials.netSales} format="inr" /></strong><small>Gross − Discounts − Refunds</small></div>
        <div className="bi-stat-cell"><span>Discounts Issued</span><strong><AnimatedMetric value={financials.discounts} format="inr" /></strong><small>Coupons &amp; bulk tiers</small></div>
        <div className="bi-stat-cell"><span>Refunds</span><strong style={{ color: financials.refunds > 0 ? '#B64B35' : undefined }}><AnimatedMetric value={financials.refunds} format="inr" /></strong><small>Requested &amp; processed</small></div>
        <div className="bi-stat-cell"><span>GST Tax Collected</span><strong><AnimatedMetric value={financials.taxCollected} format="inr" /></strong><small>5% spice GST</small></div>
        <div className="bi-stat-cell"><span>Shipping Charges</span><strong><AnimatedMetric value={financials.shippingCharges} format="inr" /></strong><small>Standard &amp; express</small></div>
      </div>

      <div className="bi-note-banner">
        <Info size={16} />
        <span><b>Profit &amp; COGS Integrity:</b> {financials.cogsNote}</span>
      </div>

      <section className="bi-section-card">
        <div className="bi-section-head"><div><h2>Monthly Revenue Performance (12 Months)</h2><p>Long-horizon revenue trajectory across all active sales channels.</p></div></div>
        <EChartBox option={monthlyOpt} height={280} empty={!monthlySeries.some((m) => m.revenue > 0)} emptyText="Monthly revenue will plot automatically as orders accumulate." />
      </section>

      <div className="bi-two-col">
        <section className="bi-section-card">
          <div className="bi-section-head"><div><h2>Category-Wise Revenue</h2><p>Sales contribution by spice category.</p></div></div>
          <EChartBox option={catOpt} height={260} empty={!categoryRevenue.some((c) => c.revenue > 0)} emptyText="No category revenue recorded in this period." />
        </section>

        <section className="bi-section-card">
          <div className="bi-section-head"><div><h2>Payment Method Breakdown</h2><p>Share of order value by payment rail.</p></div></div>
          <EChartBox option={payOpt} height={260} empty={paymentMethodDist.length === 0} emptyText="No payment transactions recorded in this period." />
        </section>
      </div>

      {geoSales.length > 0 && (
        <section className="bi-section-card">
          <div className="bi-section-head"><div><h2>Geographic Sales Distribution</h2><p>Cities ranked by recorded delivery revenue.</p></div></div>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>City</th><th>Orders</th><th>Revenue</th></tr></thead>
              <tbody>
                {geoSales.map((g) => (
                  <tr key={g.city}><td><b>{g.city}</b></td><td>{g.orders}</td><td><b>{inr(g.revenue)}</b></td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

/* ==========================================================================
   3. PRODUCT PERFORMANCE INTELLIGENCE (/admin/product-performance)
   ========================================================================== */
export function AdminProductPerformanceView({ setToast, onPromoteProduct }) {
  const bi = useBIData(setToast);
  const [filterMode, setFilterMode] = useState('highest_revenue');
  const [category, setCategory] = useState('All');
  const [selected, setSelected] = useState(null);

  const { data } = bi;
  const list = data?.products?.list || [];
  const categories = useMemo(() => ['All', ...new Set(list.map((p) => p.kind))], [list]);

  const ranked = useMemo(() => {
    const scoped = category === 'All' ? list : list.filter((p) => p.kind === category);
    const copy = [...scoped];
    if (filterMode === 'best_sellers') return copy.sort((a, b) => b.units - a.units || b.revenue - a.revenue);
    if (filterMode === 'low_performers') return copy.sort((a, b) => a.units - b.units || a.revenue - b.revenue);
    if (filterMode === 'lowest_stock') return copy.sort((a, b) => a.stockQty - b.stockQty);
    return copy.sort((a, b) => b.revenue - a.revenue || b.units - a.units);
  }, [list, category, filterMode]);

  if (!data) return <div className="adm-loading-state">Loading product performance intelligence...</div>;

  const topChart = ranked.slice(0, 8);
  const barOpt = {
    grid: { top: 14, right: 24, bottom: 24, left: 150 },
    tooltip: { trigger: 'axis' },
    xAxis: { type: 'value', splitLine: { lineStyle: { color: '#F2EBE1' } }, axisLabel: { color: '#7D6E63', fontSize: 11 } },
    yAxis: { type: 'category', data: topChart.map((p) => p.name).reverse(), axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: '#29201D', fontSize: 11.5 } },
    series: [{ name: 'Revenue (₹)', type: 'bar', barMaxWidth: 18, itemStyle: { color: '#B64B35', borderRadius: [0, 4, 4, 0] }, data: topChart.map((p) => p.revenue).reverse() }],
  };

  return (
    <div className="bi-page">
      <div className="adm-intro-bar">
        <div>
          <span className="adm-eyebrow">PRODUCT INTELLIGENCE</span>
          <h1>Product Performance</h1>
          <p>Ranked SKU sales velocity, tracked views &amp; add-to-cart activity, and live inventory availability.</p>
        </div>
        <button
          type="button"
          className="admin-btn primary"
          onClick={() =>
            downloadCsv(
              `blendsy-product-performance-${data.window.startYmd}.csv`,
              ['SKU', 'Product', 'Category', 'Units Sold', 'Revenue (INR)', 'Views', 'Add to Cart', 'Stock', 'Status'],
              ranked.map((p) => [p.sku, p.name, p.kind, p.units, p.revenue, p.views, p.addToCarts, p.stockQty, p.stockStatus]),
              setToast
            )
          }
        >
          <Download size={14} /> Export Product CSV
        </button>
      </div>

      <DateFilterBar {...bi} onRefresh={bi.reload} />

      <div className="bi-stat-strip">
        <div className="bi-stat-cell"><span>Total Products</span><strong><AnimatedMetric value={data.products.totalProducts} /></strong></div>
        <div className="bi-stat-cell"><span>Active SKUs</span><strong><AnimatedMetric value={data.products.activeProducts} /></strong></div>
        <div className="bi-stat-cell"><span>Low-Stock Alerts</span><strong style={{ color: data.products.lowStockCount > 0 ? '#B64B35' : '#416B60' }}><AnimatedMetric value={data.products.lowStockCount} /></strong></div>
        <div className="bi-stat-cell"><span>Out of Stock</span><strong style={{ color: data.products.outOfStockCount > 0 ? '#B64B35' : '#416B60' }}><AnimatedMetric value={data.products.outOfStockCount} /></strong></div>
      </div>

      <section className="bi-section-card">
        <div className="bi-section-head">
          <div><h2>Product Sales Comparison</h2><p>Revenue comparison across top ranked SKUs in the selected date window.</p></div>
        </div>
        <EChartBox option={barOpt} height={260} empty={!topChart.some((p) => p.revenue > 0)} emptyText="No product revenue recorded in this period yet." />
      </section>

      <section className="bi-section-card">
        <div className="bi-section-head">
          <div><h2>Ranked Product Performance Table</h2><p>Click any product row to inspect detailed metrics.</p></div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <div className="adm-seg-group">
              {[
                ['highest_revenue', 'Highest Revenue'],
                ['best_sellers', 'Best Sellers'],
                ['low_performers', 'Low Performers'],
                ['lowest_stock', 'Lowest Stock'],
              ].map(([id, lbl]) => (
                <button key={id} type="button" className={filterMode === id ? 'active' : ''} onClick={() => setFilterMode(id)}>{lbl}</button>
              ))}
            </div>
            <select value={category} onChange={(e) => setCategory(e.target.value)} style={{ height: 34, borderRadius: 8, border: '1px solid #E9E0D5', padding: '0 10px', fontSize: 12.5 }}>
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>

        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr><th>Product</th><th>Category</th><th>Units Sold</th><th>Revenue</th><th>Views / ATC</th><th>Stock</th><th>Status</th><th /></tr>
            </thead>
            <tbody>
              {ranked.map((p) => (
                <tr key={p.id} onClick={() => setSelected(p)} style={{ cursor: 'pointer' }}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <img src={p.image} alt={p.name} className="admin-thumb" />
                      <div><b>{p.name}</b><div style={{ fontSize: 11, color: '#7D6E63' }}>{p.sku} · D2C {inr(p.price)}</div></div>
                    </div>
                  </td>
                  <td>{p.kind}</td>
                  <td><b>{p.units}</b></td>
                  <td><b>{inr(p.revenue)}</b></td>
                  <td style={{ fontSize: 12, color: '#6B5C53' }}>{p.views} / {p.addToCarts}{p.conversionPct !== null ? ` (${p.conversionPct}%)` : ''}</td>
                  <td><b>{p.stockQty}</b> <small style={{ color: '#8C7D70' }}>/ min {p.minStockLevel}</small></td>
                  <td><span className={`admin-pill ${p.stockStatus === 'In Stock' ? 'green' : p.stockStatus === 'Low Stock' ? 'amber' : 'red'}`}>{p.stockStatus}</span></td>
                  <td>
                    {onPromoteProduct && (
                      <button type="button" className="adm-link-btn" onClick={(e) => { e.stopPropagation(); onPromoteProduct({ productId: p.id, name: p.name }); }}>
                        Promote <ArrowUpRight size={13} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {selected && (
        <div className="admin-modal-bg" onClick={() => setSelected(null)}>
          <div className="admin-modal" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <img src={selected.image} alt={selected.name} className="admin-thumb" style={{ width: 48, height: 48 }} />
                <div><h2 style={{ margin: 0 }}>{selected.name}</h2><small style={{ color: '#7D6E63' }}>{selected.sku} · {selected.kind}</small></div>
              </div>
              <button type="button" className="admin-btn sm" onClick={() => setSelected(null)}><X size={14} /></button>
            </div>
            <div className="adm-inv-metrics">
              <div><span>Revenue (Period)</span><b>{inr(selected.revenue)}</b></div>
              <div><span>Units Sold</span><b>{selected.units}</b></div>
              <div><span>D2C / Wholesale</span><b>{inr(selected.price)} / {inr(selected.wholesalePrice)}</b></div>
              <div><span>Tracked Views</span><b>{selected.views}</b></div>
              <div><span>Add-to-Cart Events</span><b>{selected.addToCarts}</b></div>
              <div><span>Stock Level</span><b>{selected.stockQty} ({selected.stockStatus})</b></div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==========================================================================
   4. CUSTOMER INTELLIGENCE & SEGMENTS (/admin/customer-analytics)
   ========================================================================== */
export function AdminCustomerIntelligenceView({ setToast, initialSegment = 'All' }) {
  const bi = useBIData(setToast);
  const [segmentFilter, setSegmentFilter] = useState(initialSegment);
  const [selectedCust, setSelectedCust] = useState(null);

  const { data } = bi;
  if (!data) return <div className="adm-loading-state">Loading customer intelligence...</div>;

  const { customers, charts } = data;
  const { segments, table } = customers;
  const filtered = segmentFilter === 'All' ? table : table.filter((c) => c.segment === segmentFilter);

  const segOpt = {
    tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
    legend: { bottom: 0, textStyle: { fontSize: 12, color: '#6B5C53' } },
    series: [
      {
        type: 'pie',
        radius: ['46%', '72%'],
        center: ['50%', '44%'],
        label: { show: false },
        data: [
          { name: 'First-Time Buyers', value: segments.firstTime },
          { name: 'Repeat Buyers', value: segments.repeat },
          { name: 'High-Value Customers', value: segments.highValue },
          { name: 'Inactive / Leads', value: segments.inactive },
        ],
      },
    ],
  };

  const acqOpt = {
    grid: { top: 24, right: 20, bottom: 30, left: 40 },
    legend: { top: 0, right: 0, textStyle: { fontSize: 12, color: '#6B5C53' } },
    tooltip: { trigger: 'axis' },
    xAxis: { type: 'category', data: charts.customerAcquisitionSeries.map((x) => x.label), axisLine: { lineStyle: { color: '#E9E0D5' } }, axisLabel: { color: '#7D6E63', fontSize: 11 } },
    yAxis: { type: 'value', minInterval: 1, splitLine: { lineStyle: { color: '#F2EBE1' } }, axisLabel: { color: '#7D6E63', fontSize: 11 } },
    series: [
      { name: 'New Registrations', type: 'bar', barMaxWidth: 20, itemStyle: { color: '#416B60', borderRadius: [4, 4, 0, 0] }, data: charts.customerAcquisitionSeries.map((x) => x.newCustomers) },
      { name: 'Returning Orders', type: 'line', smooth: true, lineStyle: { width: 2.2, color: '#B64B35' }, itemStyle: { color: '#B64B35' }, data: charts.customerAcquisitionSeries.map((x) => x.returningOrders) },
    ],
  };

  return (
    <div className="bi-page">
      <div className="adm-intro-bar">
        <div>
          <span className="adm-eyebrow">CUSTOMER INTELLIGENCE</span>
          <h1>Customer Analytics &amp; Segments</h1>
          <p>Acquisition velocity, repeat purchase rates, customer value segmentation, and individual profiles.</p>
        </div>
        <button
          type="button"
          className="admin-btn primary"
          onClick={() =>
            downloadCsv(
              `blendsy-customers-${data.window.startYmd}.csv`,
              ['Name', 'Email', 'Segment', 'Total Orders', 'Total Spending (INR)', 'Last Purchase', 'Status'],
              filtered.map((c) => [c.name, c.email, c.segment, c.totalOrders, c.totalSpending, c.lastPurchase, c.status]),
              setToast
            )
          }
        >
          <Download size={14} /> Export Customers CSV
        </button>
      </div>

      <DateFilterBar {...bi} onRefresh={bi.reload} />

      <div className="bi-stat-strip">
        <div className="bi-stat-cell"><span>Total Registered</span><strong><AnimatedMetric value={customers.totalCustomers} /></strong></div>
        <div className="bi-stat-cell"><span>New in Period</span><strong><AnimatedMetric value={customers.newCustomers} /></strong></div>
        <div className="bi-stat-cell"><span>Returning Buyers</span><strong><AnimatedMetric value={customers.returningCustomers} /></strong></div>
        <div className="bi-stat-cell"><span>Repeat Purchase Rate</span><strong><AnimatedMetric value={customers.repeatPurchaseRate} format="pct" /></strong></div>
        <div className="bi-stat-cell"><span>Avg Customer Spend</span><strong><AnimatedMetric value={customers.avgCustomerSpend} format="inr" /></strong></div>
      </div>

      <div className="bi-two-col">
        <section className="bi-section-card">
          <div className="bi-section-head"><div><h2>Customer Acquisition &amp; Retention</h2><p>New registrations vs returning customer orders.</p></div></div>
          <EChartBox option={acqOpt} height={260} empty={customers.totalCustomers === 0} emptyText="Customer acquisition trends will plot as accounts register." />
        </section>
        <section className="bi-section-card">
          <div className="bi-section-head"><div><h2>Customer Segmentation</h2><p>Distribution across buyer lifecycle tiers.</p></div></div>
          <EChartBox option={segOpt} height={260} empty={customers.totalCustomers === 0} emptyText="No registered customers yet." />
        </section>
      </div>

      <section className="bi-section-card">
        <div className="bi-section-head">
          <div><h2>Customer Directory &amp; Value Table</h2><p>Click any customer to inspect their spending summary.</p></div>
          <div className="adm-seg-group">
            {['All', 'High-Value', 'Repeat Buyer', 'First-Time Buyer', 'Inactive'].map((seg) => (
              <button key={seg} type="button" className={segmentFilter === seg ? 'active' : ''} onClick={() => setSegmentFilter(seg)}>{seg}</button>
            ))}
          </div>
        </div>
        {filtered.length === 0 ? (
          <div className="adm-empty-banner compact"><Users size={18} /><div><b>No customers match this segment yet.</b></div></div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>Customer</th><th>Email</th><th>Segment</th><th>Total Orders</th><th>Total Spending</th><th>Last Purchase</th><th>Status</th></tr></thead>
              <tbody>
                {filtered.map((c) => (
                  <tr key={c.id} onClick={() => setSelectedCust(c)} style={{ cursor: 'pointer' }}>
                    <td><b>{c.name}</b>{c.city ? <div style={{ fontSize: 11, color: '#7D6E63' }}>{c.city}</div> : null}</td>
                    <td>{c.email}</td>
                    <td><span className="admin-pill">{c.segment}</span></td>
                    <td><b>{c.totalOrders}</b></td>
                    <td><b>{inr(c.totalSpending)}</b></td>
                    <td>{c.lastPurchase}</td>
                    <td><span className={`admin-pill ${c.status === 'active' ? 'green' : 'red'}`}>{c.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedCust && (
        <div className="admin-modal-bg" onClick={() => setSelectedCust(null)}>
          <div className="admin-modal" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
              <h2 style={{ margin: 0 }}>{selectedCust.name}</h2>
              <button type="button" className="admin-btn sm" onClick={() => setSelectedCust(null)}><X size={14} /></button>
            </div>
            <div className="adm-inv-metrics">
              <div><span>Email</span><b style={{ fontSize: 13 }}>{selectedCust.email}</b></div>
              <div><span>Segment</span><b>{selectedCust.segment}</b></div>
              <div><span>Total Orders</span><b>{selectedCust.totalOrders}</b></div>
              <div><span>Lifetime Spend</span><b>{inr(selectedCust.totalSpending)}</b></div>
              <div><span>Last Purchase</span><b>{selectedCust.lastPurchase}</b></div>
              <div><span>Joined</span><b>{selectedCust.joinedAt}</b></div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
