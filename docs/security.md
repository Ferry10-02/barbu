# Desain Keamanan Aplikasi — SI-BARBU

## Kontrol Keamanan yang Diimplementasikan

1. **Pemisahan Kunci & Rahasia (Least Privilege):**
   - `SUPABASE_SECRET_KEY` hanya berada di `backend/.env` (tercantum di `.gitignore`) dan tidak pernah disertakan pada aplikasi Flutter Android maupun Flutter Web.
   - Tidak ada pendaftaran publik (public self-signup dinonaktifkan); akun Admin pertama dibuat lewat skrip CLI `bootstrap:admin` di server.

2. **Autentikasi & Otorisasi Tepercaya:**
   - Backend memverifikasi Bearer JWT menggunakan JWKS Supabase (`SUPABASE_JWKS_URL`) dengan fallback `supabase.auth.getUser(token)`.
   - Peran (`petugas`, `admin`, `pimpinan`) dan status `is_active` selalu diambil dari tabel `public.profiles` di server — klaim peran dari sisi klien tidak pernah dipercaya.
   - RBAC ditegakkan berlapis di middleware Express (`requireRole`) **dan** di Row Level Security (RLS) PostgreSQL.

3. **Perlindungan Integritas Data & Anti-IDOR:**
   - Petugas hanya dapat mengakses dan mengedit barang bukti yang ia catat sendiri atau yang terkait dengan perpindahannya.
   - Data berstatus `TERVERIFIKASI` terkunci dari `PATCH` langsung (HTTP `409 Conflict`) dan hanya dapat dikoreksi melalui mekanisme pengajuan koreksi resmi yang ditinjau Admin.
   - Perpindahan ganda dan konfirmasi ganda dicegah melalui row-level lock (`SELECT ... FOR UPDATE`) serta partial unique index `uq_evidence_active_transfer`.

4. **Penyimpanan Foto Privat & Validasi Upload:**
   - Bucket `evidence-photos` dikonfigurasi `public = FALSE`.
   - Upload hanya menerima `image/jpeg`, `image/png`, `image/webp` dengan batas maksimal 5 MB dan nama file disanitasi menggunakan UUID.
   - Foto hanya diakses melalui Signed URL berjangka pendek (15 menit) setelah pemeriksaan hak akses.

5. **Perlindungan Web & API:**
   - Header keamanan `helmet`, pembatasan body JSON `1mb`, CORS berbasis allowlist di production, rate limiter umum dan khusus autentikasi, validasi skema ketat menggunakan `zod`, proteksi CSV Formula Injection, dan request logger yang tidak pernah mencatat token atau password.
   - Tabel `audit_logs` dan `verification_records` diproteksi trigger database serta penolakan eksplisit `403 AUDIT_IMMUTABLE` di REST API.

6. **Keamanan QR Code:**
   - QR code hanya menyandikan `qr_token` heksadesimal acak 32 karakter — tidak memuat nama pemilik, nomor perkara sensitif, atau informasi pribadi.

## Kesiapan Sebelum Penggunaan Operasional Resmi

Prototipe ini dibuat untuk keperluan akademik. Sebelum dipertimbangkan untuk penggunaan nyata di lingkungan penegakan hukum, organisasi wajib melaksanakan:
- Audit keamanan independen (penetration testing & code review).
- Evaluasi kesesuaian SOP internal lembaga dan klasifikasi kerahasiaan data.
- Penyediaan infrastruktur resmi/terkelola (bukan paket gratis publik) dengan SLA, enkripsi backup teruji, disaster recovery, dan retensi log hukum.
- Penerapan HTTPS end-to-end dengan sertifikat valid serta manajemen rotasi kunci/kredensial terpusat.
