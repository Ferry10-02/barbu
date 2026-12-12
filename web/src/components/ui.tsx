import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, RefreshCw, X } from 'lucide-react';
import { statusLabel } from '../utils/format';

// ---------------------------------------------------------------------------
// Brand Mark SVG (Custom Institutional Monogram: Shield + Scales + Ledger)
// ---------------------------------------------------------------------------
export function BrandEmblem({ className = 'h-9 w-9', inverted = false }: { className?: string; inverted?: boolean }) {
  const stroke = inverted ? '#FFFFFF' : '#142D4E';
  const accent = inverted ? '#60A5FA' : '#245FC7';
  const bg = inverted ? 'rgba(255,255,255,0.08)' : '#F0F5FF';
  const border = inverted ? 'rgba(255,255,255,0.18)' : '#D5E3FA';

  return (
    <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      <rect x="1" y="1" width="38" height="38" rx="9" fill={bg} stroke={border} strokeWidth="1.2" />
      <path
        d="M20 8.5L29 12.2V19.6C29 25.4 25.1 29.8 20 31.8C14.9 29.8 11 25.4 11 19.6V12.2L20 8.5Z"
        stroke={stroke}
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path d="M20 13.5V25.5" stroke={accent} strokeWidth="1.6" strokeLinecap="round" />
      <path d="M15.2 17.5H24.8" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
      <path d="M16.5 22.5H23.5" stroke={accent} strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="20" cy="13.5" r="1.4" fill={accent} />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Toast System
// ---------------------------------------------------------------------------
interface ToastItem {
  id: number;
  message: string;
  type: 'success' | 'error';
}

const ToastContext = createContext<{
  showToast: (message: string, type?: 'success' | 'error') => void;
} | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-md">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-sm font-medium shadow-lg ${
              t.type === 'error'
                ? 'border-red-200 bg-white text-status-danger'
                : 'border-slate-200 bg-navy text-white'
            }`}
          >
            {t.type === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0 text-status-danger" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            )}
            <span className="flex-1 leading-snug">{t.message}</span>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              className="opacity-60 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast harus digunakan di dalam ToastProvider.');
  return ctx;
}

// ---------------------------------------------------------------------------
// Refined Status Badge (Minimalist dot indicator — enterprise SaaS style)
// ---------------------------------------------------------------------------
export function StatusBadge({ status }: { status: string }) {
  const { pill, dot } = (() => {
    switch (status) {
      case 'TERVERIFIKASI':
      case 'SELESAI':
      case 'AKTIF':
        return {
          pill: 'bg-emerald-50/80 text-emerald-800 border-emerald-200/80',
          dot: 'bg-emerald-600',
        };
      case 'MENUNGGU_VERIFIKASI':
      case 'MENUNGGU_KONFIRMASI':
      case 'DIAJUKAN':
      case 'DALAM_PERPINDAHAN':
      case 'PROSES_SIDANG':
        return {
          pill: 'bg-blue-50/80 text-blue-800 border-blue-200/80',
          dot: 'bg-brand-blue',
        };
      case 'PERLU_PERBAIKAN':
      case 'BUTUH_PERAWATAN':
        return {
          pill: 'bg-amber-50/90 text-amber-800 border-amber-200/80',
          dot: 'bg-amber-600',
        };
      case 'DITOLAK':
      case 'DIBATALKAN':
      case 'NONAKTIF':
      case 'RUSAK_BERAT':
        return {
          pill: 'bg-red-50/90 text-red-800 border-red-200/80',
          dot: 'bg-status-danger',
        };
      default:
        return {
          pill: 'bg-slate-100/90 text-slate-700 border-slate-200',
          dot: 'bg-slate-400',
        };
    }
  })();

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {statusLabel(status)}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Executive Stat Card (Clean metric typography + tabular-nums + top indicator)
// ---------------------------------------------------------------------------
export function StatCard({
  title,
  value,
  subtitle,
  icon,
  tone = 'navy',
  onClick,
}: {
  title: string;
  value: number | string;
  subtitle: string;
  icon: React.ReactNode;
  tone?: 'navy' | 'blue' | 'success' | 'warning';
  onClick?: () => void;
}) {
  const accentBar = {
    navy: 'bg-navy',
    blue: 'bg-brand-blue',
    success: 'bg-status-success',
    warning: 'bg-status-warning',
  }[tone];

  const iconCls = {
    navy: 'text-navy bg-slate-100/90',
    blue: 'text-brand-blue bg-blue-50/80',
    success: 'text-status-success bg-emerald-50/80',
    warning: 'text-status-warning bg-amber-50/80',
  }[tone];

  const Tag = onClick ? 'button' : 'div';

  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`card relative overflow-hidden p-5 text-left transition-all duration-150 ${
        onClick ? 'hover:border-slate-300 hover:shadow-md cursor-pointer' : ''
      }`}
    >
      <div className={`absolute inset-x-0 top-0 h-[2.5px] ${accentBar}`} />
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium text-ink-secondary">{title}</p>
        <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${iconCls}`}>
          {icon}
        </div>
      </div>
      <p className="mt-3 font-display text-[28px] font-bold leading-none text-ink-primary tabular-nums">
        {value}
      </p>
      <p className="mt-2 text-xs text-ink-muted truncate">{subtitle}</p>
    </Tag>
  );
}

