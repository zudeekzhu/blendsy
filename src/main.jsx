import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Bell,
  Boxes,
  Building2,
  ChartNoAxesCombined,
  Check,
  ChefHat,
  ChevronDown,
  CircleHelp,
  Clapperboard,
  ClipboardList,
  Compass,
  Factory,
  FileText,
  FlaskConical,
  Globe2,
  Headphones,
  Heart,
  Home,
  LayoutDashboard,
  Leaf,
  LogIn,
  LogOut,
  Menu,
  MessageCircle,
  Network,
  Package,
  PackageCheck,
  Search,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Tags,
  Truck,
  UserRound,
  Wallet,
  X,
} from 'lucide-react';
import './styles/tokens.css';
import './style.css';
import './styles/motion.css';
import {
  demoCreators,
  initialCreatorBlends,
  products,
  purchasableProducts,
  recipes,
  samplePantryItems,
} from './data/catalog';
import { HomeShowcase } from './components/HomeShowcase';
import { AnimatedIcon, Field, Logo, MobileTopTabs, PageIntro } from './components/SharedUI';
import {
  ExplorePage,
  MyBlendsPage,
  ProductDetailsPage,
  ProfilePage,
  RecipeDetailPage,
  RecipesPage,
  ReelsPage,
} from './components/D2CPages';
import {
  B2BOrdersPage,
  BulkOrdersPage,
  BusinessOverviewPage,
  BusinessProfilePage,
  FormulationsPage,
  InventoryPage,
  PrivateLabelPage,
  RequestQuotePage,
  SamplesPage,
  WholesaleCataloguePage,
} from './components/B2BPages';
import {
  BusinessPartnerNetworkPage,
  BusinessSupportCentrePage,
  CustomManufacturingPage,
  DistributorExportPage,
  QualityTraceabilityPage,
} from './components/B2BNewPages';
import { AuthScreen, ExperienceSwitcherModal } from './components/AuthAndOnboarding';
import { BlendsyDemoLogin } from './components/BlendsyDemoLogin';
import { MyCardPage } from './components/MyCardPage';
import { MyPantryPage } from './components/MyPantryPage';
import {
  CartAndCheckout,
  OrdersPage,
  TRACKING_STAGES,
} from './components/CartCheckoutAndOrders';
import {
  BlendCreatorsPage,
  CreatorDashboardPage,
  CreatorProfilePage,
  CreatorRegisterPage,
} from './components/CreatorPages';
import { CREATOR_NAV_SECTIONS, CreatorStudioWorkspace } from './components/CreatorStudioWorkspace';
import { WishlistPage } from './components/WishlistPage';
import { CareersPage, CompanyInfoPage } from './components/CareersAndInfoPages';
import { FreshGalleryPage } from './components/FreshGalleryPage';
import { NotificationsPage } from './components/NotificationsPage';
import { BlendLabFlow } from './components/BlendLabFlow';
import { AdminApp } from './admin/AdminApp';

const safeParse = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

