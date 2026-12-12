import crypto from 'crypto';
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
  AuthTokenVerifier,
  CreateEvidenceInput,
  CreateTransferInput,
  DashboardSummary,
  EvidenceListQuery,
  SibarbuRepository,
  UpdateEvidenceInput,
} from './repository.interface';

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

function paginate<T>(items: T[], page: number, limit: number): { items: T[]; meta: PaginationMeta } {
  const start = (page - 1) * limit;
  return {
    items: items.slice(start, start + limit),
    meta: {
      page,
      limit,
      total: items.length,
      total_pages: Math.max(1, Math.ceil(items.length / limit)),
    },
  };
}

/**
 * Repositori in-memory khusus untuk pengujian otomatis (Vitest + Supertest).
 * Menegakkan seluruh aturan bisnis, unik, RBAC, pencegahan konfirmasi ganda,
 * dan immutability audit log secara identik dengan PostgreSQL.
 */
export class InMemoryTestRepository implements SibarbuRepository, AuthTokenVerifier {
  public profiles = new Map<string, UserProfile>();
  public passwords = new Map<string, string>();
  public tokens = new Map<string, string>(); // token -> userId
  public locations = new Map<string, StorageLocation>();
  public cases = new Map<string, CaseRecord>();
  public evidence = new Map<string, EvidenceItem>();
  public photos = new Map<string, EvidencePhoto>();
  public transfers = new Map<string, EvidenceTransfer>();
  public verifications: VerificationRecord[] = [];
  public corrections = new Map<string, CorrectionRequest>();
  public audits: AuditLog[] = [];
  private seq = 1;

  public seedUser(profile: UserProfile, password: string, token: string): void {
    this.profiles.set(profile.id, profile);
    this.passwords.set(profile.email, password);
    this.tokens.set(token, profile.id);
  }

  private recordAudit(
    actor: UserProfile,
    action: string,
    entityType: string,
    entityId: string | null,
    summary: string,
    beforeData: Record<string, unknown> | null,
    afterData: Record<string, unknown> | null,
    ctx: RequestActorContext,
  ): void {
    this.audits.unshift({
      id: crypto.randomUUID(),
      actor_id: actor.id,
      actor_role: actor.role,
      actor_name: actor.full_name,
      action,
      entity_type: entityType,
      entity_id: entityId,
      summary,
      before_data: beforeData,
      after_data: afterData,
      ip_address: ctx.ipAddress,
      user_agent: ctx.userAgent,
      created_at: new Date().toISOString(),
    });
  }

  // AuthTokenVerifier
  async verifyAccessToken(token: string): Promise<{ userId: string; email?: string }> {
    const userId = this.tokens.get(token);
    if (!userId) {
      throw new AppError(401, 'TOKEN_INVALID', 'Token autentikasi tidak valid atau telah kedaluwarsa.');
    }
    const profile = this.profiles.get(userId);
    return { userId, email: profile?.email };
  }

