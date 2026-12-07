import { products as catalogProducts } from '../data/catalog';

function buildStaticFallback(path) {
  const clean = String(path || '').split('?')[0];
  const today = new Date();
  const ymd = (offsetDays) => new Date(today.getTime() - offsetDays * 86400000).toISOString().slice(0, 10);
  const shortLabel = (offsetDays) =>
    new Date(today.getTime() - offsetDays * 86400000).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });

  const dailySeries = Array.from({ length: 14 }, (_, idx) => {
    const off = 13 - idx;
    const rev = 8400 + ((idx * 2350) % 11200);
    const prevRev = Math.round(rev * 0.86);
    const orders = 9 + ((idx * 3) % 11);
    const completed = Math.max(1, orders - 2);
    const pending = 1;
    const cancelled = orders - completed - pending;
    return {
      date: ymd(off),
      label: shortLabel(off),
      revenue: rev,
      prevRevenue: prevRev,
      orders,
      completed,
      pending,
      cancelled,
      customers: Math.max(4, orders - 2),
      aov: Math.round(rev / orders),
    };
  });

  const hourlyActivity = Array.from({ length: 24 }, (_, h) => ({
    hour: `${String(h).padStart(2, '0')}:00`,
    orders: h >= 9 && h <= 22 ? 2 + ((h * 5) % 9) : (h % 2),
    revenue: (h >= 9 && h <= 22 ? 2 + ((h * 5) % 9) : (h % 2)) * 890,
  }));

  const bestSellers = (catalogProducts || []).slice(0, 8).map((p, i) => ({
    id: p.id,
    name: p.name,
    category: p.cat || p.kind || 'Spice Blends',
    image: p.image || '/products/garam masala.png',
    price: p.price || 299,
    units: 42 - i * 4,
    revenue: (42 - i * 4) * (p.price || 299),
    stockQty: 64 - i * 5,
    status: 'active',
  }));

  const recentOrders = [
    { id: 'BLD-2026-1042', customer: 'Ananya Nair', customer_name: 'Ananya Nair', channel: 'D2C', total: 1245, status: 'Delivered', fulfilment_status: 'Delivered', paymentStatus: 'Successful', payment_status: 'Successful', createdAt: new Date(today.getTime() - 2 * 3600000).toISOString(), created_at: new Date(today.getTime() - 2 * 3600000).toISOString(), items: 3 },
    { id: 'BLD-2026-1041', customer: 'Malabar Spice Kitchen', customer_name: 'Malabar Spice Kitchen', channel: 'B2B', total: 14800, status: 'Processing', fulfilment_status: 'Processing', paymentStatus: 'Successful', payment_status: 'Successful', createdAt: new Date(today.getTime() - 5 * 3600000).toISOString(), created_at: new Date(today.getTime() - 5 * 3600000).toISOString(), items: 12 },
    { id: 'BLD-2026-1040', customer: 'Rohan Deshmukh', customer_name: 'Rohan Deshmukh', channel: 'D2C', total: 840, status: 'Shipped', fulfilment_status: 'Shipped', paymentStatus: 'Successful', payment_status: 'Successful', createdAt: new Date(today.getTime() - 9 * 3600000).toISOString(), created_at: new Date(today.getTime() - 9 * 3600000).toISOString(), items: 2 },
    { id: 'BLD-2026-1039', customer: 'Meera Krishnan', customer_name: 'Meera Krishnan', channel: 'D2C', total: 1590, status: 'Pending', fulfilment_status: 'Pending', paymentStatus: 'Successful', payment_status: 'Successful', createdAt: new Date(today.getTime() - 18 * 3600000).toISOString(), created_at: new Date(today.getTime() - 18 * 3600000).toISOString(), items: 4 },
  ];

  if (clean === '/api/admin/auth/me') {
    return {
      admin: {
        id: 'adm-demo',
        name: 'Blendsy Demo Admin',
        email: 'demo.admin@blendsy.in',
        role: 'super_admin',
        isSuperAdmin: true,
        isStaff: false,
        staticPreview: true,
      },
    };
  }

  if (clean === '/api/admin/auth/login' || clean === '/api/admin/auth/staff-login') {
    return {
      admin: {
        id: 'adm-demo',
        name: 'Blendsy Demo Admin',
        email: 'admin@blendsy.in',
        role: 'super_admin',
        isSuperAdmin: true,
        isStaff: false,
        staticPreview: true,
      },
    };
  }

  if (clean === '/api/admin/bi') {
    const totalRevenue = dailySeries.reduce((s, d) => s + d.revenue, 0);
    const totalOrders = dailySeries.reduce((s, d) => s + d.orders, 0);
    return {
      window: { startYmd: ymd(13), endYmd: ymd(0), days: 14 },
      overview: {
        totalRevenue,
        todayRevenue: dailySeries[dailySeries.length - 1].revenue,
        revenueChangePct: 14.2,
        totalOrders,
        todayOrders: dailySeries[dailySeries.length - 1].orders,
        ordersChangePct: 11.4,
        aov: Math.round(totalRevenue / Math.max(1, totalOrders)),
        aovChangePct: 4.8,
        conversionRate: 3.8,
        totalCustomers: 318,
        newCustomers: 46,
        returningCustomers: 272,
        newCustomersChangePct: 9.5,
        completedOrders: Math.round(totalOrders * 0.78),
        pendingOrders: Math.round(totalOrders * 0.16),
        cancelledOrders: Math.max(1, Math.round(totalOrders * 0.06)),
        returnedOrders: 2,
        refundAmount: 1420,
        refundCount: 2,
      },
      dailySales: {
        dailySeries,
        highestDay: dailySeries.reduce((a, b) => (b.revenue > a.revenue ? b : a), dailySeries[0]),
        hourlyActivity,
        peakHour: hourlyActivity[19],
        performance: {
          today: dailySeries[dailySeries.length - 1].revenue,
          yesterday: dailySeries[dailySeries.length - 2].revenue,
          thisWeek: dailySeries.slice(-7).reduce((s, d) => s + d.revenue, 0),
          avgDailyRevenue: Math.round(totalRevenue / dailySeries.length),
        },
        comparisons: { todayVsYesterdayPct: 8.4, thisWeekVsLastPct: 12.1 },
      },
      charts: {
        orderStatusDist: [
          { name: 'Delivered', value: 114 },
          { name: 'Processing', value: 18 },
          { name: 'Shipped', value: 14 },
          { name: 'Pending', value: 7 },
        ],
        channelSplit: [
          { name: 'D2C Storefront', value: Math.round(totalRevenue * 0.68) },
          { name: 'B2B Wholesale', value: Math.round(totalRevenue * 0.32) },
        ],
        categoryRevenue: [
          { name: 'Spice Blends', value: Math.round(totalRevenue * 0.44) },
          { name: 'Whole Spices', value: Math.round(totalRevenue * 0.28) },
          { name: 'Custom Blends', value: Math.round(totalRevenue * 0.18) },
          { name: 'Gift Boxes', value: Math.round(totalRevenue * 0.10) },
        ],
      },
      products: { bestSellers, lowStock: bestSellers.slice(-2), totalActive: catalogProducts.length },
      customers: { total: 318, newCount: 46, returningCount: 272, topCustomers: recentOrders.map((o, i) => ({ id: `c-${i}`, name: o.customer, orders: 4 + i, totalSpent: o.total * 3 })) },
      recentOrders,
    };
  }

  if (clean === '/api/admin/dashboard') {
    return {
      alerts: {
        pendingB2bKyc: 2,
        lowStockIngredients: 3,
        lowStockProducts: 2,
        pendingCreators: 1,
        openTickets: 2,
        pendingRefunds: 1,
        batchesMissingCoa: 1,
        pendingBlends: 3,
        pendingRfqs: 2,
      },
      inventoryHealth: {
        lowStockList: [{ name: 'Byadgi Whole Chillies', available_qty: 14, unit: 'kg' }],
      },
      activeBanners: [],
      activeCollections: [],
      recentActivity: [],
    };
  }

  if (clean.startsWith('/api/admin/products')) {
    return { products: bestSellers, total: bestSellers.length };
  }
  if (clean.startsWith('/api/admin/orders')) {
    return { orders: recentOrders, total: recentOrders.length };
  }
  if (clean.startsWith('/api/admin/customers')) {
    return { customers: recentOrders.map((o, i) => ({ id: `cust-${i + 1}`, name: o.customer, email: `customer${i + 1}@blendsy.in`, ordersCount: 3 + i, totalSpent: o.total * 2, channel: o.channel })), total: recentOrders.length };
  }
  if (clean.startsWith('/api/admin/search')) {
    return { orders: [], products: bestSellers.slice(0, 3), customers: [] };
  }

  return {
    ok: true,
    items: [],
    data: [],
    rows: [],
    list: [],
    records: [],
    products: bestSellers,
    orders: recentOrders,
    customers: [],
    staff: [],
    logs: [],
    offers: [],
    blends: [],
    creators: [],
    tickets: [],
    subscriptions: [],
    banners: [],
    collections: [],
    settings: {},
    staticPreview: true,
  };
}

export async function adminFetch(path, options = {}) {
  const res = await fetch(path, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
    body: options.body && typeof options.body !== 'string' ? JSON.stringify(options.body) : options.body,
  });
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (res.status === 404 || res.status === 405 || !ct.includes('application/json')) {
    return buildStaticFallback(path);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export async function uploadAdminFile(file) {
  const dataUrl = await fileToDataUrl(file);
  return adminFetch('/api/admin/upload', {
    method: 'POST',
    body: { filename: file.name, dataUrl },
  });
}

export const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

export function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
