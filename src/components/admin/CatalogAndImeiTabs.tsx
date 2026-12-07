import { Barcode, PackagePlus, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { apiRequest } from '../../lib/api';
import type { Brand, Category, ImeiRecord, Product } from '../../types';

interface MovementRow {
  id: number;
  product_name: string;
  movement_type: string;
  quantity: number;
  reference_type: string;
  note: string;
  actor_name: string | null;
  created_at: string;
}

interface CatalogTabProps {
  categories: Category[];
  brands: Brand[];
  products: Product[];
  movements: MovementRow[];
  onRefresh: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function CatalogTab({
  categories,
  brands,
  products,
  movements,
  onRefresh,
  onNotify,
}: CatalogTabProps) {
  const [catName, setCatName] = useState('');
  const [brandName, setBrandName] = useState('');
  const [brandCountry, setBrandCountry] = useState('');

  // Product form
  const [editingId, setEditingId] = useState<number | null>(null);
  const [pCatId, setPCatId] = useState('');
  const [pBrandId, setPBrandId] = useState('');
  const [pName, setPName] = useState('');
  const [pSku, setPSku] = useState('');
  const [pType, setPType] = useState<'PHONE' | 'ACCESSORY'>('PHONE');
  const [pPrice, setPPrice] = useState('');
  const [pCost, setPCost] = useState('');
  const [pStock, setPStock] = useState('0');
  const [pWarranty, setPWarranty] = useState('12');
  const [pDesc, setPDesc] = useState('');
  const [pSpecsText, setPSpecsText] = useState('');
  const [pImageFile, setPImageFile] = useState<File | null>(null);

  // Stock adjustment
  const [adjProdId, setAdjProdId] = useState('');
  const [adjDelta, setAdjDelta] = useState('');
  const [adjNote, setAdjNote] = useState('');

  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/categories', {
        method: 'POST',
        body: { name_ar: catName, slug: `cat-${Date.now()}` },
      });
      setCatName('');
      onNotify('تمت إضافة التصنيف بنجاح.');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر إضافة التصنيف.', true);
    }
  };

  const handleAddBrand = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/brands', {
        method: 'POST',
        body: { name: brandName, country: brandCountry },
      });
      setBrandName('');
      setBrandCountry('');
      onNotify('تمت إضافة الشركة بنجاح.');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر إضافة الشركة.', true);
    }
  };

  const specsTextToJson = (txt: string): string => {
    const obj: Record<string, string> = {};
    for (const line of txt.split('\n')) {
      const idx = line.indexOf(':');
      if (idx > 0) {
        const k = line.slice(0, idx).trim();
        const v = line.slice(idx + 1).trim();
        if (k && v) obj[k] = v;
      }
    }
    return JSON.stringify(obj);
  };

  const jsonToSpecsText = (raw: string): string => {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return Object.entries(parsed)
          .map(([k, v]) => `${k}: ${v}`)
          .join('\n');
      }
      return '';
    } catch {
      return '';
    }
  };

  const resetProductForm = () => {
    setEditingId(null);
    setPName('');
    setPSku('');
    setPPrice('');
    setPCost('');
    setPStock('0');
    setPWarranty('12');
    setPDesc('');
    setPSpecsText('');
    setPImageFile(null);
  };

  const handleProductSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const form = new FormData();
      form.append('category_id', pCatId || String(categories[0]?.id || ''));
      form.append('brand_id', pBrandId || String(brands[0]?.id || ''));
      form.append('name', pName);
      if (pSku.trim()) form.append('sku', pSku.trim());
      form.append('product_type', pType);
      form.append('price', pPrice);
      form.append('cost_price', pCost || '0');
      form.append('stock_qty', pStock || '0');
      form.append('warranty_months', pWarranty || '0');
      form.append('description', pDesc);
      form.append('specs_json', specsTextToJson(pSpecsText));
      if (pImageFile) form.append('image', pImageFile);

      if (editingId) {
        await apiRequest(`/api/admin/products/${editingId}`, {
          method: 'PUT',
          body: form,
          isFormData: true,
        });
        onNotify('تم تحديث بيانات المنتج.');
      } else {
        await apiRequest('/api/admin/products', {
          method: 'POST',
          body: form,
          isFormData: true,
        });
        onNotify('تمت إضافة المنتج إلى المخزون.');
      }
      resetProductForm();
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر حفظ المنتج.', true);
    }
  };

  const handleEditProduct = (p: Product) => {
    setEditingId(p.id);
    setPCatId(String(p.category_id));
    setPBrandId(String(p.brand_id));
    setPName(p.name);
    setPSku(p.sku);
    setPType(p.product_type);
    setPPrice(String(p.price));
    setPCost(String(p.cost_price ?? 0));
    setPStock(String(p.stock_qty));
    setPWarranty(String(p.warranty_months));
    setPDesc(p.description || '');
    setPSpecsText(jsonToSpecsText(p.specs_json));
  };

  const handleDeleteProduct = async (id: number) => {
    try {
      await apiRequest(`/api/admin/products/${id}`, { method: 'DELETE' });
      onNotify('تم حذف المنتج.');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر حذف المنتج.', true);
    }
  };

  const handleAdjustStock = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/inventory/adjust', {
        method: 'POST',
        body: { product_id: Number(adjProdId), delta: Number(adjDelta), note: adjNote },
      });
      setAdjDelta('');
      setAdjNote('');
      onNotify('تم تحديث حركة المخزون بنجاح.');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر تعديل المخزون.', true);
    }
  };

  return (
    <div className="space-y-8">
      {/* Categories & Brands */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h3 className="text-base font-bold text-[#0B192C]">التصنيفات</h3>
          <form onSubmit={handleAddCategory} className="flex gap-2">
            <input
              type="text"
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="مثال: هواتف ذكية، شواحن أصلية"
              className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#0B192C] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>إضافة</span>
            </button>
          </form>
          <div className="divide-y divide-slate-100 max-h-40 overflow-y-auto text-sm">
            {categories.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">لا توجد تصنيفات مضافة بعد.</p>
            ) : (
              categories.map((c) => (
                <div key={c.id} className="py-2 flex items-center justify-between">
                  <span>{c.name_ar}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await apiRequest(`/api/admin/categories/${c.id}`, { method: 'DELETE' });
                        onRefresh();
                      } catch (err) {
                        onNotify(err instanceof Error ? err.message : 'تعذر الحذف.', true);
                      }
                    }}
                    className="text-rose-600 hover:text-rose-800 cursor-pointer"
                    aria-label="حذف التصنيف"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h3 className="text-base font-bold text-[#0B192C]">الشركات المصنعة</h3>
          <form onSubmit={handleAddBrand} className="flex gap-2">
            <input
              type="text"
              required
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              placeholder="اسم الشركة (Apple, Samsung...)"
              className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <input
              type="text"
              value={brandCountry}
              onChange={(e) => setBrandCountry(e.target.value)}
              placeholder="الدولة"
              className="w-28 px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#0B192C] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>إضافة</span>
            </button>
          </form>
          <div className="divide-y divide-slate-100 max-h-40 overflow-y-auto text-sm">
            {brands.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">لا توجد شركات مضافة بعد.</p>
            ) : (
              brands.map((b) => (
                <div key={b.id} className="py-2 flex items-center justify-between">
                  <span>
                    {b.name} {b.country ? `· ${b.country}` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await apiRequest(`/api/admin/brands/${b.id}`, { method: 'DELETE' });
                        onRefresh();
                      } catch (err) {
                        onNotify(err instanceof Error ? err.message : 'تعذر الحذف.', true);
                      }
                    }}
                    className="text-rose-600 hover:text-rose-800 cursor-pointer"
                    aria-label="حذف الشركة"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Add/Edit Product Form */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PackagePlus className="w-5 h-5 text-[#C59B27]" />
            <h3 className="text-base font-bold text-[#0B192C]">
              {editingId ? 'تعديل بيانات المنتج' : 'إضافة منتج جديد'}
            </h3>
          </div>
          {editingId && (
            <button type="button" onClick={resetProductForm} className="text-xs text-slate-500 hover:underline cursor-pointer">
              إلغاء التعديل
            </button>
          )}
        </div>

        <form onSubmit={handleProductSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">اسم المنتج</label>
            <input
              type="text"
              required
              value={pName}
              onChange={(e) => setPName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">التصنيف</label>
            <select
              required
              value={pCatId || (categories[0]?.id ?? '')}
              onChange={(e) => setPCatId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
            >
              <option value="">اختر التصنيف</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name_ar}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">الشركة</label>
            <select
              required
              value={pBrandId || (brands[0]?.id ?? '')}
              onChange={(e) => setPBrandId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
            >
              <option value="">اختر الشركة</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">النوع</label>
            <select
              value={pType}
              onChange={(e) => setPType(e.target.value as 'PHONE' | 'ACCESSORY')}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
            >
              <option value="PHONE">جوال (يدعم IMEI)</option>
              <option value="ACCESSORY">إكسسوار / قطعة</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">سعر البيع</label>
            <input
              type="number"
              step="0.01"
              min={0}
              required
              value={pPrice}
              onChange={(e) => setPPrice(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">سعر التكلفة</label>
            <input
              type="number"
              step="0.01"
              min={0}
              value={pCost}
              onChange={(e) => setPCost(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
            />
          </div>
          {!editingId && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">الكمية الافتتاحية</label>
              <input
                type="number"
                min={0}
                value={pStock}
                onChange={(e) => setPStock(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">الضمان (بالأشهر)</label>
            <input
              type="number"
              min={0}
              value={pWarranty}
              onChange={(e) => setPWarranty(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">رمز SKU (اختياري)</label>
            <input
              type="text"
              value={pSku}
              onChange={(e) => setPSku(e.target.value)}
              disabled={Boolean(editingId)}
              placeholder="يتولد تلقائياً"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">صورة المنتج</label>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setPImageFile(e.target.files?.[0] || null)}
              className="w-full text-xs text-slate-600 file:ml-2 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:bg-slate-100 file:text-[#0B192C] file:font-medium"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">وصف المنتج</label>
            <input
              type="text"
              value={pDesc}
              onChange={(e) => setPDesc(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-4">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              المواصفات (سطر لكل خاصية بصيغة: الخاصية: القيمة)
            </label>
            <textarea
              rows={2}
              value={pSpecsText}
              onChange={(e) => setPSpecsText(e.target.value)}
              placeholder={'السعة: 256GB\nالشاشة: 6.7 OLED'}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
            <button
              type="submit"
              className="px-6 py-2.5 rounded-lg bg-[#0B192C] text-white text-sm font-semibold hover:bg-[#132844] cursor-pointer"
            >
              {editingId ? 'حفظ التعديلات' : 'حفظ وإضافة للمتجر'}
            </button>
          </div>
        </form>
      </div>

      {/* Products Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <h3 className="text-base font-bold text-[#0B192C]">جدول المنتجات والمخزون</h3>
          <form onSubmit={handleAdjustStock} className="flex flex-wrap items-center gap-2">
            <select
              required
              value={adjProdId}
              onChange={(e) => setAdjProdId(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="">تعديل كمية منتج...</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.stock_qty})
                </option>
              ))}
            </select>
            <input
              type="number"
              required
              value={adjDelta}
              onChange={(e) => setAdjDelta(e.target.value)}
              placeholder="+5 أو -2"
              className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono"
            />
            <input
              type="text"
              required
              value={adjNote}
              onChange={(e) => setAdjNote(e.target.value)}
              placeholder="السبب"
              className="w-36 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
            >
              تطبيق
            </button>
          </form>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-medium">المنتج</th>
                <th className="px-4 py-3 font-medium">SKU</th>
                <th className="px-4 py-3 font-medium">التصنيف · الشركة</th>
                <th className="px-4 py-3 font-medium">البيع</th>
                <th className="px-4 py-3 font-medium">التكلفة</th>
                <th className="px-4 py-3 font-medium">المخزون</th>
                <th className="px-4 py-3 font-medium">IMEI متاح</th>
                <th className="px-4 py-3 font-medium">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {products.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    لا توجد منتجات مسجلة حالياً.
                  </td>
                </tr>
              ) : (
                products.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-[#0B192C]">{p.name}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{p.sku}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {p.category_name} · {p.brand_name}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums">{p.price.toFixed(2)}</td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-500">
                      {(p.cost_price ?? 0).toFixed(2)}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums font-bold">{p.stock_qty}</td>
                    <td className="px-4 py-3 font-mono tabular-nums">
                      {p.product_type === 'PHONE' ? p.available_imeis ?? 0 : '—'}
                    </td>
                    <td className="px-4 py-3 space-x-2 space-x-reverse whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleEditProduct(p)}
                        className="text-xs font-semibold text-[#0B192C] hover:underline cursor-pointer"
                      >
                        تعديل
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(p.id)}
                        className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                      >
                        حذف
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Inventory Movements */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-bold text-[#0B192C]">سجل حركات المخزون الأخيرة</h3>
        </div>
        <div className="overflow-x-auto max-h-64">
          <table className="w-full text-xs text-right">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5 font-medium">المنتج</th>
                <th className="px-4 py-2.5 font-medium">النوع</th>
                <th className="px-4 py-2.5 font-medium">الكمية</th>
                <th className="px-4 py-2.5 font-medium">البيان</th>
                <th className="px-4 py-2.5 font-medium">بواسطة</th>
                <th className="px-4 py-2.5 font-medium">التاريخ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {movements.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                    لا توجد حركات مخزون مسجلة بعد.
                  </td>
                </tr>
              ) : (
                movements.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-2 font-medium text-[#0B192C]">{m.product_name}</td>
                    <td className="px-4 py-2 font-mono">{m.movement_type}</td>
                    <td className="px-4 py-2 font-mono tabular-nums">{m.quantity}</td>
                    <td className="px-4 py-2 text-slate-600">{m.note}</td>
                    <td className="px-4 py-2 text-slate-600">{m.actor_name || 'النظام'}</td>
                    <td className="px-4 py-2 font-mono text-slate-500">{m.created_at}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

interface ImeiTabProps {
  products: Product[];
  imeis: ImeiRecord[];
  onRefresh: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function ImeiTab({ products, imeis, onRefresh, onNotify }: ImeiTabProps) {
  const phoneProducts = products.filter((p) => p.product_type === 'PHONE');
  const [productId, setProductId] = useState('');
  const [imei1, setImei1] = useState('');
  const [imei2, setImei2] = useState('');
  const [color, setColor] = useState('');
  const [storage, setStorage] = useState('');
  const [incrementStock, setIncrementStock] = useState(true);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/imeis', {
        method: 'POST',
        body: {
          product_id: Number(productId || phoneProducts[0]?.id),
          imei_1: imei1.trim(),
          imei_2: imei2.trim(),
          color,
          storage,
          increment_stock: incrementStock,
        },
      });
      setImei1('');
      setImei2('');
      onNotify('تم تسجيل رقم IMEI بنجاح.');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'فشل تسجيل IMEI.', true);
    }
  };

  const statusLabels: Record<ImeiRecord['status'], string> = {
    IN_STOCK: 'في المخزون',
    RESERVED: 'محجوز',
    SOLD: 'مباع',
    RETURNED: 'مرتجع',
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Barcode className="w-5 h-5 text-[#C59B27]" />
          <h3 className="text-base font-bold text-[#0B192C]">تسجيل IMEI فريد لجوال</h3>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">الجوال</label>
            <select
              required
              value={productId || (phoneProducts[0]?.id ?? '')}
              onChange={(e) => setProductId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
            >
              <option value="">اختر جهاز جوال</option>
              {phoneProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">IMEI 1 (15 رقم)</label>
            <input
              type="text"
              required
              maxLength={15}
              value={imei1}
              onChange={(e) => setImei1(e.target.value)}
              placeholder="35XXXXXXXXXXXXX"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">IMEI 2 (اختياري)</label>
            <input
              type="text"
              maxLength={15}
              value={imei2}
              onChange={(e) => setImei2(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">السعة واللون</label>
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="text"
                value={storage}
                onChange={(e) => setStorage(e.target.value)}
                placeholder="256GB"
                className="w-full px-2 py-2 rounded-lg border border-slate-300 text-xs"
              />
              <input
                type="text"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                placeholder="أسود"
                className="w-full px-2 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={phoneProducts.length === 0}
            className="py-2.5 px-4 rounded-lg bg-[#0B192C] text-white text-sm font-semibold hover:bg-[#132844] cursor-pointer disabled:opacity-40"
          >
            حفظ IMEI
          </button>

          <label className="sm:col-span-2 lg:col-span-6 flex items-center gap-2 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={incrementStock}
              onChange={(e) => setIncrementStock(e.target.checked)}
            />
            <span>زيادة رصيد المخزون تلقائياً (+1) عند تسجيل هذا الرقم</span>
          </label>
        </form>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-medium">الجهاز</th>
                <th className="px-4 py-3 font-medium">IMEI 1</th>
                <th className="px-4 py-3 font-medium">IMEI 2</th>
                <th className="px-4 py-3 font-medium">المواصفات</th>
                <th className="px-4 py-3 font-medium">الحالة</th>
                <th className="px-4 py-3 font-medium">الضمان</th>
                <th className="px-4 py-3 font-medium">إجراء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {imeis.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    لا توجد أرقام IMEI مسجلة حتى الآن.
                  </td>
                </tr>
              ) : (
                imeis.map((row) => (
                  <tr key={row.id}>
                    <td className="px-4 py-3 font-semibold text-[#0B192C]">{row.product_name}</td>
                    <td className="px-4 py-3 font-mono text-xs">{row.imei_1}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{row.imei_2 || '—'}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {[row.storage, row.color].filter(Boolean).join(' · ') || '—'}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold">{statusLabels[row.status]}</td>
                    <td className="px-4 py-3 text-xs tabular-nums">{row.warranty_months} شهر</td>
                    <td className="px-4 py-3">
                      {row.status === 'IN_STOCK' && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await apiRequest(`/api/admin/imeis/${row.id}`, { method: 'DELETE' });
                              onNotify('تم حذف السجل.');
                              onRefresh();
                            } catch (err) {
                              onNotify(err instanceof Error ? err.message : 'تعذر الحذف.', true);
                            }
                          }}
                          className="text-xs text-rose-600 hover:underline cursor-pointer"
                        >
                          حذف
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
