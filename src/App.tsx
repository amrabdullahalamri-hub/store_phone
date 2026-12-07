import { useCallback, useEffect, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthView } from './components/AuthView';
import { CartDrawer } from './components/CartDrawer';
import { Navbar, type AppView } from './components/Navbar';
import { RepairAndTrackView } from './components/RepairAndTrackView';
import { StorefrontView } from './components/StorefrontView';
import { apiRequest, setAuthSession } from './lib/api';
import type { AuthUser, Brand, CartItem, Category, Product, StoreSettings } from './types';

export default function App() {
  const [view, setView] = useState<AppView>('home');
  const [setupRequired, setSetupRequired] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [storeInfo, setStoreInfo] = useState<StoreSettings>({
    store_name: 'متجر البدر للجوالات والإكسسوارات',
    phone: '',
    whatsapp: '',
    address: '',
    instagram_url: '',
    facebook_url: '',
    tiktok_url: '',
    x_url: '',
    bank_account_info: '',
  });

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);

  const loadBootstrapAndStore = useCallback(async () => {
    try {
      const [boot, info] = await Promise.all([
        apiRequest<{ setupRequired: boolean }>('/api/auth/bootstrap-status'),
        apiRequest<StoreSettings>('/api/public/store-info'),
      ]);
      setSetupRequired(boot.setupRequired);
      if (info && info.store_name) setStoreInfo(info);
    } catch {
      // ignore initial transient error
    }
  }, []);

  const loadCatalog = useCallback(
    async (filters?: {
      q?: string;
      categoryId?: string;
      brandId?: string;
      type?: string;
      minPrice?: string;
      maxPrice?: string;
    }) => {
      setCatalogLoading(true);
      try {
        const params = new URLSearchParams();
        if (filters?.q) params.set('q', filters.q);
        if (filters?.categoryId) params.set('categoryId', filters.categoryId);
        if (filters?.brandId) params.set('brandId', filters.brandId);
        if (filters?.type) params.set('type', filters.type);
        if (filters?.minPrice) params.set('minPrice', filters.minPrice);
        if (filters?.maxPrice) params.set('maxPrice', filters.maxPrice);

        const data = await apiRequest<{ categories: Category[]; brands: Brand[]; products: Product[] }>(
          `/api/public/catalog?${params.toString()}`
        );
        setCategories(data.categories);
        setBrands(data.brands);
        setProducts(data.products);
      } catch {
        // ignore
      } finally {
        setCatalogLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    loadBootstrapAndStore();
    loadCatalog();
  }, [loadBootstrapAndStore, loadCatalog]);

  const handleAddToCart = (product: Product) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: Math.min(product.stock_qty, item.quantity + 1) }
            : item
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
    setCartOpen(true);
  };

  const handleUpdateQty = (productId: number, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((item) => item.product.id !== productId));
    } else {
      setCart((prev) =>
        prev.map((item) => (item.product.id === productId ? { ...item, quantity: qty } : item))
      );
    }
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAuthSession(null, null);
    setUser(null);
    setView('home');
  };

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  if (view === 'admin' && user && ['OWNER', 'MANAGER', 'EMPLOYEE'].includes(user.role)) {
    return (
      <AdminDashboard
        user={user}
        storeInfo={storeInfo}
        onRefreshStore={() => {
          loadBootstrapAndStore();
          loadCatalog();
        }}
        onExitToStore={() => {
          loadCatalog();
          setView('home');
        }}
        onLogout={handleLogout}
      />
    );
  }

  const socialLinks = [
    { label: 'Instagram', url: storeInfo.instagram_url },
    { label: 'Facebook', url: storeInfo.facebook_url },
    { label: 'TikTok', url: storeInfo.tiktok_url },
    { label: 'X', url: storeInfo.x_url },
  ].filter((s) => Boolean(s.url));

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0B192C]">
      <Navbar
        currentView={view}
        onNavigate={(next) => {
          setView(next);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        cartCount={cartCount}
        onOpenCart={() => setCartOpen(true)}
        user={user}
        setupRequired={setupRequired}
      />

      <main className="flex-1">
        {(view === 'home' || view === 'catalog') && (
          <StorefrontView
            showHero={view === 'home'}
            products={products}
            categories={categories}
            brands={brands}
            loading={catalogLoading}
            storeInfo={storeInfo}
            setupRequired={setupRequired}
            user={user}
            onAddToCart={handleAddToCart}
            onNavigate={(next) => setView(next)}
            onFilterChange={(f) => loadCatalog(f)}
          />
        )}

        {(view === 'repair' || view === 'track') && (
          <RepairAndTrackView key={view} initialMode={view} user={user} />
        )}

        {view === 'auth' && (
          <AuthView
            setupRequired={setupRequired}
            user={user}
            onAuthenticated={(authedUser, setupDone) => {
              setUser(authedUser);
              if (setupDone) setSetupRequired(false);
              if (['OWNER', 'MANAGER', 'EMPLOYEE'].includes(authedUser.role)) {
                setView('admin');
              } else {
                setView('home');
              }
            }}
            onLogout={handleLogout}
            onOpenAdmin={() => setView('admin')}
          />
        )}
      </main>

      <footer className="bg-[#0B192C] text-white border-t border-[#C59B27]/25">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 md:grid-cols-3 gap-8 text-sm">
          <div className="space-y-2">
            <p className="text-base font-bold">{storeInfo.store_name || 'متجر البدر للجوالات والإكسسوارات'}</p>
            <p className="text-slate-300 text-xs leading-relaxed">
              بيع الجوالات الأصلية والإكسسوارات وخدمات الصيانة المعتمدة مع توثيق الضمان وأرقام IMEI.
            </p>
          </div>

          <div className="space-y-2">
            <p className="font-semibold text-[#D8B44B] text-xs">بيانات التواصل</p>
            <div className="space-y-1 text-xs text-slate-300">
              {storeInfo.phone && <p className="font-mono">الهاتف: {storeInfo.phone}</p>}
              {storeInfo.whatsapp && <p className="font-mono">واتساب: {storeInfo.whatsapp}</p>}
              {storeInfo.address && <p>{storeInfo.address}</p>}
              {!storeInfo.phone && !storeInfo.whatsapp && !storeInfo.address && (
                <p className="text-slate-400">يمكن للمالك تحديث بيانات التواصل من إعدادات المتجر.</p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <p className="font-semibold text-[#D8B44B] text-xs">التواصل الاجتماعي</p>
            {socialLinks.length > 0 ? (
              <div className="flex flex-wrap gap-4 text-xs">
                {socialLinks.map((s) => (
                  <a
                    key={s.label}
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-slate-200 hover:text-[#D8B44B] underline underline-offset-4"
                  >
                    {s.label}
                  </a>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">لم تتم إضافة روابط التواصل بعد.</p>
            )}
          </div>
        </div>
        <div className="border-t border-white/10 py-4 text-center text-xs text-slate-400">
          © {new Date().getFullYear()} {storeInfo.store_name || 'Al Badr Mobile Store'}. جميع الحقوق محفوظة.
        </div>
      </footer>

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cart}
        onUpdateQty={handleUpdateQty}
        onClearCart={() => setCart([])}
        storeInfo={storeInfo}
        user={user}
        onOrderComplete={() => loadCatalog()}
      />
    </div>
  );
}
