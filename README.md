# SI-BARBU — Sistem Informasi Pendataan dan Pengelolaan Barang Bukti

Aplikasi prototipe akademik pengelolaan barang bukti dengan struktur folder root yang terpisah rapi:
- **`backend/`** — REST API Node.js + Express + TypeScript + Zod + Helmet + Swagger
- **`web/`** — Web Admin berbasis **React + TypeScript + Vite + Tailwind CSS + Recharts**
- **`mobile/`** — Aplikasi Android berbasis **Flutter (Dart) + Riverpod + GoRouter + Dio + QR Scanner**
- **`supabase/`** — Migrasi SQL PostgreSQL (`001`–`006`), RLS, fungsi transaksional, & seed sintetis
- **`docs/`** — Dokumentasi arsitektur, database ERD, REST API, keamanan, pengujian, & deployment

> **Catatan:** Aplikasi ini adalah prototipe akademik dengan data sintetis dan belum disetujui atau digunakan secara resmi oleh instansi Kejaksaan mana pun.

## Struktur Folder

```text
SI-BARBU/
├── backend/       # Khusus Backend REST API (Node.js + Express + TypeScript)
├── web/           # Khusus Web Admin (React + TypeScript + Vite + Tailwind CSS)
├── mobile/        # Khusus Aplikasi Android (Flutter / Dart)
├── supabase/      # Migrasi SQL PostgreSQL & Seed
├── docs/          # Dokumentasi Teknis
├── .env.example
├── .gitignore
└── README.md
```

## Cara Menjalankan (Windows PowerShell)

### 1. Backend (`backend/`)
```powershell
cd d:\Sibarbu\backend
npm.cmd install
npm.cmd run build
npm.cmd start
```
- API Health: `http://localhost:4000/api/v1/health`
- Swagger Docs: `http://localhost:4000/api/v1/docs`

### 2. Web Admin React (`web/`)
```powershell
cd d:\Sibarbu\web
npm.cmd install
npm.cmd run dev
```
- Buka di browser: `http://localhost:5173`

### 3. Mobile Android Flutter / Dart (`mobile/`)
- **Via Kabel USB (`adb reverse`, direkomendasikan — bebas firewall):**
```powershell
& D:\Android\Sdk\platform-tools\adb.exe reverse tcp:4000 tcp:4000
cd d:\Sibarbu\mobile
flutter pub get
flutter run --dart-define=API_BASE_URL=http://127.0.0.1:4000/api/v1
```
- **Via Emulator Android:**
```powershell
cd d:\Sibarbu\mobile
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:4000/api/v1
```

## Pengujian & Build Produksi

```powershell
# Backend
cd d:\Sibarbu\backend
npm.cmd run build
npm.cmd test

# Web Admin (React)
cd d:\Sibarbu\web
npm.cmd run build
npm.cmd test

# Mobile Android (Flutter / Dart)
cd d:\Sibarbu\mobile
flutter analyze
flutter test
flutter build apk --release --dart-define=API_BASE_URL=https://<DOMAIN_API>/api/v1
```

## Dokumentasi Lengkap

- [Arsitektur Sistem](docs/architecture.md)
- [Database & ERD](docs/database.md)
- [Spesifikasi REST API](docs/api.md)
- [Desain Keamanan](docs/security.md)
- [Panduan Pengujian](docs/testing.md)
- [Deployment Gratis & Kesiapan Operasional](docs/deployment.md)
