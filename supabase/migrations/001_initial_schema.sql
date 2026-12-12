-- ==============================================================================
-- SI-BARBU Migration 001: Initial Schema
-- Sistem Informasi Pendataan dan Pengelolaan Barang Bukti
-- PostgreSQL / Supabase
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Sequence untuk nomor registrasi internal barang bukti (independen dari perangkat klien)
CREATE SEQUENCE IF NOT EXISTS public.evidence_registration_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

-- ------------------------------------------------------------------------------
-- 1. PROFILES (Terhubung ke auth.users di Supabase Auth)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
    nip VARCHAR(30) UNIQUE,
    full_name VARCHAR(150) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    role VARCHAR(20) NOT NULL DEFAULT 'petugas'
        CHECK (role IN ('petugas', 'admin', 'pimpinan')),
    unit_kerja VARCHAR(150) NOT NULL DEFAULT 'Bidang Pemulihan Aset dan Pengelolaan Barang Bukti',
    phone VARCHAR(30),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.profiles IS 'Profil pengguna SI-BARBU dan peran RBAC tepercaya.';

-- ------------------------------------------------------------------------------
-- 2. EVIDENCE_CATEGORIES (Tabel referensi kategori barang bukti)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.evidence_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(30) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.evidence_categories IS 'Master kategori barang bukti yang dapat dikonfigurasi sesuai SOP.';

-- ------------------------------------------------------------------------------
-- 3. STORAGE_LOCATIONS (Lokasi penyimpanan fisik)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.storage_locations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(40) NOT NULL UNIQUE,
    name VARCHAR(150) NOT NULL,
    building VARCHAR(100) NOT NULL,
    room VARCHAR(100) NOT NULL,
    rack VARCHAR(100),
    capacity INTEGER NOT NULL DEFAULT 100 CHECK (capacity >= 0),
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.storage_locations IS 'Master lokasi penyimpanan barang bukti (gedung, ruang, rak).';

-- ------------------------------------------------------------------------------
-- 4. CASES (Referensi perkara yang diizinkan untuk pengaitan barang bukti)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.cases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_reference_number VARCHAR(100) NOT NULL UNIQUE,
    title VARCHAR(255) NOT NULL,
    case_type VARCHAR(80) NOT NULL DEFAULT 'Pidana Umum',
    status VARCHAR(40) NOT NULL DEFAULT 'AKTIF'
        CHECK (status IN ('AKTIF', 'PROSES_SIDANG', 'INKRACHT', 'SELESAI', 'ARSIP')),
    handling_unit VARCHAR(150) NOT NULL DEFAULT 'Tindak Pidana Umum',
    notes TEXT,
    created_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.cases IS 'Referensi perkara non-sensitif yang diizinkan untuk relasi barang bukti.';

-- ------------------------------------------------------------------------------
-- 5. EVIDENCE_ITEMS (Data utama barang bukti)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.evidence_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    registration_code VARCHAR(50) NOT NULL UNIQUE,
    qr_token VARCHAR(64) NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(16), 'hex'),
    name VARCHAR(200) NOT NULL,
    category VARCHAR(100) NOT NULL,
    category_id UUID REFERENCES public.evidence_categories(id) ON DELETE RESTRICT,
    description TEXT NOT NULL,
    case_id UUID REFERENCES public.cases(id) ON DELETE RESTRICT,
    case_reference_number VARCHAR(100),
    received_date DATE NOT NULL,
    initial_condition VARCHAR(50) NOT NULL
        CHECK (initial_condition IN ('BAIK', 'RUSAK_RINGAN', 'RUSAK_BERAT', 'TERSEGEL', 'BUTUH_PERAWATAN')),
    current_condition VARCHAR(50) NOT NULL
        CHECK (current_condition IN ('BAIK', 'RUSAK_RINGAN', 'RUSAK_BERAT', 'TERSEGEL', 'BUTUH_PERAWATAN')),
    management_status VARCHAR(40) NOT NULL DEFAULT 'DRAFT'
        CHECK (management_status IN (
            'DRAFT',
            'MENUNGGU_VERIFIKASI',
            'PERLU_PERBAIKAN',
            'TERVERIFIKASI',
            'DALAM_PERPINDAHAN',
            'DIKEMBALIKAN',
            'DIMUSNAHKAN',
            'SELESAI'
        )),
    storage_location_id UUID REFERENCES public.storage_locations(id) ON DELETE RESTRICT,
    recorded_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    verified_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
    verified_at TIMESTAMPTZ,
    notes TEXT,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.evidence_items IS 'Data barang bukti dengan kode registrasi internal unik dan token QR acak tanpa data sensitif.';

