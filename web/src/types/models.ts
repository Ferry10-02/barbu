export type UserRole = 'petugas' | 'admin' | 'pimpinan';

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
  updated_at?: string;
}

export interface EvidencePhoto {
  id: string;
  evidence_id: string;
  file_name: string;
  mime_type: string;
  file_size_bytes: number;
  caption: string | null;
  signed_url?: string;
  created_at: string;
}

export interface EvidenceItem {
  id: string;
  registration_code: string;
  qr_token: string;
  name: string;
  category: string;
  description: string;
  case_id: string | null;
  case_reference_number: string | null;
  received_date: string;
  initial_condition: string;
  current_condition: string;
  management_status: string;
  storage_location_id: string | null;
  location_name?: string | null;
  recorded_by: string;
  recorder_name?: string | null;
  verified_by?: string | null;
  verifier_name?: string | null;
  verified_at?: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  photos?: EvidencePhoto[];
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
}

export interface CaseRecord {
  id: string;
  case_reference_number: string;
  title: string;
  case_type: string;
  status: string;
  handling_unit: string;
  notes: string | null;
}

export interface EvidenceTransfer {
  id: string;
  evidence_id: string;
  evidence_code?: string;
  evidence_name?: string;
  from_location_id: string | null;
  from_location_name?: string | null;
  to_location_id: string;
  to_location_name?: string | null;
  handed_over_by: string;
  handed_over_name?: string | null;
  received_by: string | null;
  received_by_name?: string | null;
  requested_by: string;
  requested_at: string;
  confirmed_at: string | null;
  item_condition: string;
  notes: string | null;
  status: string;
  rejection_reason: string | null;
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  actor_name?: string | null;
  actor_role: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  summary: string;
  before_data: Record<string, unknown> | null;
  after_data: Record<string, unknown> | null;
  created_at: string;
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

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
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

export interface UserDirectoryItem {
  id: string;
  full_name: string;
  role: UserRole;
  unit_kerja: string;
}

export interface HealthInfo {
  service: string;
  version: string;
  status: string;
  timezone: string;
  server_time_wib: string;
  supabase_configured: boolean;
  database_connected: boolean;
}
