-- ==============================================================================
-- SI-BARBU Migration 003: Row Level Security (RLS) Policies
-- Prinsip Least Privilege pada seluruh tabel dan bucket privat
-- ==============================================================================

-- Fungsi helper pembacaan peran & status aktif pengguna dari tabel profiles
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS VARCHAR
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT role FROM public.profiles WHERE id = auth.uid() AND is_active = TRUE;
$$;

CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_active = TRUE
    );
$$;

-- Aktifkan RLS pada seluruh tabel
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evidence_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.storage_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evidence_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evidence_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evidence_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verification_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evidence_correction_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------------------------
-- PROFILES
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "profiles_select_self_or_admin_pimpinan" ON public.profiles;
CREATE POLICY "profiles_select_self_or_admin_pimpinan"
    ON public.profiles FOR SELECT
    USING (
        id = auth.uid()
        OR public.current_user_role() IN ('admin', 'pimpinan')
    );

DROP POLICY IF EXISTS "profiles_update_admin_only" ON public.profiles;
CREATE POLICY "profiles_update_admin_only"
    ON public.profiles FOR UPDATE
    USING (public.current_user_role() = 'admin')
    WITH CHECK (public.current_user_role() = 'admin');

-- ------------------------------------------------------------------------------
-- EVIDENCE_CATEGORIES & STORAGE_LOCATIONS (Referensi)
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "categories_select_active_users" ON public.evidence_categories;
CREATE POLICY "categories_select_active_users"
    ON public.evidence_categories FOR SELECT
    USING (public.is_active_user());

