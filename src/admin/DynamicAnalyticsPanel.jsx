import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Sparkles, TrendingDown, TrendingUp } from 'lucide-react';
import { inr } from './adminApi';
import { AnimatedMetric, EChartBox } from './AdminCharts';

const METRICS = [
  {
    id: 'revenue',
    label: 'Revenue',
    accent: '#A73B28', // Deep spice red
    accentSoft: 'rgba(167, 59, 40, 0.14)',
    peakAccent: '#D98218', // Turmeric gold highlight for peak day
    panelBg: 'linear-gradient(155deg, #9C3524 0%, #B64B35 100%)',
    format: 'inr',
  },
  {
    id: 'orders',
    label: 'Orders',
    accent: '#416B60', // Muted spice olive
    accentSoft: 'rgba(65, 107, 96, 0.15)',
    peakAccent: '#D98218',
    panelBg: 'linear-gradient(155deg, #32554C 0%, #416B60 100%)',
    format: 'number',
  },
  {
    id: 'customers',
    label: 'Customers',
    accent: '#C46B2E', // Natural warm terracotta-orange
    accentSoft: 'rgba(196, 107, 46, 0.15)',
    peakAccent: '#A73B28',
    panelBg: 'linear-gradient(155deg, #AD5922 0%, #C87132 100%)',
    format: 'number',
  },
  {
    id: 'aov',
    label: 'Avg Order',
    accent: '#6E2B38', // Premium burgundy
    accentSoft: 'rgba(110, 43, 56, 0.14)',
    peakAccent: '#D98218',
    panelBg: 'linear-gradient(155deg, #5B212D 0%, #7A3241 100%)',
    format: 'inr',
  },
];

function groupWeekly(daily = []) {
  if (!daily.length) return [];
  const buckets = [];
  for (let i = 0; i < daily.length; i += 7) {
    const slice = daily.slice(i, i + 7);
    const label = slice.length > 1 ? `${slice[0].label}–${slice[slice.length - 1].label}` : slice[0].label;
    buckets.push({
      label,
      revenue: slice.reduce((s, d) => s + d.revenue, 0),
      prevRevenue: slice.reduce((s, d) => s + d.prevRevenue, 0),
      orders: slice.reduce((s, d) => s + d.orders, 0),
    });
  }
  return buckets;
}

