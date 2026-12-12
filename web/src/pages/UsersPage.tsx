import React, { useCallback, useEffect, useState } from 'react';
import { UserPlus, Users } from 'lucide-react';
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
import { UserProfile, UserRole } from '../types/models';

export function UsersPage() {
  const { user: currentUser } = useAuth();
  const { showToast } = useToast();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    full_name: '',
    nip: '',
    email: '',
    password: '',
    role: 'petugas' as UserRole,
    unit_kerja: 'Bidang Pemulihan Aset dan Pengelolaan Barang Bukti',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listUsers({ limit: 50 });
      setUsers(res.data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal memuat daftar pengguna.');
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
      await api.createUser({ ...form, nip: form.nip.trim() || null });
      showToast('Akun pengguna baru berhasil dibuat.');
      setOpen(false);
      setForm({
        full_name: '',
        nip: '',
        email: '',
        password: '',
        role: 'petugas',
        unit_kerja: 'Bidang Pemulihan Aset dan Pengelolaan Barang Bukti',
      });
      load();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Gagal membuat akun pengguna.', 'error');
    }
  };

  const toggleStatus = async (u: UserProfile) => {
    try {
      await api.updateUserStatus(u.id, !u.is_active);
      showToast(`Status akun ${u.email} diperbarui.`);
      load();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Gagal memperbarui status.', 'error');
    }
  };

  const handleRoleChange = async (u: UserProfile, newRole: UserRole) => {
    if (u.role === newRole) return;
    try {
      await api.updateUserRole(u.id, newRole);
      showToast(`Peran ${u.full_name} diubah menjadi ${newRole.toUpperCase()}.`);
      load();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Gagal mengubah peran.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-ink-primary">
          Manajemen Akun & Hak Akses (Khusus Admin)
        </h2>
        <button type="button" onClick={() => setOpen(true)} className="btn-primary text-xs py-2.5">
          <UserPlus className="h-4 w-4" />
          Tambah Pengguna
        </button>
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <LoadingSkeleton />
        ) : error ? (
          <ErrorBanner message={error} onRetry={load} />
        ) : users.length === 0 ? (
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title="Belum Ada Pengguna"
            subtitle="Tambahkan akun Petugas, Admin, atau Pimpinan melalui prosedur aman ini."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="table-head">
                <tr>
                  <th className="px-4 py-3">Nama Lengkap</th>
                  <th className="px-4 py-3">NIP</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Peran</th>
                  <th className="px-4 py-3">Unit Kerja</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const isSelf = u.id === currentUser?.id;
                  const knownRole = ['petugas', 'admin', 'pimpinan'].includes(u.role);
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5 font-semibold text-ink-primary">{u.full_name}</td>
                      <td className="px-4 py-3.5 font-mono text-xs text-ink-secondary">
                        {u.nip ?? '-'}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-ink-secondary">{u.email}</td>
                      <td className="px-4 py-3.5">
                        <select
                          aria-label={`Peran untuk ${u.email}`}
                          value={u.role}
                          disabled={isSelf}
                          onChange={(e) => handleRoleChange(u, e.target.value as UserRole)}
                          className="input-field py-1 px-2 text-xs w-36"
                        >
                          {!knownRole && <option value={u.role}>{u.role}</option>}
                          <option value="petugas">Petugas</option>
                          <option value="admin">Administrator</option>
                          <option value="pimpinan">Pimpinan</option>
                        </select>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-ink-secondary">{u.unit_kerja}</td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={u.is_active ? 'AKTIF' : 'NONAKTIF'} />
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          disabled={isSelf && u.is_active}
                          onClick={() => toggleStatus(u)}
                          className="text-xs font-semibold text-brand-blue hover:underline disabled:opacity-40 disabled:no-underline"
                        >
                          {u.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={open}
        title="Daftarkan Akun Pengguna Baru"
        onClose={() => setOpen(false)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1">
              Nama Lengkap *
            </label>
            <input
              type="text"
              required
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              className="input-field"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-ink-secondary mb-1">NIP</label>
              <input
                type="text"
                value={form.nip}
                onChange={(e) => setForm({ ...form, nip: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink-secondary mb-1">Peran *</label>
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
                className="input-field"
              >
                <option value="petugas">Petugas</option>
                <option value="admin">Administrator</option>
                <option value="pimpinan">Pimpinan</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1">Email *</label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1">
              Kata Sandi Awal * (min 10 karakter, huruf besar, kecil, &amp; angka)
            </label>
            <input
              type="password"
              required
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1">
              Unit Kerja *
            </label>
            <input
              type="text"
              required
              value={form.unit_kerja}
              onChange={(e) => setForm({ ...form, unit_kerja: e.target.value })}
              className="input-field"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="btn-secondary">
              Batal
            </button>
            <button type="submit" className="btn-primary">
              Buat Akun
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
