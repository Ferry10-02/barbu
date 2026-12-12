# Panduan & Cakupan Pengujian — SI-BARBU

## 1. Pengujian Backend (Vitest + Supertest)

File: `backend/tests/api.test.ts`

Skenario yang diuji secara otomatis:
- Health endpoint (`/api/v1/health`).
- Login berhasil dan login gagal (401).
- Token kosong atau tidak valid ditolak (401).
- Pengguna berstatus tidak aktif ditolak saat login dan saat memanggil endpoint (403 `ACCOUNT_INACTIVE`).
- RBAC: Petugas ditolak memanggil endpoint Admin (`/users`, `/audit-logs`, `/verify`, ekspor CSV); Pimpinan ditolak membuat barang bukti (403).
- Validasi Zod menolak input wajib kosong (400 `VALIDATION_ERROR`).
- Kode registrasi ganda ditolak (409 `DUPLICATE_RECORD`).
- Pencarian, filter kategori, sorting, dan pagination berjalan akurat.
- Upload file bukan gambar (`text/plain`) ditolak (400); upload JPEG valid berhasil (201).
- Akses foto privat tanpa token (401) dan lintas petugas/IDOR (403) ditolak; Admin berhak memperoleh signed URL (200).
- Alur end-to-end: Petugas input -> muncul di antrean verifikasi Admin -> QR lookup valid -> Admin verifikasi -> data terverifikasi terkunci dari edit diam-diam (409) -> ajukan perpindahan -> lokasi belum berubah sebelum konfirmasi -> konfirmasi pertama berhasil & lokasi berpindah -> konfirmasi kedua ditolak (400).
- Audit log tercatat dan upaya `DELETE /api/v1/audit-logs/:id` ditolak (403 `AUDIT_IMMUTABLE`).
- Laporan summary, ekspor CSV, dan ekspor PDF sesuai filter dan hak akses.

Jalankan di Windows PowerShell:
```powershell
cd d:\Sibarbu\backend
npm.cmd run build
npm.cmd test
```

## 2. Pengujian Flutter Android (`apps/mobile`)

File: `apps/mobile/test/widget_test.dart`
- Unit test format tanggal Indonesia `dd/MM/yyyy` dan konversi zona waktu `Asia/Jakarta` (WIB).
- Widget test halaman Login (label Bahasa Indonesia & validasi field wajib).
- Widget test komponen `StatusBadge` dan `ErrorRetryView` (tampilan kesalahan jaringan yang ramah dengan tombol Coba Lagi).

Jalankan di Windows PowerShell:
```powershell
cd d:\Sibarbu\apps\mobile
flutter analyze
flutter test
```

## 3. Pengujian Flutter Web Admin (`apps/admin_web`)

File: `apps/admin_web/test/widget_test.dart`
- Unit test formatter tanggal & status Bahasa Indonesia.
- Widget test responsivitas `WebLoginPage` pada layar desktop (`1440x900`) dan layar kecil (`480x800`) tanpa overflow.
- Widget test `AdminShell`: menampilkan sidebar desktop pada layar lebar (`1280x800`) dan otomatis berganti menjadi tombol menu Drawer pada layar sempit (`640x800`).

Jalankan di Windows PowerShell:
```powershell
cd d:\Sibarbu\apps\admin_web
flutter analyze
flutter test
flutter build web --no-tree-shake-icons
```
