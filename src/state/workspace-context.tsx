/**
 * VisaCert Studio — Local CA Workspace Context
 * Manages Clients, Certificates, Evidence Records, Exchange Rate History, Audit Trail,
 * Session Inactivity Timeout, and Opt-In IndexedDB Persistence (Zero localStorage).
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  AuditEvent,
  EvidenceCategory,
  EvidenceRecord,
  EvidenceStatus,
  ExchangeRateMetadata,
} from '../domain/types.ts';
import type { CertificateType, WizardDraftPayload } from './types.ts';
import type { CADetailsInput } from '../domain/validation/schemas.ts';
import {
  clearWorkspaceStore,
  INITIAL_WORKSPACE_DATA,
  loadWorkspaceStore,
  saveWorkspaceStore,
  type CertificateRecord,
  type ClientProfile,
  type WorkspaceStoreData,
} from '../infrastructure/storage/workspace-store.ts';
import {
  deleteEvidenceBlob,
  purgeAllEvidenceBlobs,
  saveEvidenceBlob,
  validateEvidenceFile,
} from '../infrastructure/storage/indexeddb-evidence.ts';
import {
  decryptBundleToPayload,
  encryptPayloadToBundle,
  generateSecureId,
  type EncryptedBundle,
} from '../infrastructure/crypto/encrypted-export.ts';
import {
  findDuplicateEvidenceForEntry,
  getLinkedDocumentsForEntry,
} from '../domain/rules/evidence-requirements.ts';
import { ApiError, workspaceApi } from '../infrastructure/api/client.ts';
import { evaluateFinalExportEligibility } from '../domain/rules/certificate-rules.ts';
import { useAuth } from './auth-context.tsx';
import { useWizard } from './wizard-context.tsx';

export type WorkspaceSection =
  | 'dashboard'
  | 'clients'
  | 'certificates'
  | 'financial_records'
  | 'review'
  | 'templates'
  | 'ai_guide'
  | 'settings';

export interface WorkspaceContextValue {
  activeSection: WorkspaceSection;
  setActiveSection: (section: WorkspaceSection) => void;
  workspace: WorkspaceStoreData;
  syncError: string | null;
  sessionLockedNotice: string | null;
  dismissSessionLockNotice: () => void;
  createOrUpdateClient: (
    client: Omit<ClientProfile, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ) => ClientProfile;
  deleteClient: (clientId: string) => void;
  saveActiveCertificateToWorkspace: (actorName?: string) => CertificateRecord;
  saveActiveReviewNotes: (payload: {
    reviewedBy: string;
    notes: string;
    checklistConfirmed: boolean;
    statutoryWordingStatus: 'not_reviewed' | 'changes_pending' | 'confirmed';
    statutoryWordingConfirmed: boolean;
    roundingPolicyConfirmed: boolean;
    fxDateConfirmed: boolean;
    documentWaiverAuthorized: boolean;
    documentWaiverReason: string;
  }) => Promise<{
    certificate?: import('../infrastructure/storage/workspace-store.ts').CertificateRecord;
    eligibility?: import('../domain/types.ts').BackendApprovalEligibility;
  }>;
  approveActiveCertificate: (payload: {
    reviewedBy: string;
    notes: string;
    checklistConfirmed: boolean;
    statutoryWordingStatus: 'not_reviewed' | 'changes_pending' | 'confirmed';
    statutoryWordingConfirmed: boolean;
    roundingPolicyConfirmed: boolean;
    fxDateConfirmed: boolean;
    documentWaiverAuthorized: boolean;
    documentWaiverReason: string;
  }) => Promise<{
    certificate?: import('../infrastructure/storage/workspace-store.ts').CertificateRecord;
    eligibility?: import('../domain/types.ts').BackendApprovalEligibility;
  }>;
  finalizeActiveCertificate: (
    udin: string
  ) => Promise<{ finalized: boolean; udin: string; finalizedAt: string }>;
  openCertificateInWizard: (certificateId: string) => void;
  createCertificateForClient: (
    clientId: string,
    certificateType: CertificateType
  ) => void;
  deleteCertificate: (certificateId: string) => void;
  attachEvidence: (params: {
    certificateId: string;
    annexureKey: EvidenceRecord['annexureKey'];
    annexureRowId: string;
    documentCategory: EvidenceCategory;
    file?: File;
    documentName?: string;
  }) => Promise<{
    success: boolean;
    error?: string;
    duplicateDetected?: boolean;
    existingDocumentId?: string;
  }>;
  updateEvidenceVerification: (
    evidenceId: string,
    status: EvidenceStatus,
    caRemarks: string
  ) => Promise<{ success: boolean; error?: string; document?: EvidenceRecord }>;
  removeEvidence: (evidenceId: string) => Promise<{ success: boolean; error?: string }>;
  recordAuditEvent: (
    event: Omit<AuditEvent, 'id' | 'timestamp'>
  ) => void;
  recordExchangeRateHistory: (meta: ExchangeRateMetadata) => void;
  setIndexedDbConsent: (granted: boolean) => void;
  setSessionTimeoutMinutes: (minutes: number) => void;
  exportEncryptedWorkspaceBackup: (passphrase: string) => Promise<EncryptedBundle>;
  importEncryptedWorkspaceBackup: (
    bundle: EncryptedBundle,
    passphrase: string
  ) => Promise<void>;
  purgeAllWorkspaceData: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export const WorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { accessMode, user, refreshSession } = useAuth();
  const {
    state: wizardState,
    loadDraftSnapshot,
    setClientAssociation,
    resetDraft,
    setEvidenceContext,
    getSerializableDraft,
    updateCADetails,
  } = useWizard();

  const [activeSection, setActiveSection] = useState<WorkspaceSection>('dashboard');
  const [workspace, setWorkspace] = useState<WorkspaceStoreData>(() =>
    loadWorkspaceStore()
  );
  const [syncError, setSyncError] = useState<string | null>(null);
  const [savedCaProfile, setSavedCaProfile] = useState<CADetailsInput | null>(null);
  const [sessionLockedNotice, setSessionLockedNotice] = useState<string | null>(null);
  const caNameRef = useRef(wizardState.caDetails.caName);
  caNameRef.current = wizardState.caDetails.caName;

  const handleApiSyncError = useCallback(
    (err: unknown, fallbackMessage: string) => {
      if (err instanceof ApiError && err.status === 401) {
        setSyncError('Your session has expired. Please sign in again.');
        void refreshSession();
        return;
      }
      setSyncError(err instanceof Error ? err.message : fallbackMessage);
    },
    [refreshSession]
  );

  // Hydrate user-scoped data from backend when authenticated
  useEffect(() => {
    if (accessMode !== 'authenticated' || !user?.id) {
      return;
    }
    let cancelled = false;
    void workspaceApi
      .getWorkspace()
      .then((res) => {
        if (cancelled) return;
        setWorkspace((prev) => ({
          ...prev,
          clients: res.clients,
          certificates: res.certificates,
          evidence: Array.isArray(res.documents) ? res.documents : prev.evidence,
          auditTrail: res.auditTrail,
        }));
        setSavedCaProfile(res.caProfile);
        if (res.caProfile && !caNameRef.current.trim()) {
          updateCADetails(res.caProfile);
        }
        setSyncError(null);
      })
      .catch((err) => {
        if (!cancelled) {
          handleApiSyncError(err, 'Failed to sync workspace data from server.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [accessMode, user?.id, handleApiSyncError, updateCADetails]);

  // Sync evidence metadata into WizardContext so central financial engine flags missing/rejected evidence
  useEffect(() => {
    setEvidenceContext(workspace.evidence);
  }, [workspace.evidence, setEvidenceContext]);

  // Persist workspace to sessionStorage (never localStorage)
  useEffect(() => {
    saveWorkspaceStore(workspace);
  }, [workspace]);

  // Session inactivity timeout guard
  useEffect(() => {
    const timeoutMs = Math.max(5, workspace.sessionTimeoutMinutes) * 60 * 1000;
    let timer = window.setTimeout(() => {
      if (wizardState.isDirty) {
        resetDraft('entry');
        setSessionLockedNotice(
          `Session timed out after ${workspace.sessionTimeoutMinutes} minutes of inactivity. Active draft cleared from session memory for client confidentiality.`
        );
      }
    }, timeoutMs);

    const resetTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (wizardState.isDirty) {
          resetDraft('entry');
          setSessionLockedNotice(
            `Session timed out after ${workspace.sessionTimeoutMinutes} minutes of inactivity. Active draft cleared from session memory for client confidentiality.`
          );
        }
      }, timeoutMs);
    };

    const events = ['mousedown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    return () => {
      window.clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [workspace.sessionTimeoutMinutes, wizardState.isDirty, resetDraft]);

  const appendAudit = useCallback(
    (
      prev: WorkspaceStoreData,
      event: Omit<AuditEvent, 'id' | 'timestamp'>
    ): AuditEvent[] => {
      const entry: AuditEvent = {
        ...event,
        id: generateSecureId('aud'),
        timestamp: new Date().toISOString(),
      };
      return [entry, ...prev.auditTrail].slice(0, 200);
    },
    []
  );

  const recordAuditEvent = useCallback(
    (event: Omit<AuditEvent, 'id' | 'timestamp'>) => {
      setWorkspace((prev) => ({
        ...prev,
        auditTrail: appendAudit(prev, event),
      }));
      if (accessMode === 'authenticated' && wizardState.lifecycleStatus !== 'exported') {
        void workspaceApi.appendAuditLog(event).catch(() => {
          // Non-blocking audit log append
        });
      }
    },
    [appendAudit, accessMode]
  );

  const createOrUpdateClient = useCallback(
    (
      input: Omit<ClientProfile, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
    ): ClientProfile => {
      const now = new Date().toISOString();
      const existing = input.id
        ? workspace.clients.find((c) => c.id === input.id)
        : undefined;

      const savedProfile: ClientProfile = existing
        ? {
            ...existing,
            ...input,
            id: existing.id,
            updatedAt: now,
          }
        : {
            id: input.id || generateSecureId('client'),
            displayName: input.displayName,
            primaryPassport: input.primaryPassport,
            cityOrAddress: input.cityOrAddress,
            preferredCertificateType: input.preferredCertificateType,
            emailOrContactNote: input.emailOrContactNote,
            createdAt: now,
            updatedAt: now,
          };

      setWorkspace((prev) => {
        const prevExisting = prev.clients.some((c) => c.id === savedProfile.id);
        return {
          ...prev,
          clients: prevExisting
            ? prev.clients.map((c) =>
                c.id === savedProfile.id ? savedProfile : c
              )
            : [savedProfile, ...prev.clients],
          auditTrail: appendAudit(prev, {
            actor: wizardState.caDetails.caName || 'Practitioner',
            action: prevExisting ? 'UPDATE_CLIENT' : 'CREATE_CLIENT',
            entityType: 'client',
            entityId: savedProfile.id,
            summary: `${prevExisting ? 'Updated' : 'Created'} client profile: ${savedProfile.displayName}`,
          }),
        };
      });

      if (accessMode === 'authenticated' && wizardState.lifecycleStatus !== 'exported') {
        void workspaceApi
          .upsertClient({
            id: savedProfile.id,
            displayName: savedProfile.displayName,
            primaryPassport: savedProfile.primaryPassport,
            cityOrAddress: savedProfile.cityOrAddress,
            preferredCertificateType: savedProfile.preferredCertificateType,
            emailOrContactNote: savedProfile.emailOrContactNote,
          })
          .then(() => setSyncError(null))
          .catch((err) => handleApiSyncError(err, 'Failed to save client to server.'));
      }

      return savedProfile;
    },
    [
      appendAudit,
      wizardState.caDetails.caName,
      workspace.clients,
      accessMode,
      handleApiSyncError,
    ]
  );

  const deleteClient = useCallback(
    (clientId: string) => {
      const removedCertIds = new Set(
        workspace.certificates.filter((c) => c.clientId === clientId).map((c) => c.id)
      );
      const removedEvidence = workspace.evidence.filter((e) =>
        removedCertIds.has(e.certificateId)
      );
      removedEvidence.forEach((ev) => {
        void deleteEvidenceBlob(ev.id);
      });

      setWorkspace((prev) => {
        const certIdsToRemove = new Set(
          prev.certificates.filter((c) => c.clientId === clientId).map((c) => c.id)
        );
        const sanitizedAuditTrail = prev.auditTrail.map((ev) =>
          ev.entityId === clientId || certIdsToRemove.has(ev.entityId)
            ? { ...ev, summary: '[Redacted — deleted client/snapshot]' }
            : ev
        );
        return {
          ...prev,
          clients: prev.clients.filter((c) => c.id !== clientId),
          certificates: prev.certificates.filter((c) => c.clientId !== clientId),
          evidence: prev.evidence.filter((e) => !certIdsToRemove.has(e.certificateId)),
          auditTrail: appendAudit({ ...prev, auditTrail: sanitizedAuditTrail }, {
            actor: wizardState.caDetails.caName || 'Practitioner',
            action: 'DELETE_CLIENT',
            entityType: 'client',
            entityId: clientId,
            summary: `Deleted client ${clientId}, associated snapshots, and evidence records`,
          }),
        };
      });

      if (
        wizardState.clientId === clientId ||
        removedCertIds.has(wizardState.certificateId)
      ) {
        resetDraft('entry');
      }

      if (accessMode === 'authenticated' && wizardState.lifecycleStatus !== 'exported') {
        void workspaceApi
          .deleteClient(clientId)
          .then(() => setSyncError(null))
          .catch((err) =>
            handleApiSyncError(err, 'Failed to delete client from server.')
          );
      }
    },
    [
      appendAudit,
      resetDraft,
      wizardState.caDetails.caName,
      wizardState.certificateId,
      wizardState.clientId,
      workspace.certificates,
      workspace.evidence,
      accessMode,
      handleApiSyncError,
    ]
  );

  const saveActiveCertificateToWorkspace = useCallback(
    (actorName?: string): CertificateRecord => {
      const now = new Date().toISOString();
      const snapshot = getSerializableDraft();
      const clientDisplayName =
        wizardState.certificateType === 'student_visa'
          ? wizardState.studentClientDetails.applicantName.trim() ||
            'Unnamed Student Applicant'
          : wizardState.touristClientDetails.applicants
              .map((a) => a.fullName.trim())
              .filter(Boolean)
              .join(' & ') || 'Unnamed Tourist Applicants';

      const passport =
        wizardState.certificateType === 'student_visa'
          ? wizardState.studentClientDetails.passportNumber.trim()
          : wizardState.touristClientDetails.applicants[0]?.passportNumber.trim() || '';

      const addr =
        wizardState.certificateType === 'student_visa'
          ? wizardState.studentClientDetails.residentialAddress.trim()
          : wizardState.touristClientDetails.permanentAddress.trim();

      const record: CertificateRecord = {
        id: wizardState.certificateId,
        clientId: wizardState.clientId,
        title: `${clientDisplayName} — ${wizardState.certificateType === 'student_visa' ? 'Student Financial Capacity' : 'Tourist Net Worth'}`,
        certificateType: wizardState.certificateType,
        status: wizardState.lifecycleStatus,
        totalAssetsINR: wizardState.summary.totalAssetsINR,
        totalAssetsFC: wizardState.summary.totalAssetsFC,
        currencyCode: wizardState.currencyDetails.currencyCode || 'USD',
        currencySymbol: wizardState.currencyDetails.currencySymbol || '$',
        isDemoProfile: wizardState.isDemoProfile,
        updatedAt: now,
        snapshot,
      };

      setWorkspace((prev) => {
        const existingClient = prev.clients.find((c) => c.id === wizardState.clientId);
        const nextClients = existingClient
          ? prev.clients.map((c) =>
              c.id === wizardState.clientId
                ? {
                    ...c,
                    displayName: clientDisplayName,
                    primaryPassport: passport || c.primaryPassport,
                    cityOrAddress: addr || c.cityOrAddress,
                    preferredCertificateType: wizardState.certificateType,
                    updatedAt: now,
                  }
                : c
            )
          : [
              {
                id: wizardState.clientId,
                displayName: clientDisplayName,
                primaryPassport: passport,
                cityOrAddress: addr,
                preferredCertificateType: wizardState.certificateType,
                createdAt: now,
                updatedAt: now,
              },
              ...prev.clients,
            ];

        const existsCert = prev.certificates.some((c) => c.id === record.id);
        const nextCerts = existsCert
          ? prev.certificates.map((c) => (c.id === record.id ? record : c))
          : [record, ...prev.certificates];

        return {
          ...prev,
          clients: nextClients,
          certificates: nextCerts,
          auditTrail: appendAudit(prev, {
            actor: actorName || wizardState.caDetails.caName || 'Practitioner',
            action: existsCert ? 'UPDATE_CERTIFICATE' : 'SAVE_CERTIFICATE',
            entityType: 'certificate',
            entityId: record.id,
            summary: `Saved ${record.title} (${record.status})`,
          }),
        };
      });

      if (accessMode === 'authenticated' && wizardState.lifecycleStatus !== 'exported') {
        const clientSyncPayload = {
          id: wizardState.clientId,
          displayName: clientDisplayName,
          primaryPassport: passport,
          cityOrAddress: addr,
          preferredCertificateType: wizardState.certificateType,
        };
        const syncTasks: Array<Promise<unknown>> = [
          workspaceApi
            .upsertClient(clientSyncPayload)
            .then(() =>
              workspaceApi.upsertCertificate({
                id: record.id,
                clientId: record.clientId,
                title: record.title,
                certificateType: record.certificateType,
                status: record.status,
                totalAssetsINR: record.totalAssetsINR,
                totalAssetsFC: record.totalAssetsFC,
                currencyCode: record.currencyCode,
                currencySymbol: record.currencySymbol,
                snapshot: record.snapshot,
              })
            ),
        ];
        if (wizardState.caDetails.caName.trim()) {
          setSavedCaProfile(wizardState.caDetails);
          syncTasks.push(workspaceApi.saveCaProfile(wizardState.caDetails));
        }
        void Promise.all(syncTasks)
          .then(() => setSyncError(null))
          .catch((err) =>
            handleApiSyncError(err, 'Failed to sync certificate to server.')
          );
      }

      return record;
    },
    [
      wizardState,
      getSerializableDraft,
      appendAudit,
      accessMode,
      handleApiSyncError,
    ]
  );

  const saveActiveReviewNotes = useCallback(
    async (payload: {
      reviewedBy: string;
      notes: string;
      checklistConfirmed: boolean;
      statutoryWordingStatus: 'not_reviewed' | 'changes_pending' | 'confirmed';
      statutoryWordingConfirmed: boolean;
      roundingPolicyConfirmed: boolean;
      fxDateConfirmed: boolean;
      documentWaiverAuthorized: boolean;
      documentWaiverReason: string;
    }) => {
      if (wizardState.lifecycleStatus === 'exported' || wizardState.isExported) {
        throw new Error('Exported certificate is finalized and cannot be edited. Request a correction first.');
      }
      if (accessMode === 'authenticated') {
        const res = await workspaceApi.saveReviewNotes(wizardState.certificateId, payload);
        loadDraftSnapshot(res.certificate.snapshot);
        setWorkspace((prev) => {
          const existsCert = prev.certificates.some((c) => c.id === res.certificate.id);
          return {
            ...prev,
            certificates: existsCert
              ? prev.certificates.map((c) => (c.id === res.certificate.id ? res.certificate : c))
              : [res.certificate, ...prev.certificates],
          };
        });
        setSyncError(null);
        return { certificate: res.certificate, eligibility: res.eligibility };
      }
      return {};
    },
    [wizardState.lifecycleStatus, wizardState.isExported, wizardState.certificateId, accessMode, loadDraftSnapshot]
  );

  const approveActiveCertificate = useCallback(
    async (payload: {
      reviewedBy: string;
      notes: string;
      checklistConfirmed: boolean;
      statutoryWordingStatus: 'not_reviewed' | 'changes_pending' | 'confirmed';
      statutoryWordingConfirmed: boolean;
      roundingPolicyConfirmed: boolean;
      fxDateConfirmed: boolean;
      documentWaiverAuthorized: boolean;
      documentWaiverReason: string;
    }) => {
      if (wizardState.lifecycleStatus === 'exported' || wizardState.isExported) {
        throw new Error(
          'Exported certificate is finalized and cannot be approved again. Request a correction to open a new draft version.'
        );
      }
      if (accessMode === 'authenticated') {
        const res = await workspaceApi.approveCertificate(wizardState.certificateId, payload);
        loadDraftSnapshot(res.certificate.snapshot);
        setWorkspace((prev) => {
          const existsCert = prev.certificates.some((c) => c.id === res.certificate.id);
          return {
            ...prev,
            certificates: existsCert
              ? prev.certificates.map((c) => (c.id === res.certificate.id ? res.certificate : c))
              : [res.certificate, ...prev.certificates],
          };
        });
        setSyncError(null);
        return { certificate: res.certificate, eligibility: res.eligibility };
      }
      return {};
    },
    [wizardState.lifecycleStatus, wizardState.isExported, wizardState.certificateId, accessMode, loadDraftSnapshot]
  );

  const finalizeActiveCertificate = useCallback(
    async (
      udinInput: string
    ): Promise<{ finalized: boolean; udin: string; finalizedAt: string }> => {
      const openIssuesCount = wizardState.correctionIssues.filter(
        (i) => i.status === 'open' || i.status === 'in_progress'
      ).length;
      const uploadedDocsCount = workspace.evidence.filter(
        (ev) => ev.certificateId === wizardState.certificateId
      ).length;
      const localGate = evaluateFinalExportEligibility({
        certificateType: wizardState.certificateType,
        caDetails: { ...wizardState.caDetails, udin: udinInput },
        currencyDetails: wizardState.currencyDetails,
        studentClientDetails: wizardState.studentClientDetails,
        touristClientDetails: wizardState.touristClientDetails,
        totalAssetsINR: wizardState.summary.totalAssetsINR,
        warnings: wizardState.warnings,
        review: wizardState.reviewDecision,
        roundingDiscrepancy: wizardState.summary.roundingDiscrepancy,
        openCorrectionIssuesCount: openIssuesCount,
        uploadedDocumentsCount: uploadedDocsCount,
      });
      if (!localGate.allowed || !localGate.normalizedUdin) {
        throw new Error(
          localGate.mandatoryBlockers[0] || 'Certificate does not meet mandatory CA approval & export gates.'
        );
      }

      const normalizedUdin = localGate.normalizedUdin;
      const snapshotWithUdin: WizardDraftPayload = {
        ...getSerializableDraft(),
        caDetails: { ...wizardState.caDetails, udin: normalizedUdin },
        udin: normalizedUdin,
      };
      const clientDisplayName =
        wizardState.certificateType === 'student_visa'
          ? wizardState.studentClientDetails.applicantName.trim() || 'Unnamed Student Applicant'
          : wizardState.touristClientDetails.applicants
              .map((a) => a.fullName.trim())
              .filter(Boolean)
              .join(' & ') || 'Unnamed Tourist Applicants';
      const passport =
        wizardState.certificateType === 'student_visa'
          ? wizardState.studentClientDetails.passportNumber.trim()
          : wizardState.touristClientDetails.applicants[0]?.passportNumber.trim() || '';
      const addr =
        wizardState.certificateType === 'student_visa'
          ? wizardState.studentClientDetails.residentialAddress.trim()
          : wizardState.touristClientDetails.permanentAddress.trim();

      const certTitle = `${clientDisplayName} — ${wizardState.certificateType === 'student_visa' ? 'Student Financial Capacity' : 'Tourist Net Worth'}`;

      let finalizedAt = new Date().toISOString();
      if (accessMode === 'authenticated' && wizardState.lifecycleStatus !== 'exported') {
        await workspaceApi.upsertClient({
          id: wizardState.clientId,
          displayName: clientDisplayName,
          primaryPassport: passport,
          cityOrAddress: addr,
          preferredCertificateType: wizardState.certificateType,
        });
        await workspaceApi.upsertCertificate({
          id: wizardState.certificateId,
          clientId: wizardState.clientId,
          title: certTitle,
          certificateType: wizardState.certificateType,
          status: 'approved',
          totalAssetsINR: wizardState.summary.totalAssetsINR,
          totalAssetsFC: wizardState.summary.totalAssetsFC,
          currencyCode: wizardState.currencyDetails.currencyCode || 'USD',
          currencySymbol: wizardState.currencyDetails.currencySymbol || '$',
          snapshot: snapshotWithUdin,
        });
        const serverGate = await workspaceApi.checkExportEligibility(
          wizardState.certificateId,
          normalizedUdin
        );
        if (!serverGate.allowed) {
          throw new Error(
            serverGate.mandatoryBlockers[0]?.message ||
              'Backend eligibility check blocked final certificate export.'
          );
        }
        const res = await workspaceApi.finalizeCertificate(
          wizardState.certificateId,
          normalizedUdin
        );
        finalizedAt = res.finalizedAt || finalizedAt;
      }

      const finalSnapshot: WizardDraftPayload = {
        ...snapshotWithUdin,
        isFinalized: true,
        exportMode: 'final',
        finalizedAt,
        hasBeenGenerated: true,
      };
      const finalRecord: CertificateRecord = {
        id: wizardState.certificateId,
        clientId: wizardState.clientId,
        title: certTitle,
        certificateType: wizardState.certificateType,
        status: 'exported',
        totalAssetsINR: wizardState.summary.totalAssetsINR,
        totalAssetsFC: wizardState.summary.totalAssetsFC,
        currencyCode: wizardState.currencyDetails.currencyCode || 'USD',
        currencySymbol: wizardState.currencyDetails.currencySymbol || '$',
        isDemoProfile: wizardState.isDemoProfile,
        updatedAt: finalizedAt,
        snapshot: finalSnapshot,
      };

      setWorkspace((prev) => {
        const existsCert = prev.certificates.some((c) => c.id === finalRecord.id);
        return {
          ...prev,
          certificates: existsCert
            ? prev.certificates.map((c) => (c.id === finalRecord.id ? finalRecord : c))
            : [finalRecord, ...prev.certificates],
          auditTrail: appendAudit(prev, {
            actor: wizardState.caDetails.caName || 'Practitioner',
            action: 'FINALIZE_CERTIFICATE',
            entityType: 'certificate',
            entityId: finalRecord.id,
            summary: `Finalized ${finalRecord.certificateType} certificate with manual UDIN ${normalizedUdin} (syntax validated; not verified via ICAI API)`,
          }),
        };
      });

      return { finalized: true, udin: normalizedUdin, finalizedAt };
    },
    [wizardState, workspace.evidence, getSerializableDraft, accessMode, appendAudit]
  );

  const openCertificateInWizard = useCallback(
    (certificateId: string) => {
      const found = workspace.certificates.find((c) => c.id === certificateId);
      if (found) {
        loadDraftSnapshot(found.snapshot);
        setActiveSection('certificates');
        return;
      }
      if (accessMode === 'authenticated' && wizardState.lifecycleStatus !== 'exported') {
        void workspaceApi
          .getCertificate(certificateId)
          .then((res) => {
            loadDraftSnapshot(res.certificate.snapshot);
            setActiveSection('certificates');
            setSyncError(null);
          })
          .catch((err) =>
            handleApiSyncError(err, 'Failed to load certificate from server.')
          );
      }
    },
    [
      workspace.certificates,
      loadDraftSnapshot,
      accessMode,
      handleApiSyncError,
    ]
  );

  const createCertificateForClient = useCallback(
    (targetClientId: string, certificateType: CertificateType) => {
      const client = workspace.clients.find((c) => c.id === targetClientId);
      const newCertId = generateSecureId('cert');
      resetDraft('ca_details');
      setClientAssociation(targetClientId, newCertId);

      if (client) {
        loadDraftSnapshot({
          ...getSerializableDraft(),
          ...(savedCaProfile ? { caDetails: savedCaProfile } : {}),
          certificateId: newCertId,
          clientId: client.id,
          certificateType,
          activeStep: 'ca_details',
          studentClientDetails: {
            certificateType: 'student_visa',
            applicantName:
              certificateType === 'student_visa' ? client.displayName : '',
            relationshipPrefix: 'S/o',
            relativeName: '',
            residentialAddress:
              certificateType === 'student_visa' ? client.cityOrAddress : '',
            passportNumber:
              certificateType === 'student_visa' ? client.primaryPassport : '',
            educationLoanAvailed: false,
          },
          touristClientDetails: {
            certificateType: 'tourist_visa',
            applicants: [
              {
                id: 'app-1',
                fullName:
                  certificateType === 'tourist_visa' ? client.displayName : '',
                relationshipToInviter: 'Father',
                passportNumber:
                  certificateType === 'tourist_visa' ? client.primaryPassport : '',
              },
            ],
            permanentAddress:
              certificateType === 'tourist_visa' ? client.cityOrAddress : '',
            inviterName: '',
            inviterGender: 'male',
            inviterForeignAddress: '',
            purposeOfVisit: 'tourist_visa',
            inviterStatus: 'employed',
            employmentDetails: {
              designation: '',
              companyName: '',
              companyAddress: '',
            },
          },
        });
      } else if (savedCaProfile) {
        updateCADetails(savedCaProfile);
      }
      setActiveSection('certificates');
    },
    [
      workspace.clients,
      resetDraft,
      setClientAssociation,
      loadDraftSnapshot,
      getSerializableDraft,
      savedCaProfile,
      updateCADetails,
    ]
  );

  const deleteCertificate = useCallback(
    (certificateId: string) => {
      const removedEvidence = workspace.evidence.filter(
        (e) => e.certificateId === certificateId
      );
      removedEvidence.forEach((ev) => {
        void deleteEvidenceBlob(ev.id);
      });

      setWorkspace((prev) => {
        const sanitizedAuditTrail = prev.auditTrail.map((ev) =>
          ev.entityId === certificateId
            ? { ...ev, summary: '[Redacted — deleted certificate snapshot]' }
            : ev
        );
        return {
          ...prev,
          certificates: prev.certificates.filter((c) => c.id !== certificateId),
          evidence: prev.evidence.filter((e) => e.certificateId !== certificateId),
          auditTrail: appendAudit({ ...prev, auditTrail: sanitizedAuditTrail }, {
            actor: wizardState.caDetails.caName || 'Practitioner',
            action: 'DELETE_CERTIFICATE',
            entityType: 'certificate',
            entityId: certificateId,
            summary: `Removed certificate snapshot ${certificateId} and associated evidence`,
          }),
        };
      });

      if (wizardState.certificateId === certificateId) {
        resetDraft('entry');
      }

      if (accessMode === 'authenticated' && wizardState.lifecycleStatus !== 'exported') {
        void workspaceApi
          .deleteCertificate(certificateId)
          .then(() => setSyncError(null))
          .catch((err) =>
            handleApiSyncError(err, 'Failed to delete certificate from server.')
          );
      }
    },
    [
      appendAudit,
      resetDraft,
      wizardState.caDetails.caName,
      wizardState.certificateId,
      workspace.evidence,
      accessMode,
      handleApiSyncError,
    ]
  );

  const attachEvidence = useCallback(
    async (params: {
      certificateId: string;
      annexureKey: EvidenceRecord['annexureKey'];
      annexureRowId: string;
      documentCategory: EvidenceCategory;
      file?: File;
      documentName?: string;
    }): Promise<{
      success: boolean;
      error?: string;
      duplicateDetected?: boolean;
      existingDocumentId?: string;
    }> => {
      const id = generateSecureId('ev');
      let hasBinaryBlob = false;
      let docName = params.documentName?.trim() || 'Supporting Document';
      let mimeType = 'application/octet-stream';
      let fileSizeBytes = 0;

      if (params.file) {
        const validation = validateEvidenceFile(params.file);
        if (!validation.valid) {
          return { success: false, error: validation.error };
        }
        docName = params.file.name;
        mimeType = params.file.type || 'application/octet-stream';
        fileSizeBytes = params.file.size;
      }

      // Check for duplicate upload against canonical workspace evidence for this exact financial entry
      const entryLinkedDocs = getLinkedDocumentsForEntry(
        workspace.evidence,
        params.certificateId,
        params.annexureKey,
        params.annexureRowId
      );
      const existingDup = findDuplicateEvidenceForEntry(
        entryLinkedDocs,
        docName,
        fileSizeBytes
      );
      if (existingDup) {
        return {
          success: false,
          duplicateDetected: true,
          existingDocumentId: existingDup.id,
          error: `Duplicate evidence detected: "${existingDup.documentName}" is already attached to this financial entry.`,
        };
      }

      if (params.file) {
        if (accessMode === 'authenticated') {
          if (wizardState.lifecycleStatus === 'exported' || wizardState.isExported) {
            return {
              success: false,
              error: 'Exported certificate is finalized. Request a correction before attaching new evidence.',
            };
          }
          let createdDocId: string | null = null;
          try {
            const ensureCertSaved = async () => {
              const snap = getSerializableDraft();
              const titleName =
                wizardState.certificateType === 'student_visa'
                  ? wizardState.studentClientDetails.applicantName.trim() || 'Student Applicant'
                  : wizardState.touristClientDetails.applicants
                      .map((a) => a.fullName.trim())
                      .filter(Boolean)
                      .join(' & ') || 'Tourist Applicants';

              await workspaceApi.upsertCertificate({
                id: params.certificateId,
                clientId: wizardState.clientId,
                title: `${titleName} — ${wizardState.certificateType === 'student_visa' ? 'Student Financial Capacity' : 'Tourist Net Worth'}`,
                certificateType: wizardState.certificateType,
                status: wizardState.lifecycleStatus,
                totalAssetsINR: wizardState.summary.totalAssetsINR,
                totalAssetsFC: wizardState.summary.totalAssetsFC,
                currencyCode: wizardState.currencyDetails.currencyCode || 'USD',
                currencySymbol: wizardState.currencyDetails.currencySymbol || '$',
                snapshot: snap,
              });
            };

            const certExistsInWorkspace = workspace.certificates.some(
              (c) => c.id === params.certificateId
            );
            if (!certExistsInWorkspace) {
              await ensureCertSaved();
            }

            let presign;
            try {
              presign = await workspaceApi.presignDocumentUpload({
                certificateId: params.certificateId,
                annexureKey: params.annexureKey,
                annexureRowId: params.annexureRowId,
                documentCategory: params.documentCategory,
                fileName: docName,
                mimeType,
                fileSizeBytes,
              });
            } catch (presignErr) {
              if (presignErr instanceof ApiError && presignErr.status === 404) {
                await ensureCertSaved();
                presign = await workspaceApi.presignDocumentUpload({
                  certificateId: params.certificateId,
                  annexureKey: params.annexureKey,
                  annexureRowId: params.annexureRowId,
                  documentCategory: params.documentCategory,
                  fileName: docName,
                  mimeType,
                  fileSizeBytes,
                });
              } else {
                throw presignErr;
              }
            }

            createdDocId = presign.document.id;

            const uploadRes = await fetch(presign.uploadUrl, {
              method: 'PUT',
              headers: presign.requiredHeaders,
              body: params.file,
            });
            if (!uploadRes.ok) {
              await workspaceApi.deleteDocument(createdDocId).catch(() => undefined);
              return {
                success: false,
                error: `Direct S3 encrypted upload failed (${uploadRes.status}).`,
              };
            }

            const confirmed = await workspaceApi.confirmDocumentUpload(presign.document.id);
            const serverDoc = confirmed.document;
            setWorkspace((prev) => ({
              ...prev,
              evidence: [serverDoc, ...prev.evidence],
            }));
            setSyncError(null);
            return { success: true };
          } catch (err) {
            if (createdDocId) {
              await workspaceApi.deleteDocument(createdDocId).catch(() => undefined);
            }
            if (err instanceof ApiError && err.status === 409) {
              const dupMatch = findDuplicateEvidenceForEntry(
                getLinkedDocumentsForEntry(
                  workspace.evidence,
                  params.certificateId,
                  params.annexureKey,
                  params.annexureRowId
                ),
                docName,
                fileSizeBytes
              );
              return {
                success: false,
                duplicateDetected: true,
                existingDocumentId: dupMatch?.id,
                error: err.message || 'Duplicate evidence already attached to this financial entry.',
              };
            }
            const msg =
              err instanceof Error ? err.message : 'S3 upload failed. Verify AWS & Postgres config.';
            setSyncError(msg);
            return { success: false, error: msg };
          }
        }

        if (workspace.indexedDbConsentGranted) {
          hasBinaryBlob = await saveEvidenceBlob(
            id,
            params.file.name,
            mimeType,
            params.file
          );
        }
      }

      const record: EvidenceRecord = {
        id,
        certificateId: params.certificateId,
        annexureKey: params.annexureKey,
        annexureRowId: params.annexureRowId,
        documentName: docName,
        documentCategory: params.documentCategory,
        mimeType,
        fileSizeBytes,
        uploadDate: new Date().toISOString().split('T')[0],
        verificationStatus: 'pending_verification',
        caRemarks: '',
        hasBinaryBlob,
        storageBackend: hasBinaryBlob ? 'indexeddb' : undefined,
      };

      setWorkspace((prev) => ({
        ...prev,
        evidence: [record, ...prev.evidence],
        auditTrail: appendAudit(prev, {
          actor: wizardState.caDetails.caName || 'Staff',
          action: 'ATTACH_EVIDENCE',
          entityType: 'evidence',
          entityId: record.id,
          summary: `Attached "${docName}" (${params.documentCategory}) to ${params.annexureKey}`,
        }),
      }));

      return { success: true };
    },
    [
      accessMode,
      workspace.certificates,
      workspace.evidence,
      workspace.indexedDbConsentGranted,
      appendAudit,
      wizardState,
      getSerializableDraft,
    ]
  );

  const updateEvidenceVerification = useCallback(
    async (
      evidenceId: string,
      status: EvidenceStatus,
      caRemarks: string
    ): Promise<{ success: boolean; error?: string; document?: EvidenceRecord }> => {
      const target = workspace.evidence.find((e) => e.id === evidenceId);
      if (!target) {
        return { success: false, error: 'Evidence record not found in workspace.' };
      }

      const statusChanged = target.verificationStatus !== status;
      const remarksChanged = (target.caRemarks || '') !== caRemarks;
      if (!statusChanged && !remarksChanged) {
        return { success: true, document: target };
      }

      if (accessMode === 'authenticated' && target.storageBackend === 's3') {
        try {
          const res = await workspaceApi.updateDocumentVerification(
            evidenceId,
            status,
            caRemarks
          );
          const serverDoc = res.document;
          setWorkspace((prev) => ({
            ...prev,
            evidence: prev.evidence.map((e) => (e.id === evidenceId ? serverDoc : e)),
            auditTrail: appendAudit(prev, {
              actor: wizardState.caDetails.caName || 'CA Reviewer',
              action: statusChanged ? 'VERIFY_EVIDENCE' : 'UPDATE_EVIDENCE_REMARKS',
              entityType: 'evidence',
              entityId: evidenceId,
              summary: statusChanged
                ? `Updated evidence ${serverDoc.documentName} status to ${serverDoc.verificationStatus}`
                : `Updated CA remarks for evidence ${serverDoc.documentName}`,
            }),
          }));
          setSyncError(null);
          return { success: true, document: serverDoc };
        } catch (err) {
          const msg =
            err instanceof Error
              ? err.message
              : 'Failed to save evidence verification to server.';
          handleApiSyncError(err, msg);
          return { success: false, error: msg };
        }
      }

      const updatedDoc: EvidenceRecord = {
        ...target,
        verificationStatus: status,
        caRemarks,
      };
      setWorkspace((prev) => ({
        ...prev,
        evidence: prev.evidence.map((e) => (e.id === evidenceId ? updatedDoc : e)),
        auditTrail: appendAudit(prev, {
          actor: wizardState.caDetails.caName || 'CA Reviewer',
          action: statusChanged ? 'VERIFY_EVIDENCE' : 'UPDATE_EVIDENCE_REMARKS',
          entityType: 'evidence',
          entityId: evidenceId,
          summary: statusChanged
            ? `Updated evidence ${updatedDoc.documentName} status to ${status}`
            : `Updated CA remarks for evidence ${updatedDoc.documentName}`,
        }),
      }));
      return { success: true, document: updatedDoc };
    },
    [
      appendAudit,
      wizardState.caDetails.caName,
      workspace.evidence,
      accessMode,
      handleApiSyncError,
    ]
  );

  const removeEvidence = useCallback(
    async (evidenceId: string): Promise<{ success: boolean; error?: string }> => {
      const target = workspace.evidence.find((e) => e.id === evidenceId);
      try {
        if (accessMode === 'authenticated' && target?.storageBackend === 's3') {
          await workspaceApi.deleteDocument(evidenceId);
        } else {
          await deleteEvidenceBlob(evidenceId);
        }
        setWorkspace((prev) => ({
          ...prev,
          evidence: prev.evidence.filter((e) => e.id !== evidenceId),
          auditTrail: appendAudit(prev, {
            actor: wizardState.caDetails.caName || 'Practitioner',
            action: 'DELETE_EVIDENCE',
            entityType: 'evidence',
            entityId: evidenceId,
            summary: `Deleted evidence record ${target?.documentName || evidenceId}`,
          }),
        }));
        setSyncError(null);
        return { success: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to delete evidence record.';
        handleApiSyncError(err, msg);
        return { success: false, error: msg };
      }
    },
    [
      appendAudit,
      wizardState.caDetails.caName,
      workspace.evidence,
      accessMode,
      handleApiSyncError,
    ]
  );

  const recordExchangeRateHistory = useCallback(
    (meta: ExchangeRateMetadata) => {
      setWorkspace((prev) => ({
        ...prev,
        exchangeRateHistory: [meta, ...prev.exchangeRateHistory].slice(0, 30),
        auditTrail: appendAudit(prev, {
          actor: wizardState.caDetails.caName || 'Practitioner',
          action: 'UPDATE_EXCHANGE_RATE',
          entityType: 'exchange_rate',
          entityId: meta.currencyCode,
          summary: `Recorded FX rate 1 ${meta.currencyCode} = INR ${meta.exchangeRateINR} (${meta.source})`,
        }),
      }));
    },
    [appendAudit, wizardState.caDetails.caName]
  );

  const setIndexedDbConsent = useCallback((granted: boolean) => {
    setWorkspace((prev) => ({
      ...prev,
      indexedDbConsentGranted: granted,
    }));
  }, []);

  const setSessionTimeoutMinutes = useCallback((minutes: number) => {
    setWorkspace((prev) => ({
      ...prev,
      sessionTimeoutMinutes: Math.max(5, Math.min(240, minutes)),
    }));
  }, []);

  const exportEncryptedWorkspaceBackup = useCallback(
    async (passphrase: string): Promise<EncryptedBundle> => {
      const payload = {
        activeDraft: getSerializableDraft(),
        workspace,
      };
      return encryptPayloadToBundle(payload, passphrase);
    },
    [getSerializableDraft, workspace]
  );

  const importEncryptedWorkspaceBackup = useCallback(
    async (bundle: EncryptedBundle, passphrase: string): Promise<void> => {
      const decoded = await decryptBundleToPayload<{
        activeDraft?: WizardDraftPayload;
        workspace?: WorkspaceStoreData;
      }>(bundle, passphrase);
      if (decoded.workspace) {
        setWorkspace(decoded.workspace);
      }
      if (decoded.activeDraft) {
        loadDraftSnapshot(decoded.activeDraft);
      }
    },
    [loadDraftSnapshot]
  );

  const purgeAllWorkspaceData = useCallback(async () => {
    await purgeAllEvidenceBlobs();
    clearWorkspaceStore();
    setWorkspace(INITIAL_WORKSPACE_DATA);
    resetDraft('entry');
  }, [resetDraft]);

  const dismissSessionLockNotice = useCallback(() => {
    setSessionLockedNotice(null);
  }, []);

  const value: WorkspaceContextValue = useMemo(
    () => ({
      activeSection,
      setActiveSection,
      workspace,
      syncError,
      sessionLockedNotice,
      dismissSessionLockNotice,
      createOrUpdateClient,
      deleteClient,
      saveActiveCertificateToWorkspace,
      saveActiveReviewNotes,
      approveActiveCertificate,
      finalizeActiveCertificate,
      openCertificateInWizard,
      createCertificateForClient,
      deleteCertificate,
      attachEvidence,
      updateEvidenceVerification,
      removeEvidence,
      recordAuditEvent,
      recordExchangeRateHistory,
      setIndexedDbConsent,
      setSessionTimeoutMinutes,
      exportEncryptedWorkspaceBackup,
      importEncryptedWorkspaceBackup,
      purgeAllWorkspaceData,
    }),
    [
      activeSection,
      workspace,
      syncError,
      sessionLockedNotice,
      dismissSessionLockNotice,
      createOrUpdateClient,
      deleteClient,
      saveActiveCertificateToWorkspace,
      saveActiveReviewNotes,
      approveActiveCertificate,
      finalizeActiveCertificate,
      openCertificateInWizard,
      createCertificateForClient,
      deleteCertificate,
      attachEvidence,
      updateEvidenceVerification,
      removeEvidence,
      recordAuditEvent,
      recordExchangeRateHistory,
      setIndexedDbConsent,
      setSessionTimeoutMinutes,
      exportEncryptedWorkspaceBackup,
      importEncryptedWorkspaceBackup,
      purgeAllWorkspaceData,
    ]
  );

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
};

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used within a <WorkspaceProvider>');
  }
  return ctx;
}
