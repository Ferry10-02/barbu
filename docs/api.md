# Dokumentasi REST API — SI-BARBU (`/api/v1`)

Dokumentasi interaktif OpenAPI/Swagger tersedia otomatis saat backend berjalan di:
`http://localhost:4000/api/v1/docs` (JSON spec: `/api/v1/openapi.json`).

## Konvensi Respons

### Sukses
```json
{
  "success": true,
  "message": "Daftar barang bukti berhasil dimuat.",
  "data": [],
  "meta": { "page": 1, "limit": 15, "total": 42, "total_pages": 3 }
}
```

### Error
```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Akses ditolak. Peran 'petugas' tidak memiliki kewenangan untuk tindakan ini."
  }
}
```

## Daftar Endpoint

| Grup | Method | Endpoint | Peran Diizinkan | Keterangan |
|---|---|---|---|---|
| System | `GET` | `/api/v1/health` | Publik | Status layanan, waktu WIB, & koneksi database |
| Auth | `POST` | `/api/v1/auth/login` | Publik (rate limited) | Login Supabase Auth + cek profil aktif |
| Auth | `POST` | `/api/v1/auth/refresh` | Publik (rate limited) | Perbarui access token |
| Auth | `GET` | `/api/v1/auth/me` | Semua peran aktif | Profil & peran pengguna tepercaya |
| Auth | `GET` | `/api/v1/auth/notifications` | Semua peran aktif | Notifikasi operasional nyata |
| Evidence | `GET` | `/api/v1/evidence` | Semua peran aktif | Pencarian, filter, sorting, pagination |
| Evidence | `POST` | `/api/v1/evidence` | `petugas`, `admin` | Daftar barang bukti baru |
| Evidence | `GET` | `/api/v1/evidence/qr/:token` | Semua peran aktif | Validasi QR token & buka detail sesuai RBAC |
| Evidence | `GET` | `/api/v1/evidence/:id` | Sesuai kewenangan | Detail barang + signed URL foto privat |
| Evidence | `PATCH` | `/api/v1/evidence/:id` | `petugas`, `admin` | Ubah data (hanya `DRAFT` / `PERLU_PERBAIKAN`) |
| Evidence | `POST` | `/api/v1/evidence/:id/submit` | `petugas`, `admin` | Ajukan barang bukti ke verifikasi |
| Evidence | `GET` | `/api/v1/evidence/:id/history` | Sesuai kewenangan | Riwayat verifikasi, perpindahan, koreksi, audit |
| Evidence | `POST` | `/api/v1/evidence/:id/photos` | `petugas`, `admin` | Upload foto privat (JPG/PNG/WEBP, maks 5 MB) |
| Evidence | `GET` | `/api/v1/evidence/:id/photos/:photoId/signed-url` | Sesuai kewenangan | Signed URL foto berlaku 15 menit |
| Evidence | `POST` | `/api/v1/evidence/:id/corrections` | `petugas`, `admin` | Ajukan koreksi resmi untuk data terverifikasi |
| Evidence | `POST` | `/api/v1/evidence/:id/corrections/:correctionId/review` | `admin` | Setujui/tolak pengajuan koreksi |
| Verification | `GET` | `/api/v1/verifications` | `admin`, `pimpinan` | Antrean barang menunggu verifikasi |
| Verification | `POST` | `/api/v1/evidence/:id/verify` | `admin` | Setujui verifikasi (transaksional) |
| Verification | `POST` | `/api/v1/evidence/:id/request-correction` | `admin` | Kembalikan data untuk perbaikan dengan alasan |
| Locations | `GET` | `/api/v1/locations` | Semua peran aktif | Daftar lokasi penyimpanan |
| Locations | `POST` | `/api/v1/locations` | `admin` | Tambah lokasi penyimpanan |
| Locations | `PATCH` | `/api/v1/locations/:id` | `admin` | Ubah/nonaktifkan lokasi penyimpanan |
| Transfers | `GET` | `/api/v1/transfers` | Semua peran aktif | Daftar perpindahan & serah terima |
| Transfers | `POST` | `/api/v1/transfers` | `petugas`, `admin` | Ajukan perpindahan (transaksional, cegah ganda) |
| Transfers | `POST` | `/api/v1/transfers/:id/confirm` | Penerima / `admin` | Konfirmasi serah terima (pindah lokasi atomik) |
| Transfers | `POST` | `/api/v1/transfers/:id/reject` | Penerima / `admin` | Tolak perpindahan (lokasi asal tetap) |
| Transfers | `POST` | `/api/v1/transfers/:id/cancel` | Pengaju / `admin` | Batalkan pengajuan perpindahan |
| Cases | `GET` | `/api/v1/cases` | Semua peran aktif | Daftar referensi perkara |
| Cases | `POST` | `/api/v1/cases` | `petugas`, `admin` | Tambah referensi perkara |
| Cases | `PATCH` | `/api/v1/cases/:id` | `admin` | Ubah referensi perkara |
| Users | `GET` | `/api/v1/users` | `admin` | Daftar akun pengguna |
| Users | `GET` | `/api/v1/users/directory` | Semua peran aktif | Direktori minimal pengguna aktif (serah terima) |
| Users | `POST` | `/api/v1/users` | `admin` | Buat akun pengguna baru via Supabase Admin API |
| Users | `PATCH` | `/api/v1/users/:id/status` | `admin` | Aktifkan/nonaktifkan akun |
| Users | `PATCH` | `/api/v1/users/:id/role` | `admin` | Ubah peran pengguna |
| Reports | `GET` | `/api/v1/reports/summary` | Semua peran aktif | Statistik dashboard dari database |
| Reports | `GET` | `/api/v1/reports/evidence` | Semua peran aktif | Laporan barang bukti terfilter & terpaginasi |
| Reports | `GET` | `/api/v1/reports/evidence.csv` | `admin`, `pimpinan` | Unduh CSV (anti CSV-injection) |
| Reports | `GET` | `/api/v1/reports/evidence.pdf` | `admin`, `pimpinan` | Unduh PDF dengan header resmi & waktu WIB |
| Audit | `GET` | `/api/v1/audit-logs` | `admin`, `pimpinan` | Daftar jejak audit (immutable, mutasi ditolak 403) |
