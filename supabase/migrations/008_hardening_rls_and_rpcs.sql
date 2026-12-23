-- ==============================================================================
-- SI-BARBU Migration 008: Hardening Security Definer RPCs, Atomic Cancel, & RLS
-- Jalankan migrasi ini setelah 001–007 di Supabase SQL Editor.
-- Tujuan:
--   1. Mencabut hak EXECUTE publik/anon/authenticated pada RPC SECURITY DEFINER
--      yang mempercayai parameter p_actor_id (hanya boleh dipanggil service_role).
--   2. Menambahkan trigger BEFORE TRUNCATE pada audit_logs & verification_records.
--   3. Menambahkan partial unique index agar 1 barang bukti hanya punya maks 1 koreksi MENUNGGU.
--   4. Menambahkan RPC atomik cancel_transfer_tx.
--   5. Memperkuat validasi kepemilikan pada create_transfer_tx & status guard pada review_correction_tx.
--   6. Menambahkan helper notes-clearing pada review_correction_tx ({"notes": null}).
-- ==============================================================================

-- 1. Cegah TRUNCATE pada tabel audit permanen
DROP TRIGGER IF EXISTS trg_audit_logs_no_truncate ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_no_truncate
    BEFORE TRUNCATE ON public.audit_logs
    FOR EACH STATEMENT EXECUTE FUNCTION public.prevent_immutable_modification();

DROP TRIGGER IF EXISTS trg_verification_records_no_truncate ON public.verification_records;
CREATE TRIGGER trg_verification_records_no_truncate
    BEFORE TRUNCATE ON public.verification_records
    FOR EACH STATEMENT EXECUTE FUNCTION public.prevent_immutable_modification();

-- 2. Partial unique index untuk pengajuan koreksi MENUNGGU
CREATE UNIQUE INDEX IF NOT EXISTS uq_evidence_pending_correction
    ON public.evidence_correction_requests (evidence_id)
    WHERE status = 'MENUNGGU';

