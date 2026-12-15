/**
 * VisaCert Studio — FastAPI Backend API Client
 * Communicates strictly with FastAPI endpoints (/api/*) using HttpOnly cookies (credentials: 'include')
 * or Supabase Bearer tokens. Never stores AWS credentials, service-role keys, or passwords in React.
 */

import type {
  AuditEvent,
  CertificateCorrectionIssue,
  CertificateVersionRecord,
  CorrectionIssueSeverity,
  CorrectionIssueStatus,
  CorrectionSectionKey,
  EvidenceRecord,
  EvidenceStatus,
  FieldChangeEntry,
} from '../../domain/types.ts';
import type { CADetailsInput } from '../../domain/validation/schemas.ts';
import type { CertificateRecord, ClientProfile } from '../storage/workspace-store.ts';

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  emailVerified: boolean;
  sessionExpiresAt?: string;
}

export interface MailDeliveryInfo {
  delivered: boolean;
  mode: 'supabase_auth' | 'smtp' | 'test_outbox' | 'smtp_not_configured';
  reason?: string;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) || {}),
  };

  const res = await fetch(path, {
    ...init,
    credentials: 'include',
    headers,
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const rawDetail =
      typeof data.error === 'string'
        ? data.error
        : typeof data.detail === 'string'
          ? data.detail
          : `Request failed (${res.status})`;
    throw new ApiError(
      res.status,
      rawDetail,
      typeof data.code === 'string' ? data.code : undefined
    );
  }
  return data as T;
}

export const authApi = {
  getSession: () => apiRequest<{ authenticated: boolean; user: AuthUser }>('/api/auth/session'),
  refresh: () => apiRequest<{ authenticated: boolean; user: AuthUser }>('/api/auth/refresh', { method: 'POST' }),
  login: (payload: { email: string; password: string; rememberMe: boolean }) =>
    apiRequest<{ user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  signup: (payload: {
    fullName: string;
    email: string;
    password: string;
    confirmPassword: string;
    acceptedTerms: boolean;
  }) =>
    apiRequest<{
      authenticated?: boolean;
      user: AuthUser;
      emailVerificationRequired: boolean;
      mailDelivery: MailDeliveryInfo;
    }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  verifyEmail: (
    tokenOrPayload: string | { token?: string; accessToken?: string; type?: string },
    type: string = 'signup'
  ) =>
    apiRequest<{ verified: boolean; email?: string; method?: string }>('/api/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify(
        typeof tokenOrPayload === 'string'
          ? { token: tokenOrPayload, type }
          : { ...tokenOrPayload, type: tokenOrPayload.type ?? type }
      ),
    }),
  validateRecoveryToken: (accessToken: string) =>
    apiRequest<{ valid: boolean; email?: string }>('/api/auth/recovery/validate', {
      method: 'POST',
      body: JSON.stringify({ accessToken }),
    }),
  resendVerification: (email: string) =>
    apiRequest<{ ok: boolean; mailDelivery?: MailDeliveryInfo }>(
      '/api/auth/resend-verification',
      {
        method: 'POST',
        body: JSON.stringify({ email }),
      }
    ),
  forgotPassword: (email: string) =>
    apiRequest<{ ok: boolean; message: string; mailDelivery?: MailDeliveryInfo }>(
      '/api/auth/forgot-password',
      {
        method: 'POST',
        body: JSON.stringify({ email }),
      }
    ),
  resetPassword: (payload: {
    token?: string;
    accessToken?: string;
    newPassword: string;
    confirmPassword: string;
  }) =>
    apiRequest<{ reset: boolean }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () =>
    apiRequest<{ loggedOut: boolean }>('/api/auth/logout', { method: 'POST' }),
};

export interface WorkspaceSnapshotResponse {
  caProfile: CADetailsInput | null;
  clients: ClientProfile[];
  certificates: CertificateRecord[];
  documents?: EvidenceRecord[];
  auditTrail: AuditEvent[];
}

export interface PresignUploadResponse {
  document: EvidenceRecord;
  uploadUrl: string;
  expiresInSeconds: number;
  requiredHeaders: Record<string, string>;
}

export interface PresignDownloadResponse {
  downloadUrl: string;
  expiresInSeconds: number;
}

