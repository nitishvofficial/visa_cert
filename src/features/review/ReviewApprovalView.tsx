import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { useWizard } from '../../state/wizard-context.tsx';
import { useWorkspace } from '../../state/workspace-context.tsx';
import {
  CERTIFICATE_STATUS_LABELS,
  evaluateApprovalEligibility,
  formatFC,
  formatINR,
} from '../../domain/rules/certificate-rules.ts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card.tsx';
import { Badge } from '../../components/ui/badge.tsx';
import { Button } from '../../components/ui/button.tsx';
import { Input } from '../../components/ui/input.tsx';

export const ReviewApprovalView: React.FC = () => {
  const { state, submitCAReviewDecision, goToStep } = useWizard();
  const {
    workspace,
    saveActiveCertificateToWorkspace,
    recordAuditEvent,
    setActiveSection,
  } = useWorkspace();

  const [reviewerName, setReviewerName] = useState(
    state.reviewDecision.reviewedBy || state.caDetails.caName || ''
  );
  const [notes, setNotes] = useState(state.reviewDecision.notes || '');
  const [checklistConfirmed, setChecklistConfirmed] = useState(
    state.reviewDecision.checklistConfirmed
  );
  const [statutoryWordingConfirmed, setStatutoryWordingConfirmed] = useState(
    Boolean(state.reviewDecision.statutoryWordingConfirmed)
  );
  const [roundingPolicyConfirmed, setRoundingPolicyConfirmed] = useState(
    Boolean(state.reviewDecision.roundingPolicyConfirmed)
  );
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  const openIssuesCount = state.correctionIssues.filter(
    (i) => i.status === 'open' || i.status === 'in_progress'
  ).length;

  const hasRoundingDiscrepancy = state.summary.roundingDiscrepancy.hasDiscrepancy;
  const eligibility = evaluateApprovalEligibility({
    certificateType: state.certificateType,
    caDetails: state.caDetails,
    currencyDetails: state.currencyDetails,
    studentClientDetails: state.studentClientDetails,
    touristClientDetails: state.touristClientDetails,
    totalAssetsINR: state.summary.totalAssetsINR,
    warnings: state.warnings,
    roundingDiscrepancy: state.summary.roundingDiscrepancy,
    review: {
      ...state.reviewDecision,
      roundingPolicyConfirmed,
    },
  });

  const certEvidence = workspace.evidence.filter(
    (e) => e.certificateId === state.certificateId
  );
  const missingEvidenceCount = state.warnings.filter(
    (w) => w.category === 'missing_evidence'
  ).length;

  const cc = (state.currencyDetails.currencyCode || 'USD').toUpperCase();
  const sym = state.currencyDetails.currencySymbol || '$';

  const handleSaveNotes = () => {
    submitCAReviewDecision({
      ...state.reviewDecision,
      reviewedBy: reviewerName.trim(),
      notes,
      checklistConfirmed,
    });
    saveActiveCertificateToWorkspace(reviewerName.trim() || undefined);
    setFeedbackBanner('Review notes saved to session workspace.');
  };

  const handleRequestCorrection = () => {
    submitCAReviewDecision({
      status: 'correction_requested',
      reviewedBy: reviewerName.trim() || 'CA Reviewer',
      reviewedAt: new Date().toISOString(),
      notes,
      checklistConfirmed: false,
    });
    saveActiveCertificateToWorkspace(reviewerName.trim() || undefined);
    recordAuditEvent({
      actor: reviewerName.trim() || 'CA Reviewer',
      action: 'REQUEST_CORRECTION',
      entityType: 'review',
      entityId: state.certificateId,
      summary: `Requested corrections: ${notes || 'See review remarks'}`,
    });
    setFeedbackBanner('Correction requested. Certificate marked Pending CA Review.');
  };

  const handleApprove = () => {
    if (
      !eligibility.canApprove ||
      !checklistConfirmed ||
      !statutoryWordingConfirmed ||
      (hasRoundingDiscrepancy && !roundingPolicyConfirmed) ||
      openIssuesCount > 0 ||
      !reviewerName.trim()
    ) {
      return;
    }
    submitCAReviewDecision({
      status: 'approved',
      reviewedBy: reviewerName.trim(),
      reviewedAt: new Date().toISOString(),
      notes,
      checklistConfirmed: true,
      statutoryWordingConfirmed: true,
      roundingPolicyConfirmed: !hasRoundingDiscrepancy || roundingPolicyConfirmed,
    });
    saveActiveCertificateToWorkspace(reviewerName.trim());
    recordAuditEvent({
      actor: reviewerName.trim(),
      action: 'CA_APPROVE',
      entityType: 'review',
      entityId: state.certificateId,
      summary: `Explicitly approved ${state.certificateType} certificate (${sym}${formatFC(state.summary.totalAssetsFC)} ${cc})`,
    });
    setFeedbackBanner('Certificate explicitly approved by CA. Ready for PDF generation.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#1D1D1F]">
            CA Review &amp; Approval Workspace
          </h2>
          <p className="text-xs sm:text-sm text-[#6E6E73] mt-0.5">
            Technical form completion does not grant CA approval. Review all figures, warnings, and evidence before approving.
          </p>
        </div>
        <Badge
          variant={
            state.lifecycleStatus === 'approved' ||
            state.lifecycleStatus === 'generated'
              ? 'emerald'
              : 'amber'
          }
        >
          {CERTIFICATE_STATUS_LABELS[state.lifecycleStatus]}
        </Badge>
      </div>

      {feedbackBanner && (
        <div className="p-3.5 rounded-[14px] border border-[#0071E3]/25 bg-[#0071E3]/8 text-xs font-medium text-[#1D1D1F]">
          {feedbackBanner}
        </div>
      )}

      {/* Overview Snapshot Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4 space-y-1">
            <div className="text-[11px] font-medium text-[#6E6E73]">
              Certificate Format
            </div>
            <div className="font-semibold text-sm text-[#1D1D1F]">
              {state.certificateType === 'student_visa'
                ? 'Student Visa Capacity'
                : 'Tourist Visa Net Worth'}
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
            <div className="text-[11px] font-medium text-[#6E6E73]">
              Confirmed Net Worth
            </div>
            <div className="font-semibold text-base font-mono text-[#1D1D1F] tabular-nums">
              {sym} {formatFC(state.summary.totalAssetsFC)} {cc}
            </div>
            <div className="text-xs font-mono text-[#6E6E73] tabular-nums">
              ₹ {formatINR(state.summary.totalAssetsINR)} @ ₹{Number(state.currencyDetails.exchangeRateINR).toFixed(2)}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 space-y-1">
            <div className="text-[11px] font-medium text-[#6E6E73]">
              Segregated Annual Income
            </div>
            <div className="font-semibold text-sm font-mono text-[#1D1D1F] tabular-nums">
              ₹ {formatINR(state.summary.annualIncomeINR)}
            </div>
            <div className="text-xs text-[#6E6E73] tabular-nums">
              {sym} {formatFC(state.summary.annualIncomeFC)} {cc} (Excluded)
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 space-y-1">
            <div className="text-[11px] font-medium text-[#6E6E73]">
              Evidence &amp; Loan Status
            </div>
            <div className="font-semibold text-sm text-[#1D1D1F]">
              {certEvidence.length} Attached / {missingEvidenceCount} Missing
            </div>
            <div className="text-xs text-[#9A5B00]">
              {state.certificateType === 'student_visa' &&
              state.studentClientDetails.educationLoanAvailed
                ? `Loan ₹${formatINR(state.summary.loanTotalINR)} [Quarantined]`
                : 'No Education Loan'}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Validation & Reconciliation Inspection */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Schema &amp; Calculation Gates</CardTitle>
            <CardDescription>
              Blocking checks that must pass prior to CA sign-off.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {eligibility.validationIssues.length === 0 &&
            eligibility.blockingCalculationIssues.length === 0 &&
            state.summary.totalAssetsINR > 0 ? (
              <div className="p-3.5 rounded-[12px] bg-[#EAF7ED] border border-[#C6EBD0] text-[#1E7E34] flex items-center gap-2 font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                All Zod schema rules and core decimal calculation gates pass.
              </div>
            ) : (
              <div className="space-y-2">
                {eligibility.validationIssues.map((err, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-[12px] bg-[#FFECEF] border border-[#F7C6CC] text-[#D70015] flex items-start gap-2"
                  >
                    <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{err}</span>
                  </div>
                ))}
                {eligibility.blockingCalculationIssues.map((err, idx) => (
                  <div
                    key={`calc-${idx}`}
                    className="p-2.5 rounded-[12px] bg-[#FFECEF] border border-[#F7C6CC] text-[#D70015] flex items-start gap-2"
                  >
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{err}</span>
                  </div>
                ))}
              </div>
            )}

            {state.warnings.filter((w) => w.severity !== 'blocking').length > 0 && (
              <div className="space-y-1.5 pt-2">
                <div className="font-semibold text-[#1D1D1F]">
                  Reconciliation Notices &amp; Warnings:
                </div>
                {state.warnings
                  .filter((w) => w.severity !== 'blocking')
                  .map((w) => (
                    <div
                      key={w.id}
                      className="p-2.5 rounded-[12px] bg-[#FFF6E5] border border-[#F2DCB1] text-[#9A5B00] flex items-start gap-2"
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{w.message}</span>
                    </div>
                  ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Explicit CA Sign-off Form */}
        <Card>
          <CardHeader>
            <CardTitle>Explicit CA Review Decision</CardTitle>
            <CardDescription>
              Approve only after verifying original documents, exchange rate basis, and annexures.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#1D1D1F]" htmlFor="revName">
                Reviewing Chartered Accountant Name *
              </label>
              <Input
                id="revName"
                value={reviewerName}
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
                rows={4}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Document accounting policy confirmations (e.g. rounding convention, loan treatment, evidence check)..."
                className="w-full rounded-[12px] border border-[#E5E5EA] bg-white p-3 text-xs text-[#1D1D1F] placeholder:text-[#86868B] hover:border-[#C7C7CC] focus:border-[#0071E3] focus:outline-none focus:ring-2 focus:ring-[#0071E3]/15"
              />
            </div>

            <label className="flex items-start gap-2.5 p-3.5 rounded-[12px] bg-[#F5F5F7] border border-[#E5E5EA] text-xs text-[#1D1D1F] cursor-pointer">
              <input
                type="checkbox"
                checked={checklistConfirmed}
                onChange={(e) => setChecklistConfirmed(e.target.checked)}
                className="mt-0.5 accent-[#0071E3]"
              />
              <span>
                I confirm that I have independently reviewed the supporting valuation reports, bank statements, exchange rate basis, and statutory disclaimers for this certificate.
              </span>
            </label>

            <label className="flex items-start gap-2.5 p-3.5 rounded-[12px] bg-[#FFF6E5] border border-[#F2DCB1] text-xs text-[#9A5B00] cursor-pointer">
              <input
                type="checkbox"
                checked={statutoryWordingConfirmed}
                onChange={(e) => setStatutoryWordingConfirmed(e.target.checked)}
                className="mt-0.5 accent-[#0071E3]"
              />
              <span>
                I explicitly confirm the statutory wording and note adaptations ([ADAPTATION - PENDING CA APPROVAL per UNRES-NOTE-001] / UNRES-NOTE-002) and understand UDIN validation is syntactic only.
              </span>
            </label>

            {hasRoundingDiscrepancy && (
              <label className="flex items-start gap-2.5 p-3.5 rounded-[12px] bg-[#FFF6E5] border border-[#F2DCB1] text-xs text-[#9A5B00] cursor-pointer">
                <input
                  type="checkbox"
                  checked={roundingPolicyConfirmed}
                  onChange={(e) => setRoundingPolicyConfirmed(e.target.checked)}
                  className="mt-0.5 accent-[#0071E3]"
                />
                <span>
                  I confirm <strong>Approach B (aggregate INR ÷ rate rounded half-up to 2dp)</strong> as the CA-approved rounding policy despite the {sym}
                  {state.summary.roundingDiscrepancy.discrepancyDeltaFC.toFixed(2)} {cc} row-sum difference ({sym}
                  {formatFC(state.summary.roundingDiscrepancy.displayedRowsSumFC)} vs {sym}
                  {formatFC(state.summary.roundingDiscrepancy.convertedAggregateFC)}).
                </span>
              </label>
            )}

            {openIssuesCount > 0 && (
              <div className="p-3 rounded-[12px] bg-[#FFECEF] border border-[#F7C6CC] text-xs text-[#D70015] font-medium">
                {openIssuesCount} open correction issue(s) must be resolved before CA approval.
              </div>
            )}

            <div className="flex flex-wrap gap-2.5 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleSaveNotes}
              >
                Save Review Notes
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={handleRequestCorrection}
              >
                Request Correction
              </Button>
              <Button
                type="button"
                variant="default"
                size="sm"
                disabled={
                  !eligibility.canApprove ||
                  !checklistConfirmed ||
                  !statutoryWordingConfirmed ||
                  (hasRoundingDiscrepancy && !roundingPolicyConfirmed) ||
                  openIssuesCount > 0 ||
                  !reviewerName.trim()
                }
                onClick={handleApprove}
              >
                <ClipboardCheck className="w-4 h-4" />
                Approve Certificate
              </Button>
              {state.lifecycleStatus === 'approved' && (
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
