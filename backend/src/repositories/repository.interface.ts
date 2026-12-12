import {
  AuditLog,
  CaseRecord,
  CorrectionRequest,
  EvidenceCondition,
  EvidenceItem,
  EvidencePhoto,
  EvidenceTransfer,
  ManagementStatus,
  PaginationMeta,
  RequestActorContext,
  StorageLocation,
  TransferStatus,
  UserProfile,
  UserRole,
  VerificationRecord,
} from '../types/domain';

export interface EvidenceListQuery {
  search?: string;
  category?: string;
  status?: ManagementStatus;
  location_id?: string;
  case_id?: string;
  date_from?: string;
  date_to?: string;
  sort_by?: 'created_at' | 'updated_at' | 'received_date' | 'name' | 'registration_code';
  sort_order?: 'asc' | 'desc';
  page: number;
  limit: number;
}

export interface CreateEvidenceInput {
  registration_code?: string;
  name: string;
  category: string;
  description: string;
  case_id?: string | null;
  case_reference_number?: string | null;
  received_date: string;
  initial_condition: EvidenceCondition;
  storage_location_id?: string | null;
  notes?: string | null;
  submit_immediately?: boolean;
}

export interface UpdateEvidenceInput {
  name?: string;
  category?: string;
  description?: string;
  case_id?: string | null;
  case_reference_number?: string | null;
  received_date?: string;
  initial_condition?: EvidenceCondition;
  current_condition?: EvidenceCondition;
  storage_location_id?: string | null;
  notes?: string | null;
}

export interface CreateTransferInput {
  evidence_id: string;
  to_location_id: string;
  received_by?: string | null;
  item_condition: EvidenceCondition;
  notes?: string | null;
}

export interface DashboardSummary {
  total_evidence: number;
  pending_verification: number;
  stored_verified: number;
  in_transfer: number;
  needs_revision: number;
  by_category: Array<{ category: string; count: number }>;
  by_status: Array<{ status: string; count: number }>;
  monthly_trend: Array<{ month: string; count: number }>;
  recent_activities: AuditLog[];
}

export interface AuthTokenVerifier {
  verifyAccessToken(token: string): Promise<{ userId: string; email?: string }>;
  signInWithPassword(
    email: string,
    password: string,
  ): Promise<{ access_token: string; refresh_token: string; expires_in: number; user_id: string }>;
  refreshSession(
    refreshToken: string,
  ): Promise<{ access_token: string; refresh_token: string; expires_in: number; user_id: string }>;
  createAuthUser(input: {
    email: string;
    password: string;
    full_name: string;
    role: UserRole;
  }): Promise<{ id: string }>;
}

export interface SibarbuRepository {
  // Health
  checkDatabaseHealth(): Promise<boolean>;

  // Profiles & Users
  getProfileById(id: string): Promise<UserProfile | null>;
  listUsers(params: {
    search?: string;
    role?: UserRole;
    is_active?: boolean;
    page: number;
    limit: number;
  }): Promise<{ items: UserProfile[]; meta: PaginationMeta }>;
  createProfile(input: {
    id: string;
    nip?: string | null;
    full_name: string;
    email: string;
    role: UserRole;
    unit_kerja: string;
    phone?: string | null;
  }): Promise<UserProfile>;
  updateUserStatus(
    userId: string,
    isActive: boolean,
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<UserProfile>;
  updateUserRole(
    userId: string,
    role: UserRole,
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<UserProfile>;

  // Locations
  listLocations(params: {
    search?: string;
    is_active?: boolean;
    page: number;
    limit: number;
  }): Promise<{ items: StorageLocation[]; meta: PaginationMeta }>;
  createLocation(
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
  ): Promise<StorageLocation>;
  updateLocation(
    id: string,
    input: Partial<Omit<StorageLocation, 'id' | 'created_at' | 'updated_at'>>,
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<StorageLocation>;

  // Cases
  listCases(params: {
    search?: string;
    status?: string;
    page: number;
    limit: number;
  }): Promise<{ items: CaseRecord[]; meta: PaginationMeta }>;
  getCaseById(id: string): Promise<CaseRecord | null>;
  createCase(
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
  ): Promise<CaseRecord>;
  updateCase(
    id: string,
    input: Partial<Omit<CaseRecord, 'id' | 'created_at' | 'updated_at' | 'created_by'>>,
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<CaseRecord>;

  // Evidence
  listEvidence(
    query: EvidenceListQuery,
    actor: UserProfile,
  ): Promise<{ items: EvidenceItem[]; meta: PaginationMeta }>;
  getEvidenceById(id: string, actor: UserProfile): Promise<EvidenceItem | null>;
  getEvidenceByQrToken(token: string, actor: UserProfile): Promise<EvidenceItem | null>;
  createEvidence(
    input: CreateEvidenceInput,
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<EvidenceItem>;
  updateEvidence(
    id: string,
    input: UpdateEvidenceInput,
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<EvidenceItem>;
  submitEvidence(
    id: string,
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<EvidenceItem>;
  getEvidenceHistory(
    id: string,
    actor: UserProfile,
  ): Promise<{
    verifications: VerificationRecord[];
    transfers: EvidenceTransfer[];
    corrections: CorrectionRequest[];
    audits: AuditLog[];
  }>;

  // Photos
  uploadEvidencePhoto(
    evidenceId: string,
    file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
    caption: string | null,
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<EvidencePhoto>;
  getPhotoSignedUrl(
    evidenceId: string,
    photoId: string,
    actor: UserProfile,
  ): Promise<{ photo: EvidencePhoto; signed_url: string; expires_in: number }>;

  // Verifications & Corrections
  listPendingVerifications(params: {
    page: number;
    limit: number;
    search?: string;
  }): Promise<{ items: EvidenceItem[]; meta: PaginationMeta }>;
  verifyEvidence(
    evidenceId: string,
    decision: 'DISETUJUI' | 'DIKEMBALIKAN',
    reason: string | null,
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<EvidenceItem>;
  createCorrectionRequest(
    evidenceId: string,
    input: { reason: string; proposed_changes: Record<string, unknown> },
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<CorrectionRequest>;
  listCorrectionRequests(evidenceId: string, actor: UserProfile): Promise<CorrectionRequest[]>;
  reviewCorrectionRequest(
    correctionId: string,
    decision: 'DISETUJUI' | 'DITOLAK',
    reviewNotes: string | null,
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<EvidenceItem>;

  // Transfers
  listTransfers(
    params: {
      status?: TransferStatus;
      evidence_id?: string;
      page: number;
      limit: number;
    },
    actor: UserProfile,
  ): Promise<{ items: EvidenceTransfer[]; meta: PaginationMeta }>;
  createTransfer(
    input: CreateTransferInput,
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<EvidenceTransfer>;
  confirmTransfer(
    transferId: string,
    input: { item_condition?: EvidenceCondition; notes?: string | null },
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<EvidenceTransfer>;
  rejectTransfer(
    transferId: string,
    reason: string,
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<EvidenceTransfer>;
  cancelTransfer(
    transferId: string,
    reason: string | null,
    actor: UserProfile,
    ctx: RequestActorContext,
  ): Promise<EvidenceTransfer>;

  // Reports & Dashboard
  getDashboardSummary(
    params: { date_from?: string; date_to?: string },
    actor: UserProfile,
  ): Promise<DashboardSummary>;

  // Audit
  listAuditLogs(params: {
    action?: string;
    entity_type?: string;
    actor_id?: string;
    date_from?: string;
    date_to?: string;
    page: number;
    limit: number;
  }): Promise<{ items: AuditLog[]; meta: PaginationMeta }>;
}
