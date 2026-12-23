import {
  AuditLog,
  CaseRecord,
  CorrectionRequest,
  DashboardSummary,
  EvidenceItem,
  EvidencePhoto,
  EvidenceTransfer,
  HealthInfo,
  PaginationMeta,
  StorageLocation,
  UserDirectoryItem,
  UserProfile,
  UserRole,
} from '../types/models';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.trim() || 'http://localhost:4000/api/v1';

const TOKEN_STORAGE_KEY = 'sibarbu_web_access_token';
const REFRESH_STORAGE_KEY = 'sibarbu_web_refresh_token';

export class ApiError extends Error {
  status?: number;
  code?: string;

  constructor(message: string, status?: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function getStoredToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function getStoredRefreshToken(): string | null {
  try {
    return sessionStorage.getItem(REFRESH_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredSession(accessToken: string | null, refreshToken?: string | null): void {
  try {
    if (accessToken) {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, accessToken);
      if (refreshToken) {
        sessionStorage.setItem(REFRESH_STORAGE_KEY, refreshToken);
      }
    } else {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      sessionStorage.removeItem(REFRESH_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors in restricted environments
  }
}

interface ApiEnvelope<T> {
  success: boolean;
  message?: string;
  data: T;
  meta?: PaginationMeta;
  error?: { code?: string; message?: string; details?: Record<string, string[]> };
}

type SessionExpiredListener = () => void;
let onSessionExpired: SessionExpiredListener | null = null;
export function setSessionExpiredHandler(listener: SessionExpiredListener | null): void {
  onSessionExpired = listener;
}

function formatErrorMessage(json: ApiEnvelope<unknown> | null, status: number): string {
  const base = json?.error?.message || json?.message || `Permintaan gagal (HTTP ${status}).`;
  const details = json?.error?.details;
  if (details && typeof details === 'object') {
    const firstMsgs = Object.values(details)
      .flat()
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
    if (firstMsgs.length > 0) {
      return `${base} (${firstMsgs.slice(0, 2).join(' ')})`;
    }
  }
  return base;
}

function buildQuery(params?: Record<string, string | number | boolean | undefined | null>): string {
  if (!params) return '';
  const usp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      usp.set(k, String(v));
    }
  });
  const qs = usp.toString();
  return qs ? `?${qs}` : '';
}

let refreshInFlight: Promise<boolean> | null = null;

async function tryRefreshToken(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    const refreshToken = getStoredRefreshToken();
    if (!refreshToken) return false;
    try {
      const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
      if (!res.ok) return false;
      const json = (await res.json()) as ApiEnvelope<{
        access_token: string;
        refresh_token: string;
      }>;
      if (!json?.success || !json.data?.access_token) return false;
      setStoredSession(json.data.access_token, json.data.refresh_token);
      return true;
    } catch {
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  allowRefresh = true,
): Promise<{ data: T; meta?: PaginationMeta; message?: string }> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(options.body && !(options.body instanceof FormData)
      ? { 'Content-Type': 'application/json' }
      : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers as Record<string, string> | undefined),
  };

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError(
      'Tidak dapat terhubung ke server SI-BARBU. Pastikan backend aktif di ' + API_BASE_URL,
    );
  }

  // Auto-refresh token once on 401 for authenticated endpoints
  if (
    res.status === 401 &&
    allowRefresh &&
    !path.startsWith('/auth/login') &&
    !path.startsWith('/auth/refresh')
  ) {
    const refreshed = await tryRefreshToken();
    if (refreshed) {
      return request<T>(path, options, false);
    }
    setStoredSession(null);
    onSessionExpired?.();
  }

  let json: ApiEnvelope<T> | null = null;
  try {
    json = (await res.json()) as ApiEnvelope<T>;
  } catch {
    // non-json response
  }

  if (!res.ok || !json?.success) {
    throw new ApiError(
      formatErrorMessage(json, res.status),
      res.status,
      json?.error?.code,
    );
  }

  return { data: json.data, meta: json.meta, message: json.message };
}

export const api = {
  health: () => request<HealthInfo>('/health', {}, false),

  login: (email: string, password: string) =>
    request<{ access_token: string; refresh_token: string; user: UserProfile }>(
      '/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      },
      false,
    ),

  me: () => request<UserProfile>('/auth/me'),

  getSummary: (params?: { date_from?: string; date_to?: string }) =>
    request<DashboardSummary>(`/reports/summary${buildQuery(params)}`),

  listEvidence: (params?: {
    search?: string;
    category?: string;
    status?: string;
    location_id?: string;
    date_from?: string;
    date_to?: string;
    sort_by?: string;
    sort_order?: string;
    page?: number;
    limit?: number;
  }) => request<EvidenceItem[]>(`/evidence${buildQuery(params)}`),

  getEvidence: (id: string) => request<EvidenceItem>(`/evidence/${id}`),

  createEvidence: (payload: Record<string, unknown>) =>
    request<EvidenceItem>('/evidence', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateEvidence: (id: string, payload: Record<string, unknown>) =>
    request<EvidenceItem>(`/evidence/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  submitEvidence: (id: string) =>
    request<EvidenceItem>(`/evidence/${id}/submit`, {
      method: 'POST',
    }),

  uploadEvidencePhoto: (evidenceId: string, file: File, caption?: string) => {
    const fd = new FormData();
    fd.append('photo', file);
    if (caption && caption.trim()) {
      fd.append('caption', caption.trim());
    }
    return request<EvidencePhoto>(`/evidence/${evidenceId}/photos`, {
      method: 'POST',
      body: fd,
    });
  },

  listCorrections: (evidenceId: string) =>
    request<CorrectionRequest[]>(`/evidence/${evidenceId}/corrections`),

  createCorrection: (
    evidenceId: string,
    reason: string,
    proposed_changes: Record<string, unknown>,
  ) =>
    request<CorrectionRequest>(`/evidence/${evidenceId}/corrections`, {
      method: 'POST',
      body: JSON.stringify({ reason, proposed_changes }),
    }),

  reviewCorrection: (
    evidenceId: string,
    correctionId: string,
    decision: 'DISETUJUI' | 'DITOLAK',
    review_notes?: string,
  ) =>
    request<EvidenceItem>(`/evidence/${evidenceId}/corrections/${correctionId}/review`, {
      method: 'POST',
      body: JSON.stringify({ decision, review_notes }),
    }),

  listVerifications: (params?: { search?: string; page?: number; limit?: number }) =>
    request<EvidenceItem[]>(`/verifications${buildQuery(params)}`),

  verifyEvidence: (id: string, reason?: string) =>
    request<EvidenceItem>(`/evidence/${id}/verify`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  returnEvidence: (id: string, reason: string) =>
    request<EvidenceItem>(`/evidence/${id}/request-correction`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  listCases: (params?: { search?: string; status?: string; page?: number; limit?: number }) =>
    request<CaseRecord[]>(`/cases${buildQuery(params)}`),

  createCase: (payload: Record<string, unknown>) =>
    request<CaseRecord>('/cases', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateCase: (id: string, payload: Record<string, unknown>) =>
    request<CaseRecord>(`/cases/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  listLocations: (params?: { search?: string; is_active?: boolean; limit?: number }) =>
    request<StorageLocation[]>(`/locations${buildQuery(params)}`),

  createLocation: (payload: Record<string, unknown>) =>
    request<StorageLocation>('/locations', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateLocation: (id: string, payload: Record<string, unknown>) =>
    request<StorageLocation>(`/locations/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  listTransfers: (params?: { status?: string; page?: number; limit?: number }) =>
    request<EvidenceTransfer[]>(`/transfers${buildQuery(params)}`),

  createTransfer: (payload: Record<string, unknown>) =>
    request<EvidenceTransfer>('/transfers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  confirmTransfer: (id: string) =>
    request<EvidenceTransfer>(`/transfers/${id}/confirm`, {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  rejectTransfer: (id: string, reason: string) =>
    request<EvidenceTransfer>(`/transfers/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  cancelTransfer: (id: string, reason?: string) =>
    request<EvidenceTransfer>(`/transfers/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  listUsers: (params?: { search?: string; role?: string; page?: number; limit?: number }) =>
    request<UserProfile[]>(`/users${buildQuery(params)}`),

  listUserDirectory: () => request<UserDirectoryItem[]>('/users/directory'),

  createUser: (payload: Record<string, unknown>) =>
    request<UserProfile>('/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateUserStatus: (id: string, is_active: boolean) =>
    request<UserProfile>(`/users/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ is_active }),
    }),

  updateUserRole: (id: string, role: UserRole) =>
    request<UserProfile>(`/users/${id}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),

  listAuditLogs: (params?: {
    action?: string;
    entity_type?: string;
    page?: number;
    limit?: number;
  }) => request<AuditLog[]>(`/audit-logs${buildQuery(params)}`),

  downloadReport: async (
    format: 'csv' | 'pdf',
    params?: {
      category?: string;
      status?: string;
      location_id?: string;
      date_from?: string;
      date_to?: string;
    },
  ): Promise<void> => {
    const fetchReport = async (allowRefresh: boolean): Promise<Response> => {
      const token = getStoredToken();
      const r = await fetch(`${API_BASE_URL}/reports/evidence.${format}${buildQuery(params)}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (r.status === 401 && allowRefresh && (await tryRefreshToken())) {
        return fetchReport(false);
      }
      return r;
    };

    const res = await fetchReport(true);
    if (!res.ok) {
      let msg = `Gagal mengunduh laporan ${format.toUpperCase()} (HTTP ${res.status}).`;
      try {
        const j = await res.json();
        if (j?.error?.message) msg = j.error.message;
      } catch {
        // ignore
      }
      throw new ApiError(msg, res.status);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `laporan-barang-bukti-${dateStamp}.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