DROP POLICY IF EXISTS "categories_manage_admin" ON public.evidence_categories;
CREATE POLICY "categories_manage_admin"
    ON public.evidence_categories FOR ALL
    USING (public.current_user_role() = 'admin')
    WITH CHECK (public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "locations_select_active_users" ON public.storage_locations;
CREATE POLICY "locations_select_active_users"
    ON public.storage_locations FOR SELECT
    USING (public.is_active_user());

DROP POLICY IF EXISTS "locations_manage_admin" ON public.storage_locations;
CREATE POLICY "locations_manage_admin"
    ON public.storage_locations FOR ALL
    USING (public.current_user_role() = 'admin')
    WITH CHECK (public.current_user_role() = 'admin');

-- ------------------------------------------------------------------------------
-- CASES
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "cases_select_active_users" ON public.cases;
CREATE POLICY "cases_select_active_users"
    ON public.cases FOR SELECT
    USING (public.is_active_user());

DROP POLICY IF EXISTS "cases_insert_petugas_admin" ON public.cases;
CREATE POLICY "cases_insert_petugas_admin"
    ON public.cases FOR INSERT
    WITH CHECK (public.current_user_role() IN ('petugas', 'admin'));

DROP POLICY IF EXISTS "cases_update_admin" ON public.cases;
CREATE POLICY "cases_update_admin"
    ON public.cases FOR UPDATE
    USING (public.current_user_role() = 'admin')
    WITH CHECK (public.current_user_role() = 'admin');

-- ------------------------------------------------------------------------------
-- EVIDENCE_ITEMS
-- Petugas hanya dapat melihat barang yang ia catat atau terkait perpindahannya,
-- sedangkan admin dan pimpinan melihat sesuai kewenangan lingkup penuh.
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "evidence_select_scoped" ON public.evidence_items;
CREATE POLICY "evidence_select_scoped"
    ON public.evidence_items FOR SELECT
    USING (
        is_deleted = FALSE
        AND public.is_active_user()
        AND (
            public.current_user_role() IN ('admin', 'pimpinan')
            OR recorded_by = auth.uid()
            OR EXISTS (
                SELECT 1 FROM public.evidence_transfers t
                WHERE t.evidence_id = evidence_items.id
                  AND (t.handed_over_by = auth.uid() OR t.received_by = auth.uid() OR t.requested_by = auth.uid())
            )
        )
    );

DROP POLICY IF EXISTS "evidence_insert_petugas_admin" ON public.evidence_items;
CREATE POLICY "evidence_insert_petugas_admin"
    ON public.evidence_items FOR INSERT
    WITH CHECK (
        public.current_user_role() IN ('petugas', 'admin')
        AND recorded_by = auth.uid()
        AND management_status IN ('DRAFT', 'MENUNGGU_VERIFIKASI')
    );

DROP POLICY IF EXISTS "evidence_update_editable_only" ON public.evidence_items;
CREATE POLICY "evidence_update_editable_only"
    ON public.evidence_items FOR UPDATE
    USING (
        is_deleted = FALSE
        AND (
            (public.current_user_role() = 'petugas' AND recorded_by = auth.uid() AND management_status IN ('DRAFT', 'PERLU_PERBAIKAN'))
            OR public.current_user_role() = 'admin'
        )
    )
    WITH CHECK (
        public.current_user_role() = 'admin'
        OR (public.current_user_role() = 'petugas' AND recorded_by = auth.uid() AND management_status IN ('DRAFT', 'MENUNGGU_VERIFIKASI', 'PERLU_PERBAIKAN'))
    );

-- ------------------------------------------------------------------------------
-- EVIDENCE_PHOTOS
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "photos_select_scoped" ON public.evidence_photos;
CREATE POLICY "photos_select_scoped"
    ON public.evidence_photos FOR SELECT
    USING (
        public.is_active_user()
        AND EXISTS (
            SELECT 1 FROM public.evidence_items e
            WHERE e.id = evidence_photos.evidence_id
              AND e.is_deleted = FALSE
              AND (
                  public.current_user_role() IN ('admin', 'pimpinan')
                  OR e.recorded_by = auth.uid()
                  OR EXISTS (
                      SELECT 1 FROM public.evidence_transfers t
                      WHERE t.evidence_id = e.id
                        AND (t.handed_over_by = auth.uid() OR t.received_by = auth.uid())
                  )
              )
        )
    );

DROP POLICY IF EXISTS "photos_insert_petugas_admin" ON public.evidence_photos;
CREATE POLICY "photos_insert_petugas_admin"
    ON public.evidence_photos FOR INSERT
    WITH CHECK (
        public.current_user_role() IN ('petugas', 'admin')
        AND uploaded_by = auth.uid()
    );

-- ------------------------------------------------------------------------------
-- EVIDENCE_TRANSFERS
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "transfers_select_scoped" ON public.evidence_transfers;
CREATE POLICY "transfers_select_scoped"
    ON public.evidence_transfers FOR SELECT
    USING (
        public.is_active_user()
        AND (
            public.current_user_role() IN ('admin', 'pimpinan')
            OR requested_by = auth.uid()
            OR handed_over_by = auth.uid()
            OR received_by = auth.uid()
        )
    );

DROP POLICY IF EXISTS "transfers_insert_petugas_admin" ON public.evidence_transfers;
CREATE POLICY "transfers_insert_petugas_admin"
    ON public.evidence_transfers FOR INSERT
    WITH CHECK (
        public.current_user_role() IN ('petugas', 'admin')
        AND requested_by = auth.uid()
    );

-- ------------------------------------------------------------------------------
-- VERIFICATION_RECORDS (Append-only untuk verifikator/sistem)
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "verification_select_scoped" ON public.verification_records;
CREATE POLICY "verification_select_scoped"
    ON public.verification_records FOR SELECT
    USING (
        public.is_active_user()
        AND (
            public.current_user_role() IN ('admin', 'pimpinan')
            OR EXISTS (
                SELECT 1 FROM public.evidence_items e
                WHERE e.id = verification_records.evidence_id
                  AND e.recorded_by = auth.uid()
            )
        )
    );

-- ------------------------------------------------------------------------------
-- EVIDENCE_CORRECTION_REQUESTS
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "corrections_select_scoped" ON public.evidence_correction_requests;
CREATE POLICY "corrections_select_scoped"
    ON public.evidence_correction_requests FOR SELECT
    USING (
        public.is_active_user()
        AND (
            public.current_user_role() IN ('admin', 'pimpinan')
            OR requested_by = auth.uid()
        )
    );

DROP POLICY IF EXISTS "corrections_insert_petugas_admin" ON public.evidence_correction_requests;
CREATE POLICY "corrections_insert_petugas_admin"
    ON public.evidence_correction_requests FOR INSERT
    WITH CHECK (
        public.current_user_role() IN ('petugas', 'admin')
        AND requested_by = auth.uid()
    );

-- ------------------------------------------------------------------------------
-- AUDIT_LOGS (Hanya baca bagi admin & pimpinan; tidak ada kebijakan UPDATE/DELETE)
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "audit_select_admin_pimpinan" ON public.audit_logs;
CREATE POLICY "audit_select_admin_pimpinan"
    ON public.audit_logs FOR SELECT
    USING (public.current_user_role() IN ('admin', 'pimpinan'));

-- ------------------------------------------------------------------------------
-- STORAGE OBJECT POLICIES (Bucket privat evidence-photos)
-- Akses file dilakukan melalui signed URL backend yang memeriksa izin,
-- sekaligus kebijakan RLS Storage ini menolak akses anonim atau lintas peran.
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "storage_evidence_photos_select" ON storage.objects;
CREATE POLICY "storage_evidence_photos_select"
    ON storage.objects FOR SELECT
    USING (
        bucket_id = 'evidence-photos'
        AND public.is_active_user()
        AND public.current_user_role() IN ('admin', 'pimpinan', 'petugas')
    );

DROP POLICY IF EXISTS "storage_evidence_photos_insert" ON storage.objects;
CREATE POLICY "storage_evidence_photos_insert"
    ON storage.objects FOR INSERT
    WITH CHECK (
        bucket_id = 'evidence-photos'
        AND public.current_user_role() IN ('admin', 'petugas')
    );
