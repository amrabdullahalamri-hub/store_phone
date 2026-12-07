import { CheckCircle2, Search, Wrench } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { apiRequest } from '../lib/api';
import {
  ORDER_STATUS_LABELS,
  REPAIR_STATUS_LABELS,
  TRANSFER_STATUS_LABELS,
  type AuthUser,
  type OrderRecord,
  type RepairTicket,
} from '../types';

interface RepairAndTrackViewProps {
  initialMode: 'repair' | 'track';
  user: AuthUser | null;
}

export function RepairAndTrackView({ initialMode, user }: RepairAndTrackViewProps) {
  const [mode, setMode] = useState<'repair' | 'track'>(initialMode);

  // Repair request state
  const [customerName, setCustomerName] = useState(user?.full_name || '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone || '');
  const [deviceBrand, setDeviceBrand] = useState('');
  const [deviceModel, setDeviceModel] = useState('');
  const [deviceImei, setDeviceImei] = useState('');
  const [problemDescription, setProblemDescription] = useState('');
  const [repairLoading, setRepairLoading] = useState(false);
  const [repairError, setRepairError] = useState('');
  const [createdTicket, setCreatedTicket] = useState<string | null>(null);

  // Tracking state
  const [trackCode, setTrackCode] = useState('');
  const [trackPhone, setTrackPhone] = useState(user?.phone || '');
  const [trackLoading, setTrackLoading] = useState(false);
  const [trackError, setTrackError] = useState('');
  const [trackResult, setTrackResult] = useState<
    | { type: 'ORDER'; record: OrderRecord }
    | { type: 'REPAIR'; record: RepairTicket }
    | null
  >(null);

  const handleRepairSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setRepairError('');
    setRepairLoading(true);
    try {
      const res = await apiRequest<{ ticket_number: string }>('/api/public/repairs', {
        method: 'POST',
        body: {
          customer_name: customerName,
          customer_phone: customerPhone,
          device_brand: deviceBrand,
          device_model: deviceModel,
          device_imei: deviceImei,
          problem_description: problemDescription,
        },
      });
      setCreatedTicket(res.ticket_number);
      setDeviceBrand('');
      setDeviceModel('');
      setDeviceImei('');
      setProblemDescription('');
    } catch (err) {
      setRepairError(err instanceof Error ? err.message : 'تعذر تسجيل طلب الصيانة.');
    } finally {
      setRepairLoading(false);
    }
  };

  const handleTrackSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setTrackError('');
    setTrackResult(null);
    setTrackLoading(true);
    try {
      const params = new URLSearchParams({
        code: trackCode.trim().toUpperCase(),
        phone: trackPhone.trim(),
      });
      const res = await apiRequest<
        { type: 'ORDER'; record: OrderRecord } | { type: 'REPAIR'; record: RepairTicket }
      >(`/api/public/track?${params.toString()}`);
      setTrackResult(res);
    } catch (err) {
      setTrackError(err instanceof Error ? err.message : 'لم يتم العثور على بيانات مطابقة.');
    } finally {
      setTrackLoading(false);
    }
  };

  return (
    <section className="max-w-[1040px] mx-auto px-4 sm:px-6 py-12 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0B192C]">مركز الصيانة ومتابعة الطلبات</h1>
          <p className="text-sm text-slate-600 mt-1">
            قدّم طلب صيانة جديد أو تابع حالة طلب الشراء وتذاكر الصيانة برقم المرجع.
          </p>
        </div>

        <div className="inline-flex p-1 bg-slate-100 rounded-lg border border-slate-200 shrink-0">
          <button
            type="button"
            onClick={() => setMode('repair')}
            className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'repair' ? 'bg-[#0B192C] text-white' : 'text-slate-600 hover:text-[#0B192C]'
            }`}
          >
            تقديم طلب صيانة
          </button>
          <button
            type="button"
            onClick={() => setMode('track')}
            className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'track' ? 'bg-[#0B192C] text-white' : 'text-slate-600 hover:text-[#0B192C]'
            }`}
          >
            متابعة حالة الطلب
          </button>
        </div>
      </div>

      {mode === 'repair' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 rounded-xl overflow-hidden border border-slate-200 bg-white">
            <img
              src="/src/assets/images/al_badr_repair_lab_1796619474193.jpg"
              alt="مختبر الصيانة في متجر البدر للجوالات"
              referrerPolicy="no-referrer"
              className="w-full aspect-[4/3] object-cover"
            />
            <div className="p-6 space-y-3">
              <h2 className="text-lg font-bold text-[#0B192C]">تشخيص دقيق وإصلاح معتمد</h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                يتم فحص كل جهاز وتسجيل حالته بدقة عند الاستلام مع متابعة شفافة لتكلفة قطع الغيار وأجرة الصيانة قبل التسليم.
              </p>
              <div className="pt-2 border-t border-slate-100 text-xs text-slate-500 flex items-center gap-2">
                <span>فحص فوري</span>
                <span aria-hidden="true">·</span>
                <span>قطع أصلية</span>
                <span aria-hidden="true">·</span>
                <span>تتبع مباشر</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
            {createdTicket ? (
              <div className="space-y-4">
                <div className="flex items-center gap-3 text-emerald-700">
                  <CheckCircle2 className="w-6 h-6" />
                  <h3 className="text-lg font-bold">تم تسجيل طلب الصيانة بنجاح</h3>
                </div>
                <p className="text-sm text-slate-600">
                  يمكنك متابعة مراحل الصيانة عبر إدخال رقم التذكرة التالي ورقم جوالك:
                </p>
                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <span className="text-xs text-slate-500">رقم تذكرة الصيانة</span>
                  <span className="font-mono text-base font-bold text-[#0B192C] tabular-nums">{createdTicket}</span>
                </div>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setTrackCode(createdTicket);
                      setMode('track');
                      setCreatedTicket(null);
                    }}
                    className="px-4 py-2.5 rounded-lg bg-[#0B192C] text-white text-sm font-semibold cursor-pointer"
                  >
                    متابعة التذكرة الآن
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreatedTicket(null)}
                    className="px-4 py-2.5 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium cursor-pointer"
                  >
                    طلب صيانة آخر
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleRepairSubmit} className="space-y-4">
                <div className="flex items-center gap-2 mb-2">
                  <Wrench className="w-5 h-5 text-[#C59B27]" />
                  <h3 className="text-lg font-bold text-[#0B192C]">بيانات الجهاز والعطل</h3>
                </div>

                {repairError && (
                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">
                    {repairError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">اسم العميل</label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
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
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">الشركة المصنعة</label>
                    <input
                      type="text"
                      required
                      value={deviceBrand}
                      onChange={(e) => setDeviceBrand(e.target.value)}
                      placeholder="مثال: Apple أو Samsung"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#0B192C]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">طراز الجهاز</label>
                    <input
                      type="text"
                      required
                      value={deviceModel}
                      onChange={(e) => setDeviceModel(e.target.value)}
                      placeholder="مثال: iPhone 15 Pro"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#0B192C]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    رقم IMEI (اختياري - 15 رقماً)
                  </label>
                  <input
                    type="text"
                    value={deviceImei}
                    onChange={(e) => setDeviceImei(e.target.value)}
                    placeholder="35XXXXXXXXXXXXX"
                    maxLength={15}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:border-[#0B192C]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">وصف المشكلة</label>
                  <textarea
                    required
                    rows={4}
                    value={problemDescription}
                    onChange={(e) => setProblemDescription(e.target.value)}
                    placeholder="اشرح العطل بالتفصيل (شاشة، بطارية، شحن، صوت...)"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#0B192C]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={repairLoading}
                  className="w-full py-3 px-4 rounded-lg bg-[#0B192C] text-white font-semibold text-sm hover:bg-[#132844] transition-colors cursor-pointer disabled:opacity-60"
                >
                  {repairLoading ? 'جاري التسجيل...' : 'إرسال طلب الصيانة'}
                </button>
              </form>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          <form onSubmit={handleTrackSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
            <div className="sm:col-span-5">
              <label className="block text-xs font-medium text-slate-700 mb-1">رقم الطلب أو تذكرة الصيانة</label>
              <input
                type="text"
                required
                value={trackCode}
                onChange={(e) => setTrackCode(e.target.value)}
                placeholder="ORD-XXXXXX أو REP-XXXXXX"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:border-[#0B192C]"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-xs font-medium text-slate-700 mb-1">رقم الجوال المسجل</label>
              <input
                type="tel"
                required
                value={trackPhone}
                onChange={(e) => setTrackPhone(e.target.value)}
                placeholder="05XXXXXXXX"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:border-[#0B192C]"
              />
            </div>
            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={trackLoading}
                className="w-full py-2.5 px-4 rounded-lg bg-[#0B192C] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#132844] cursor-pointer"
              >
                <Search className="w-4 h-4" />
                <span>{trackLoading ? 'جاري البحث...' : 'بحث'}</span>
              </button>
            </div>
          </form>

          {trackError && (
            <div className="p-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">{trackError}</div>
          )}

          {trackResult && trackResult.type === 'ORDER' && (
            <div className="border-t border-slate-200 pt-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-500">طلب شراء رقم</p>
                  <p className="text-lg font-bold font-mono text-[#0B192C]">{trackResult.record.order_number}</p>
                </div>
                <div className="text-left">
                  <p className="text-xs text-slate-500">الحالة الحالية</p>
                  <p className="text-sm font-bold text-[#0B192C]">
                    {ORDER_STATUS_LABELS[trackResult.record.status]}
                  </p>
                </div>
              </div>
              <div className="text-xs text-slate-600 flex flex-wrap gap-3">
                <span>العميل: {trackResult.record.customer_name}</span>
                <span aria-hidden="true">·</span>
                <span>الدفع: {TRANSFER_STATUS_LABELS[trackResult.record.transfer_status]}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums font-semibold">
                  الإجمالي: {trackResult.record.total_amount.toFixed(2)}
                </span>
              </div>
              {trackResult.record.items && trackResult.record.items.length > 0 && (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-sm text-right">
                    <thead className="bg-slate-50 text-xs text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">المنتج</th>
                        <th className="px-4 py-2.5 font-medium">الكمية</th>
                        <th className="px-4 py-2.5 font-medium text-left">المجموع</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {trackResult.record.items.map((item, i) => (
                        <tr key={i}>
                          <td className="px-4 py-2.5">{item.product_name}</td>
                          <td className="px-4 py-2.5 font-mono tabular-nums">{item.quantity}</td>
                          <td className="px-4 py-2.5 font-mono tabular-nums text-left">{item.subtotal.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {trackResult && trackResult.type === 'REPAIR' && (
            <div className="border-t border-slate-200 pt-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-500">تذكرة صيانة رقم</p>
                  <p className="text-lg font-bold font-mono text-[#0B192C]">{trackResult.record.ticket_number}</p>
                </div>
                <div className="text-left">
                  <p className="text-xs text-slate-500">مرحلة الصيانة</p>
                  <p className="text-sm font-bold text-[#0B192C]">
                    {REPAIR_STATUS_LABELS[trackResult.record.status]}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-lg bg-slate-50 border border-slate-200 text-sm">
                <div>
                  <span className="text-xs text-slate-500 block">الجهاز</span>
                  <span className="font-semibold text-[#0B192C]">
                    {trackResult.record.device_brand} {trackResult.record.device_model}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">الفني المسؤول</span>
                  <span className="font-semibold text-[#0B192C]">
                    {trackResult.record.technician_name || 'قيد التعيين'}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">التكلفة الإجمالية</span>
                  <span className="font-mono tabular-nums font-bold text-[#0B192C]">
                    {trackResult.record.total_cost.toFixed(2)}
                  </span>
                </div>
              </div>
              <p className="text-sm text-slate-700">
                <span className="font-semibold">العطل المسجل: </span>
                {trackResult.record.problem_description}
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
