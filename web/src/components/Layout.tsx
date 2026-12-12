import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  Bell,
  ChevronLeft,
  ChevronRight,
  FileBarChart2,
  Gavel,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  ScrollText,
  Search,
  Settings,
  Users,
  Warehouse,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '../types/models';
import { roleLabel } from '../utils/format';
import { BrandEmblem } from './ui';

interface NavItem {
  to: string;
  label: string;
  section: 'OPERASIONAL' | 'MANAJEMEN' | 'PENGAWASAN';
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
  badgeKey?: 'pending';
}

const NAV_ITEMS: NavItem[] = [
  {
    to: '/dashboard',
    label: 'Dashboard',
    section: 'OPERASIONAL',
    icon: LayoutDashboard,
    roles: ['admin', 'pimpinan', 'petugas'],
  },
  {
    to: '/evidence',
    label: 'Barang Bukti',
    section: 'OPERASIONAL',
    icon: Package,
    roles: ['admin', 'pimpinan', 'petugas'],
    badgeKey: 'pending',
  },
  {
    to: '/transfers',
    label: 'Serah Terima',
    section: 'OPERASIONAL',
    icon: ArrowLeftRight,
    roles: ['admin', 'pimpinan', 'petugas'],
  },
  {
    to: '/cases',
    label: 'Referensi Perkara',
    section: 'MANAJEMEN',
    icon: Gavel,
    roles: ['admin', 'pimpinan', 'petugas'],
  },
  {
    to: '/locations',
    label: 'Lokasi Penyimpanan',
    section: 'MANAJEMEN',
    icon: Warehouse,
    roles: ['admin', 'pimpinan', 'petugas'],
  },
  {
    to: '/reports',
    label: 'Laporan & Ekspor',
    section: 'PENGAWASAN',
    icon: FileBarChart2,
    roles: ['admin', 'pimpinan', 'petugas'],
  },
  {
    to: '/audit',
    label: 'Log Audit',
    section: 'PENGAWASAN',
    icon: ScrollText,
    roles: ['admin', 'pimpinan'],
  },
  {
    to: '/users',
    label: 'Pengguna & Peran',
    section: 'PENGAWASAN',
    icon: Users,
    roles: ['admin'],
  },
  {
    to: '/settings',
    label: 'Pengaturan',
    section: 'PENGAWASAN',
    icon: Settings,
    roles: ['admin', 'pimpinan', 'petugas'],
  },
];

const SECTIONS: Array<{ key: NavItem['section']; label: string }> = [
  { key: 'OPERASIONAL', label: 'Operasional' },
  { key: 'MANAJEMEN', label: 'Data Referensi' },
  { key: 'PENGAWASAN', label: 'Pengawasan & Sistem' },
];

