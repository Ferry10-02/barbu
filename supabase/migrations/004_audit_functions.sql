-- ==============================================================================
-- SI-BARBU Migration 004: Audit Immutability & Audit Helper Functions
-- Melindungi audit_logs dan verification_records dari modifikasi/penghapusan
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.prevent_immutable_modification()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'Catatan % bersifat permanen (immutable) dan tidak dapat diubah atau dihapus.', TG_TABLE_NAME
        USING ERRCODE = '42501';
END;
$$;

-- Proteksi ketat terhadap UPDATE dan DELETE pada audit_logs
DROP TRIGGER IF EXISTS trg_audit_logs_no_update ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_no_update
    BEFORE UPDATE ON public.audit_logs
    FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_modification();

DROP TRIGGER IF EXISTS trg_audit_logs_no_delete ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_no_delete
    BEFORE DELETE ON public.audit_logs
    FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_modification();

-- Proteksi ketat terhadap UPDATE dan DELETE pada verification_records
DROP TRIGGER IF EXISTS trg_verification_records_no_update ON public.verification_records;
CREATE TRIGGER trg_verification_records_no_update
    BEFORE UPDATE ON public.verification_records
    FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_modification();

DROP TRIGGER IF EXISTS trg_verification_records_no_delete ON public.verification_records;
CREATE TRIGGER trg_verification_records_no_delete
    BEFORE DELETE ON public.verification_records
    FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_modification();

-- Helper penulisan audit log standar
CREATE OR REPLACE FUNCTION public.write_audit_log(
    p_actor_id UUID,
    p_actor_role VARCHAR,
    p_action VARCHAR,
    p_entity_type VARCHAR,
    p_entity_id UUID,
    p_summary TEXT,
    p_before_data JSONB DEFAULT NULL,
    p_after_data JSONB DEFAULT NULL,
    p_ip_address VARCHAR DEFAULT NULL,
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
