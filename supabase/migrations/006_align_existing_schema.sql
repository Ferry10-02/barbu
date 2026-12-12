-- ==============================================================================
-- SI-BARBU Migration 006: Penyelarasan Skema, Hak Akses service_role, & Seed Referensi
-- Aman dijalankan (non-destruktif) pada proyek Supabase yang sudah memiliki
-- tabel profiles/cases/evidence_transfers lama (mis. default role 'penyidik').
-- ==============================================================================

-- 1. Hak akses lengkap untuk service_role & akses fungsi untuk authenticated
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role, authenticated;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT ALL ON SEQUENCES TO service_role;

-- 2. Selaraskan tabel public.profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS nip VARCHAR(30);
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email VARCHAR(255);
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone VARCHAR(30);
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS unit_kerja VARCHAR(150) DEFAULT 'Bidang Pemulihan Aset dan Pengelolaan Barang Bukti';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE public.profiles ALTER COLUMN role SET DEFAULT 'petugas';

-- Isi email profil lama yang kosong dari auth.users
UPDATE public.profiles p
SET email = u.email
FROM auth.users u
WHERE p.id = u.id AND (p.email IS NULL OR p.email = '');

CREATE UNIQUE INDEX IF NOT EXISTS uq_profiles_email
    ON public.profiles (email);

-- Hapus constraint role lama dan pasang constraint baru dengan NOT VALID
-- agar baris lama (mis. role 'penyidik') tidak menyebabkan gagal migrasi
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN (
        SELECT conname
        FROM pg_constraint
        WHERE conrelid = 'public.profiles'::regclass
          AND contype = 'c'
          AND pg_get_constraintdef(oid) ILIKE '%role%'
    ) LOOP
        EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS %I', r.conname);
    END LOOP;
    EXECUTE 'ALTER TABLE public.profiles ADD CONSTRAINT chk_profiles_role CHECK (role IN (''petugas'', ''admin'', ''pimpinan'', ''penyidik'')) NOT VALID';
END $$;

-- 3. Selaraskan tabel public.cases (tanpa menghapus kolom/data lama)
ALTER TABLE public.cases ADD COLUMN IF NOT EXISTS case_reference_number VARCHAR(100);
ALTER TABLE public.cases ADD COLUMN IF NOT EXISTS title VARCHAR(255);
ALTER TABLE public.cases ADD COLUMN IF NOT EXISTS case_type VARCHAR(80) DEFAULT 'Pidana Umum';
ALTER TABLE public.cases ADD COLUMN IF NOT EXISTS status VARCHAR(40) DEFAULT 'AKTIF';
ALTER TABLE public.cases ADD COLUMN IF NOT EXISTS handling_unit VARCHAR(150) DEFAULT 'Seksi Tindak Pidana Umum';
ALTER TABLE public.cases ADD COLUMN IF NOT EXISTS notes TEXT;
ALTER TABLE public.cases ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='cases' AND column_name='case_number') THEN
        EXECUTE 'ALTER TABLE public.cases ALTER COLUMN case_number DROP NOT NULL';
        EXECUTE 'UPDATE public.cases SET case_reference_number = COALESCE(case_reference_number, case_number)';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='cases' AND column_name='case_title') THEN
        EXECUTE 'ALTER TABLE public.cases ALTER COLUMN case_title DROP NOT NULL';
        EXECUTE 'UPDATE public.cases SET title = COALESCE(title, case_title)';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='cases' AND column_name='investigation_unit') THEN
        EXECUTE 'ALTER TABLE public.cases ALTER COLUMN investigation_unit DROP NOT NULL';
        EXECUTE 'UPDATE public.cases SET handling_unit = COALESCE(handling_unit, investigation_unit)';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='cases' AND column_name='case_status') THEN
        EXECUTE 'ALTER TABLE public.cases ALTER COLUMN case_status DROP NOT NULL';
    END IF;
END $$;