-- ------------------------------------------------------------------------------
-- 6. EVIDENCE_PHOTOS (Metadata foto barang bukti di Supabase Storage privat)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.evidence_photos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    evidence_id UUID NOT NULL REFERENCES public.evidence_items(id) ON DELETE RESTRICT,
    storage_bucket VARCHAR(100) NOT NULL DEFAULT 'evidence-photos',
    storage_path TEXT NOT NULL UNIQUE,
    file_name VARCHAR(255) NOT NULL,
    mime_type VARCHAR(80) NOT NULL
        CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
    file_size_bytes INTEGER NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 5242880),
    caption VARCHAR(255),
    uploaded_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.evidence_photos IS 'Referensi file dokumentasi foto barang bukti pada bucket privat.';

-- ------------------------------------------------------------------------------
-- 7. EVIDENCE_TRANSFERS (Serah terima & perpindahan lokasi barang bukti)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.evidence_transfers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    evidence_id UUID NOT NULL REFERENCES public.evidence_items(id) ON DELETE RESTRICT,
    from_location_id UUID REFERENCES public.storage_locations(id) ON DELETE RESTRICT,
    to_location_id UUID NOT NULL REFERENCES public.storage_locations(id) ON DELETE RESTRICT,
    handed_over_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    received_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
    requested_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    confirmed_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
    requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    confirmed_at TIMESTAMPTZ,
    item_condition VARCHAR(50) NOT NULL
        CHECK (item_condition IN ('BAIK', 'RUSAK_RINGAN', 'RUSAK_BERAT', 'TERSEGEL', 'BUTUH_PERAWATAN')),
    notes TEXT,
    proof_photo_path TEXT,
    status VARCHAR(40) NOT NULL DEFAULT 'DIAJUKAN'
        CHECK (status IN ('DIAJUKAN', 'MENUNGGU_KONFIRMASI', 'SELESAI', 'DITOLAK', 'DIBATALKAN')),
    rejection_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_transfer_diff_location CHECK (from_location_id IS DISTINCT FROM to_location_id)
);

COMMENT ON TABLE public.evidence_transfers IS 'Catatan perpindahan dan serah terima barang bukti beserta status konfirmasi.';

-- ------------------------------------------------------------------------------
-- 8. VERIFICATION_RECORDS (Riwayat pengajuan, persetujuan, pengembalian, koreksi)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.verification_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    evidence_id UUID NOT NULL REFERENCES public.evidence_items(id) ON DELETE RESTRICT,
    action VARCHAR(40) NOT NULL
        CHECK (action IN ('DIAJUKAN', 'DISETUJUI', 'DIKEMBALIKAN', 'KOREKSI_DIAJUKAN', 'KOREKSI_DISETUJUI', 'KOREKSI_DITOLAK')),
    previous_status VARCHAR(40) NOT NULL,
    new_status VARCHAR(40) NOT NULL,
    reason TEXT,
    correction_payload JSONB,
    actor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.verification_records IS 'Riwayat verifikasi dan koreksi data barang bukti (append-only).';

-- ------------------------------------------------------------------------------
-- 9. EVIDENCE_CORRECTION_REQUESTS (Pengajuan koreksi untuk data terverifikasi)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.evidence_correction_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    evidence_id UUID NOT NULL REFERENCES public.evidence_items(id) ON DELETE RESTRICT,
    requested_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    reviewed_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
    reason TEXT NOT NULL,
    proposed_changes JSONB NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'MENUNGGU'
        CHECK (status IN ('MENUNGGU', 'DISETUJUI', 'DITOLAK')),
    review_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    reviewed_at TIMESTAMPTZ
);

COMMENT ON TABLE public.evidence_correction_requests IS 'Mekanisme koreksi resmi untuk barang bukti berstatus TERVERIFIKASI.';

-- ------------------------------------------------------------------------------
-- 10. AUDIT_LOGS (Jejak audit tidak dapat diubah/dihapus)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
    actor_role VARCHAR(30),
    action VARCHAR(80) NOT NULL,
    entity_type VARCHAR(60) NOT NULL,
    entity_id UUID,
    summary TEXT NOT NULL,
    before_data JSONB,
    after_data JSONB,
    ip_address VARCHAR(64),
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.audit_logs IS 'Log audit terproteksi untuk seluruh operasi penting SI-BARBU.';

-- ------------------------------------------------------------------------------
-- Storage Bucket Privat untuk Dokumentasi Foto Barang Bukti
-- ------------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'evidence-photos',
    'evidence-photos',
    FALSE,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
    public = FALSE,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;
