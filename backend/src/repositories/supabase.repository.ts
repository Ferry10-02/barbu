import crypto from 'crypto';
import path from 'path';
import { SupabaseClient } from '@supabase/supabase-js';
import { env } from '../config/env';
import { getSupabaseAdmin } from '../config/supabase';
import {
  AuditLog,
  CaseRecord,
  CorrectionRequest,
  EvidenceCondition,
  EvidenceItem,
  EvidencePhoto,
  EvidenceTransfer,
  PaginationMeta,
  RequestActorContext,
  StorageLocation,
  TransferStatus,
  UserProfile,
  UserRole,
  VerificationRecord,
} from '../types/domain';
import { generateOpaqueQrToken } from '../utils/export';
import { AppError } from '../utils/response';
import {
  CreateEvidenceInput,
  CreateTransferInput,
  DashboardSummary,
  EvidenceListQuery,
  SibarbuRepository,
  UpdateEvidenceInput,
} from './repository.interface';

const ALLOWED_PHOTO_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

function sanitizeSearchTerm(raw: string): string {
  // Strip PostgREST pattern & logic-tree delimiters to prevent filter injection.
  return raw.replace(/[%_,().*]/g, ' ').replace(/\s+/g, ' ').trim();
}

function buildMeta(page: number, limit: number, total: number): PaginationMeta {
  return {
    page,
    limit,
    total,
    total_pages: Math.max(1, Math.ceil(total / limit)),
  };
}

function mapPgError(error: { code?: string; message: string }, fallbackMsg: string): AppError {
  if (error.code === '23505') {
    return new AppError(409, 'DUPLICATE_RECORD', 'Data dengan kode atau nilai unik tersebut sudah terdaftar.');
  }
  if (error.code === '23503') {
    return new AppError(400, 'INVALID_REFERENCE', 'Referensi relasi data tidak ditemukan.');
  }
  if (error.code === '42501') {
    return new AppError(403, 'FORBIDDEN', error.message || 'Akses ditolak oleh kebijakan database.');
  }
  if (error.code === 'P0002') {
    return new AppError(404, 'NOT_FOUND', error.message || 'Data tidak ditemukan.');
  }
  if (error.code === 'P0001' || error.code === '22023') {
    return new AppError(400, 'BUSINESS_RULE_VIOLATION', error.message || fallbackMsg);
  }
  return new AppError(500, 'DATABASE_ERROR', error.message || fallbackMsg);
}

export class SupabaseRepository implements SibarbuRepository {
  private get db(): SupabaseClient {
    return getSupabaseAdmin();
  }

  private async writeAudit(
    actor: UserProfile,
    action: string,
    entityType: string,
    entityId: string | null,
    summary: string,
    beforeData: Record<string, unknown> | null,
    afterData: Record<string, unknown> | null,
    ctx: RequestActorContext,
  ): Promise<void> {
    const { error } = await this.db.from('audit_logs').insert({
      actor_id: actor.id,
      actor_role: actor.role,
      action,
      entity_type: entityType,
      entity_id: entityId,
      summary,
      before_data: beforeData,
      after_data: afterData,
      ip_address: ctx.ipAddress,
      user_agent: ctx.userAgent,
    });
    if (error) {
      throw mapPgError(error, 'Gagal mencatat log audit sistem.');
    }
  }

  async checkDatabaseHealth(): Promise<boolean> {
    const { error } = await this.db.from('storage_locations').select('id').limit(1);
    return !error;
  }