  async signInWithPassword(email: string, password: string) {
    const expected = this.passwords.get(email);
    const profile = [...this.profiles.values()].find((p) => p.email === email);
    if (!expected || expected !== password || !profile) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Email atau kata sandi tidak valid.');
    }
    const token = `tok-${profile.id}-${Date.now()}`;
    this.tokens.set(token, profile.id);
    return {
      access_token: token,
      refresh_token: `ref-${profile.id}`,
      expires_in: 3600,
      user_id: profile.id,
    };
  }

  async refreshSession(refreshToken: string) {
    const id = refreshToken.replace('ref-', '');
    const profile = this.profiles.get(id);
    if (!profile) throw new AppError(401, 'REFRESH_FAILED', 'Refresh token tidak valid.');
    const token = `tok-${profile.id}-${Date.now()}`;
    this.tokens.set(token, profile.id);
    return { access_token: token, refresh_token: refreshToken, expires_in: 3600, user_id: profile.id };
  }

  async createAuthUser(input: { email: string; password: string; full_name: string; role: UserRole }) {
    if (this.passwords.has(input.email)) {
      throw new AppError(409, 'USER_EXISTS', 'Email sudah terdaftar.');
    }
    const id = crypto.randomUUID();
    this.passwords.set(input.email, input.password);
    return { id };
  }

  async checkDatabaseHealth(): Promise<boolean> {
    return true;
  }

  async getProfileById(id: string): Promise<UserProfile | null> {
    return this.profiles.get(id) ?? null;
  }

  async listUsers(params: { search?: string; role?: UserRole; is_active?: boolean; page: number; limit: number }) {
    let list = [...this.profiles.values()];
    if (params.role) list = list.filter((u) => u.role === params.role);
    if (typeof params.is_active === 'boolean') list = list.filter((u) => u.is_active === params.is_active);
    if (params.search) {
      const s = params.search.toLowerCase();
      list = list.filter(
        (u) => u.full_name.toLowerCase().includes(s) || u.email.toLowerCase().includes(s),
      );
    }
    return paginate(list, params.page, params.limit);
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
    const now = new Date().toISOString();
    const profile: UserProfile = {
      id: input.id,
      nip: input.nip ?? null,
      full_name: input.full_name,
      email: input.email,
      role: input.role,
      unit_kerja: input.unit_kerja,
      phone: input.phone ?? null,
      is_active: true,
      created_at: now,
      updated_at: now,
    };
    this.profiles.set(profile.id, profile);
    return profile;
  }

  async updateUserStatus(userId: string, isActive: boolean, actor: UserProfile, ctx: RequestActorContext) {
    const existing = this.profiles.get(userId);
    if (!existing) throw new AppError(404, 'USER_NOT_FOUND', 'Pengguna tidak ditemukan.');
    const updated = { ...existing, is_active: isActive, updated_at: new Date().toISOString() };
    this.profiles.set(userId, updated);
    this.recordAudit(actor, isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED', 'profiles', userId, 'Status pengguna diperbarui', existing as unknown as Record<string, unknown>, updated as unknown as Record<string, unknown>, ctx);
    return updated;
  }

  async updateUserRole(userId: string, role: UserRole, actor: UserProfile, ctx: RequestActorContext) {
    const existing = this.profiles.get(userId);
    if (!existing) throw new AppError(404, 'USER_NOT_FOUND', 'Pengguna tidak ditemukan.');
    const updated = { ...existing, role, updated_at: new Date().toISOString() };
    this.profiles.set(userId, updated);
    this.recordAudit(actor, 'USER_ROLE_UPDATED', 'profiles', userId, 'Peran pengguna diperbarui', existing as unknown as Record<string, unknown>, updated as unknown as Record<string, unknown>, ctx);
    return updated;
  }

  async listLocations(params: { search?: string; is_active?: boolean; page: number; limit: number }) {
    let list = [...this.locations.values()];
    if (typeof params.is_active === 'boolean') list = list.filter((l) => l.is_active === params.is_active);
    if (params.search) {
      const s = params.search.toLowerCase();
      list = list.filter((l) => l.name.toLowerCase().includes(s) || l.code.toLowerCase().includes(s));
    }
    return paginate(list, params.page, params.limit);
  }

  async createLocation(
    input: { code: string; name: string; building: string; room: string; rack?: string | null; capacity: number; description?: string | null },
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<StorageLocation> {
    const upper = input.code.trim().toUpperCase();
    if ([...this.locations.values()].some((l) => l.code === upper)) {
      throw new AppError(409, 'DUPLICATE_RECORD', 'Kode lokasi sudah terdaftar.');
    }
    const now = new Date().toISOString();
    const loc: StorageLocation = {
      id: crypto.randomUUID(),
      code: upper,
      name: input.name,
      building: input.building,
      room: input.room,
      rack: input.rack ?? null,
      capacity: input.capacity,
      description: input.description ?? null,
      is_active: true,
      created_at: now,
      updated_at: now,
    };
    this.locations.set(loc.id, loc);
    this.recordAudit(actor, 'LOCATION_CREATED', 'storage_locations', loc.id, `Lokasi ${loc.code} ditambahkan`, null, loc as unknown as Record<string, unknown>, ctx);
    return loc;
  }

  async updateLocation(id: string, input: Partial<StorageLocation>, actor: UserProfile, ctx: RequestActorContext) {
    const existing = this.locations.get(id);
    if (!existing) throw new AppError(404, 'LOCATION_NOT_FOUND', 'Lokasi tidak ditemukan.');
    const updated = { ...existing, ...input, updated_at: new Date().toISOString() };
    this.locations.set(id, updated);
    this.recordAudit(actor, 'LOCATION_UPDATED', 'storage_locations', id, `Lokasi ${updated.code} diperbarui`, existing as unknown as Record<string, unknown>, updated as unknown as Record<string, unknown>, ctx);
    return updated;
  }

  async listCases(params: { search?: string; status?: string; page: number; limit: number }) {
    let list = [...this.cases.values()];
    if (params.status) list = list.filter((c) => c.status === params.status);
    if (params.search) {
      const s = params.search.toLowerCase();
      list = list.filter(
        (c) => c.case_reference_number.toLowerCase().includes(s) || c.title.toLowerCase().includes(s),
      );
    }
    return paginate(list, params.page, params.limit);
  }

  async getCaseById(id: string) {
    return this.cases.get(id) ?? null;
  }

  async createCase(
    input: { case_reference_number: string; title: string; case_type: string; status: CaseRecord['status']; handling_unit: string; notes?: string | null },
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<CaseRecord> {
    if ([...this.cases.values()].some((c) => c.case_reference_number === input.case_reference_number)) {
      throw new AppError(409, 'DUPLICATE_RECORD', 'Nomor referensi perkara sudah terdaftar.');
    }
    const now = new Date().toISOString();
    const record: CaseRecord = {
      id: crypto.randomUUID(),
      ...input,
      notes: input.notes ?? null,
      created_by: actor.id,
      created_at: now,
      updated_at: now,
    };
    this.cases.set(record.id, record);
    this.recordAudit(actor, 'CASE_CREATED', 'cases', record.id, `Perkara ${record.case_reference_number} ditambahkan`, null, record as unknown as Record<string, unknown>, ctx);
    return record;
  }

  async updateCase(id: string, input: Partial<CaseRecord>, actor: UserProfile, ctx: RequestActorContext) {
    const existing = this.cases.get(id);
    if (!existing) throw new AppError(404, 'CASE_NOT_FOUND', 'Perkara tidak ditemukan.');
    const updated = { ...existing, ...input, updated_at: new Date().toISOString() };
    this.cases.set(id, updated);
    this.recordAudit(actor, 'CASE_UPDATED', 'cases', id, `Perkara ${updated.case_reference_number} diperbarui`, existing as unknown as Record<string, unknown>, updated as unknown as Record<string, unknown>, ctx);
    return updated;
  }

  private canAccess(item: EvidenceItem, actor: UserProfile): boolean {
    if (actor.role === 'admin' || actor.role === 'pimpinan') return true;
    if (item.recorded_by === actor.id) return true;
    return [...this.transfers.values()].some(
      (t) =>
        t.evidence_id === item.id &&
        (t.handed_over_by === actor.id || t.received_by === actor.id || t.requested_by === actor.id),
    );
  }

  private enrich(item: EvidenceItem): EvidenceItem {
    const loc = item.storage_location_id ? this.locations.get(item.storage_location_id) : null;
    const rec = this.profiles.get(item.recorded_by);
    const ver = item.verified_by ? this.profiles.get(item.verified_by) : null;
    return {
      ...item,
      location_name: loc ? `${loc.code} - ${loc.name}` : null,
      recorder_name: rec?.full_name ?? null,
      verifier_name: ver?.full_name ?? null,
    };
  }

  async listEvidence(query: EvidenceListQuery, actor: UserProfile) {
    let list = [...this.evidence.values()].filter((e) => !e.is_deleted && this.canAccess(e, actor));
    if (query.category) list = list.filter((e) => e.category === query.category);
    if (query.status) list = list.filter((e) => e.management_status === query.status);
    if (query.location_id) list = list.filter((e) => e.storage_location_id === query.location_id);
    if (query.case_id) list = list.filter((e) => e.case_id === query.case_id);
    if (query.date_from) list = list.filter((e) => e.received_date >= query.date_from!);
    if (query.date_to) list = list.filter((e) => e.received_date <= query.date_to!);
    if (query.search) {
      const s = query.search.toLowerCase();
      list = list.filter(
        (e) =>
          e.name.toLowerCase().includes(s) ||
          e.registration_code.toLowerCase().includes(s) ||
          (e.case_reference_number ?? '').toLowerCase().includes(s),
      );
    }
    const sortBy = query.sort_by ?? 'created_at';
    const dir = query.sort_order === 'asc' ? 1 : -1;
    list.sort((a, b) => String(a[sortBy]).localeCompare(String(b[sortBy])) * dir);
    return paginate(list.map((e) => this.enrich(e)), query.page, query.limit);
  }

  async getEvidenceById(id: string, actor: UserProfile) {
    const item = this.evidence.get(id);
    if (!item || item.is_deleted) return null;
    if (!this.canAccess(item, actor)) {
      throw new AppError(403, 'FORBIDDEN', 'Anda tidak berwenang mengakses barang bukti ini.');
    }
    const photos = [...this.photos.values()]
      .filter((p) => p.evidence_id === id)
      .map((p) => ({ ...p, signed_url: `https://signed.local/${p.storage_path}?token=test` }));
    return { ...this.enrich(item), photos };
  }

  async getEvidenceByQrToken(token: string, actor: UserProfile) {
    const found = [...this.evidence.values()].find((e) => e.qr_token === token && !e.is_deleted);
    if (!found) return null;
    return this.getEvidenceById(found.id, actor);
  }

  async createEvidence(input: CreateEvidenceInput, actor: UserProfile, ctx: RequestActorContext) {
    const regCode =
      input.registration_code?.trim() ||
      `BRB-${new Date().getFullYear()}-${String(this.seq++).padStart(6, '0')}`;
    if ([...this.evidence.values()].some((e) => e.registration_code === regCode)) {
      throw new AppError(409, 'DUPLICATE_RECORD', 'Kode registrasi internal sudah digunakan.');
    }
    const now = new Date().toISOString();
    const item: EvidenceItem = {
      id: crypto.randomUUID(),
      registration_code: regCode,
      qr_token: generateOpaqueQrToken(),
      name: input.name.trim(),
      category: input.category.trim(),
      category_id: null,
      description: input.description.trim(),
      case_id: input.case_id ?? null,
      case_reference_number: input.case_reference_number ?? null,
      received_date: input.received_date,
      initial_condition: input.initial_condition,
      current_condition: input.initial_condition,
      management_status: input.submit_immediately ? 'MENUNGGU_VERIFIKASI' : 'DRAFT',
      storage_location_id: input.storage_location_id ?? null,
      recorded_by: actor.id,
      verified_by: null,
      verified_at: null,
      notes: input.notes ?? null,
      is_deleted: false,
      deleted_at: null,
      created_at: now,
      updated_at: now,
    };
    this.evidence.set(item.id, item);
    if (input.submit_immediately) {
      this.verifications.unshift({
        id: crypto.randomUUID(),
        evidence_id: item.id,
        action: 'DIAJUKAN',
        previous_status: 'DRAFT',
        new_status: 'MENUNGGU_VERIFIKASI',
        reason: 'Pengajuan langsung saat pendaftaran',
        correction_payload: null,
        actor_id: actor.id,
        created_at: now,
      });
    }
    this.recordAudit(actor, 'EVIDENCE_CREATED', 'evidence_items', item.id, `Barang bukti ${item.registration_code} dibuat`, null, item as unknown as Record<string, unknown>, ctx);
    return this.enrich(item);
  }

  async updateEvidence(id: string, input: UpdateEvidenceInput, actor: UserProfile, ctx: RequestActorContext) {
    const existing = this.evidence.get(id);
    if (!existing) throw new AppError(404, 'EVIDENCE_NOT_FOUND', 'Barang bukti tidak ditemukan.');
    if (!['DRAFT', 'PERLU_PERBAIKAN'].includes(existing.management_status)) {
      throw new AppError(409, 'EVIDENCE_LOCKED', 'Barang bukti terverifikasi tidak dapat diubah langsung.');
    }
    if (actor.role === 'petugas' && existing.recorded_by !== actor.id) {
      throw new AppError(403, 'FORBIDDEN', 'Tidak berwenang mengubah barang bukti petugas lain.');
    }
    const updated: EvidenceItem = { ...existing, ...input, updated_at: new Date().toISOString() };
    this.evidence.set(id, updated);
    this.recordAudit(actor, 'EVIDENCE_UPDATED', 'evidence_items', id, `Barang bukti ${existing.registration_code} diperbarui`, existing as unknown as Record<string, unknown>, updated as unknown as Record<string, unknown>, ctx);
    return this.enrich(updated);
  }

  async submitEvidence(id: string, actor: UserProfile, ctx: RequestActorContext) {
    const existing = this.evidence.get(id);
    if (!existing) throw new AppError(404, 'EVIDENCE_NOT_FOUND', 'Barang bukti tidak ditemukan.');
    if (actor.role === 'petugas' && existing.recorded_by !== actor.id) {
      throw new AppError(403, 'FORBIDDEN', 'Tidak berwenang mengajukan barang bukti ini.');
    }
    if (!['DRAFT', 'PERLU_PERBAIKAN'].includes(existing.management_status)) {
      throw new AppError(400, 'INVALID_STATUS_TRANSITION', 'Status barang bukti tidak dapat diajukan.');
    }
    const updated: EvidenceItem = {
      ...existing,
      management_status: 'MENUNGGU_VERIFIKASI',
      updated_at: new Date().toISOString(),
    };
    this.evidence.set(id, updated);
    this.verifications.unshift({
      id: crypto.randomUUID(),
      evidence_id: id,
      action: 'DIAJUKAN',
      previous_status: existing.management_status,
      new_status: 'MENUNGGU_VERIFIKASI',
      reason: 'Diajukan untuk verifikasi',
      correction_payload: null,
      actor_id: actor.id,
      created_at: new Date().toISOString(),
    });
    this.recordAudit(actor, 'EVIDENCE_SUBMITTED', 'evidence_items', id, `Barang bukti ${existing.registration_code} diajukan`, existing as unknown as Record<string, unknown>, updated as unknown as Record<string, unknown>, ctx);
    return this.enrich(updated);
  }

  async getEvidenceHistory(id: string, actor: UserProfile) {
    const item = await this.getEvidenceById(id, actor);
    if (!item) throw new AppError(404, 'EVIDENCE_NOT_FOUND', 'Barang bukti tidak ditemukan.');
    return {
      verifications: this.verifications.filter((v) => v.evidence_id === id),
      transfers: [...this.transfers.values()].filter((t) => t.evidence_id === id),
      corrections: [...this.corrections.values()].filter((c) => c.evidence_id === id),
      audits: this.audits.filter((a) => a.entity_id === id),
    };
  }

  async uploadEvidencePhoto(
    evidenceId: string,
    file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
    caption: string | null,
    actor: UserProfile,
    ctx: RequestActorContext,
  ) {
    if (!ALLOWED_MIMES.has(file.mimetype)) {
      throw new AppError(400, 'INVALID_FILE_TYPE', 'Format file tidak diizinkan.');
    }
    if (file.size <= 0 || file.size > MAX_PHOTO_BYTES) {
      throw new AppError(400, 'INVALID_FILE_SIZE', 'Ukuran file melebihi batas 5 MB.');
    }
    const item = await this.getEvidenceById(evidenceId, actor);
    if (!item) throw new AppError(404, 'EVIDENCE_NOT_FOUND', 'Barang bukti tidak ditemukan.');
    const photo: EvidencePhoto = {
      id: crypto.randomUUID(),
      evidence_id: evidenceId,
      storage_bucket: 'evidence-photos',
      storage_path: `evidence/${evidenceId}/${crypto.randomUUID()}.jpg`,
      file_name: file.originalname,
      mime_type: file.mimetype,
      file_size_bytes: file.size,
      caption,
      uploaded_by: actor.id,
      created_at: new Date().toISOString(),
    };
    this.photos.set(photo.id, photo);
    this.recordAudit(actor, 'EVIDENCE_PHOTO_UPLOADED', 'evidence_photos', photo.id, 'Foto diunggah', null, photo as unknown as Record<string, unknown>, ctx);
    return { ...photo, signed_url: `https://signed.local/${photo.storage_path}?token=test` };
  }

  async getPhotoSignedUrl(evidenceId: string, photoId: string, actor: UserProfile) {
    const item = await this.getEvidenceById(evidenceId, actor);
    if (!item) throw new AppError(404, 'EVIDENCE_NOT_FOUND', 'Barang bukti tidak ditemukan.');
    const photo = this.photos.get(photoId);
    if (!photo || photo.evidence_id !== evidenceId) {
      throw new AppError(404, 'PHOTO_NOT_FOUND', 'Foto tidak ditemukan.');
    }
    return {
      photo,
      signed_url: `https://signed.local/${photo.storage_path}?expires=900`,
      expires_in: 900,
    };
  }

  async listPendingVerifications(params: { page: number; limit: number; search?: string }) {
    let list = [...this.evidence.values()].filter(
      (e) => !e.is_deleted && e.management_status === 'MENUNGGU_VERIFIKASI',
    );
    if (params.search) {
      const s = params.search.toLowerCase();
      list = list.filter((e) => e.name.toLowerCase().includes(s) || e.registration_code.toLowerCase().includes(s));
    }
    return paginate(list.map((e) => this.enrich(e)), params.page, params.limit);
  }

  async verifyEvidence(
    evidenceId: string,
    decision: 'DISETUJUI' | 'DIKEMBALIKAN',
    reason: string | null,
    actor: UserProfile,
    ctx: RequestActorContext,
  ) {
    if (actor.role !== 'admin') throw new AppError(403, 'FORBIDDEN', 'Hanya Admin yang dapat memverifikasi.');
    const existing = this.evidence.get(evidenceId);
    if (!existing) throw new AppError(404, 'EVIDENCE_NOT_FOUND', 'Barang bukti tidak ditemukan.');
    if (existing.management_status !== 'MENUNGGU_VERIFIKASI') {
      throw new AppError(400, 'INVALID_STATUS', 'Barang bukti tidak menunggu verifikasi.');
    }
    const newStatus = decision === 'DISETUJUI' ? 'TERVERIFIKASI' : 'PERLU_PERBAIKAN';
    const now = new Date().toISOString();
    const updated: EvidenceItem = {
      ...existing,
      management_status: newStatus,
      verified_by: decision === 'DISETUJUI' ? actor.id : existing.verified_by,
      verified_at: decision === 'DISETUJUI' ? now : existing.verified_at,
      updated_at: now,
    };
    this.evidence.set(evidenceId, updated);
    this.verifications.unshift({
      id: crypto.randomUUID(),
      evidence_id: evidenceId,
      action: decision,
      previous_status: existing.management_status,
      new_status: newStatus,
      reason,
      correction_payload: null,
      actor_id: actor.id,
      created_at: now,
    });
    this.recordAudit(actor, decision === 'DISETUJUI' ? 'EVIDENCE_VERIFIED' : 'EVIDENCE_RETURNED', 'evidence_items', evidenceId, `Verifikasi ${decision}`, existing as unknown as Record<string, unknown>, updated as unknown as Record<string, unknown>, ctx);
    return this.enrich(updated);
  }

  async createCorrectionRequest(
    evidenceId: string,
    input: { reason: string; proposed_changes: Record<string, unknown> },
    actor: UserProfile,
    ctx: RequestActorContext,
  ) {
    const item = await this.getEvidenceById(evidenceId, actor);
    if (!item) throw new AppError(404, 'EVIDENCE_NOT_FOUND', 'Barang bukti tidak ditemukan.');
    if (item.management_status !== 'TERVERIFIKASI') {
      throw new AppError(400, 'CORRECTION_NOT_APPLICABLE', 'Koreksi hanya untuk barang terverifikasi.');
    }
    const req: CorrectionRequest = {
      id: crypto.randomUUID(),
      evidence_id: evidenceId,
      requested_by: actor.id,
      reviewed_by: null,
      reason: input.reason,
      proposed_changes: input.proposed_changes,
      status: 'MENUNGGU',
      review_notes: null,
      created_at: new Date().toISOString(),
      reviewed_at: null,
    };
    this.corrections.set(req.id, req);
    this.recordAudit(actor, 'CORRECTION_REQUESTED', 'evidence_correction_requests', req.id, 'Koreksi diajukan', null, req as unknown as Record<string, unknown>, ctx);
    return req;
  }

  async listCorrectionRequests(evidenceId: string, actor: UserProfile) {
    const item = await this.getEvidenceById(evidenceId, actor);
    if (!item) throw new AppError(404, 'EVIDENCE_NOT_FOUND', 'Barang bukti tidak ditemukan.');
    return [...this.corrections.values()].filter((c) => c.evidence_id === evidenceId);
  }

  async reviewCorrectionRequest(
    correctionId: string,
    decision: 'DISETUJUI' | 'DITOLAK',
    reviewNotes: string | null,
    actor: UserProfile,
    ctx: RequestActorContext,
  ) {
    const req = this.corrections.get(correctionId);
    if (!req) throw new AppError(404, 'CORRECTION_NOT_FOUND', 'Koreksi tidak ditemukan.');
    const item = this.evidence.get(req.evidence_id)!;
    req.status = decision;
    req.reviewed_by = actor.id;
    req.review_notes = reviewNotes;
    req.reviewed_at = new Date().toISOString();
    if (decision === 'DISETUJUI') {
      Object.assign(item, req.proposed_changes, { updated_at: new Date().toISOString() });
      this.evidence.set(item.id, item);
    }
    this.recordAudit(actor, decision === 'DISETUJUI' ? 'CORRECTION_APPROVED' : 'CORRECTION_REJECTED', 'evidence_items', item.id, `Koreksi ${decision}`, null, item as unknown as Record<string, unknown>, ctx);
    return this.enrich(item);
  }

  async listTransfers(
    params: { status?: TransferStatus; evidence_id?: string; page: number; limit: number },
    actor: UserProfile,
  ) {
    let list = [...this.transfers.values()];
    if (actor.role === 'petugas') {
      list = list.filter(
        (t) => t.requested_by === actor.id || t.handed_over_by === actor.id || t.received_by === actor.id,
      );
    }
    if (params.status) list = list.filter((t) => t.status === params.status);
    if (params.evidence_id) list = list.filter((t) => t.evidence_id === params.evidence_id);
    return paginate(list, params.page, params.limit);
  }

  async createTransfer(input: CreateTransferInput, actor: UserProfile, ctx: RequestActorContext) {
    const item = this.evidence.get(input.evidence_id);
    if (!item) throw new AppError(404, 'EVIDENCE_NOT_FOUND', 'Barang bukti tidak ditemukan.');
    if (item.management_status !== 'TERVERIFIKASI') {
      throw new AppError(400, 'INVALID_STATUS', 'Hanya barang TERVERIFIKASI yang dapat dipindahkan.');
    }
    if (item.storage_location_id === input.to_location_id) {
      throw new AppError(400, 'SAME_LOCATION', 'Lokasi tujuan harus berbeda dengan lokasi asal.');
    }
    const activeExists = [...this.transfers.values()].some(
      (t) => t.evidence_id === item.id && ['DIAJUKAN', 'MENUNGGU_KONFIRMASI'].includes(t.status),
    );
    if (activeExists) {
      throw new AppError(409, 'ACTIVE_TRANSFER_EXISTS', 'Barang bukti sudah memiliki perpindahan aktif.');
    }
    const now = new Date().toISOString();
    const tr: EvidenceTransfer = {
      id: crypto.randomUUID(),
      evidence_id: item.id,
      from_location_id: item.storage_location_id,
      to_location_id: input.to_location_id,
      handed_over_by: actor.id,
      received_by: input.received_by ?? null,
      requested_by: actor.id,
      confirmed_by: null,
      requested_at: now,
      confirmed_at: null,
      item_condition: input.item_condition,
      notes: input.notes ?? null,
      proof_photo_path: null,
      status: 'MENUNGGU_KONFIRMASI',
      rejection_reason: null,
      created_at: now,
      updated_at: now,
    };
    this.transfers.set(tr.id, tr);
    // Lokasi resmi BELUM berubah sebelum dikonfirmasi
    item.management_status = 'DALAM_PERPINDAHAN';
    this.recordAudit(actor, 'TRANSFER_REQUESTED', 'evidence_transfers', tr.id, 'Perpindahan diajukan', null, tr as unknown as Record<string, unknown>, ctx);
    return tr;
  }

  async confirmTransfer(
    transferId: string,
    input: { item_condition?: EvidenceCondition; notes?: string | null },
    actor: UserProfile,
    ctx: RequestActorContext,
  ) {
    const tr = this.transfers.get(transferId);
    if (!tr) throw new AppError(404, 'TRANSFER_NOT_FOUND', 'Transaksi perpindahan tidak ditemukan.');
    if (actor.role !== 'admin' && tr.received_by !== actor.id) {
      throw new AppError(403, 'FORBIDDEN', 'Tidak berwenang mengonfirmasi perpindahan ini.');
    }
    if (!['DIAJUKAN', 'MENUNGGU_KONFIRMASI'].includes(tr.status)) {
      throw new AppError(400, 'TRANSFER_ALREADY_PROCESSED', 'Perpindahan sudah dikonfirmasi atau selesai.');
    }
    tr.status = 'SELESAI';
    tr.confirmed_by = actor.id;
    tr.confirmed_at = new Date().toISOString();
    if (input.item_condition) tr.item_condition = input.item_condition;
    if (input.notes !== undefined) tr.notes = input.notes;
    const item = this.evidence.get(tr.evidence_id)!;
    item.storage_location_id = tr.to_location_id;
    item.management_status = 'TERVERIFIKASI';
    item.current_condition = tr.item_condition;
    this.recordAudit(actor, 'TRANSFER_CONFIRMED', 'evidence_transfers', tr.id, 'Perpindahan dikonfirmasi', null, tr as unknown as Record<string, unknown>, ctx);
    return tr;
  }

  async rejectTransfer(transferId: string, reason: string, actor: UserProfile, ctx: RequestActorContext) {
    const tr = this.transfers.get(transferId);
    if (!tr) throw new AppError(404, 'TRANSFER_NOT_FOUND', 'Transaksi perpindahan tidak ditemukan.');
    if (actor.role !== 'admin' && tr.received_by !== actor.id) {
      throw new AppError(403, 'FORBIDDEN', 'Tidak berwenang menolak perpindahan ini.');
    }
    if (!['DIAJUKAN', 'MENUNGGU_KONFIRMASI'].includes(tr.status)) {
      throw new AppError(400, 'TRANSFER_ALREADY_PROCESSED', 'Perpindahan sudah diproses sebelumnya.');
    }
    tr.status = 'DITOLAK';
    tr.rejection_reason = reason;
    tr.confirmed_by = actor.id;
    tr.confirmed_at = new Date().toISOString();
    const item = this.evidence.get(tr.evidence_id)!;
    item.management_status = 'TERVERIFIKASI';
    this.recordAudit(actor, 'TRANSFER_REJECTED', 'evidence_transfers', tr.id, 'Perpindahan ditolak', null, tr as unknown as Record<string, unknown>, ctx);
    return tr;
  }

  async cancelTransfer(transferId: string, reason: string | null, actor: UserProfile, ctx: RequestActorContext) {
    const tr = this.transfers.get(transferId);
    if (!tr) throw new AppError(404, 'TRANSFER_NOT_FOUND', 'Transaksi perpindahan tidak ditemukan.');
    tr.status = 'DIBATALKAN';
    tr.rejection_reason = reason;
    const item = this.evidence.get(tr.evidence_id)!;
    item.management_status = 'TERVERIFIKASI';
    this.recordAudit(actor, 'TRANSFER_CANCELLED', 'evidence_transfers', tr.id, 'Perpindahan dibatalkan', null, tr as unknown as Record<string, unknown>, ctx);
    return tr;
  }

  async getDashboardSummary(params: { date_from?: string; date_to?: string }, actor: UserProfile): Promise<DashboardSummary> {
    let items = [...this.evidence.values()].filter((e) => !e.is_deleted);
    if (actor.role === 'petugas') items = items.filter((e) => e.recorded_by === actor.id);
    if (params.date_from) items = items.filter((e) => e.received_date >= params.date_from!);
    if (params.date_to) items = items.filter((e) => e.received_date <= params.date_to!);

    const byCat = new Map<string, number>();
    const byStat = new Map<string, number>();
    const monthly = new Map<string, number>();
    for (const i of items) {
      byCat.set(i.category, (byCat.get(i.category) ?? 0) + 1);
      byStat.set(i.management_status, (byStat.get(i.management_status) ?? 0) + 1);
      const m = i.received_date.slice(0, 7);
      monthly.set(m, (monthly.get(m) ?? 0) + 1);
    }
    return {
      total_evidence: items.length,
      pending_verification: items.filter((i) => i.management_status === 'MENUNGGU_VERIFIKASI').length,
      stored_verified: items.filter((i) => i.management_status === 'TERVERIFIKASI').length,
      in_transfer: items.filter((i) => i.management_status === 'DALAM_PERPINDAHAN').length,
      needs_revision: items.filter((i) => i.management_status === 'PERLU_PERBAIKAN').length,
      by_category: [...byCat.entries()].map(([category, count]) => ({ category, count })),
      by_status: [...byStat.entries()].map(([status, count]) => ({ status, count })),
      monthly_trend: [...monthly.entries()].map(([month, count]) => ({ month, count })),
      recent_activities: this.audits.slice(0, 10),
    };
  }

  async listAuditLogs(params: { action?: string; entity_type?: string; actor_id?: string; date_from?: string; date_to?: string; page: number; limit: number }) {
    let list = [...this.audits];
    if (params.action) list = list.filter((a) => a.action === params.action);
    if (params.entity_type) list = list.filter((a) => a.entity_type === params.entity_type);
    if (params.actor_id) list = list.filter((a) => a.actor_id === params.actor_id);
    return paginate(list, params.page, params.limit);
  }
}
