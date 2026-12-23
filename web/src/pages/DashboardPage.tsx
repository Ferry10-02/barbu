import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Clock,
  Package,
  RefreshCw,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, ApiError } from '../api/client';
import { EmptyState, ErrorBanner, LoadingSkeleton, StatCard, StatusBadge } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { DashboardSummary } from '../types/models';
import { formatDateTimeId, statusLabel } from '../utils/format';

type Preset = 'ALL' | '30D' | '90D' | 'YEAR' | 'CUSTOM';

function getGreeting(): string {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      hour12: false,
    }).format(new Date()),
  );
  if (hour < 11) return 'Selamat pagi';
  if (hour < 15) return 'Selamat siang';
  if (hour < 18) return 'Selamat sore';
  return 'Selamat malam';
}

function getTodayLabelId(): string {
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
}

function daysAgoIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

export function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [preset, setPreset] = useState<Preset>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const applyPreset = (next: Preset) => {
    setPreset(next);
    const today = new Date().toISOString().slice(0, 10);
    if (next === 'ALL') {
      setDateFrom('');
      setDateTo('');
    } else if (next === '30D') {
      setDateFrom(daysAgoIso(30));
      setDateTo(today);
    } else if (next === '90D') {
      setDateFrom(daysAgoIso(90));
      setDateTo(today);
    } else if (next === 'YEAR') {
      setDateFrom(`${new Date().getFullYear()}-01-01`);
      setDateTo(today);
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getSummary({
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      });
      setSummary(res.data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal memuat statistik dashboard.');
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !summary) {
    return (
      <div className="card">
        <LoadingSkeleton rows={6} />
      </div>
    );
  }
  if (error) {
    return (
      <div className="card">
        <ErrorBanner message={error} onRetry={load} />
      </div>
    );
  }
  if (!summary) return null;

  const totalDenom = Math.max(1, summary.total_evidence);
  const verifiedPct = Math.round((summary.stored_verified / totalDenom) * 100);
  const pendingPct = Math.round((summary.pending_verification / totalDenom) * 100);

  return (
    <div className="space-y-6">
      {/* Executive Header Strip */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-ink-muted">{getTodayLabelId()}</p>
          <h2 className="mt-1 font-display text-2xl font-bold text-ink-primary">
            {getGreeting()}, {user?.full_name.split(',')[0] ?? 'Pengguna'}
          </h2>
          <p className="mt-0.5 text-sm text-ink-secondary">
            Ikhtisar pendataan, antrean verifikasi, dan mutasi barang bukti terkini.
          </p>
        </div>

        {/* Clean Segmented Period Control */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 shadow-[0_1px_2px_rgba(15,30,54,0.03)]">
            {(
              [
                ['ALL', 'Semua'],
                ['30D', '30 Hari'],
                ['90D', '90 Hari'],
                ['YEAR', 'Tahun Ini'],
                ['CUSTOM', 'Rentang'],
              ] as Array<[Preset, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => applyPreset(key)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  preset === key
                    ? 'bg-navy text-white shadow-sm'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={load}
            title="Muat ulang data"
            className="btn-secondary py-2 px-3 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Segarkan
          </button>
        </div>
      </div>

      {preset === 'CUSTOM' && (
        <div className="card px-4 py-3 flex flex-wrap items-center gap-3 text-xs">
          <Calendar className="h-4 w-4 text-ink-muted" />
          <span className="font-semibold text-ink-secondary">Periode Khusus:</span>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="input-field w-auto py-1.5 text-xs"
          />
          <span className="text-ink-muted">sampai</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="input-field w-auto py-1.5 text-xs"
          />
        </div>
      )}

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Barang Terdaftar"
          value={summary.total_evidence}
          subtitle="Seluruh arsip aktif sesuai kewenangan"
          icon={<Package className="h-4 w-4" />}
          tone="navy"
          onClick={() => navigate('/evidence')}
        />
        <StatCard
          title="Menunggu Verifikasi"
          value={summary.pending_verification}
          subtitle={`${pendingPct}% dari total perlu diperiksa`}
          icon={<Clock className="h-4 w-4" />}
          tone="warning"
          onClick={() =>
            navigate(
              user?.role === 'petugas'
                ? '/evidence?status=MENUNGGU_VERIFIKASI'
                : '/evidence?tab=queue',
            )
          }
        />
        <StatCard
          title="Tersimpan & Terverifikasi"
          value={summary.stored_verified}
          subtitle={`${verifiedPct}% telah tervalidasi resmi`}
          icon={<CheckCircle2 className="h-4 w-4" />}
          tone="success"
          onClick={() => navigate('/evidence?status=TERVERIFIKASI')}
        />
        <StatCard
          title="Dalam Perpindahan"
          value={summary.in_transfer}
          subtitle="Menunggu konfirmasi serah terima"
          icon={<ArrowLeftRight className="h-4 w-4" />}
          tone="blue"
          onClick={() => navigate('/transfers')}
        />
      </div>

      {/* Main Analytics Split */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Monthly Trend Bar Chart */}
        <div className="card p-6 lg:col-span-7">
          <div className="flex items-start justify-between mb-5">
            <div>
              <h3 className="text-sm font-bold text-ink-primary">Tren Pendaftaran Bulanan</h3>
              <p className="text-xs text-ink-secondary mt-0.5">
                Volume pencatatan barang bukti berdasarkan tanggal penerimaan
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/reports')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-blue hover:underline"
            >
              Lihat Laporan
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {summary.monthly_trend.length === 0 ? (
            <EmptyState
              icon={<Package className="h-5 w-5" />}
              title="Belum Ada Data Tren"
              subtitle="Grafik akan terisi otomatis setelah barang bukti dicatat ke sistem."
            />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.monthly_trend} barSize={28}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E8EDF4" />
                  <XAxis
                    dataKey="month"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                  />
                  <YAxis
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                  />
                  <Tooltip
                    cursor={{ fill: '#F1F5F9' }}
                    contentStyle={{
                      backgroundColor: '#0C1C32',
                      border: 'none',
                      borderRadius: '10px',
                      color: '#FFFFFF',
                      fontSize: '12px',
                      padding: '8px 12px',
                    }}
                    labelStyle={{ color: '#94A3B8', marginBottom: 4 }}
                  />
                  <Bar
                    dataKey="count"
                    name="Barang Bukti"
                    fill="#142D4E"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Category & Status Breakdown */}
        <div className="card p-6 lg:col-span-5 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-ink-primary">Komposisi Kategori</h3>
            <p className="text-xs text-ink-secondary mt-0.5 mb-5">
              Proporsi penyimpanan menurut klasifikasi barang
            </p>

            {summary.by_category.length === 0 ? (
              <EmptyState
                icon={<Package className="h-5 w-5" />}
                title="Belum Ada Data Kategori"
                subtitle="Kategori barang bukti akan ditampilkan di sini."
              />
            ) : (
              <div className="space-y-3.5">
                {summary.by_category.map((row) => {
                  const pct = Math.round((row.count / totalDenom) * 100);
                  return (
                    <div key={row.category}>
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-medium text-ink-primary">{row.category}</span>
                        <span className="font-mono text-ink-secondary tabular-nums">
                          {row.count} <span className="text-ink-muted">({pct}%)</span>
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-brand-blue transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Status Summary Chips */}
          {summary.by_status.length > 0 && (
            <div className="mt-6 border-t border-slate-200/80 pt-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted mb-2.5">
                Ringkasan Status
              </p>
              <div className="flex flex-wrap gap-2">
                {summary.by_status.map((st) => (
                  <div
                    key={st.status}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/80 bg-slate-50/70 px-2.5 py-1 text-xs"
                  >
                    <span className="text-ink-secondary">{statusLabel(st.status)}</span>
                    <span className="font-mono font-bold text-ink-primary tabular-nums">
                      {st.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Audit Activity Timeline */}
      <div className="card p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-bold text-ink-primary">Aktivitas Operasional Terbaru</h3>
            <p className="text-xs text-ink-secondary mt-0.5">
              Rekaman kronologis perubahan penting pada sistem
            </p>
          </div>
          {(user?.role === 'admin' || user?.role === 'pimpinan') && (
            <button
              type="button"
              onClick={() => navigate('/audit')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-blue hover:underline"
            >
              Buka Log Audit Lengkap
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {summary.recent_activities.length === 0 ? (
          <p className="py-6 text-center text-xs text-ink-secondary">
            Belum ada catatan aktivitas operasional.
          </p>
        ) : (
          <ol className="relative border-l border-slate-200 ml-2.5 space-y-4">
            {summary.recent_activities.map((log) => (
              <li key={log.id} className="pl-5 relative">
                <span className="absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-brand-blue" />
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-ink-primary leading-snug">
                      {log.summary}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                      <span className="font-mono text-[11px] rounded bg-slate-100 px-1.5 py-0.5 text-ink-secondary">
                        {log.action}
                      </span>
                      <span>{log.entity_type}</span>
                      {log.actor_role && <StatusBadge status={log.actor_role.toUpperCase()} />}
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-ink-muted whitespace-nowrap">
                    {formatDateTimeId(log.created_at)}
                  </span>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
