import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Paperclip,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useWizard } from '../../state/wizard-context.tsx';
import { useWorkspace } from '../../state/workspace-context.tsx';
import type { EvidenceRecord, EvidenceStatus } from '../../domain/types.ts';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/ui/card.tsx';
import { Button } from '../../components/ui/button.tsx';
import { Badge } from '../../components/ui/badge.tsx';
import { Select } from '../../components/ui/select.tsx';
import { Input } from '../../components/ui/input.tsx';
import { formatFC, formatINR } from '../../domain/rules/certificate-rules.ts';
import { useAuth } from '../../state/auth-context.tsx';
import {
  getEvidenceCategoryLabel,
  getLinkedDocumentsForEntry,
  resolveEntryEvidenceStatus,
} from '../../domain/rules/evidence-requirements.ts';
import {
  ANNEXURE_DISPLAY_NAMES,
  EntryEvidenceSection,
  getDocumentStatusLabel,
  openEvidenceDocument,
} from './EntryEvidenceSection.tsx';

type SaveIndicatorState = 'idle' | 'unsaved' | 'saving' | 'saved' | 'failed';

interface EvidenceRegisterRowProps {
  ev: EvidenceRecord;
  entryLabel: string;
  onSaveVerification: (
    evidenceId: string,
    status: EvidenceStatus,
    caRemarks: string
  ) => Promise<{ success: boolean; error?: string; document?: EvidenceRecord }>;
  onDelete: (evidenceId: string) => Promise<{ success: boolean; error?: string }>;
}

