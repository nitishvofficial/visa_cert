import React, { useState } from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  Edit3,
  FileText,
  History,
  Printer,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useWizard } from '../../../state/wizard-context.tsx';
import { useWorkspace } from '../../../state/workspace-context.tsx';
import { Button } from '../../../components/ui/button.tsx';
import { Badge } from '../../../components/ui/badge.tsx';
import { Input } from '../../../components/ui/input.tsx';
import {
  CERTIFICATE_STATUS_LABELS,
  evaluateFinalExportEligibility,
  formatFC,
  formatINR,
} from '../../../domain/rules/certificate-rules.ts';
import { validateIcaiUdin } from '../../../domain/validation/schemas.ts';
import {
  buildCertificateContent,
  buildPlainTextCertificate,
  type CertificateRenderContext,
} from '../../../domain/templates/certificate-builders.ts';
import { downloadCertificatePdf } from '../../../infrastructure/pdf/pdf-renderers.ts';
import { PrintableCertificateSheet } from '../components/PrintableCertificateSheet.tsx';
import { CorrectionWorkspace } from '../components/CorrectionWorkspace.tsx';
import { VersionHistoryPanel } from '../components/VersionHistoryPanel.tsx';

export const PreviewStep: React.FC = () => {
  const {
    state,
    updateCADetails,
    updateCustomNotes,
    markAsGenerated,
    requestCorrection,
    setCorrectionModeOpen,
  } = useWizard();
  const {
    workspace,
    saveActiveCertificateToWorkspace,
    finalizeActiveCertificate,
    setActiveSection,
    recordAuditEvent,
  } = useWorkspace();

  const [copiedNotice, setCopiedNotice] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [pdfDownloading, setPdfDownloading] = useState<'draft' | 'final' | 'regenerate' | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [finalNotice, setFinalNotice] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [notesEditorOpen, setNotesEditorOpen] = useState(false);
  const [notesDraft, setNotesDraft] = useState('');

  const currencyCode = (state.currencyDetails.currencyCode || 'USD').toUpperCase();
  const currencySymbol = state.currencyDetails.currencySymbol || '$';

  const openIssuesCount = state.correctionIssues.filter(
    (i) => i.status === 'open' || i.status === 'in_progress'
  ).length;

  const udinValidation = validateIcaiUdin(
    state.caDetails.udin,
    state.caDetails.membershipNumber
  );
  const uploadedDocumentsCount = workspace.evidence.filter(
    (e) => e.certificateId === state.certificateId
  ).length;
  const finalEligibility = evaluateFinalExportEligibility({
    certificateType: state.certificateType,
    caDetails: state.caDetails,
    currencyDetails: state.currencyDetails,
    studentClientDetails: state.studentClientDetails,
    touristClientDetails: state.touristClientDetails,
    totalAssetsINR: state.summary.totalAssetsINR,
    warnings: state.warnings,
    review: state.reviewDecision,
    roundingDiscrepancy: state.summary.roundingDiscrepancy,
    openCorrectionIssuesCount: openIssuesCount,
    uploadedDocumentsCount,
  });

  const renderContext: CertificateRenderContext = {
    certificateId: state.certificateId,
    version: `v${state.currentVersionNo}`,
    certificateType: state.certificateType,
    lifecycleStatus: state.lifecycleStatus,
    exportMode: state.isFinalized ? 'final' : 'draft',
    isFinalized: state.isFinalized,
    finalizedAt: state.finalizedAt,
    isDemoProfile: state.isDemoProfile,
    caDetails: state.caDetails,
    currencyDetails: state.currencyDetails,
    exchangeRateMeta: state.exchangeRateMeta,
    studentClientDetails: state.studentClientDetails,
    touristClientDetails: state.touristClientDetails,
    annexures: state.annexures,
    summary: state.summary,
    rowConvertedFC: state.rowConvertedFC,
    totalAssetsWords: state.totalAssetsWords,
    annualIncomeWords: state.annualIncomeWords,
    reviewDecision: state.reviewDecision,
    customNotes: state.customNotes,
  };

  const handleOpenNotesEditor = () => {
    const built = buildCertificateContent(renderContext);
    setNotesDraft((state.customNotes && state.customNotes.length > 0 ? state.customNotes : built.notes).join('\n'));
    setNotesEditorOpen((v) => !v);
  };

  const handleSaveCustomNotes = () => {
    const lines = notesDraft
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    updateCustomNotes(lines.length > 0 ? lines : undefined);
    setNotesEditorOpen(false);
    setFinalNotice('Certificate notes updated. Prior CA approval invalidated if previously approved.');
  };

  const handleCopyLegalText = () => {
    const text = buildPlainTextCertificate(renderContext);
    navigator.clipboard.writeText(text).then(() => {
      setCopiedNotice(true);
      setTimeout(() => setCopiedNotice(false), 2500);
    });
  };

  const handleSaveSnapshot = () => {
    saveActiveCertificateToWorkspace();
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleDownloadDraftPdf = async () => {
    setPdfError(null);
    setFinalNotice(null);
    setPdfDownloading('draft');
    try {
      markAsGenerated('draft');
      await downloadCertificatePdf({
        ...renderContext,
        lifecycleStatus:
          state.lifecycleStatus === 'approved' || state.lifecycleStatus === 'exported'
            ? state.lifecycleStatus
            : 'generated',
        exportMode: 'draft',
        isFinalized: false,
      });
      saveActiveCertificateToWorkspace();
      recordAuditEvent({
        actor: state.caDetails.caName || 'Practitioner',
        action: 'EXPORT_DRAFT_PDF',
        entityType: 'certificate',
        entityId: state.certificateId,
        summary: `Generated DRAFT ${state.certificateType} PDF v${state.currentVersionNo} (${currencySymbol}${formatFC(state.summary.totalAssetsFC)} ${currencyCode})`,
      });
    } catch (err) {
      setPdfError(
        err instanceof Error ? err.message : 'Draft PDF generation failed.'
      );
    } finally {
      setPdfDownloading(null);
    }
  };

  const handleRegeneratePdf = async () => {
    setPdfError(null);
    setFinalNotice(null);
    if (state.blockingErrorCount > 0 || state.summary.totalAssetsINR <= 0) {
      setPdfError('Resolve blocking calculation/validation issues before regenerating the PDF.');
      return;
    }
    if (openIssuesCount > 0) {
      setPdfError(`${openIssuesCount} open correction issue(s) remain. Resolve them in Correction Mode or export a draft.`);
      return;
    }

    setPdfDownloading('regenerate');
    try {
      const canExportFinal =
        finalEligibility.allowed &&
        state.reviewDecision.status === 'approved' &&
        Boolean(udinValidation.normalized);
      if (canExportFinal && udinValidation.normalized) {
        const res = await finalizeActiveCertificate(udinValidation.normalized);
        markAsGenerated('final', res.udin, res.finalizedAt);
        await downloadCertificatePdf({
          ...renderContext,
          lifecycleStatus: 'exported',
          exportMode: 'final',
          isFinalized: true,
          finalizedAt: res.finalizedAt,
          caDetails: { ...state.caDetails, udin: res.udin },
        });
        setFinalNotice(`Regenerated final PDF for v${state.currentVersionNo} with syntax-validated UDIN ${res.udin}.`);
      } else {
        markAsGenerated('draft');
        await downloadCertificatePdf({
          ...renderContext,
          lifecycleStatus: state.lifecycleStatus === 'approved' ? 'approved' : 'generated',
          exportMode: 'draft',
          isFinalized: false,
        });
        saveActiveCertificateToWorkspace();
        setFinalNotice(
          `Regenerated updated draft PDF (v${state.currentVersionNo}). Status remains "${CERTIFICATE_STATUS_LABELS[state.lifecycleStatus === 'approved' ? 'approved' : 'generated']}" until explicitly CA-approved.`
        );
      }
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'PDF regeneration failed.');
    } finally {
      setPdfDownloading(null);
    }
  };

  const handleFinalizeAndExportPdf = async () => {
    setPdfError(null);
    setFinalNotice(null);
    if (!udinValidation.valid || !udinValidation.normalized) {
      setPdfError(udinValidation.message || 'UDIN is mandatory for final certificate export.');
      return;
    }
    if (!finalEligibility.allowed) {
      setPdfError(
        finalEligibility.issues[0] ||
          'Certificate must be CA-approved before final certificate export.'
      );
      return;
    }

    setPdfDownloading('final');
    try {
      const res = await finalizeActiveCertificate(udinValidation.normalized);
      markAsGenerated('final', res.udin, res.finalizedAt);
      await downloadCertificatePdf({
        ...renderContext,
        lifecycleStatus: 'generated',
        exportMode: 'final',
        isFinalized: true,
        finalizedAt: res.finalizedAt,
        caDetails: { ...state.caDetails, udin: res.udin },
      });
      setFinalNotice(
        `Final certificate finalized with syntax-validated UDIN ${res.udin} (not ICAI API verified) and exported as PDF.`
      );
    } catch (err) {
      setPdfError(
        err instanceof Error ? err.message : 'Final certificate export failed.'
      );
    } finally {
      setPdfDownloading(null);
    }
  };

  return (
    <div className="p-6 sm:p-8 space-y-6">
      <div className="no-print border-b border-[#E5E5EA] pb-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <Badge
              variant={
                state.lifecycleStatus === 'approved' ||
                state.lifecycleStatus === 'exported'
                  ? 'emerald'
                  : state.lifecycleStatus === 'correction_required'
                    ? 'destructive'
                    : 'amber'
              }
            >
              Status: {CERTIFICATE_STATUS_LABELS[state.lifecycleStatus]}
            </Badge>
            <Badge variant="outline">v{state.currentVersionNo}</Badge>
            {openIssuesCount > 0 && (
              <Badge variant="destructive">{openIssuesCount} Open Issue(s)</Badge>
            )}
            {state.isDemoProfile && (
              <Badge variant="destructive">DEMO — FICTIONAL DATA</Badge>
            )}
          </div>
          <h2 className="text-xl font-semibold tracking-tight text-[#1D1D1F]">
            Executive Financial Summary &amp; Certificate Preview
          </h2>
          <p className="text-xs sm:text-sm text-[#6E6E73] mt-1">
            Review consolidated figures, request or apply corrections, inspect version history, and export A4 vector PDF.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={handleSaveSnapshot}>
            <BookmarkCheck className="w-4 h-4" />
            {savedNotice ? 'Saved to Workspace' : 'Save Draft Snapshot'}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setHistoryOpen(false);
              setCorrectionModeOpen(!state.correctionModeOpen);
            }}
          >
            <Edit3 className="w-4 h-4" />
            {state.correctionModeOpen ? 'Hide Correction Mode' : 'Edit Certificate'}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setHistoryOpen(false);
              requestCorrection(
                'Correction requested from certificate preview',
                state.caDetails.caName || 'Reviewer'
              );
            }}
          >
            <AlertTriangle className="w-4 h-4" />
            Request Correction
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setCorrectionModeOpen(false);
              setHistoryOpen((v) => !v);
            }}
          >
            <History className="w-4 h-4" />
            View Change History ({state.versionHistory.length})
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={pdfDownloading !== null}
            onClick={handleRegeneratePdf}
          >
            <RefreshCw className="w-4 h-4" />
            {pdfDownloading === 'regenerate' ? 'Regenerating...' : 'Regenerate PDF'}
          </Button>
          <Button
            type="button"
            variant="accent"
            size="sm"
            onClick={() => {
              saveActiveCertificateToWorkspace();
              setActiveSection('review');
            }}
          >
            <ClipboardCheck className="w-4 h-4" />
            Review Certificate
          </Button>
        </div>
      </div>

      {state.correctionModeOpen && (
        <div className="no-print">
          <CorrectionWorkspace
            onClose={() => setCorrectionModeOpen(false)}
            onSavedVersion={() => {
              setCorrectionModeOpen(false);
              setHistoryOpen(true);
            }}
          />
        </div>
      )}

      {historyOpen && (
        <div className="no-print">
          <VersionHistoryPanel onClose={() => setHistoryOpen(false)} />
        </div>
      )}

      {/* Summary & Warnings (Screen Only, Printable sheet below contains complete tables) */}
      <div id="financial-summary-section" className="no-print space-y-5">
        {/* Sources of Funds Summary Table */}
        <div className="border border-[#E5E5EA] rounded-[16px] overflow-hidden bg-white">
          <div className="bg-[#F5F5F7] px-5 py-3 border-b border-[#E5E5EA] font-semibold text-xs uppercase tracking-wider text-[#6E6E73]">
            Summary of Sources of Funds (Confirmed Assets)
          </div>
          <div className="divide-y divide-[#E5E5EA]/70">
            {state.summary.summaryLines.map((line) => (
              <div
                key={line.slNo}
                className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
              >
                <div>
                  <span className="font-semibold text-[#1D1D1F]">
                    {line.slNo}. {line.sourceOfFunds}
                  </span>
                  <span className="text-xs text-[#6E6E73] ml-2">
                    ({line.referenceAnnexure})
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3 sm:gap-6 font-mono text-sm tabular-nums">
                  <span className="text-[#6E6E73]">₹ {formatINR(line.amountINR)}</span>
                  <span className="font-semibold text-[#1D1D1F] sm:min-w-32 text-right">
                    {currencySymbol} {formatFC(line.amountFC)} {currencyCode}
                  </span>
                </div>
              </div>
            ))}
            <div className="px-5 py-3.5 bg-[#0071E3]/[0.06] font-semibold flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-t border-[#E5E5EA]">
              <span className="text-[#1D1D1F] text-sm">
                {state.reviewDecision.status === 'approved' &&
                (!state.summary.roundingDiscrepancy.hasDiscrepancy ||
                  state.reviewDecision.roundingPolicyConfirmed)
                  ? 'TOTAL CONFIRMED ASSETS (NET WORTH)'
                  : 'TOTAL PROVISIONAL ASSETS (NET WORTH — APPROACH B)'}
              </span>
              <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3 sm:gap-6 font-mono text-base tabular-nums">
                <span className="text-[#6E6E73]">
                  ₹ {formatINR(state.summary.totalAssetsINR)}
                </span>
                <span className="text-[#0071E3] sm:min-w-32 text-right">
                  {currencySymbol} {formatFC(state.summary.totalAssetsFC)} {currencyCode}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Amount in Words */}
        <div className="p-4 rounded-[14px] border border-[#E5E5EA] bg-[#F5F5F7]">
          <div className="text-[11px] font-semibold text-[#6E6E73] uppercase tracking-wider">
            Statutory Amount Written in Words (SR-REP-001)
          </div>
          <div className="text-base font-semibold text-[#1D1D1F] font-serif italic mt-1">
            &ldquo;{state.totalAssetsWords}&rdquo;
          </div>
        </div>

        {/* Certificate Statutory Notes Editor (#certificate-notes) */}
        <div
          id="certificate-notes"
          className={`p-4 rounded-[14px] border bg-white space-y-2.5 ${
            state.activeCorrectionFocus?.section === 'certificate_notes'
              ? 'border-[#0071E3] ring-2 ring-[#0071E3]/20'
              : 'border-[#E5E5EA]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-[#1D1D1F]">
                Statutory Certificate Notes
              </div>
              <div className="text-[11px] text-[#6E6E73]">
                Preserves [ADAPTATION - PENDING CA APPROVAL per UNRES-NOTE-001] until explicitly reviewed by a CA.
              </div>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={handleOpenNotesEditor}>
              <Edit3 className="w-3.5 h-3.5" />
              {notesEditorOpen ? 'Close Notes Editor' : 'Edit Certificate Notes'}
            </Button>
          </div>
          {notesEditorOpen && (
            <div className="space-y-2 pt-1">
              <textarea
                rows={4}
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                className="w-full rounded-lg border border-[#E5E5EA] p-2.5 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
              />
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="default" onClick={handleSaveCustomNotes}>
                  Apply Notes Update
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    updateCustomNotes(undefined);
                    setNotesEditorOpen(false);
                  }}
                >
                  Reset to Default Statutory Notes
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Reconciliation Warnings */}
        {state.warnings.length > 0 && (
          <div className="p-4 rounded-[14px] border border-[#F2DCB1] bg-[#FFF6E5] space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#9A5B00]">
              <AlertTriangle className="w-4 h-4" />
              Financial Reconciliation &amp; Compliance Checks ({state.warnings.length})
            </div>
            <ul className="space-y-1 text-xs text-[#9A5B00] list-disc pl-5">
              {state.warnings.slice(0, 8).map((w) => (
                <li key={w.id}>{w.message}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Export Controls Toolbar (Draft Preview vs Final Export with Mandatory UDIN) */}
        <div className="p-5 rounded-[16px] border border-[#E5E5EA] bg-[#F5F5F7] text-[#1D1D1F] space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm font-medium">
              <div className="w-8 h-8 rounded-[10px] bg-white border border-[#E5E5EA] flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4 text-[#0071E3]" />
              </div>
              <span>
                {state.isFinalized
                  ? 'Finalized Certificate — Final Export Snapshot Recorded'
                  : state.lifecycleStatus === 'approved'
                    ? 'CA Approved — Enter Valid 18-Char UDIN for Final Export, or Export Draft PDF'
                    : 'Provisional Draft — Export Draft PDF Without UDIN, or Complete CA Review for Final Export'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={pdfDownloading !== null}
                onClick={handleDownloadDraftPdf}
              >
                <Download className="w-4 h-4" />
                {pdfDownloading === 'draft' ? 'Building Draft...' : 'Export Draft PDF'}
              </Button>
              <Button
                type="button"
                variant="accent"
                size="sm"
                disabled={pdfDownloading !== null || !finalEligibility.allowed}
                title={
                  !finalEligibility.allowed
                    ? finalEligibility.mandatoryBlockers[0] || 'Resolve mandatory blockers before final export'
                    : 'Finalize & Export Final PDF'
                }
                onClick={handleFinalizeAndExportPdf}
              >
                <ShieldCheck className="w-4 h-4" />
                {pdfDownloading === 'final' ? 'Finalizing...' : 'Finalize & Export Final PDF'}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => window.print()}
              >
                <Printer className="w-4 h-4" />
                Print A4
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCopyLegalText}
              >
                {copiedNotice ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-[#1E7E34]" />
                    Copied!
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    Copy Text
                  </>
                )}
              </Button>
            </div>
          </div>

          <div className="pt-3.5 border-t border-[#E5E5EA] flex flex-col md:flex-row md:items-end gap-3">
            <div className="flex-1 space-y-1.5">
              <label
                htmlFor="finalExportUdin"
                className="text-xs font-medium text-[#1D1D1F] flex flex-wrap items-center justify-between gap-2"
              >
                <span>ICAI UDIN (Mandatory for Final Export — Optional in Draft)</span>
                <span className="font-normal text-[11px] text-[#6E6E73]">
                  18-char format (Syntax check only; never claims ICAI API verification)
                </span>
              </label>
              <Input
                id="finalExportUdin"
                maxLength={18}
                value={state.caDetails.udin}
                onChange={(e) => {
                  setPdfError(null);
                  updateCADetails({ udin: e.target.value.toUpperCase() });
                }}
                placeholder="e.g. 26123456AAAA123456"
                className="bg-white text-[#1D1D1F] font-mono uppercase h-9"
              />
            </div>
            <div className="text-xs pb-1.5">
              {udinValidation.valid ? (
                <span className="text-[#1E7E34] font-semibold">
                  UDIN syntax valid ({udinValidation.normalized}) — syntax check only, not ICAI portal verified
                </span>
              ) : (
                <span className="text-[#9A5B00]">
                  {udinValidation.message}
                </span>
              )}
            </div>
          </div>

          {(finalEligibility.mandatoryBlockers.length > 0 ||
            finalEligibility.warnings.length > 0 ||
            finalEligibility.optionalDocuments.length > 0) && (
            <div className="pt-3 border-t border-[#E5E5EA] space-y-2 text-xs">
              {finalEligibility.mandatoryBlockers.length > 0 && (
                <div className="p-2.5 rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] space-y-1">
                  <div className="font-semibold">
                    Mandatory Blockers ({finalEligibility.mandatoryBlockers.length}) — Final Export Disabled
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {finalEligibility.mandatoryBlockers.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
              {finalEligibility.warnings.length > 0 && (
                <div className="p-2.5 rounded-[10px] border border-[#FDE68A] bg-[#FFFBEB] text-[#92400E] space-y-1">
                  <div className="font-semibold">Warnings ({finalEligibility.warnings.length}) — Non-Blocking</div>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {finalEligibility.warnings.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
              {finalEligibility.optionalDocuments.length > 0 && (
                <div className="p-2 rounded-[10px] border border-[#E5E5EA] bg-white text-[#6E6E73]">
                  <span className="font-medium text-[#1D1D1F]">Optional Supporting Documents:</span>{' '}
                  {finalEligibility.optionalDocuments.join(' ')}
                </div>
              )}
            </div>
          )}
        </div>

        {finalNotice && (
          <div
            role="status"
            className="p-3.5 rounded-[12px] border border-[#C6EBD0] bg-[#EAF7ED] text-xs text-[#1E7E34] font-medium"
          >
            {finalNotice}
          </div>
        )}

        {pdfError && (
          <div
            role="alert"
            className="p-3.5 rounded-[12px] border border-[#F7C6CC] bg-[#FFECEF] text-xs text-[#D70015] font-medium"
          >
            {pdfError}
          </div>
        )}
      </div>

      {/* Complete Printable A4 Certificate Sheet (PDF/Print template preserved untouched) */}
      <PrintableCertificateSheet context={renderContext} />
    </div>
  );
};