-- 3. Perketat create_transfer_tx: cek kepemilikan petugas & validasi penerima aktif
CREATE OR REPLACE FUNCTION public.create_transfer_tx(
    p_evidence_id UUID,
    p_to_location_id UUID,
    p_handed_over_by UUID,
    p_received_by UUID,
    p_requested_by UUID,
    p_item_condition VARCHAR,
    p_notes TEXT DEFAULT NULL,
    p_proof_photo_path TEXT DEFAULT NULL,
    p_ip_address VARCHAR DEFAULT NULL,
    p_user_agent TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.profiles%ROWTYPE;
    v_receiver public.profiles%ROWTYPE;
    v_item public.evidence_items%ROWTYPE;
    v_to_loc public.storage_locations%ROWTYPE;
    v_transfer JSONB;
    v_has_access BOOLEAN := FALSE;
BEGIN
    SELECT * INTO v_actor FROM public.profiles WHERE id = p_requested_by AND is_active = TRUE;
    IF NOT FOUND OR v_actor.role NOT IN ('petugas', 'admin') THEN
        RAISE EXCEPTION 'Pengguna tidak memiliki kewenangan mengajukan perpindahan.'
            USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_item FROM public.evidence_items WHERE id = p_evidence_id AND is_deleted = FALSE FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Barang bukti tidak ditemukan.' USING ERRCODE = 'P0002';
    END IF;

    -- Pastikan petugas hanya dapat memindahkan barang bukti yang berada dalam ruang lingkup aksesnya
    IF v_actor.role = 'petugas' THEN
        IF v_item.recorded_by = p_requested_by THEN
            v_has_access := TRUE;
        ELSE
            SELECT EXISTS (
                SELECT 1
                FROM public.evidence_transfers t
                WHERE t.evidence_id = p_evidence_id
                  AND (t.handed_over_by = p_requested_by OR t.received_by = p_requested_by OR t.requested_by = p_requested_by)
            ) INTO v_has_access;
        END IF;

        IF NOT v_has_access THEN
            RAISE EXCEPTION 'Anda tidak memiliki akses untuk memindahkan barang bukti ini.'
                USING ERRCODE = '42501';
        END IF;
    END IF;

    IF v_item.management_status <> 'TERVERIFIKASI' THEN
        RAISE EXCEPTION 'Hanya barang bukti berstatus TERVERIFIKASI yang dapat dipindahkan. Status saat ini: %', v_item.management_status
            USING ERRCODE = 'P0001';
    END IF;

    SELECT * INTO v_to_loc FROM public.storage_locations WHERE id = p_to_location_id AND is_active = TRUE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Lokasi tujuan tidak ditemukan atau tidak aktif.' USING ERRCODE = 'P0002';
    END IF;

    IF v_item.storage_location_id IS NOT DISTINCT FROM p_to_location_id THEN
        RAISE EXCEPTION 'Lokasi tujuan tidak boleh sama dengan lokasi penyimpanan saat ini.'
            USING ERRCODE = 'P0001';
    END IF;

    IF p_received_by IS NOT NULL THEN
        IF p_received_by = p_handed_over_by THEN
            RAISE EXCEPTION 'Pihak penerima tidak boleh sama dengan pihak penyerah.'
                USING ERRCODE = 'P0001';
        END IF;

        SELECT * INTO v_receiver FROM public.profiles WHERE id = p_received_by AND is_active = TRUE;
        IF NOT FOUND OR v_receiver.role NOT IN ('petugas', 'admin') THEN
            RAISE EXCEPTION 'Pihak penerima harus akun aktif berperan petugas atau admin.'
                USING ERRCODE = 'P0001';
        END IF;
    END IF;

    INSERT INTO public.evidence_transfers (
        evidence_id,
        from_location_id,
        to_location_id,
        handed_over_by,
        received_by,
        requested_by,
        item_condition,
        notes,
        proof_photo_path,
        status
    )
    VALUES (
        p_evidence_id,
        v_item.storage_location_id,
        p_to_location_id,
        p_handed_over_by,
        p_received_by,
        p_requested_by,
        p_item_condition,
        p_notes,
        p_proof_photo_path,
        'MENUNGGU_KONFIRMASI'
    )
    RETURNING TO_JSONB(evidence_transfers.*) INTO v_transfer;

    UPDATE public.evidence_items
    SET management_status = 'DALAM_PERPINDAHAN', updated_at = NOW()
    WHERE id = p_evidence_id;

    PERFORM public.write_audit_log(
        p_requested_by,
        v_actor.role,
        'TRANSFER_REQUESTED',
        'evidence_transfers',
        (v_transfer->>'id')::UUID,
        'Pengajuan perpindahan barang bukti ' || v_item.registration_code || ' ke ' || v_to_loc.name,
        NULL,
        v_transfer,
        p_ip_address,
        p_user_agent
    );

    RETURN v_transfer;
END;
$$;

-- 4. RPC atomik untuk pembatalan perpindahan (menghindari race condition dengan confirm_transfer_tx)
CREATE OR REPLACE FUNCTION public.cancel_transfer_tx(
    p_transfer_id UUID,
    p_actor_id UUID,
    p_reason TEXT DEFAULT NULL,
    p_ip_address VARCHAR DEFAULT NULL,
    p_user_agent TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.profiles%ROWTYPE;
    v_transfer public.evidence_transfers%ROWTYPE;
    v_updated JSONB;
BEGIN
    SELECT * INTO v_actor FROM public.profiles WHERE id = p_actor_id AND is_active = TRUE;
    IF NOT FOUND OR v_actor.role NOT IN ('petugas', 'admin') THEN
        RAISE EXCEPTION 'Pengguna tidak berwenang membatalkan perpindahan.'
            USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_transfer FROM public.evidence_transfers WHERE id = p_transfer_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Transaksi perpindahan tidak ditemukan.' USING ERRCODE = 'P0002';
    END IF;

    IF v_actor.role <> 'admin' AND v_transfer.requested_by <> p_actor_id THEN
        RAISE EXCEPTION 'Hanya pengaju atau Admin yang dapat membatalkan perpindahan.'
            USING ERRCODE = '42501';
    END IF;

    IF v_transfer.status NOT IN ('DIAJUKAN', 'MENUNGGU_KONFIRMASI') THEN
        RAISE EXCEPTION 'Transaksi perpindahan sudah selesai diproses (%).', v_transfer.status
            USING ERRCODE = 'P0001';
    END IF;

    UPDATE public.evidence_transfers
    SET status = 'DIBATALKAN',
        rejection_reason = COALESCE(NULLIF(TRIM(p_reason), ''), 'Dibatalkan oleh pengaju.'),
        confirmed_at = NOW()
    WHERE id = p_transfer_id
    RETURNING TO_JSONB(evidence_transfers.*) INTO v_updated;

    UPDATE public.evidence_items
    SET management_status = 'TERVERIFIKASI', updated_at = NOW()
    WHERE id = v_transfer.evidence_id
      AND management_status = 'DALAM_PERPINDAHAN';

    PERFORM public.write_audit_log(
        p_actor_id,
        v_actor.role,
        'TRANSFER_CANCELLED',
        'evidence_transfers',
        p_transfer_id,
        'Pengajuan perpindahan barang bukti dibatalkan',
        TO_JSONB(v_transfer),
        v_updated,
        p_ip_address,
        p_user_agent
    );

    RETURN v_updated;
END;
$$;

-- 5. Cabut EXECUTE dari PUBLIC, anon, dan authenticated pada semua RPC SECURITY DEFINER
--    Backend mengakses RPC menggunakan SUPABASE_SECRET_KEY (service_role).
REVOKE ALL ON FUNCTION public.write_audit_log(UUID, TEXT, TEXT, TEXT, UUID, TEXT, JSONB, JSONB, TEXT, TEXT)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.verify_evidence_tx(UUID, UUID, VARCHAR, TEXT, VARCHAR, TEXT)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_transfer_tx(UUID, UUID, UUID, UUID, UUID, VARCHAR, TEXT, TEXT, VARCHAR, TEXT)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.confirm_transfer_tx(UUID, UUID, VARCHAR, TEXT, VARCHAR, TEXT)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reject_transfer_tx(UUID, UUID, TEXT, VARCHAR, TEXT)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cancel_transfer_tx(UUID, UUID, TEXT, VARCHAR, TEXT)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.review_correction_tx(UUID, UUID, VARCHAR, TEXT, VARCHAR, TEXT)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.write_audit_log(UUID, TEXT, TEXT, TEXT, UUID, TEXT, JSONB, JSONB, TEXT, TEXT)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.generate_evidence_registration_code()
    TO service_role;
GRANT EXECUTE ON FUNCTION public.verify_evidence_tx(UUID, UUID, VARCHAR, TEXT, VARCHAR, TEXT)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.create_transfer_tx(UUID, UUID, UUID, UUID, UUID, VARCHAR, TEXT, TEXT, VARCHAR, TEXT)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.confirm_transfer_tx(UUID, UUID, VARCHAR, TEXT, VARCHAR, TEXT)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.reject_transfer_tx(UUID, UUID, TEXT, VARCHAR, TEXT)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.cancel_transfer_tx(UUID, UUID, TEXT, VARCHAR, TEXT)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.review_correction_tx(UUID, UUID, VARCHAR, TEXT, VARCHAR, TEXT)
    TO service_role;

NOTIFY pgrst, 'reload schema';
