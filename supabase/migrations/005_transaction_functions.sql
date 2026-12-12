-- ==============================================================================
-- SI-BARBU Migration 005: Transactional Functions (PostgreSQL RPC)
-- Menjamin konsistensi atomik, pencegahan race condition, dan audit serentak
-- ==============================================================================

-- 1. Generator kode registrasi internal berbasis sequence server
CREATE OR REPLACE FUNCTION public.generate_evidence_registration_code()
RETURNS VARCHAR
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_year TEXT := TO_CHAR(NOW() AT TIME ZONE 'Asia/Jakarta', 'YYYY');
    v_seq BIGINT := NEXTVAL('public.evidence_registration_seq');
BEGIN
    RETURN 'BRB-' || v_year || '-' || LPAD(v_seq::TEXT, 6, '0');
END;
$$;

-- 2. Verifikasi barang bukti (Setujui / Kembalikan untuk perbaikan) secara atomik
CREATE OR REPLACE FUNCTION public.verify_evidence_tx(
    p_evidence_id UUID,
    p_actor_id UUID,
    p_decision VARCHAR, -- 'DISETUJUI' atau 'DIKEMBALIKAN'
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
    v_actor RECORD;
    v_item RECORD;
    v_new_status VARCHAR(40);
    v_before JSONB;
    v_after JSONB;
BEGIN
    SELECT id, role, is_active INTO v_actor FROM public.profiles WHERE id = p_actor_id;
    IF NOT FOUND OR v_actor.is_active IS NOT TRUE THEN
        RAISE EXCEPTION 'Akun verifikator tidak aktif atau tidak ditemukan.' USING ERRCODE = '42501';
    END IF;

    IF v_actor.role <> 'admin' THEN
        RAISE EXCEPTION 'Hanya Admin yang berwenang melakukan verifikasi barang bukti.' USING ERRCODE = '42501';
    END IF;

    IF p_decision NOT IN ('DISETUJUI', 'DIKEMBALIKAN') THEN
        RAISE EXCEPTION 'Keputusan verifikasi tidak valid.' USING ERRCODE = '22023';
    END IF;

    IF p_decision = 'DIKEMBALIKAN' AND COALESCE(TRIM(p_reason), '') = '' THEN
        RAISE EXCEPTION 'Alasan pengembalian wajib diisi.' USING ERRCODE = '22023';
    END IF;

    -- Lock row barang bukti untuk mencegah verifikasi ganda
    SELECT * INTO v_item
    FROM public.evidence_items
    WHERE id = p_evidence_id AND is_deleted = FALSE
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Barang bukti tidak ditemukan.' USING ERRCODE = 'P0002';
    END IF;

    IF v_item.management_status <> 'MENUNGGU_VERIFIKASI' THEN
        RAISE EXCEPTION 'Barang bukti tidak berstatus MENUNGGU_VERIFIKASI (status saat ini: %).', v_item.management_status
            USING ERRCODE = 'P0001';
    END IF;

    v_before := TO_JSONB(v_item);
    v_new_status := CASE WHEN p_decision = 'DISETUJUI' THEN 'TERVERIFIKASI' ELSE 'PERLU_PERBAIKAN' END;

    UPDATE public.evidence_items
    SET
        management_status = v_new_status,
        verified_by = CASE WHEN p_decision = 'DISETUJUI' THEN p_actor_id ELSE verified_by END,
        verified_at = CASE WHEN p_decision = 'DISETUJUI' THEN NOW() ELSE verified_at END,
        updated_at = NOW()
    WHERE id = p_evidence_id
    RETURNING TO_JSONB(evidence_items.*) INTO v_after;

    INSERT INTO public.verification_records (
        evidence_id, action, previous_status, new_status, reason, actor_id
    ) VALUES (
        p_evidence_id, p_decision, v_item.management_status, v_new_status, p_reason, p_actor_id
    );

    PERFORM public.write_audit_log(
        p_actor_id,
        v_actor.role,
        CASE WHEN p_decision = 'DISETUJUI' THEN 'EVIDENCE_VERIFIED' ELSE 'EVIDENCE_RETURNED' END,
        'evidence_items',
        p_evidence_id,
        CASE WHEN p_decision = 'DISETUJUI'
             THEN 'Verifikasi barang bukti ' || v_item.registration_code || ' disetujui'
             ELSE 'Barang bukti ' || v_item.registration_code || ' dikembalikan untuk perbaikan'
        END,
        v_before,
        v_after,
        p_ip_address,
        p_user_agent
    );

    RETURN v_after;
END;
$$;

-- 3. Pengajuan perpindahan / serah terima secara atomik (cegah perpindahan ganda)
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
    v_actor RECORD;
    v_item RECORD;
    v_location RECORD;
    v_transfer JSONB;
BEGIN
    SELECT id, role, is_active INTO v_actor FROM public.profiles WHERE id = p_requested_by;
    IF NOT FOUND OR v_actor.is_active IS NOT TRUE OR v_actor.role NOT IN ('petugas', 'admin') THEN
        RAISE EXCEPTION 'Pengguna tidak memiliki kewenangan mengajukan perpindahan.' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_location FROM public.storage_locations WHERE id = p_to_location_id AND is_active = TRUE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Lokasi tujuan tidak ditemukan atau tidak aktif.' USING ERRCODE = 'P0002';
    END IF;

    -- Lock barang bukti untuk mencegah concurrent transfer
    SELECT * INTO v_item
    FROM public.evidence_items
    WHERE id = p_evidence_id AND is_deleted = FALSE
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Barang bukti tidak ditemukan.' USING ERRCODE = 'P0002';
    END IF;

    IF v_item.management_status <> 'TERVERIFIKASI' THEN
        RAISE EXCEPTION 'Hanya barang bukti berstatus TERVERIFIKASI yang dapat dipindahkan (status saat ini: %).', v_item.management_status
            USING ERRCODE = 'P0001';
    END IF;

    IF v_item.storage_location_id = p_to_location_id THEN
        RAISE EXCEPTION 'Lokasi tujuan harus berbeda dengan lokasi penyimpanan saat ini.' USING ERRCODE = '22023';
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.evidence_transfers
        WHERE evidence_id = p_evidence_id AND status IN ('DIAJUKAN', 'MENUNGGU_KONFIRMASI')
    ) THEN
        RAISE EXCEPTION 'Barang bukti sudah memiliki transaksi perpindahan aktif.' USING ERRCODE = '23505';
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

    -- Lokasi resmi BELUM berubah sampai perpindahan dikonfirmasi
    UPDATE public.evidence_items
    SET management_status = 'DALAM_PERPINDAHAN', updated_at = NOW()
    WHERE id = p_evidence_id;

    PERFORM public.write_audit_log(
        p_requested_by,
        v_actor.role,
        'TRANSFER_REQUESTED',
        'evidence_transfers',
        (v_transfer->>'id')::UUID,
        'Pengajuan perpindahan barang bukti ' || v_item.registration_code || ' ke lokasi ' || v_location.name,
        TO_JSONB(v_item),
        v_transfer,
        p_ip_address,
        p_user_agent
    );

    RETURN v_transfer;
