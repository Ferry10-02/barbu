import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { api, ApiError } from '../api/client';
import { BrandEmblem } from '../components/ui';
import { useAuth } from '../context/AuthContext';

const PILLARS = [
  {
    index: '01',
    title: 'Verifikasi Berjenjang',
    desc: 'Pemeriksaan kelengkapan data, dokumentasi foto privat, dan penguncian arsip terverifikasi.',
  },
  {
    index: '02',
    title: 'Pelacakan Lokasi & QR',
    desc: 'Identifikasi kode registrasi internal, posisi rak gudang aktual, serta serah terima tercatat.',
  },
  {
    index: '03',
    title: 'Jejak Audit Permanen',
    desc: 'Setiap perubahan status, perpindahan, dan koreksi tersimpan kronologis untuk pengawasan.',
  },
];

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [serverOnline, setServerOnline] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    api
      .health()
      .then((res) => {
        if (active) setServerOnline(res.data.status === 'OK');
      })
      .catch(() => {
        if (active) setServerOnline(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !email.includes('@')) {
      setError('Masukkan alamat email yang valid.');
      return;
    }
    if (password.length < 6) {
      setError('Kata sandi minimal 6 karakter.');
      return;
    }

    setLoading(true);
    try {
      await login(email, password);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal masuk ke SI-BARBU.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-white">
      {/* Left Institutional Architectural Panel */}
      <div className="hidden lg:flex lg:w-[46%] xl:w-[44%] flex-col justify-between bg-navy-dark bg-architectural-grid text-white p-12 border-r border-navy-light/30 relative overflow-hidden">
        {/* Subtle top hairline accent */}
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-brand-blue via-brand-accent to-navy" />

        {/* Header Identity */}
        <div className="flex items-center gap-3.5">
          <BrandEmblem className="h-10 w-10" inverted />
          <div>
            <p className="font-display text-lg font-bold tracking-tight leading-none">SI-BARBU</p>
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-slate-400 mt-1">
              Pengelolaan Barang Bukti
            </p>
          </div>
        </div>

        {/* Editorial Body */}
        <div className="my-auto py-10 max-w-md">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-brand-accent mb-3">
            Sistem Informasi Terpadu
          </p>
          <h2 className="font-display text-[30px] font-bold leading-[1.2] tracking-tight text-white">
            Tertib Administrasi &amp; Akuntabilitas Barang Bukti.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-slate-300/90">
            Satu kendali operasional untuk pencatatan lapangan, verifikasi berjenjang, mutasi lokasi
            penyimpanan, dan penyusunan laporan pengawasan.
          </p>

          <div className="mt-10 divide-y divide-white/10 border-y border-white/10">
            {PILLARS.map((item) => (
              <div key={item.index} className="py-4 flex items-start gap-4">
                <span className="font-mono text-xs font-semibold text-brand-accent pt-0.5">
                  {item.index}
                </span>
                <div>
                  <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-400">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Institutional Footer */}
        <div className="flex items-center justify-between gap-4 text-xs text-slate-400">
          <span>Prototipe Akademik • Data Sintetis</span>
          <span className="inline-flex items-center gap-2 font-mono text-[11px] text-slate-300">
            <span
              className={`h-2 w-2 rounded-full ${
                serverOnline === true
                  ? 'bg-emerald-400'
                  : serverOnline === false
                    ? 'bg-red-400'
                    : 'bg-slate-400'
              }`}
            />
            {serverOnline === true
              ? 'Layanan Aktif'
              : serverOnline === false
                ? 'Server Offline'
                : 'Memeriksa...'}
          </span>
        </div>
      </div>

      {/* Right Clean Workspace Login Column */}
      <div className="flex flex-1 flex-col justify-between bg-white px-6 py-8 sm:px-12">
        {/* Top bar for mobile & subtle metadata on desktop */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 lg:hidden">
            <BrandEmblem className="h-9 w-9" />
            <div>
              <p className="font-display text-base font-bold text-navy leading-none">SI-BARBU</p>
              <p className="text-[10px] font-medium uppercase tracking-wider text-ink-secondary mt-0.5">
                Web Admin
              </p>
            </div>
          </div>
          <span className="hidden lg:inline-block font-mono text-[11px] text-ink-muted">
            WIB • Asia/Jakarta
          </span>
          <span className="text-xs font-medium text-ink-secondary">
            Akses Terbatas Internal
          </span>
        </div>

        {/* Centered Form */}
        <div className="mx-auto w-full max-w-[380px] py-12">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-blue">
            Autentikasi Pengguna
          </p>
          <h1 className="mt-2 font-display text-[26px] font-bold text-ink-primary leading-tight">
            Masuk Web Admin
          </h1>
          <p className="mt-2 text-sm text-ink-secondary leading-relaxed">
            Masukkan kredensial akun Admin, Pimpinan, atau Petugas yang telah diaktifkan oleh
            Administrator.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-6 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50/90 px-3.5 py-3 text-sm text-status-danger"
            >
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <span className="leading-snug">{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-7 space-y-5" noValidate>
            <div>
              <label
                htmlFor="email"
                className="block text-xs font-semibold uppercase tracking-[0.04em] text-ink-secondary mb-1.5"
              >
                Alamat Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@instansi.local"
                  className="input-field pl-10 py-2.5"
                  required
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-xs font-semibold uppercase tracking-[0.04em] text-ink-secondary mb-1.5"
              >
                Kata Sandi
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  className="input-field pl-10 pr-10 py-2.5"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-3 top-2.5 rounded p-0.5 text-slate-400 transition hover:text-ink-primary"
                  aria-label="Tampilkan atau sembunyikan kata sandi"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full py-3 text-sm mt-2"
            >
              <span>{loading ? 'Memverifikasi...' : 'Masuk ke Dashboard'}</span>
              {!loading && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>

          <div className="mt-8 rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 py-3.5 text-xs text-ink-secondary leading-relaxed">
            <p className="font-semibold text-ink-primary mb-0.5">Kebijakan Akses</p>
            Pendaftaran mandiri dinonaktifkan. Pembuatan akun baru dan pemulihan akses dilakukan
            melalui Administrator sesuai prosedur internal.
          </div>
        </div>

        {/* Bottom Copyright / Subtle Note */}
        <div className="text-center lg:text-left text-[11px] text-ink-muted">
          SI-BARBU v1.0 • Sistem Pendataan &amp; Pengelolaan Barang Bukti
        </div>
      </div>
    </div>
  );
}
