import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, ScrollText } from 'lucide-react';
import { api, ApiError } from '../api/client';
import { EmptyState, ErrorBanner, LoadingSkeleton, Modal } from '../components/ui';
import { AuditLog, PaginationMeta } from '../types/models';
import { formatDateTimeId } from '../utils/format';

export function AuditPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, total_pages: 1 });
  const [entityType, setEntityType] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<AuditLog | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listAuditLogs({
        entity_type: entityType || undefined,
        page,
        limit: 20,
      });
      setLogs(res.data);
      if (res.meta) setMeta(res.meta);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal memuat log audit.');
    } finally {
      setLoading(false);
    }
  }, [entityType, page]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <select
          value={entityType}
          onChange={(e) => {
            setEntityType(e.target.value);
            setPage(1);
          }}
          className="input-field w-full sm:w-64"
        >
          <option value="">Semua Entitas</option>
          <option value="evidence_items">Barang Bukti</option>
          <option value="evidence_transfers">Perpindahan</option>
          <option value="storage_locations">Lokasi Penyimpanan</option>
          <option value="cases">Referensi Perkara</option>
          <option value="profiles">Pengguna</option>
        </select>
        <button type="button" onClick={load} className="btn-secondary">
          <RefreshCw className="h-4 w-4" />
          Muat Ulang
        </button>
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <LoadingSkeleton />
        ) : error ? (
          <ErrorBanner message={error} onRetry={load} />
        ) : logs.length === 0 ? (
          <EmptyState
            icon={<ScrollText className="h-5 w-5" />}
            title="Belum Ada Catatan Audit"
            subtitle="Setiap aktivitas penting akan tercatat secara permanen di sini."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-ink-secondary">
                  <tr>
                    <th className="px-4 py-3.5">Waktu (WIB)</th>
                    <th className="px-4 py-3.5">Pelaku</th>
                    <th className="px-4 py-3.5">Aksi</th>
                    <th className="px-4 py-3.5">Entitas</th>
                    <th className="px-4 py-3.5">Ringkasan</th>
                    <th className="px-4 py-3.5 text-right">Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.map((l) => (
                    <tr key={l.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5 text-ink-secondary whitespace-nowrap">
                        {formatDateTimeId(l.created_at)}
                      </td>
                      <td className="px-4 py-3.5 text-ink-primary whitespace-nowrap">
                        {l.actor_name ?? 'Sistem'} ({l.actor_role ?? '-'})
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs font-semibold text-navy whitespace-nowrap">
                        {l.action}
                      </td>
                      <td className="px-4 py-3.5 text-ink-secondary whitespace-nowrap">
                        {l.entity_type}
                      </td>
                      <td className="px-4 py-3.5 text-ink-primary max-w-md truncate">{l.summary}</td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => setSelected(l)}
                          className="text-xs font-semibold text-brand-blue hover:underline"
                        >
                          Lihat Diff
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-ink-secondary">
              <span>Log audit bersifat permanen (immutable) • Total {meta.total}</span>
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

      <Modal
        open={Boolean(selected)}
        title={`Detail Audit: ${selected?.action ?? ''}`}
        onClose={() => setSelected(null)}
        maxWidth="max-w-3xl"
      >
        {selected && (
          <div className="space-y-4 text-sm">
            <div>
              <p className="font-semibold text-ink-primary">{selected.summary}</p>
              <p className="text-xs text-ink-secondary mt-0.5">
                Pelaku: {selected.actor_name ?? 'Sistem'} ({selected.actor_role ?? '-'}) •{' '}
                {formatDateTimeId(selected.created_at)}
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <p className="text-xs font-semibold text-ink-secondary mb-1.5">Data Sebelum</p>
                <pre className="max-h-72 overflow-auto rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs">
                  {selected.before_data ? JSON.stringify(selected.before_data, null, 2) : '-'}
                </pre>
              </div>
              <div>
                <p className="text-xs font-semibold text-ink-secondary mb-1.5">Data Sesudah</p>
                <pre className="max-h-72 overflow-auto rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs">
                  {selected.after_data ? JSON.stringify(selected.after_data, null, 2) : '-'}
                </pre>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
