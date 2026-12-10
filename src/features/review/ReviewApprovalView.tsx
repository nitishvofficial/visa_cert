import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  FileWarning,
  Lock,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../state/auth-context.tsx';
import { useWizard } from '../../state/wizard-context.tsx';
import { useWorkspace } from '../../state/workspace-context.tsx';
import { workspaceApi } from '../../infrastructure/api/client.ts';
import type { BackendApprovalEligibility } from '../../domain/types.ts';
import {
  CERTIFICATE_STATUS_LABELS,
  evaluateApprovalEligibility,
  formatFC,
  formatINR,
} from '../../domain/rules/certificate-rules.ts';
import {
  ENTRY_EVIDENCE_STATUS_LABELS,
  type EntryEvidenceStatus,
} from '../../domain/rules/evidence-requirements.ts';
import { getEntryStatusBadgeVariant } from '../evidence/EntryEvidenceSection.tsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card.tsx';
import { Badge } from '../../components/ui/badge.tsx';
import { Button } from '../../components/ui/button.tsx';
import { Input } from '../../components/ui/input.tsx';

export const ReviewApprovalView: React.FC = () => {
  const { accessMode } = useAuth();
  const { state, submitCAReviewDecision, goToStep } = useWizard();
  const {
    workspace,
    saveActiveCertificateToWorkspace,
    saveActiveReviewNotes,
    approveActiveCertificate,
    recordAuditEvent,
    setActiveSection,
  } = useWorkspace();

  const [reviewerName, setReviewerName] = useState(
    state.reviewDecision.reviewedBy || ''
  );
  const [notes, setNotes] = useState(state.reviewDecision.notes || '');
  const [checklistConfirmed, setChecklistConfirmed] = useState(
    state.reviewDecision.checklistConfirmed
  );
  const [statutoryWordingStatus, setStatutoryWordingStatus] = useState<
    'not_reviewed' | 'changes_pending' | 'confirmed'
  >(
    state.reviewDecision.statutoryWordingStatus ||
      (state.reviewDecision.statutoryWordingConfirmed ? 'confirmed' : 'changes_pending')
  );
  const [roundingPolicyConfirmed, setRoundingPolicyConfirmed] = useState(
    Boolean(state.reviewDecision.roundingPolicyConfirmed)
  );
  const [fxDateConfirmed, setFxDateConfirmed] = useState(
    Boolean(state.reviewDecision.fxDateConfirmed)
  );
  const [documentWaiverAuthorized, setDocumentWaiverAuthorized] = useState(
    Boolean(state.reviewDecision.documentWaiverAuthorized)
  );
  const [documentWaiverReason, setDocumentWaiverReason] = useState(
    state.reviewDecision.documentWaiverReason || ''
  );

  const [backendEligibility, setBackendEligibility] =
    useState<BackendApprovalEligibility | null>(null);
  const [loadingEligibility, setLoadingEligibility] = useState(false);
  const [isSavingNotes, setIsSavingNotes] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const refreshBackendEligibility = useCallback(async () => {
    if (accessMode !== 'authenticated' || !state.certificateId) return;
    setLoadingEligibility(true);
    try {
      const res = await workspaceApi.getApprovalEligibility(state.certificateId);
      setBackendEligibility(res);
    } catch {
      // Fallback to local evaluation if certificate has not been synced yet
    } finally {
      setLoadingEligibility(false);
    }
  }, [accessMode, state.certificateId]);

  useEffect(() => {
    void refreshBackendEligibility();
  }, [refreshBackendEligibility, state.lifecycleStatus, workspace.evidence]);

  useEffect(() => {
    setReviewerName(state.reviewDecision.reviewedBy || '');
    setNotes(state.reviewDecision.notes || '');
    setChecklistConfirmed(Boolean(state.reviewDecision.checklistConfirmed));
    setStatutoryWordingStatus(
      state.reviewDecision.statutoryWordingStatus ||
        (state.reviewDecision.statutoryWordingConfirmed ? 'confirmed' : 'changes_pending')
    );
    setRoundingPolicyConfirmed(Boolean(state.reviewDecision.roundingPolicyConfirmed));
    setFxDateConfirmed(Boolean(state.reviewDecision.fxDateConfirmed));
    setDocumentWaiverAuthorized(Boolean(state.reviewDecision.documentWaiverAuthorized));
    setDocumentWaiverReason(state.reviewDecision.documentWaiverReason || '');
  }, [state.certificateId, state.reviewDecision]);

  const effectiveStatus = backendEligibility?.current_status || state.lifecycleStatus;
  const isExportedLocked = effectiveStatus === 'exported' || state.isExported || state.isFinalized;
  const isAlreadyApproved = effectiveStatus === 'approved';

  const openIssuesCount =
    backendEligibility?.open_issues_count ??
    state.correctionIssues.filter((i) => i.status === 'open' || i.status === 'in_progress').length;

  const hasRoundingDiscrepancy =
    backendEligibility?.rounding_summary.has_discrepancy ??
    state.summary.roundingDiscrepancy.hasDiscrepancy;
  const persistedRoundingConfirmed =
    backendEligibility?.required_confirmations.roundingPolicyConfirmed ??
    Boolean(state.reviewDecision.roundingPolicyConfirmed);
  const persistedStatutoryConfirmed =
    backendEligibility?.required_confirmations.statutoryWordingConfirmed ??
    Boolean(state.reviewDecision.statutoryWordingConfirmed);

  const reportDate =
    backendEligibility?.fx_date_check.report_date ?? state.caDetails.dateOfReport ?? '';
  const fxEffectiveDate =
    backendEligibility?.fx_date_check.fx_effective_date ?? state.exchangeRateMeta.effectiveDate ?? '';
  const hasFutureFxDate =
    backendEligibility?.fx_date_check.is_future_fx ??
    Boolean(fxEffectiveDate && reportDate && fxEffectiveDate > reportDate);

  const localEligibility = evaluateApprovalEligibility({
    certificateType: state.certificateType,
    caDetails: state.caDetails,
    currencyDetails: state.currencyDetails,
    studentClientDetails: state.studentClientDetails,
    touristClientDetails: state.touristClientDetails,
    totalAssetsINR: state.summary.totalAssetsINR,
    warnings: state.warnings,
    roundingDiscrepancy: state.summary.roundingDiscrepancy,
    openCorrectionIssuesCount: openIssuesCount,
    hasFutureFxDate,
    review: {
      ...state.reviewDecision,
      checklistConfirmed,
      statutoryWordingStatus,
      statutoryWordingConfirmed: statutoryWordingStatus === 'confirmed',
      roundingPolicyConfirmed,
      fxDateConfirmed,
      documentWaiverAuthorized,
      documentWaiverReason,
    },
  });

  const certEvidence = workspace.evidence.filter(
    (e) => e.certificateId === state.certificateId
  );
  const missingDocumentCount =
    backendEligibility?.missing_document_count ??
    state.warnings.filter((w) => w.category === 'missing_evidence').length;

  const cc = (state.currencyDetails.currencyCode || 'USD').toUpperCase();
  const sym = state.currencyDetails.currencySymbol || '$';

  const provisionalTotalFC =
    backendEligibility?.rounding_summary.provisional_total_fc ?? state.summary.totalAssetsFC;
  const confirmedTotalFC = backendEligibility
    ? backendEligibility.rounding_summary.confirmed_total_fc
    : isAlreadyApproved && (!hasRoundingDiscrepancy || persistedRoundingConfirmed)
      ? state.summary.totalAssetsFC
      : null;

  const persistedReviewerName = String(
    backendEligibility?.persisted_review_decision?.reviewedBy ?? state.reviewDecision.reviewedBy ?? ''
  ).trim();
  const persistedChecklistConfirmed =
    backendEligibility?.required_confirmations.checklistConfirmed ??
    Boolean(state.reviewDecision.checklistConfirmed);

  const handleSaveNotes = async () => {
    if (isSavingNotes || isSubmitting) return;
    setErrorBanner(null);
    setFeedbackBanner(null);
    if (isExportedLocked) {
      setErrorBanner('Exported certificate is finalized. Request a correction to edit or review a new version.');
      return;
    }

    const payload = {
      reviewedBy: reviewerName.trim(),
      notes: notes.trim(),
      checklistConfirmed,
      statutoryWordingStatus,
      statutoryWordingConfirmed: statutoryWordingStatus === 'confirmed',
      roundingPolicyConfirmed,
      fxDateConfirmed,
      documentWaiverAuthorized,
      documentWaiverReason: documentWaiverReason.trim(),
    };

    setIsSavingNotes(true);
    try {
      if (accessMode === 'authenticated') {
        const res = await saveActiveReviewNotes(payload);
        if (res.eligibility) {
          setBackendEligibility(res.eligibility);
        } else {
          await refreshBackendEligibility();
        }
        setFeedbackBanner('Review notes and checklist confirmations persisted to server.');
      } else {
        submitCAReviewDecision({
          ...state.reviewDecision,
          ...payload,
        });
        saveActiveCertificateToWorkspace(payload.reviewedBy || undefined);
        setFeedbackBanner('Review notes saved to session workspace.');
      }
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Failed to persist review notes to server.'
      );
    } finally {
      setIsSavingNotes(false);
    }
  };

  const handleRequestCorrection = () => {
    setErrorBanner(null);
    submitCAReviewDecision({
      status: 'correction_requested',
      reviewedBy: reviewerName.trim() || 'CA Reviewer',
      reviewedAt: new Date().toISOString(),
      notes,
      checklistConfirmed: false,
      statutoryWordingStatus: 'changes_pending',
      statutoryWordingConfirmed: false,
      roundingPolicyConfirmed: false,
      fxDateConfirmed: false,
      documentWaiverAuthorized: false,
      documentWaiverReason: '',
    });
    saveActiveCertificateToWorkspace(reviewerName.trim() || undefined);
    recordAuditEvent({
      actor: reviewerName.trim() || 'CA Reviewer',
      action: 'REQUEST_CORRECTION',
      entityType: 'review',
      entityId: state.certificateId,
      summary: `Requested corrections: ${notes || 'See review remarks'}`,
    });
    setFeedbackBanner('Correction requested. Certificate marked Under CA Review.');
  };

  const handleApprove = async () => {
    if (isSubmitting || isExportedLocked || isAlreadyApproved) return;
    setErrorBanner(null);
    setFeedbackBanner(null);

    if (!reviewerName.trim()) {
      setErrorBanner('Reviewing Chartered Accountant name is required.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        reviewedBy: reviewerName.trim(),
        notes: notes.trim(),
        checklistConfirmed,
        statutoryWordingStatus,
        statutoryWordingConfirmed: statutoryWordingStatus === 'confirmed',
        roundingPolicyConfirmed: !hasRoundingDiscrepancy || roundingPolicyConfirmed,
        fxDateConfirmed: !hasFutureFxDate || fxDateConfirmed,
        documentWaiverAuthorized,
        documentWaiverReason: documentWaiverReason.trim(),
      };

      const res = await approveActiveCertificate(payload);
      if (res.eligibility) {
        setBackendEligibility(res.eligibility);
      }
      if (accessMode !== 'authenticated') {
        if (
          !localEligibility.canApprove ||
          !checklistConfirmed ||
          statutoryWordingStatus !== 'confirmed' ||
          (hasRoundingDiscrepancy && !roundingPolicyConfirmed) ||
          (hasFutureFxDate && !fxDateConfirmed) ||
          (missingDocumentCount > 0 && (!documentWaiverAuthorized || documentWaiverReason.trim().length < 5))
        ) {
          throw new Error('All mandatory CA confirmations, statutory wording, rounding, FX date, and document checks must pass before approval.');
        }
        submitCAReviewDecision({
          status: 'approved',
          reviewedBy: payload.reviewedBy,
          reviewedAt: new Date().toISOString(),
          notes: payload.notes,
          checklistConfirmed: true,
          statutoryWordingStatus: 'confirmed',
          statutoryWordingConfirmed: true,
          roundingPolicyConfirmed: payload.roundingPolicyConfirmed,
          fxDateConfirmed: payload.fxDateConfirmed,
          documentWaiverAuthorized: payload.documentWaiverAuthorized,
          documentWaiverReason: payload.documentWaiverReason,
        });
        saveActiveCertificateToWorkspace(payload.reviewedBy);
      }

      setFeedbackBanner('Certificate explicitly approved by CA and persisted. Proceed to Preview & PDF Export.');
    } catch (err) {
      // Preserve entered review notes & show exact backend blocker message
      const msg = err instanceof Error ? err.message : 'Approval rejected by backend validation.';
      setErrorBanner(msg);
      void refreshBackendEligibility();
    } finally {
      setIsSubmitting(false);
    }
  };

  const docRows = backendEligibility?.supporting_documents ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#1D1D1F]">
            CA Review &amp; Approval Workspace
          </h2>
          <p className="text-xs sm:text-sm text-[#6E6E73] mt-0.5">
            Backend-authoritative lifecycle &amp; approval gate. Form completion or draft generation never grants CA approval.
          </p>
        </div>
        <Badge
          variant={
            effectiveStatus === 'approved' || effectiveStatus === 'exported'
              ? 'emerald'
              : effectiveStatus === 'correction_required'
                ? 'destructive'
                : 'amber'
          }
        >
          {CERTIFICATE_STATUS_LABELS[effectiveStatus]}
        </Badge>
      </div>

      {isExportedLocked && (
        <div className="p-4 rounded-[14px] border border-[#C6EBD0] bg-[#EAF7ED] text-xs text-[#1E7E34] flex items-start gap-2.5">
          <Lock className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold">Certificate Exported &amp; Finalized — Approval Action Locked</div>
            <div className="mt-0.5">
              This certificate is already finalized (`exported`). It cannot be re-approved. Use <strong>Request Correction</strong> to open a new draft version if edits are needed.
            </div>
          </div>
        </div>
      )}

      {errorBanner && (
        <div role="alert" className="p-3.5 rounded-[14px] border border-[#F7C6CC] bg-[#FFECEF] text-xs font-medium text-[#D70015] flex items-start gap-2">
          <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorBanner}</span>
        </div>
      )}

      {feedbackBanner && (
        <div className="p-3.5 rounded-[14px] border border-[#0071E3]/25 bg-[#0071E3]/8 text-xs font-medium text-[#1D1D1F]">
          {feedbackBanner}
        </div>
      )}

      {/* Overview Snapshot Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4 space-y-1">
            <div className="text-[11px] font-medium text-[#6E6E73]">Certificate Format</div>
            <div className="font-semibold text-sm text-[#1D1D1F]">
              {state.certificateType === 'student_visa' ? 'Student Visa Capacity' : 'Tourist Visa Net Worth'}
            </div>
            <div className="text-xs text-[#6E6E73] truncate">
              {state.certificateType === 'student_visa'
                ? state.studentClientDetails.applicantName || 'Unnamed Applicant'
                : state.touristClientDetails.applicants[0]?.fullName || 'Unnamed Applicants'}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 space-y-1">
            <div className="text-[11px] font-medium text-[#6E6E73]">Provisional vs Confirmed Total</div>
            <div className="font-semibold text-sm font-mono text-[#1D1D1F] tabular-nums">
              Provisional: {sym} {formatFC(provisionalTotalFC)} {cc}
            </div>
            <div className="text-xs font-mono tabular-nums text-[#1E7E34]">
              {confirmedTotalFC !== null
                ? `Confirmed: ${sym} ${formatFC(confirmedTotalFC)} ${cc}`
                : 'Confirmed Total: Pending CA Rounding Confirmation'}
            </div>
            <div className="text-[11px] font-mono text-[#6E6E73] tabular-nums">
              ₹ {formatINR(state.summary.totalAssetsINR)} @ ₹{Number(state.currencyDetails.exchangeRateINR).toFixed(2)}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 space-y-1">
            <div className="text-[11px] font-medium text-[#6E6E73]">FX &amp; Report Date Check</div>
            <div className="font-semibold text-xs text-[#1D1D1F]">
              Report: {reportDate || 'N/A'} | FX: {fxEffectiveDate || 'N/A'}
            </div>
            <div className={`text-xs ${hasFutureFxDate ? 'text-[#9A5B00] font-medium' : 'text-[#1E7E34]'}`}>
              {hasFutureFxDate
                ? backendEligibility?.fx_date_check.confirmed
                  ? 'Future FX date confirmed by CA'
                  : 'FX date > Report date (CA confirmation required)'
                : 'Dates aligned'}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 space-y-1">
            <div className="text-[11px] font-medium text-[#6E6E73]">Supporting Evidence</div>
            <div className="font-semibold text-sm text-[#1D1D1F]">
              {certEvidence.length} Uploaded / {missingDocumentCount} Missing
            </div>
            <div className="text-xs text-[#9A5B00]">
              {missingDocumentCount > 0
                ? documentWaiverAuthorized
                  ? 'Missing docs explicitly waived by CA'
                  : 'Missing docs block silent approval'
                : 'All required evidence covered'}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Validation & Supporting Docs + CA Sign-Off */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Authoritative Approval Gates</CardTitle>
              <CardDescription>
                {loadingEligibility
                  ? 'Evaluating live backend prerequisites...'
                  : 'Server-evaluated blockers and warnings for this certificate.'}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {backendEligibility && backendEligibility.blockers.length === 0 ? (
                <div className="p-3.5 rounded-[12px] bg-[#EAF7ED] border border-[#C6EBD0] text-[#1E7E34] flex items-center gap-2 font-medium">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  All persisted backend approval gates are satisfied.
                </div>
              ) : (
                <div className="space-y-2">
                  {(backendEligibility?.blockers ?? []).map((b, idx) => (
                    <div
                      key={`${b.code}-${idx}`}
                      className="p-2.5 rounded-[12px] bg-[#FFECEF] border border-[#F7C6CC] text-[#D70015] flex items-start gap-2"
                    >
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold">[{b.code}]</span> {b.message}
                      </div>
                    </div>
                  ))}
                  {!backendEligibility &&
                    [...localEligibility.validationIssues, ...localEligibility.blockingCalculationIssues].map((err, idx) => (
                      <div
                        key={`loc-${idx}`}
                        className="p-2.5 rounded-[12px] bg-[#FFECEF] border border-[#F7C6CC] text-[#D70015] flex items-start gap-2"
                      >
                        <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{err}</span>
                      </div>
                    ))}
                </div>
              )}

              {(backendEligibility?.warnings ?? []).map((w, idx) => (
                <div
                  key={`bw-${idx}`}
                  className="p-2.5 rounded-[12px] bg-[#FFF6E5] border border-[#F2DCB1] text-[#9A5B00] flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{w.message}</span>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Supporting Document Status</CardTitle>
              <CardDescription>
                Missing documents are never represented as verified. Upload evidence or record an explicit CA waiver reason.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {docRows.length === 0 ? (
                <div className="text-[#6E6E73]">
                  {missingDocumentCount > 0
                    ? `${missingDocumentCount} missing evidence item(s) detected across Annexures I, II, III, V.`
                    : 'No annexure document requirements pending.'}
                </div>
              ) : (
                docRows.map((doc) => {
                  const statusKey: EntryEvidenceStatus =
                    doc.evidenceStatus ||
                    (doc.status === 'reviewed_by_ca'
                      ? 'verified'
                      : doc.status === 'uploaded_available'
                        ? 'pending_verification'
                        : doc.status === 'waived'
                          ? 'waived'
                          : 'evidence_missing');
                  return (
                    <div
                      key={doc.rowId}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-[10px] border border-[#E5E5EA] bg-[#F9F9FB]"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-[#1D1D1F] truncate">
                          {doc.annexureLabel}: {doc.label}
                        </div>
                        {doc.requiredEvidenceLabel && (
                          <div className="text-[11px] text-[#6E6E73] truncate">
                            Required: {doc.requiredEvidenceLabel}
                          </div>
                        )}
                        {doc.waiverReason && (
                          <div className="text-[11px] text-[#9A5B00] truncate">
                            Waiver: {doc.waiverReason}
                          </div>
                        )}
                      </div>
                      <Badge variant={getEntryStatusBadgeVariant(statusKey)}>
                        {ENTRY_EVIDENCE_STATUS_LABELS[statusKey]}
                      </Badge>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>

        {/* Explicit CA Sign-off Form */}
        <Card>
          <CardHeader>
            <CardTitle>Explicit CA Review Decision</CardTitle>
            <CardDescription>
              Persisted transactionally on the backend. Invalid or incomplete confirmations are rejected server-side.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-[#1D1D1F]" htmlFor="revName">
                  Reviewing Chartered Accountant Name *
                </label>
                <div className="flex items-center gap-2">
                  {!isExportedLocked && !reviewerName.trim() && state.caDetails.caName.trim() && (
                    <button
                      type="button"
                      onClick={() => setReviewerName(state.caDetails.caName.trim())}
                      className="text-[11px] text-[#0071E3] hover:underline font-medium"
                    >
                      Use CA Profile ({state.caDetails.caName.trim()})
                    </button>
                  )}
                  <Badge variant={persistedReviewerName && persistedReviewerName === reviewerName.trim() ? 'emerald' : 'amber'}>
                    {persistedReviewerName && persistedReviewerName === reviewerName.trim() ? 'Persisted' : 'Not saved yet'}
                  </Badge>
                </div>
              </div>
              <Input
                id="revName"
                value={reviewerName}
                disabled={isExportedLocked}
                onChange={(e) => setReviewerName(e.target.value)}
                placeholder="e.g. CA. Rajesh Sharma"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#1D1D1F]" htmlFor="revNotes">
                CA Review Notes / Correction Remarks
              </label>
              <textarea
                id="revNotes"
                rows={3}
                value={notes}
                disabled={isExportedLocked}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Document accounting policy confirmations (rounding, FX date, document review/waiver)..."
                className="w-full rounded-[12px] border border-[#E5E5EA] bg-white p-3 text-xs text-[#1D1D1F] placeholder:text-[#86868B] hover:border-[#C7C7CC] focus:border-[#0071E3] focus:outline-none focus:ring-2 focus:ring-[#0071E3]/15 disabled:bg-[#F5F5F7]"
              />
            </div>

            <label className="flex items-start justify-between gap-2.5 p-3 rounded-[12px] bg-[#F5F5F7] border border-[#E5E5EA] text-xs text-[#1D1D1F] cursor-pointer">
              <span className="flex items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={checklistConfirmed}
                  disabled={isExportedLocked}
                  onChange={(e) => setChecklistConfirmed(e.target.checked)}
                  className="mt-0.5 accent-[#0071E3]"
                />
                <span>
                  I confirm that I have reviewed the annexure calculations, exchange rate basis, and certificate disclosures. (Does not waive missing documents.)
                </span>
              </span>
              <Badge variant={persistedChecklistConfirmed && checklistConfirmed ? 'emerald' : 'amber'}>
                {persistedChecklistConfirmed && checklistConfirmed ? 'Persisted' : 'Unsaved'}
              </Badge>
            </label>

            {missingDocumentCount > 0 && (
              <div className="p-3 rounded-[12px] bg-[#FFF6E5] border border-[#F2DCB1] space-y-2 text-xs text-[#9A5B00]">
                <label className="flex items-start gap-2 cursor-pointer font-medium">
                  <input
                    type="checkbox"
                    checked={documentWaiverAuthorized}
                    disabled={isExportedLocked}
                    onChange={(e) => setDocumentWaiverAuthorized(e.target.checked)}
                    className="mt-0.5 accent-[#0071E3]"
                  />
                  <span className="flex items-center gap-1">
                    <FileWarning className="w-3.5 h-3.5 shrink-0" />
                    Authorize explicit CA waiver for {missingDocumentCount} missing supporting document(s)
                  </span>
                </label>
                {documentWaiverAuthorized && (
                  <Input
                    value={documentWaiverReason}
                    disabled={isExportedLocked}
                    onChange={(e) => setDocumentWaiverReason(e.target.value)}
                    placeholder="Mandatory authorized waiver reason (min 5 chars, e.g. Physical originals inspected in office)..."
                    className="bg-white text-[#1D1D1F] h-8 text-xs"
                  />
                )}
              </div>
            )}

            <div className="p-3 rounded-[12px] border border-[#E5E5EA] bg-[#F9F9FB] space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium text-[#1D1D1F]">
                  Statutory Wording State (UNRES-NOTE-001 / UNRES-NOTE-002)
                </span>
                {persistedStatutoryConfirmed ? (
                  <Badge variant="emerald">Persisted Confirmed</Badge>
                ) : (
                  <Badge variant="amber">Pending Persisted Confirmation</Badge>
                )}
              </div>
              <select
                value={statutoryWordingStatus}
                disabled={isExportedLocked}
                onChange={(e) =>
                  setStatutoryWordingStatus(
                    e.target.value as 'not_reviewed' | 'changes_pending' | 'confirmed'
                  )
                }
                className="w-full h-9 rounded-[10px] border border-[#E5E5EA] bg-white px-2.5 text-xs text-[#1D1D1F]"
              >
                <option value="not_reviewed">Not Reviewed</option>
                <option value="changes_pending">Reviewed — Changes Pending</option>
                <option value="confirmed">Confirmed by CA (UDIN check is syntax-only)</option>
              </select>
            </div>

            {hasRoundingDiscrepancy && (
              <div
                className={`p-3 rounded-[12px] border text-xs space-y-1.5 ${
                  persistedRoundingConfirmed
                    ? 'bg-[#EAF7ED] border-[#C6EBD0] text-[#1E7E34]'
                    : 'bg-[#FFF6E5] border-[#F2DCB1] text-[#9A5B00]'
                }`}
              >
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={roundingPolicyConfirmed}
                    disabled={isExportedLocked}
                    onChange={(e) => setRoundingPolicyConfirmed(e.target.checked)}
                    className="mt-0.5 accent-[#0071E3]"
                  />
                  <span>
                    {persistedRoundingConfirmed ? (
                      <>
                        <strong>Approach B Rounding Policy Confirmed (Persisted):</strong> Row sum {sym}
                        {formatFC(
                          backendEligibility?.rounding_summary.displayed_rows_sum_fc ??
                            state.summary.roundingDiscrepancy.displayedRowsSumFC
                        )}{' '}
                        vs aggregate {sym}
                        {formatFC(provisionalTotalFC)} (delta {sym}
                        {(
                          backendEligibility?.rounding_summary.discrepancy_delta_fc ??
                          state.summary.roundingDiscrepancy.discrepancyDeltaFC
                        ).toFixed(2)}).
                      </>
                    ) : (
                      <>
                        Confirm <strong>Approach B (aggregate INR ÷ rate rounded half-up to 2dp)</strong> for the {sym}
                        {(
                          backendEligibility?.rounding_summary.discrepancy_delta_fc ??
                          state.summary.roundingDiscrepancy.discrepancyDeltaFC
                        ).toFixed(2)}{' '}
                        {cc} subtotal rounding difference.
                      </>
                    )}
                  </span>
                </label>
              </div>
            )}

            {hasFutureFxDate && (
              <label className="flex items-start gap-2.5 p-3 rounded-[12px] bg-[#FFF6E5] border border-[#F2DCB1] text-xs text-[#9A5B00] cursor-pointer">
                <input
                  type="checkbox"
                  checked={fxDateConfirmed}
                  disabled={isExportedLocked}
                  onChange={(e) => setFxDateConfirmed(e.target.checked)}
                  className="mt-0.5 accent-[#0071E3]"
                />
                <span>
                  I explicitly confirm using FX Effective Date <strong>{fxEffectiveDate}</strong> with Certificate Report Date <strong>{reportDate}</strong> (neither date is altered).
                </span>
              </label>
            )}

            {openIssuesCount > 0 && (
              <div className="p-3 rounded-[12px] bg-[#FFECEF] border border-[#F7C6CC] text-xs text-[#D70015] font-medium">
                {openIssuesCount} open correction issue(s) must be resolved before CA approval.
              </div>
            )}

            <div className="flex flex-wrap gap-2.5 pt-1">
              {!isExportedLocked && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isSavingNotes || isSubmitting}
                  onClick={() => void handleSaveNotes()}
                >
                  {isSavingNotes ? 'Saving...' : 'Save Review Notes'}
                </Button>
              )}
              <Button type="button" variant="destructive" size="sm" onClick={handleRequestCorrection}>
                Request Correction
              </Button>
              {!isExportedLocked && !isAlreadyApproved && (
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  disabled={isSubmitting || !reviewerName.trim()}
                  onClick={() => void handleApprove()}
                >
                  <ClipboardCheck className="w-4 h-4" />
                  {isSubmitting ? 'Approving...' : 'Approve Certificate'}
                </Button>
              )}
              {(isAlreadyApproved || isExportedLocked) && (
                <Button
                  type="button"
                  variant="accent"
                  size="sm"
                  onClick={() => {
                    goToStep('preview');
                    setActiveSection('certificates');
                  }}
                >
                  Go to PDF Export
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