-- Non-partial UNIQUE index agar ON CONFLICT (case_reference_number) berjalan normal
DROP INDEX IF EXISTS public.uq_cases_case_reference_number;
CREATE UNIQUE INDEX IF NOT EXISTS uq_cases_case_reference_number
    ON public.cases (case_reference_number);

-- 4. Selaraskan tabel public.evidence_transfers (tanpa menghapus kolom/data lama)
ALTER TABLE public.evidence_transfers ADD COLUMN IF NOT EXISTS from_location_id UUID REFERENCES public.storage_locations(id) ON DELETE RESTRICT;
ALTER TABLE public.evidence_transfers ADD COLUMN IF NOT EXISTS to_location_id UUID REFERENCES public.storage_locations(id) ON DELETE RESTRICT;
ALTER TABLE public.evidence_transfers ADD COLUMN IF NOT EXISTS handed_over_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT;
ALTER TABLE public.evidence_transfers ADD COLUMN IF NOT EXISTS received_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT;
ALTER TABLE public.evidence_transfers ADD COLUMN IF NOT EXISTS requested_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT;
ALTER TABLE public.evidence_transfers ADD COLUMN IF NOT EXISTS confirmed_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT;
ALTER TABLE public.evidence_transfers ADD COLUMN IF NOT EXISTS requested_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE public.evidence_transfers ADD COLUMN IF NOT EXISTS confirmed_at TIMESTAMPTZ;
ALTER TABLE public.evidence_transfers ADD COLUMN IF NOT EXISTS item_condition VARCHAR(50) DEFAULT 'BAIK';
ALTER TABLE public.evidence_transfers ADD COLUMN IF NOT EXISTS proof_photo_path TEXT;
ALTER TABLE public.evidence_transfers ADD COLUMN IF NOT EXISTS status VARCHAR(40) DEFAULT 'DIAJUKAN';
ALTER TABLE public.evidence_transfers ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
ALTER TABLE public.evidence_transfers ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE public.evidence_transfers ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='evidence_transfers' AND column_name='origin_location') THEN
        EXECUTE 'ALTER TABLE public.evidence_transfers ALTER COLUMN origin_location DROP NOT NULL';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='evidence_transfers' AND column_name='destination_location') THEN
        EXECUTE 'ALTER TABLE public.evidence_transfers ALTER COLUMN destination_location DROP NOT NULL';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='evidence_transfers' AND column_name='transferred_by') THEN
        EXECUTE 'ALTER TABLE public.evidence_transfers ALTER COLUMN transferred_by DROP NOT NULL';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='evidence_transfers' AND column_name='transfer_status') THEN
        EXECUTE 'ALTER TABLE public.evidence_transfers ALTER COLUMN transfer_status DROP NOT NULL';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='evidence_transfers' AND column_name='transfer_date') THEN
        EXECUTE 'ALTER TABLE public.evidence_transfers ALTER COLUMN transfer_date DROP NOT NULL';
    END IF;
END $$;

-- Jika evidence_transfers kosong dan FK evidence_id menunjuk tabel lama 'evidences', arahkan ke 'evidence_items'
DO $$
DECLARE
    v_cnt BIGINT;
    r RECORD;
BEGIN
    SELECT COUNT(*) INTO v_cnt FROM public.evidence_transfers;
    IF v_cnt = 0 AND to_regclass('public.evidences') IS NOT NULL THEN
        FOR r IN (
            SELECT conname
            FROM pg_constraint
            WHERE conrelid = 'public.evidence_transfers'::regclass
              AND contype = 'f'
              AND confrelid = 'public.evidences'::regclass
        ) LOOP
            EXECUTE format('ALTER TABLE public.evidence_transfers DROP CONSTRAINT IF EXISTS %I', r.conname);
            ALTER TABLE public.evidence_transfers
                ADD CONSTRAINT fk_evidence_transfers_evidence_items
                FOREIGN KEY (evidence_id) REFERENCES public.evidence_items(id) ON DELETE RESTRICT;
        END LOOP;
    END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_evidence_active_transfer
    ON public.evidence_transfers (evidence_id)
    WHERE status IN ('DIAJUKAN', 'MENUNGGU_KONFIRMASI');

