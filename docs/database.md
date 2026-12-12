# Arsitektur Database & ERD — SI-BARBU

Database menggunakan **Supabase PostgreSQL 15+** dengan 5 skrip migrasi berurutan di folder `supabase/migrations/`:

1. `001_initial_schema.sql` — Skema 10 tabel utama & referensi, sequence kode registrasi, dan bucket storage privat `evidence-photos`.
2. `002_indexes_constraints.sql` — Trigger `updated_at`, indeks pencarian/relasi, serta partial unique index `uq_evidence_active_transfer` untuk mencegah perpindahan aktif ganda.
3. `003_rls_policies.sql` — Row Level Security (RLS) least privilege pada seluruh tabel dan `storage.objects`.
4. `004_audit_functions.sql` — Trigger proteksi immutability untuk `audit_logs` dan `verification_records` (menolak `UPDATE`/`DELETE`), serta helper `write_audit_log`.
5. `005_transaction_functions.sql` — Fungsi RPC transaksional (`generate_evidence_registration_code`, `verify_evidence_tx`, `create_transfer_tx`, `confirm_transfer_tx`, `reject_transfer_tx`, `review_correction_tx`).

## Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    PROFILES ||--o{ EVIDENCE_ITEMS : "mencatat / memverifikasi"
    PROFILES ||--o{ EVIDENCE_PHOTOS : "mengunggah"
    PROFILES ||--o{ EVIDENCE_TRANSFERS : "menyerahkan / menerima"
    PROFILES ||--o{ VERIFICATION_RECORDS : "memutuskan"
    PROFILES ||--o{ AUDIT_LOGS : "pelaku"
    EVIDENCE_CATEGORIES ||--o{ EVIDENCE_ITEMS : "mengkategorikan"
    STORAGE_LOCATIONS ||--o{ EVIDENCE_ITEMS : "menyimpan"
    STORAGE_LOCATIONS ||--o{ EVIDENCE_TRANSFERS : "asal / tujuan"
    CASES ||--o{ EVIDENCE_ITEMS : "mengaitkan"
    EVIDENCE_ITEMS ||--o{ EVIDENCE_PHOTOS : "memiliki"
    EVIDENCE_ITEMS ||--o{ EVIDENCE_TRANSFERS : "berpindah"
    EVIDENCE_ITEMS ||--o{ VERIFICATION_RECORDS : "diverifikasi"
    EVIDENCE_ITEMS ||--o{ EVIDENCE_CORRECTION_REQUESTS : "dikoreksi"

    PROFILES {
        uuid id PK
        varchar nip UK
        varchar full_name
        varchar email UK
        varchar role
        boolean is_active
    }
    CASES {
        uuid id PK
        varchar case_reference_number UK
        varchar title
        varchar status
    }
    STORAGE_LOCATIONS {
        uuid id PK
        varchar code UK
        varchar name
        varchar building
        varchar room
        int capacity
    }
    EVIDENCE_ITEMS {
        uuid id PK
        varchar registration_code UK
        varchar qr_token UK
        varchar name
        varchar category
        date received_date
        varchar management_status
        uuid storage_location_id FK
        uuid case_id FK
        uuid recorded_by FK
    }
    EVIDENCE_PHOTOS {
        uuid id PK
        uuid evidence_id FK
        text storage_path UK
        varchar mime_type
        int file_size_bytes
    }
    EVIDENCE_TRANSFERS {
        uuid id PK
        uuid evidence_id FK
        uuid from_location_id FK
        uuid to_location_id FK
        varchar status
    }
    VERIFICATION_RECORDS {
        uuid id PK
        uuid evidence_id FK
        varchar action
        varchar previous_status
        varchar new_status
        uuid actor_id FK
    }
    AUDIT_LOGS {
        uuid id PK
        uuid actor_id FK
        varchar action
        varchar entity_type
        uuid entity_id
        jsonb before_data
        jsonb after_data
    }
```

## Kebijakan Integritas & Retensi

- Seluruh foreign key menggunakan `ON DELETE RESTRICT` agar riwayat bukti, perpindahan, dan audit tidak hilang secara tidak sengaja.
- Kode registrasi internal (`BRB-YYYY-XXXXXX`) dihasilkan dari PostgreSQL sequence `evidence_registration_seq` di sisi server dan bukan pengganti nomor resmi perkara lembaga.
- `qr_token` adalah string heksadesimal acak 32 karakter (128-bit) yang tidak memuat nama tersangka, nomor perkara rahasia, atau informasi sensitif apa pun.
