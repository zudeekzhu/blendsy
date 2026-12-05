function toYmd(d) {
  const dt = new Date(d);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function startOfDayMs(d) {
  const dt = new Date(d);
  dt.setHours(0, 0, 0, 0);
  return dt.getTime();
}

function endOfDayMs(d) {
  const dt = new Date(d);
  dt.setHours(23, 59, 59, 999);
  return dt.getTime();
}

function pctChange(curr, prev) {
  if (!prev || prev <= 0) return curr > 0 ? 100 : null;
  return Math.round(((curr - prev) / prev) * 100);
}

export function resolveDateWindow(preset = '30d', startDate = '', endDate = '') {
  const now = new Date();
  let startMs;
  let endMs = endOfDayMs(now);

  if (preset === 'today') {
    startMs = startOfDayMs(now);
  } else if (preset === 'yesterday') {
    const y = new Date(now.getTime() - 86400000);
    startMs = startOfDayMs(y);
    endMs = endOfDayMs(y);
  } else if (preset === '7d') {
    startMs = startOfDayMs(new Date(now.getTime() - 6 * 86400000));
  } else if (preset === 'this_month') {
    startMs = startOfDayMs(new Date(now.getFullYear(), now.getMonth(), 1));
  } else if (preset === 'last_month') {
    startMs = startOfDayMs(new Date(now.getFullYear(), now.getMonth() - 1, 1));
    endMs = endOfDayMs(new Date(now.getFullYear(), now.getMonth(), 0));
  } else if (preset === 'custom' && startDate && endDate) {
    startMs = startOfDayMs(new Date(startDate));
    endMs = endOfDayMs(new Date(endDate));
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || startMs > endMs) {
      startMs = startOfDayMs(new Date(now.getTime() - 29 * 86400000));
      endMs = endOfDayMs(now);
    }
  } else {
    // default 30d
    startMs = startOfDayMs(new Date(now.getTime() - 29 * 86400000));
  }

  const spanMs = Math.max(86400000, endMs - startMs + 1);
  const prevEndMs = startMs - 1;
  const prevStartMs = prevEndMs - spanMs + 1;

  return {
    preset,
    startIso: new Date(startMs).toISOString(),
    endIso: new Date(endMs).toISOString(),
    prevStartIso: new Date(prevStartMs).toISOString(),
    prevEndIso: new Date(prevEndMs).toISOString(),
    startYmd: toYmd(startMs),
    endYmd: toYmd(endMs),
    daysCount: Math.max(1, Math.round(spanMs / 86400000)),
  };
}

