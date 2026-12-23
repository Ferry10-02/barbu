import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Check,
  Copy,
  Eye,
  FileEdit,
  ImagePlus,
  Package,
  Plus,
  Printer,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { api, ApiError } from '../api/client';
import {
  DetailDrawer,
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  Modal,
  StatusBadge,
  useToast,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { CorrectionRequest, EvidenceItem, PaginationMeta, StorageLocation } from '../types/models';
import {
  conditionLabel,
  EVIDENCE_CATEGORIES,
  EVIDENCE_CONDITIONS,
  formatDateId,
  formatDateTimeId,
  MANAGEMENT_STATUSES,
  statusLabel,
} from '../utils/format';

export function EvidencePage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const isAdmin = user?.role === 'admin';
  const canCreate = user?.role === 'admin' || user?.role === 'petugas';

  const [tab, setTab] = useState<'all' | 'queue'>(
    searchParams.get('tab') === 'queue' ? 'queue' : 'all',
  );
  const [items, setItems] = useState<EvidenceItem[]>([]);
  const [queue, setQueue] = useState<EvidenceItem[]>([]);
  const [locations, setLocations] = useState<StorageLocation[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, limit: 12, total: 0, total_pages: 1 });

  const [search, setSearch] = useState(searchParams.get('search') ?? '');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState(searchParams.get('status') ?? '');
  const [sort, setSort] = useState('created_at:desc');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Slide-over drawer & modals
  const [detail, setDetail] = useState<EvidenceItem | null>(null);
  const [corrections, setCorrections] = useState<CorrectionRequest[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [returnTarget, setReturnTarget] = useState<EvidenceItem | null>(null);
  const [returnReason, setReturnReason] = useState('');
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [correctionForm, setCorrectionForm] = useState({
    reason: '',
    current_condition: '',
    notes: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const qrContainerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [form, setForm] = useState({
    name: '',
    category: EVIDENCE_CATEGORIES[0],
    description: '',
    case_reference_number: '',
    received_date: new Date().toISOString().slice(0, 10),
    initial_condition: 'BAIK',
    storage_location_id: '',
    notes: '',
    submit_immediately: true,
  });

  useEffect(() => {
    const urlSearch = searchParams.get('search');
    const urlTab = searchParams.get('tab');
    const urlStatus = searchParams.get('status');
    const canViewQueue = user?.role === 'admin' || user?.role === 'pimpinan';
    setSearch(urlSearch ?? '');
    setStatus(urlStatus ?? '');
    setTab(urlTab === 'queue' && canViewQueue ? 'queue' : 'all');
    setPage(1);
  }, [searchParams, user?.role]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [sort_by, sort_order] = sort.split(':');
    try {
      const [evRes, locRes] = await Promise.all([
        api.listEvidence({
          search: search || undefined,
          category: category || undefined,
          status: status || undefined,
          sort_by,
          sort_order,
          page,
          limit: 12,
        }),
        api.listLocations({ is_active: true, limit: 100 }),
      ]);
      setItems(evRes.data);
      if (evRes.meta) setMeta(evRes.meta);
      setLocations(locRes.data);

      if (user?.role === 'admin' || user?.role === 'pimpinan') {
        const qRes = await api.listVerifications({ page: 1, limit: 50 });
        setQueue(qRes.data);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal memuat data barang bukti.');
    } finally {
      setLoading(false);
    }
  }, [search, category, status, sort, page, user?.role]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openDetail = async (id: string) => {
    try {
      const [detailRes, corrRes] = await Promise.all([
        api.getEvidence(id),
        api.listCorrections(id).catch(() => ({ data: [] as CorrectionRequest[] })),
      ]);
      setDetail(detailRes.data);
      setCorrections(corrRes.data);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Gagal memuat detail.', 'error');
    }
  };

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      showToast(`Kode ${code} disalin ke clipboard.`);
    } catch {
      // ignore clipboard errors
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !detail) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      showToast('Format foto harus JPG, PNG, atau WEBP.', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('Ukuran foto maksimal 5 MB.', 'error');
      return;
    }

    setUploadingPhoto(true);
    try {
      await api.uploadEvidencePhoto(detail.id, file);
      showToast('Foto dokumentasi privat berhasil diunggah.');
      await openDetail(detail.id);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Gagal mengunggah foto.', 'error');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handlePrintQrLabel = () => {
    if (!detail || !qrContainerRef.current) return;
    const svgEl = qrContainerRef.current.querySelector('svg');
    if (!svgEl) return;

    const win = window.open('', '_blank', 'width=440,height=520');
    if (!win) {
      showToast('Popup diblokir browser. Izinkan popup untuk mencetak label QR.', 'error');
      return;
    }

    const doc = win.document;
    doc.title = `Label QR - ${detail.registration_code}`;

    const style = doc.createElement('style');
    style.textContent = `
      body { font-family: Arial, sans-serif; display:flex; justify-content:center; align-items:center; min-height:92vh; margin:0; }
      .label { border:2px solid #142D4E; border-radius:12px; padding:20px 24px; text-align:center; width:300px; }
      .brand { font-size:11px; font-weight:700; letter-spacing:1.4px; color:#142D4E; margin-bottom:10px; }
      .code { font-family:monospace; font-size:16px; font-weight:700; color:#0F1E36; margin-top:12px; }
      .meta { font-size:12px; color:#52637A; margin-top:4px; }
      .note { font-size:10px; color:#7B8CA3; margin-top:12px; border-top:1px solid #E2E8F0; padding-top:8px; }
    `;
    doc.head.appendChild(style);

    const box = doc.createElement('div');
    box.className = 'label';

    const brand = doc.createElement('div');
    brand.className = 'brand';
    brand.textContent = 'SI-BARBU • LABEL IDENTIFIKASI';
    box.appendChild(brand);

    const qrWrap = doc.createElement('div');
    qrWrap.appendChild(doc.importNode(svgEl, true));
    box.appendChild(qrWrap);

    const codeEl = doc.createElement('div');
    codeEl.className = 'code';
    codeEl.textContent = detail.registration_code;
    box.appendChild(codeEl);

    const catEl = doc.createElement('div');
    catEl.className = 'meta';
    catEl.textContent = `${detail.category} • ${formatDateId(detail.received_date)}`;
    box.appendChild(catEl);

    const noteEl = doc.createElement('div');
    noteEl.className = 'note';
    noteEl.textContent = 'QR berisi token acak. Validasi dilakukan melalui sistem SI-BARBU.';
    box.appendChild(noteEl);

    doc.body.appendChild(box);
    win.focus();
    win.print();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.name.trim().length < 3 || form.description.trim().length < 5) {
      showToast('Nama barang minimal 3 karakter dan deskripsi minimal 5 karakter.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await api.createEvidence({
        ...form,
        case_reference_number: form.case_reference_number.trim() || null,
        storage_location_id: form.storage_location_id || null,
        notes: form.notes.trim() || null,
      });
      showToast('Barang bukti baru berhasil didaftarkan.');
      setCreateOpen(false);
      setForm({
        name: '',
        category: EVIDENCE_CATEGORIES[0],
        description: '',
        case_reference_number: '',
        received_date: new Date().toISOString().slice(0, 10),
        initial_condition: 'BAIK',
        storage_location_id: '',
        notes: '',
        submit_immediately: true,
      });
      setPage(1);
      loadData();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Gagal menyimpan barang bukti.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async (item: EvidenceItem) => {
    setSubmitting(true);
    try {
      await api.verifyEvidence(item.id, 'Diverifikasi melalui Web Admin SI-BARBU.');
      showToast(`Barang bukti ${item.registration_code} berhasil diverifikasi.`);
      setDetail(null);
      loadData();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Verifikasi gagal.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnTarget || returnReason.trim().length < 5) {
      showToast('Alasan pengembalian minimal 5 karakter.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await api.returnEvidence(returnTarget.id, returnReason.trim());
      showToast(`Barang bukti ${returnTarget.registration_code} dikembalikan untuk perbaikan.`);
      setReturnTarget(null);
      setReturnReason('');
      setDetail(null);
      loadData();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Gagal mengembalikan data.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    if (correctionForm.reason.trim().length < 5) {
      showToast('Alasan koreksi minimal 5 karakter.', 'error');
      return;
    }
    const proposed: Record<string, unknown> = {};
    if (correctionForm.current_condition) {
      proposed.current_condition = correctionForm.current_condition;
    }
    if (correctionForm.notes.trim()) {
      proposed.notes = correctionForm.notes.trim();
    }
    if (Object.keys(proposed).length === 0) {
      showToast('Isi minimal satu usulan perubahan kondisi atau catatan.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await api.createCorrection(detail.id, correctionForm.reason.trim(), proposed);
      showToast('Pengajuan koreksi resmi berhasil dikirim.');
      setCorrectionOpen(false);
      setCorrectionForm({ reason: '', current_condition: '', notes: '' });
      await openDetail(detail.id);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Gagal mengajukan koreksi.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReviewCorrection = async (
    corr: CorrectionRequest,
    decision: 'DISETUJUI' | 'DITOLAK',
  ) => {
    if (!detail) return;
    setSubmitting(true);
    try {
      await api.reviewCorrection(
        detail.id,
        corr.id,
        decision,
        decision === 'DISETUJUI'
          ? 'Koreksi disetujui oleh Administrator melalui Web Admin.'
          : 'Koreksi ditolak oleh Administrator.',
      );
      showToast(`Pengajuan koreksi ${decision === 'DISETUJUI' ? 'disetujui' : 'ditolak'}.`);
      await openDetail(detail.id);
      loadData();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Gagal meninjau koreksi.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const hasFilters = Boolean(search || category || status);

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 shadow-[0_1px_2px_rgba(15,30,54,0.03)]">
          <button
            type="button"
            onClick={() => {
              setTab('all');
              setSearchParams({});
            }}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold transition ${
              tab === 'all' ? 'bg-navy text-white shadow-sm' : 'text-ink-secondary hover:text-ink-primary'
            }`}
          >
            Semua Barang{' '}
            <span className="ml-1 font-mono opacity-80">({meta.total})</span>
          </button>
          {(user?.role === 'admin' || user?.role === 'pimpinan') && (
            <button
              type="button"
              onClick={() => setTab('queue')}
              className={`rounded-md px-3.5 py-2 text-xs font-semibold transition flex items-center gap-1.5 ${
                tab === 'queue'
                  ? 'bg-navy text-white shadow-sm'
                  : 'text-ink-secondary hover:text-ink-primary'
              }`}
            >
              <span>Antrean Verifikasi</span>
              <span
                className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 font-mono text-[11px] ${
                  tab === 'queue'
                    ? 'bg-white/20 text-white'
                    : queue.length > 0
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-slate-100 text-slate-600'
                }`}
              >
                {queue.length}
              </span>
            </button>
          )}
        </div>

        {canCreate && (
          <button type="button" onClick={() => setCreateOpen(true)} className="btn-primary text-xs py-2.5">
            <Plus className="h-4 w-4" />
            Catat Barang Bukti
          </button>
        )}
      </div>

      {tab === 'all' ? (
        <>
          {/* Precision Filter Toolbar */}
          <div className="card p-3.5 flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari kode BRB, nama barang, atau referensi perkara..."
                className="input-field pl-9 py-2 text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <SlidersHorizontal className="hidden sm:block h-4 w-4 text-ink-muted ml-1" />
              <select
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  setPage(1);
                }}
                className="input-field w-40 py-2 text-xs"
              >
                <option value="">Semua Kategori</option>
                {EVIDENCE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
                className="input-field w-44 py-2 text-xs"
              >
                <option value="">Semua Status</option>
                {MANAGEMENT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {statusLabel(s)}
                  </option>
                ))}
              </select>

              <select
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value);
                  setPage(1);
                }}
                className="input-field w-36 py-2 text-xs"
              >
                <option value="created_at:desc">Urut: Terbaru</option>
                <option value="created_at:asc">Urut: Terlama</option>
                <option value="name:asc">Urut: Nama A-Z</option>
                <option value="received_date:desc">Urut: Tgl Terima</option>
              </select>

              {hasFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setCategory('');
                    setStatus('');
                    setPage(1);
                    setSearchParams({});
                  }}
                  className="text-xs font-semibold text-ink-secondary hover:text-ink-primary px-2"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          {/* Enterprise Table */}
          <div className="card overflow-hidden">
            {loading ? (
              <LoadingSkeleton />
            ) : error ? (
              <ErrorBanner message={error} onRetry={loadData} />
            ) : items.length === 0 ? (
              <EmptyState
                icon={<Package className="h-5 w-5" />}
                title="Tidak Ada Barang Bukti Ditemukan"
                subtitle="Ubah kriteria pencarian atau filter, atau catat data barang bukti baru."
              />
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="table-head">
                      <tr>
                        <th className="px-4 py-3">Kode Registrasi</th>
                        <th className="px-4 py-3">Nama Barang</th>
                        <th className="px-4 py-3">Kategori</th>
                        <th className="px-4 py-3">Ref. Perkara</th>
                        <th className="px-4 py-3">Tgl Terima</th>
                        <th className="px-4 py-3">Lokasi Gudang</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Inspeksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {items.map((item) => (
                        <tr
                          key={item.id}
                          onClick={() => openDetail(item.id)}
                          className="group cursor-pointer transition hover:bg-slate-50/90"
                        >
                          <td
                            className="px-4 py-3.5 whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1.5">
                              <span className="font-mono text-xs font-semibold text-navy">
                                {item.registration_code}
                              </span>
                              <button
                                type="button"
                                onClick={() => copyCode(item.registration_code)}
                                title="Salin kode"
                                className="opacity-0 group-hover:opacity-100 rounded p-0.5 text-ink-muted hover:text-brand-blue transition"
                              >
                                <Copy className="h-3 w-3" />
                              </button>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 font-medium text-ink-primary max-w-[230px] truncate">
                            {item.name}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-ink-secondary whitespace-nowrap">
                            {item.category}
                          </td>
                          <td className="px-4 py-3.5 font-mono text-xs text-ink-secondary whitespace-nowrap">
                            {item.case_reference_number ?? '-'}
                          </td>
                          <td className="px-4 py-3.5 font-mono text-xs text-ink-secondary whitespace-nowrap tabular-nums">
                            {formatDateId(item.received_date)}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-ink-secondary max-w-[180px] truncate">
                            {item.location_name ?? <span className="text-ink-muted">Belum ditempatkan</span>}
                          </td>
                          <td className="px-4 py-3.5">
                            <StatusBadge status={item.management_status} />
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openDetail(item.id);
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-transparent px-2.5 py-1 text-xs font-semibold text-brand-blue transition group-hover:border-blue-200 group-hover:bg-blue-50/70"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Detail
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Bar */}
                <div className="flex items-center justify-between border-t border-slate-200/80 bg-slate-50/50 px-4 py-3 text-xs text-ink-secondary">
                  <span className="tabular-nums">
                    Menampilkan <strong>{items.length}</strong> dari <strong>{meta.total}</strong>{' '}
                    data • Halaman {meta.page} / {meta.total_pages}
                  </span>
                  <div className="flex gap-1.5">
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
        </>
      ) : (
        /* Antrean Verifikasi */
        <div className="card divide-y divide-slate-100">
          {queue.length === 0 ? (
            <EmptyState
              icon={<Check className="h-5 w-5" />}
              title="Antrean Verifikasi Kosong"
              subtitle="Seluruh pengajuan barang bukti saat ini sudah diperiksa."
            />
          ) : (
            queue.map((item) => (
              <div
                key={item.id}
                className="p-5 flex flex-wrap items-center justify-between gap-4 transition hover:bg-slate-50/70"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-xs font-bold text-navy">
                      {item.registration_code}
                    </span>
                    <StatusBadge status={item.management_status} />
                  </div>
                  <p className="text-sm font-semibold text-ink-primary">{item.name}</p>
                  <p className="text-xs text-ink-secondary">
                    {item.category} • Pencatat: {item.recorder_name ?? '-'} • Diterima:{' '}
                    <span className="font-mono">{formatDateId(item.received_date)}</span>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => openDetail(item.id)}
                    className="btn-secondary text-xs py-2"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Periksa
                  </button>
                  {isAdmin && (
                    <>
                      <button
                        type="button"
                        onClick={() => setReturnTarget(item)}
                        className="btn-secondary text-xs py-2 text-status-warning border-amber-200 hover:bg-amber-50"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Kembalikan
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleApprove(item)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-status-success px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-800"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Setujui
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Slide-Over Detail Inspector Drawer */}
      <DetailDrawer
        open={Boolean(detail)}
        title={detail?.name ?? ''}
        subtitle={detail ? `Kode Internal: ${detail.registration_code}` : undefined}
        badge={detail ? <StatusBadge status={detail.management_status} /> : undefined}
        onClose={() => setDetail(null)}
        footer={
          detail &&
          ((isAdmin && detail.management_status === 'MENUNGGU_VERIFIKASI') ||
            (canCreate &&
              ['DRAFT', 'PERLU_PERBAIKAN', 'TERVERIFIKASI'].includes(detail.management_status))) ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-ink-secondary">
                {detail.management_status === 'MENUNGGU_VERIFIKASI'
                  ? 'Keputusan verifikasi tercatat permanen di log audit.'
                  : detail.management_status === 'TERVERIFIKASI'
                    ? 'Data terverifikasi terkunci; perubahan melalui koreksi resmi.'
                    : 'Data belum terverifikasi dan siap diajukan ke Administrator.'}
              </span>
              <div className="flex flex-wrap gap-2">
                {canCreate &&
                  ['DRAFT', 'PERLU_PERBAIKAN'].includes(detail.management_status) &&
                  (isAdmin || detail.recorded_by === user?.id) && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={async () => {
                        setSubmitting(true);
                        try {
                          await api.submitEvidence(detail.id);
                          showToast('Barang bukti berhasil diajukan untuk verifikasi.');
                          await openDetail(detail.id);
                          loadData();
                        } catch (err) {
                          showToast(
                            err instanceof ApiError
                              ? err.message
                              : 'Gagal mengajukan verifikasi.',
                            'error',
                          );
                        } finally {
                          setSubmitting(false);
                        }
                      }}
                      className="btn-primary text-xs py-2"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Ajukan Verifikasi
                    </button>
                  )}
                {canCreate && detail.management_status === 'TERVERIFIKASI' && (
                  <button
                    type="button"
                    onClick={() => {
                      setCorrectionForm({
                        reason: '',
                        current_condition: detail.current_condition,
                        notes: detail.notes ?? '',
                      });
                      setCorrectionOpen(true);
                    }}
                    className="btn-secondary text-xs py-2"
                  >
                    <FileEdit className="h-3.5 w-3.5" />
                    Ajukan Koreksi
                  </button>
                )}
                {isAdmin && detail.management_status === 'MENUNGGU_VERIFIKASI' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setReturnTarget(detail)}
                      className="btn-secondary text-xs py-2 text-status-warning border-amber-200 hover:bg-amber-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Kembalikan
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleApprove(detail)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-status-success px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Setujui Verifikasi
                    </button>
                  </>
                )}
              </div>
            </div>
          ) : undefined
        }
      >
        {detail && (
          <div className="space-y-6">
            {/* Metadata & QR Side by Side */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-5">
              <dl className="sm:col-span-8 grid grid-cols-2 gap-x-4 gap-y-4 text-sm">
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Kategori
                  </dt>
                  <dd className="mt-0.5 font-medium text-ink-primary">{detail.category}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Ref. Perkara
                  </dt>
                  <dd className="mt-0.5 font-mono text-xs font-medium text-ink-primary">
                    {detail.case_reference_number ?? '-'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Tgl Penerimaan
                  </dt>
                  <dd className="mt-0.5 font-mono text-xs font-medium text-ink-primary">
                    {formatDateId(detail.received_date)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Kondisi Awal / Kini
                  </dt>
                  <dd className="mt-0.5 text-xs font-medium text-ink-primary">
                    {conditionLabel(detail.initial_condition)} /{' '}
                    {conditionLabel(detail.current_condition)}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Lokasi Penyimpanan Aktual
                  </dt>
                  <dd className="mt-0.5 font-medium text-ink-primary">
                    {detail.location_name ?? 'Belum ditempatkan'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Petugas Pencatat
                  </dt>
                  <dd className="mt-0.5 text-xs font-medium text-ink-primary">
                    {detail.recorder_name ?? '-'}
                  </dd>
                </div>
                {detail.verifier_name && (
                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                      Verifikator
                    </dt>
                    <dd className="mt-0.5 text-xs font-medium text-ink-primary">
                      {detail.verifier_name}
                      <span className="block font-mono text-[10px] text-ink-muted">
                        {formatDateTimeId(detail.verified_at)}
                      </span>
                    </dd>
                  </div>
                )}
              </dl>

              <div className="sm:col-span-4 flex flex-col items-center justify-center rounded-xl border border-slate-200/90 bg-slate-50/70 p-4">
                <div ref={qrContainerRef} className="rounded-lg bg-white p-2 border border-slate-200/70">
                  <QRCodeSVG value={detail.qr_token} size={104} />
                </div>
                <span className="mt-2 text-[11px] font-semibold text-ink-primary">
                  QR Identifikasi
                </span>
                <button
                  type="button"
                  onClick={handlePrintQrLabel}
                  className="mt-2 inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-navy hover:bg-slate-100"
                >
                  <Printer className="h-3 w-3" />
                  Cetak Label QR
                </button>
              </div>
            </div>

            {/* Description & Notes */}
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-4 text-sm space-y-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
                  Deskripsi Fisik
                </p>
                <p className="text-ink-primary leading-relaxed whitespace-pre-line">
                  {detail.description}
                </p>
              </div>
              {detail.notes && (
                <div className="border-t border-slate-200/70 pt-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
                    Catatan Tambahan
                  </p>
                  <p className="text-xs text-ink-secondary">{detail.notes}</p>
                </div>
              )}
            </div>

            {/* Private Storage Photos + Upload */}
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Dokumentasi Foto Privat ({detail.photos?.length ?? 0})
                </p>
                {canCreate && (
                  <>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingPhoto}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-brand-blue hover:bg-blue-50/60"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      {uploadingPhoto ? 'Mengunggah...' : 'Unggah Foto'}
                    </button>
                  </>
                )}
              </div>

              {!detail.photos || detail.photos.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-xs text-ink-muted">
                  Belum ada foto dokumentasi terunggah untuk barang bukti ini.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {detail.photos.map((p) => (
                    <a
                      key={p.id}
                      href={p.signed_url}
                      target="_blank"
                      rel="noreferrer"
                      className="group relative block overflow-hidden rounded-xl border border-slate-200 aspect-square bg-slate-100"
                    >
                      {p.signed_url && (
                        <img
                          src={p.signed_url}
                          alt={p.file_name}
                          className="h-full w-full object-cover transition duration-200 group-hover:scale-105"
                        />
                      )}
                    </a>
                  ))}
                </div>
              )}
            </div>

            {/* Correction Requests History & Admin Review */}
            {corrections.length > 0 && (
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-2.5">
                  Riwayat Pengajuan Koreksi ({corrections.length})
                </p>
                <div className="space-y-2.5">
                  {corrections.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <StatusBadge status={c.status} />
                        <span className="font-mono text-[11px] text-ink-muted">
                          {formatDateTimeId(c.created_at)}
                        </span>
                      </div>
                      <p className="font-medium text-ink-primary">Alasan: {c.reason}</p>
                      <pre className="rounded-md bg-slate-50 border border-slate-200/70 p-2 font-mono text-[11px] text-ink-secondary overflow-x-auto">
                        {JSON.stringify(c.proposed_changes, null, 2)}
                      </pre>
                      {isAdmin && c.status === 'MENUNGGU' && (
                        <div className="flex justify-end gap-2 pt-1">
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => handleReviewCorrection(c, 'DITOLAK')}
                            className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-status-danger hover:bg-red-100"
                          >
                            <X className="h-3.5 w-3.5" />
                            Tolak Koreksi
                          </button>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => handleReviewCorrection(c, 'DISETUJUI')}
                            className="inline-flex items-center gap-1 rounded-md bg-status-success px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-800"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Setujui Koreksi
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </DetailDrawer>

      {/* Modal Tambah Barang Bukti */}
      <Modal
        open={createOpen}
        title="Catat Barang Bukti Baru"
        subtitle="Kode registrasi internal dan token QR akan dihasilkan otomatis oleh server."
        onClose={() => setCreateOpen(false)}
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-ink-secondary mb-1">
                Nama Barang Bukti *
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="input-field"
                placeholder="Contoh: Laptop 14 inci abu-abu"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink-secondary mb-1">
                Kategori *
              </label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="input-field"
              >
                {EVIDENCE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink-secondary mb-1">
                Referensi Perkara
              </label>
              <input
                type="text"
                value={form.case_reference_number}
                onChange={(e) => setForm({ ...form, case_reference_number: e.target.value })}
                className="input-field font-mono text-xs"
                placeholder="REF-DEMO-2026-001"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink-secondary mb-1">
                Tanggal Penerimaan *
              </label>
              <input
                type="date"
                required
                value={form.received_date}
                onChange={(e) => setForm({ ...form, received_date: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink-secondary mb-1">
                Kondisi Awal *
              </label>
              <select
                value={form.initial_condition}
                onChange={(e) => setForm({ ...form, initial_condition: e.target.value })}
                className="input-field"
              >
                {EVIDENCE_CONDITIONS.map((c) => (
                  <option key={c} value={c}>
                    {conditionLabel(c)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink-secondary mb-1">
                Lokasi Penyimpanan
              </label>
              <select
                value={form.storage_location_id}
                onChange={(e) => setForm({ ...form, storage_location_id: e.target.value })}
                className="input-field"
              >
                <option value="">Belum ditempatkan</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.code} — {l.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1">
              Deskripsi Fisik / Ciri Khusus *
            </label>
            <textarea
              rows={3}
              required
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="input-field"
              placeholder="Jelaskan ciri fisik, jumlah unit, kelengkapan, kondisi segel..."
            />
          </div>

          <label className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs font-medium text-ink-primary cursor-pointer">
            <input
              type="checkbox"
              checked={form.submit_immediately}
              onChange={(e) => setForm({ ...form, submit_immediately: e.target.checked })}
              className="rounded border-slate-300 text-navy"
            />
            <span>Langsung ajukan ke antrean verifikasi Administrator</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="btn-secondary">
              Batal
            </button>
            <button type="submit" disabled={submitting} className="btn-primary">
              {submitting ? 'Menyimpan...' : 'Simpan Barang Bukti'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Kembalikan untuk Perbaikan */}
      <Modal
        open={Boolean(returnTarget)}
        title={`Kembalikan ${returnTarget?.registration_code ?? ''}`}
        subtitle="Status data akan berubah menjadi Perlu Perbaikan dan dikembalikan ke petugas."
        onClose={() => {
          setReturnTarget(null);
          setReturnReason('');
        }}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleReturn} className="space-y-4">
          <textarea
            rows={3}
            required
            value={returnReason}
            onChange={(e) => setReturnReason(e.target.value)}
            className="input-field"
            placeholder="Tuliskan bagian data atau foto dokumentasi yang perlu diperbaiki..."
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setReturnTarget(null);
                setReturnReason('');
              }}
              className="btn-secondary"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center rounded-lg bg-status-warning px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-800"
            >
              Kembalikan Data
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Ajukan Koreksi Data Terverifikasi */}
      <Modal
        open={correctionOpen}
        title={`Ajukan Koreksi — ${detail?.registration_code ?? ''}`}
        subtitle="Perubahan barang bukti terverifikasi harus melalui persetujuan Administrator."
        onClose={() => setCorrectionOpen(false)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSubmitCorrection} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1">
              Alasan Koreksi *
            </label>
            <textarea
              rows={2}
              required
              value={correctionForm.reason}
              onChange={(e) => setCorrectionForm({ ...correctionForm, reason: e.target.value })}
              className="input-field"
              placeholder="Jelaskan alasan pengajuan koreksi..."
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1">
              Usulan Kondisi Baru
            </label>
            <select
              value={correctionForm.current_condition}
              onChange={(e) =>
                setCorrectionForm({ ...correctionForm, current_condition: e.target.value })
              }
              className="input-field"
            >
              {EVIDENCE_CONDITIONS.map((c) => (
                <option key={c} value={c}>
                  {conditionLabel(c)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1">
              Usulan Catatan Baru
            </label>
            <textarea
              rows={2}
              value={correctionForm.notes}
              onChange={(e) => setCorrectionForm({ ...correctionForm, notes: e.target.value })}
              className="input-field"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCorrectionOpen(false)} className="btn-secondary">
              Batal
            </button>
            <button type="submit" disabled={submitting} className="btn-primary">
              {submitting ? 'Mengirim...' : 'Kirim Pengajuan'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
