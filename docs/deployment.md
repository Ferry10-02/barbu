# Panduan Deployment Gratis (Prototipe & Demonstrasi) — SI-BARBU

Dokumen ini merinci opsi hosting gratis untuk kebutuhan **pengembangan dan demonstrasi akademik**. Ketentuan, kuota, dan kebijakan sleep setiap penyedia dapat berubah sewaktu-waktu — selalu periksa halaman harga resmi penyedia sebelum deployment.

## Rekomendasi Arsitektur Deployment Gratis

| Komponen | Opsi Gratis | Catatan Kuota & Batasan |
|---|---|---|
| Database & Auth & Storage | **Supabase Free** | Database PostgreSQL 500 MB, Storage 1 GB, proyek dapat *paused* setelah ~7 hari tidak aktif. |
| Backend Node.js API | **Render Free Web Service** atau **Koyeb / Railway Free Trial** | Render Free mendukung Node.js persisten, namun mengalami *cold start / spin down* setelah ~15 menit idle (permintaan pertama melambat ~30–50 detik). |
| Flutter Web Admin | **Cloudflare Pages**, **Netlify**, atau **Vercel** | Hosting statis untuk folder `apps/admin_web/build/web`. Gratis dengan HTTPS otomatis dan SPA redirect (`/* -> /index.html`). |
| Flutter Android | **APK Build Lokal / GitHub Releases** | Distribusi APK langsung ke perangkat uji fisik Android. |

## Pemisahan Environment Development vs Production

- **Development:**
  - `NODE_ENV=development`
  - `CORS_ORIGINS=http://localhost:8080,http://127.0.0.1:8080`
  - Mobile: `--dart-define=API_BASE_URL=http://<IP_LAN_PC>:4000/api/v1`
  - Web: `--dart-define=API_BASE_URL=http://localhost:4000/api/v1`
- **Production (Demo Publik):**
  - `NODE_ENV=production`
  - `CORS_ORIGINS=https://admin-sibarbu.pages.dev` (domain exact web admin Anda)
  - Semua komunikasi wajib menggunakan **HTTPS**.
  - Mobile & Web di-build dengan `--dart-define=API_BASE_URL=https://<domain-backend-anda>/api/v1`.

## Cara Build Produksi (Windows PowerShell)

### Backend publik dengan URL tetap (Render)

File `render.yaml` di root menyiapkan backend Node.js untuk Render. Hubungkan repository ini ke Render dan buat Blueprint dari file tersebut. Saat diminta, masukkan `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, dan `SUPABASE_SECRET_KEY` dari environment backend. Jangan masukkan secret key ke aplikasi mobile. Render akan memberikan hostname HTTPS tetap.

Build aplikasi mobile dengan hostname dari Render:

```powershell
cd d:\Sibarbu\mobile
flutter build apk --release --dart-define=API_BASE_URL=https://<hostname-render-anda>/api/v1
```

APK tersebut memakai hostname yang sama meskipun HP berpindah jaringan. Build ulang hanya diperlukan jika hostname API berubah.

### 1. Build Backend
```powershell
cd d:\Sibarbu\backend
npm.cmd install
npm.cmd run build
npm.cmd start
```

### 2. Build Web Admin (React + Vite)
```powershell
cd d:\Sibarbu\web
$env:VITE_API_BASE_URL="https://API-ANDA.example.com/api/v1"
npm.cmd run build
```
Unggah isi folder `d:\Sibarbu\web\dist` ke Cloudflare Pages / Netlify / Vercel. Tambahkan file `_redirects` berisi `/* /index.html 200` agar SPA routing React Router bekerja saat halaman di-refresh.

### 3. Build Android APK (Flutter / Dart)
```powershell
cd d:\Sibarbu\mobile
flutter build apk --release --dart-define=API_BASE_URL=https://API-ANDA.example.com/api/v1
```
File APK dihasilkan di: `d:\Sibarbu\mobile\build\app\outputs\flutter-apk\app-release.apk`.

## Batasan Penggunaan Operasional Nyata

Layanan gratis **tidak layak** untuk pengelolaan barang bukti nyata karena adanya batasan *inactivity pause*, *cold start*, ketiadaan jaminan backup otomatis harian, dan lokasi server publik. Untuk lingkungan operasional resmi diperlukan server terdedikasi/cloud berlisensi instansi, prosedur backup terenkripsi, audit keamanan resmi, serta persetujuan SOP lembaga.