export function Layout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');
  const [pendingCount, setPendingCount] = useState<number>(0);

  const role: UserRole = user?.role ?? 'petugas';
  const visibleItems = NAV_ITEMS.filter((i) => i.roles.includes(role));
  const currentItem = visibleItems.find((i) => location.pathname.startsWith(i.to));
  const currentTitle = currentItem?.label ?? 'SI-BARBU';

  useEffect(() => {
    if (role !== 'admin' && role !== 'pimpinan') return;
    api
      .listVerifications({ page: 1, limit: 1 })
      .then((res) => setPendingCount(res.meta?.total ?? res.data.length))
      .catch(() => {});
  }, [role, location.pathname]);

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickQuery.trim();
    if (!q) return;
    navigate(`/evidence?search=${encodeURIComponent(q)}`);
    setQuickQuery('');
  };

  const initials = (user?.full_name ?? 'U')
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  const SidebarBody = ({ compact, onNavigate }: { compact: boolean; onNavigate?: () => void }) => (
    <div className="flex h-full flex-col bg-white border-r border-slate-200/90">
      {/* Brand Header */}
      <div className="flex h-16 items-center justify-between border-b border-slate-200/80 px-4">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <BrandEmblem className="h-8 w-8 shrink-0" />
          {!compact && (
            <div className="min-w-0">
              <p className="font-display text-sm font-extrabold tracking-tight text-navy leading-none">
                SI-BARBU
              </p>
              <p className="text-[10px] font-medium text-ink-muted mt-0.5 truncate">
                Manajemen Barang Bukti
              </p>
            </div>
          )}
        </div>
        {!onNavigate && (
          <button
            type="button"
            title={compact ? 'Perluas Sidebar' : 'Perkecil Sidebar'}
            onClick={() => setCollapsed((c) => !c)}
            className="rounded-md p-1.5 text-ink-muted transition hover:bg-slate-100 hover:text-ink-primary"
          >
            {compact ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
        {onNavigate && (
          <button
            type="button"
            onClick={onNavigate}
            className="rounded-md p-1.5 text-ink-muted hover:bg-slate-100 hover:text-ink-primary"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Grouped Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {SECTIONS.map((sec) => {
          const items = visibleItems.filter((i) => i.section === sec.key);
          if (items.length === 0) return null;
          return (
            <div key={sec.key}>
              {!compact && (
                <p className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                  {sec.label}
                </p>
              )}
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  const showBadge = item.badgeKey === 'pending' && pendingCount > 0;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={onNavigate}
                      title={compact ? item.label : undefined}
                      className={({ isActive }) =>
                        `group relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] transition-colors ${
                          compact ? 'justify-center' : ''
                        } ${
                          isActive
                            ? 'bg-[#EEF3FA] font-semibold text-navy'
                            : 'font-medium text-ink-secondary hover:bg-slate-100/80 hover:text-ink-primary'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && !compact && (
                            <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-navy" />
                          )}
                          <Icon
                            className={`h-4 w-4 shrink-0 ${
                              isActive
                                ? 'text-brand-blue'
                                : 'text-ink-muted group-hover:text-ink-primary'
                            }`}
                          />
                          {!compact && <span className="flex-1 truncate">{item.label}</span>}
                          {!compact && showBadge && (
                            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-100 px-1.5 font-mono text-[11px] font-semibold text-amber-800">
                              {pendingCount}
                            </span>
                          )}
                        </>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Bottom Profile Summary */}
      {user && (
        <div className="border-t border-slate-200/80 p-3">
          {compact ? (
            <button
              type="button"
              onClick={logout}
              title="Keluar"
              className="mx-auto flex h-9 w-9 items-center justify-center rounded-lg text-ink-secondary hover:bg-red-50 hover:text-status-danger"
            >
              <LogOut className="h-4 w-4" />
            </button>
          ) : (
            <div className="flex items-center gap-2.5 rounded-xl bg-slate-50/90 border border-slate-200/70 p-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-navy text-xs font-bold text-white">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-ink-primary">{user.full_name}</p>
                <p className="truncate text-[11px] text-ink-secondary">{roleLabel(user.role)}</p>
              </div>
              <button
                type="button"
                onClick={logout}
                title="Keluar dari SI-BARBU"
                className="rounded-lg p-1.5 text-ink-muted transition hover:bg-red-50 hover:text-status-danger"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-surface-bg">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 ${
          collapsed ? 'w-[72px]' : 'w-[252px]'
        }`}
      >
        <SidebarBody compact={collapsed} />
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0C1C32]/40 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-64 max-w-[82vw]">
            <SidebarBody compact={false} onNavigate={() => setMobileOpen(false)} />
          </div>
        </div>
      )}

      {/* Workspace Column */}
      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        {/* Topbar */}
        <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200/90 bg-white/95 backdrop-blur px-4 lg:px-7">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Buka menu navigasi"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-ink-primary hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-ink-muted">
                <span>SI-BARBU</span>
                <span>/</span>
                <span className="font-medium text-ink-secondary truncate">{currentTitle}</span>
              </div>
              <h1 className="font-display text-base font-bold text-ink-primary truncate leading-snug">
                {currentTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Quick Evidence Search */}
            <form onSubmit={handleQuickSearch} className="hidden md:block relative w-64 lg:w-72">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Cari kode BRB atau nama barang..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50/70 pl-9 pr-3 py-1.5 text-xs text-ink-primary placeholder:text-slate-400 transition focus:bg-white focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/15"
              />
            </form>

            {/* Pending Verification Quick Button */}
            {(role === 'admin' || role === 'pimpinan') && (
              <button
                type="button"
                onClick={() => navigate('/evidence?tab=queue')}
                title="Antrean Verifikasi"
                className="relative rounded-lg border border-slate-200 bg-white p-2 text-ink-secondary transition hover:border-slate-300 hover:text-ink-primary"
              >
                <Bell className="h-4 w-4" />
                {pendingCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-600 px-1 font-mono text-[10px] font-bold text-white">
                    {pendingCount}
                  </span>
                )}
              </button>
            )}
          </div>
        </header>

        {/* Main Content Canvas */}
        <main className="flex-1 overflow-y-auto px-4 py-6 lg:px-7">
          <div className="mx-auto max-w-[1380px]">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