const EvidenceRegisterRow: React.FC<EvidenceRegisterRowProps> = ({
  ev,
  entryLabel,
  onSaveVerification,
  onDelete,
}) => {
  const [draftStatus, setDraftStatus] = useState<EvidenceStatus>(ev.verificationStatus);
  const [draftRemarks, setDraftRemarks] = useState<string>(ev.caRemarks || '');
  const [saveState, setSaveState] = useState<SaveIndicatorState>('idle');
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Synchronize local draft if canonical server/workspace record updates externally
  useEffect(() => {
    setDraftStatus(ev.verificationStatus);
    setDraftRemarks(ev.caRemarks || '');
  }, [ev.verificationStatus, ev.caRemarks]);

  const remarksDirty = draftRemarks !== (ev.caRemarks || '');
  const decisionDirty = draftStatus !== ev.verificationStatus;
  const hasUnsavedChanges = remarksDirty || decisionDirty;

  const effectiveIndicator: SaveIndicatorState =
    saveState === 'saving'
      ? 'saving'
      : saveState === 'failed'
        ? 'failed'
        : hasUnsavedChanges
          ? 'unsaved'
          : saveState === 'saved'
            ? 'saved'
            : 'idle';

  const handleSaveRemarks = async () => {
    if (saveState === 'saving') return;
    setSaveState('saving');
    setSaveFeedback(null);
    // Keep existing persisted verificationStatus when saving remarks only
    const res = await onSaveVerification(ev.id, ev.verificationStatus, draftRemarks);
    if (!res.success) {
      setSaveState('failed');
      setSaveFeedback(res.error || 'Failed to save CA remarks.');
      return;
    }
    setSaveState('saved');
    setSaveFeedback('CA remarks saved.');
  };

  const handleSaveDecision = async () => {
    if (saveState === 'saving') return;
    setSaveState('saving');
    setSaveFeedback(null);
    const res = await onSaveVerification(ev.id, draftStatus, draftRemarks);
    if (!res.success) {
      setSaveState('failed');
      setSaveFeedback(res.error || 'Failed to save verification decision.');
      return;
    }
    setSaveState('saved');
    setSaveFeedback(
      `Verification decision saved (${getDocumentStatusLabel(
        res.document?.verificationStatus ?? draftStatus
      )}).`
    );
  };

  const handleDeleteClick = async () => {
    if (isDeleting) return;
    setIsDeleting(true);
    setSaveFeedback(null);
    try {
      const res = await onDelete(ev.id);
      if (!res.success) {
        setSaveState('failed');
        setSaveFeedback(res.error || 'Failed to delete evidence record.');
      }
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      data-testid={`evidence-register-row-${ev.id}`}
      className="p-4 rounded-[14px] border border-[#E5E5EA] bg-white space-y-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Paperclip className="w-4 h-4 text-[#6E6E73] shrink-0" />
            <span className="font-semibold text-sm text-[#1D1D1F] break-all">
              {ev.documentName}
            </span>
            <Badge
              variant={
                ev.verificationStatus === 'verified'
                  ? 'emerald'
                  : ev.verificationStatus === 'rejected'
                    ? 'destructive'
                    : 'amber'
              }
            >
              {getDocumentStatusLabel(ev.verificationStatus)}
            </Badge>
            {effectiveIndicator === 'unsaved' && (
              <Badge variant="amber" data-testid={`save-state-${ev.id}`}>
                Unsaved Changes
              </Badge>
            )}
            {effectiveIndicator === 'saved' && (
              <Badge variant="emerald" data-testid={`save-state-${ev.id}`}>
                Saved
              </Badge>
            )}
            {effectiveIndicator === 'failed' && (
              <Badge variant="destructive" data-testid={`save-state-${ev.id}`}>
                Save Failed
              </Badge>
            )}
          </div>
          <div className="text-xs text-[#6E6E73]">
            <strong>{ANNEXURE_DISPLAY_NAMES[ev.annexureKey]}</strong> →{' '}
            <span className="text-[#1D1D1F] font-medium">{entryLabel}</span> •{' '}
            {getEvidenceCategoryLabel(ev.documentCategory)} • Uploaded {ev.uploadDate}
            {ev.storageBackend === 's3'
              ? ' • Private S3'
              : ev.hasBinaryBlob
                ? ' • Local IndexedDB'
                : ' • Metadata Record'}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {(ev.storageBackend === 's3' || ev.hasBinaryBlob) && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                openEvidenceDocument(ev, (msg) => {
                  setSaveState('failed');
                  setSaveFeedback(msg);
                })
              }
            >
              <Eye className="w-3.5 h-3.5" />
              View File
            </Button>
          )}
          <Button
            type="button"
            size="icon"
            variant="destructive"
            disabled={isDeleting}
            onClick={handleDeleteClick}
            title="Delete Evidence"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* Explicit CA Review Controls — No keystroke auto-save */}
      <div className="pt-3 border-t border-[#E5E5EA]/70 space-y-2.5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label
              htmlFor={`ev-status-${ev.id}`}
              className="text-[11px] font-medium text-[#6E6E73]"
            >
              CA Verification Decision
            </label>
            <Select
              id={`ev-status-${ev.id}`}
              value={draftStatus}
              onChange={(e) => {
                setDraftStatus(e.target.value as EvidenceStatus);
                setSaveState('unsaved');
                setSaveFeedback(null);
              }}
              className="h-9 text-xs"
            >
              <option value="pending_verification">Pending Verification</option>
              <option value="verified">Verified (CA Confirmed)</option>
              <option value="rejected">Rejected</option>
              <option value="missing">Evidence Missing</option>
            </Select>
          </div>

          <div className="space-y-1 md:col-span-2">
            <label
              htmlFor={`ev-remarks-${ev.id}`}
              className="text-[11px] font-medium text-[#6E6E73]"
            >
              CA Verification Remarks (Local Draft — Click Save Remarks)
            </label>
            <Input
              id={`ev-remarks-${ev.id}`}
              value={draftRemarks}
              onChange={(e) => {
                setDraftRemarks(e.target.value);
                setSaveState('unsaved');
                setSaveFeedback(null);
              }}
              placeholder="Enter CA verification remarks..."
              className="h-9 text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11px] min-h-[16px]">
            {saveState === 'failed' && saveFeedback && (
              <span className="text-[#D70015] flex items-center gap-1 font-medium">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                {saveFeedback}
              </span>
            )}
            {saveState === 'saved' && saveFeedback && !hasUnsavedChanges && (
              <span className="text-[#1E7E34] flex items-center gap-1 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                {saveFeedback}
              </span>
            )}
            {hasUnsavedChanges && saveState !== 'failed' && (
              <span className="text-[#9A5B00]">
                You have unsaved edits. Save remarks or verification decision explicitly.
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={saveState === 'saving' || !remarksDirty}
              onClick={handleSaveRemarks}
              data-testid={`save-remarks-btn-${ev.id}`}
            >
              <Save className="w-3.5 h-3.5" />
              Save Remarks
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={saveState === 'saving' || !decisionDirty}
              onClick={handleSaveDecision}
              data-testid={`save-decision-btn-${ev.id}`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Save Verification Decision
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface FinancialEntryItem {
  annexureKey: EvidenceRecord['annexureKey'];
  rowId: string;
  label: string;
  amountINR: number;
  amountFC: number;
  rowMeta?: { accountType?: string; category?: string };
}

export const FinancialRecordsAndEvidenceView: React.FC = () => {
  const { accessMode } = useAuth();
  const { state } = useWizard();
  const {
    workspace,
    setIndexedDbConsent,
    updateEvidenceVerification,
    removeEvidence,
  } = useWorkspace();

  const cc = (state.currencyDetails.currencyCode || 'USD').toUpperCase();
  const sym = state.currencyDetails.currencySymbol || '$';

  const certEvidence = useMemo(
    () => workspace.evidence.filter((e) => e.certificateId === state.certificateId),
    [workspace.evidence, state.certificateId]
  );

  // Build unified list of all financial entries across Annexures I–V
  const allEntries = useMemo<FinancialEntryItem[]>(() => {
    const items: FinancialEntryItem[] = [];
    for (const r of state.annexures.immovableProperties) {
      items.push({
        annexureKey: 'immovableProperties',
        rowId: r.id,
        label: r.propertyType || r.address || 'Immovable Property',
        amountINR: r.amountINR,
        amountFC: state.rowConvertedFC[r.id] ?? r.amountFC,
      });
    }
    for (const r of state.annexures.bankBalances) {
      items.push({
        annexureKey: 'bankBalances',
        rowId: r.id,
        label: r.bankName || r.accountNumber || 'Bank Account',
        amountINR: r.amountINR,
        amountFC: state.rowConvertedFC[r.id] ?? r.amountFC,
        rowMeta: { accountType: r.accountType },
      });
    }
    for (const r of state.annexures.annualIncomes) {
      items.push({
        annexureKey: 'annualIncomes',
        rowId: r.id,
        label: r.earnedBy || r.description || r.category || 'Annual Income',
        amountINR: r.amountINR,
        amountFC: state.rowConvertedFC[r.id] ?? r.amountFC,
        rowMeta: { category: r.category },
      });
    }
    for (const r of state.annexures.educationLoans) {
      items.push({
        annexureKey: 'educationLoans',
        rowId: r.id,
        label: r.bankName || r.accountNumber || 'Education Loan',
        amountINR: r.amountINR,
        amountFC: state.rowConvertedFC[r.id] ?? r.amountFC,
      });
    }
    for (const r of state.annexures.familySavings) {
      items.push({
        annexureKey: 'familySavings',
        rowId: r.id,
        label: r.particulars || r.category || 'Family Savings',
        amountINR: r.amountINR,
        amountFC: state.rowConvertedFC[r.id] ?? r.amountFC,
        rowMeta: { category: r.category },
      });
    }
    return items;
  }, [state.annexures, state.rowConvertedFC]);

  const entryLabelByKey = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of allEntries) {
      map.set(`${item.annexureKey}:${item.rowId}`, item.label);
    }
    return map;
  }, [allEntries]);

  const statusCounts = useMemo(() => {
    const counts = {
      verified: 0,
      pending_verification: 0,
      rejected: 0,
      waived: 0,
      evidence_missing: 0,
    };
    for (const entry of allEntries) {
      const linked = getLinkedDocumentsForEntry(
        certEvidence,
        state.certificateId,
        entry.annexureKey,
        entry.rowId
      );
      const st = resolveEntryEvidenceStatus(linked, state.reviewDecision);
      if (st === 'verified') counts.verified += 1;
      else if (st === 'pending_verification' || st === 'uploaded')
        counts.pending_verification += 1;
      else if (st === 'rejected') counts.rejected += 1;
      else if (st === 'waived') counts.waived += 1;
      else counts.evidence_missing += 1;
    }
    return counts;
  }, [allEntries, certEvidence, state.certificateId, state.reviewDecision]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#1D1D1F]">
            Financial Records &amp; Evidence Management
          </h2>
          <p className="text-xs sm:text-sm text-[#6E6E73] mt-0.5">
            Every financial entry has its own evidence requirement, auto-bound upload action, and synchronized CA verification status.
          </p>
        </div>
        <Badge variant="blue">Certificate ID: {state.certificateId}</Badge>
      </div>

      {/* Document Storage Disclosure (Private S3 for Authenticated vs IndexedDB for Guest) */}
      {accessMode === 'authenticated' ? (
        <div className="p-4 rounded-[14px] border border-[#C6EBD0] bg-[#EAF7ED] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 text-xs">
            <div className="font-semibold text-[#1E7E34]">
              Amazon S3 Private Encrypted Document Storage Active
            </div>
            <p className="text-[#1E7E34]/90">
              Files upload directly to your private encrypted S3 bucket via short-lived presigned URLs. Newly uploaded files remain Pending Verification until verified by an authorized CA.
            </p>
          </div>
          <Badge variant="emerald">Private S3 Storage</Badge>
        </div>
      ) : (
        <div className="p-4 rounded-[14px] border border-[#E5E5EA] bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 text-xs">
            <div className="font-semibold text-[#1D1D1F]">
              Local Binary Document Storage (IndexedDB) — Guest Explicit Consent
            </div>
            <p className="text-[#6E6E73]">
              In Guest mode, browser IndexedDB stores attachments locally (PDF/images up to 10 MB) without cloud upload.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant={workspace.indexedDbConsentGranted ? 'outline' : 'default'}
            onClick={() => setIndexedDbConsent(!workspace.indexedDbConsentGranted)}
          >
            {workspace.indexedDbConsentGranted
              ? 'IndexedDB Enabled (Click to Disable)'
              : 'Grant Consent for Local File Blobs'}
          </Button>
        </div>
      )}

      {/* Synchronized Summary Ribbon */}
      <div className="p-4 rounded-[14px] bg-[#F5F5F7] border border-[#E5E5EA] flex flex-wrap items-center justify-between gap-3 text-xs tabular-nums">
        <div>
          <span className="text-[#6E6E73]">Confirmed Net Worth: </span>
          <strong className="text-[#1D1D1F]">
            ₹ {formatINR(state.summary.totalAssetsINR)} ({sym}
            {formatFC(state.summary.totalAssetsFC)} {cc})
          </strong>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="emerald">Verified: {statusCounts.verified}</Badge>
          <Badge variant="amber">
            Pending Verification: {statusCounts.pending_verification}
          </Badge>
          {statusCounts.rejected > 0 && (
            <Badge variant="destructive">Rejected: {statusCounts.rejected}</Badge>
          )}
          {statusCounts.waived > 0 && (
            <Badge variant="secondary">Waived: {statusCounts.waived}</Badge>
          )}
          <Badge variant={statusCounts.evidence_missing > 0 ? 'destructive' : 'emerald'}>
            Evidence Missing: {statusCounts.evidence_missing}
          </Badge>
        </div>
      </div>

      {/* Section 1: Entry-Linked Financial Records */}
      <Card>
        <CardHeader>
          <CardTitle>
            Financial Entries &amp; Supporting Evidence ({allEntries.length})
          </CardTitle>
          <CardDescription>
            Upload supporting documents directly against each financial entry. Uploads automatically bind the certificate, client, annexure, row ID, and recommended category.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {allEntries.length === 0 ? (
            <div className="py-8 text-center text-sm text-[#6E6E73] border border-dashed border-[#E5E5EA] rounded-[14px]">
              No financial entries found in Annexures I–V yet. Add entries in the Certificate Wizard first.
            </div>
          ) : (
            <div className="space-y-3">
              {allEntries.map((entry) => (
                <div
                  key={`${entry.annexureKey}-${entry.rowId}`}
                  className="p-4 rounded-[14px] border border-[#E5E5EA] bg-white space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="text-[11px] font-medium text-[#6E6E73]">
                        {ANNEXURE_DISPLAY_NAMES[entry.annexureKey]}
                      </div>
                      <div className="text-sm font-semibold text-[#1D1D1F]">
                        {entry.label}
                      </div>
                    </div>
                    <div className="text-right font-mono text-xs">
                      <div className="font-semibold text-[#1D1D1F]">
                        ₹ {formatINR(entry.amountINR)}
                      </div>
                      <div className="text-[#6E6E73]">
                        {sym} {formatFC(entry.amountFC)} {cc}
                      </div>
                    </div>
                  </div>

                  <EntryEvidenceSection
                    certificateId={state.certificateId}
                    clientId={state.clientId}
                    annexureKey={entry.annexureKey}
                    rowId={entry.rowId}
                    rowLabel={entry.label}
                    rowMeta={entry.rowMeta}
                    reviewDecision={state.reviewDecision}
                  />
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Section 2: Central Canonical Evidence Register */}
      <Card>
        <CardHeader>
          <CardTitle>Central Evidence Register ({certEvidence.length})</CardTitle>
          <CardDescription>
            Canonical list of all supporting documents attached to this certificate. Review uploaded documents, save CA remarks, and record explicit CA verification decisions.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {certEvidence.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#6E6E73] border border-dashed border-[#E5E5EA] rounded-[14px] bg-[#F5F5F7]/40">
              No supporting documents attached yet. Use the &quot;Upload Evidence&quot; button under any financial entry above or in Annexures I–V.
            </div>
          ) : (
            certEvidence.map((ev) => (
              <EvidenceRegisterRow
                key={ev.id}
                ev={ev}
                entryLabel={
                  entryLabelByKey.get(`${ev.annexureKey}:${ev.annexureRowId}`) ||
                  ev.annexureRowId
                }
                onSaveVerification={updateEvidenceVerification}
                onDelete={removeEvidence}
              />
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
};