  // ---------------------------------------------------------------------------
  // PROFILES & USERS
  // ---------------------------------------------------------------------------
  async getProfileById(id: string): Promise<UserProfile | null> {
    const { data, error } = await this.db
      .from('profiles')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) throw mapPgError(error, 'Gagal memuat profil pengguna.');
    return (data as UserProfile | null) ?? null;
  }

  async listUsers(params: {
    search?: string;
    role?: UserRole;
    is_active?: boolean;
    page: number;
    limit: number;
  }): Promise<{ items: UserProfile[]; meta: PaginationMeta }> {
    let query = this.db.from('profiles').select('*', { count: 'exact' });
    if (params.role) query = query.eq('role', params.role);
    if (typeof params.is_active === 'boolean') query = query.eq('is_active', params.is_active);
    if (params.search) {
      const s = sanitizeSearchTerm(params.search);
      if (s) query = query.or(`full_name.ilike.%${s}%,email.ilike.%${s}%,nip.ilike.%${s}%`);
    }

    const from = (params.page - 1) * params.limit;
    const to = from + params.limit - 1;
    const { data, error, count } = await query
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) throw mapPgError(error, 'Gagal memuat daftar pengguna.');
    return {
      items: (data as UserProfile[]) ?? [],
      meta: buildMeta(params.page, params.limit, count ?? 0),
    };
  }

  async createProfile(input: {
    id: string;
    nip?: string | null;
    full_name: string;
    email: string;
    role: UserRole;
    unit_kerja: string;
    phone?: string | null;
  }): Promise<UserProfile> {
    const { data, error } = await this.db
      .from('profiles')
      .insert({
        id: input.id,
        nip: input.nip ?? null,
        full_name: input.full_name,
        email: input.email,
        role: input.role,
        unit_kerja: input.unit_kerja,
        phone: input.phone ?? null,
        is_active: true,
      })
      .select('*')
      .single();
    if (error) throw mapPgError(error, 'Gagal menyimpan profil pengguna.');
    return data as UserProfile;
  }

  async updateUserStatus(
    userId: string,
    isActive: boolean,
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<UserProfile> {
    if (userId === actor.id && !isActive) {
      throw new AppError(400, 'SELF_DEACTIVATE_FORBIDDEN', 'Anda tidak dapat menonaktifkan akun sendiri.');
    }
    const existing = await this.getProfileById(userId);
    if (!existing) throw new AppError(404, 'USER_NOT_FOUND', 'Pengguna tidak ditemukan.');

    const { data, error } = await this.db
      .from('profiles')
      .update({ is_active: isActive })
      .eq('id', userId)
      .select('*')
      .single();
    if (error) throw mapPgError(error, 'Gagal memperbarui status akun pengguna.');

    await this.writeAudit(
      actor,
      isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
      'profiles',
      userId,
      `Status akun ${existing.email} diubah menjadi ${isActive ? 'AKTIF' : 'NONAKTIF'}`,
      existing as unknown as Record<string, unknown>,
      data as unknown as Record<string, unknown>,
      ctx,
    );
    return data as UserProfile;
  }

  async updateUserRole(
    userId: string,
    role: UserRole,
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<UserProfile> {
    const existing = await this.getProfileById(userId);
    if (!existing) throw new AppError(404, 'USER_NOT_FOUND', 'Pengguna tidak ditemukan.');

    const { data, error } = await this.db
      .from('profiles')
      .update({ role })
      .eq('id', userId)
      .select('*')
      .single();
    if (error) throw mapPgError(error, 'Gagal memperbarui peran pengguna.');

    await this.writeAudit(
      actor,
      'USER_ROLE_UPDATED',
      'profiles',
      userId,
      `Peran akun ${existing.email} diubah dari ${existing.role} menjadi ${role}`,
      existing as unknown as Record<string, unknown>,
      data as unknown as Record<string, unknown>,
      ctx,
    );
    return data as UserProfile;
  }

  // ---------------------------------------------------------------------------
  // LOCATIONS
  // ---------------------------------------------------------------------------
  async listLocations(params: {
    search?: string;
    is_active?: boolean;
    page: number;
    limit: number;
  }): Promise<{ items: StorageLocation[]; meta: PaginationMeta }> {
    let query = this.db.from('storage_locations').select('*', { count: 'exact' });
    if (typeof params.is_active === 'boolean') query = query.eq('is_active', params.is_active);
    if (params.search) {
      const s = sanitizeSearchTerm(params.search);
      if (s) query = query.or(`code.ilike.%${s}%,name.ilike.%${s}%,building.ilike.%${s}%,room.ilike.%${s}%`);
    }
    const from = (params.page - 1) * params.limit;
    const to = from + params.limit - 1;
    const { data, error, count } = await query.order('code', { ascending: true }).range(from, to);
    if (error) throw mapPgError(error, 'Gagal memuat daftar lokasi penyimpanan.');
    return {
      items: (data as StorageLocation[]) ?? [],
      meta: buildMeta(params.page, params.limit, count ?? 0),
    };
  }

  async createLocation(
    input: {
      code: string;
      name: string;
      building: string;
      room: string;
      rack?: string | null;
      capacity: number;
      description?: string | null;
    },
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<StorageLocation> {
    const { data, error } = await this.db
      .from('storage_locations')
      .insert({
        code: input.code.trim().toUpperCase(),
        name: input.name.trim(),
        building: input.building.trim(),
        room: input.room.trim(),
        rack: input.rack?.trim() || null,
        capacity: input.capacity,
        description: input.description?.trim() || null,
      })
      .select('*')
      .single();
    if (error) throw mapPgError(error, 'Gagal menambah lokasi penyimpanan.');

    await this.writeAudit(
      actor,
      'LOCATION_CREATED',
      'storage_locations',
      data.id,
      `Lokasi penyimpanan ${data.code} (${data.name}) ditambahkan`,
      null,
      data,
      ctx,
    );
    return data as StorageLocation;
  }

  async updateLocation(
    id: string,
    input: Partial<Omit<StorageLocation, 'id' | 'created_at' | 'updated_at'>>,
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<StorageLocation> {
    const { data: before } = await this.db
      .from('storage_locations')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (!before) throw new AppError(404, 'LOCATION_NOT_FOUND', 'Lokasi penyimpanan tidak ditemukan.');

    const { data, error } = await this.db
      .from('storage_locations')
      .update(input)
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw mapPgError(error, 'Gagal memperbarui lokasi penyimpanan.');

    await this.writeAudit(
      actor,
      'LOCATION_UPDATED',
      'storage_locations',
      id,
      `Lokasi penyimpanan ${data.code} diperbarui`,
      before,
      data,
      ctx,
    );
    return data as StorageLocation;
  }

  // ---------------------------------------------------------------------------
  // CASES
  // ---------------------------------------------------------------------------
  async listCases(params: {
    search?: string;
    status?: string;
    page: number;
    limit: number;
  }): Promise<{ items: CaseRecord[]; meta: PaginationMeta }> {
    let query = this.db.from('cases').select('*', { count: 'exact' });
    if (params.status) query = query.eq('status', params.status);
    if (params.search) {
      const s = sanitizeSearchTerm(params.search);
      if (s) query = query.or(`case_reference_number.ilike.%${s}%,title.ilike.%${s}%,handling_unit.ilike.%${s}%`);
    }
    const from = (params.page - 1) * params.limit;
    const to = from + params.limit - 1;
    const { data, error, count } = await query
      .order('created_at', { ascending: false })
      .range(from, to);
    if (error) throw mapPgError(error, 'Gagal memuat daftar perkara.');
    return {
      items: (data as CaseRecord[]) ?? [],
      meta: buildMeta(params.page, params.limit, count ?? 0),
    };
  }

  async getCaseById(id: string): Promise<CaseRecord | null> {
    const { data, error } = await this.db.from('cases').select('*').eq('id', id).maybeSingle();
    if (error) throw mapPgError(error, 'Gagal memuat detail perkara.');
    return (data as CaseRecord | null) ?? null;
  }

  async createCase(
    input: {
      case_reference_number: string;
      title: string;
      case_type: string;
      status: CaseRecord['status'];
      handling_unit: string;
      notes?: string | null;
    },
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<CaseRecord> {
    const { data, error } = await this.db
      .from('cases')
      .insert({
        case_reference_number: input.case_reference_number.trim(),
        title: input.title.trim(),
        case_type: input.case_type.trim(),
        status: input.status,
        handling_unit: input.handling_unit.trim(),
        notes: input.notes?.trim() || null,
        created_by: actor.id,
      })
      .select('*')
      .single();
    if (error) throw mapPgError(error, 'Gagal menambahkan referensi perkara.');

    await this.writeAudit(
      actor,
      'CASE_CREATED',
      'cases',
      data.id,
      `Referensi perkara ${data.case_reference_number} ditambahkan`,
      null,
      data,
      ctx,
    );
    return data as CaseRecord;
  }

  async updateCase(
    id: string,
    input: Partial<Omit<CaseRecord, 'id' | 'created_at' | 'updated_at' | 'created_by'>>,
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<CaseRecord> {
    const before = await this.getCaseById(id);
    if (!before) throw new AppError(404, 'CASE_NOT_FOUND', 'Referensi perkara tidak ditemukan.');

    const { data, error } = await this.db
      .from('cases')
      .update(input)
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw mapPgError(error, 'Gagal memperbarui referensi perkara.');

    await this.writeAudit(
      actor,
      'CASE_UPDATED',
      'cases',
      id,
      `Referensi perkara ${data.case_reference_number} diperbarui`,
      before as unknown as Record<string, unknown>,
      data,
      ctx,
    );
    return data as CaseRecord;
  }

  // ---------------------------------------------------------------------------
  // EVIDENCE ITEMS
  // ---------------------------------------------------------------------------
  private async enrichEvidenceItems(items: EvidenceItem[]): Promise<EvidenceItem[]> {
    if (items.length === 0) return items;

    const locationIds = [...new Set(items.map((i) => i.storage_location_id).filter(Boolean))] as string[];
    const userIds = [
      ...new Set(
        items.flatMap((i) => [i.recorded_by, i.verified_by]).filter(Boolean),
      ),
    ] as string[];

    const [locRes, profRes] = await Promise.all([
      locationIds.length > 0
        ? this.db.from('storage_locations').select('id, name, code').in('id', locationIds)
        : Promise.resolve({ data: [] as Array<{ id: string; name: string; code: string }> }),
      userIds.length > 0
        ? this.db.from('profiles').select('id, full_name').in('id', userIds)
        : Promise.resolve({ data: [] as Array<{ id: string; full_name: string }> }),
    ]);

    const locMap = new Map((locRes.data ?? []).map((l) => [l.id, `${l.code} - ${l.name}`]));
    const profMap = new Map((profRes.data ?? []).map((p) => [p.id, p.full_name]));

    return items.map((item) => ({
      ...item,
      location_name: item.storage_location_id ? locMap.get(item.storage_location_id) ?? null : null,
      recorder_name: profMap.get(item.recorded_by) ?? null,
      verifier_name: item.verified_by ? profMap.get(item.verified_by) ?? null : null,
    }));
  }

  private async canActorAccessEvidence(item: EvidenceItem, actor: UserProfile): Promise<boolean> {
    if (actor.role === 'admin' || actor.role === 'pimpinan') return true;
    if (item.recorded_by === actor.id) return true;

    const { data } = await this.db
      .from('evidence_transfers')
      .select('id')
      .eq('evidence_id', item.id)
      .or(`handed_over_by.eq.${actor.id},received_by.eq.${actor.id},requested_by.eq.${actor.id}`)
      .limit(1);
    return (data?.length ?? 0) > 0;
  }

  async listEvidence(
    query: EvidenceListQuery,
    actor: UserProfile,
  ): Promise<{ items: EvidenceItem[]; meta: PaginationMeta }> {
    let qb = this.db
      .from('evidence_items')
      .select('*', { count: 'exact' })
      .eq('is_deleted', false);

    // RBAC scope: Petugas hanya melihat barang sesuai penugasan (pencatat atau terkait perpindahan)
    if (actor.role === 'petugas') {
      const { data: transferLinks } = await this.db
        .from('evidence_transfers')
        .select('evidence_id')
        .or(`handed_over_by.eq.${actor.id},received_by.eq.${actor.id},requested_by.eq.${actor.id}`);
      const linkedIds = [...new Set((transferLinks ?? []).map((t) => t.evidence_id))];
      if (linkedIds.length > 0) {
        qb = qb.or(`recorded_by.eq.${actor.id},id.in.(${linkedIds.join(',')})`);
      } else {
        qb = qb.eq('recorded_by', actor.id);
      }
    }

    if (query.category) qb = qb.eq('category', query.category);
    if (query.status) qb = qb.eq('management_status', query.status);
    if (query.location_id) qb = qb.eq('storage_location_id', query.location_id);
    if (query.case_id) qb = qb.eq('case_id', query.case_id);
    if (query.date_from) qb = qb.gte('received_date', query.date_from);
    if (query.date_to) qb = qb.lte('received_date', query.date_to);
    if (query.search) {
      const s = sanitizeSearchTerm(query.search);
      if (s) {
        qb = qb.or(
          `registration_code.ilike.%${s}%,name.ilike.%${s}%,case_reference_number.ilike.%${s}%,description.ilike.%${s}%`,
        );
      }
    }

    const sortBy = query.sort_by ?? 'created_at';
    const ascending = query.sort_order === 'asc';
    const from = (query.page - 1) * query.limit;
    const to = from + query.limit - 1;

    const { data, error, count } = await qb.order(sortBy, { ascending }).range(from, to);
    if (error) throw mapPgError(error, 'Gagal memuat daftar barang bukti.');

    const enriched = await this.enrichEvidenceItems((data as EvidenceItem[]) ?? []);
    return {
      items: enriched,
      meta: buildMeta(query.page, query.limit, count ?? 0),
    };
  }

  async getEvidenceById(id: string, actor: UserProfile): Promise<EvidenceItem | null> {
    const { data, error } = await this.db
      .from('evidence_items')
      .select('*')
      .eq('id', id)
      .eq('is_deleted', false)
      .maybeSingle();
    if (error) throw mapPgError(error, 'Gagal memuat detail barang bukti.');
    if (!data) return null;

    const item = data as EvidenceItem;
    const allowed = await this.canActorAccessEvidence(item, actor);
    if (!allowed) {
      throw new AppError(403, 'FORBIDDEN', 'Anda tidak berwenang mengakses data barang bukti ini.');
    }

    const [enriched] = await this.enrichEvidenceItems([item]);
    const { data: photos } = await this.db
      .from('evidence_photos')
      .select('*')
      .eq('evidence_id', item.id)
      .order('created_at', { ascending: false });

    const photosWithUrls: EvidencePhoto[] = [];
    for (const p of (photos as EvidencePhoto[]) ?? []) {
      const { data: signed } = await this.db.storage
        .from(p.storage_bucket)
        .createSignedUrl(p.storage_path, 900);
      photosWithUrls.push({ ...p, signed_url: signed?.signedUrl });
    }

    return { ...enriched, photos: photosWithUrls };
  }

  async getEvidenceByQrToken(token: string, actor: UserProfile): Promise<EvidenceItem | null> {
    const { data, error } = await this.db
      .from('evidence_items')
      .select('id')
      .eq('qr_token', token)
      .eq('is_deleted', false)
      .maybeSingle();
    if (error) throw mapPgError(error, 'Gagal memverifikasi QR code.');
    if (!data) return null;
    return this.getEvidenceById(data.id, actor);
  }

  async createEvidence(
    input: CreateEvidenceInput,
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<EvidenceItem> {
    // Generate registration_code aman dari server sequence bila tidak disediakan
    let registrationCode = input.registration_code?.trim();
    if (!registrationCode) {
      const { data: generatedCode, error: seqErr } = await this.db.rpc(
        'generate_evidence_registration_code',
      );
      if (seqErr || !generatedCode) {
        const year = new Date().getFullYear();
        registrationCode = `BRB-${year}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      } else {
        registrationCode = String(generatedCode);
      }
    }

    let caseReferenceNumber = input.case_reference_number?.trim() || null;
    if (input.case_id && !caseReferenceNumber) {
      const c = await this.getCaseById(input.case_id);
      if (!c) throw new AppError(400, 'CASE_NOT_FOUND', 'Referensi perkara yang dipilih tidak ditemukan.');
      caseReferenceNumber = c.case_reference_number;
    }

    const initialStatus = input.submit_immediately ? 'MENUNGGU_VERIFIKASI' : 'DRAFT';
    const qrToken = generateOpaqueQrToken();

    const { data, error } = await this.db
      .from('evidence_items')
      .insert({
        registration_code: registrationCode,
        qr_token: qrToken,
        name: input.name.trim(),
        category: input.category.trim(),
        description: input.description.trim(),
        case_id: input.case_id ?? null,
        case_reference_number: caseReferenceNumber,
        received_date: input.received_date,
        initial_condition: input.initial_condition,
        current_condition: input.initial_condition,
        management_status: initialStatus,
        storage_location_id: input.storage_location_id ?? null,
        recorded_by: actor.id,
        notes: input.notes?.trim() || null,
      })
      .select('*')
      .single();

    if (error) throw mapPgError(error, 'Gagal menyimpan barang bukti baru.');

    if (input.submit_immediately) {
      const { error: verErr } = await this.db.from('verification_records').insert({
        evidence_id: data.id,
        action: 'DIAJUKAN',
        previous_status: 'DRAFT',
        new_status: 'MENUNGGU_VERIFIKASI',
        reason: 'Pengajuan verifikasi langsung saat pendaftaran.',
        actor_id: actor.id,
      });
      if (verErr) throw mapPgError(verErr, 'Gagal mencatat riwayat pengajuan verifikasi.');
    }

    await this.writeAudit(
      actor,
      'EVIDENCE_CREATED',
      'evidence_items',
      data.id,
      `Barang bukti ${data.registration_code} (${data.name}) didaftarkan`,
      null,
      data,
      ctx,
    );

    const [enriched] = await this.enrichEvidenceItems([data as EvidenceItem]);
    return enriched;
  }

  async updateEvidence(
    id: string,
    input: UpdateEvidenceInput,
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<EvidenceItem> {
    const existing = await this.getEvidenceById(id, actor);
    if (!existing) throw new AppError(404, 'EVIDENCE_NOT_FOUND', 'Barang bukti tidak ditemukan.');

    // Jangan izinkan data berstatus TERVERIFIKASI diubah diam-diam!
    if (!['DRAFT', 'PERLU_PERBAIKAN'].includes(existing.management_status)) {
      throw new AppError(
        409,
        'EVIDENCE_LOCKED',
        `Data dengan status ${existing.management_status} tidak dapat diubah langsung. Gunakan mekanisme pengajuan koreksi resmi.`,
      );
    }

    if (actor.role === 'petugas' && existing.recorded_by !== actor.id) {
      throw new AppError(403, 'FORBIDDEN', 'Anda hanya dapat mengubah barang bukti yang Anda catat sendiri.');
    }

    const updatePayload: Record<string, unknown> = {};
    if (input.name !== undefined) updatePayload.name = input.name.trim();
    if (input.category !== undefined) updatePayload.category = input.category.trim();
    if (input.description !== undefined) updatePayload.description = input.description.trim();
    if (input.case_id !== undefined) updatePayload.case_id = input.case_id;
    if (input.case_reference_number !== undefined) {
      updatePayload.case_reference_number = input.case_reference_number;
    } else if (input.case_id) {
      const c = await this.getCaseById(input.case_id);
      if (!c) throw new AppError(400, 'CASE_NOT_FOUND', 'Referensi perkara yang dipilih tidak ditemukan.');
      updatePayload.case_reference_number = c.case_reference_number;
    }
    if (input.received_date !== undefined) updatePayload.received_date = input.received_date;
    if (input.initial_condition !== undefined) updatePayload.initial_condition = input.initial_condition;
    if (input.current_condition !== undefined) updatePayload.current_condition = input.current_condition;
    if (input.storage_location_id !== undefined)
      updatePayload.storage_location_id = input.storage_location_id;
    if (input.notes !== undefined) updatePayload.notes = input.notes;

    const { data, error } = await this.db
      .from('evidence_items')
      .update(updatePayload)
      .eq('id', id)
      .in('management_status', ['DRAFT', 'PERLU_PERBAIKAN'])
      .select('*')
      .maybeSingle();
    if (error) throw mapPgError(error, 'Gagal memperbarui data barang bukti.');
    if (!data) {
      throw new AppError(
        409,
        'EVIDENCE_LOCKED',
        'Status barang bukti telah berubah. Muat ulang halaman sebelum menyimpan.',
      );
    }

    await this.writeAudit(
      actor,
      'EVIDENCE_UPDATED',
      'evidence_items',
      id,
      `Data barang bukti ${existing.registration_code} diperbarui`,
      existing as unknown as Record<string, unknown>,
      data,
      ctx,
    );

    const [enriched] = await this.enrichEvidenceItems([data as EvidenceItem]);
    return enriched;
  }

  async submitEvidence(
    id: string,
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<EvidenceItem> {
    const existing = await this.getEvidenceById(id, actor);
    if (!existing) throw new AppError(404, 'EVIDENCE_NOT_FOUND', 'Barang bukti tidak ditemukan.');

    if (actor.role === 'petugas' && existing.recorded_by !== actor.id) {
      throw new AppError(403, 'FORBIDDEN', 'Anda hanya dapat mengajukan barang bukti yang Anda catat.');
    }

    if (!['DRAFT', 'PERLU_PERBAIKAN'].includes(existing.management_status)) {
      throw new AppError(
        400,
        'INVALID_STATUS_TRANSITION',
        `Barang bukti dengan status ${existing.management_status} tidak dapat diajukan verifikasi.`,
      );
    }

    const { data, error } = await this.db
      .from('evidence_items')
      .update({ management_status: 'MENUNGGU_VERIFIKASI' })
      .eq('id', id)
      .in('management_status', ['DRAFT', 'PERLU_PERBAIKAN'])
      .select('*')
      .maybeSingle();
    if (error) throw mapPgError(error, 'Gagal mengajukan barang bukti untuk verifikasi.');
    if (!data) {
      throw new AppError(
        409,
        'INVALID_STATUS_TRANSITION',
        'Status barang bukti telah berubah. Muat ulang data terlebih dahulu.',
      );
    }

    const { error: verErr } = await this.db.from('verification_records').insert({
      evidence_id: id,
      action: 'DIAJUKAN',
      previous_status: existing.management_status,
      new_status: 'MENUNGGU_VERIFIKASI',
      reason: 'Diajukan untuk pemeriksaan verifikasi admin.',
      actor_id: actor.id,
    });
    if (verErr) throw mapPgError(verErr, 'Gagal mencatat riwayat pengajuan verifikasi.');

    await this.writeAudit(
      actor,
      'EVIDENCE_SUBMITTED',
      'evidence_items',
      id,
      `Barang bukti ${existing.registration_code} diajukan untuk verifikasi`,
      existing as unknown as Record<string, unknown>,
      data,
      ctx,
    );

    const [enriched] = await this.enrichEvidenceItems([data as EvidenceItem]);
    return enriched;
  }

  async getEvidenceHistory(
    id: string,
    actor: UserProfile,
  ): Promise<{
    verifications: VerificationRecord[];
    transfers: EvidenceTransfer[];
    corrections: CorrectionRequest[];
    audits: AuditLog[];
  }> {
    const item = await this.getEvidenceById(id, actor);
    if (!item) throw new AppError(404, 'EVIDENCE_NOT_FOUND', 'Barang bukti tidak ditemukan.');

    const [verRes, trRes, corrRes, audRes] = await Promise.all([
      this.db
        .from('verification_records')
        .select('*')
        .eq('evidence_id', id)
        .order('created_at', { ascending: false }),
      this.db
        .from('evidence_transfers')
        .select('*')
        .eq('evidence_id', id)
        .order('created_at', { ascending: false }),
      this.db
        .from('evidence_correction_requests')
        .select('*')
        .eq('evidence_id', id)
        .order('created_at', { ascending: false }),
      this.db
        .from('audit_logs')
        .select('*')
        .eq('entity_id', id)
        .order('created_at', { ascending: false })
        .limit(50),
    ]);

    const enrichedTransfers = await this.enrichTransfers(
      (trRes.data as EvidenceTransfer[]) ?? [],
    );

    return {
      verifications: (verRes.data as VerificationRecord[]) ?? [],
      transfers: enrichedTransfers,
      corrections: (corrRes.data as CorrectionRequest[]) ?? [],
      audits: (audRes.data as AuditLog[]) ?? [],
    };
  }

  // ---------------------------------------------------------------------------
  // PHOTOS (Private Supabase Storage)
  // ---------------------------------------------------------------------------
  async uploadEvidencePhoto(
    evidenceId: string,
    file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
    caption: string | null,
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<EvidencePhoto> {
    if (!ALLOWED_PHOTO_MIMES.has(file.mimetype)) {
      throw new AppError(
        400,
        'INVALID_FILE_TYPE',
        'Format file tidak diizinkan. Hanya JPEG, PNG, atau WEBP yang diterima.',
      );
    }
    if (file.size <= 0 || file.size > MAX_PHOTO_BYTES) {
      throw new AppError(400, 'INVALID_FILE_SIZE', 'Ukuran file foto harus antara 1 byte hingga 5 MB.');
    }

    const item = await this.getEvidenceById(evidenceId, actor);
    if (!item) throw new AppError(404, 'EVIDENCE_NOT_FOUND', 'Barang bukti tidak ditemukan.');

    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg';
    const safeFileName = `${crypto.randomUUID()}${safeExt}`;
    const storagePath = `evidence/${evidenceId}/${safeFileName}`;

    const { error: uploadError } = await this.db.storage
      .from(env.SUPABASE_STORAGE_BUCKET)
      .upload(storagePath, file.buffer, {
        contentType: file.mimetype,
        upsert: false,
      });
    if (uploadError) {
      throw new AppError(500, 'STORAGE_UPLOAD_FAILED', `Gagal mengunggah foto: ${uploadError.message}`);
    }

    const cleanOriginalName = path.basename(file.originalname).replace(/[^a-zA-Z0-9._-]/g, '_');

    const { data, error } = await this.db
      .from('evidence_photos')
      .insert({
        evidence_id: evidenceId,
        storage_bucket: env.SUPABASE_STORAGE_BUCKET,
        storage_path: storagePath,
        file_name: cleanOriginalName,
        mime_type: file.mimetype,
        file_size_bytes: file.size,
        caption: caption?.trim() || null,
        uploaded_by: actor.id,
      })
      .select('*')
      .single();

    if (error) {
      await this.db.storage.from(env.SUPABASE_STORAGE_BUCKET).remove([storagePath]);
      throw mapPgError(error, 'Gagal menyimpan metadata foto barang bukti.');
    }

    const { data: signed } = await this.db.storage
      .from(env.SUPABASE_STORAGE_BUCKET)
      .createSignedUrl(storagePath, 900);

    await this.writeAudit(
      actor,
      'EVIDENCE_PHOTO_UPLOADED',
      'evidence_photos',
      data.id,
      `Foto dokumentasi diunggah untuk barang bukti ${item.registration_code}`,
      null,
      data,
      ctx,
    );

    return { ...(data as EvidencePhoto), signed_url: signed?.signedUrl };
  }

  async getPhotoSignedUrl(
    evidenceId: string,
    photoId: string,
    actor: UserProfile,
  ): Promise<{ photo: EvidencePhoto; signed_url: string; expires_in: number }> {
    // Verifikasi hak akses barang bukti sebelum menerbitkan signed URL privat
    const item = await this.getEvidenceById(evidenceId, actor);
    if (!item) throw new AppError(404, 'EVIDENCE_NOT_FOUND', 'Barang bukti tidak ditemukan.');

    const { data, error } = await this.db
      .from('evidence_photos')
      .select('*')
      .eq('id', photoId)
      .eq('evidence_id', evidenceId)
      .maybeSingle();
    if (error) throw mapPgError(error, 'Gagal memuat metadata foto.');
    if (!data) throw new AppError(404, 'PHOTO_NOT_FOUND', 'Foto barang bukti tidak ditemukan.');

    const expiresIn = 900;
    const { data: signed, error: signErr } = await this.db.storage
      .from(data.storage_bucket)
      .createSignedUrl(data.storage_path, expiresIn);
    if (signErr || !signed?.signedUrl) {
      throw new AppError(500, 'SIGNED_URL_ERROR', 'Gagal membuat tautan sementara untuk foto privat.');
    }

    return {
      photo: data as EvidencePhoto,
      signed_url: signed.signedUrl,
      expires_in: expiresIn,
    };
  }

  // ---------------------------------------------------------------------------
  // VERIFICATIONS & CORRECTIONS
  // ---------------------------------------------------------------------------
  async listPendingVerifications(params: {
    page: number;
    limit: number;
    search?: string;
  }): Promise<{ items: EvidenceItem[]; meta: PaginationMeta }> {
    let qb = this.db
      .from('evidence_items')
      .select('*', { count: 'exact' })
      .eq('is_deleted', false)
      .eq('management_status', 'MENUNGGU_VERIFIKASI');

    if (params.search) {
      const s = sanitizeSearchTerm(params.search);
      if (s) qb = qb.or(`registration_code.ilike.%${s}%,name.ilike.%${s}%,case_reference_number.ilike.%${s}%`);
    }

    const from = (params.page - 1) * params.limit;
    const to = from + params.limit - 1;
    const { data, error, count } = await qb
      .order('updated_at', { ascending: true })
      .range(from, to);
    if (error) throw mapPgError(error, 'Gagal memuat antrean verifikasi.');

    const enriched = await this.enrichEvidenceItems((data as EvidenceItem[]) ?? []);
    return {
      items: enriched,
      meta: buildMeta(params.page, params.limit, count ?? 0),
    };
  }

  async verifyEvidence(
    evidenceId: string,
    decision: 'DISETUJUI' | 'DIKEMBALIKAN',
    reason: string | null,
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<EvidenceItem> {
    const { data, error } = await this.db.rpc('verify_evidence_tx', {
      p_evidence_id: evidenceId,
      p_actor_id: actor.id,
      p_decision: decision,
      p_reason: reason,
      p_ip_address: ctx.ipAddress,
      p_user_agent: ctx.userAgent,
    });
    if (error) throw mapPgError(error, 'Gagal memproses verifikasi barang bukti.');

    const [enriched] = await this.enrichEvidenceItems([data as EvidenceItem]);
    return enriched;
  }

  async createCorrectionRequest(
    evidenceId: string,
    input: { reason: string; proposed_changes: Record<string, unknown> },
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<CorrectionRequest> {
    const item = await this.getEvidenceById(evidenceId, actor);
    if (!item) throw new AppError(404, 'EVIDENCE_NOT_FOUND', 'Barang bukti tidak ditemukan.');

    if (item.management_status !== 'TERVERIFIKASI') {
      throw new AppError(
        400,
        'CORRECTION_NOT_APPLICABLE',
        'Pengajuan koreksi resmi hanya berlaku untuk barang bukti berstatus TERVERIFIKASI.',
      );
    }

    const { data, error } = await this.db
      .from('evidence_correction_requests')
      .insert({
        evidence_id: evidenceId,
        requested_by: actor.id,
        reason: input.reason.trim(),
        proposed_changes: input.proposed_changes,
        status: 'MENUNGGU',
      })
      .select('*')
      .single();
    if (error) throw mapPgError(error, 'Gagal membuat pengajuan koreksi.');

    const { error: verErr } = await this.db.from('verification_records').insert({
      evidence_id: evidenceId,
      action: 'KOREKSI_DIAJUKAN',
      previous_status: item.management_status,
      new_status: item.management_status,
      reason: input.reason.trim(),
      correction_payload: input.proposed_changes,
      actor_id: actor.id,
    });
    if (verErr) throw mapPgError(verErr, 'Gagal mencatat riwayat pengajuan koreksi.');

    await this.writeAudit(
      actor,
      'CORRECTION_REQUESTED',
      'evidence_correction_requests',
      data.id,
      `Pengajuan koreksi dibuat untuk barang bukti ${item.registration_code}`,
      null,
      data,
      ctx,
    );

    return data as CorrectionRequest;
  }

  async listCorrectionRequests(evidenceId: string, actor: UserProfile): Promise<CorrectionRequest[]> {
    const item = await this.getEvidenceById(evidenceId, actor);
    if (!item) throw new AppError(404, 'EVIDENCE_NOT_FOUND', 'Barang bukti tidak ditemukan.');

    const { data, error } = await this.db
      .from('evidence_correction_requests')
      .select('*')
      .eq('evidence_id', evidenceId)
      .order('created_at', { ascending: false });
    if (error) throw mapPgError(error, 'Gagal memuat daftar pengajuan koreksi.');
    return (data as CorrectionRequest[]) ?? [];
  }

  async reviewCorrectionRequest(
    correctionId: string,
    decision: 'DISETUJUI' | 'DITOLAK',
    reviewNotes: string | null,
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<EvidenceItem> {
    const { data, error } = await this.db.rpc('review_correction_tx', {
      p_correction_id: correctionId,
      p_actor_id: actor.id,
      p_decision: decision,
      p_review_notes: reviewNotes,
      p_ip_address: ctx.ipAddress,
      p_user_agent: ctx.userAgent,
    });
    if (error) throw mapPgError(error, 'Gagal meninjau pengajuan koreksi.');
    const [enriched] = await this.enrichEvidenceItems([data as EvidenceItem]);
    return enriched;
  }

  // ---------------------------------------------------------------------------
  // TRANSFERS
  // ---------------------------------------------------------------------------
  private async enrichTransfers(transfers: EvidenceTransfer[]): Promise<EvidenceTransfer[]> {
    if (transfers.length === 0) return transfers;
    const evIds = [...new Set(transfers.map((t) => t.evidence_id))];
    const locIds = [
      ...new Set(transfers.flatMap((t) => [t.from_location_id, t.to_location_id]).filter(Boolean)),
    ] as string[];
    const userIds = [
      ...new Set(
        transfers
          .flatMap((t) => [t.handed_over_by, t.received_by, t.requested_by, t.confirmed_by])
          .filter(Boolean),
      ),
    ] as string[];

    const [evRes, locRes, profRes] = await Promise.all([
      this.db.from('evidence_items').select('id, name, registration_code').in('id', evIds),
      locIds.length > 0
        ? this.db.from('storage_locations').select('id, code, name').in('id', locIds)
        : Promise.resolve({ data: [] as Array<{ id: string; code: string; name: string }> }),
      userIds.length > 0
        ? this.db.from('profiles').select('id, full_name').in('id', userIds)
        : Promise.resolve({ data: [] as Array<{ id: string; full_name: string }> }),
    ]);

    const evMap = new Map((evRes.data ?? []).map((e) => [e.id, e]));
    const locMap = new Map((locRes.data ?? []).map((l) => [l.id, `${l.code} - ${l.name}`]));
    const profMap = new Map((profRes.data ?? []).map((p) => [p.id, p.full_name]));

    return transfers.map((t) => ({
      ...t,
      evidence_name: evMap.get(t.evidence_id)?.name,
      evidence_code: evMap.get(t.evidence_id)?.registration_code,
      from_location_name: t.from_location_id ? locMap.get(t.from_location_id) ?? null : null,
      to_location_name: locMap.get(t.to_location_id) ?? null,
      handed_over_name: profMap.get(t.handed_over_by) ?? null,
      received_by_name: t.received_by ? profMap.get(t.received_by) ?? null : null,
    }));
  }

  async listTransfers(
    params: { status?: TransferStatus; evidence_id?: string; page: number; limit: number },
    actor: UserProfile,
  ): Promise<{ items: EvidenceTransfer[]; meta: PaginationMeta }> {
    let qb = this.db.from('evidence_transfers').select('*', { count: 'exact' });
    if (actor.role === 'petugas') {
      qb = qb.or(
        `requested_by.eq.${actor.id},handed_over_by.eq.${actor.id},received_by.eq.${actor.id}`,
      );
    }
    if (params.status) qb = qb.eq('status', params.status);
    if (params.evidence_id) qb = qb.eq('evidence_id', params.evidence_id);

    const from = (params.page - 1) * params.limit;
    const to = from + params.limit - 1;
    const { data, error, count } = await qb
      .order('requested_at', { ascending: false })
      .range(from, to);
    if (error) throw mapPgError(error, 'Gagal memuat data perpindahan barang bukti.');

    const enriched = await this.enrichTransfers((data as EvidenceTransfer[]) ?? []);
    return {
      items: enriched,
      meta: buildMeta(params.page, params.limit, count ?? 0),
    };
  }

  async createTransfer(
    input: CreateTransferInput,
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<EvidenceTransfer> {
    const item = await this.getEvidenceById(input.evidence_id, actor);
    if (!item) throw new AppError(404, 'EVIDENCE_NOT_FOUND', 'Barang bukti tidak ditemukan.');

    const { data, error } = await this.db.rpc('create_transfer_tx', {
      p_evidence_id: input.evidence_id,
      p_to_location_id: input.to_location_id,
      p_handed_over_by: actor.id,
      p_received_by: input.received_by ?? null,
      p_requested_by: actor.id,
      p_item_condition: input.item_condition,
      p_notes: input.notes ?? null,
      p_proof_photo_path: null,
      p_ip_address: ctx.ipAddress,
      p_user_agent: ctx.userAgent,
    });
    if (error) throw mapPgError(error, 'Gagal mengajukan perpindahan barang bukti.');
    const [enriched] = await this.enrichTransfers([data as EvidenceTransfer]);
    return enriched;
  }

  async confirmTransfer(
    transferId: string,
    input: { item_condition?: EvidenceCondition; notes?: string | null },
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<EvidenceTransfer> {
    const { data, error } = await this.db.rpc('confirm_transfer_tx', {
      p_transfer_id: transferId,
      p_actor_id: actor.id,
      p_item_condition: input.item_condition ?? null,
      p_notes: input.notes ?? null,
      p_ip_address: ctx.ipAddress,
      p_user_agent: ctx.userAgent,
    });
    if (error) throw mapPgError(error, 'Gagal mengonfirmasi perpindahan barang bukti.');
    const [enriched] = await this.enrichTransfers([data as EvidenceTransfer]);
    return enriched;
  }

  async rejectTransfer(
    transferId: string,
    reason: string,
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<EvidenceTransfer> {
    const { data, error } = await this.db.rpc('reject_transfer_tx', {
      p_transfer_id: transferId,
      p_actor_id: actor.id,
      p_reason: reason,
      p_ip_address: ctx.ipAddress,
      p_user_agent: ctx.userAgent,
    });
    if (error) throw mapPgError(error, 'Gagal menolak perpindahan barang bukti.');
    const [enriched] = await this.enrichTransfers([data as EvidenceTransfer]);
    return enriched;
  }

  async cancelTransfer(
    transferId: string,
    reason: string | null,
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<EvidenceTransfer> {
    const { data: existing } = await this.db
      .from('evidence_transfers')
      .select('*')
      .eq('id', transferId)
      .maybeSingle();
    if (!existing) throw new AppError(404, 'TRANSFER_NOT_FOUND', 'Transaksi perpindahan tidak ditemukan.');
    if (actor.role !== 'admin' && existing.requested_by !== actor.id) {
      throw new AppError(403, 'FORBIDDEN', 'Hanya pengaju atau Admin yang dapat membatalkan perpindahan.');
    }
    if (!['DIAJUKAN', 'MENUNGGU_KONFIRMASI'].includes(existing.status)) {
      throw new AppError(400, 'TRANSFER_FINALIZED', 'Transaksi perpindahan sudah selesai diproses.');
    }

    const { data, error } = await this.db
      .from('evidence_transfers')
      .update({
        status: 'DIBATALKAN',
        rejection_reason: reason ?? 'Dibatalkan oleh pengaju.',
        confirmed_at: new Date().toISOString(),
      })
      .eq('id', transferId)
      .in('status', ['DIAJUKAN', 'MENUNGGU_KONFIRMASI'])
      .select('*')
      .maybeSingle();
    if (error) throw mapPgError(error, 'Gagal membatalkan perpindahan.');
    if (!data) {
      throw new AppError(
        409,
        'TRANSFER_FINALIZED',
        'Transaksi perpindahan sudah selesai diproses oleh pihak lain.',
      );
    }

    const { error: evUpdateErr } = await this.db
      .from('evidence_items')
      .update({ management_status: 'TERVERIFIKASI' })
      .eq('id', existing.evidence_id)
      .eq('management_status', 'DALAM_PERPINDAHAN');
    if (evUpdateErr) throw mapPgError(evUpdateErr, 'Gagal mengembalikan status barang bukti.');

    await this.writeAudit(
      actor,
      'TRANSFER_CANCELLED',
      'evidence_transfers',
      transferId,
      'Pengajuan perpindahan barang bukti dibatalkan',
      existing,
      data,
      ctx,
    );

    const [enriched] = await this.enrichTransfers([data as EvidenceTransfer]);
    return enriched;
  }

  // ---------------------------------------------------------------------------
  // REPORTS & SUMMARY
  // ---------------------------------------------------------------------------
  async getDashboardSummary(
    params: { date_from?: string; date_to?: string },
    actor: UserProfile,
  ): Promise<DashboardSummary> {
    let qb = this.db
      .from('evidence_items')
      .select('category, management_status, received_date, created_at')
      .eq('is_deleted', false);
    if (actor.role === 'petugas') {
      const { data: transferLinks } = await this.db
        .from('evidence_transfers')
        .select('evidence_id')
        .or(`handed_over_by.eq.${actor.id},received_by.eq.${actor.id},requested_by.eq.${actor.id}`);
      const linkedIds = [...new Set((transferLinks ?? []).map((t) => t.evidence_id))];
      if (linkedIds.length > 0) {
        qb = qb.or(`recorded_by.eq.${actor.id},id.in.(${linkedIds.join(',')})`);
      } else {
        qb = qb.eq('recorded_by', actor.id);
      }
    }
    if (params.date_from) qb = qb.gte('received_date', params.date_from);
    if (params.date_to) qb = qb.lte('received_date', params.date_to);

    let auditQuery = this.db
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(10);
    if (actor.role === 'petugas') {
      auditQuery = auditQuery.eq('actor_id', actor.id);
    }

    const [itemsResult, auditsResult] = await Promise.all([qb, auditQuery]);
    const { data: itemsData, error } = itemsResult;
    if (error) throw mapPgError(error, 'Gagal memuat ringkasan statistik.');
    const items = (itemsData as Array<
      Pick<EvidenceItem, 'category' | 'management_status' | 'received_date' | 'created_at'>
    >) ?? [];

    const byCategoryMap = new Map<string, number>();
    const byStatusMap = new Map<string, number>();
    const monthlyMap = new Map<string, number>();

    let pendingVerification = 0;
    let storedVerified = 0;
    let inTransfer = 0;
    let needsRevision = 0;

    for (const item of items) {
      byCategoryMap.set(item.category, (byCategoryMap.get(item.category) ?? 0) + 1);
      byStatusMap.set(item.management_status, (byStatusMap.get(item.management_status) ?? 0) + 1);
      const monthKey = (item.received_date || item.created_at).slice(0, 7);
      monthlyMap.set(monthKey, (monthlyMap.get(monthKey) ?? 0) + 1);

      if (item.management_status === 'MENUNGGU_VERIFIKASI') pendingVerification++;
      if (item.management_status === 'TERVERIFIKASI') storedVerified++;
      if (item.management_status === 'DALAM_PERPINDAHAN') inTransfer++;
      if (item.management_status === 'PERLU_PERBAIKAN') needsRevision++;
    }

    const { data: audits } = auditsResult;

    return {
      total_evidence: items.length,
      pending_verification: pendingVerification,
      stored_verified: storedVerified,
      in_transfer: inTransfer,
      needs_revision: needsRevision,
      by_category: [...byCategoryMap.entries()].map(([category, count]) => ({ category, count })),
      by_status: [...byStatusMap.entries()].map(([status, count]) => ({ status, count })),
      monthly_trend: [...monthlyMap.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, count]) => ({ month, count })),
      recent_activities: (audits as AuditLog[]) ?? [],
    };
  }

  // ---------------------------------------------------------------------------
  // AUDIT LOGS
  // ---------------------------------------------------------------------------
  async listAuditLogs(params: {
    action?: string;
    entity_type?: string;
    actor_id?: string;
    date_from?: string;
    date_to?: string;
    page: number;
    limit: number;
  }): Promise<{ items: AuditLog[]; meta: PaginationMeta }> {
    let qb = this.db.from('audit_logs').select('*', { count: 'exact' });
    if (params.action) qb = qb.eq('action', params.action);
    if (params.entity_type) qb = qb.eq('entity_type', params.entity_type);
    if (params.actor_id) qb = qb.eq('actor_id', params.actor_id);
    if (params.date_from) qb = qb.gte('created_at', `${params.date_from}T00:00:00Z`);
    if (params.date_to) qb = qb.lte('created_at', `${params.date_to}T23:59:59Z`);

    const from = (params.page - 1) * params.limit;
    const to = from + params.limit - 1;
    const { data, error, count } = await qb
      .order('created_at', { ascending: false })
      .range(from, to);
    if (error) throw mapPgError(error, 'Gagal memuat log audit.');

    const logs = (data as AuditLog[]) ?? [];
    const actorIds = [...new Set(logs.map((l) => l.actor_id).filter(Boolean))] as string[];
    let nameMap = new Map<string, string>();
    if (actorIds.length > 0) {
      const { data: profiles } = await this.db
        .from('profiles')
        .select('id, full_name')
        .in('id', actorIds);
      nameMap = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));
    }

    return {
      items: logs.map((l) => ({
        ...l,
        actor_name: l.actor_id ? nameMap.get(l.actor_id) ?? null : 'Sistem',
      })),
      meta: buildMeta(params.page, params.limit, count ?? 0),
    };
  }
}