-- 5. Seed data referensi sintetis (idempotent)
INSERT INTO public.evidence_categories (code, name, description)
VALUES
    ('KAT-ELK', 'Elektronik', 'Perangkat telepon genggam, laptop, media penyimpanan, CCTV (data sintetis).'),
    ('KAT-DOK', 'Dokumen & Surat', 'Berkas kontrak, bukti transaksi, dokumen cetak yang disita (data sintetis).'),
    ('KAT-KDR', 'Kendaraan', 'Kendaraan roda dua atau roda empat beserta kelengkapannya (data sintetis).'),
    ('KAT-UAG', 'Uang Tunai & Berharga', 'Uang tunai atau instrumen bernilai dalam kemasan tersegel (data sintetis).'),
    ('KAT-NRK', 'Narkotika & Obat Terlarang', 'Barang bukti tersegel laboratorium sesuai protokol penyimpanan khusus (data sintetis).'),
    ('KAT-LNN', 'Barang Lainnya', 'Barang bukti fisik lain yang tidak termasuk kategori di atas (data sintetis).')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.storage_locations (code, name, building, room, rack, capacity, description)
VALUES
    ('LOK-GD1-R01-A1', 'Gudang Utama - Rak Elektronik A1', 'Gedung Barang Bukti I', 'Ruang Penyimpanan 01', 'Rak A1', 120, 'Penyimpanan perangkat elektronik (sintetis).'),
    ('LOK-GD1-R02-B1', 'Gudang Utama - Lemari Dokumen B1', 'Gedung Barang Bukti I', 'Ruang Arsip 02', 'Lemari B1', 250, 'Lemari arsip tahan api untuk berkas dan surat (sintetis).'),
    ('LOK-GD1-R03-K1', 'Ruang Khusus Tersegel K1', 'Gedung Barang Bukti I', 'Ruang Akses Terbatas 03', 'Brankas K1', 80, 'Ruang akses terbatas dengan pengamanan berlapis (sintetis).'),
    ('LOK-GD2-H01-P1', 'Halaman Parkir Tertutup P1', 'Gedung Barang Bukti II', 'Area Kendaraan 01', 'Blok P1', 40, 'Area penyimpanan kendaraan (sintetis).'),
    ('LOK-GD1-R04-C2', 'Ruang Transit Pemeriksaan C2', 'Gedung Barang Bukti I', 'Ruang Transit 04', 'Rak C2', 60, 'Area transit sementara (sintetis).')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.cases (case_reference_number, title, case_type, status, handling_unit, notes)
VALUES
    ('REF-DEMO-2026-001', 'Perkara Sintetis Penggelapan Aset Inventaris', 'Pidana Umum', 'AKTIF', 'Seksi Tindak Pidana Umum', 'Data sintetis untuk pengujian SI-BARBU.'),
    ('REF-DEMO-2026-002', 'Perkara Sintetis Pemalsuan Dokumen Niaga', 'Pidana Khusus', 'PROSES_SIDANG', 'Seksi Tindak Pidana Khusus', 'Data sintetis untuk pengujian SI-BARBU.'),
    ('REF-DEMO-2026-003', 'Perkara Sintetis Pencurian Kendaraan Bermotor', 'Pidana Umum', 'AKTIF', 'Seksi Tindak Pidana Umum', 'Data sintetis untuk pengujian SI-BARBU.'),
    ('REF-DEMO-2026-004', 'Perkara Sintetis Tindak Pidana Transaksi Elektronik', 'Pidana Umum', 'AKTIF', 'Seksi Tindak Pidana Umum', 'Data sintetis untuk pengujian SI-BARBU.')
ON CONFLICT (case_reference_number) DO NOTHING;

-- 6. Muat ulang schema cache PostgREST agar perubahan langsung aktif
NOTIFY pgrst, 'reload schema';
