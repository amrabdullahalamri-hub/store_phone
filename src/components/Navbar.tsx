import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import type { AuthUser } from '../types';

export type AppView = 'home' | 'catalog' | 'repair' | 'track' | 'auth' | 'admin';

interface NavbarProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  cartCount: number;
  onOpenCart: () => void;
  user: AuthUser | null;
  setupRequired: boolean;
}

export function Navbar({
  currentView,
  onNavigate,
  cartCount,
  onOpenCart,
  user,
  setupRequired,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const isStaff = user && ['OWNER', 'MANAGER', 'EMPLOYEE'].includes(user.role);

  const handlePrimaryAction = () => {
    if (isStaff) {
      onNavigate('admin');
    } else {
      onNavigate('auth');
    }
    setMobileOpen(false);
  };

  const primaryLabel = setupRequired
    ? 'إعداد المالك'
    : isStaff
      ? 'لوحة الإدارة'
      : user
        ? 'حسابي'
        : 'دخول';

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => {
            onNavigate('home');
            setMobileOpen(false);
          }}
          className="text-lg sm:text-xl font-bold tracking-tight text-[#0B192C] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#C59B27]"
        >
          البدر للجوالات
        </button>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#0B192C] ${
              currentView === 'home'
                ? 'text-[#0B192C] font-semibold underline decoration-[#C59B27] decoration-2 underline-offset-8'
                : ''
            }`}
          >
            الرئيسية
          </button>
          <button
            type="button"
            onClick={() => onNavigate('catalog')}
            className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#0B192C] ${
              currentView === 'catalog'
                ? 'text-[#0B192C] font-semibold underline decoration-[#C59B27] decoration-2 underline-offset-8'
                : ''
            }`}
          >
            المنتجات
          </button>
          <button
            type="button"
            onClick={() => onNavigate('repair')}
            className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#0B192C] ${
              currentView === 'repair'
                ? 'text-[#0B192C] font-semibold underline decoration-[#C59B27] decoration-2 underline-offset-8'
                : ''
            }`}
          >
            الصيانة
          </button>
          <button
            type="button"
            onClick={() => onNavigate('track')}
            className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#0B192C] ${
              currentView === 'track'
                ? 'text-[#0B192C] font-semibold underline decoration-[#C59B27] decoration-2 underline-offset-8'
                : ''
            }`}
          >
            متابعة الطلب
          </button>
          <button
            type="button"
            onClick={onOpenCart}
            className="whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#0B192C] tabular-nums"
          >
            السلة ({cartCount})
          </button>
        </nav>

        {/* Zone 3: 1 primary action + mobile drawer trigger */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handlePrimaryAction}
            className="hidden md:inline-flex items-center justify-center px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg bg-[#0B192C] text-white hover:bg-[#132844] transition-colors whitespace-nowrap shrink-0 cursor-pointer border border-[#C59B27]/40"
          >
            {primaryLabel}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'إغلاق القائمة' : 'فتح القائمة'}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg border border-slate-200 text-[#0B192C] cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-2">
          <button
            type="button"
            onClick={() => {
              onNavigate('home');
              setMobileOpen(false);
            }}
            className="w-full text-right px-3 py-2.5 rounded-lg text-sm font-medium text-[#0B192C] hover:bg-slate-50"
          >
            الرئيسية
          </button>
          <button
            type="button"
            onClick={() => {
              onNavigate('catalog');
              setMobileOpen(false);
            }}
            className="w-full text-right px-3 py-2.5 rounded-lg text-sm font-medium text-[#0B192C] hover:bg-slate-50"
          >
            المنتجات
          </button>
          <button
            type="button"
            onClick={() => {
              onNavigate('repair');
              setMobileOpen(false);
            }}
            className="w-full text-right px-3 py-2.5 rounded-lg text-sm font-medium text-[#0B192C] hover:bg-slate-50"
          >
            الصيانة
          </button>
          <button
            type="button"
            onClick={() => {
              onNavigate('track');
              setMobileOpen(false);
            }}
            className="w-full text-right px-3 py-2.5 rounded-lg text-sm font-medium text-[#0B192C] hover:bg-slate-50"
          >
            متابعة الطلب
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onOpenCart();
            }}
            className="w-full text-right px-3 py-2.5 rounded-lg text-sm font-medium text-[#0B192C] hover:bg-slate-50 tabular-nums"
          >
            السلة ({cartCount})
          </button>
          <button
            type="button"
            onClick={handlePrimaryAction}
            className="w-full mt-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-[#0B192C] text-white"
          >
            {primaryLabel}
          </button>
        </div>
      )}
    </header>
  );
}
