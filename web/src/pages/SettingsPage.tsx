import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Server, Shield } from 'lucide-react';
import { api, API_BASE_URL } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { HealthInfo } from '../types/models';
import { roleLabel } from '../utils/format';

export function SettingsPage() {
  const { user } = useAuth();
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [checking, setChecking] = useState(false);

  const check = useCallback(async () => {
    setChecking(true);
    try {
      const res = await api.health();
      setHealth(res.data);
    } catch {
      setHealth(null);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    check();
  }, [check]);

  return (
    <div className="max-w-3xl space-y-5">
      <div className="card p-6">
        <div className="flex items-center gap-2 mb-4">
          <Shield className="h-5 w-5 text-navy" />
          <h2 className="text-base font-bold text-ink-primary">Profil Akun Terautentikasi</h2>
        </div>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <dt className="text-xs text-ink-secondary">Nama Lengkap</dt>
            <dd className="font-semibold mt-0.5">{user?.full_name ?? '-'}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-secondary">Email</dt>
            <dd className="font-semibold mt-0.5">{user?.email ?? '-'}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-secondary">Peran Akses</dt>
            <dd className="font-semibold mt-0.5">{user ? roleLabel(user.role) : '-'}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-secondary">Unit Kerja</dt>
            <dd className="font-semibold mt-0.5">{user?.unit_kerja ?? '-'}</dd>
          </div>
        </dl>
      </div>

      <div className="card p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Server className="h-5 w-5 text-brand-blue" />
            <h2 className="text-base font-bold text-ink-primary">
              Status Layanan Backend & Database
            </h2>
          </div>
          <button type="button" onClick={check} disabled={checking} className="btn-secondary text-xs py-2">
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
            Periksa
          </button>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <dt className="text-xs text-ink-secondary">API Base URL</dt>
            <dd className="font-mono text-xs mt-1">{API_BASE_URL}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-secondary">Status Layanan</dt>
            <dd className="font-semibold mt-0.5">
              {health ? (
                <span className="text-status-success">{health.status}</span>
              ) : (
                <span className="text-status-danger">OFFLINE</span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-ink-secondary">Database Supabase Terhubung</dt>
            <dd className="font-semibold mt-0.5">
              {health?.database_connected ? 'Ya (Terhubung)' : 'Belum Terhubung'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-ink-secondary">Waktu Server (WIB)</dt>
            <dd className="font-semibold mt-0.5">{health?.server_time_wib ?? '-'}</dd>
          </div>
        </dl>

        <p className="mt-5 text-xs text-ink-secondary border-t border-slate-200 pt-4">
          Catatan: SI-BARBU adalah prototipe akademik pengelolaan barang bukti. Sebelum digunakan
          untuk operasional resmi lembaga, diperlukan audit keamanan, persetujuan SOP, infrastruktur
          resmi, dan prosedur backup teruji.
        </p>
      </div>
    </div>
  );
}