function App({ initialSession = null, onGlobalLogout, blockedNotice = '' } = {}) {
  const [user, setUser] = useState(() => initialSession?.user || safeParse('blendsy-current-user', null));
  const [authMode, setAuthMode] = useState(false);
  const [showExpModal, setShowExpModal] = useState(false);

  const initialIsCreatorUrl = window.location.pathname.startsWith('/creator');
  const initialIsFreshGalleryUrl = window.location.pathname === '/fresh-gallery' || window.location.pathname.startsWith('/fresh-gallery/');
  const initialIsNotificationsUrl = window.location.pathname === '/notifications' || window.location.pathname.startsWith('/notifications/');
  const initialIsBlendLabUrl = window.location.pathname === '/blend-lab' || window.location.pathname.startsWith('/blend-lab/');
  const initialIsVerifiedCreator = Boolean(initialSession?.user?.isVerifiedCreator);
  const [mode, setMode] = useState(() => {
    if (initialIsFreshGalleryUrl || initialIsNotificationsUrl || initialIsBlendLabUrl) return 'D2C';
    if (initialSession?.accountType === 'creator' || (initialIsCreatorUrl && initialIsVerifiedCreator)) return 'CREATOR';
    if (initialSession?.accountType === 'b2b') return 'B2B';
    if (initialSession?.accountType === 'customer') return 'D2C';
    if (initialIsCreatorUrl) return 'D2C';
    return localStorage.getItem('blendsy-mode') || 'D2C';
  });
  const defaultD2cPage = () => 'Home';
  const [page, setPage] = useState(() => {
    if (initialIsNotificationsUrl) return 'All Notifications';
    if (initialIsFreshGalleryUrl) return 'Fresh Gallery';
    if (initialIsBlendLabUrl) return 'Blend Lab';
    if (initialSession?.accountType === 'creator' || (initialIsCreatorUrl && initialIsVerifiedCreator)) return 'Creator Dashboard';
    if (initialSession?.accountType === 'b2b') return 'Wholesale catalogue';
    if (initialSession?.accountType === 'customer') return defaultD2cPage();
    if (initialIsCreatorUrl) return 'Creator Dashboard';
    return mode === 'B2B' ? 'Wholesale catalogue' : mode === 'CREATOR' ? 'Creator Dashboard' : defaultD2cPage();
  });
  const [navStack, setNavStack] = useState([]);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(
    () => typeof window !== 'undefined' && window.innerWidth <= 767
  );
  const hamburgerBtnRef = useRef(null);
  const drawerCloseBtnRef = useRef(null);
  const wasMobileOpenRef = useRef(false);
  const blendIframeRef = useRef(null);
  const [blendLabSession, setBlendLabSession] = useState({ mode: 'new', blend: null, nonce: 0 });
  const [openB2bGroups, setOpenB2bGroups] = useState({
    BUSINESS: true,
    'PRODUCTS & CUSTOMIZATION': true,
    PROCUREMENT: true,
    'BUSINESS GROWTH': true,
  });
  const [cart, setCart] = useState(() => safeParse('blendsy-cart', []));
  const [wishlist, setWishlist] = useState(() => safeParse('blendsy-saved', []));
  const [customBlends, setCustomBlends] = useState(() =>
    safeParse('blendsy-custom-blends', [])
  );
  const [pantry, setPantry] = useState(() =>
    safeParse('blendsy-pantry', samplePantryItems)
  );
  const [paymentMethods, setPaymentMethods] = useState(() =>
    safeParse('blendsy-payment-methods', [])
  );

  const [creators, setCreators] = useState(() =>
    safeParse('blendsy-creators', demoCreators)
  );
  const [creatorBlends, setCreatorBlends] = useState(() =>
    safeParse('blendsy-creator-blends', initialCreatorBlends)
  );
  const [registeredCreator, setRegisteredCreator] = useState(() =>
    safeParse('blendsy-my-creator-profile', null)
  );
  const [selectedCreatorId, setSelectedCreatorId] = useState(demoCreators[0].id);
  const [creatorFollows, setCreatorFollows] = useState(() =>
    safeParse('blendsy-creator-follows', [])
  );

  const [notifications, setNotifications] = useState([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);

  const loadNotifications = () => {
    setNotificationsLoading(true);
    fetch('/api/notifications', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.notifications)) {
          setNotifications(data.notifications);
        }
      })
      .catch(() => { })
      .finally(() => setNotificationsLoading(false));
  };

  useEffect(() => {
    if (user?.id) loadNotifications();
  }, [user?.id]);

  const unreadNotifCount = useMemo(
    () => notifications.filter((n) => !n.is_read).length,
    [notifications]
  );

  const markNotificationRead = async (id) => {
    setNotifications((old) => old.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    try {
      await fetch(`/api/notifications/${encodeURIComponent(id)}/read`, {
        method: 'PATCH',
        credentials: 'same-origin',
      });
    } catch {
      // keep optimistic update
    }
  };

  const markAllNotificationsRead = async () => {
    setNotifications((old) => old.map((n) => ({ ...n, is_read: true })));
    try {
      await fetch('/api/notifications/mark-all-read', {
        method: 'POST',
        credentials: 'same-origin',
      });
    } catch {
      // keep optimistic update
    }
  };

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [toast, setToast] = useState('');
  const [blendName, setBlendName] = useState('My Signature Masala');
  const [business, setBusiness] = useState(() =>
    safeParse('blendsy-business', { name: 'Your business', type: 'Restaurant' })
  );
  const [profile, setProfile] = useState(() =>
    safeParse('blendsy-profile', {
      name: user?.name || '',
      email: user?.email || '',
      phone: '',
      city: '',
      heat: 'Medium',
    })
  );
  const [orders, setOrders] = useState(() => safeParse('blendsy-orders', []));
  const [rfqs, setRfqs] = useState(() => safeParse('blendsy-rfqs', []));
  const [samples, setSamples] = useState(() => safeParse('blendsy-samples', []));
  const [inventory, setInventory] = useState(() =>
    safeParse(
      'blendsy-inventory',
      purchasableProducts.slice(0, 6).map((p) => ({
        id: p.id,
        name: p.name,
        available: '',
        reserved: '',
        reorderAt: 5,
      }))
    )
  );
  const [form, setForm] = useState({});
  const [supportForm, setSupportForm] = useState({ email: '', topic: '', message: '' });
  const [liveProducts, setLiveProducts] = useState(purchasableProducts);
  const [liveBanners, setLiveBanners] = useState([]);
  const [liveCollections, setLiveCollections] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [selectedRecipe, setSelectedRecipe] = useState(recipes[0]);

  const trackEvent = (eventType, entityType, entityId, extra = {}) => {
    fetch('/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventType,
        portal: mode === 'B2B' ? 'B2B' : 'D2C',
        entityType,
        entityId: String(entityId),
        ...extra,
      }),
    }).catch(() => { });
  };

  // Sync live catalog (prices, stock, banners, weekly merchandising collections) & orders from backend SQLite API
  useEffect(() => {
    let active = true;
    fetch('/api/catalog')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (Array.isArray(data.products) && data.products.length > 0) {
          setLiveProducts(data.products);
        }
        if (Array.isArray(data.banners)) {
          setLiveBanners(data.banners);
        }
        if (Array.isArray(data.collections)) {
          setLiveCollections(data.collections);
        }
        if (Array.isArray(data.creators) && data.creators.length > 0) {
          setCreators(data.creators);
        }
        if (Array.isArray(data.creatorBlends) && data.creatorBlends.length > 0) {
          setCreatorBlends((prev) => {
            const byId = new Map(prev.map((b) => [String(b.id), b]));
            for (const item of data.creatorBlends) {
              byId.set(String(item.id), item);
            }
            return Array.from(byId.values());
          });
        }
      })
      .catch(() => { });

    fetch('/api/orders')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data || !Array.isArray(data.orders) || data.orders.length === 0) return;
        setOrders((localOrders) => {
          const byId = new Map(localOrders.map((o) => [o.id, o]));
          for (const srv of data.orders) {
            const existing = byId.get(srv.id) || {};
            byId.set(srv.id, {
              ...existing,
              id: srv.id,
              date: existing.date || new Date(srv.created_at).toLocaleDateString('en-IN'),
              expectedDelivery: srv.estimated_delivery || existing.expectedDelivery || '',
              items: existing.items || srv.items || [],
              total: Number(srv.total),
              discount: Number(srv.discount || 0),
              deliveryFee: Number(srv.delivery_fee || 0),
              delivery: srv.delivery || existing.delivery || {},
              paymentMethod: srv.payment_method || existing.paymentMethod || 'UPI',
              paymentStatus: srv.payment_status,
              trackingStep: Number(srv.tracking_step || 0),
              deliveryStatus: srv.fulfilment_status,
              status: srv.fulfilment_status,
              courier: srv.courier || '',
              awbNumber: srv.awb_number || '',
            });
          }
          return Array.from(byId.values());
        });
      })
      .catch(() => { });

    return () => { active = false; };
  }, []);

  const allProducts = useMemo(
    () => [...liveProducts, ...products.filter((p) => p.purchasable === false), ...creatorBlends],
    [liveProducts, creatorBlends]
  );

  useEffect(() => localStorage.setItem('blendsy-cart', JSON.stringify(cart)), [cart]);
  useEffect(() => localStorage.setItem('blendsy-saved', JSON.stringify(wishlist)), [wishlist]);
  useEffect(
    () => localStorage.setItem('blendsy-custom-blends', JSON.stringify(customBlends)),
    [customBlends]
  );
  useEffect(() => localStorage.setItem('blendsy-orders', JSON.stringify(orders)), [orders]);
  useEffect(() => localStorage.setItem('blendsy-rfqs', JSON.stringify(rfqs)), [rfqs]);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(''), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  const pushNotification = (text, opts = {}) => {
    const title = opts.title || 'Blendsy Update';
    const type = opts.type || 'general';
    const destination = opts.destination || '';
    const tempId = 'notif-' + Date.now();
    const createdAt = new Date().toISOString();
    setNotifications((old) => [
      { id: tempId, title, description: text, type, destination, is_read: false, created_at: createdAt },
      ...old,
    ]);
    fetch('/api/notifications', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, description: text, type, destination }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.notification) {
          setNotifications((old) => old.map((n) => (n.id === tempId ? data.notification : n)));
        }
      })
      .catch(() => { });
  };

  const ROOT_D2C_TABS = ['Home', 'Explore', 'Blend Lab', 'Blendio', 'Blend Creators'];
  const ROOT_B2B_TABS = ['Business overview', 'Inventory', 'Samples', 'Bulk orders', 'Request a quote', 'Private label'];

  const go = (p) => {
    setPage((prev) => {
      if (prev && prev !== p && prev !== 'Welcome') {
        setNavStack((s) => (ROOT_D2C_TABS.includes(p) || ROOT_B2B_TABS.includes(p) ? [] : [...s.slice(-9), prev]));
      }
      return p;
    });
    if (p === 'Blend Lab') {
      if (window.location.pathname !== '/blend-lab') {
        window.history.pushState({}, '', '/blend-lab');
      }
    } else if (p === 'Fresh Gallery') {
      if (window.location.pathname !== '/fresh-gallery') {
        window.history.pushState({}, '', '/fresh-gallery');
      }
    } else if (p === 'All Notifications') {
      if (window.location.pathname !== '/notifications') {
        window.history.pushState({}, '', '/notifications');
      }
      loadNotifications();
    } else if (
      window.location.pathname.startsWith('/fresh-gallery') ||
      window.location.pathname.startsWith('/notifications') ||
      window.location.pathname.startsWith('/blend-lab')
    ) {
      window.history.pushState({}, '', '/');
    }
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const goBack = () => {
    setNavStack((s) => {
      if (s.length > 0) {
        const prev = s[s.length - 1];
        setPage(prev);
        return s.slice(0, -1);
      }
      setPage(mode === 'B2B' ? 'Wholesale catalogue' : 'Home');
      return [];
    });
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const choose = (m) => {
    if (m === 'CREATOR' && !user?.isVerifiedCreator) {
      setMode('D2C');
      localStorage.setItem('blendsy-mode', 'D2C');
      go('Creator Dashboard');
      return;
    }
    setMode(m);
    localStorage.setItem('blendsy-mode', m);
    setShowExpModal(false);
    if (m === 'CREATOR') {
      if (!window.location.pathname.startsWith('/creator')) {
        window.history.pushState({}, '', '/creator');
      }
      go('Creator Dashboard');
    } else {
      if (window.location.pathname.startsWith('/creator')) {
        window.history.pushState({}, '', '/');
      }
      go(m === 'B2B' ? 'Wholesale catalogue' : defaultD2cPage());
    }
  };

  const refreshAuthSession = () => {
    fetch('/api/auth/me', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data?.user) return;
        setUser(data.user);
        localStorage.setItem('blendsy-current-user', JSON.stringify(data.user));
        if (window.location.pathname.startsWith('/creator') && data.user.isVerifiedCreator) {
          setMode('CREATOR');
          setPage('Creator Dashboard');
        } else if (!data.user.isVerifiedCreator && localStorage.getItem('blendsy-mode') === 'CREATOR') {
          setMode('D2C');
          localStorage.setItem('blendsy-mode', 'D2C');
          setPage('Home');
        }
        if (data.user.isVerifiedCreator) {
          setMode('CREATOR');
          localStorage.setItem('blendsy-mode', 'CREATOR');
          window.history.pushState({}, '', '/creator');
          go('Creator Dashboard');
        }
      })
      .catch(() => { });
  };

  // Hydrate authenticated server-side user session & synced state on mount
  useEffect(() => {
    let active = true;
    fetch('/api/auth/me', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data?.user) return;
        setUser(data.user);
        localStorage.setItem('blendsy-current-user', JSON.stringify(data.user));
        if (window.location.pathname.startsWith('/creator') && data.user.isVerifiedCreator) {
          setMode('CREATOR');
          setPage('Creator Dashboard');
        } else if (!data.user.isVerifiedCreator && localStorage.getItem('blendsy-mode') === 'CREATOR') {
          setMode('D2C');
          localStorage.setItem('blendsy-mode', 'D2C');
          setPage('Home');
        }
        setProfile((old) => ({
          ...old,
          name: data.user.name,
          email: data.user.email,
          phone: data.user.phone || old.phone,
          address: data.user.address || old.address,
          city: data.user.city || old.city,
        }));
        if (data.state) {
          if (Array.isArray(data.state.cart)) setCart(data.state.cart);
          if (Array.isArray(data.state.wishlist)) setWishlist(data.state.wishlist);
          if (Array.isArray(data.state.pantry) && data.state.pantry.length > 0) setPantry(data.state.pantry);
          if (Array.isArray(data.state.blends) && data.state.blends.length > 0) setCustomBlends(data.state.blends);
        }
      })
      .catch(() => { });
    return () => { active = false; };
  }, []);

  // Auto-sync cart, wishlist, pantry & custom blends to SQLite when authenticated
  useEffect(() => {
    if (!user?.id) return;
    const t = setTimeout(() => {
      fetch('/api/customer/state', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cart, wishlist, pantry, blends: customBlends }),
      }).catch(() => { });
    }, 250);
    return () => clearTimeout(t);
  }, [user?.id, cart, wishlist, pantry, customBlends]);

  const handleAuthenticated = (u) => {
    const cleanUser = { ...u };
    const synced = cleanUser.syncedState;
    delete cleanUser.syncedState;
    setUser(cleanUser);
    localStorage.setItem('blendsy-current-user', JSON.stringify(cleanUser));
    setProfile((old) => ({ ...old, name: cleanUser.name, email: cleanUser.email }));
    if (synced) {
      if (Array.isArray(synced.cart)) setCart(synced.cart);
      if (Array.isArray(synced.wishlist)) setWishlist(synced.wishlist);
      if (Array.isArray(synced.pantry) && synced.pantry.length > 0) setPantry(synced.pantry);
      if (Array.isArray(synced.blends) && synced.blends.length > 0) setCustomBlends(synced.blends);
    }
    setAuthMode(false);
    if (cleanUser.isVerifiedCreator) {
      setMode('CREATOR');
      localStorage.setItem('blendsy-mode', 'CREATOR');
      window.history.pushState({}, '', '/creator');
      go('Creator Dashboard');
      setToast(`Welcome to your Creator Workspace, ${cleanUser.name}!`);
      return;
    }
    if (cleanUser.role === 'b2b') {
      choose('B2B');
    } else if (!mode || mode === 'CREATOR') {
      choose('D2C');
    } else {
      go(mode === 'B2B' ? 'Wholesale catalogue' : 'Home');
    }
    setToast(`Welcome, ${cleanUser.name}!`);
  };

  useEffect(() => {
    if (blockedNotice) setToast(blockedNotice);
  }, [blockedNotice]);

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => { });
    setUser(null);
    localStorage.removeItem('blendsy-current-user');
    setMode('');
    localStorage.removeItem('blendsy-mode');
    if (onGlobalLogout) {
      onGlobalLogout();
      return;
    }
    go('Welcome');
    setToast('Signed out securely.');
  };

  const trackProductEvent = (eventType, product) => {
    if (!product) return;
    fetch('/api/analytics/track', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventType,
        productId: Number(product.id) || null,
        creatorId: product.creatorId || '',
      }),
    }).catch(() => { });
  };

  const add = (p, qty = 1) => {
    if (p.inStock === false) {
      setToast(`${p.name} is currently out of stock.`);
      return;
    }
    setCart((old) => {
      const key = `${p.id}-${p.unit || ''}`;
      const f = old.find((x) => `${x.id}-${x.unit || ''}` === key);
      return f
        ? old.map((x) => (`${x.id}-${x.unit || ''}` === key ? { ...x, qty: x.qty + qty } : x))
        : [...old, { ...p, qty }];
    });
    trackProductEvent('add_to_cart', p);
    setToast(`${p.name} added to your cart`);
  };

  const updateQty = (id, d) =>
    setCart((old) =>
      old.map((x) => (x.id === id ? { ...x, qty: Math.max(1, x.qty + d) } : x))
    );
  const remove = (id) => setCart((old) => old.filter((x) => x.id !== id));

  const moveToWishlist = (item) => {
    remove(item.id);
    if (!wishlist.includes(item.id)) {
      setWishlist((old) => [item.id, ...old]);
    }
    setToast(`${item.name} moved to My Wishlist.`);
  };

  const toggleWishlist = (id) => {
    setWishlist((old) => {
      const exists = old.includes(id);
      const next = exists ? old.filter((x) => x !== id) : [...old, id];
      if (user?.id) {
        localStorage.setItem(`blendsy-wishlist-${user.id}`, JSON.stringify(next));
      }
      setToast(exists ? 'Removed from My Wishlist' : 'Saved to My Wishlist');
      return next;
    });
  };

  useEffect(() => {
    const onMessage = (e) => {
      const data = e.data;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'blendsy:add-to-cart' && data.item) {
        add({ ...data.item, custom: true, unit: data.item.unit || `${data.item.totalGrams || 100} g` });
      } else if (data.type === 'blendsy:navigate' && data.to === '/checkout') {
        go('Checkout');
      } else if (data.type === 'blendsy:navigate' && data.to === '/cart') {
        go('Cart');
      } else if (data.type === 'blendsy:save-blend' && data.blend) {
        setCustomBlends((old) => {
          if (data.blend.isEdit && old.some((x) => x.id === data.blend.id)) {
            return old.map((x) => (x.id === data.blend.id ? { ...x, ...data.blend } : x));
          }
          const uniqueId = old.some((x) => x.id === data.blend.id)
            ? `blend-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
            : data.blend.id || `blend-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          return [{ ...data.blend, id: uniqueId }, ...old];
        });
        setToast(`Saved "${data.blend.name}" to My Blend`);
        fetch('/api/blends', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: data.blend.name,
            customerName: user?.name || 'Guest Blender',
            customerEmail: user?.email || '',
            grind: data.blend.grind || 'medium',
            totalGrams: data.blend.totalGrams || 100,
            estimatedPrice: data.blend.price || 199,
            ingredients: data.blend.ingredients || [],
          }),
        }).catch(() => { });
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const submitOrder = ({
    delivery,
    deliveryOption,
    paymentMethod,
    paymentState = 'Confirmed',
    discount,
    deliveryFee,
    total,
    unpricedCount,
  }) => {
    const expDate = new Date(
      Date.now() + (deliveryOption === 'express' ? 2 : 4) * 86400000
    ).toLocaleDateString('en-IN');
    const id = 'BL-' + Date.now().toString().slice(-6);
    const o = {
      id,
      userId: user?.id || 'guest',
      date: new Date().toLocaleDateString('en-IN'),
      expectedDelivery: expDate,
      items: cart,
      total,
      discount,
      deliveryFee,
      unpricedCount,
      delivery,
      paymentMethod,
      paymentState,
      paymentStatus:
        paymentState === 'To Pay'
          ? 'Payment Pending'
          : paymentMethod === 'Cash on Delivery'
            ? 'COD (Demo)'
            : 'Sandbox Payment Confirmed',
      trackingStep: paymentState === 'To Pay' ? 0 : 1,
      deliveryStatus: TRACKING_STAGES[paymentState === 'To Pay' ? 0 : 1],
      status:
        paymentState === 'To Pay'
          ? 'Awaiting Payment'
          : 'Demo Order — Sandbox Confirmed',
    };
    setOrders([o, ...orders]);
    setCart([]);
    pushNotification(`Order ${id} placed (${o.paymentStatus}).`);
    // Persist order to backend SQLite DB so Admin Portal & Order Tracking stay in sync
    fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        channel: mode === 'B2B' ? 'B2B' : 'D2C',
        items: cart,
        delivery,
        deliveryOption,
        paymentMethod,
        paymentState,
      }),
    }).catch(() => { });
    return o;
  };

  const submitRfq = () => {
    if (!form.product || !form.quantity) {
      setToast('Add a product and quantity to continue');
      return;
    }
    setRfqs([
      { id: 'RFQ-' + Date.now().toString().slice(-5), ...form, status: 'Submitted (Demo)' },
      ...rfqs,
    ]);
    fetch('/api/b2b/requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requestType: 'rfq',
        businessName: form.company || business?.name || 'B2B Buyer',
        contactEmail: business?.email || profile?.email || '',
        title: `${form.product} (${form.quantity})`,
        payload: form,
      }),
    }).catch(() => { });
    setForm({});
    setToast('Quotation request submitted');
  };

  const handleRegisterCreator = (appForm) => {
    const newCreator = {
      id: 'creator-' + Date.now(),
      name: appForm.name.trim(),
      handle: '@' + appForm.name.trim().toLowerCase().replace(/\s+/g, '.'),
      avatar: appForm.avatar || '/products/image-10.jpg',
      speciality: appForm.speciality.trim(),
      location: appForm.location?.trim() || '',
      bio: appForm.bio.trim(),
      followers: 0,
      approvalStatus: 'Pending Approval (Demo)',
      isDemo: true,
    };
    setRegisteredCreator(newCreator);
    localStorage.setItem('blendsy-my-creator-profile', JSON.stringify(newCreator));
    const nextCreators = [newCreator, ...creators];
    setCreators(nextCreators);
    localStorage.setItem('blendsy-creators', JSON.stringify(nextCreators));
  };

  const saveQuickBlend = () => {
    if (!blendName.trim()) {
      setToast('Enter a blend name');
      return;
    }
    const newBlend = {
      id: 'blend-' + Date.now(),
      name: blendName.trim(),
      totalGrams: 100,
      custom: true,
      ingredients: [],
      createdAt: new Date().toISOString(),
    };
    setCustomBlends((old) => [newBlend, ...old]);
    setToast(`"${newBlend.name}" saved to My Blend`);
  };

  const openNewBlendLab = () => {
    setBlendLabSession({ mode: 'new', blend: null, nonce: Date.now() });
    go('Blend Lab');
  };

  const editBlendInStudio = (b) => {
    setBlendLabSession({ mode: 'edit', blend: b, nonce: Date.now() });
    go('Blend Lab');
  };

  const duplicateBlend = (b) => {
    const copy = {
      ...b,
      id: `blend-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: `${b.name} (Copy)`,
      ingredients: Array.isArray(b.ingredients) ? b.ingredients.map((i) => ({ ...i })) : [],
      version: (b.version || 1) + 1,
      createdAt: new Date().toISOString(),
    };
    setCustomBlends((old) => [copy, ...old]);
    setToast(`Duplicated "${b.name}"`);
  };

  const deleteBlend = (id) => {
    setCustomBlends((old) => old.filter((b) => b.id !== id));
    setToast('Blend removed');
  };

  const reorderBlend = (b) => {
    add({
      ...b,
      id: b.id,
      name: b.name,
      kind: 'Custom Blend',
      unit: b.unit || `${b.totalGrams || 100} g`,
      custom: true,
      price: Number(b.price) > 0 ? Number(b.price) : null,
      ingredients: Array.isArray(b.ingredients) ? b.ingredients.map((i) => ({ ...i })) : [],
    });
    go('Cart');
  };

  const reorderFromHistory = (order) => {
    let addedCount = 0;
    let skipped = 0;
    order.items.forEach((it) => {
      const live = allProducts.find((p) => p.id === it.id);
      if (live && live.inStock === false) {
        skipped += 1;
      } else {
        add(live ? { ...live, unit: it.unit || live.unit } : it, it.qty || 1);
        addedCount += 1;
      }
    });
    if (skipped > 0) {
      setToast(`${addedCount} item(s) added. ${skipped} unavailable item(s) skipped.`);
    }
    go('Cart');
  };

  const openProduct = (p) => {
    setSelectedProduct(p);
    trackProductEvent('product_click', p);
    trackProductEvent('product_view', p);
    go('Product details');
  };

  const openRecipe = (r) => {
    setSelectedRecipe(r);
    go('Recipe details');
  };

  const openCreator = (creatorId) => {
    setSelectedCreatorId(creatorId);
    go('Creator profile');
  };

  const openReel = (reelId) => {
    go('Blendio');
    window.setTimeout(() => {
      document.getElementById(`blendio-${reelId}`)?.scrollIntoView({ behavior: 'smooth' });
    }, 80);
  };

  const selectHomeCategory = (kind) => {
    setCategory(kind);
    go('Explore');
  };

  useEffect(() => {
    const onResize = () => {
      const mobile = window.innerWidth <= 767;
      setIsMobileViewport(mobile);
      if (!mobile) setMobileOpen(false);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (mobileOpen) {
      wasMobileOpenRef.current = true;
      const prevOverflow = document.body.style.overflow;
      if (window.innerWidth <= 767) {
        document.body.style.overflow = 'hidden';
      }
      const rafId = window.requestAnimationFrame(() => {
        drawerCloseBtnRef.current?.focus();
      });
      const onKeyDown = (e) => {
        if (e.key === 'Escape') setMobileOpen(false);
      };
      window.addEventListener('keydown', onKeyDown);
      return () => {
        window.cancelAnimationFrame(rafId);
        document.body.style.overflow = prevOverflow;
        window.removeEventListener('keydown', onKeyDown);
      };
    }
    if (wasMobileOpenRef.current) {
      wasMobileOpenRef.current = false;
      hamburgerBtnRef.current?.focus();
    }
    return undefined;
  }, [mobileOpen]);

  const navD = [
    ['Home', Home, '/animated icon/home.mp4'],
    ['Explore', Compass, '/animated icon/explore.png'],
    ['Fresh Gallery', Leaf, '/animated icon/fresh.mp4'],
    ['Blendio', Clapperboard, '/animated icon/blendio.mp4'],
    ['Blend Lab', SlidersHorizontal, '/animated icon/blend lab.mp4'],
    ['Blend Creators', ChefHat, '/animated icon/creator.mp4'],
    ['My Blend', FlaskConical, '/animated icon/my blends.mp4'],
    ['My Pantry', Archive, '/animated icon/pantry.mp4'],
    ['My Wishlist', Heart, '/animated icon/wishlist.mp4'],
    ['Recipes', Leaf, '/animated icon/recipes.mp4'],
    ['My Orders', ClipboardList, '/animated icon/online-order.mp4'],
    ['Payment', Wallet, '/animated icon/payment.mp4'],
    ['Profile', UserRound, '/animated icon/profile.mp4'],
  ];

  const d2cDrawerGroups = [
    {
      title: 'D2C',
      items: [
        ['Home', 'Home', Home, '/animated icon/home.mp4'],
        ['Explore', 'Explore', Compass, '/animated icon/explore.png'],
        ['Blend Lab', 'Blend Lab', SlidersHorizontal, '/animated icon/blend lab.mp4'],
        ['Fresh Gallery', 'Fresh Gallery', Leaf, '/animated icon/fresh.mp4'],
        ['My Blend', 'My Blend', FlaskConical, '/animated icon/my blends.mp4'],
        ['My Pantry', 'My Pantry', Archive, '/animated icon/pantry.mp4', true],
        ['My Wishlist', 'My Wishlist', Heart, '/animated icon/wishlist.mp4'],
        ['Recipes', 'Recipes', Leaf, '/animated icon/recipes.mp4'],
        ['My Orders', 'My Orders', ClipboardList, '/animated icon/online-order.mp4'],
        ['Payment', 'Payment', Wallet, '/animated icon/payment.mp4'],
        ['Profile', 'Profile', UserRound, '/animated icon/profile.mp4'],
      ],
    },
    {
      title: 'Discover',
      items: [
        ['Blendio', 'Blendio', Clapperboard, '/animated icon/blendio.mp4'],
        ['Blend Creators', 'Blend Creators', ChefHat, '/animated icon/creator.mp4'],
      ],
    },
    {
      title: 'Help',
      items: [
        ['Help & support', 'Support', Headphones, ''],
        ['FAQs', 'FAQs', CircleHelp, ''],
      ],
    },
  ];

  const navB = [
    ['Business overview', LayoutDashboard, '/animated icon/home.mp4'],
    ['Wholesale catalogue', Boxes, '/animated icon/explore.png'],
    ['Bulk orders', PackageCheck, '/animated icon/bulk order.mp4'],
    ['Blend Lab', SlidersHorizontal, '/animated icon/blend lab.mp4'],
    ['Formulations', ClipboardList, '/animated icon/my blends.mp4'],
    ['Request a quote', FileText, '/animated icon/request quote.mp4'],
    ['Samples', FlaskConical, '/animated icon/sample.mp4'],
    ['Private label', Tags, '/animated icon/private label.mp4'],
    ['Orders & invoices', Truck, '/animated icon/delivery-truck.mp4'],
    ['Inventory', Boxes, '/animated icon/inventory.mp4'],
    ['Business profile', Building2, '/animated icon/profile.mp4'],
  ];

  const navCreator = [
    ['Creator Dashboard', LayoutDashboard],
    ['Add Product', Package],
    ['My Products', Boxes],
    ['Product Submissions', ClipboardList],
    ['Product Performance', ChartNoAxesCombined],
    ['Creator Analytics', ChartNoAxesCombined],
    ['Creator Collections', Archive],
    ['Creator Campaigns', Tags],
    ['Earnings and Commissions', Wallet],
    ['Creator Notifications', Bell],
    ['Creator Profile and Settings', UserRound],
  ];

  const nav = mode === 'B2B' ? navB : mode === 'CREATOR' && user?.isVerifiedCreator ? navCreator : navD;
  const isWelcome = page === 'Welcome';

  if (authMode) {
    return (
      <AuthScreen
        onAuthenticated={handleAuthenticated}
        onContinueGuest={() => {
          setAuthMode(false);
          if (!mode) setShowExpModal(true);
        }}
        guestCart={cart}
        guestWishlist={wishlist}
      />
    );
  }

  if (isWelcome || !mode) {
    return (
      <div className="welcome">
        {/* Splash screen slot: user-supplied HTML splash will integrate cleanly prior to this entry */}
        <div className="welcome-top">
          <Logo />
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <span className="eyebrow">CRAFTED FOR EVERY KIND OF KITCHEN</span>
            <button type="button" className="btn light sm" onClick={() => setAuthMode(true)}>
              <AnimatedIcon src="/animated icon/signinregister.mp4" fallback={LogIn} size={20} active />
              <span>{user ? user.name : 'Sign in'}</span>
            </button>
          </div>
        </div>
        <div className="welcome-hero">
          <div className="welcome-copy">
            <span className="eyebrow">THE ART OF THE PERFECT BLEND</span>
            <h1>
              Make room for
              <br />
              <em>more flavour.</em>
            </h1>
            <p>
              Discover, create and customise spice blends that make every meal unmistakably
              yours—for home kitchens and wholesale partners.
            </p>
            <div className="welcome-actions">
              <button type="button" className="btn primary" onClick={() => choose('D2C')}>
                Shop for yourself <ArrowRight size={17} />
              </button>
              <button type="button" className="btn dark" onClick={() => choose('B2B')}>
                Blendsy for business <ArrowRight size={17} />
              </button>
            </div>
            <div className="welcome-note">
              <span>
                <Leaf size={15} /> Thoughtfully sourced
              </span>
              <span>
                <FlaskConical size={15} /> Made your way
              </span>
            </div>
          </div>
          <div className="welcome-art">
            <div className="art-circle" />
            <img
              src="/products/belndsy_jar-removebg-preview.png"
              alt="Blendsy signature spice jar"
              className="welcome-jar-img"
            />
            <div className="art-caption">Small batch · Big flavour</div>
          </div>
        </div>
        <div className="welcome-bottom">
          <span>BLENDSY — SPICE YOUR WAY</span>
          <span>ONE BRAND. TWO EXPERIENCES.</span>
        </div>
        {showExpModal && (
          <ExperienceSwitcherModal
            currentMode={mode || 'D2C'}
            onConfirm={choose}
            onClose={() => setShowExpModal(false)}
          />
        )}
      </div>
    );
  }

  const isStackInnerPage =
    mode === 'D2C'
      ? !ROOT_D2C_TABS.includes(page) && page !== 'Welcome'
      : !ROOT_B2B_TABS.includes(page) && page !== 'Welcome';

  const b2bNavGroups = [
    {
      title: 'BUSINESS',
      items: [
        ['Business profile', Building2, '/animated icon/profile.mp4'],
        ['Business Partner Network', Network, '/animated icon/buisness partner network.mp4'],
      ],
    },
    {
      title: 'PRODUCTS & CUSTOMIZATION',
      items: [
        ['Wholesale catalogue', Boxes, '/animated icon/explore.png'],
        ['Blend Lab', SlidersHorizontal, '/animated icon/blend lab.mp4'],
        ['Formulations', ClipboardList, '/animated icon/my blends.mp4'],
        ['Private label', Tags, '/animated icon/private label.mp4'],
        ['Custom Manufacturing Requests', Factory, '/animated icon/custom manufacturing.mp4'],
        ['Quality & Traceability', ShieldCheck, '/animated icon/quality and tracability.mp4'],
      ],
    },
    {
      title: 'PROCUREMENT',
      items: [
        ['Bulk orders', PackageCheck, '/animated icon/bulk order.mp4'],
        ['Request a quote', FileText, '/animated icon/request quote.mp4'],
        ['Samples', FlaskConical, '/animated icon/sample.mp4'],
        ['Orders & invoices', Truck, '/animated icon/delivery-truck.mp4'],
        ['Inventory', Boxes, '/animated icon/inventory.mp4'],
      ],
    },
    {
      title: 'BUSINESS GROWTH',
      items: [
        ['Distributor & Export Partnerships', Globe2, '/animated icon/distributor and export.png'],
        ['Business Support Centre', Headphones, '/animated icon/business support.mp4'],
      ],
    },
  ];

  const hideMobileBottomBar =
    page === 'Checkout' || page === 'Product details';

  const d2cBottomTabs = [
    { id: 'Home', label: 'Home', Icon: Home, anim: '/animated icon/home.mp4' },
    { id: 'Explore', label: 'Explore', Icon: Compass, anim: '/animated icon/explore.png' },
    { id: 'Blend Lab', label: 'Blend Lab', Icon: SlidersHorizontal, anim: '/animated icon/blend lab.mp4', center: true },
    { id: 'Blendio', label: 'Blendio', Icon: Clapperboard, anim: '/animated icon/blendio.mp4' },
    { id: 'Blend Creators', label: 'Creator', Icon: ChefHat, anim: '/animated icon/creator.mp4' },
  ];

  const b2bBottomTabs = [
    { id: 'Wholesale catalogue', label: 'Catalogue', Icon: Boxes, anim: '/animated icon/explore.png' },
    { id: 'Orders & invoices', label: 'Orders', Icon: Truck, anim: '/animated icon/delivery-truck.mp4' },
    { id: 'Bulk orders', label: 'Bulk', Icon: PackageCheck, anim: '/animated icon/bulk order.mp4', center: true },
    { id: 'Inventory', label: 'Inventory', Icon: Boxes, anim: '/animated icon/inventory.mp4' },
    { id: 'Business Support Centre', label: 'Support', Icon: Headphones, anim: '/animated icon/business support.mp4' },
  ];

  const creatorBottomTabs = [
    { id: 'Creator Dashboard', label: 'Studio', Icon: LayoutDashboard, anim: '' },
    { id: 'My Products', label: 'Products', Icon: Package, anim: '' },
    { id: 'Add Product', label: 'Add Blend', Icon: FlaskConical, anim: '', center: true },
    { id: 'Creator Analytics', label: 'Analytics', Icon: ChartNoAxesCombined, anim: '' },
    { id: 'Earnings and Commissions', label: 'Earnings', Icon: Wallet, anim: '' },
  ];

  const activeBottomTabs =
    mode === 'CREATOR' ? creatorBottomTabs : mode === 'B2B' ? b2bBottomTabs : d2cBottomTabs;

  // Secondary B2B shortcuts not duplicated in the 5-tab bottom bar (all 15 modules remain accessible via bottom bar + top strip + drawer)
  const b2bTopTabs = [
    { id: 'Request a quote', label: 'Quotes' },
    { id: 'Samples', label: 'Samples' },
    { id: 'Private label', label: 'Private Label' },
    { id: 'Formulations', label: 'Formulations' },
    { id: 'Orders & invoices', label: 'Orders' },
    { id: 'Quality & Traceability', label: 'Quality' },
    { id: 'Custom Manufacturing Requests', label: 'Manufacturing' },
    { id: 'Business Partner Network', label: 'Partners' },
    { id: 'Distributor & Export Partnerships', label: 'Export' },
  ];

  return (
    <div className={`app-shell ${sidebarCollapsed ? 'sidebar-collapsed' : ''} ${!hideMobileBottomBar ? 'has-mobile-bottom-nav' : ''}`}>
      <aside
        id="blendsy-nav-drawer"
        aria-label="Main navigation"
        role={isMobileViewport && mobileOpen ? 'dialog' : undefined}
        aria-modal={isMobileViewport && mobileOpen ? 'true' : undefined}
        className={`sidebar ${mobileOpen ? 'open' : ''} ${sidebarCollapsed ? 'collapsed' : ''}`}
        data-testid="app-sidebar"
      >
        <div className="side-head">
          {sidebarCollapsed ? (
            <button
              type="button"
              className="collapsed-logo-btn"
              onClick={() => go(mode === 'B2B' ? 'Wholesale catalogue' : 'Home')}
              title="Blendsy Home"
              aria-label="Blendsy Home"
            >
              <img src="/images/blendsy-header-mark.png" alt="Blendsy" />
            </button>
          ) : (
            <Logo />
          )}
          <button
            ref={drawerCloseBtnRef}
            type="button"
            className="icon-btn mobile-close"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          >
            <X />
          </button>
        </div>
        <div className="mode-switch-wrap">
          <span className="mode-switch-caption">WORKSPACE</span>
          <div className="mode-switch">
            <button
              type="button"
              className={mode === 'D2C' ? 'active' : ''}
              onClick={() => choose('D2C')}
            >
              D2C
            </button>
            {user?.isVerifiedCreator && (
              <button
                type="button"
                className={mode === 'CREATOR' ? 'active' : ''}
                onClick={() => choose('CREATOR')}
              >
                Creator
              </button>
            )}
            <button
              type="button"
              className={mode === 'B2B' ? 'active' : ''}
              onClick={() => choose('B2B')}
            >
              B2B
            </button>
          </div>
        </div>
        {mode !== 'D2C' && (
          <div className="nav-label">
            {mode === 'B2B' ? 'BUSINESS WORKSPACE' : 'CREATOR WORKSPACE'}
          </div>
        )}
        <nav aria-label="Primary navigation">
          {mode === 'B2B' ? (
            b2bNavGroups.map((group) => {
              const isOpen = openB2bGroups[group.title] !== false;
              return (
                <div className="nav-group" key={group.title}>
                  <button
                    type="button"
                    className={`nav-group-toggle ${isOpen ? 'open' : ''}`}
                    aria-expanded={isOpen}
                    onClick={() =>
                      setOpenB2bGroups((g) => ({ ...g, [group.title]: !isOpen }))
                    }
                  >
                    <span>{group.title}</span>
                    <ChevronDown size={13} />
                  </button>
                  {isOpen &&
                    group.items.map(([label, Icon, animSrc]) => (
                      <button
                        type="button"
                        key={label}
                        className={`nav-item ${page === label ? 'selected' : ''}`}
                        title={label}
                        aria-label={label}
                        onClick={() => go(label)}
                      >
                        <AnimatedIcon
                          src={animSrc}
                          fallback={Icon}
                          size={22}
                          active={page === label}
                        />
                        <span>{label}</span>
                      </button>
                    ))}
                </div>
              );
            })
          ) : mode === 'CREATOR' && user?.isVerifiedCreator ? (
            nav.map(([label, Icon, animSrc]) => (
              <button
                type="button"
                key={label}
                className={`nav-item ${page === label ? 'selected' : ''}`}
                title={label}
                aria-label={label}
                onClick={() => go(label)}
              >
                <AnimatedIcon
                  src={animSrc}
                  fallback={Icon}
                  size={24}
                  active={page === label}
                />
                <span>{label}</span>
              </button>
            ))
          ) : (
            d2cDrawerGroups.map((group) => (
              <div className="drawer-nav-group" key={group.title}>
                <div className="drawer-group-label">{group.title}</div>
                {group.items.map(([targetPage, displayLabel, Icon, animSrc, desktopOnly]) => (
                  <button
                    type="button"
                    key={targetPage}
                    className={`nav-item ${page === targetPage ? 'selected' : ''} ${
                      desktopOnly ? 'desktop-only-nav' : ''
                    }`}
                    title={displayLabel}
                    aria-label={displayLabel}
                    onClick={() => (targetPage === 'Blend Lab' ? openNewBlendLab() : go(targetPage))}
                  >
                    <AnimatedIcon
                      src={animSrc}
                      fallback={Icon}
                      size={22}
                      active={page === targetPage}
                    />
                    <span>{displayLabel}</span>
                  </button>
                ))}
              </div>
            ))
          )}
        </nav>
        <div className="side-bottom">
          {mode !== 'D2C' && (
            <div className="help-card">
              <div className="help-icon">
                <CircleHelp size={17} />
              </div>
              <b>Need a hand?</b>
              <span>We&apos;re here to help you blend.</span>
              <button type="button" onClick={() => go('Help & support')}>
                Get support <ArrowUpRight size={14} />
              </button>
            </div>
          )}
          <button
            type="button"
            className="nav-item"
            onClick={() => setShowExpModal(true)}
          >
            <SlidersHorizontal size={18} />
            <span>Switch experience</span>
          </button>
          {user ? (
            mode === 'CREATOR' ? (
              <button type="button" className="nav-item" onClick={handleLogout}>
                <LogOut size={18} />
                <span>Sign out</span>
              </button>
            ) : null
          ) : (
            <button type="button" className="nav-item" onClick={() => setAuthMode(true)}>
              <AnimatedIcon src="/animated icon/signinregister.mp4" fallback={LogIn} size={24} />
              <span>Sign in / Register</span>
            </button>
          )}
        </div>
      </aside>

      {mobileOpen && <div className="scrim" onClick={() => setMobileOpen(false)} />}

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              ref={hamburgerBtnRef}
              type="button"
              className="icon-btn hamburger-toggle"
              data-testid="hamburger-menu-btn"
              aria-controls="blendsy-nav-drawer"
              aria-expanded={isMobileViewport ? mobileOpen : !sidebarCollapsed}
              onClick={() => {
                if (window.innerWidth <= 767) {
                  setMobileOpen((o) => !o);
                } else {
                  setSidebarCollapsed((c) => !c);
                }
              }}
              aria-label="Toggle navigation menu"
              title={sidebarCollapsed ? 'Expand menu' : 'Collapse menu'}
            >
              <Menu size={19} />
            </button>
            <button
              type="button"
              className="mobile-header-logo topbar-brand-mark"
              onClick={() => go(mode === 'B2B' ? 'Wholesale catalogue' : 'Home')}
              aria-label="Blendsy Home"
              title="Blendsy Home"
            >
              <img src="/images/blendsy-header-mark.png" alt="Blendsy" />
            </button>
            <div className="crumb">
              <span className="crumb-page">{page}</span>
            </div>
          </div>
          <div className="top-actions">
            <button
              type="button"
              className="icon-btn search-top"
              aria-label="Search catalogue"
              onClick={() => go(mode === 'B2B' ? 'Wholesale catalogue' : 'Explore')}
            >
              <Search size={18} />
            </button>
            <button
              type="button"
              className="cart-top"
              onClick={() => go('Cart')}
              aria-label="Open cart"
            >
              <AnimatedIcon src="/animated icon/cart.mp4" fallback={ShoppingBag} size={20} active={cart.length > 0 || page === 'Cart'} />
              <span className="cart-top-label">Cart</span>
              {cart.length > 0 && (() => {
                const totalCartQty = cart.reduce((s, x) => s + x.qty, 0);
                return (
                  <b key={totalCartQty} className="num-tabular" title={`${totalCartQty} items in cart`}>
                    {totalCartQty > 99 ? '99+' : totalCartQty}
                  </b>
                );
              })()}
            </button>
            <button
              type="button"
              className="icon-btn notif-bell-btn"
              aria-label="Notifications"
              data-testid="header-notif-bell"
              onClick={() => go('All Notifications')}
            >
              <AnimatedIcon
                src="/animated icon/notification.mp4"
                fallback={Bell}
                size={21}
                active={page === 'All Notifications' || unreadNotifCount > 0}
              />
              {unreadNotifCount > 0 && (
                <span className="notif-count-badge num-tabular" data-testid="notif-unread-badge">
                  {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                </span>
              )}
            </button>
            <button
              type="button"
              className="avatar"
              aria-label="Account profile"
              data-testid="header-profile-btn"
              onClick={() => go(mode === 'B2B' ? 'Business profile' : 'Profile')}
            >
              {user?.name ? user.name[0].toUpperCase() : mode === 'B2B' ? 'B' : 'D'}
            </button>
          </div>
        </header>

        {mode === 'B2B' && (
          <div className="b2b-mobile-tabs-wrap">
            <MobileTopTabs
              tabs={b2bTopTabs}
              active={page}
              onSelect={(id) => go(id)}
              ariaLabel="B2B workspace sections"
            />
          </div>
        )}

        <div className="page-wrap">
          {mode === 'D2C' &&
            ['Home', 'Explore', 'Fresh Gallery', 'Blend Creators', 'Recipes'].includes(page) &&
            liveBanners.find((b) => b.placement === 'shared_announcement') && (() => {
              const ann = liveBanners.find((b) => b.placement === 'shared_announcement');
              return (
                <div
                  className="blendsy-live-announcement"
                  style={{ background: ann.bg_color || 'var(--espresso)' }}
                >
                  <span>{ann.title}</span>
                  {ann.cta_text && (
                    <button
                      type="button"
                      className="blendsy-live-announcement-cta"
                      onClick={() => {
                        trackEvent('banner_click', 'banner', ann.id);
                        go(ann.cta_target || 'Explore');
                      }}
                    >
                      {ann.cta_text} →
                    </button>
                  )}
                </div>
              );
            })()}

          {page === 'Home' && mode === 'D2C' && (
            <HomeShowcase
              go={go}
              add={add}
              saved={wishlist}
              toggleSave={toggleWishlist}
              onOpenProduct={openProduct}
              onSelectCategory={selectHomeCategory}
              onOpenRecipe={openRecipe}
              onOpenReel={openReel}
              liveProducts={liveProducts}
              liveBanners={liveBanners}
              liveCollections={liveCollections}
              trackEvent={trackEvent}
            />
          )}

          {page === 'Explore' && (
            <ExplorePage
              query={query}
              setQuery={setQuery}
              category={category}
              setCategory={setCategory}
              add={add}
              saved={wishlist}
              toggleSave={toggleWishlist}
              onOpenProduct={openProduct}
              liveProducts={liveProducts}
              creatorBlends={creatorBlends}
              creators={creators}
              go={go}
            />
          )}

          {page === 'Blendio' && (
            <ReelsPage
              onOpenProduct={openProduct}
              onOpenRecipe={openRecipe}
              onOpenCreator={openCreator}
              add={add}
            />
          )}

          {page === 'Fresh Gallery' && (
            <FreshGalleryPage
              liveProducts={liveProducts}
              onOpenProduct={openProduct}
              go={go}
            />
          )}

          {page === 'Blend Creators' && (
            <BlendCreatorsPage
              creators={creators}
              creatorBlends={creatorBlends}
              wishlist={wishlist}
              toggleWishlist={toggleWishlist}
              add={add}
              onOpenProduct={openProduct}
              onOpenCreator={openCreator}
              onOpenReel={openReel}
              onOpenRecipe={openRecipe}
              follows={creatorFollows}
              toggleFollow={(id) => {
                const next = creatorFollows.includes(id)
                  ? creatorFollows.filter((x) => x !== id)
                  : [...creatorFollows, id];
                setCreatorFollows(next);
                localStorage.setItem('blendsy-creator-follows', JSON.stringify(next));
              }}
              goRegister={() => go('Creator registration')}
              goDashboard={() => go('Creator dashboard')}
              isRegisteredCreator={Boolean(registeredCreator)}
            />
          )}

          {page === 'Creator profile' && (
            <CreatorProfilePage
              creator={creators.find((c) => c.id === selectedCreatorId) || creators[0]}
              blends={creatorBlends}
              wishlist={wishlist}
              toggleWishlist={toggleWishlist}
              add={add}
              onOpenProduct={openProduct}
              onOpenReel={openReel}
              onOpenRecipe={openRecipe}
              onBack={() => go('Blend Creators')}
              follows={creatorFollows}
              user={user}
              setToast={setToast}
              toggleFollow={(id) => {
                const next = creatorFollows.includes(id)
                  ? creatorFollows.filter((x) => x !== id)
                  : [...creatorFollows, id];
                setCreatorFollows(next);
                localStorage.setItem('blendsy-creator-follows', JSON.stringify(next));
              }}
            />
          )}

          {page === 'Creator registration' && (
            <CreatorRegisterPage
              onSubmitCreator={handleRegisterCreator}
              goDashboard={() => go('Creator dashboard')}
              setToast={setToast}
            />
          )}

          {(page === 'Creator dashboard' || CREATOR_NAV_SECTIONS.includes(page)) && (
            <CreatorStudioWorkspace
              user={user}
              activeSection={page}
              onNavigateSection={(sec) => go(sec)}
              onRequireAuth={() => setAuthMode(true)}
              onInviteAccepted={refreshAuthSession}
              goHome={() => choose('D2C')}
              setToast={setToast}
            />
          )}

          {page === 'My Wishlist' && (
            <WishlistPage
              wishlist={wishlist}
              allProducts={allProducts}
              toggleWishlist={toggleWishlist}
              add={add}
              onOpenProduct={openProduct}
              goExplore={() => go('Explore')}
              setToast={setToast}
            />
          )}

          {page === 'Product details' && selectedProduct && (
            <ProductDetailsPage
              product={selectedProduct}
              add={add}
              saved={wishlist}
              toggleSave={toggleWishlist}
              onBack={() =>
                go(
                  selectedProduct.creatorId
                    ? 'Blend Creators'
                    : mode === 'B2B'
                      ? 'Wholesale catalogue'
                      : 'Explore'
                )
              }
              onGoStudio={() => go('Blend Lab')}
            />
          )}

          {page === 'Blend Lab' && (
            <div className="blend-page" data-testid="original-blend-lab">
              <div className="studio-frame studio-frame-full">
                <iframe
                  ref={blendIframeRef}
                  key={`blend-lab-${blendLabSession.nonce}`}
                  title="Blendsy 3D Blend Lab"
                  src="/blend-lab.html"
                  data-testid="blend-lab-iframe"
                  onLoad={() => {
                    try {
                      blendIframeRef.current?.contentWindow?.postMessage(
                        {
                          type: 'blendsy:init-blend',
                          mode: blendLabSession.mode,
                          blend: blendLabSession.blend,
                        },
                        '*'
                      );
                    } catch {
                      // ignore cross-origin issues
                    }
                  }}
                />
              </div>
            </div>
          )}

          {page === 'All Notifications' && (
            <NotificationsPage
              notifications={notifications}
              loading={notificationsLoading}
              onMarkRead={markNotificationRead}
              onMarkAllRead={markAllNotificationsRead}
              onOpenDestination={(dest) => go(dest)}
            />
          )}

          {(page === 'Cart' || page === 'Checkout') && (
            <CartAndCheckout
              page={page}
              cart={cart}
              allProducts={allProducts}
              savedPaymentMethods={paymentMethods}
              profile={profile}
              mode={mode}
              updateQty={updateQty}
              remove={remove}
              moveToWishlist={moveToWishlist}
              go={go}
              onSubmitOrder={submitOrder}
              setToast={setToast}
            />
          )}

          {page === 'My Orders' && (
            <OrdersPage
              orders={orders}
              setOrders={setOrders}
              mode={mode}
              go={go}
              onReorder={reorderFromHistory}
              pushNotification={pushNotification}
              setToast={setToast}
            />
          )}

          {page === 'Payment' && (
            <MyCardPage
              methods={paymentMethods}
              setMethods={setPaymentMethods}
              setToast={setToast}
            />
          )}

          {page === 'My Blend' && (
            <MyBlendsPage
              customBlends={customBlends}
              onEditBlend={editBlendInStudio}
              onDuplicateBlend={duplicateBlend}
              onDeleteBlend={deleteBlend}
              onReorderBlend={reorderBlend}
              goStudio={openNewBlendLab}
            />
          )}

          {page === 'My Pantry' && (
            <MyPantryPage
              pantry={pantry}
              setPantry={setPantry}
              add={add}
              onOpenRecipe={openRecipe}
              goStudio={() => go('Blend Lab')}
              go={go}
              setToast={setToast}
              user={user}
              onRequireAuth={() => setAuthMode(true)}
              liveProducts={liveProducts}
            />
          )}

          {page === 'Recipes' && <RecipesPage onOpenRecipe={openRecipe} />}

          {page === 'Recipe details' && selectedRecipe && (
            <RecipeDetailPage
              recipe={selectedRecipe}
              add={add}
              onBack={() => go('Recipes')}
              onOpenProduct={openProduct}
            />
          )}

          {page === 'Profile' && (
            <ProfilePage
              profile={profile}
              setProfile={setProfile}
              savedCount={wishlist.length}
              blendsCount={customBlends.length}
              go={go}
              setToast={setToast}
              onLogout={handleLogout}
              user={user}
            />
          )}

          {page === 'Careers' && <CareersPage setToast={setToast} />}

          {['About Us', 'FAQs', 'Shipping', 'Returns', 'Privacy Policy', 'Terms & Conditions'].includes(
            page
          ) && <CompanyInfoPage page={page} go={go} />}

          {page === 'Business overview' && mode === 'B2B' && (
            <BusinessOverviewPage
              orders={orders}
              rfqs={rfqs}
              customBlends={customBlends}
              inventory={inventory}
              go={go}
              add={add}
              saved={wishlist}
              toggleSave={toggleWishlist}
              onOpenProduct={openProduct}
              liveProducts={liveProducts}
              liveBanners={liveBanners}
              liveCollections={liveCollections}
              trackEvent={trackEvent}
            />
          )}

          {page === 'Wholesale catalogue' && (
            <WholesaleCataloguePage
              query={query}
              setQuery={setQuery}
              category={category}
              setCategory={setCategory}
              add={add}
              saved={wishlist}
              toggleSave={toggleWishlist}
              go={go}
              onOpenProduct={openProduct}
            />
          )}

          {page === 'Bulk orders' && <BulkOrdersPage add={add} go={go} setToast={setToast} />}

          {page === 'Request a quote' && (
            <RequestQuotePage
              form={form}
              setForm={setForm}
              rfqs={rfqs}
              setRfqs={setRfqs}
              submitRfq={submitRfq}
              onAcceptQuoteToCheckout={(quoteItem, qty) => {
                add(quoteItem, qty);
                go('Checkout');
              }}
            />
          )}

          {page === 'Formulations' && (
            <FormulationsPage
              customBlends={customBlends}
              onDuplicateBlend={duplicateBlend}
              onDeleteBlend={deleteBlend}
              onReorderBlend={reorderBlend}
              goStudio={() => go('Blend Lab')}
            />
          )}

          {page === 'Samples' && (
            <SamplesPage samples={samples} setSamples={setSamples} setToast={setToast} />
          )}

          {page === 'Private label' && <PrivateLabelPage setToast={setToast} />}

          {page === 'Orders & invoices' && (
            <B2BOrdersPage
              orders={orders}
              go={go}
              onReorder={reorderFromHistory}
              setToast={setToast}
            />
          )}

          {page === 'Inventory' && (
            <InventoryPage
              inventory={inventory}
              setInventory={setInventory}
              add={add}
              setToast={setToast}
            />
          )}

          {page === 'Business profile' && (
            <BusinessProfilePage
              business={business}
              setBusiness={setBusiness}
              setToast={setToast}
            />
          )}

          {page === 'Business Partner Network' && (
            <BusinessPartnerNetworkPage go={go} setToast={setToast} />
          )}

          {page === 'Custom Manufacturing Requests' && (
            <CustomManufacturingPage customBlends={customBlends} go={go} setToast={setToast} />
          )}

          {page === 'Quality & Traceability' && (
            <QualityTraceabilityPage setToast={setToast} />
          )}

          {page === 'Distributor & Export Partnerships' && (
            <DistributorExportPage setToast={setToast} />
          )}

          {page === 'Business Support Centre' && (
            <BusinessSupportCentrePage go={go} setToast={setToast} />
          )}

          {page === 'Help & support' && (
            <>
              <PageIntro
                eyebrow="WE'RE HERE FOR YOU"
                title="How can we help?"
                desc="Send a message or business enquiry to the Blendsy support team."
              />
              <form
                className="form-card"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!supportForm.email.includes('@') || !supportForm.topic.trim() || !supportForm.message.trim()) {
                    setToast('Enter a valid email, topic, and message.');
                    return;
                  }
                  try {
                    const res = await fetch('/api/support/tickets', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        source: mode === 'B2B' ? 'B2B' : 'D2C',
                        name: user?.name || profile?.name || 'Customer',
                        email: supportForm.email,
                        subject: supportForm.topic,
                        message: supportForm.message,
                      }),
                    });
                    if (!res.ok) throw new Error('Could not submit ticket');
                    const data = await res.json();
                    setSupportForm({ email: '', topic: '', message: '' });
                    setToast(`Support ticket ${data.id} submitted to Blendsy team.`);
                  } catch {
                    setToast('Could not reach support server. Please try again.');
                  }
                }}
              >
                <div className="form-grid">
                  <Field
                    label="Your email *"
                    type="email"
                    placeholder="you@example.com"
                    value={supportForm.email}
                    onChange={(v) => setSupportForm({ ...supportForm, email: v })}
                  />
                  <Field
                    label="Topic *"
                    placeholder="Order / product / business enquiry"
                    value={supportForm.topic}
                    onChange={(v) => setSupportForm({ ...supportForm, topic: v })}
                  />
                  <div className="field wide">
                    <label>Message *</label>
                    <textarea
                      rows="5"
                      placeholder="Tell us how we can help..."
                      value={supportForm.message}
                      onChange={(e) => setSupportForm({ ...supportForm, message: e.target.value })}
                    />
                  </div>
                </div>
                <button type="submit" className="btn primary">
                  Send message <MessageCircle size={16} />
                </button>
              </form>
            </>
          )}
        </div>

        <footer className="footer">
          <div className="footer-six-grid">
            <div className="footer-col">
              <b>Explore</b>
              <button type="button" onClick={() => go('Home')}>Home</button>
              <button type="button" onClick={() => go('Explore')}>Shop</button>
              <button type="button" onClick={() => go('Fresh Gallery')}>Fresh Gallery</button>
              <button type="button" onClick={() => go('Recipes')}>Recipes</button>
              <button type="button" onClick={() => go('Blend Lab')}>Blend Lab</button>
              <button type="button" onClick={() => go('Blendio')}>Blendio</button>
            </div>
            <div className="footer-col">
              <b>My Blendsy</b>
              <button type="button" onClick={() => go('My Pantry')}>My Pantry</button>
              <button type="button" onClick={() => go('My Orders')}>My Orders</button>
              <button type="button" onClick={() => go('My Wishlist')}>My Wishlist</button>
              <button type="button" onClick={() => go('Payment')}>Payment</button>
            </div>
            <div className="footer-col">
              <b>Discover</b>
              <button type="button" onClick={() => go('Blend Creators')}>Blend Creators</button>
              <button type="button" onClick={() => go('Creator registration')}>
                Become a Creator
              </button>
              <button type="button" onClick={() => go('My Blend')}>My Blend</button>
            </div>
            <div className="footer-col">
              <b>Business</b>
              <button type="button" onClick={() => choose('B2B')}>B2B / Wholesale</button>
              <button type="button" onClick={() => go('Help & support')}>
                Business Enquiries
              </button>
              <button type="button" onClick={() => setShowExpModal(true)}>
                Switch Experience
              </button>
            </div>
            <div className="footer-col">
              <b>Company</b>
              <button type="button" onClick={() => go('About Us')}>About Us</button>
              <button type="button" onClick={() => go('Careers')}>Careers</button>
              <button type="button" onClick={() => go('Help & support')}>Contact Us</button>
            </div>
            <div className="footer-col">
              <b>Help</b>
              <button type="button" onClick={() => go('FAQs')}>FAQs</button>
              <button type="button" onClick={() => go('Shipping')}>Shipping</button>
              <button type="button" onClick={() => go('Returns')}>Returns</button>
              <button type="button" onClick={() => go('Privacy Policy')}>Privacy Policy</button>
              <button type="button" onClick={() => go('Terms & Conditions')}>
                Terms &amp; Conditions
              </button>
            </div>
          </div>
          <div className="footer-bottom">
            <span>Thoughtfully blended. Always.</span>
            <span>© 2026 BLENDSY · Sandbox Prototype</span>
          </div>
        </footer>
      </main>

      {!hideMobileBottomBar && (
        <nav className="mobile-bottom-nav" aria-label="Primary mobile navigation">
          {activeBottomTabs.map(({ id, label, Icon, anim, center }) => {
            const isActive =
              page === id ||
              (id === 'Blend Creators' &&
                (page === 'Creator profile' || page === 'Creator registration' || page === 'Creator Dashboard'));
            return (
              <button
                key={id}
                type="button"
                className={`mob-tab-btn ${isActive ? 'active' : ''} ${center ? 'is-center' : ''}`}
                onClick={() => (id === 'Blend Lab' ? openNewBlendLab() : go(id))}
                aria-current={isActive ? 'page' : undefined}
              >
                <span className="mob-tab-icon">
                  <AnimatedIcon src={anim} fallback={Icon} size={center ? 22 : 20} active={isActive} />
                </span>
                <span className="mob-tab-label">{label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {showExpModal && (
        <ExperienceSwitcherModal
          currentMode={mode}
          onConfirm={choose}
          onClose={() => setShowExpModal(false)}
        />
      )}

      {toast && (
        <div className="toast" role="status">
          <Check size={16} />
          {toast}
        </div>
      )}
    </div>
  );
}

function RootPortalSwitch() {
  const [session, setSession] = useState(null);
  const [demoMode, setDemoMode] = useState(false);
  const [checking, setChecking] = useState(true);
  const [blockedNotice, setBlockedNotice] = useState('');
  const [forceLoginPrompt, setForceLoginPrompt] = useState(() => {
    // Every newly opened browser tab/link shows the Email + Password login screen first,
    // while refreshing (F5) an already-signed-in tab keeps the user in their workspace!
    try {
      return !sessionStorage.getItem('blendsy_tab_verified');
    } catch {
      return false;
    }
  });

  const curPath = typeof window !== 'undefined' ? window.location.pathname : '/';
  const isDedicatedAdminLogin = curPath === '/admin/login' || curPath === '/admin/staff-login';

  useEffect(() => {
    let active = true;
    const resolveSession = async () => {
      try {
        const r = await fetch('/api/auth/session', { credentials: 'same-origin' });
        const ct = (r.headers.get('content-type') || '').toLowerCase();
        if (r.ok && ct.includes('application/json')) return await r.json();
        // If deployed as a frontend-only static preview (no /api backend present),
        // show the Blendsy Demo Account Gateway (Admin / Creator / User) and restore chosen role on refresh
        if (r.status === 404 || !ct.includes('application/json')) {
          try {
            const savedStatic = sessionStorage.getItem('blendsy_static_demo_session');
            if (savedStatic) {
              const parsed = JSON.parse(savedStatic);
              if (parsed && parsed.authenticated) {
                setForceLoginPrompt(false);
                return { ...parsed, demoMode: true, staticPreview: true };
              }
            }
          } catch {
            // ignore
          }
          return {
            authenticated: false,
            demoMode: true,
            staticPreview: true,
          };
        }
        const adm = await fetch('/api/admin/auth/me', { credentials: 'same-origin' });
        if (adm.ok) {
          const ad = await adm.json();
          if (ad?.admin) {
            return {
              authenticated: true,
              accountType: 'admin',
              redirectTo: ad.admin.isStaff ? '/admin/staff-dashboard' : '/admin/dashboard',
              admin: ad.admin,
            };
          }
        }
        const usr = await fetch('/api/auth/me', { credentials: 'same-origin' });
        if (usr.ok) {
          const ud = await usr.json();
          if (ud?.user) {
            const accountType = ud.user.isVerifiedCreator ? 'creator' : ud.user.role === 'b2b' ? 'b2b' : 'customer';
            return { authenticated: true, accountType, redirectTo: accountType === 'creator' ? '/creator' : '/', user: ud.user, state: ud.state };
          }
        }
        return { authenticated: false };
      } catch {
        return { authenticated: false };
      }
    };

    resolveSession()
      .then((data) => {
        if (!active) return;
        setDemoMode(Boolean(data?.demoMode));
        const s = data && data.authenticated ? data : { authenticated: false, demoMode: Boolean(data?.demoMode) };
        const p = window.location.pathname;
        if (s.authenticated) {
          // If the user opened /admin as a non-admin, or /creator as a non-creator, show the Login screen
          // so they can enter the Admin or Creator email & password directly!
          if (p.startsWith('/admin') && s.accountType !== 'admin') {
            setForceLoginPrompt(true);
            setBlockedNotice('Sign in with an authorized Admin email and password to open the Admin Portal.');
          } else if (p.startsWith('/creator') && s.accountType !== 'creator') {
            setForceLoginPrompt(true);
            setBlockedNotice('Sign in with a verified Creator email and password to open the Creator Workspace.');
          } else {
            if (s.accountType === 'admin' && !p.startsWith('/admin')) {
              window.history.replaceState({}, '', s.redirectTo || '/admin/dashboard');
            } else if (s.accountType === 'creator') {
              if (s.user) localStorage.setItem('blendsy-current-user', JSON.stringify(s.user));
              localStorage.setItem('blendsy-mode', p.startsWith('/creator') ? 'CREATOR' : (localStorage.getItem('blendsy-mode') || 'CREATOR'));
            } else {
              if (s.user) localStorage.setItem('blendsy-current-user', JSON.stringify(s.user));
              localStorage.setItem('blendsy-mode', s.accountType === 'b2b' ? 'B2B' : 'D2C');
            }
          }
        } else {
          localStorage.removeItem('blendsy-current-user');
        }
        setSession(s);
      })
      .catch(() => {
        if (active) setSession({ authenticated: false });
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleGlobalLogout = () => {
    fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => { });
    try {
      sessionStorage.removeItem('blendsy_tab_verified');
      sessionStorage.removeItem('blendsy_static_demo_session');
    } catch {
      // ignore
    }
    localStorage.removeItem('blendsy-current-user');
    localStorage.removeItem('blendsy-mode');
    window.history.replaceState({}, '', '/');
    setBlockedNotice('');
    setForceLoginPrompt(true);
    setSession({ authenticated: false, demoMode });
  };

  if (isDedicatedAdminLogin && !demoMode && (!session?.authenticated || forceLoginPrompt)) {
    return <AdminApp onGlobalLogout={handleGlobalLogout} />;
  }

  if (checking) {
    return (
      <div className="auth-shell">
        <div className="auth-card" style={{ textAlign: 'center', padding: 36 }}>
          <Logo />
          <p className="muted" style={{ marginTop: 14 }}>Verifying your Blendsy session...</p>
        </div>
      </div>
    );
  }

  if (!session?.authenticated || forceLoginPrompt) {
    const handleAuthSuccess = (payload) => {
      try {
        sessionStorage.setItem('blendsy_tab_verified', '1');
      } catch {
        // ignore
      }
      setForceLoginPrompt(false);
      setBlockedNotice('');
      if (payload.accountType === 'admin') {
        const dest = payload.redirectTo || '/admin/dashboard';
        window.history.pushState({}, '', dest);
        const nextSess = { authenticated: true, demoMode, accountType: 'admin', redirectTo: dest, admin: payload.admin };
        if (payload.staticPreview) {
          try { sessionStorage.setItem('blendsy_static_demo_session', JSON.stringify(nextSess)); } catch {}
        }
        setSession(nextSess);
        return;
      }
      const cleanUser = { ...payload };
      const synced = cleanUser.syncedState;
      const isStatic = Boolean(cleanUser.staticPreview);
      delete cleanUser.syncedState;
      delete cleanUser.staticPreview;
      localStorage.setItem('blendsy-current-user', JSON.stringify(cleanUser));
      const acctType = payload.accountType || (cleanUser.isVerifiedCreator ? 'creator' : cleanUser.role === 'b2b' ? 'b2b' : 'customer');
      const keepFreshGallery = window.location.pathname.startsWith('/fresh-gallery');
      const dest = acctType === 'creator' ? '/creator' : keepFreshGallery ? '/fresh-gallery' : '/';
      localStorage.setItem('blendsy-mode', acctType === 'creator' ? 'CREATOR' : acctType === 'b2b' ? 'B2B' : 'D2C');
      window.history.pushState({}, '', dest);
      const nextSess = {
        authenticated: true,
        demoMode,
        accountType: acctType,
        redirectTo: dest,
        user: cleanUser,
        state: synced,
      };
      if (isStatic) {
        try { sessionStorage.setItem('blendsy_static_demo_session', JSON.stringify(nextSess)); } catch {}
      }
      setSession(nextSess);
    };

    if (demoMode) {
      return (
        <BlendsyDemoLogin
          guestCart={safeParse('blendsy-cart', [])}
          guestWishlist={safeParse('blendsy-saved', [])}
          onAuthenticated={handleAuthSuccess}
        />
      );
    }

    const notice =
      blockedNotice ||
      (curPath.startsWith('/admin')
        ? 'Sign in with your Admin email and password to open the Blendsy Admin Portal.'
        : curPath.startsWith('/creator')
          ? 'Sign in with your Verified Creator email and password to open the Creator Workspace.'
          : 'Sign in with your Blendsy email and password. Your authorized workspace loads automatically.');
    return (
      <AuthScreen
        requireLogin
        targetNotice={notice}
        guestCart={safeParse('blendsy-cart', [])}
        guestWishlist={safeParse('blendsy-saved', [])}
        onAuthenticated={handleAuthSuccess}
      />
    );
  }

  if (session.accountType === 'admin') {
    return <AdminApp initialAdmin={session.admin} onGlobalLogout={handleGlobalLogout} />;
  }

  return (
    <App
      key={`${session.user?.id || 'u'}-${session.accountType}`}
      initialSession={session}
      onGlobalLogout={handleGlobalLogout}
      blockedNotice={blockedNotice}
    />
  );
}

createRoot(document.getElementById('root')).render(<RootPortalSwitch />);
