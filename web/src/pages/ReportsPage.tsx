import React, { useCallback, useEffect, useState } from 'react';
import { Download, FileBarChart2, FileSpreadsheet } from 'lucide-react';
import { api, ApiError } from '../api/client';
import {
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  StatusBadge,
  useToast,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { EvidenceItem, PaginationMeta } from '../types/models';
import {
  EVIDENCE_CATEGORIES,
  formatDateId,
  MANAGEMENT_STATUSES,
  statusLabel,
} from '../utils/format';

export function ReportsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const canExport = user?.role === 'admin' || user?.role === 'pimpinan';

  const [items, setItems] = useState<EvidenceItem[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, limit: 15, total: 0, total_pages: 1 });
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listEvidence({
        category: category || undefined,
        status: status || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        page,
        limit: 15,
      });
      setItems(res.data);
      if (res.meta) setMeta(res.meta);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal memuat data laporan.');
    } finally {
      setLoading(false);
    }
  }, [category, status, dateFrom, dateTo, page]);

  useEffect(() => {
    load();
  }, [load]);

  const handleExport = async (format: 'csv' | 'pdf') => {
    setExporting(true);
    try {
      await api.downloadReport(format, {
        category: category || undefined,
        status: status || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      });
      showToast(`Laporan ${format.toUpperCase()} berhasil diunduh.`);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Gagal mengekspor laporan.', 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="card p-4 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1">Kategori</label>
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className="input-field w-48"
            >
              <option value="">Semua Kategori</option>
              {EVIDENCE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1">Status</label>
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="input-field w-48"
            >
              <option value="">Semua Status</option>
              {MANAGEMENT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {statusLabel(s)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1">Dari Tanggal</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              className="input-field w-auto"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1">Sampai</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              className="input-field w-auto"
            />
          </div>
        </div>

        {canExport && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={exporting}
              onClick={() => handleExport('csv')}
              className="btn-primary"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Ekspor CSV
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={() => handleExport('pdf')}
              className="inline-flex items-center gap-2 rounded-lg bg-brand-blue px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              Ekspor PDF
            </button>
          </div>
        )}
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <LoadingSkeleton />
        ) : error ? (
          <ErrorBanner message={error} onRetry={load} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<FileBarChart2 className="h-5 w-5" />}
            title="Tidak Ada Data Laporan"
            subtitle="Ubah filter periode, kategori, atau status untuk menampilkan data."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-ink-secondary">
                  <tr>
                    <th className="px-4 py-3.5">Kode Registrasi</th>
                    <th className="px-4 py-3.5">Nama Barang</th>
                    <th className="px-4 py-3.5">Kategori</th>
                    <th className="px-4 py-3.5">Ref. Perkara</th>
                    <th className="px-4 py-3.5">Tgl Terima</th>
                    <th className="px-4 py-3.5">Lokasi</th>
                    <th className="px-4 py-3.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5 font-semibold text-brand-blue whitespace-nowrap">
                        {item.registration_code}
                      </td>
                      <td className="px-4 py-3.5 font-medium text-ink-primary">{item.name}</td>
                      <td className="px-4 py-3.5 text-ink-secondary">{item.category}</td>
                      <td className="px-4 py-3.5 text-ink-secondary">
                        {item.case_reference_number ?? '-'}
                      </td>
                      <td className="px-4 py-3.5 text-ink-secondary whitespace-nowrap">
                        {formatDateId(item.received_date)}
                      </td>
                      <td className="px-4 py-3.5 text-ink-secondary">{item.location_name ?? '-'}</td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={item.management_status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-ink-secondary">
              <span>
                Total {meta.total} baris • Halaman {meta.page} dari {meta.total_pages}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={meta.page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="btn-secondary py-1.5 px-3 text-xs"
                >
                  Sebelumnya
                </button>
                <button
                  type="button"
                  disabled={meta.page >= meta.total_pages}
                  onClick={() => setPage((p) => p + 1)}
                  className="btn-secondary py-1.5 px-3 text-xs"
                >
                  Berikutnya
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
