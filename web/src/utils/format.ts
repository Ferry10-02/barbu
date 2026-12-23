const JAKARTA_TZ = 'Asia/Jakarta';

export const EVIDENCE_CATEGORIES = [
  'Elektronik',
  'Dokumen & Surat',
  'Kendaraan',
  'Uang Tunai & Berharga',
  'Narkotika & Obat Terlarang',
  'Barang Lainnya',
];

export const EVIDENCE_CONDITIONS = [
  'BAIK',
  'RUSAK_RINGAN',
  'RUSAK_BERAT',
  'TERSEGEL',
  'BUTUH_PERAWATAN',
];

export const MANAGEMENT_STATUSES = [
  'DRAFT',
  'MENUNGGU_VERIFIKASI',
  'PERLU_PERBAIKAN',
  'TERVERIFIKASI',
  'DALAM_PERPINDAHAN',
  'DIKEMBALIKAN',
  'DIMUSNAHKAN',
  'SELESAI',
];

export function formatDateId(raw?: string | null): string {
  if (!raw) return '-';
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split('-');
    return `${d}/${m}/${y}`;
  }
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return raw;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: JAKARTA_TZ,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(dt);
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  return `${day}/${month}/${year}`;
}

export function formatDateTimeId(raw?: string | null): string {
  if (!raw) return '-';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return raw;
  const datePart = formatDateId(raw);
  const timePart = new Intl.DateTimeFormat('en-GB', {
    timeZone: JAKARTA_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(dt);
  return `${datePart} ${timePart} WIB`;
}

export function statusLabel(status: string): string {
  const map: Record<string, string> = {
    DRAFT: 'Draf',
    MENUNGGU_VERIFIKASI: 'Menunggu Verifikasi',
    PERLU_PERBAIKAN: 'Perlu Perbaikan',
    TERVERIFIKASI: 'Terverifikasi',
    DALAM_PERPINDAHAN: 'Dalam Perpindahan',
    DIKEMBALIKAN: 'Dikembalikan',
    DIMUSNAHKAN: 'Dimusnahkan',
    SELESAI: 'Selesai',
    DIAJUKAN: 'Diajukan',
    MENUNGGU_KONFIRMASI: 'Menunggu Konfirmasi',
    MENUNGGU: 'Menunggu',
    DISETUJUI: 'Disetujui',
    DITOLAK: 'Ditolak',
    DIBATALKAN: 'Dibatalkan',
    AKTIF: 'Aktif',
    NONAKTIF: 'Nonaktif',
    PROSES_SIDANG: 'Proses Sidang',
    INKRACHT: 'Inkracht',
    ARSIP: 'Arsip',
  };
  return map[status] ?? status;
}

export function conditionLabel(condition: string): string {
  const map: Record<string, string> = {
    BAIK: 'Baik',
    RUSAK_RINGAN: 'Rusak Ringan',
    RUSAK_BERAT: 'Rusak Berat',
    TERSEGEL: 'Tersegel',
    BUTUH_PERAWATAN: 'Butuh Perawatan',
  };
  return map[condition] ?? condition;
}

export function roleLabel(role: string): string {
  const map: Record<string, string> = {
    admin: 'Administrator',
    pimpinan: 'Pimpinan',
    petugas: 'Petugas',
  };
  return map[role] ?? role;
}
