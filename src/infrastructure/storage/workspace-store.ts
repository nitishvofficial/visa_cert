/**
 * VisaCert Studio — Local Client, Certificate, Evidence & Audit Workspace Store
 * Strictly sessionStorage-backed by default (NEVER localStorage).
 * Supports user-consented clearing and JSON / encrypted export.
 */

import type {
  AuditEvent,
  CertificateLifecycleStatus,
  EvidenceRecord,
  ExchangeRateMetadata,
} from '../../domain/types.ts';
import type { CertificateType, WizardDraftPayload } from '../../state/types.ts';
import { getSafeSessionStorage } from '../../state/storage.ts';

export const WORKSPACE_SESSION_KEY = 'visacert_workspace';

export interface ClientProfile {
  id: string;
  displayName: string;
  primaryPassport: string;
  cityOrAddress: string;
  preferredCertificateType: CertificateType;
  emailOrContactNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CertificateRecord {
  id: string;
  clientId: string;
  title: string;
  certificateType: CertificateType;
  status: CertificateLifecycleStatus;
  totalAssetsINR: number;
  totalAssetsFC: number;
  currencyCode: string;
  currencySymbol: string;
  isDemoProfile: boolean;
  updatedAt: string;
  snapshot: WizardDraftPayload;
}

export interface WorkspaceStoreData {
  version: string;
  indexedDbConsentGranted: boolean;
  sessionTimeoutMinutes: number;
  clients: ClientProfile[];
  certificates: CertificateRecord[];
  evidence: EvidenceRecord[];
  exchangeRateHistory: ExchangeRateMetadata[];
  auditTrail: AuditEvent[];
}

export const INITIAL_WORKSPACE_DATA: WorkspaceStoreData = {
  version: '2.0.0',
  indexedDbConsentGranted: false,
  sessionTimeoutMinutes: 30,
  clients: [],
  certificates: [],
  evidence: [],
  exchangeRateHistory: [],
  auditTrail: [],
};

export function loadWorkspaceStore(
  storage: Storage | null = getSafeSessionStorage()
): WorkspaceStoreData {
  if (!storage) return INITIAL_WORKSPACE_DATA;
  try {
    const raw = storage.getItem(WORKSPACE_SESSION_KEY);
    if (!raw) return INITIAL_WORKSPACE_DATA;
    const parsed = JSON.parse(raw) as Partial<WorkspaceStoreData>;
    if (!parsed || typeof parsed !== 'object') return INITIAL_WORKSPACE_DATA;
    return {
      version: parsed.version || '2.0.0',
      indexedDbConsentGranted: Boolean(parsed.indexedDbConsentGranted),
      sessionTimeoutMinutes:
        typeof parsed.sessionTimeoutMinutes === 'number' && parsed.sessionTimeoutMinutes > 0
          ? parsed.sessionTimeoutMinutes
          : 30,
      clients: Array.isArray(parsed.clients) ? parsed.clients : [],
      certificates: Array.isArray(parsed.certificates) ? parsed.certificates : [],
      evidence: Array.isArray(parsed.evidence) ? parsed.evidence : [],
      exchangeRateHistory: Array.isArray(parsed.exchangeRateHistory)
        ? parsed.exchangeRateHistory
        : [],
      auditTrail: Array.isArray(parsed.auditTrail) ? parsed.auditTrail : [],
    };
  } catch {
    return INITIAL_WORKSPACE_DATA;
  }
}

export function saveWorkspaceStore(
  data: WorkspaceStoreData,
  storage: Storage | null = getSafeSessionStorage()
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(WORKSPACE_SESSION_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function clearWorkspaceStore(
  storage: Storage | null = getSafeSessionStorage()
): boolean {
  if (!storage) return false;
  try {
    storage.removeItem(WORKSPACE_SESSION_KEY);
    return true;
  } catch {
    return false;
  }
}
