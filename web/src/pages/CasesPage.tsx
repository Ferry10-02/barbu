import React, { useCallback, useEffect, useState } from 'react';
import { Edit3, Gavel, Plus, Search } from 'lucide-react';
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
import { CaseRecord } from '../types/models';

const CASE_STATUSES = ['AKTIF', 'PROSES_SIDANG', 'INKRACHT', 'SELESAI', 'ARSIP'];

export function CasesPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isAdmin = user?.role === 'admin';
  const canCreate = user?.role === 'admin' || user?.role === 'petugas';

  const [items, setItems] = useState<CaseRecord[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<CaseRecord | null>(null);
  const [form, setForm] = useState({
    case_reference_number: '',
    title: '',
    case_type: 'Pidana Umum',
    handling_unit: 'Seksi Tindak Pidana Umum',
    status: 'AKTIF',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listCases({ search: search || undefined, limit: 100 });
      setItems(res.data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal memuat referensi perkara.');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      case_reference_number: '',
      title: '',
      case_type: 'Pidana Umum',
      handling_unit: 'Seksi Tindak Pidana Umum',
      status: 'AKTIF',
    });
    setOpen(true);
  };

  const openEdit = (c: CaseRecord) => {
    setEditing(c);
    setForm({
      case_reference_number: c.case_reference_number,
      title: c.title,
      case_type: c.case_type,
      handling_unit: c.handling_unit,
      status: c.status,
    });
    setOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await api.updateCase(editing.id, {
          title: form.title,
          case_type: form.case_type,
          handling_unit: form.handling_unit,
          status: form.status,
        });
        showToast(`Referensi perkara ${editing.case_reference_number} diperbarui.`);
      } else {
        await api.createCase(form);
        showToast('Referensi perkara berhasil ditambahkan.');
      }
      setOpen(false);
      setEditing(null);
      load();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Gagal menyimpan perkara.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nomor referensi atau judul perkara..."
            className="input-field pl-9"
          />
        </div>
        {canCreate && (
          <button type="button" onClick={openCreate} className="btn-primary text-xs py-2.5">
            <Plus className="h-4 w-4" />
            Tambah Perkara
          </button>
        )}
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <LoadingSkeleton />
        ) : error ? (
          <ErrorBanner message={error} onRetry={load} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Gavel className="h-5 w-5" />}
            title="Belum Ada Referensi Perkara"
            subtitle="Tambahkan referensi perkara untuk dikaitkan dengan barang bukti."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="table-head">
                <tr>
                  <th className="px-4 py-3">No. Referensi</th>
                  <th className="px-4 py-3">Judul Perkara</th>
                  <th className="px-4 py-3">Jenis</th>
                  <th className="px-4 py-3">Unit Penanganan</th>
                  <th className="px-4 py-3">Status</th>
                  {isAdmin && <th className="px-4 py-3 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5 font-mono text-xs font-semibold text-navy whitespace-nowrap">
                      {c.case_reference_number}
                    </td>
                    <td className="px-4 py-3.5 font-medium text-ink-primary">{c.title}</td>
                    <td className="px-4 py-3.5 text-xs text-ink-secondary">{c.case_type}</td>
                    <td className="px-4 py-3.5 text-xs text-ink-secondary">{c.handling_unit}</td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={c.status} />
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-brand-blue hover:underline"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Ubah
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={open}
        title={editing ? `Ubah Perkara ${editing.case_reference_number}` : 'Tambah Referensi Perkara'}
        onClose={() => {
          setOpen(false);
          setEditing(null);
        }}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {!editing && (
            <div>
              <label className="block text-xs font-semibold text-ink-secondary mb-1">
                Nomor Referensi Perkara *
              </label>
              <input
                type="text"
                required
                value={form.case_reference_number}
                onChange={(e) => setForm({ ...form, case_reference_number: e.target.value })}
                className="input-field font-mono text-xs"
                placeholder="REF-DEMO-2026-005"
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1">
              Judul Ringkas Perkara *
            </label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="input-field"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-ink-secondary mb-1">
                Jenis Perkara
              </label>
              <select
                value={form.case_type}
                onChange={(e) => setForm({ ...form, case_type: e.target.value })}
                className="input-field"
              >
                <option value="Pidana Umum">Pidana Umum</option>
                <option value="Pidana Khusus">Pidana Khusus</option>
                <option value="Lainnya">Lainnya</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink-secondary mb-1">
                Status Perkara
              </label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="input-field"
              >
                {CASE_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1">
              Unit Penanganan
            </label>
            <input
              type="text"
              value={form.handling_unit}
              onChange={(e) => setForm({ ...form, handling_unit: e.target.value })}
              className="input-field"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="btn-secondary">
              Batal
            </button>
            <button type="submit" className="btn-primary">
              Simpan
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
