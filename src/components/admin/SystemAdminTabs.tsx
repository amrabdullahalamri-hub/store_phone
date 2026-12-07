import { Settings, Shield, Users } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { apiRequest } from '../../lib/api';
import { PERMISSION_LABELS, ROLE_LABELS, type Permission, type StoreSettings, type UserRole } from '../../types';

export interface ReportsSummary {
  salesAgg: {
    invoice_count: number;
    total_sales: number;
    total_collected: number;
    total_debts: number;
    total_profit: number;
  };
  repairAgg: {
    ticket_count: number;
    active_repairs: number;
    repair_revenue: number;
    repair_collected: number;
  };
  orderAgg: {
    order_count: number;
    pending_orders: number;
    pending_transfers: number;
  };
  stockAgg: {
    product_count: number;
    total_units: number;
    low_stock_count: number;
  };
  lowStockProducts: Array<{ id: number; name: string; sku: string; stock_qty: number }>;
}

export function ReportsTab({ reports }: { reports: ReportsSummary | null }) {
  if (!reports) {
    return <p className="text-sm text-slate-500">جاري تحميل التقارير المالية...</p>;
  }

  const cards = [
    { label: 'إجمالي المبيعات', value: reports.salesAgg.total_sales.toFixed(2) },
    { label: 'صافي الربح المقدر', value: reports.salesAgg.total_profit.toFixed(2) },
    { label: 'الديون والأقساط المتبقية', value: reports.salesAgg.total_debts.toFixed(2) },
    { label: 'إيرادات الصيانة', value: reports.repairAgg.repair_revenue.toFixed(2) },
    { label: 'طلبات قيد التنفيذ', value: String(reports.orderAgg.pending_orders || 0) },
    { label: 'أجهزة قيد الصيانة', value: String(reports.repairAgg.active_repairs || 0) },
    { label: 'المنتجات النشطة', value: String(reports.stockAgg.product_count || 0) },
    { label: 'إجمالي الوحدات بالمخزون', value: String(reports.stockAgg.total_units || 0) },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => (
          <div key={c.label} className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
            <p className="text-xs text-slate-500">{c.label}</p>
            <p className="text-xl font-bold font-mono tabular-nums text-[#0B192C]">{c.value}</p>
          </div>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-bold text-[#0B192C]">تنبيهات المخزون المنخفض (2 أو أقل)</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5 font-medium">المنتج</th>
                <th className="px-4 py-2.5 font-medium">SKU</th>
                <th className="px-4 py-2.5 font-medium">الكمية المتبقية</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {reports.lowStockProducts.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-4 py-6 text-center text-slate-500 text-xs">
                    لا توجد منتجات منخفضة المخزون حالياً.
                  </td>
                </tr>
              ) : (
                reports.lowStockProducts.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-2.5 font-medium text-[#0B192C]">{p.name}</td>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-600">{p.sku}</td>
                    <td className="px-4 py-2.5 font-mono tabular-nums font-bold text-rose-700">{p.stock_qty}</td>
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

interface AdminUserRow {
  id: number;
  full_name: string;
  email: string;
  phone: string;
  role: UserRole;
  permissions_json: string;
  is_active: number;
  created_at: string;
}

export function UsersTab({
  users,
  allPermissions,
  onRefresh,
  onNotify,
}: {
  users: AdminUserRow[];
  allPermissions: Permission[];
  onRefresh: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'MANAGER' | 'EMPLOYEE'>('EMPLOYEE');
  const [selectedPerms, setSelectedPerms] = useState<Permission[]>(['manage_orders', 'manage_sales', 'manage_repairs']);

  const togglePerm = (perm: Permission) => {
    setSelectedPerms((prev) => (prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]));
  };

  const handleCreateStaff = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/users', {
        method: 'POST',
        body: { full_name: fullName, email, phone, password, role, permissions: selectedPerms },
      });
      setFullName('');
      setEmail('');
      setPhone('');
      setPassword('');
      onNotify('تم إنشاء حساب الموظف وتحديد صلاحياته بنجاح.');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر إنشاء الحساب.', true);
    }
  };

  const parseRowPerms = (raw: string): Permission[] => {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const toggleUserPerm = async (u: AdminUserRow, perm: Permission) => {
    const current = parseRowPerms(u.permissions_json);
    const next = current.includes(perm) ? current.filter((p) => p !== perm) : [...current, perm];
    try {
      await apiRequest(`/api/admin/users/${u.id}`, {
        method: 'PATCH',
        body: { role: u.role, is_active: Boolean(u.is_active), permissions: next },
      });
      onNotify('تم تحديث الصلاحيات.');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر التحديث.', true);
    }
  };

  const toggleUserActive = async (u: AdminUserRow) => {
    try {
      await apiRequest(`/api/admin/users/${u.id}`, {
        method: 'PATCH',
        body: {
          role: u.role,
          is_active: !u.is_active,
          permissions: parseRowPerms(u.permissions_json),
        },
      });
      onNotify('تم تحديث حالة الحساب.');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر التحديث.', true);
    }
  };

  const assignablePerms = allPermissions.filter((p) => p !== 'manage_users');

  return (
    <div className="space-y-8">
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex items-center gap-2">
          <Users className="w-5 h-5 text-[#C59B27]" />
          <h3 className="text-base font-bold text-[#0B192C]">إضافة مدير أو موظف وتخصيص صلاحياته</h3>
        </div>
        <form onSubmit={handleCreateStaff} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="الاسم الكامل"
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="البريد الإلكتروني"
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
            />
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="الجوال"
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
            />
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="كلمة المرور (8+)"
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as 'MANAGER' | 'EMPLOYEE')}
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
            >
              <option value="MANAGER">مدير (MANAGER)</option>
              <option value="EMPLOYEE">موظف (EMPLOYEE)</option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-2">
            {assignablePerms.map((perm) => (
              <label key={perm} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedPerms.includes(perm)}
                  onChange={() => togglePerm(perm)}
                />
                <span>{PERMISSION_LABELS[perm]}</span>
              </label>
            ))}
          </div>

          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-[#0B192C] text-white text-sm font-semibold cursor-pointer"
          >
            إنشاء الحساب
          </button>
        </form>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-base font-bold text-[#0B192C]">قائمة المستخدمين والصلاحيات</h3>
        </div>
        <div className="divide-y divide-slate-200">
          {users.map((u) => {
            const perms = parseRowPerms(u.permissions_json);
            return (
              <div key={u.id} className="p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="font-bold text-[#0B192C]">
                      {u.full_name} · <span className="text-xs text-[#A37D18]">{ROLE_LABELS[u.role]}</span>
                    </p>
                    <p className="text-xs text-slate-500 font-mono">
                      {u.email} · {u.phone}
                    </p>
                  </div>
                  {u.role !== 'OWNER' && (
                    <button
                      type="button"
                      onClick={() => toggleUserActive(u)}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                        u.is_active ? 'bg-slate-100 text-slate-700' : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {u.is_active ? 'الحساب مفعل (اضغط للتعطيل)' : 'الحساب معطل (اضغط للتفعيل)'}
                    </button>
                  )}
                </div>

                {(u.role === 'MANAGER' || u.role === 'EMPLOYEE') && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                    {assignablePerms.map((perm) => (
                      <label key={perm} className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={perms.includes(perm)}
                          onChange={() => toggleUserPerm(u, perm)}
                        />
                        <span>{PERMISSION_LABELS[perm]}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function SettingsTab({
  settings,
  onRefresh,
  onNotify,
}: {
  settings: StoreSettings;
  onRefresh: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}) {
  const [form, setForm] = useState<StoreSettings>(settings);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/settings', { method: 'PUT', body: form });
      onNotify('تم حفظ إعدادات المتجر وروابط التواصل.');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر حفظ الإعدادات.', true);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
      <div className="flex items-center gap-2">
        <Settings className="w-5 h-5 text-[#C59B27]" />
        <h3 className="text-base font-bold text-[#0B192C]">إعدادات المتجر والتواصل الاجتماعي والتحويل البنكي</h3>
      </div>

      <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">اسم المتجر</label>
          <input
            type="text"
            required
            value={form.store_name}
            onChange={(e) => setForm({ ...form, store_name: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">رقم الهاتف</label>
          <input
            type="text"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">رقم واتساب</label>
          <input
            type="text"
            value={form.whatsapp}
            onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">عنوان المحل</label>
          <input
            type="text"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">رابط Instagram</label>
          <input
            type="url"
            value={form.instagram_url}
            onChange={(e) => setForm({ ...form, instagram_url: e.target.value })}
            placeholder="https://instagram.com/..."
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">رابط Facebook</label>
          <input
            type="url"
            value={form.facebook_url}
            onChange={(e) => setForm({ ...form, facebook_url: e.target.value })}
            placeholder="https://facebook.com/..."
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">رابط TikTok</label>
          <input
            type="url"
            value={form.tiktok_url}
            onChange={(e) => setForm({ ...form, tiktok_url: e.target.value })}
            placeholder="https://tiktok.com/@..."
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">رابط X</label>
          <input
            type="url"
            value={form.x_url}
            onChange={(e) => setForm({ ...form, x_url: e.target.value })}
            placeholder="https://x.com/..."
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-slate-700 mb-1">
            بيانات الحساب البنكي للتحويلات (تظهر للعميل عند اختيار التحويل البنكي)
          </label>
          <textarea
            rows={3}
            value={form.bank_account_info}
            onChange={(e) => setForm({ ...form, bank_account_info: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
        </div>
        <div className="sm:col-span-2 flex justify-end">
          <button
            type="submit"
            className="px-6 py-2.5 rounded-lg bg-[#0B192C] text-white text-sm font-semibold cursor-pointer"
          >
            حفظ الإعدادات
          </button>
        </div>
      </form>
    </div>
  );
}

interface AuditRow {
  id: number;
  user_email: string;
  action: string;
  entity_type: string;
  entity_id: string;
  details_json: string;
  ip_address: string;
  created_at: string;
}

export function AuditTab({ logs }: { logs: AuditRow[] }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
        <Shield className="w-5 h-5 text-[#C59B27]" />
        <h3 className="text-base font-bold text-[#0B192C]">سجل التدقيق والأمان (Audit Logs)</h3>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs text-right">
          <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
            <tr>
              <th className="px-4 py-3 font-medium">الحدث</th>
              <th className="px-4 py-3 font-medium">المستخدم</th>
              <th className="px-4 py-3 font-medium">الكيان</th>
              <th className="px-4 py-3 font-medium">التفاصيل</th>
              <th className="px-4 py-3 font-medium">IP</th>
              <th className="px-4 py-3 font-medium">التوقيت</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {logs.map((log) => (
              <tr key={log.id}>
                <td className="px-4 py-2.5 font-mono font-semibold text-[#0B192C]">{log.action}</td>
                <td className="px-4 py-2.5 font-mono text-slate-600">{log.user_email || '—'}</td>
                <td className="px-4 py-2.5 font-mono text-slate-600">
                  {log.entity_type} {log.entity_id ? `#${log.entity_id}` : ''}
                </td>
                <td className="px-4 py-2.5 font-mono text-slate-500 max-w-xs truncate">{log.details_json}</td>
                <td className="px-4 py-2.5 font-mono text-slate-500">{log.ip_address}</td>
                <td className="px-4 py-2.5 font-mono text-slate-500">{log.created_at}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
