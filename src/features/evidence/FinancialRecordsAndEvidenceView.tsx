import React, { useState } from 'react';
import { FileCheck2, Paperclip, Trash2, Upload } from 'lucide-react';
import { useWizard } from '../../state/wizard-context.tsx';
import { useWorkspace } from '../../state/workspace-context.tsx';
import type { EvidenceCategory, EvidenceRecord, EvidenceStatus } from '../../domain/types.ts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card.tsx';
import { Button } from '../../components/ui/button.tsx';
import { Badge } from '../../components/ui/badge.tsx';
import { Select } from '../../components/ui/select.tsx';
import { Input } from '../../components/ui/input.tsx';
import { formatFC, formatINR } from '../../domain/rules/certificate-rules.ts';
import { loadEvidenceBlob } from '../../infrastructure/storage/indexeddb-evidence.ts';
import { workspaceApi } from '../../infrastructure/api/client.ts';
import { useAuth } from '../../state/auth-context.tsx';

const ANNEXURE_CATEGORY_MAP: Record<
  EvidenceRecord['annexureKey'],
  Array<{ value: EvidenceCategory; label: string }>
> = {
  immovableProperties: [
    { value: 'property_document', label: 'Property Title Deed / Sale Deed' },
    { value: 'valuation_report', label: 'Registered Valuer Report' },
  ],
  bankBalances: [
    { value: 'bank_statement', label: 'Bank Statement' },
    { value: 'balance_certificate', label: 'Bank Balance Certificate' },
  ],
  annualIncomes: [
    { value: 'itr', label: 'Income Tax Return (ITR)' },
    { value: 'salary_certificate', label: 'Salary Certificate / Form 16' },
    { value: 'income_statement', label: 'CA Income Statement' },
  ],
  educationLoans: [
    { value: 'loan_sanction_letter', label: 'Education Loan Sanction Letter' },
    { value: 'loan_statement', label: 'Loan Account Statement' },
  ],
  familySavings: [
    { value: 'fd_statement', label: 'FD / PF / LIC Statement' },
    { value: 'investment_statement', label: 'Demat / Mutual Fund / Gold Valuation' },
  ],
};