export function buildExecutiveBI(db, { preset = '30d', startDate = '', endDate = '', channel = 'ALL' } = {}) {
  const win = resolveDateWindow(preset, startDate, endDate);
  const allOrdersRaw = db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all();
  const scopedOrders =
    channel === 'D2C' || channel === 'B2B'
      ? allOrdersRaw.filter((o) => o.channel === channel)
      : allOrdersRaw;

  const inRange = (o, s, e) => o.created_at >= s && o.created_at <= e;
  const currOrders = scopedOrders.filter((o) => inRange(o, win.startIso, win.endIso));
  const prevOrders = scopedOrders.filter((o) => inRange(o, win.prevStartIso, win.prevEndIso));

  const valid = (arr) => arr.filter((o) => o.fulfilment_status !== 'Cancelled');
  const sumTotal = (arr) => valid(arr).reduce((s, o) => s + Number(o.total || 0), 0);

  // Core period KPIs
  const totalRevenue = sumTotal(currOrders);
  const prevRevenue = sumTotal(prevOrders);
  const totalOrders = currOrders.length;
  const prevOrderCount = prevOrders.length;
  const aov = valid(currOrders).length > 0 ? Math.round(totalRevenue / valid(currOrders).length) : 0;
  const prevAov = valid(prevOrders).length > 0 ? Math.round(prevRevenue / valid(prevOrders).length) : 0;

  // Today / Yesterday / This Week / Prev Week / This Month / Last Month
  const now = new Date();
  const todayWin = resolveDateWindow('today');
  const yestWin = resolveDateWindow('yesterday');
  const weekStart = startOfDayMs(new Date(now.getTime() - 6 * 86400000));
  const prevWeekStart = weekStart - 7 * 86400000;
  const thisMonthWin = resolveDateWindow('this_month');
  const lastMonthWin = resolveDateWindow('last_month');

  const todayOrdersList = scopedOrders.filter((o) => inRange(o, todayWin.startIso, todayWin.endIso));
  const yestOrdersList = scopedOrders.filter((o) => inRange(o, yestWin.startIso, yestWin.endIso));
  const weekOrdersList = scopedOrders.filter((o) => inRange(o, new Date(weekStart).toISOString(), todayWin.endIso));
  const prevWeekOrdersList = scopedOrders.filter((o) => inRange(o, new Date(prevWeekStart).toISOString(), new Date(weekStart - 1).toISOString()));
  const thisMonthOrdersList = scopedOrders.filter((o) => inRange(o, thisMonthWin.startIso, thisMonthWin.endIso));
  const lastMonthOrdersList = scopedOrders.filter((o) => inRange(o, lastMonthWin.startIso, lastMonthWin.endIso));

  const todayRevenue = sumTotal(todayOrdersList);
  const yesterdayRevenue = sumTotal(yestOrdersList);
  const thisWeekRevenue = sumTotal(weekOrdersList);
  const prevWeekRevenue = sumTotal(prevWeekOrdersList);
  const thisMonthRevenue = sumTotal(thisMonthOrdersList);
  const lastMonthRevenue = sumTotal(lastMonthOrdersList);

  // Order status counts
  const pendingOrders = currOrders.filter((o) => ['Pending', 'Order Placed', 'Payment Confirmed', 'Order Processing', 'Packed', 'Shipped', 'Out for Delivery'].includes(o.fulfilment_status)).length;
  const completedOrders = currOrders.filter((o) => o.fulfilment_status === 'Delivered').length;
  const cancelledOrders = currOrders.filter((o) => o.fulfilment_status === 'Cancelled').length;
  const returnedOrders = currOrders.filter((o) => o.fulfilment_status === 'Returned').length;

  const paymentsAll = db.prepare('SELECT * FROM payments_refunds ORDER BY created_at DESC').all();
  const currPayments = paymentsAll.filter((p) => inRange(p, win.startIso, win.endIso));
  const refundCount = currPayments.filter((p) => p.refund_status && p.refund_status !== 'None').length;
  const refundAmount = currPayments.reduce((s, p) => s + Number(p.refund_amount || 0), 0);

  // Daily Sales Analytics (day-by-day across selected window, capped at 90 days for clarity)
  const dayCount = Math.min(90, win.daysCount);
  const dailySeries = [];
  const startDayDate = new Date(win.startIso);
  startDayDate.setHours(0, 0, 0, 0);
  const prevStartDate = new Date(win.prevStartIso);
  prevStartDate.setHours(0, 0, 0, 0);

  for (let i = 0; i < dayCount; i += 1) {
    const d = new Date(startDayDate.getTime() + i * 86400000);
    const ymd = toYmd(d);
    const prevD = new Date(prevStartDate.getTime() + i * 86400000);
    const prevYmd = toYmd(prevD);

    const dayOrders = currOrders.filter((o) => o.created_at.startsWith(ymd));
    const prevDayOrders = prevOrders.filter((o) => o.created_at.startsWith(prevYmd));
    dailySeries.push({
      date: ymd,
      label: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
      revenue: sumTotal(dayOrders),
      prevRevenue: sumTotal(prevDayOrders),
      orders: dayOrders.length,
      completed: dayOrders.filter((o) => o.fulfilment_status === 'Delivered').length,
      pending: dayOrders.filter((o) => !['Delivered', 'Cancelled', 'Returned'].includes(o.fulfilment_status)).length,
      cancelled: dayOrders.filter((o) => o.fulfilment_status === 'Cancelled').length,
    });
  }

  const nonZeroDays = dailySeries.filter((d) => d.revenue > 0);
  const highestDay = nonZeroDays.length ? nonZeroDays.reduce((a, b) => (b.revenue > a.revenue ? b : a)) : null;
  const lowestDay = nonZeroDays.length ? nonZeroDays.reduce((a, b) => (b.revenue < a.revenue ? b : a)) : null;
  const avgDailyRevenue = dayCount > 0 ? Math.round(totalRevenue / dayCount) : 0;

  // Hourly Sales Activity (00:00 -> 23:00)
  const hourlyActivity = Array.from({ length: 24 }, (_, h) => ({
    hour: `${String(h).padStart(2, '0')}:00`,
    orders: 0,
    revenue: 0,
  }));
  for (const o of currOrders) {
    const hr = new Date(o.created_at).getHours();
    if (hr >= 0 && hr < 24) {
      hourlyActivity[hr].orders += 1;
      if (o.fulfilment_status !== 'Cancelled') hourlyActivity[hr].revenue += Number(o.total || 0);
    }
  }
  const peakHour = hourlyActivity.reduce((best, h) => (h.orders > best.orders ? h : best), hourlyActivity[0]);

  // Monthly Revenue Performance (last 12 months)
  const monthlySeries = [];
  for (let i = 11; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const pref = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const bucket = scopedOrders.filter((o) => o.created_at.startsWith(pref));
    monthlySeries.push({
      month: d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }),
      revenue: sumTotal(bucket),
      orders: bucket.length,
    });
  }

  // Order Status Distribution & Payment Method Distribution
  const statusMap = {};
  const payMap = {};
  const geoMap = {};
  for (const o of currOrders) {
    const st = o.fulfilment_status || 'Order Placed';
    statusMap[st] = (statusMap[st] || 0) + 1;
    const pm = o.payment_method || 'UPI';
    payMap[pm] = (payMap[pm] || 0) + Number(o.total || 0);
    let city = '';
    try {
      const del = JSON.parse(o.delivery_json || '{}');
      city = (del.city || '').trim();
    } catch {}
    if (city) {
      if (!geoMap[city]) geoMap[city] = { city, orders: 0, revenue: 0 };
      geoMap[city].orders += 1;
      if (o.fulfilment_status !== 'Cancelled') geoMap[city].revenue += Number(o.total || 0);
    }
  }

  const orderStatusDist = Object.entries(statusMap).map(([name, value]) => ({ name, value }));
  const paymentMethodDist = Object.entries(payMap).map(([name, value]) => ({ name, value }));
  const geoSales = Object.values(geoMap).sort((a, b) => b.revenue - a.revenue).slice(0, 10);

  // Financial Insights (strictly separating gross, discounts, refunds, shipping, tax, net)
  const grossSales = valid(currOrders).reduce((s, o) => s + Number(o.subtotal || o.total || 0), 0);
  const totalDiscounts = valid(currOrders).reduce((s, o) => s + Number(o.discount || 0), 0);
  const totalShipping = valid(currOrders).reduce((s, o) => s + Number(o.delivery_fee || 0), 0);
  const totalTax = valid(currOrders).reduce((s, o) => s + Number(o.gst_tax || 0), 0);
  const netSales = Math.max(0, grossSales - totalDiscounts - refundAmount);

  // Product Performance Intelligence (all products + actual sales + tracked events)
  const allProducts = db.prepare('SELECT * FROM products ORDER BY id ASC').all();
  const orderItemsCurr = db.prepare(`
    SELECT oi.product_id, oi.name, SUM(oi.qty) as units, SUM(oi.qty * oi.unit_price) as revenue
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    WHERE o.fulfilment_status != 'Cancelled' AND o.created_at >= ? AND o.created_at <= ?
    GROUP BY oi.product_id, oi.name
  `).all(win.startIso, win.endIso);
  const salesByProdId = new Map(orderItemsCurr.filter((x) => x.product_id).map((x) => [Number(x.product_id), x]));

  const eventsCurr = db.prepare('SELECT event_type, product_id FROM content_events WHERE created_at >= ? AND created_at <= ?').all(win.startIso, win.endIso);
  const viewsByProd = {};
  const atcByProd = {};
  let totalViews = 0;
  for (const ev of eventsCurr) {
    if (ev.event_type === 'product_view') {
      totalViews += 1;
      if (ev.product_id) viewsByProd[ev.product_id] = (viewsByProd[ev.product_id] || 0) + 1;
    }
    if (ev.event_type === 'add_to_cart' && ev.product_id) {
      atcByProd[ev.product_id] = (atcByProd[ev.product_id] || 0) + 1;
    }
  }

  const productIntelligence = allProducts.map((p) => {
    const s = salesByProdId.get(p.id);
    const units = Number(s?.units || 0);
    const revenue = Number(s?.revenue || 0);
    const views = viewsByProd[p.id] || 0;
    const addToCarts = atcByProd[p.id] || 0;
    const conversionPct = views > 0 ? Number(((units / views) * 100).toFixed(1)) : null;
    const stockStatus = Number(p.stock_qty) <= 0 ? 'Out of Stock' : Number(p.stock_qty) <= Number(p.min_stock_level) ? 'Low Stock' : 'In Stock';
    return {
      id: p.id,
      sku: p.sku,
      name: p.name,
      kind: p.kind,
      image: p.image || '/products/garam masala.png',
      price: Number(p.price),
      wholesalePrice: Number(p.wholesale_price),
      units,
      revenue,
      views,
      addToCarts,
      conversionPct,
      stockQty: Number(p.stock_qty),
      minStockLevel: Number(p.min_stock_level),
      stockStatus,
      published: Boolean(p.published),
    };
  });

  const catRevMap = {};
  for (const p of productIntelligence) {
    if (!catRevMap[p.kind]) catRevMap[p.kind] = { category: p.kind, revenue: 0, units: 0, products: 0 };
    catRevMap[p.kind].revenue += p.revenue;
    catRevMap[p.kind].units += p.units;
    catRevMap[p.kind].products += 1;
  }
  const categoryRevenue = Object.values(catRevMap).sort((a, b) => b.revenue - a.revenue);

  // Customer Intelligence & Segmentation
  const customersAll = db.prepare('SELECT * FROM customers ORDER BY created_at DESC').all();
  const newCustomers = customersAll.filter((c) => inRange(c, win.startIso, win.endIso)).length;
  const prevNewCustomers = customersAll.filter((c) => inRange(c, win.prevStartIso, win.prevEndIso)).length;

  const ordersByCust = {};
  for (const o of allOrdersRaw) {
    if (o.fulfilment_status === 'Cancelled') continue;
    const key = o.customer_id || (o.customer_email || '').toLowerCase();
    if (!key) continue;
    if (!ordersByCust[key]) ordersByCust[key] = { count: 0, spend: 0, lastAt: o.created_at };
    ordersByCust[key].count += 1;
    ordersByCust[key].spend += Number(o.total || 0);
    if (o.created_at > ordersByCust[key].lastAt) ordersByCust[key].lastAt = o.created_at;
  }

  const sixtyDaysAgo = new Date(now.getTime() - 60 * 86400000).toISOString();
  const customerTable = customersAll.map((c) => {
    const stats = ordersByCust[c.id] || ordersByCust[(c.email || '').toLowerCase()] || { count: 0, spend: 0, lastAt: '' };
    let segment = 'Inactive';
    if (stats.spend >= 2000) segment = 'High-Value';
    else if (stats.count >= 2) segment = 'Repeat Buyer';
    else if (stats.count === 1) segment = 'First-Time Buyer';
    else if (c.created_at >= sixtyDaysAgo) segment = 'New Lead';
    return {
      id: c.id,
      name: c.name,
      email: c.email,
      phone: c.phone || '',
      city: c.city || '',
      totalOrders: stats.count,
      totalSpending: Math.round(stats.spend),
      lastPurchase: stats.lastAt ? stats.lastAt.slice(0, 10) : '—',
      status: c.status || 'active',
      segment,
      joinedAt: c.created_at.slice(0, 10),
    };
  });

  const buyers = customerTable.filter((c) => c.totalOrders > 0);
  const returningCustomers = buyers.filter((c) => c.totalOrders >= 2).length;
  const repeatPurchaseRate = buyers.length > 0 ? Math.round((returningCustomers / buyers.length) * 100) : 0;
  const avgCustomerSpend = buyers.length > 0 ? Math.round(buyers.reduce((s, c) => s + c.totalSpending, 0) / buyers.length) : 0;
  const conversionRate = totalViews > 0 ? Number(((valid(currOrders).length / totalViews) * 100).toFixed(1)) : null;

  const segments = {
    firstTime: customerTable.filter((c) => c.segment === 'First-Time Buyer').length,
    repeat: customerTable.filter((c) => c.segment === 'Repeat Buyer').length,
    highValue: customerTable.filter((c) => c.segment === 'High-Value').length,
    inactive: customerTable.filter((c) => c.segment === 'Inactive' || c.segment === 'New Lead').length,
  };

  // Customer Acquisition Series (aligned to monthly or daily buckets)
  const customerAcquisitionSeries = dailySeries.slice(-14).map((d) => {
    const newReg = customersAll.filter((c) => c.created_at.startsWith(d.date)).length;
    const dayOrds = currOrders.filter((o) => o.created_at.startsWith(d.date));
    const ret = dayOrds.filter((o) => {
      const k = o.customer_id || (o.customer_email || '').toLowerCase();
      return (ordersByCust[k]?.count || 0) >= 2;
    }).length;
    return { label: d.label, newCustomers: newReg, returningOrders: ret };
  });

  return {
    window: win,
    channel,
    lastUpdated: new Date().toISOString(),
    overview: {
      totalRevenue,
      prevRevenue,
      revenueChangePct: pctChange(totalRevenue, prevRevenue),
      todayRevenue,
      yesterdayRevenue,
      todayVsYesterdayPct: pctChange(todayRevenue, yesterdayRevenue),
      totalOrders,
      prevOrderCount,
      ordersChangePct: pctChange(totalOrders, prevOrderCount),
      todayOrders: todayOrdersList.length,
      yesterdayOrders: yestOrdersList.length,
      aov,
      prevAov,
      aovChangePct: pctChange(aov, prevAov),
      totalCustomers: customersAll.length,
      newCustomers,
      prevNewCustomers,
      newCustomersChangePct: pctChange(newCustomers, prevNewCustomers),
      returningCustomers,
      repeatPurchaseRate,
      conversionRate,
      pendingOrders,
      completedOrders,
      cancelledOrders,
      returnedOrders,
      refundCount,
      refundAmount,
    },
    dailySales: {
      dailySeries,
      highestDay,
      lowestDay,
      hourlyActivity,
      peakHour: peakHour?.orders > 0 ? peakHour : null,
      performance: {
        today: todayRevenue,
        yesterday: yesterdayRevenue,
        thisWeek: thisWeekRevenue,
        prevWeek: prevWeekRevenue,
        thisMonth: thisMonthRevenue,
        lastMonth: lastMonthRevenue,
        avgDailyRevenue,
        bestDay: highestDay,
      },
      comparisons: {
        todayVsYesterdayPct: pctChange(todayRevenue, yesterdayRevenue),
        weekVsPrevWeekPct: pctChange(thisWeekRevenue, prevWeekRevenue),
        monthVsLastMonthPct: pctChange(thisMonthRevenue, lastMonthRevenue),
      },
    },
    charts: {
      monthlySeries,
      categoryRevenue,
      orderStatusDist,
      paymentMethodDist,
      geoSales,
      customerAcquisitionSeries,
    },
    financials: {
      grossSales,
      netSales,
      discounts: totalDiscounts,
      refunds: refundAmount,
      shippingCharges: totalShipping,
      taxCollected: totalTax,
      cogsAvailable: false,
      cogsNote: 'Product-level unit COGS is not yet configured in the SKU table; profit figures are intentionally omitted rather than estimated.',
    },
    products: {
      list: productIntelligence,
      totalProducts: allProducts.length,
      activeProducts: allProducts.filter((p) => p.published).length,
      lowStockCount: productIntelligence.filter((p) => p.stockStatus === 'Low Stock').length,
      outOfStockCount: productIntelligence.filter((p) => p.stockStatus === 'Out of Stock').length,
      bestSellers: [...productIntelligence].sort((a, b) => b.revenue - a.revenue || b.units - a.units).slice(0, 6),
    },
    customers: {
      totalCustomers: customersAll.length,
      newCustomers,
      returningCustomers,
      repeatPurchaseRate,
      avgCustomerSpend,
      segments,
      table: customerTable,
      mostValuable: [...customerTable].sort((a, b) => b.totalSpending - a.totalSpending).slice(0, 5),
      recentRegistrations: customerTable.slice(0, 6),
    },
    recentOrders: currOrders.slice(0, 8),
  };
}