export const workspaceApi = {
  getWorkspace: () => apiRequest<WorkspaceSnapshotResponse>('/api/workspace'),
  saveCaProfile: (caProfile: CADetailsInput) =>
    apiRequest<{ saved: boolean; updatedAt: string }>('/api/ca-profile', {
      method: 'PUT',
      body: JSON.stringify(caProfile),
    }),
  upsertClient: (client: Omit<ClientProfile, 'createdAt' | 'updatedAt'>) =>
    apiRequest<{ client: ClientProfile }>('/api/clients', {
      method: 'POST',
      body: JSON.stringify(client),
    }),
  deleteClient: (clientId: string) =>
    apiRequest<{ deleted: boolean }>(`/api/clients/${encodeURIComponent(clientId)}`, {
      method: 'DELETE',
    }),
  getCertificate: (certificateId: string) =>
    apiRequest<{ certificate: CertificateRecord }>(
      `/api/certificates/${encodeURIComponent(certificateId)}`
    ),
  upsertCertificate: (cert: {
    id: string;
    clientId: string;
    title: string;
    certificateType: 'student_visa' | 'tourist_visa';
    status: string;
    totalAssetsINR: number;
    totalAssetsFC: number;
    currencyCode: string;
    currencySymbol: string;
    snapshot: unknown;
  }) =>
    apiRequest<{ saved: boolean; id: string; updatedAt: string }>(
      `/api/certificates/${encodeURIComponent(cert.id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(cert),
      }
    ),
  deleteCertificate: (certificateId: string) =>
    apiRequest<{ deleted: boolean }>(
      `/api/certificates/${encodeURIComponent(certificateId)}`,
      {
        method: 'DELETE',
      }
    ),
  getApprovalEligibility: (certificateId: string) =>
    apiRequest<import('../../domain/types.ts').BackendApprovalEligibility>(
      `/api/certificates/${encodeURIComponent(certificateId)}/approval-eligibility`
    ),
  saveReviewNotes: (
    certificateId: string,
    payload: {
      reviewedBy: string;
      notes: string;
      checklistConfirmed: boolean;
      statutoryWordingStatus: 'not_reviewed' | 'changes_pending' | 'confirmed';
      statutoryWordingConfirmed: boolean;
      roundingPolicyConfirmed: boolean;
      fxDateConfirmed: boolean;
      documentWaiverAuthorized: boolean;
      documentWaiverReason: string;
    }
  ) =>
    apiRequest<{
      certificate: CertificateRecord;
      eligibility: import('../../domain/types.ts').BackendApprovalEligibility;
    }>(`/api/certificates/${encodeURIComponent(certificateId)}/review-notes`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  approveCertificate: (
    certificateId: string,
    payload: {
      reviewedBy: string;
      notes: string;
      checklistConfirmed: boolean;
      statutoryWordingStatus: 'not_reviewed' | 'changes_pending' | 'confirmed';
      statutoryWordingConfirmed: boolean;
      roundingPolicyConfirmed: boolean;
      fxDateConfirmed: boolean;
      documentWaiverAuthorized: boolean;
      documentWaiverReason: string;
    }
  ) =>
    apiRequest<{
      certificate: CertificateRecord;
      eligibility: import('../../domain/types.ts').BackendApprovalEligibility;
    }>(`/api/certificates/${encodeURIComponent(certificateId)}/approve`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  checkExportEligibility: (certificateId: string, udin?: string) =>
    apiRequest<{
      allowed: boolean;
      mandatoryBlockers: Array<{ code: string; message: string }>;
      warnings: Array<{ code: string; message: string }>;
      optionalDocumentsNotice: Array<{ code: string; message: string }>;
      normalizedUdin: string | null;
      udinVerificationMode: 'syntax_only';
      caApproved: boolean;
      hasRoundingDiscrepancy: boolean;
      roundingPolicyConfirmed: boolean;
      statutoryWordingConfirmed: boolean;
      checklistConfirmed: boolean;
      openIssuesCount: number;
    }>(`/api/certificates/${encodeURIComponent(certificateId)}/export-eligibility`, {
      method: 'POST',
      body: JSON.stringify({ udin: udin ?? '' }),
    }),
  finalizeCertificate: (certificateId: string, udin: string) =>
    apiRequest<{
      finalized: boolean;
      udin: string;
      finalizedAt: string;
      certificate: CertificateRecord;
    }>(`/api/certificates/${encodeURIComponent(certificateId)}/finalize`, {
      method: 'POST',
      body: JSON.stringify({ udin }),
    }),
  listVersions: (certificateId: string) =>
    apiRequest<{
      certificateId: string;
      currentVersion: number;
      versions: CertificateVersionRecord[];
    }>(`/api/certificates/${encodeURIComponent(certificateId)}/versions`),
  getVersion: (certificateId: string, versionNo: number) =>
    apiRequest<{ version: CertificateVersionRecord }>(
      `/api/certificates/${encodeURIComponent(certificateId)}/versions/${versionNo}`
    ),
  compareVersions: (certificateId: string, fromVersion: number, toVersion: number) =>
    apiRequest<{
      certificateId: string;
      fromVersion: CertificateVersionRecord;
      toVersion: CertificateVersionRecord;
      changedFields: FieldChangeEntry[];
    }>(
      `/api/certificates/${encodeURIComponent(certificateId)}/versions/compare?from_version=${fromVersion}&to_version=${toVersion}`
    ),
  listIssues: (certificateId: string) =>
    apiRequest<{ issues: CertificateCorrectionIssue[] }>(
      `/api/certificates/${encodeURIComponent(certificateId)}/issues`
    ),
  createIssue: (
    certificateId: string,
    payload: {
      title: string;
      description: string;
      affectedSection: CorrectionSectionKey;
      severity: CorrectionIssueSeverity;
      status?: CorrectionIssueStatus;
      fieldHint?: string;
    }
  ) =>
    apiRequest<{ issue: CertificateCorrectionIssue; certificateStatus: string }>(
      `/api/certificates/${encodeURIComponent(certificateId)}/issues`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  updateIssue: (
    certificateId: string,
    issueId: string,
    payload: Partial<{
      title: string;
      description: string;
      affectedSection: CorrectionSectionKey;
      severity: CorrectionIssueSeverity;
      status: CorrectionIssueStatus;
      fieldHint: string;
    }>
  ) =>
    apiRequest<{ issue: CertificateCorrectionIssue }>(
      `/api/certificates/${encodeURIComponent(certificateId)}/issues/${encodeURIComponent(issueId)}`,
      { method: 'PATCH', body: JSON.stringify(payload) }
    ),
  requestCorrection: (
    certificateId: string,
    payload: {
      reason: string;
      issue?: {
        title: string;
        description: string;
        affectedSection: CorrectionSectionKey;
        severity: CorrectionIssueSeverity;
        fieldHint?: string;
      };
    }
  ) =>
    apiRequest<{
      certificate: CertificateRecord;
      issue: CertificateCorrectionIssue | null;
    }>(`/api/certificates/${encodeURIComponent(certificateId)}/corrections/request`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  saveCorrection: (
    certificateId: string,
    payload: {
      title: string;
      certificateType: 'student_visa' | 'tourist_visa';
      currencyCode: string;
      currencySymbol: string;
      correctionReason: string;
      snapshot: unknown;
      resolvedIssueIds?: string[];
    }
  ) =>
    apiRequest<{
      certificate: CertificateRecord;
      version: CertificateVersionRecord;
      changedFields: FieldChangeEntry[];
      approvalInvalidated: boolean;
    }>(`/api/certificates/${encodeURIComponent(certificateId)}/corrections/save`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getReferenceRate: (currencyCode: string) =>
    apiRequest<{
      currencyCode: string;
      liveAvailable: boolean;
      indicativeAvailable: boolean;
      referenceRateINR: string | null;
      source: string | null;
      note: string;
    }>(`/api/calculations/reference-rate/${encodeURIComponent(currencyCode)}`),
  presignDocumentUpload: (payload: {
    certificateId: string;
    annexureKey: EvidenceRecord['annexureKey'];
    annexureRowId: string;
    documentCategory: string;
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
  }) =>
    apiRequest<PresignUploadResponse>('/api/documents/presign-upload', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  confirmDocumentUpload: (docId: string) =>
    apiRequest<{ document: EvidenceRecord }>(
      `/api/documents/${encodeURIComponent(docId)}/confirm`,
      { method: 'POST' }
    ),
  presignDocumentDownload: (docId: string) =>
    apiRequest<PresignDownloadResponse>(
      `/api/documents/${encodeURIComponent(docId)}/presign-download`
    ),
  updateDocumentVerification: (
    docId: string,
    verificationStatus: EvidenceStatus,
    caRemarks: string
  ) =>
    apiRequest<{ document: EvidenceRecord }>(
      `/api/documents/${encodeURIComponent(docId)}/verification`,
      {
        method: 'PATCH',
        body: JSON.stringify({ verificationStatus, caRemarks }),
      }
    ),
  deleteDocument: (docId: string) =>
    apiRequest<{ deleted: boolean }>(`/api/documents/${encodeURIComponent(docId)}`, {
      method: 'DELETE',
    }),
  appendAuditLog: (event: Omit<AuditEvent, 'id' | 'timestamp'>) =>
    apiRequest<{ event: AuditEvent }>('/api/audit-logs', {
      method: 'POST',
      body: JSON.stringify(event),
    }),
};

export interface AiGuideStatusResponse {
  configured: boolean;
  readOnly: boolean;
  knowledgeBase: string;
}

export interface AiGuideChatResponse {
  reply: string;
  sessionId: string;
  status: string;
}

export const aiGuideApi = {
  getStatus: () => apiRequest<AiGuideStatusResponse>('/api/ai-guide/status'),
  chat: async (payload: {
    message: string;
    sessionId?: string | null;
    contextSection?: string | null;
  }): Promise<AiGuideChatResponse> => {
    const controller = new AbortController();
    const timer = globalThis.setTimeout(() => controller.abort(), 35_000);
    try {
      return await apiRequest<AiGuideChatResponse>('/api/ai-guide/chat', {
        method: 'POST',
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new ApiError(
          504,
          'VisaCert AI Guide request timed out. Please retry.',
          'AI_GUIDE_CLIENT_TIMEOUT'
        );
      }
      throw err;
    } finally {
      globalThis.clearTimeout(timer);
    }
  },
};
