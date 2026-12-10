import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileText,
  Paperclip,
  Upload,
  X,
} from 'lucide-react';
import type {
  CAReviewDecision,
  EvidenceCategory,
  EvidenceRecord,
} from '../../domain/types.ts';
import {
  ENTRY_EVIDENCE_STATUS_LABELS,
  findDuplicateEvidenceForEntry,
  getEvidenceCategoryLabel,
  getLinkedDocumentsForEntry,
  resolveEntryEvidenceRequirement,
  resolveEntryEvidenceStatus,
  type EntryEvidenceStatus,
} from '../../domain/rules/evidence-requirements.ts';
import { useWorkspace } from '../../state/workspace-context.tsx';
import { useAuth } from '../../state/auth-context.tsx';
import { workspaceApi } from '../../infrastructure/api/client.ts';
import { loadEvidenceBlob } from '../../infrastructure/storage/indexeddb-evidence.ts';
import { Badge } from '../../components/ui/badge.tsx';
import { Button } from '../../components/ui/button.tsx';
import { Input } from '../../components/ui/input.tsx';
import { Select } from '../../components/ui/select.tsx';

export const ANNEXURE_DISPLAY_NAMES: Record<EvidenceRecord['annexureKey'], string> = {
  immovableProperties: 'Annexure I — Immovable Property',
  bankBalances: 'Annexure II — Bank Balances',
  annualIncomes: 'Annexure III — Annual Income',
  educationLoans: 'Annexure IV — Education Loan',
  familySavings: 'Annexure V — Family Savings & Investments',
};

export function getEntryStatusBadgeVariant(
  status: EntryEvidenceStatus
): 'emerald' | 'amber' | 'blue' | 'destructive' | 'secondary' {
  switch (status) {
    case 'verified':
      return 'emerald';
    case 'pending_verification':
      return 'amber';
    case 'uploaded':
      return 'blue';
    case 'rejected':
    case 'evidence_missing':
      return 'destructive';
    case 'waived':
      return 'secondary';
  }
}

export function getDocumentStatusLabel(status: EvidenceRecord['verificationStatus']): string {
  switch (status) {
    case 'verified':
      return 'Verified';
    case 'pending_verification':
      return 'Pending Verification';
    case 'rejected':
      return 'Rejected';
    case 'missing':
      return 'Evidence Missing';
  }
}

