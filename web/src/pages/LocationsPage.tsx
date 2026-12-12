import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Warehouse } from 'lucide-react';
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
import { StorageLocation } from '../types/models';

export function LocationsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isAdmin = user?.role === 'admin';

  const [items, setItems] = useState<StorageLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    code: '',
    name: '',
    building: '',
    room: '',
    rack: '',
    capacity: 100,
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listLocations({ limit: 100 });
      setItems(res.data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal memuat lokasi penyimpanan.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createLocation({ ...form, rack: form.rack.trim() || null });
      showToast('Lokasi penyimpanan baru berhasil ditambahkan.');
      setOpen(false);
      setForm({ code: '', name: '', building: '', room: '', rack: '', capacity: 100 });
      load();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Gagal menambah lokasi.', 'error');
    }
  };

  const toggleActive = async (loc: StorageLocation) => {
    try {
      await api.updateLocation(loc.id, { is_active: !loc.is_active });
      showToast(`Status lokasi ${loc.code} diperbarui.`);
      load();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Gagal memperbarui status.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-ink-primary">Master Lokasi Penyimpanan Gudang</h2>
        {isAdmin && (
          <button type="button" onClick={() => setOpen(true)} className="btn-primary">
            <Plus className="h-4 w-4" />
            Tambah Lokasi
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
            icon={<Warehouse className="h-5 w-5" />}
            title="Belum Ada Lokasi Penyimpanan"
            subtitle="Administrator dapat menambahkan gudang, ruang, dan rak penyimpanan."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-ink-secondary">
                <tr>
                  <th className="px-4 py-3.5">Kode</th>
                  <th className="px-4 py-3.5">Nama Lokasi</th>
                  <th className="px-4 py-3.5">Gedung</th>
                  <th className="px-4 py-3.5">Ruang / Rak</th>
                  <th className="px-4 py-3.5">Kapasitas</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5 font-semibold text-brand-blue whitespace-nowrap">
                      {l.code}
                    </td>
                    <td className="px-4 py-3.5 font-medium text-ink-primary">{l.name}</td>
                    <td className="px-4 py-3.5 text-ink-secondary">{l.building}</td>
                    <td className="px-4 py-3.5 text-ink-secondary">
                      {l.room}
                      {l.rack ? ` / ${l.rack}` : ''}
                    </td>
                    <td className="px-4 py-3.5 text-ink-secondary">{l.capacity} unit</td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={l.is_active ? 'AKTIF' : 'NONAKTIF'} />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      {isAdmin ? (
                        <button
                          type="button"
                          onClick={() => toggleActive(l)}
                          className="text-xs font-semibold text-brand-blue hover:underline"
                        >
                          {l.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">-</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={open} title="Tambah Lokasi Penyimpanan" onClose={() => setOpen(false)} maxWidth="max-w-lg">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-ink-secondary mb-1">Kode *</label>
              <input
                type="text"
                required
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                className="input-field"
                placeholder="LOK-GD1-R05-D1"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink-secondary mb-1">Kapasitas *</label>
              <input
                type="number"
                required
                min={0}
                value={form.capacity}
                onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) })}
                className="input-field"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1">Nama Lokasi *</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="input-field"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-ink-secondary mb-1">Gedung *</label>
              <input
                type="text"
                required
                value={form.building}
                onChange={(e) => setForm({ ...form, building: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink-secondary mb-1">Ruang *</label>
              <input
                type="text"
                required
                value={form.room}
                onChange={(e) => setForm({ ...form, room: e.target.value })}
                className="input-field"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1">Rak / Lemari</label>
            <input
              type="text"
              value={form.rack}
              onChange={(e) => setForm({ ...form, rack: e.target.value })}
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