// ---------------------------------------------------------------------------
// Modal (Centered Dialog)
// ---------------------------------------------------------------------------
export function Modal({
  open,
  title,
  subtitle,
  onClose,
  children,
  maxWidth = 'max-w-2xl',
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0C1C32]/45 backdrop-blur-[1px] p-4">
      <div
        className={`w-full ${maxWidth} max-h-[90vh] flex flex-col rounded-2xl bg-white shadow-2xl border border-slate-200/90`}
      >
        <div className="flex items-start justify-between border-b border-slate-200/80 px-6 py-4">
          <div>
            <h3 className="text-base font-bold text-ink-primary">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs text-ink-secondary">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Slide-Over Detail Drawer (Enterprise Detail Inspector)
// ---------------------------------------------------------------------------
export function DetailDrawer({
  open,
  title,
  subtitle,
  badge,
  onClose,
  children,
  footer,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-[#0C1C32]/40 backdrop-blur-[1px]">
      <div className="fixed inset-0" onClick={onClose} />
      <div className="relative z-10 flex h-full w-full max-w-2xl flex-col bg-white shadow-drawer border-l border-slate-200">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200/80 px-6 py-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="text-lg font-bold text-ink-primary truncate">{title}</h3>
              {badge}
            </div>
            {subtitle && (
              <p className="mt-1 font-mono text-xs text-ink-secondary">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel detail"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && (
          <div className="border-t border-slate-200/80 bg-slate-50/70 px-6 py-4">{footer}</div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Loading, Empty, Error States
// ---------------------------------------------------------------------------
export function LoadingSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="p-5 space-y-2.5 animate-pulse">
      <div className="h-8 rounded-md bg-slate-100 w-full" />
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-12 rounded-lg bg-slate-100/75" />
      ))}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  subtitle,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
      <div className="mb-3.5 flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-ink-secondary">
        {icon}
      </div>
      <h4 className="text-sm font-bold text-ink-primary">{title}</h4>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-ink-secondary">{subtitle}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-14 px-6 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-status-danger">
        <AlertCircle className="h-5 w-5" />
      </div>
      <h4 className="text-sm font-bold text-ink-primary">Gagal Memuat Data</h4>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-ink-secondary">{message}</p>
      <button type="button" onClick={onRetry} className="btn-primary mt-4 text-xs py-2">
        <RefreshCw className="h-3.5 w-3.5" />
        Coba Lagi
      </button>
    </div>
  );
}