export async function openEvidenceDocument(
  ev: EvidenceRecord,
  onError?: (msg: string) => void
): Promise<void> {
  if (ev.storageBackend === 's3') {
    try {
      const res = await workspaceApi.presignDocumentDownload(ev.id);
      window.open(res.downloadUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      onError?.(
        err instanceof Error ? err.message : 'Unable to generate secure S3 download URL.'
      );
    }
    return;
  }

  const blobRec = await loadEvidenceBlob(ev.id);
  if (!blobRec) {
    onError?.(
      'This evidence record was saved as metadata without a local binary file blob.'
    );
    return;
  }
  const url = URL.createObjectURL(blobRec.blob);
  window.open(url, '_blank', 'noopener,noreferrer');
  window.setTimeout(() => URL.revokeObjectURL(url), 15_000);
}

export interface EntryEvidenceSectionProps {
  certificateId: string;
  clientId?: string;
  annexureKey: EvidenceRecord['annexureKey'];
  rowId: string;
  rowLabel: string;
  rowMeta?: { accountType?: string; category?: string };
  reviewDecision?: CAReviewDecision;
  compact?: boolean;
  onNavigateToRegister?: () => void;
}

export const EntryEvidenceSection: React.FC<EntryEvidenceSectionProps> = ({
  certificateId,
  clientId,
  annexureKey,
  rowId,
  rowLabel,
  rowMeta,
  reviewDecision,
  compact = false,
  onNavigateToRegister,
}) => {
  const { accessMode } = useAuth();
  const { workspace, attachEvidence, setActiveSection } = useWorkspace();

  const requirement = useMemo(
    () => resolveEntryEvidenceRequirement(annexureKey, rowMeta),
    [annexureKey, rowMeta]
  );

  const linkedDocs = useMemo(
    () =>
      getLinkedDocumentsForEntry(
        workspace.evidence,
        certificateId,
        annexureKey,
        rowId
      ),
    [workspace.evidence, certificateId, annexureKey, rowId]
  );

  const entryStatus = useMemo(
    () => resolveEntryEvidenceStatus(linkedDocs, reviewDecision),
    [linkedDocs, reviewDecision]
  );

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [docCategory, setDocCategory] = useState<EvidenceCategory>(
    requirement.defaultCategory
  );
  const [manualDocName, setManualDocName] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | undefined>(undefined);
  const [isUploading, setIsUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [duplicateDoc, setDuplicateDoc] = useState<EvidenceRecord | null>(null);
  const [inlineNotice, setInlineNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const openModal = () => {
    setDocCategory(requirement.defaultCategory);
    setManualDocName('');
    setSelectedFile(undefined);
    setErrorMsg(null);
    setDuplicateDoc(null);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    if (isUploading) return;
    setIsModalOpen(false);
    setErrorMsg(null);
    setDuplicateDoc(null);
    setSelectedFile(undefined);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setSelectedFile(file);
    setErrorMsg(null);
    setDuplicateDoc(null);
    if (file) {
      const existing = findDuplicateEvidenceForEntry(
        linkedDocs,
        file.name,
        file.size
      );
      if (existing) {
        setDuplicateDoc(existing);
      }
    }
  };

  const handleSubmitUpload = async (e?: React.MouseEvent | React.FormEvent) => {
    e?.preventDefault();
    e?.stopPropagation();
    if (isUploading) return;
    setErrorMsg(null);

    if (accessMode === 'authenticated' && !selectedFile) {
      setErrorMsg('Please select a supporting document file (PDF, image, CSV, or TXT ≤ 10 MB) to upload.');
      return;
    }

    if (!selectedFile && !manualDocName.trim()) {
      setErrorMsg('Select a file or enter a document reference title.');
      return;
    }

    const candidateName = selectedFile ? selectedFile.name : manualDocName.trim();
    const candidateSize = selectedFile ? selectedFile.size : 0;
    const existing = findDuplicateEvidenceForEntry(
      linkedDocs,
      candidateName,
      candidateSize
    );
    if (existing) {
      setDuplicateDoc(existing);
      return;
    }

    setIsUploading(true);
    try {
      const res = await attachEvidence({
        certificateId,
        annexureKey,
        annexureRowId: rowId,
        documentCategory: docCategory,
        file: selectedFile,
        documentName: manualDocName.trim() || selectedFile?.name,
      });

      if (!res.success) {
        if (res.duplicateDetected) {
          const matched =
            linkedDocs.find((d) => d.id === res.existingDocumentId) ||
            linkedDocs[0] ||
            null;
          setDuplicateDoc(matched);
          setErrorMsg(
            res.error || 'This document is already attached to this financial entry.'
          );
          return;
        }
        setErrorMsg(res.error || 'Failed to upload supporting document.');
        return;
      }

      setIsModalOpen(false);
      setSelectedFile(undefined);
      setManualDocName('');
      setDuplicateDoc(null);
      setInlineNotice(
        `Attached "${candidateName}" — status is Pending Verification until reviewed by a CA.`
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleViewExistingDuplicate = async () => {
    if (!duplicateDoc) return;
    if (duplicateDoc.storageBackend === 's3' || duplicateDoc.hasBinaryBlob) {
      await openEvidenceDocument(duplicateDoc, (msg) => setErrorMsg(msg));
    } else {
      closeModal();
      if (onNavigateToRegister) {
        onNavigateToRegister();
      } else {
        setActiveSection('financial_records');
      }
    }
  };

  const displayRowTitle = rowLabel.trim() || 'Untitled Financial Entry';

  return (
    <div
      data-testid={`entry-evidence-${annexureKey}-${rowId}`}
      className={
        compact
          ? 'mt-2 rounded-[10px] border border-[#E5E5EA] bg-[#FBFBFD] px-3 py-2.5 text-xs space-y-2'
          : 'rounded-[12px] border border-[#E5E5EA] bg-[#FBFBFD] p-3.5 text-xs space-y-2.5'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <Paperclip className="w-3.5 h-3.5 text-[#6E6E73] shrink-0" />
          <span className="font-medium text-[#1D1D1F]">Required Evidence:</span>
          <span className="text-[#6E6E73]">{requirement.requiredEvidenceLabel}</span>
          <Badge variant={getEntryStatusBadgeVariant(entryStatus)}>
            {ENTRY_EVIDENCE_STATUS_LABELS[entryStatus]}
          </Badge>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={openModal}
            className="h-7 px-2.5 text-[11px]"
            data-testid={`upload-evidence-btn-${rowId}`}
          >
            <Upload className="w-3 h-3" />
            Upload Evidence
          </Button>
        </div>
      </div>

      {inlineNotice && (
        <div className="flex items-center justify-between gap-2 rounded-[8px] border border-[#F2DCB1] bg-[#FFF6E5] px-2.5 py-1.5 text-[11px] text-[#9A5B00]">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            {inlineNotice}
          </span>
          <button
            type="button"
            onClick={() => setInlineNotice(null)}
            className="text-[#9A5B00] hover:underline font-medium"
          >
            Dismiss
          </button>
        </div>
      )}

      {linkedDocs.length > 0 ? (
        <div className="flex flex-wrap gap-2 pt-0.5">
          {linkedDocs.map((doc) => (
            <div
              key={doc.id}
              className="inline-flex items-center gap-2 rounded-[8px] border border-[#E5E5EA] bg-white px-2.5 py-1 text-[11px]"
            >
              <FileText className="w-3 h-3 text-[#0071E3] shrink-0" />
              <span className="font-medium text-[#1D1D1F] max-w-[200px] truncate" title={doc.documentName}>
                {doc.documentName}
              </span>
              <span className="text-[#6E6E73] hidden sm:inline">
                ({getEvidenceCategoryLabel(doc.documentCategory)})
              </span>
              <Badge
                variant={
                  doc.verificationStatus === 'verified'
                    ? 'emerald'
                    : doc.verificationStatus === 'rejected'
                      ? 'destructive'
                      : 'amber'
                }
                className="text-[10px] px-1.5 py-0"
              >
                {getDocumentStatusLabel(doc.verificationStatus)}
              </Badge>
              {(doc.storageBackend === 's3' || doc.hasBinaryBlob) && (
                <button
                  type="button"
                  onClick={() => openEvidenceDocument(doc, (msg) => setInlineNotice(msg))}
                  className="inline-flex items-center gap-1 text-[#0071E3] hover:underline font-medium"
                  title="View uploaded document"
                >
                  <Eye className="w-3 h-3" />
                  View
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="text-[11px] text-[#6E6E73] flex items-center gap-1.5">
          <AlertTriangle className="w-3 h-3 text-[#B91C1C] shrink-0" />
          <span>
            {entryStatus === 'waived'
              ? 'No document uploaded — covered by an authorized CA waiver (not verified).'
              : 'No supporting document linked to this financial entry yet.'}
          </span>
        </div>
      )}

      {/* Entry-Bound Upload Modal */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Upload Supporting Evidence for ${displayRowTitle}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-lg rounded-[18px] border border-[#E5E5EA] bg-white shadow-xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#E5E5EA] px-5 py-4">
              <div>
                <h3 className="text-base font-semibold text-[#1D1D1F]">
                  Upload Supporting Evidence
                </h3>
                <p className="text-xs text-[#6E6E73] mt-0.5">
                  Automatically linked to this financial entry. Newly uploaded files remain Pending Verification until reviewed by a CA.
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                disabled={isUploading}
                className="rounded-full p-1.5 text-[#6E6E73] hover:bg-[#F5F5F7] hover:text-[#1D1D1F]"
                aria-label="Close upload modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Auto-bound read-only context */}
              <div className="rounded-[12px] border border-[#E5E5EA] bg-[#F5F5F7] p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                <div>
                  <span className="text-[#6E6E73] block">Certificate ID</span>
                  <span className="font-mono font-semibold text-[#1D1D1F]">{certificateId}</span>
                </div>
                <div>
                  <span className="text-[#6E6E73] block">Client ID</span>
                  <span className="font-mono font-semibold text-[#1D1D1F]">
                    {clientId || 'Current Draft Client'}
                  </span>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-[#6E6E73] block">Annexure Section</span>
                  <span className="font-semibold text-[#1D1D1F]">
                    {ANNEXURE_DISPLAY_NAMES[annexureKey]}
                  </span>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-[#6E6E73] block">Linked Financial Entry</span>
                  <span className="font-semibold text-[#1D1D1F]">
                    {displayRowTitle}{' '}
                    <span className="font-mono text-[#6E6E73] font-normal">({rowId})</span>
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={`modal-cat-${rowId}`}
                  className="text-xs font-medium text-[#1D1D1F]"
                >
                  Document Category
                </label>
                <Select
                  id={`modal-cat-${rowId}`}
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value as EvidenceCategory)}
                >
                  {requirement.recommendedCategories.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={`modal-name-${rowId}`}
                  className="text-xs font-medium text-[#1D1D1F]"
                >
                  Document Reference / Title (Optional if file selected)
                </label>
                <Input
                  id={`modal-name-${rowId}`}
                  value={manualDocName}
                  onChange={(e) => setManualDocName(e.target.value)}
                  placeholder={`e.g. ${requirement.recommendedCategories[0]?.label || 'Supporting Document'}`}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={`modal-file-${rowId}`}
                  className="text-xs font-medium text-[#1D1D1F]"
                >
                  Supporting File (PDF, PNG, JPG, WEBP, CSV, TXT ≤ 10 MB)
                </label>
                <input
                  ref={fileInputRef}
                  id={`modal-file-${rowId}`}
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.csv,.txt"
                  onChange={handleFileChange}
                  className="block w-full text-xs text-[#6E6E73] file:mr-3 file:py-2 file:px-3 file:rounded-[10px] file:border file:border-[#E5E5EA] file:bg-[#F5F5F7] file:text-xs file:font-medium file:text-[#1D1D1F] hover:file:bg-[#E8E8ED] cursor-pointer"
                />
              </div>

              {duplicateDoc && (
                <div
                  role="alert"
                  className="rounded-[12px] border border-[#F2DCB1] bg-[#FFF6E5] p-3.5 text-xs text-[#9A5B00] space-y-2.5"
                >
                  <div className="font-semibold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    Duplicate Document Already Linked to This Entry
                  </div>
                  <p>
                    <strong>{duplicateDoc.documentName}</strong> is already attached to{' '}
                    <strong>{displayRowTitle}</strong> ({getDocumentStatusLabel(duplicateDoc.verificationStatus)}). Duplicate uploads are blocked to preserve a single canonical evidence record.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleViewExistingDuplicate}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      View Existing Document
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={closeModal}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              )}

              {errorMsg && !duplicateDoc && (
                <div
                  role="alert"
                  className="rounded-[12px] border border-[#F7C6CC] bg-[#FFECEF] p-3 text-xs text-[#D70015]"
                >
                  {errorMsg}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E5E5EA]">
                <Button
                  type="button"
                  variant="outline"
                  onClick={closeModal}
                  disabled={isUploading}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={handleSubmitUpload}
                  disabled={isUploading || Boolean(duplicateDoc)}
                >
                  <Upload className="w-4 h-4" />
                  {isUploading ? 'Uploading...' : 'Upload & Link Evidence'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
