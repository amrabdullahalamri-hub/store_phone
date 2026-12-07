import {
  BarChart3,
  Barcode,
  ClipboardList,
  LogOut,
  Package,
  Receipt,
  Settings,
  Shield,
  Store,
  Users,
  Wrench,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import {
  ROLE_LABELS,
  type AuthUser,
  type Brand,
  type Category,
  type ImeiRecord,
  type OrderRecord,
  type Permission,
  type Product,
  type RepairTicket,
  type SaleRecord,
  type StoreSettings,
} from '../types';
import { CatalogTab, ImeiTab } from './admin/CatalogAndImeiTabs';
import { OrdersTab, RepairsTab, SalesAndDebtsTab } from './admin/SalesAndRepairsTabs';
import { AuditTab, ReportsTab, SettingsTab, UsersTab, type ReportsSummary } from './admin/SystemAdminTabs';

type AdminTabId =
  | 'reports'
  | 'catalog'
  | 'imei'
  | 'orders'
  | 'sales'
  | 'repairs'
  | 'users'
  | 'settings'
  | 'audit';

interface AdminDashboardProps {
  user: AuthUser;
  storeInfo: StoreSettings;
  onRefreshStore: () => void;
  onExitToStore: () => void;
  onLogout: () => void;
}

export function AdminDashboard({
  user,
  storeInfo,
  onRefreshStore,
  onExitToStore,
  onLogout,
}: AdminDashboardProps) {
  const hasPerm = useCallback(
    (p: Permission) => user.role === 'OWNER' || user.permissions.includes(p),
    [user]
  );

  const navItems: Array<{ id: AdminTabId; label: string; icon: typeof BarChart3; visible: boolean }> = [
    { id: 'reports', label: 'التقارير والأرباح', icon: BarChart3, visible: hasPerm('view_reports') },
    { id: 'catalog', label: 'المنتجات والمخزون', icon: Package, visible: hasPerm('manage_catalog') },
    { id: 'imei', label: 'سجل IMEI', icon: Barcode, visible: hasPerm('manage_imei') },
    { id: 'orders', label: 'الطلبات والتحويلات', icon: ClipboardList, visible: hasPerm('manage_orders') },
    { id: 'sales', label: 'المبيعات والديون', icon: Receipt, visible: hasPerm('manage_sales') || hasPerm('manage_debts') },
    { id: 'repairs', label: 'نظام الصيانة', icon: Wrench, visible: hasPerm('manage_repairs') },
    { id: 'users', label: 'الموظفون والصلاحيات', icon: Users, visible: hasPerm('manage_users') },
    { id: 'settings', label: 'إعدادات المتجر', icon: Settings, visible: hasPerm('manage_settings') },
    { id: 'audit', label: 'سجل التدقيق', icon: Shield, visible: hasPerm('view_audit') },
  ];

  const visibleNav = navItems.filter((n) => n.visible);
  const [activeTab, setActiveTab] = useState<AdminTabId>(visibleNav[0]?.id || 'catalog');
  const [notice, setNotice] = useState<{ text: string; isError: boolean } | null>(null);

  // Domain state
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [movements, setMovements] = useState<
    Array<{
      id: number;
      product_name: string;
      movement_type: string;
      quantity: number;
      reference_type: string;
      note: string;
      actor_name: string | null;
      created_at: string;
    }>
  >([]);
  const [imeis, setImeis] = useState<ImeiRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [repairs, setRepairs] = useState<RepairTicket[]>([]);
  const [technicians, setTechnicians] = useState<Array<{ id: number; full_name: string; role: string }>>([]);
  const [reports, setReports] = useState<ReportsSummary | null>(null);
  const [usersList, setUsersList] = useState<
    Array<{
      id: number;
      full_name: string;
      email: string;
      phone: string;
      role: 'OWNER' | 'MANAGER' | 'EMPLOYEE' | 'CUSTOMER';
      permissions_json: string;
      is_active: number;
      created_at: string;
    }>
  >([]);
  const [allPerms, setAllPerms] = useState<Permission[]>([]);
  const [auditLogs, setAuditLogs] = useState<
    Array<{
      id: number;
      user_email: string;
      action: string;
      entity_type: string;
      entity_id: string;
      details_json: string;
      ip_address: string;
      created_at: string;
    }>
  >([]);

  const notify = useCallback((text: string, isError = false) => {
    setNotice({ text, isError });
    setTimeout(() => setNotice(null), 5000);
  }, []);

  const loadData = useCallback(async () => {
    try {
      const catData = await apiRequest<{
        categories: Category[];
        brands: Brand[];
        products: Product[];
        movements: typeof movements;
      }>('/api/admin/catalog');
      setCategories(catData.categories);
      setBrands(catData.brands);
      setProducts(catData.products);
      setMovements(catData.movements);

      if (hasPerm('manage_imei') || hasPerm('manage_sales')) {
        if (hasPerm('manage_imei')) {
          const imeiData = await apiRequest<{ imeis: ImeiRecord[] }>('/api/admin/imeis');
          setImeis(imeiData.imeis);
        }
      }
      if (hasPerm('manage_orders')) {
        const orderData = await apiRequest<{ orders: OrderRecord[] }>('/api/admin/orders');
        setOrders(orderData.orders);
      }
      if (hasPerm('manage_sales') || hasPerm('manage_debts')) {
        const saleData = await apiRequest<{ sales: SaleRecord[] }>('/api/admin/sales');
        setSales(saleData.sales);
      }
      if (hasPerm('manage_repairs')) {
        const repData = await apiRequest<{ repairs: RepairTicket[]; technicians: typeof technicians }>(
          '/api/admin/repairs'
        );
        setRepairs(repData.repairs);
        setTechnicians(repData.technicians);
      }
      if (hasPerm('view_reports')) {
        const repSummary = await apiRequest<ReportsSummary>('/api/admin/reports');
        setReports(repSummary);
      }
      if (hasPerm('manage_users')) {
        const uData = await apiRequest<{ users: typeof usersList; allPermissions: Permission[] }>('/api/admin/users');
        setUsersList(uData.users);
        setAllPerms(uData.allPermissions);
      }
      if (hasPerm('view_audit')) {
        const aData = await apiRequest<{ logs: typeof auditLogs }>('/api/admin/audit-logs');
        setAuditLogs(aData.logs);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذر تحميل البيانات.', true);
    }
  }, [hasPerm, notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeLabel = visibleNav.find((n) => n.id === activeTab)?.label || 'لوحة التحكم';

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="lg:w-64 bg-[#0B192C] text-white shrink-0 flex flex-col border-l border-slate-800">
        <div className="px-5 py-5 border-b border-white/10">
          <p className="text-base font-bold text-white">لوحة إدارة البدر</p>
          <p className="text-xs text-[#D8B44B] mt-1">
            {user.full_name} · {ROLE_LABELS[user.role]}
          </p>
        </div>

        <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible flex-1">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#C59B27] text-[#0B192C] font-bold'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 flex lg:flex-col gap-2">
          <button
            type="button"
            onClick={onExitToStore}
            className="flex-1 flex items-center justify-center lg:justify-start gap-2 px-3.5 py-2 rounded-lg text-xs font-medium text-slate-200 hover:bg-white/10 cursor-pointer"
          >
            <Store className="w-4 h-4" />
            <span>العودة للمتجر</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="flex-1 flex items-center justify-center lg:justify-start gap-2 px-3.5 py-2 rounded-lg text-xs font-medium text-rose-300 hover:bg-rose-500/10 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>تسجيل الخروج</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4">
          <div className="text-sm text-slate-500 flex items-center gap-2">
            <span>الإدارة</span>
            <span aria-hidden="true">/</span>
            <span className="font-bold text-[#0B192C]">{activeLabel}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              loadData();
              onRefreshStore();
            }}
            className="px-3.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-[#0B192C] hover:bg-slate-50 cursor-pointer"
          >
            تحديث البيانات
          </button>
        </header>

        <main className="p-4 sm:p-6 lg:p-8 max-w-[1200px] w-full mx-auto space-y-6">
          {notice && (
            <div
              className={`p-3.5 rounded-lg border text-sm font-medium ${
                notice.isError
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              {notice.text}
            </div>
          )}

          {activeTab === 'reports' && <ReportsTab reports={reports} />}
          {activeTab === 'catalog' && (
            <CatalogTab
              categories={categories}
              brands={brands}
              products={products}
              movements={movements}
              onRefresh={() => {
                loadData();
                onRefreshStore();
              }}
              onNotify={notify}
            />
          )}
          {activeTab === 'imei' && (
            <ImeiTab
              products={products}
              imeis={imeis}
              onRefresh={() => {
                loadData();
                onRefreshStore();
              }}
              onNotify={notify}
            />
          )}
          {activeTab === 'orders' && (
            <OrdersTab
              orders={orders}
              onRefresh={() => {
                loadData();
                onRefreshStore();
              }}
              onNotify={notify}
            />
          )}
          {activeTab === 'sales' && (
            <SalesAndDebtsTab
              products={products}
              imeis={imeis}
              sales={sales}
              canCreateSale={hasPerm('manage_sales')}
              canManageDebts={hasPerm('manage_debts')}
              onRefresh={() => {
                loadData();
                onRefreshStore();
              }}
              onNotify={notify}
            />
          )}
          {activeTab === 'repairs' && (
            <RepairsTab
              repairs={repairs}
              technicians={technicians}
              products={products}
              onRefresh={() => {
                loadData();
                onRefreshStore();
              }}
              onNotify={notify}
            />
          )}
          {activeTab === 'users' && (
            <UsersTab users={usersList} allPermissions={allPerms} onRefresh={loadData} onNotify={notify} />
          )}
          {activeTab === 'settings' && (
            <SettingsTab
              settings={storeInfo}
              onRefresh={() => {
                loadData();
                onRefreshStore();
              }}
              onNotify={notify}
            />
          )}
          {activeTab === 'audit' && <AuditTab logs={auditLogs} />}
        </main>
      </div>
    </div>
  );
}
