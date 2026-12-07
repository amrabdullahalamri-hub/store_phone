import { Search, ShieldCheck, ShoppingBag, Smartphone, Wrench, X } from 'lucide-react';
import { useState } from 'react';
import type { AuthUser, Brand, Category, Product, StoreSettings } from '../types';
import type { AppView } from './Navbar';

interface StorefrontViewProps {
  showHero: boolean;
  products: Product[];
  categories: Category[];
  brands: Brand[];
  loading: boolean;
  storeInfo: StoreSettings | null;
  setupRequired: boolean;
  user: AuthUser | null;
  onAddToCart: (product: Product) => void;
  onNavigate: (view: AppView) => void;
  onFilterChange: (filters: {
    q: string;
    categoryId: string;
    brandId: string;
    type: string;
    minPrice: string;
    maxPrice: string;
  }) => void;
}

function ProductImage({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div className="w-full aspect-[4/3] bg-gradient-to-br from-slate-100 to-slate-200 flex flex-col items-center justify-center gap-2 text-slate-400">
        <Smartphone className="w-9 h-9 text-[#0B192C]/35" />
        <span className="text-xs text-slate-500 px-4 text-center line-clamp-1">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-full aspect-[4/3] object-cover bg-slate-100"
    />
  );
}

export function StorefrontView({
  showHero,
  products,
  categories,
  brands,
  loading,
  storeInfo,
  setupRequired,
  user,
  onAddToCart,
  onNavigate,
  onFilterChange,
}: StorefrontViewProps) {
  const [q, setQ] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [brandId, setBrandId] = useState('');
  const [type, setType] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const applyFilters = (next: Partial<{ q: string; categoryId: string; brandId: string; type: string; minPrice: string; maxPrice: string }>) => {
    const merged = {
      q: next.q ?? q,
      categoryId: next.categoryId ?? categoryId,
      brandId: next.brandId ?? brandId,
      type: next.type ?? type,
      minPrice: next.minPrice ?? minPrice,
      maxPrice: next.maxPrice ?? maxPrice,
    };
    onFilterChange(merged);
  };

  const parseSpecs = (raw: string): Array<[string, string]> => {
    try {
      const obj = JSON.parse(raw);
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        return Object.entries(obj).map(([k, v]) => [String(k), String(v)]);
      }
      return [];
    } catch {
      return [];
    }
  };

  return (
    <div className="space-y-16 pb-16">
      {/* Slim first-run owner prompt banner (<= 40px height) */}
      {setupRequired && (
        <div className="bg-[#0B192C] text-white border-b border-[#C59B27]/40">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-10 flex items-center justify-between gap-4 text-xs">
            <span className="truncate">
              النظام جاهز للتشغيل بقاعدة بيانات فارغة — أنشئ حساب المالك الأول لإضافة المنتجات الحقيقية.
            </span>
            <button
              type="button"
              onClick={() => onNavigate('auth')}
              className="text-[#D8B44B] font-semibold hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              إعداد حساب المالك
            </button>
          </div>
        </div>
      )}

      {/* Storefront Hero (Section 1) */}
      {showHero && (
        <section className="bg-[#0B192C] text-white border-b border-[#C59B27]/25">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <p className="text-xs sm:text-sm font-medium text-[#D8B44B] tracking-wide">
                {storeInfo?.store_name || 'متجر البدر للجوالات والإكسسوارات'} · ضمان حقيقي ومركز صيانة معتمد
              </p>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold leading-tight text-balance">
                أجهزة ذكية مختارة بدقة وخدمة صيانة موثوقة تحت سقف واحد
              </h1>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
                تصفح الجوالات الأصلية والإكسسوارات المعتمدة مع توثيق رقم IMEI لكل جهاز، وإمكانية الطلب الفوري أو حجز موعد صيانة ومتابعة حالتها مباشرة.
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('catalog')}
                  className="px-6 py-3 rounded-lg bg-[#C59B27] text-[#0B192C] font-bold text-sm hover:bg-[#D8B44B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  تصفح المنتجات
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('repair')}
                  className="px-6 py-3 rounded-lg border border-white/25 text-white font-semibold text-sm hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  تقديم طلب صيانة
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[280px] rounded-xl overflow-hidden border border-white/10">
                <img
                  src="/src/assets/images/al_badr_hero_flagship_1796619474733.jpg"
                  alt="تشكيلة الجوالات الذكية في متجر البدر"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Catalog & Filtering Section (Section 2) */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-6">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#0B192C]">دليل المنتجات المتوفرة</h2>
            <p className="text-sm text-slate-600 mt-1">
              الأجهزة الذكية والإكسسوارات المسجلة فعلياً في مخزون المتجر
            </p>
          </div>

          <div className="inline-flex p-1 bg-slate-100 rounded-lg border border-slate-200 self-start">
            {[
              { id: '', label: 'الكل' },
              { id: 'PHONE', label: 'الجوالات' },
              { id: 'ACCESSORY', label: 'الإكسسوارات' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setType(tab.id);
                  applyFilters({ type: tab.id });
                }}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  type === tab.id ? 'bg-white text-[#0B192C] shadow-sm' : 'text-slate-600 hover:text-[#0B192C]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 bg-white p-4 rounded-xl border border-slate-200">
          <div className="lg:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                applyFilters({ q: e.target.value });
              }}
              placeholder="ابحث بالاسم أو الطراز أو الشركة..."
              className="w-full pr-10 pl-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#0B192C]"
            />
          </div>

          <div className="lg:col-span-3">
            <select
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                applyFilters({ categoryId: e.target.value });
              }}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:border-[#0B192C]"
            >
              <option value="">جميع التصنيفات</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name_ar}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={brandId}
              onChange={(e) => {
                setBrandId(e.target.value);
                applyFilters({ brandId: e.target.value });
              }}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:border-[#0B192C]"
            >
              <option value="">جميع الشركات</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3 grid grid-cols-2 gap-2">
            <input
              type="number"
              min={0}
              value={minPrice}
              onChange={(e) => {
                setMinPrice(e.target.value);
                applyFilters({ minPrice: e.target.value });
              }}
              placeholder="أقل سعر"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:border-[#0B192C]"
            />
            <input
              type="number"
              min={0}
              value={maxPrice}
              onChange={(e) => {
                setMaxPrice(e.target.value);
                applyFilters({ maxPrice: e.target.value });
              }}
              placeholder="أعلى سعر"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:border-[#0B192C]"
            />
          </div>
        </div>

        {/* Product Grid or Clean Empty State */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div key={n} className="bg-white border border-slate-200 rounded-xl overflow-hidden animate-pulse">
                <div className="aspect-[4/3] bg-slate-200" />
                <div className="p-5 space-y-3">
                  <div className="h-3 w-24 bg-slate-200 rounded" />
                  <div className="h-5 w-48 bg-slate-200 rounded" />
                  <div className="h-4 w-20 bg-slate-200 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 sm:p-14 text-center space-y-4">
            <Smartphone className="w-10 h-10 text-slate-300 mx-auto" />
            <h3 className="text-lg font-bold text-[#0B192C]">لا توجد منتجات مضافة حتى الآن</h3>
            <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
              تبدأ قاعدة بيانات المتجر فارغة دون أي منتجات تجريبية. بمجرد قيام المالك أو الإدارة بإضافة المنتجات الحقيقية ستظهر هنا مباشرة.
            </p>
            {(setupRequired || (user && ['OWNER', 'MANAGER', 'EMPLOYEE'].includes(user.role))) && (
              <button
                type="button"
                onClick={() => onNavigate(setupRequired ? 'auth' : 'admin')}
                className="px-5 py-2.5 rounded-lg bg-[#0B192C] text-white text-sm font-semibold cursor-pointer hover:bg-[#132844]"
              >
                {setupRequired ? 'إعداد حساب المالك الأول' : 'إضافة منتجات من لوحة الإدارة'}
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {products.map((product) => (
              <article
                key={product.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md"
              >
                <button
                  type="button"
                  onClick={() => setSelectedProduct(product)}
                  className="block w-full text-right cursor-pointer"
                >
                  <ProductImage src={product.image_url} alt={product.name} />
                </button>
                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span>{product.brand_name}</span>
                      <span aria-hidden="true">·</span>
                      <span>{product.category_name}</span>
                      {product.warranty_months > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>ضمان {product.warranty_months} شهر</span>
                        </>
                      )}
                    </div>
                    <h3 className="text-base font-bold text-[#0B192C] leading-snug">
                      <button
                        type="button"
                        onClick={() => setSelectedProduct(product)}
                        className="text-right hover:text-[#A37D18] cursor-pointer"
                      >
                        {product.name}
                      </button>
                    </h3>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                    <div>
                      <span className="text-base font-bold font-mono tabular-nums text-[#0B192C]">
                        {product.price.toFixed(2)}
                      </span>
                      <span className="block text-[11px] text-slate-500 tabular-nums">
                        {product.stock_qty > 0 ? `متوفر (${product.stock_qty})` : 'نفدت الكمية'}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={product.stock_qty <= 0}
                      onClick={() => onAddToCart(product)}
                      className="px-4 py-2 rounded-lg bg-[#0B192C] text-white text-xs font-semibold hover:bg-[#132844] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                    >
                      أضف للسلة
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Store Services Split (Section 3 — only on Home) */}
      {showHero && (
        <section className="max-w-[1280px] mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 sm:grid-cols-12 items-stretch">
            <div className="sm:col-span-5">
              <img
                src="/src/assets/images/al_badr_accessories_display_1796619473707.jpg"
                alt="إكسسوارات الجوالات الأصلية"
                referrerPolicy="no-referrer"
                className="w-full h-full min-h-[200px] object-cover"
              />
            </div>
            <div className="sm:col-span-7 p-6 flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#A37D18]">
                  <ShieldCheck className="w-4 h-4" />
                  <span>إكسسوارات معتمدة</span>
                </div>
                <h3 className="text-lg font-bold text-[#0B192C]">حماية وشحن وأصالة مضمونة</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  تشكيلة شواحن وسماعات وأغطية حماية متوافقة مع أحدث الأجهزة مع إمكانية الدفع النقدي أو التحويل البنكي.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setType('ACCESSORY');
                  applyFilters({ type: 'ACCESSORY' });
                  onNavigate('catalog');
                }}
                className="self-start text-sm font-semibold text-[#0B192C] hover:text-[#A37D18] cursor-pointer"
              >
                عرض الإكسسوارات ←
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 sm:grid-cols-12 items-stretch">
            <div className="sm:col-span-5">
              <img
                src="/src/assets/images/al_badr_repair_lab_1796619474193.jpg"
                alt="قسم الصيانة المتخصص"
                referrerPolicy="no-referrer"
                className="w-full h-full min-h-[200px] object-cover"
              />
            </div>
            <div className="sm:col-span-7 p-6 flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#A37D18]">
                  <Wrench className="w-4 h-4" />
                  <span>قسم الصيانة</span>
                </div>
                <h3 className="text-lg font-bold text-[#0B192C]">تتبع صيانة جهازك خطوة بخطوة</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  سجل طلب الصيانة إلكترونياً واحصل على رقم تذكرة لمتابعة مراحل الفحص والإصلاح وتكلفة قطع الغيار.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('repair')}
                className="self-start text-sm font-semibold text-[#0B192C] hover:text-[#A37D18] cursor-pointer"
              >
                فتح طلب صيانة ←
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Product Detail Modal */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B192C]/60 backdrop-blur-[2px]">
          <div className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto border border-slate-200 shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#0B192C]">{selectedProduct.name}</h3>
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                aria-label="إغلاق التفاصيل"
                className="w-9 h-9 rounded-lg hover:bg-slate-100 inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-6">
              <div className="rounded-xl overflow-hidden border border-slate-200">
                <ProductImage src={selectedProduct.image_url} alt={selectedProduct.name} />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="text-xs text-slate-500 flex items-center gap-2">
                  <span>{selectedProduct.brand_name}</span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedProduct.category_name}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{selectedProduct.sku}</span>
                </div>
                <span className="text-xl font-bold font-mono tabular-nums text-[#0B192C]">
                  {selectedProduct.price.toFixed(2)}
                </span>
              </div>

              {selectedProduct.description && (
                <p className="text-sm text-slate-700 leading-relaxed">{selectedProduct.description}</p>
              )}

              {parseSpecs(selectedProduct.specs_json).length > 0 && (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50 text-xs font-semibold text-[#0B192C]">المواصفات الفنية</div>
                  <div className="divide-y divide-slate-200 text-sm">
                    {parseSpecs(selectedProduct.specs_json).map(([k, v]) => (
                      <div key={k} className="px-4 py-2.5 flex items-center justify-between gap-4">
                        <span className="text-slate-500">{k}</span>
                        <span className="font-medium text-[#0B192C]">{v}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-4 pt-2 border-t border-slate-200">
                <span className="text-sm text-slate-600 tabular-nums">
                  {selectedProduct.warranty_months > 0
                    ? `يشمل ضمان ${selectedProduct.warranty_months} شهر`
                    : 'بدون ضمان إضافي'}{' '}
                  · المتاح: {selectedProduct.stock_qty}
                </span>
                <button
                  type="button"
                  disabled={selectedProduct.stock_qty <= 0}
                  onClick={() => {
                    onAddToCart(selectedProduct);
                    setSelectedProduct(null);
                  }}
                  className="px-6 py-2.5 rounded-lg bg-[#C59B27] text-[#0B192C] font-bold text-sm inline-flex items-center gap-2 hover:bg-[#D8B44B] cursor-pointer disabled:opacity-40"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>إضافة للسلة</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
