import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeftRight, Plus, RefreshCw } from 'lucide-react';
import { api, ApiError } from '../api/client';
import {
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  Modal,
  StatusBadge,
  useToast,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import {
  EvidenceItem,
  EvidenceTransfer,
  StorageLocation,
  UserDirectoryItem,
} from '../types/models';
import {
  conditionLabel,
  EVIDENCE_CONDITIONS,
  formatDateTimeId,
  roleLabel,
} from '../utils/format';

export function TransfersPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isAdmin = user?.role === 'admin';
  const canCreate = user?.role === 'admin' || user?.role === 'petugas';

  const [items, setItems] = useState<EvidenceTransfer[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<EvidenceTransfer | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Create Transfer Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [verifiedItems, setVerifiedItems] = useState<EvidenceItem[]>([]);
  const [locations, setLocations] = useState<StorageLocation[]>([]);
  const [directory, setDirectory] = useState<UserDirectoryItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    evidence_id: '',
    to_location_id: '',
    received_by: '',
    item_condition: 'BAIK',
    notes: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listTransfers({ status: statusFilter || undefined, limit: 50 });
      setItems(res.data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal memuat data perpindahan.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreateModal = async () => {
    try {
      const [evRes, locRes, dirRes] = await Promise.all([
        api.listEvidence({ status: 'TERVERIFIKASI', limit: 50 }),
        api.listLocations({ is_active: true, limit: 100 }),
        api.listUserDirectory(),
      ]);
      if (evRes.data.length === 0) {
        showToast(
          'Belum ada barang bukti berstatus Terverifikasi yang siap dipindahkan.',
          'error',
        );
        return;
      }
      setVerifiedItems(evRes.data);
      setLocations(locRes.data);
      const eligibleReceivers = dirRes.data.filter(
        (u) => (u.role === 'petugas' || u.role === 'admin') && u.id !== user?.id,
      );
      setDirectory(eligibleReceivers);

      const firstEv = evRes.data[0];
      const altLocation =
        locRes.data.find((l) => l.id !== firstEv.storage_location_id) ?? locRes.data[0];

      setForm({
        evidence_id: firstEv.id,
        to_location_id: altLocation?.id ?? '',
        received_by: eligibleReceivers[0]?.id ?? '',
        item_condition: firstEv.current_condition || 'BAIK',
        notes: '',
      });
      setCreateOpen(true);
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Gagal menyiapkan form perpindahan.',
        'error',
      );
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.evidence_id || !form.to_location_id) {
      showToast('Barang bukti dan lokasi tujuan wajib dipilih.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await api.createTransfer({
        evidence_id: form.evidence_id,
        to_location_id: form.to_location_id,
        received_by: form.received_by || null,
        item_condition: form.item_condition,
        notes: form.notes.trim() || null,
      });
      showToast('Pengajuan perpindahan & serah terima berhasil dibuat.');
      setCreateOpen(false);
      load();
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Gagal mengajukan perpindahan.',
        'error',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirm = async (t: EvidenceTransfer) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await api.confirmTransfer(t.id);
      showToast('Serah terima barang bukti berhasil dikonfirmasi.');
      load();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Gagal mengonfirmasi perpindahan.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (t: EvidenceTransfer) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await api.cancelTransfer(t.id, 'Dibatalkan melalui Web Admin.');
      showToast('Pengajuan perpindahan dibatalkan.');
      load();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Gagal membatalkan perpindahan.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget || rejectReason.trim().length < 5) {
      showToast('Alasan penolakan minimal 5 karakter.', 'error');
      return;
    }
    if (submitting) return;
    setSubmitting(true);
    try {
      await api.rejectTransfer(rejectTarget.id, rejectReason.trim());
      showToast('Pengajuan perpindahan ditolak.');
      setRejectTarget(null);
      setRejectReason('');
      load();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Gagal menolak perpindahan.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="input-field w-full sm:w-64"
        >
          <option value="">Semua Status Perpindahan</option>
          <option value="MENUNGGU_KONFIRMASI">Menunggu Konfirmasi</option>
          <option value="SELESAI">Selesai</option>
          <option value="DITOLAK">Ditolak</option>
          <option value="DIBATALKAN">Dibatalkan</option>
        </select>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={load} className="btn-secondary text-xs py-2.5">
            <RefreshCw className="h-4 w-4" />
            Muat Ulang
          </button>
          {canCreate && (
            <button type="button" onClick={openCreateModal} className="btn-primary text-xs py-2.5">
              <Plus className="h-4 w-4" />
              Ajukan Perpindahan
            </button>
          )}
        </div>
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <LoadingSkeleton />
        ) : error ? (
          <ErrorBanner message={error} onRetry={load} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<ArrowLeftRight className="h-5 w-5" />}
            title="Belum Ada Transaksi Perpindahan"
            subtitle="Pengajuan perpindahan lokasi dan serah terima barang bukti akan tampil di sini."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="table-head">
                <tr>
                  <th className="px-4 py-3">Barang Bukti</th>
                  <th className="px-4 py-3">Lokasi Asal</th>
                  <th className="px-4 py-3">Lokasi Tujuan</th>
                  <th className="px-4 py-3">Penyerah / Penerima</th>
                  <th className="px-4 py-3">Waktu Pengajuan</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((t) => {
                  const pending = t.status === 'DIAJUKAN' || t.status === 'MENUNGGU_KONFIRMASI';
                  const canDecide =
                    pending && (isAdmin || (user?.role === 'petugas' && t.received_by === user?.id));
                  const canCancel = pending && (isAdmin || t.requested_by === user?.id);
                  return (
                    <tr key={t.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5 font-medium text-ink-primary">
                        <span className="font-mono text-xs text-navy mr-1.5">
                          {t.evidence_code ?? '-'}
                        </span>
                        {t.evidence_name ?? ''}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-ink-secondary">
                        {t.from_location_name ?? '-'}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-ink-secondary">
                        {t.to_location_name ?? '-'}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-ink-secondary">
                        {t.handed_over_name ?? '-'} → {t.received_by_name ?? '-'}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-ink-secondary whitespace-nowrap">
                        {formatDateTimeId(t.requested_at)}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={t.status} />
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        {canDecide || canCancel ? (
                          <div className="inline-flex gap-2">
                            {canDecide && (
                              <>
                                <button
                                  type="button"
                                  disabled={submitting}
                                  onClick={() => handleConfirm(t)}
                                  className="text-xs font-semibold text-status-success hover:underline disabled:opacity-50"
                                >
                                  Konfirmasi
                                </button>
                                <button
                                  type="button"
                                  disabled={submitting}
                                  onClick={() => setRejectTarget(t)}
                                  className="text-xs font-semibold text-status-danger hover:underline disabled:opacity-50"
                                >
                                  Tolak
                                </button>
                              </>
                            )}
                            {canCancel && (
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() => handleCancel(t)}
                                className="text-xs font-semibold text-ink-secondary hover:underline disabled:opacity-50"
                              >
                                Batalkan
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">-</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Ajukan Perpindahan */}
      <Modal
        open={createOpen}
        title="Ajukan Serah Terima & Perpindahan Lokasi"
        subtitle="Lokasi resmi baru akan berpindah setelah pihak penerima atau Admin mengonfirmasi."
        onClose={() => setCreateOpen(false)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1">
              Barang Bukti Terverifikasi *
            </label>
            <select
              value={form.evidence_id}
              onChange={(e) => setForm({ ...form, evidence_id: e.target.value })}
              className="input-field"
              required
            >
              {verifiedItems.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.registration_code} — {ev.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1">
              Lokasi Tujuan *
            </label>
            <select
              value={form.to_location_id}
              onChange={(e) => setForm({ ...form, to_location_id: e.target.value })}
              className="input-field"
              required
            >
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.code} — {loc.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-ink-secondary mb-1">
                Pihak Penerima
              </label>
              <select
                value={form.received_by}
                onChange={(e) => setForm({ ...form, received_by: e.target.value })}
                className="input-field"
              >
                <option value="">Administrator / Umum</option>
                {directory.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name} ({roleLabel(u.role)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink-secondary mb-1">
                Kondisi Saat Serah Terima *
              </label>
              <select
                value={form.item_condition}
                onChange={(e) => setForm({ ...form, item_condition: e.target.value })}
                className="input-field"
              >
                {EVIDENCE_CONDITIONS.map((c) => (
                  <option key={c} value={c}>
                    {conditionLabel(c)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1">
              Catatan Perpindahan
            </label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="input-field"
              placeholder="Contoh: Dipindahkan ke ruang transit untuk pemeriksaan sidang."
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="btn-secondary">
              Batal
            </button>
            <button type="submit" disabled={submitting} className="btn-primary">
              {submitting ? 'Mengirim...' : 'Ajukan Perpindahan'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(rejectTarget)}
        title="Tolak Pengajuan Perpindahan"
        onClose={() => {
          setRejectTarget(null);
          setRejectReason('');
        }}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleReject} className="space-y-4">
          <textarea
            rows={3}
            required
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Tuliskan alasan penolakan (minimal 5 karakter)..."
            className="input-field"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setRejectTarget(null);
                setRejectReason('');
              }}
              className="btn-secondary"
            >
              Batal
            </button>
            <button type="submit" disabled={submitting} className="btn-danger">
              {submitting ? 'Memproses...' : 'Tolak Perpindahan'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