export const FinancialRecordsAndEvidenceView: React.FC = () => {
  const { accessMode } = useAuth();
  const { state } = useWizard();
  const {
    workspace,
    setIndexedDbConsent,
    attachEvidence,
    updateEvidenceVerification,
    removeEvidence,
  } = useWorkspace();

  const [selectedAnnexure, setSelectedAnnexure] =
    useState<EvidenceRecord['annexureKey']>('immovableProperties');
  const [selectedRowId, setSelectedRowId] = useState<string>('');
  const [docCategory, setDocCategory] = useState<EvidenceCategory>('property_document');
  const [manualDocName, setManualDocName] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | undefined>(undefined);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isAttaching, setIsAttaching] = useState(false);

  const cc = (state.currencyDetails.currencyCode || 'USD').toUpperCase();
  const sym = state.currencyDetails.currencySymbol || '$';

  const activeRows = state.annexures[selectedAnnexure].map((r) => {
    const rec = r as unknown as Record<string, unknown>;
    const label = String(
      rec.propertyType ||
        rec.bankName ||
        rec.earnedBy ||
        rec.particulars ||
        rec.category ||
        r.id
    );
    return {
      id: r.id,
      label,
      amountINR: r.amountINR,
      amountFC: state.rowConvertedFC[r.id] ?? r.amountFC,
    };
  });

  const certEvidence = workspace.evidence.filter(
    (e) => e.certificateId === state.certificateId
  );

  const handleAttach = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAttaching) return;
    setUploadError(null);
    const targetRowId = selectedRowId || activeRows[0]?.id;
    if (!targetRowId) {
      setUploadError('Please add at least one financial row in this annexure first.');
      return;
    }

    setIsAttaching(true);
    try {
      const res = await attachEvidence({
        certificateId: state.certificateId,
        annexureKey: selectedAnnexure,
        annexureRowId: targetRowId,
        documentCategory: docCategory,
        file: selectedFile,
        documentName: manualDocName || selectedFile?.name,
      });

      if (!res.success) {
        setUploadError(res.error || 'Failed to attach supporting document.');
        return;
      }
      setManualDocName('');
      setSelectedFile(undefined);
    } finally {
      setIsAttaching(false);
    }
  };

  const handleDownloadAttachment = async (ev: EvidenceRecord) => {
    if (ev.storageBackend === 's3') {
      try {
        const res = await workspaceApi.presignDocumentDownload(ev.id);
        window.open(res.downloadUrl, '_blank', 'noopener,noreferrer');
      } catch (err) {
        setUploadError(
          err instanceof Error ? err.message : 'Unable to generate presigned S3 download URL.'
        );
      }
      return;
    }
    const blobRec = await loadEvidenceBlob(ev.id);
    if (!blobRec) return;
    const url = URL.createObjectURL(blobRec.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = blobRec.fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#1D1D1F]">
            Financial Records &amp; Evidence Management
          </h2>
          <p className="text-xs sm:text-sm text-[#6E6E73] mt-0.5">
            Attach and verify supporting property, bank, ITR, loan, and investment documents.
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
              Files attached while signed in upload directly to your private encrypted S3 bucket via short-lived server presigned URLs and bind ownership strictly to your authenticated Supabase account.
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
            onClick={() =>
              setIndexedDbConsent(!workspace.indexedDbConsentGranted)
            }
          >
            {workspace.indexedDbConsentGranted
              ? 'IndexedDB Enabled (Click to Disable)'
              : 'Grant Consent for Local File Blobs'}
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Attach Evidence Form */}
        <Card>
          <CardHeader>
            <CardTitle>Attach Supporting Evidence</CardTitle>
            <CardDescription>
              Link a document record to an annexure entry.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAttach} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#1D1D1F]" htmlFor="evAnn">
                  Annexure Section
                </label>
                <Select
                  id="evAnn"
                  value={selectedAnnexure}
                  onChange={(e) => {
                    const key = e.target.value as EvidenceRecord['annexureKey'];
                    setSelectedAnnexure(key);
                    setSelectedRowId('');
                    setDocCategory(ANNEXURE_CATEGORY_MAP[key][0].value);
                  }}
                >
                  <option value="immovableProperties">Annexure I — Immovable Property</option>
                  <option value="bankBalances">Annexure II — Bank Balances</option>
                  <option value="annualIncomes">Annexure III — Annual Income</option>
                  <option value="educationLoans">Annexure IV — Education Loan</option>
                  <option value="familySavings">Annexure V — Family Savings</option>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#1D1D1F]" htmlFor="evRow">
                  Financial Entry
                </label>
                <Select
                  id="evRow"
                  value={selectedRowId || activeRows[0]?.id || ''}
                  onChange={(e) => setSelectedRowId(e.target.value)}
                >
                  {activeRows.length === 0 ? (
                    <option value="">No rows in this annexure</option>
                  ) : (
                    activeRows.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label} (₹ {formatINR(r.amountINR)})
                      </option>
                    ))
                  )}
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#1D1D1F]" htmlFor="evCat">
                  Document Category
                </label>
                <Select
                  id="evCat"
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value as EvidenceCategory)}
                >
                  {ANNEXURE_CATEGORY_MAP[selectedAnnexure].map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#1D1D1F]" htmlFor="evName">
                  Document Reference / Title
                </label>
                <Input
                  id="evName"
                  value={manualDocName}
                  onChange={(e) => setManualDocName(e.target.value)}
                  placeholder="e.g. SBI Balance Certificate Oct 2026"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#1D1D1F]" htmlFor="evFile">
                  Local File (PDF, PNG, JPG, CSV, TXT ≤ 10 MB)
                </label>
                <input
                  id="evFile"
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.csv,.txt"
                  onChange={(e) => setSelectedFile(e.target.files?.[0])}
                  className="block w-full text-xs text-[#6E6E73] file:mr-3 file:py-2 file:px-3 file:rounded-[10px] file:border file:border-[#E5E5EA] file:bg-[#F5F5F7] file:text-xs file:font-medium file:text-[#1D1D1F] hover:file:bg-[#E8E8ED] cursor-pointer"
                />
              </div>

              {uploadError && (
                <div className="p-3 rounded-[12px] bg-[#FFECEF] border border-[#F7C6CC] text-xs text-[#D70015]">
                  {uploadError}
                </div>
              )}

              <Button type="submit" className="w-full" disabled={isAttaching}>
                <Upload className="w-4 h-4" />
                {isAttaching ? 'Attaching Evidence...' : 'Attach Evidence Record'}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Records & Verification Table */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>
              Evidence Register ({certEvidence.length})
            </CardTitle>
            <CardDescription>
              Verify or reject attached supporting documents and record CA remarks.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Active Annexure Financial Snapshot */}
            <div className="p-3.5 rounded-[12px] bg-[#F5F5F7] border border-[#E5E5EA] text-xs flex flex-wrap justify-between gap-2 tabular-nums">
              <span>
                <strong>Confirmed Net Worth:</strong> ₹ {formatINR(state.summary.totalAssetsINR)} ({sym}
                {formatFC(state.summary.totalAssetsFC)} {cc})
              </span>
              <span>
                <strong>Missing Evidence Warnings:</strong>{' '}
                {state.warnings.filter((w) => w.category === 'missing_evidence').length}
              </span>
            </div>

            {certEvidence.length === 0 ? (
              <div className="py-10 text-center text-sm text-[#6E6E73] border border-dashed border-[#E5E5EA] rounded-[14px] bg-[#F5F5F7]/40">
                No evidence records attached to this certificate yet.
              </div>
            ) : (
              <div className="space-y-3">
                {certEvidence.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-4 rounded-[14px] border border-[#E5E5EA] bg-white space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Paperclip className="w-4 h-4 text-[#6E6E73]" />
                          <span className="font-semibold text-sm text-[#1D1D1F]">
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
                            {ev.verificationStatus.replace('_', ' ').toUpperCase()}
                          </Badge>
                        </div>
                        <div className="text-xs text-[#6E6E73]">
                          {ev.annexureKey} • {ev.documentCategory.replace(/_/g, ' ')} • Uploaded {ev.uploadDate}
                          {ev.storageBackend === 's3'
                            ? ' • Encrypted private Amazon S3 object'
                            : ev.hasBinaryBlob
                              ? ' • Local file stored in IndexedDB'
                              : ' • Metadata record only'}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {ev.hasBinaryBlob && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleDownloadAttachment(ev)}
                          >
                            <FileCheck2 className="w-3.5 h-3.5" />
                            View File
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="icon"
                          variant="destructive"
                          onClick={() => removeEvidence(ev.id)}
                          title="Delete Evidence"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#E5E5EA]/70">
                      <Select
                        value={ev.verificationStatus}
                        onChange={(e) =>
                          updateEvidenceVerification(
                            ev.id,
                            e.target.value as EvidenceStatus,
                            ev.caRemarks
                          )
                        }
                        className="h-9 text-xs"
                      >
                        <option value="pending_verification">Pending Verification</option>
                        <option value="verified">Verified</option>
                        <option value="rejected">Rejected</option>
                        <option value="missing">Missing</option>
                      </Select>
                      <Input
                        value={ev.caRemarks}
                        onChange={(e) =>
                          updateEvidenceVerification(
                            ev.id,
                            ev.verificationStatus,
                            e.target.value
                          )
                        }
                        placeholder="CA verification remarks..."
                        className="h-9 text-xs sm:col-span-2"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
