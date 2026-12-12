# Arsitektur Sistem SI-BARBU

**SI-BARBU** (*Sistem Informasi Pendataan dan Pengelolaan Barang Bukti*) dibangun menggunakan arsitektur **monorepo terpisah** yang memisahkan lapisan klien Android, klien Web Admin, layanan Backend REST API, dan lapisan Database/Storage Supabase.

> **Disclaimer Akademik:** SI-BARBU adalah prototipe akademik dan belum disetujui atau digunakan secara resmi oleh instansi Kejaksaan mana pun. Seluruh data pengembangan bersifat sintetis.

## Diagram Arsitektur Tingkat Tinggi

```mermaid
flowchart LR
    Mobile["Flutter Android App (Dart)\n(mobile/)\nRiverpod + GoRouter + Dio\nCamera & QR Scanner"]
    Web["React Web Admin (TypeScript)\n(web/)\nVite + Tailwind CSS + Recharts\nQR View + CSV/PDF Export"]
    Backend["Node.js + Express + TypeScript\n(backend/)\nJWKS Auth + RBAC + Zod\nHelmet + Rate Limit + Swagger"]
    Auth["Supabase Auth\n(JWT / JWKS)"]
    DB["Supabase PostgreSQL\n(RLS + Transactional RPC\n+ Immutable Audit Logs)"]
    Storage["Supabase Storage\n(Bucket Privat: evidence-photos)"]

    Mobile -->|HTTPS JSON REST /api/v1| Backend
    Web -->|HTTPS JSON REST /api/v1| Backend
    Backend -->|Verifikasi JWT & Manajemen User| Auth
    Backend -->|Query & RPC Transaksional| DB
    Backend -->|Upload & Signed URL Privat| Storage
```

## Prinsip Desain Utama

1. **Zero Secret di Frontend:** Aplikasi Flutter Android dan Flutter Web tidak pernah menyimpan `SUPABASE_SECRET_KEY` atau `service_role` key dan tidak memiliki akses admin langsung ke PostgreSQL.
2. **Backend sebagai Policy Enforcement Point:** Setiap operasi kritis (verifikasi, perpindahan, manajemen pengguna, ekspor laporan, penandatanganan URL foto) diverifikasi melalui Bearer JWT + profil tepercaya di database + kontrol peran (RBAC).
3. **Konsistensi Transaksional:** Operasi verifikasi (`verify_evidence_tx`), perpindahan (`create_transfer_tx`, `confirm_transfer_tx`, `reject_transfer_tx`), dan koreksi data terverifikasi (`review_correction_tx`) menggunakan fungsi transaksional PostgreSQL dengan row-level locking (`FOR UPDATE`).
4. **Satu Backend untuk Dua Klien:** Data yang dicatat dari Android langsung tersimpan di PostgreSQL dan muncul secara konsisten pada antrean verifikasi Web Admin.
5. **Zona Waktu & Format Lokal:** Seluruh timestamp disimpan sebagai `TIMESTAMPTZ` (UTC) di PostgreSQL dan diformat ke zona waktu `Asia/Jakarta` (WIB) dengan format tanggal `dd/MM/yyyy`.
