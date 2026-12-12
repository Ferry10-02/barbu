-- ==============================================================================
-- SI-BARBU Migration 007: Perbaikan Signature write_audit_log & Trigger Immutability
-- Mengatasi error:
--   "function public.write_audit_log(uuid, text, text, unknown, uuid, text, jsonb, jsonb, character varying, text) does not exist"
-- Penyebab: kolom profiles.role bertipe TEXT (dari skema sebelumnya) atau migrasi 004 belum dijalankan.
-- ==============================================================================

-- 1. Pastikan fungsi & trigger immutability terpasang pada audit_logs & verification_records
CREATE OR REPLACE FUNCTION public.prevent_immutable_modification()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'Catatan % bersifat permanen (immutable) dan tidak dapat diubah atau dihapus.', TG_TABLE_NAME
        USING ERRCODE = '42501';
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_logs_no_update ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_no_update
    BEFORE UPDATE ON public.audit_logs
    FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_modification();

DROP TRIGGER IF EXISTS trg_audit_logs_no_delete ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_no_delete
    BEFORE DELETE ON public.audit_logs
    FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_modification();

DROP TRIGGER IF EXISTS trg_verification_records_no_update ON public.verification_records;
CREATE TRIGGER trg_verification_records_no_update
    BEFORE UPDATE ON public.verification_records
    FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_modification();

DROP TRIGGER IF EXISTS trg_verification_records_no_delete ON public.verification_records;
CREATE TRIGGER trg_verification_records_no_delete
    BEFORE DELETE ON public.verification_records
    FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_modification();

-- 2. Hapus overload lama (jika ada) agar tidak bentrok signature VARCHAR vs TEXT
DROP FUNCTION IF EXISTS public.write_audit_log(
    UUID, VARCHAR, VARCHAR, VARCHAR, UUID, TEXT, JSONB, JSONB, VARCHAR, TEXT
);
DROP FUNCTION IF EXISTS public.write_audit_log(
    UUID, TEXT, TEXT, TEXT, UUID, TEXT, JSONB, JSONB, TEXT, TEXT
);

-- 3. Buat ulang write_audit_log dengan tipe TEXT (kompatibel dengan VARCHAR, TEXT, dan literal)
CREATE OR REPLACE FUNCTION public.write_audit_log(
    p_actor_id UUID,
    p_actor_role TEXT,
    p_action TEXT,
    p_entity_type TEXT,
    p_entity_id UUID,
    p_summary TEXT,
    p_before_data JSONB DEFAULT NULL,
    p_after_data JSONB DEFAULT NULL,
    p_ip_address TEXT DEFAULT NULL,
    p_user_agent TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_log_id UUID;
BEGIN
    INSERT INTO public.audit_logs (
        actor_id,
        actor_role,
        action,
        entity_type,
        entity_id,
        summary,
        before_data,
        after_data,
        ip_address,
        user_agent
    )
    VALUES (
        p_actor_id,
        p_actor_role,
        p_action,
        p_entity_type,
        p_entity_id,
        p_summary,
        p_before_data,
        p_after_data,
        p_ip_address,
        p_user_agent
    )
    RETURNING id INTO v_log_id;

    RETURN v_log_id;
END;
$$;

-- 4. Berikan hak eksekusi ke service_role dan authenticated
GRANT EXECUTE ON FUNCTION public.write_audit_log(UUID, TEXT, TEXT, TEXT, UUID, TEXT, JSONB, JSONB, TEXT, TEXT)
    TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION public.generate_evidence_registration_code()
    TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_evidence_tx(UUID, UUID, VARCHAR, TEXT, VARCHAR, TEXT)
    TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION public.create_transfer_tx(UUID, UUID, UUID, UUID, UUID, VARCHAR, TEXT, TEXT, VARCHAR, TEXT)
    TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_transfer_tx(UUID, UUID, VARCHAR, TEXT, VARCHAR, TEXT)
    TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION public.reject_transfer_tx(UUID, UUID, TEXT, VARCHAR, TEXT)
    TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION public.review_correction_tx(UUID, UUID, VARCHAR, TEXT, VARCHAR, TEXT)
    TO service_role, authenticated;

NOTIFY pgrst, 'reload schema';