END;
$$;

-- 4. Konfirmasi perpindahan / serah terima secara atomik (cegah konfirmasi ganda)
CREATE OR REPLACE FUNCTION public.confirm_transfer_tx(
    p_transfer_id UUID,
    p_actor_id UUID,
    p_item_condition VARCHAR DEFAULT NULL,
    p_notes TEXT DEFAULT NULL,
    p_ip_address VARCHAR DEFAULT NULL,
    p_user_agent TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor RECORD;
    v_transfer RECORD;
    v_item RECORD;
    v_updated_transfer JSONB;
BEGIN
    SELECT id, role, is_active INTO v_actor FROM public.profiles WHERE id = p_actor_id;
    IF NOT FOUND OR v_actor.is_active IS NOT TRUE THEN
        RAISE EXCEPTION 'Pengguna tidak aktif.' USING ERRCODE = '42501';
    END IF;

    -- Lock transaksi perpindahan
    SELECT * INTO v_transfer
    FROM public.evidence_transfers
    WHERE id = p_transfer_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Transaksi perpindahan tidak ditemukan.' USING ERRCODE = 'P0002';
    END IF;

    IF v_actor.role <> 'admin' AND v_transfer.received_by IS DISTINCT FROM p_actor_id THEN
        RAISE EXCEPTION 'Hanya penerima yang ditunjuk atau Admin yang dapat mengonfirmasi serah terima.' USING ERRCODE = '42501';
    END IF;

    IF v_transfer.status NOT IN ('DIAJUKAN', 'MENUNGGU_KONFIRMASI') THEN
        RAISE EXCEPTION 'Transaksi perpindahan tidak dapat dikonfirmasi lagi (status saat ini: %).', v_transfer.status
            USING ERRCODE = 'P0001';
    END IF;

    -- Lock barang bukti
    SELECT * INTO v_item
    FROM public.evidence_items
    WHERE id = v_transfer.evidence_id
    FOR UPDATE;

    UPDATE public.evidence_transfers
    SET
        status = 'SELESAI',
        confirmed_by = p_actor_id,
        confirmed_at = NOW(),
        item_condition = COALESCE(p_item_condition, item_condition),
        notes = COALESCE(p_notes, notes),
        updated_at = NOW()
    WHERE id = p_transfer_id
    RETURNING TO_JSONB(evidence_transfers.*) INTO v_updated_transfer;

    UPDATE public.evidence_items
    SET
        storage_location_id = v_transfer.to_location_id,
        current_condition = COALESCE(p_item_condition, v_transfer.item_condition, current_condition),
        management_status = 'TERVERIFIKASI',
        updated_at = NOW()
    WHERE id = v_transfer.evidence_id;

    PERFORM public.write_audit_log(
        p_actor_id,
        v_actor.role,
        'TRANSFER_CONFIRMED',
        'evidence_transfers',
        p_transfer_id,
        'Konfirmasi serah terima barang bukti ' || v_item.registration_code || ' selesai',
        TO_JSONB(v_transfer),
        v_updated_transfer,
        p_ip_address,
        p_user_agent
    );

    RETURN v_updated_transfer;
END;
$$;

-- 5. Penolakan perpindahan secara atomik (lokasi asal tidak berubah)
CREATE OR REPLACE FUNCTION public.reject_transfer_tx(
    p_transfer_id UUID,
    p_actor_id UUID,
    p_reason TEXT,
    p_ip_address VARCHAR DEFAULT NULL,
    p_user_agent TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor RECORD;
    v_transfer RECORD;
    v_item RECORD;
    v_updated_transfer JSONB;
BEGIN
    IF COALESCE(TRIM(p_reason), '') = '' THEN
        RAISE EXCEPTION 'Alasan penolakan wajib diisi.' USING ERRCODE = '22023';
    END IF;

    SELECT id, role, is_active INTO v_actor FROM public.profiles WHERE id = p_actor_id;
    IF NOT FOUND OR v_actor.is_active IS NOT TRUE THEN
        RAISE EXCEPTION 'Pengguna tidak aktif.' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_transfer
    FROM public.evidence_transfers
    WHERE id = p_transfer_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Transaksi perpindahan tidak ditemukan.' USING ERRCODE = 'P0002';
    END IF;

    IF v_actor.role <> 'admin' AND v_transfer.received_by IS DISTINCT FROM p_actor_id THEN
        RAISE EXCEPTION 'Hanya penerima yang ditunjuk atau Admin yang dapat menolak perpindahan.' USING ERRCODE = '42501';
    END IF;

    IF v_transfer.status NOT IN ('DIAJUKAN', 'MENUNGGU_KONFIRMASI') THEN
        RAISE EXCEPTION 'Transaksi perpindahan sudah diproses sebelumnya (status saat ini: %).', v_transfer.status
            USING ERRCODE = 'P0001';
    END IF;

    SELECT * INTO v_item
    FROM public.evidence_items
    WHERE id = v_transfer.evidence_id
    FOR UPDATE;

    UPDATE public.evidence_transfers
    SET
        status = 'DITOLAK',
        confirmed_by = p_actor_id,
        confirmed_at = NOW(),
        rejection_reason = p_reason,
        updated_at = NOW()
    WHERE id = p_transfer_id
    RETURNING TO_JSONB(evidence_transfers.*) INTO v_updated_transfer;

    UPDATE public.evidence_items
    SET
        management_status = 'TERVERIFIKASI',
        updated_at = NOW()
    WHERE id = v_transfer.evidence_id;

    PERFORM public.write_audit_log(
        p_actor_id,
        v_actor.role,
        'TRANSFER_REJECTED',
        'evidence_transfers',
        p_transfer_id,
        'Penolakan perpindahan barang bukti ' || v_item.registration_code || ': ' || p_reason,
        TO_JSONB(v_transfer),
        v_updated_transfer,
        p_ip_address,
        p_user_agent
    );

    RETURN v_updated_transfer;
END;
$$;

-- 6. Persetujuan koreksi untuk barang bukti terverifikasi secara atomik
CREATE OR REPLACE FUNCTION public.review_correction_tx(
    p_correction_id UUID,
    p_actor_id UUID,
    p_decision VARCHAR, -- 'DISETUJUI' atau 'DITOLAK'
    p_review_notes TEXT DEFAULT NULL,
    p_ip_address VARCHAR DEFAULT NULL,
    p_user_agent TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor RECORD;
    v_req RECORD;
    v_item RECORD;
    v_before JSONB;
    v_after JSONB;
    v_changes JSONB;
BEGIN
    SELECT id, role, is_active INTO v_actor FROM public.profiles WHERE id = p_actor_id;
    IF NOT FOUND OR v_actor.is_active IS NOT TRUE OR v_actor.role <> 'admin' THEN
        RAISE EXCEPTION 'Hanya Admin yang dapat meninjau pengajuan koreksi.' USING ERRCODE = '42501';
    END IF;

    IF p_decision NOT IN ('DISETUJUI', 'DITOLAK') THEN
        RAISE EXCEPTION 'Keputusan koreksi tidak valid.' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_req
    FROM public.evidence_correction_requests
    WHERE id = p_correction_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Pengajuan koreksi tidak ditemukan.' USING ERRCODE = 'P0002';
    END IF;

    IF v_req.status <> 'MENUNGGU' THEN
        RAISE EXCEPTION 'Pengajuan koreksi sudah ditinjau sebelumnya.' USING ERRCODE = 'P0001';
    END IF;

    SELECT * INTO v_item
    FROM public.evidence_items
    WHERE id = v_req.evidence_id
    FOR UPDATE;

    v_before := TO_JSONB(v_item);
    v_changes := v_req.proposed_changes;

    UPDATE public.evidence_correction_requests
    SET
        status = p_decision,
        reviewed_by = p_actor_id,
        review_notes = p_review_notes,
        reviewed_at = NOW()
    WHERE id = p_correction_id;

    IF p_decision = 'DISETUJUI' THEN
        UPDATE public.evidence_items
        SET
            name = COALESCE(v_changes->>'name', name),
            category = COALESCE(v_changes->>'category', category),
            description = COALESCE(v_changes->>'description', description),
            current_condition = COALESCE(v_changes->>'current_condition', current_condition),
            notes = COALESCE(v_changes->>'notes', notes),
            updated_at = NOW()
        WHERE id = v_req.evidence_id
        RETURNING TO_JSONB(evidence_items.*) INTO v_after;
    ELSE
        v_after := v_before;
    END IF;

    INSERT INTO public.verification_records (
        evidence_id,
        action,
        previous_status,
        new_status,
        reason,
        correction_payload,
        actor_id
    ) VALUES (
        v_req.evidence_id,
        CASE WHEN p_decision = 'DISETUJUI' THEN 'KOREKSI_DISETUJUI' ELSE 'KOREKSI_DITOLAK' END,
        v_item.management_status,
        v_item.management_status,
        COALESCE(p_review_notes, v_req.reason),
        v_changes,
        p_actor_id
    );

    PERFORM public.write_audit_log(
        p_actor_id,
        v_actor.role,
        CASE WHEN p_decision = 'DISETUJUI' THEN 'CORRECTION_APPROVED' ELSE 'CORRECTION_REJECTED' END,
        'evidence_items',
        v_req.evidence_id,
        'Tinjauan koreksi barang bukti ' || v_item.registration_code || ': ' || p_decision,
        v_before,
        v_after,
        p_ip_address,
        p_user_agent
    );

    RETURN v_after;
END;
$$;
