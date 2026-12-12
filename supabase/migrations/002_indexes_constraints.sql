-- ==============================================================================
-- SI-BARBU Migration 002: Indexes, Constraints, and Updated-At Triggers
-- ==============================================================================

-- Fungsi pembaruan kolom updated_at otomatis
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

-- Trigger updated_at pada tabel utama
DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_evidence_categories_updated_at ON public.evidence_categories;
CREATE TRIGGER trg_evidence_categories_updated_at
    BEFORE UPDATE ON public.evidence_categories
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_storage_locations_updated_at ON public.storage_locations;
CREATE TRIGGER trg_storage_locations_updated_at
    BEFORE UPDATE ON public.storage_locations
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_cases_updated_at ON public.cases;
CREATE TRIGGER trg_cases_updated_at
    BEFORE UPDATE ON public.cases
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_evidence_items_updated_at ON public.evidence_items;
CREATE TRIGGER trg_evidence_items_updated_at
    BEFORE UPDATE ON public.evidence_items
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_evidence_transfers_updated_at ON public.evidence_transfers;
CREATE TRIGGER trg_evidence_transfers_updated_at
    BEFORE UPDATE ON public.evidence_transfers
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- Indeks Pencarian, Relasi, dan Integritas Transaksi
-- ------------------------------------------------------------------------------

-- Profiles
CREATE INDEX IF NOT EXISTS idx_profiles_role_active ON public.profiles (role, is_active);

-- Cases
CREATE INDEX IF NOT EXISTS idx_cases_status ON public.cases (status);
CREATE INDEX IF NOT EXISTS idx_cases_created_at ON public.cases (created_at DESC);

-- Storage locations
CREATE INDEX IF NOT EXISTS idx_storage_locations_active ON public.storage_locations (is_active, building, room);

-- Evidence items
CREATE INDEX IF NOT EXISTS idx_evidence_items_status ON public.evidence_items (management_status) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_evidence_items_category ON public.evidence_items (category) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_evidence_items_location ON public.evidence_items (storage_location_id) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_evidence_items_case ON public.evidence_items (case_id) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_evidence_items_recorded_by ON public.evidence_items (recorded_by) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_evidence_items_received_date ON public.evidence_items (received_date DESC) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_evidence_items_created_at ON public.evidence_items (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_evidence_items_qr_token ON public.evidence_items (qr_token);

-- Evidence photos
CREATE INDEX IF NOT EXISTS idx_evidence_photos_evidence_id ON public.evidence_photos (evidence_id, created_at DESC);

-- Evidence transfers
CREATE INDEX IF NOT EXISTS idx_evidence_transfers_evidence_id ON public.evidence_transfers (evidence_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_evidence_transfers_status ON public.evidence_transfers (status, requested_at DESC);
CREATE INDEX IF NOT EXISTS idx_evidence_transfers_participants ON public.evidence_transfers (handed_over_by, received_by);

-- Partial unique index: Mencegah dua perpindahan aktif sekaligus untuk barang bukti yang sama
CREATE UNIQUE INDEX IF NOT EXISTS uq_evidence_active_transfer
    ON public.evidence_transfers (evidence_id)
    WHERE status IN ('DIAJUKAN', 'MENUNGGU_KONFIRMASI');

-- Verification records
CREATE INDEX IF NOT EXISTS idx_verification_records_evidence_id ON public.verification_records (evidence_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_verification_records_actor_id ON public.verification_records (actor_id, created_at DESC);

-- Correction requests
CREATE INDEX IF NOT EXISTS idx_correction_requests_evidence ON public.evidence_correction_requests (evidence_id, status);

-- Audit logs
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON public.audit_logs (entity_type, entity_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON public.audit_logs (actor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action_created ON public.audit_logs (action, created_at DESC);