export function DynamicAnalyticsPanel({ bi, navigate }) {
  const [metricId, setMetricId] = useState('revenue');
  const [granularity, setGranularity] = useState('daily'); // daily | weekly | monthly
  const [focusedPoint, setFocusedPoint] = useState(null);

  const activeMetric = METRICS.find((m) => m.id === metricId) || METRICS[0];
  const { overview, dailySales, charts, financials, window: win } = bi;

  // Build real dataset for the active metric & granularity
  const dataset = useMemo(() => {
    if (metricId === 'customers') {
      const src = charts.customerAcquisitionSeries || [];
      return {
        labels: src.map((x) => x.label),
        values: src.map((x) => x.newCustomers),
        compare: src.map((x) => x.returningOrders),
        compareName: 'Returning Orders',
      };
    }

    if (granularity === 'monthly') {
      const m = charts.monthlySeries || [];
      return {
        labels: m.map((x) => x.month),
        values: m.map((x) =>
          metricId === 'orders'
            ? x.orders
            : metricId === 'aov'
            ? (x.orders > 0 ? Math.round(x.revenue / x.orders) : 0)
            : x.revenue
        ),
        compare: null,
        compareName: '',
      };
    }

    if (granularity === 'weekly') {
      const w = groupWeekly(dailySales.dailySeries || []);
      return {
        labels: w.map((x) => x.label),
        values: w.map((x) =>
          metricId === 'orders'
            ? x.orders
            : metricId === 'aov'
            ? (x.orders > 0 ? Math.round(x.revenue / x.orders) : 0)
            : x.revenue
        ),
        compare: metricId === 'revenue' ? w.map((x) => x.prevRevenue) : null,
        compareName: 'Prior Period',
      };
    }

    // Daily (cap to last 14 days for crisp floating value labels above bars)
    const d = (dailySales.dailySeries || []).slice(-14);
    return {
      labels: d.map((x) => x.label),
      values: d.map((x) =>
        metricId === 'orders'
          ? x.orders
          : metricId === 'aov'
          ? (x.orders > 0 ? Math.round(x.revenue / x.orders) : 0)
          : x.revenue
      ),
      compare: metricId === 'revenue' ? d.map((x) => x.prevRevenue) : null,
      compareName: 'Prior Period',
    };
  }, [metricId, granularity, dailySales, charts]);

  const maxVal = Math.max(...dataset.values, 0);
  const peakIdx = maxVal > 0 ? dataset.values.indexOf(maxVal) : -1;
  const hasAnyData = maxVal > 0 || (dataset.compare && dataset.compare.some((v) => v > 0));

  // Primary & supporting stats for the coloured left panel
  const panelStats = useMemo(() => {
    if (metricId === 'orders') {
      const compPct = overview.totalOrders > 0 ? Math.round((overview.completedOrders / overview.totalOrders) * 100) : 0;
      return {
        headline: overview.totalOrders,
        delta: overview.ordersChangePct,
        progressPct: compPct,
        progressLabel: `${compPct}% delivered`,
        rows: [
          ['Today\'s Orders', String(overview.todayOrders)],
          ['Completed', String(overview.completedOrders)],
          ['Pending / Active', String(overview.pendingOrders)],
          ['Cancelled', String(overview.cancelledOrders)],
          ['Peak Hour', dailySales.peakHour ? `${dailySales.peakHour.hour} (${dailySales.peakHour.orders})` : '—'],
        ],
        cta: { label: 'Open Daily Orders', path: '/admin/daily-sales' },
      };
    }
    if (metricId === 'customers') {
      return {
        headline: overview.totalCustomers,
        delta: overview.newCustomersChangePct,
        progressPct: overview.repeatPurchaseRate,
        progressLabel: `${overview.repeatPurchaseRate}% repeat rate`,
        rows: [
          ['New in Period', String(overview.newCustomers)],
          ['Returning Buyers', String(overview.returningCustomers)],
          ['Repeat Rate', `${overview.repeatPurchaseRate}%`],
          ['Avg Spend', inr(bi.customers?.avgCustomerSpend || 0)],
          ['High-Value', String(bi.customers?.segments?.highValue || 0)],
        ],
        cta: { label: 'Customer Intelligence', path: '/admin/customer-analytics' },
      };
    }
    if (metricId === 'aov') {
      const netShare = financials.grossSales > 0 ? Math.round((financials.netSales / financials.grossSales) * 100) : 0;
      return {
        headline: overview.aov,
        delta: overview.aovChangePct,
        progressPct: netShare,
        progressLabel: `${netShare}% net retention`,
        rows: [
          ['Gross Sales', inr(financials.grossSales)],
          ['Net Sales', inr(financials.netSales)],
          ['Discounts', inr(financials.discounts)],
          ['GST Collected', inr(financials.taxCollected)],
          ['Unit COGS / Profit', 'Not configured'],
        ],
        cta: { label: 'Revenue Analytics', path: '/admin/revenue' },
      };
    }
    // Default: Revenue
    const targetPct = dailySales.performance.thisMonth > 0
      ? Math.min(100, Math.round((overview.totalRevenue / Math.max(dailySales.performance.thisMonth, overview.totalRevenue)) * 100))
      : overview.totalRevenue > 0 ? 100 : 0;
    return {
      headline: overview.totalRevenue,
      delta: overview.revenueChangePct,
      progressPct: targetPct,
      progressLabel: `Avg ${inr(dailySales.performance.avgDailyRevenue)} / day`,
      rows: [
        ['Today', inr(dailySales.performance.today)],
        ['This Week', inr(dailySales.performance.thisWeek)],
        ['This Month', inr(dailySales.performance.thisMonth)],
        ['Best Day', dailySales.highestDay ? `${dailySales.highestDay.label} · ${inr(dailySales.highestDay.revenue)}` : '—'],
        ['Refunds', inr(overview.refundAmount)],
      ],
      cta: { label: 'Daily Sales Report', path: '/admin/daily-sales' },
    };
  }, [metricId, overview, dailySales, financials, bi.customers]);

  const formatCompact = (v) => {
    if (!v) return '';
    if (activeMetric.format === 'inr') {
      return v >= 1000 ? `₹${(v / 1000).toFixed(1)}k` : `₹${v}`;
    }
    return String(v);
  };

  const chartOption = useMemo(() => {
    const barData = dataset.values.map((v, i) => ({
      value: v,
      itemStyle: {
        color: i === peakIdx ? activeMetric.peakAccent : activeMetric.accent,
        borderRadius: [7, 7, 2, 2],
      },
    }));

    const series = [
      {
        name: activeMetric.label,
        type: 'bar',
        barMaxWidth: 34,
        data: barData,
        animationDelay: (idx) => idx * 28,
        label: {
          show: true,
          position: 'top',
          distance: 8,
          fontWeight: 700,
          fontSize: 11.5,
          color: '#29201D',
          formatter: (p) => formatCompact(p.value),
        },
        emphasis: {
          focus: 'series',
          itemStyle: {
            shadowBlur: 16,
            shadowColor: activeMetric.accentSoft,
          },
        },
      },
    ];

    if (dataset.compare) {
      series.push({
        name: dataset.compareName,
        type: 'line',
        smooth: true,
        symbol: 'circle',
        symbolSize: 6,
        lineStyle: { width: 2.2, type: 'dashed', color: '#29201D' },
        itemStyle: { color: '#29201D' },
        data: dataset.compare,
        animationDuration: 720,
      });
    }

    return {
      animationDuration: 680,
      animationDurationUpdate: 520,
      animationEasing: 'cubicOut',
      animationEasingUpdate: 'cubicInOut',
      grid: { top: 38, right: 20, bottom: 34, left: 54 },
      legend: { top: 2, right: 4, textStyle: { fontSize: 12, color: '#6B5C53' } },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow', shadowStyle: { color: activeMetric.accentSoft } },
      },
      xAxis: {
        type: 'category',
        data: dataset.labels,
        axisLine: { lineStyle: { color: '#E9E0D5' } },
        axisTick: { show: false },
        axisLabel: { color: '#6B5C53', fontSize: 11.5, margin: 10 },
      },
      yAxis: {
        type: 'value',
        minInterval: activeMetric.format === 'inr' ? undefined : 1,
        splitLine: { lineStyle: { color: '#F2EBE1', type: 'dashed' } },
        axisLabel: {
          color: '#8C7D70',
          fontSize: 11,
          formatter: (v) => (activeMetric.format === 'inr' ? (v >= 1000 ? `₹${(v / 1000).toFixed(1)}k` : `₹${v}`) : v),
        },
      },
      series,
    };
  }, [dataset, peakIdx, activeMetric]);

  return (
    <section className="dyn-stage" aria-label="Dynamic Sales Analytics">
      {/* LEFT DYNAMIC SPICE-COLOURED METRIC PANEL */}
      <div className="dyn-left" style={{ background: activeMetric.panelBg }}>
        <div className="dyn-left-top">
          <span className="dyn-eyebrow">{win.startYmd} → {win.endYmd}</span>
          <div className="dyn-metric-pills" role="tablist" aria-label="Select analytics metric">
            {METRICS.map((m) => (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={metricId === m.id}
                className={metricId === m.id ? 'active' : ''}
                onClick={() => {
                  setMetricId(m.id);
                  setFocusedPoint(null);
                }}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="dyn-hero-num">
          <small>{activeMetric.label} Overview</small>
          <strong>
            <AnimatedMetric value={panelStats.headline} format={activeMetric.format} />
          </strong>
          <div className="dyn-delta-row">
            <span className="dyn-delta-pill">
              {panelStats.delta === null || panelStats.delta === undefined ? (
                'No prior baseline'
              ) : (
                <>
                  {panelStats.delta >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                  {panelStats.delta >= 0 ? '+' : ''}{panelStats.delta}% vs prior
                </>
              )}
            </span>
          </div>
        </div>

        <div className="dyn-progress-wrap">
          <div className="dyn-progress-track">
            <i style={{ width: `${Math.max(4, panelStats.progressPct)}%` }} />
          </div>
          <span>{panelStats.progressLabel}</span>
        </div>

        {focusedPoint && (
          <div className="dyn-focus-chip">
            <Sparkles size={12} />
            <span>
              Selected <b>{focusedPoint.label}</b>: {activeMetric.format === 'inr' ? inr(focusedPoint.value) : focusedPoint.value}
            </span>
          </div>
        )}

        <dl className="dyn-stat-list">
          {panelStats.rows.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>

        <button type="button" className="dyn-cta-btn" onClick={() => navigate(panelStats.cta.path)}>
          {panelStats.cta.label} <ArrowUpRight size={14} />
        </button>
      </div>

      {/* RIGHT LARGE ANIMATED APACHE ECHARTS PANEL */}
      <div className="dyn-right">
        <div className="dyn-right-head">
          <div>
            <h2>{activeMetric.label} Performance</h2>
            <p>
              {peakIdx >= 0
                ? `Peak: ${dataset.labels[peakIdx]} (${activeMetric.format === 'inr' ? inr(maxVal) : maxVal}) · Click any bar to inspect.`
                : 'Live bar chart updates automatically as orders & customers are recorded.'}
            </p>
          </div>
          {metricId !== 'customers' && (
            <div className="adm-seg-group" role="group" aria-label="Chart granularity">
              {[
                ['daily', 'Daily'],
                ['weekly', 'Weekly'],
                ['monthly', 'Monthly'],
              ].map(([id, lbl]) => (
                <button
                  key={id}
                  type="button"
                  className={granularity === id ? 'active' : ''}
                  onClick={() => {
                    setGranularity(id);
                    setFocusedPoint(null);
                  }}
                >
                  {lbl}
                </button>
              ))}
            </div>
          )}
        </div>

        <EChartBox
          option={chartOption}
          height={330}
          empty={!hasAnyData}
          emptyText={`No ${activeMetric.label.toLowerCase()} recorded in this period yet.`}
          onBarClick={(params) => {
            if (params?.name) {
              setFocusedPoint({ label: params.name, value: Number(params.value || 0) });
            }
          }}
        />
      </div>
    </section>
  );
}
