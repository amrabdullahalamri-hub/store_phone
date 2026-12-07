import { Eye, Plus, Receipt, Wrench, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { apiRequest, fetchProtectedImageBlobUrl } from '../../lib/api';
import {
  ORDER_STATUS_LABELS,
  REPAIR_STATUS_LABELS,
  TRANSFER_STATUS_LABELS,
  type ImeiRecord,
  type OrderRecord,
  type Product,
  type RepairTicket,
  type SaleRecord,
} from '../../types';

export function OrdersTab({
  orders,
  onRefresh,
  onNotify,
}: {
  orders: OrderRecord[];
  onRefresh: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}) {
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState<string | null>(null);

  const handleOpenReceipt = async (path: string) => {
    try {
      const blobUrl = await fetchProtectedImageBlobUrl(path);
      setReceiptPreviewUrl(blobUrl);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر عرض الإيصال.', true);
    }
  };

  const updateOrder = async (id: number, status?: string, transferStatus?: string) => {
    try {
      await apiRequest(`/api/admin/orders/${id}/status`, {
        method: 'PATCH',
        body: { status, transfer_status: transferStatus },
      });
      onNotify('تم تحديث حالة الطلب بنجاح.');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر تحديث الطلب.', true);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-base font-bold text-[#0B192C]">طلبات العملاء وإيصالات التحويل</h3>
        </div>
        <div className="divide-y divide-slate-200">
          {orders.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">لا توجد طلبات واردة حتى الآن.</p>
          ) : (
            orders.map((o) => (
              <div key={o.id} className="p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="font-mono font-bold text-[#0B192C]">{o.order_number}</p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {o.customer_name} · <span className="font-mono">{o.customer_phone}</span> · {o.customer_address}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-mono font-bold text-base tabular-nums text-[#0B192C]">
                      {o.total_amount.toFixed(2)}
                    </span>
                    <select
                      value={o.status}
                      onChange={(e) => updateOrder(o.id, e.target.value, undefined)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold bg-white"
                    >
                      {Object.entries(ORDER_STATUS_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {o.items && o.items.length > 0 && (
                  <div className="text-xs text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-100 space-y-1">
                    {o.items.map((it) => (
                      <div key={it.id} className="flex justify-between">
                        <span>
                          {it.product_name} × {it.quantity}
                        </span>
                        <span className="font-mono tabular-nums">{it.subtotal.toFixed(2)}</span>
                      </div>
                    ))}
                  </div>
                )}

                {o.payment_method === 'BANK_TRANSFER' && (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs">
                    <div className="flex items-center gap-3">
                      <span className="font-semibold text-[#A37D18]">
                        {TRANSFER_STATUS_LABELS[o.transfer_status]}
                      </span>
                      {o.transfer_receipt_path && (
                        <button
                          type="button"
                          onClick={() => handleOpenReceipt(o.transfer_receipt_path)}
                          className="inline-flex items-center gap-1 text-[#0B192C] font-semibold hover:underline cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>عرض الإيصال</span>
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateOrder(o.id, undefined, 'APPROVED')}
                        className="px-3 py-1 rounded-md bg-emerald-700 text-white font-semibold cursor-pointer"
                      >
                        اعتماد التحويل
                      </button>
                      <button
                        type="button"
                        onClick={() => updateOrder(o.id, undefined, 'REJECTED')}
                        className="px-3 py-1 rounded-md bg-rose-700 text-white font-semibold cursor-pointer"
                      >
                        رفض
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {receiptPreviewUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B192C]/70">
          <div className="bg-white rounded-xl max-w-lg w-full overflow-hidden border border-slate-200">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <span className="text-sm font-bold text-[#0B192C]">مراجعة إيصال التحويل البنكي</span>
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(receiptPreviewUrl);
                  setReceiptPreviewUrl(null);
                }}
                className="p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 bg-slate-50">
              <img src={receiptPreviewUrl} alt="إيصال التحويل" className="w-full max-h-[70vh] object-contain rounded" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function SalesAndDebtsTab({
  products,
  imeis,
  sales,
  canCreateSale,
  canManageDebts,
  onRefresh,
  onNotify,
}: {
  products: Product[];
  imeis: ImeiRecord[];
  sales: SaleRecord[];
  canCreateSale: boolean;
  canManageDebts: boolean;
  onRefresh: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}) {
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [paymentType, setPaymentType] = useState<'CASH' | 'TRANSFER' | 'INSTALLMENT_DEBT'>('CASH');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [paidAmount, setPaidAmount] = useState('0');
  const [draftItems, setDraftItems] = useState<Array<{ product_id: number; quantity: number; imei_id?: number }>>([]);
  const [selProductId, setSelProductId] = useState('');
  const [selQty, setSelQty] = useState('1');
  const [selImeiId, setSelImeiId] = useState('');

  // Debt payment modal state
  const [paySaleId, setPaySaleId] = useState<number | null>(null);
  const [payAmt, setPayAmt] = useState('');
  const [payMethod, setPayMethod] = useState<'CASH' | 'TRANSFER'>('CASH');
  const [payNote, setPayNote] = useState('');

  const selectedProduct = products.find((p) => p.id === Number(selProductId));
  const availableProductImeis = imeis.filter(
    (im) => im.product_id === Number(selProductId) && im.status === 'IN_STOCK'
  );

  const addDraftLine = () => {
    if (!selectedProduct) return;
    const qty = selectedProduct.product_type === 'PHONE' && selImeiId ? 1 : Math.max(1, Number(selQty));
    setDraftItems((prev) => [
      ...prev,
      {
        product_id: selectedProduct.id,
        quantity: qty,
        imei_id: selImeiId ? Number(selImeiId) : undefined,
      },
    ]);
    setSelImeiId('');
    setSelQty('1');
  };

  const draftGross = draftItems.reduce((sum, line) => {
    const p = products.find((x) => x.id === line.product_id);
    return sum + (p ? p.price * line.quantity : 0);
  }, 0);

  const handleCreateSale = async (e: FormEvent) => {
    e.preventDefault();
    if (draftItems.length === 0) {
      onNotify('أضف صنفاً واحداً على الأقل للفاتورة.', true);
      return;
    }
    try {
      const res = await apiRequest<{ invoice_number: string }>('/api/admin/sales', {
        method: 'POST',
        body: {
          customer_name: customerName,
          customer_phone: customerPhone,
          payment_type: paymentType,
          discount_amount: Number(discountAmount || 0),
          paid_amount: Number(paidAmount || 0),
          items: draftItems,
        },
      });
      setCustomerName('');
      setCustomerPhone('');
      setDraftItems([]);
      setDiscountAmount('0');
      setPaidAmount('0');
      onNotify(`تم إصدار الفاتورة رقم ${res.invoice_number}`);
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر تسجيل الفاتورة.', true);
    }
  };

  const handleRecordPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!paySaleId) return;
    try {
      await apiRequest(`/api/admin/sales/${paySaleId}/payments`, {
        method: 'POST',
        body: { amount: Number(payAmt), payment_method: payMethod, note: payNote },
      });
      setPaySaleId(null);
      setPayAmt('');
      setPayNote('');
      onNotify('تم تسجيل الدفعة وتحديث المتبقي بنجاح.');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر تسجيل الدفعة.', true);
    }
  };

  return (
    <div className="space-y-8">
      {canCreateSale && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-center gap-2">
            <Receipt className="w-5 h-5 text-[#C59B27]" />
            <h3 className="text-base font-bold text-[#0B192C]">نقطة البيع وإصدار الفواتير</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end bg-slate-50 p-4 rounded-lg border border-slate-200">
            <div className="sm:col-span-5">
              <label className="block text-xs font-medium text-slate-700 mb-1">اختر المنتج</label>
              <select
                value={selProductId}
                onChange={(e) => {
                  setSelProductId(e.target.value);
                  setSelImeiId('');
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="">اختر منتجاً من المخزون</option>
                {products
                  .filter((p) => p.stock_qty > 0)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {p.price.toFixed(2)} (المتاح: {p.stock_qty})
                    </option>
                  ))}
              </select>
            </div>

            {selectedProduct?.product_type === 'PHONE' && availableProductImeis.length > 0 ? (
              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-slate-700 mb-1">تحديد IMEI</label>
                <select
                  value={selImeiId}
                  onChange={(e) => setSelImeiId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono bg-white"
                >
                  <option value="">اختياري — حدد IMEI</option>
                  {availableProductImeis.map((im) => (
                    <option key={im.id} value={im.id}>
                      {im.imei_1} {im.storage ? `(${im.storage})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-slate-700 mb-1">الكمية</label>
                <input
                  type="number"
                  min={1}
                  max={selectedProduct?.stock_qty || 1}
                  value={selQty}
                  onChange={(e) => setSelQty(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono bg-white"
                />
              </div>
            )}

            <div className="sm:col-span-3">
              <button
                type="button"
                onClick={addDraftLine}
                className="w-full py-2 px-4 rounded-lg bg-[#0B192C] text-white text-sm font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة للفاتورة</span>
              </button>
            </div>
          </div>

          {draftItems.length > 0 && (
            <div className="border border-slate-200 rounded-lg divide-y divide-slate-200 text-sm">
              {draftItems.map((line, idx) => {
                const prod = products.find((p) => p.id === line.product_id);
                const im = imeis.find((i) => i.id === line.imei_id);
                return (
                  <div key={idx} className="px-4 py-2.5 flex items-center justify-between">
                    <div>
                      <span className="font-semibold text-[#0B192C]">{prod?.name}</span>
                      <span className="text-xs text-slate-500 mr-2">× {line.quantity}</span>
                      {im && <span className="text-xs font-mono text-slate-600 mr-2">IMEI: {im.imei_1}</span>}
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="font-mono tabular-nums">
                        {((prod?.price || 0) * line.quantity).toFixed(2)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setDraftItems((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-xs text-rose-600 cursor-pointer"
                      >
                        حذف
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <form onSubmit={handleCreateSale} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">اسم العميل</label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">جوال العميل</label>
              <input
                type="tel"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">نوع الدفع</label>
              <select
                value={paymentType}
                onChange={(e) => setPaymentType(e.target.value as 'CASH' | 'TRANSFER' | 'INSTALLMENT_DEBT')}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="CASH">نقدي كامل</option>
                <option value="TRANSFER">تحويل بنكي كامل</option>
                <option value="INSTALLMENT_DEBT">دين / أقساط</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {paymentType === 'INSTALLMENT_DEBT' ? 'الدفعة المقدمة' : 'الخصم'}
              </label>
              <input
                type="number"
                step="0.01"
                min={0}
                value={paymentType === 'INSTALLMENT_DEBT' ? paidAmount : discountAmount}
                onChange={(e) =>
                  paymentType === 'INSTALLMENT_DEBT' ? setPaidAmount(e.target.value) : setDiscountAmount(e.target.value)
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
              />
            </div>
            <button
              type="submit"
              className="py-2.5 px-4 rounded-lg bg-[#C59B27] text-[#0B192C] font-bold text-sm hover:bg-[#D8B44B] cursor-pointer"
            >
              إصدار الفاتورة ({Math.max(0, draftGross - Number(discountAmount || 0)).toFixed(2)})
            </button>
          </form>
        </div>
      )}

      {/* Sales & Debts Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-base font-bold text-[#0B192C]">سجل الفواتير والديون والأقساط</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-medium">الفاتورة</th>
                <th className="px-4 py-3 font-medium">العميل</th>
                <th className="px-4 py-3 font-medium">الإجمالي</th>
                <th className="px-4 py-3 font-medium">المدفوع</th>
                <th className="px-4 py-3 font-medium">المتبقي</th>
                <th className="px-4 py-3 font-medium">الربح</th>
                <th className="px-4 py-3 font-medium">الحالة</th>
                <th className="px-4 py-3 font-medium">إجراء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {sales.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    لا توجد فواتير مبيعات مسجلة حتى الآن.
                  </td>
                </tr>
              ) : (
                sales.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3 font-mono text-xs font-bold text-[#0B192C]">{s.invoice_number}</td>
                    <td className="px-4 py-3 text-xs">
                      <span className="font-semibold text-[#0B192C] block">{s.customer_name}</span>
                      <span className="font-mono text-slate-500">{s.customer_phone}</span>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums">{s.total_amount.toFixed(2)}</td>
                    <td className="px-4 py-3 font-mono tabular-nums text-emerald-700">{s.paid_amount.toFixed(2)}</td>
                    <td className="px-4 py-3 font-mono tabular-nums text-rose-700 font-bold">
                      {s.remaining_amount.toFixed(2)}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums">{s.profit_amount.toFixed(2)}</td>
                    <td className="px-4 py-3 text-xs font-semibold">
                      {s.status === 'PAID' ? 'مسددة' : s.status === 'PARTIAL' ? 'سداد جزئي' : 'آجل'}
                    </td>
                    <td className="px-4 py-3">
                      {canManageDebts && s.remaining_amount > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setPaySaleId(s.id);
                            setPayAmt(String(s.remaining_amount));
                          }}
                          className="text-xs font-semibold text-[#0B192C] hover:underline cursor-pointer"
                        >
                          تسجيل دفعة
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

      {paySaleId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B192C]/60">
          <div className="bg-white rounded-xl max-w-md w-full p-6 border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-base font-bold text-[#0B192C]">تسجيل دفعة قسط / دين</h4>
              <button type="button" onClick={() => setPaySaleId(null)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleRecordPayment} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">المبلغ المدفوع</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={payAmt}
                  onChange={(e) => setPayAmt(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">الوسيلة</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as 'CASH' | 'TRANSFER')}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                >
                  <option value="CASH">نقدي</option>
                  <option value="TRANSFER">تحويل بنكي</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ملاحظة</label>
                <input
                  type="text"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-[#0B192C] text-white text-sm font-semibold cursor-pointer"
              >
                حفظ الدفعة
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function RepairsTab({
  repairs,
  technicians,
  products,
  onRefresh,
  onNotify,
}: {
  repairs: RepairTicket[];
  technicians: Array<{ id: number; full_name: string; role: string }>;
  products: Product[];
  onRefresh: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}) {
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deviceBrand, setDeviceBrand] = useState('');
  const [deviceModel, setDeviceModel] = useState('');
  const [deviceImei, setDeviceImei] = useState('');
  const [intakeCondition, setIntakeCondition] = useState('');
  const [problemDescription, setProblemDescription] = useState('');
  const [technicianId, setTechnicianId] = useState('');
  const [laborCost, setLaborCost] = useState('0');

  // Add part modal
  const [partTicketId, setPartTicketId] = useState<number | null>(null);
  const [partProductId, setPartProductId] = useState('');
  const [partName, setPartName] = useState('');
  const [partQty, setPartQty] = useState('1');
  const [partCost, setPartCost] = useState('0');

  const handleIntake = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ ticket_number: string }>('/api/admin/repairs', {
        method: 'POST',
        body: {
          customer_name: customerName,
          customer_phone: customerPhone,
          device_brand: deviceBrand,
          device_model: deviceModel,
          device_imei: deviceImei,
          intake_condition: intakeCondition,
          problem_description: problemDescription,
          technician_id: technicianId ? Number(technicianId) : null,
          labor_cost: Number(laborCost || 0),
        },
      });
      setCustomerName('');
      setCustomerPhone('');
      setDeviceBrand('');
      setDeviceModel('');
      setDeviceImei('');
      setIntakeCondition('');
      setProblemDescription('');
      setLaborCost('0');
      onNotify(`تم فتح تذكرة الصيانة ${res.ticket_number}`);
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر تسجيل الجهاز.', true);
    }
  };

  const handleUpdateTicket = async (id: number, patch: Record<string, unknown>) => {
    try {
      await apiRequest(`/api/admin/repairs/${id}`, { method: 'PATCH', body: patch });
      onNotify('تم تحديث تذكرة الصيانة.');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر التحديث.', true);
    }
  };

  const handleAddPart = async (e: FormEvent) => {
    e.preventDefault();
    if (!partTicketId) return;
    try {
      await apiRequest(`/api/admin/repairs/${partTicketId}/parts`, {
        method: 'POST',
        body: {
          product_id: partProductId ? Number(partProductId) : null,
          part_name: partName,
          quantity: Number(partQty || 1),
          unit_cost: Number(partCost || 0),
        },
      });
      setPartTicketId(null);
      setPartProductId('');
      setPartName('');
      setPartCost('0');
      onNotify('تمت إضافة قطعة الغيار وتحديث التكلفة.');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر إضافة قطعة الغيار.', true);
    }
  };

  return (
    <div className="space-y-8">
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Wrench className="w-5 h-5 text-[#C59B27]" />
          <h3 className="text-base font-bold text-[#0B192C]">استقبال جهاز صيانة في المحل</h3>
        </div>

        <form onSubmit={handleIntake} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            type="text"
            required
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="اسم العميل"
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
          <input
            type="tel"
            required
            value={customerPhone}
            onChange={(e) => setCustomerPhone(e.target.value)}
            placeholder="رقم الجوال"
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
          />
          <input
            type="text"
            required
            value={deviceBrand}
            onChange={(e) => setDeviceBrand(e.target.value)}
            placeholder="الشركة (Apple, Samsung...)"
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
          <input
            type="text"
            required
            value={deviceModel}
            onChange={(e) => setDeviceModel(e.target.value)}
            placeholder="الطراز"
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
          <input
            type="text"
            maxLength={15}
            value={deviceImei}
            onChange={(e) => setDeviceImei(e.target.value)}
            placeholder="IMEI (اختياري)"
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
          />
          <input
            type="text"
            value={intakeCondition}
            onChange={(e) => setIntakeCondition(e.target.value)}
            placeholder="حالة الجهاز عند الاستلام"
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
          <select
            value={technicianId}
            onChange={(e) => setTechnicianId(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="">تعيين الفني المسؤول...</option>
            {technicians.map((t) => (
              <option key={t.id} value={t.id}>
                {t.full_name}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={0}
            step="0.01"
            value={laborCost}
            onChange={(e) => setLaborCost(e.target.value)}
            placeholder="أجرة الصيانة الأولية"
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
          />
          <input
            type="text"
            required
            value={problemDescription}
            onChange={(e) => setProblemDescription(e.target.value)}
            placeholder="وصف العطل بالتفصيل"
            className="sm:col-span-2 lg:col-span-3 px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
          <button
            type="submit"
            className="py-2 px-4 rounded-lg bg-[#0B192C] text-white text-sm font-semibold cursor-pointer"
          >
            تسجيل الاستلام
          </button>
        </form>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-base font-bold text-[#0B192C]">تذاكر الصيانة الجارية والمنتهية</h3>
        </div>
        <div className="divide-y divide-slate-200">
          {repairs.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">لا توجد تذاكر صيانة مسجلة حالياً.</p>
          ) : (
            repairs.map((r) => (
              <div key={r.id} className="p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="font-mono font-bold text-[#0B192C]">{r.ticket_number}</p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {r.customer_name} · <span className="font-mono">{r.customer_phone}</span> · {r.device_brand}{' '}
                      {r.device_model}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={r.technician_id || ''}
                      onChange={(e) =>
                        handleUpdateTicket(r.id, { technician_id: e.target.value ? Number(e.target.value) : null })
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                    >
                      <option value="">بدون فني</option>
                      {technicians.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.full_name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={r.status}
                      onChange={(e) => handleUpdateTicket(r.id, { status: e.target.value })}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold bg-white"
                    >
                      {Object.entries(REPAIR_STATUS_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <p className="text-xs text-slate-700">
                  <span className="font-semibold">العطل:</span> {r.problem_description}
                  {r.intake_condition ? ` · حالة الاستلام: ${r.intake_condition}` : ''}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-2 border-t border-slate-100">
                  <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums text-slate-700">
                    <span>القطع: {r.parts_cost.toFixed(2)}</span>
                    <span>الأجرة: {r.labor_cost.toFixed(2)}</span>
                    <span className="font-bold text-[#0B192C]">الإجمالي: {r.total_cost.toFixed(2)}</span>
                    <span className="text-emerald-700">المدفوع: {r.paid_amount.toFixed(2)}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setPartTicketId(r.id)}
                      className="text-xs font-semibold text-[#0B192C] hover:underline cursor-pointer"
                    >
                      + إضافة قطعة غيار
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUpdateTicket(r.id, { paid_amount: r.total_cost, status: 'DELIVERED' })}
                      className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
                    >
                      تسليم وتحصيل كامل
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {partTicketId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B192C]/60">
          <div className="bg-white rounded-xl max-w-md w-full p-6 border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-base font-bold text-[#0B192C]">إضافة قطعة غيار للتذكرة</h4>
              <button type="button" onClick={() => setPartTicketId(null)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddPart} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">صرف من المخزون (اختياري)</label>
                <select
                  value={partProductId}
                  onChange={(e) => {
                    setPartProductId(e.target.value);
                    const p = products.find((x) => x.id === Number(e.target.value));
                    if (p) {
                      setPartName(p.name);
                      setPartCost(String(p.price));
                    }
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                >
                  <option value="">قطعة خارجية غير مسجلة بالمخزون</option>
                  {products
                    .filter((p) => p.stock_qty > 0)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.price.toFixed(2)})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">اسم قطعة الغيار</label>
                <input
                  type="text"
                  required
                  value={partName}
                  onChange={(e) => setPartName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">الكمية</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={partQty}
                    onChange={(e) => setPartQty(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">سعر الوحدة</label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    required
                    value={partCost}
                    onChange={(e) => setPartCost(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-[#0B192C] text-white text-sm font-semibold cursor-pointer"
              >
                إضافة القطعة
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
