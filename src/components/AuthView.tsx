import { KeyRound, LogOut, ShieldCheck, UserPlus } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { apiRequest, setAuthSession } from '../lib/api';
import {
  ORDER_STATUS_LABELS,
  REPAIR_STATUS_LABELS,
  ROLE_LABELS,
  type AuthUser,
  type OrderRecord,
  type RepairTicket,
} from '../types';

interface AuthViewProps {
  setupRequired: boolean;
  user: AuthUser | null;
  onAuthenticated: (user: AuthUser, setupCompleted?: boolean) => void;
  onLogout: () => void;
  onOpenAdmin: () => void;
}

export function AuthView({
  setupRequired,
  user,
  onAuthenticated,
  onLogout,
  onOpenAdmin,
}: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [myOrders, setMyOrders] = useState<OrderRecord[]>([]);
  const [myRepairs, setMyRepairs] = useState<RepairTicket[]>([]);

  useEffect(() => {
    if (user && user.role === 'CUSTOMER') {
      apiRequest<{ orders: OrderRecord[]; repairs: RepairTicket[] }>('/api/customer/my-activity')
        .then((res) => {
          setMyOrders(res.orders);
          setMyRepairs(res.repairs);
        })
        .catch(() => {});
    }
  }, [user]);

  const handleSetupOwner = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; csrfToken: string; user: AuthUser }>(
        '/api/auth/setup-owner',
        {
          method: 'POST',
          body: { full_name: fullName, email, phone, password },
        }
      );
      setAuthSession(res.token, res.csrfToken);
      onAuthenticated(res.user, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إنشاء حساب المالك.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; csrfToken: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      setAuthSession(res.token, res.csrfToken);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تسجيل الدخول.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; csrfToken: string; user: AuthUser }>('/api/auth/register', {
        method: 'POST',
        body: { full_name: fullName, email, phone, password },
      });
      setAuthSession(res.token, res.csrfToken);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إنشاء الحساب.');
    } finally {
      setLoading(false);
    }
  };

  if (user) {
    const isStaff = ['OWNER', 'MANAGER', 'EMPLOYEE'].includes(user.role);
    return (
      <section className="max-w-[960px] mx-auto px-4 sm:px-6 py-12 space-y-8">
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500">{ROLE_LABELS[user.role]}</p>
            <h1 className="text-2xl font-bold text-[#0B192C] mt-1">{user.full_name}</h1>
            <p className="text-sm text-slate-600 font-mono mt-1">
              {user.email} · {user.phone}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {isStaff && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="px-4 py-2.5 rounded-lg bg-[#0B192C] text-white text-sm font-semibold cursor-pointer"
              >
                فتح لوحة الإدارة
              </button>
            )}
            <button
              type="button"
              onClick={onLogout}
              className="px-4 py-2.5 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium inline-flex items-center gap-2 hover:bg-slate-50 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>تسجيل الخروج</span>
            </button>
          </div>
        </div>

        {user.role === 'CUSTOMER' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h2 className="text-lg font-bold text-[#0B192C]">طلباتي السابقة</h2>
              {myOrders.length === 0 ? (
                <p className="text-sm text-slate-500">لا توجد طلبات شراء مسجلة لحسابك حتى الآن.</p>
              ) : (
                <div className="divide-y divide-slate-200">
                  {myOrders.map((o) => (
                    <div key={o.id} className="py-3 flex items-center justify-between text-sm">
                      <div>
                        <p className="font-mono font-semibold text-[#0B192C]">{o.order_number}</p>
                        <p className="text-xs text-slate-500">{ORDER_STATUS_LABELS[o.status]}</p>
                      </div>
                      <span className="font-mono tabular-nums font-semibold">{o.total_amount.toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h2 className="text-lg font-bold text-[#0B192C]">تذاكر الصيانة</h2>
              {myRepairs.length === 0 ? (
                <p className="text-sm text-slate-500">لا توجد أجهزة مسجلة في الصيانة لحسابك.</p>
              ) : (
                <div className="divide-y divide-slate-200">
                  {myRepairs.map((r) => (
                    <div key={r.id} className="py-3 flex items-center justify-between text-sm">
                      <div>
                        <p className="font-mono font-semibold text-[#0B192C]">{r.ticket_number}</p>
                        <p className="text-xs text-slate-500">
                          {r.device_brand} {r.device_model} · {REPAIR_STATUS_LABELS[r.status]}
                        </p>
                      </div>
                      <span className="font-mono tabular-nums font-semibold">{r.total_cost.toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    );
  }

  if (setupRequired) {
    return (
      <section className="max-w-[540px] mx-auto px-4 py-12">
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-[#A37D18] text-xs font-semibold">
              <ShieldCheck className="w-4 h-4" />
              <span>التهيئة الأولى للنظام التجاري</span>
            </div>
            <h1 className="text-2xl font-bold text-[#0B192C]">إعداد حساب المالك الأول</h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              قاعدة البيانات تبدأ فارغة بالكامل دون أي حسابات أو بيانات تجريبية. أنشئ حساب المالك الأول الآن لإدارة المتجر وإغلاق صفحة التهيئة تلقائياً.
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">{error}</div>
          )}

          <form onSubmit={handleSetupOwner} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">اسم المالك الكامل</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#0B192C]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">البريد الإلكتروني</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:border-[#0B192C]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">رقم الجوال</label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:border-[#0B192C]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                كلمة المرور (8 أحرف على الأقل)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#0B192C]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 rounded-lg bg-[#0B192C] text-white font-semibold text-sm hover:bg-[#132844] cursor-pointer disabled:opacity-60"
            >
              {loading ? 'جاري إنشاء الحساب...' : 'إنشاء حساب المالك والدخول للوحة التحكم'}
            </button>
          </form>
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-[480px] mx-auto px-4 py-12">
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <h1 className="text-xl font-bold text-[#0B192C]">
            {mode === 'login' ? 'تسجيل الدخول' : 'حساب عميل جديد'}
          </h1>
          <div className="inline-flex p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                mode === 'login' ? 'bg-white text-[#0B192C] shadow-sm' : 'text-slate-600'
              }`}
            >
              دخول
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                mode === 'register' ? 'bg-white text-[#0B192C] shadow-sm' : 'text-slate-600'
              }`}
            >
              عميل جديد
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">{error}</div>
        )}

        {mode === 'login' ? (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">البريد الإلكتروني</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:border-[#0B192C]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">كلمة المرور</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#0B192C]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 rounded-lg bg-[#0B192C] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#132844] cursor-pointer disabled:opacity-60"
            >
              <KeyRound className="w-4 h-4" />
              <span>{loading ? 'جاري التحقق...' : 'دخول آمن'}</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">الاسم الكامل</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#0B192C]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">البريد الإلكتروني</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:border-[#0B192C]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">رقم الجوال</label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:border-[#0B192C]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">كلمة المرور (8 أحرف فأكثر)</label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#0B192C]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 rounded-lg bg-[#0B192C] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#132844] cursor-pointer disabled:opacity-60"
            >
              <UserPlus className="w-4 h-4" />
              <span>{loading ? 'جاري التسجيل...' : 'إنشاء حساب عميل'}</span>
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
