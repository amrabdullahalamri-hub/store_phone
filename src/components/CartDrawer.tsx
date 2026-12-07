import { CheckCircle2, Minus, Plus, ShoppingBag, Trash2, Upload, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { apiRequest } from '../lib/api';
import type { AuthUser, CartItem, StoreSettings } from '../types';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQty: (productId: number, qty: number) => void;
  onClearCart: () => void;
  storeInfo: StoreSettings | null;
  user: AuthUser | null;
  onOrderComplete: () => void;
}

export function CartDrawer({
  open,
  onClose,
  items,
  onUpdateQty,
  onClearCart,
  storeInfo,
  user,
  onOrderComplete,
}: CartDrawerProps) {
  const [customerName, setCustomerName] = useState(user?.full_name || '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone || '');
  const [customerAddress, setCustomerAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'BANK_TRANSFER'>('CASH');
  const [notes, setNotes] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<{ order_number: string; total_amount: number } | null>(null);

  if (!open) return null;

  const subtotal = items.reduce((sum, item) => sum + item.product.price * item.quantity, 0);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (items.length === 0) return;
    if (paymentMethod === 'BANK_TRANSFER' && !receiptFile) {
      setError('يرجى إرفاق صورة إيصال التحويل البنكي.');
      return;
    }

    setSubmitting(true);
    try {
      const form = new FormData();
      form.append('customer_name', customerName.trim() || user?.full_name || '');
      form.append('customer_phone', customerPhone.trim() || user?.phone || '');
      form.append('customer_address', customerAddress.trim());
      form.append('payment_method', paymentMethod);
      form.append('notes', notes.trim());
      form.append(
        'items',
        JSON.stringify(items.map((it) => ({ product_id: it.product.id, quantity: it.quantity })))
      );
      if (receiptFile) {
        form.append('receipt', receiptFile);
      }

      const res = await apiRequest<{ order_number: string; total_amount: number }>('/api/public/orders', {
        method: 'POST',
        body: form,
        isFormData: true,
      });

      setConfirmedOrder(res);
      onClearCart();
      onOrderComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إرسال الطلب.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = () => {
    setConfirmedOrder(null);
    setError('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#0B192C]/50 backdrop-blur-[2px]">
      <div className="w-full max-w-lg bg-white h-full flex flex-col border-r border-slate-200 shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#C59B27]" />
            <h2 className="text-lg font-bold text-[#0B192C]">سلة المشتريات</h2>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="إغلاق السلة"
            className="w-10 h-10 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {confirmedOrder ? (
            <div className="p-6 rounded-xl border border-emerald-200 bg-emerald-50/70 space-y-4">
              <div className="flex items-center gap-3 text-emerald-800">
                <CheckCircle2 className="w-6 h-6 shrink-0" />
                <h3 className="text-lg font-bold">تم استلام طلبك بنجاح</h3>
              </div>
              <p className="text-sm text-slate-700 leading-relaxed">
                احتفظ برقم الطلب لمتابعة حالته في أي وقت عبر صفحة المتابعة:
              </p>
              <div className="p-4 bg-white rounded-lg border border-emerald-200 flex items-center justify-between">
                <span className="text-xs text-slate-500">رقم الطلب</span>
                <span className="font-mono text-base font-bold text-[#0B192C] tabular-nums">
                  {confirmedOrder.order_number}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm font-semibold text-[#0B192C]">
                <span>الإجمالي</span>
                <span className="font-mono tabular-nums">{confirmedOrder.total_amount.toFixed(2)}</span>
              </div>
              <button
                type="button"
                onClick={resetAndClose}
                className="w-full py-2.5 px-4 rounded-lg bg-[#0B192C] text-white text-sm font-semibold cursor-pointer hover:bg-[#132844]"
              >
                متابعة التسوق
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <ShoppingBag className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-base font-semibold text-[#0B192C]">السلة فارغة حالياً</p>
              <p className="text-sm text-slate-500">أضف أجهزة أو إكسسوارات من المتجر للبدء في إتمام الطلب.</p>
            </div>
          ) : (
            <>
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                {items.map((item) => (
                  <div key={item.product.id} className="p-4 flex items-center justify-between gap-4 bg-white">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#0B192C] truncate">{item.product.name}</p>
                      <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                        {item.product.price.toFixed(2)} للوحدة
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.product.id, item.quantity - 1)}
                        className="w-8 h-8 rounded-md border border-slate-200 inline-flex items-center justify-center text-slate-700 hover:bg-slate-50 cursor-pointer"
                        aria-label="إنقاص الكمية"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-7 text-center text-sm font-mono tabular-nums">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateQty(item.product.id, Math.min(item.product.stock_qty, item.quantity + 1))
                        }
                        className="w-8 h-8 rounded-md border border-slate-200 inline-flex items-center justify-center text-slate-700 hover:bg-slate-50 cursor-pointer"
                        aria-label="زيادة الكمية"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.product.id, 0)}
                        className="w-8 h-8 rounded-md text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center cursor-pointer"
                        aria-label="حذف المنتج"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                <span className="text-sm font-medium text-slate-600">المجموع الكلي</span>
                <span className="text-lg font-bold font-mono tabular-nums text-[#0B192C]">
                  {subtotal.toFixed(2)}
                </span>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <h3 className="text-base font-bold text-[#0B192C]">بيانات الطلب والتوصيل</h3>

                {error && (
                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">
                    {error}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">الاسم الكامل</label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="الاسم الثلاثي"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#0B192C]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">رقم الجوال</label>
                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="05XXXXXXXX"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:border-[#0B192C]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">العنوان / الحي</label>
                  <input
                    type="text"
                    required
                    value={customerAddress}
                    onChange={(e) => setCustomerAddress(e.target.value)}
                    placeholder="المدينة، الحي، الشارع"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#0B192C]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">طريقة الدفع</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('CASH')}
                      className={`py-2.5 px-3 rounded-lg border text-sm font-medium cursor-pointer transition-colors ${
                        paymentMethod === 'CASH'
                          ? 'bg-[#0B192C] text-white border-[#0B192C]'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      نقداً عند الاستلام
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('BANK_TRANSFER')}
                      className={`py-2.5 px-3 rounded-lg border text-sm font-medium cursor-pointer transition-colors ${
                        paymentMethod === 'BANK_TRANSFER'
                          ? 'bg-[#0B192C] text-white border-[#0B192C]'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      تحويل بنكي
                    </button>
                  </div>
                </div>

                {paymentMethod === 'BANK_TRANSFER' && (
                  <div className="p-4 rounded-xl bg-[#FAF4E1]/60 border border-[#C59B27]/40 space-y-3">
                    <p className="text-xs font-semibold text-[#0B192C]">بيانات الحساب البنكي للمتجر:</p>
                    <p className="text-xs text-slate-700 whitespace-pre-line">
                      {storeInfo?.bank_account_info || 'يرجى التواصل مع المتجر لتأكيد رقم الحساب قبل التحويل.'}
                    </p>
                    <label className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-white border border-dashed border-[#C59B27] text-xs font-medium text-[#0B192C] cursor-pointer hover:bg-slate-50">
                      <Upload className="w-4 h-4 text-[#C59B27]" />
                      <span className="truncate">
                        {receiptFile ? receiptFile.name : 'إرفاق صورة إيصال التحويل (JPG, PNG, WebP)'}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
                      />
                    </label>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ملاحظات إضافية (اختياري)</label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#0B192C]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 px-4 rounded-lg bg-[#C59B27] text-[#0B192C] font-bold text-sm hover:bg-[#D8B44B] transition-colors cursor-pointer disabled:opacity-60"
                >
                  {submitting ? 'جاري تأكيد الطلب...' : 'تأكيد وإرسال الطلب'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
