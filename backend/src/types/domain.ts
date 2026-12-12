export type UserRole = 'petugas' | 'admin' | 'pimpinan';

export type EvidenceCondition =
  | 'BAIK'
  | 'RUSAK_RINGAN'
  | 'RUSAK_BERAT'
  | 'TERSEGEL'
  | 'BUTUH_PERAWATAN';

export type ManagementStatus =
  | 'DRAFT'
  | 'MENUNGGU_VERIFIKASI'
  | 'PERLU_PERBAIKAN'
  | 'TERVERIFIKASI'
  | 'DALAM_PERPINDAHAN'
  | 'DIKEMBALIKAN'
  | 'DIMUSNAHKAN'
  | 'SELESAI';

export type TransferStatus =
  | 'DIAJUKAN'
  | 'MENUNGGU_KONFIRMASI'
  | 'SELESAI'
  | 'DITOLAK'
  | 'DIBATALKAN';

export interface UserProfile {
  id: string;
  nip: string | null;
  full_name: string;
  email: string;
  role: UserRole;
  unit_kerja: string;
  phone: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface StorageLocation {
  id: string;
  code: string;
  name: string;
  building: string;
  room: string;
  rack: string | null;
  capacity: number;
  description: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CaseRecord {
  id: string;
  case_reference_number: string;
  title: string;
  case_type: string;
  status: 'AKTIF' | 'PROSES_SIDANG' | 'INKRACHT' | 'SELESAI' | 'ARSIP';
  handling_unit: string;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface EvidencePhoto {
  id: string;
  evidence_id: string;
  storage_bucket: string;
  storage_path: string;
  file_name: string;
  mime_type: string;
  file_size_bytes: number;
  caption: string | null;
  uploaded_by: string;
  created_at: string;
  signed_url?: string;
}

export interface EvidenceItem {
  id: string;
  registration_code: string;
  qr_token: string;
  name: string;
  category: string;
  category_id: string | null;
  description: string;
  case_id: string | null;
  case_reference_number: string | null;
  received_date: string;
  initial_condition: EvidenceCondition;
  current_condition: EvidenceCondition;
  management_status: ManagementStatus;
  storage_location_id: string | null;
  recorded_by: string;
  verified_by: string | null;
  verified_at: string | null;
  notes: string | null;
  is_deleted: boolean;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
  // Relasi ter-enrich opsional
  location_name?: string | null;
  recorder_name?: string | null;
  verifier_name?: string | null;
  photos?: EvidencePhoto[];
}

export interface EvidenceTransfer {
  id: string;
  evidence_id: string;
  from_location_id: string | null;
  to_location_id: string;
  handed_over_by: string;
  received_by: string | null;
  requested_by: string;
  confirmed_by: string | null;
  requested_at: string;
  confirmed_at: string | null;
  item_condition: EvidenceCondition;
  notes: string | null;
  proof_photo_path: string | null;
  status: TransferStatus;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
  evidence_name?: string;
  evidence_code?: string;
  from_location_name?: string | null;
  to_location_name?: string | null;
  handed_over_name?: string | null;
  received_by_name?: string | null;
}

export interface VerificationRecord {
  id: string;
  evidence_id: string;
  action:
    | 'DIAJUKAN'
    | 'DISETUJUI'
    | 'DIKEMBALIKAN'
    | 'KOREKSI_DIAJUKAN'
    | 'KOREKSI_DISETUJUI'
    | 'KOREKSI_DITOLAK';
  previous_status: string;
  new_status: string;
  reason: string | null;
  correction_payload: Record<string, unknown> | null;
  actor_id: string;
  actor_name?: string | null;
  created_at: string;
}

export interface CorrectionRequest {
  id: string;
  evidence_id: string;
  requested_by: string;
  reviewed_by: string | null;
  reason: string;
  proposed_changes: Record<string, unknown>;
  status: 'MENUNGGU' | 'DISETUJUI' | 'DITOLAK';
  review_notes: string | null;
  created_at: string;
  reviewed_at: string | null;
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  actor_role: string | null;
  actor_name?: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  summary: string;
  before_data: Record<string, unknown> | null;
  after_data: Record<string, unknown> | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
}

export interface RequestActorContext {
  ipAddress: string | null;
  userAgent: string | null;
}
