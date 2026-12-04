import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Edit3,
  History,
  Plus,
  Save,
  X,
} from 'lucide-react';
import { useWizard } from '../../../state/wizard-context.tsx';
import { useWorkspace } from '../../../state/workspace-context.tsx';
import { useAuth } from '../../../state/auth-context.tsx';
import { CERTIFICATE_STATUS_LABELS, formatFC, formatINR } from '../../../domain/rules/certificate-rules.ts';
import {
  computeDraftFieldDiff,
  CORRECTION_SECTION_META,
} from '../../../domain/rules/correction-diff.ts';
import type {
  CorrectionIssueSeverity,
  CorrectionSectionKey,
} from '../../../domain/types.ts';
import type { WizardDraftPayload } from '../../../state/types.ts';
import { workspaceApi } from '../../../infrastructure/api/client.ts';
import { Button } from '../../../components/ui/button.tsx';
import { Badge } from '../../../components/ui/badge.tsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../components/ui/card.tsx';
import { Input } from '../../../components/ui/input.tsx';
import { Select } from '../../../components/ui/select.tsx';
import { ConfirmDialog } from '../../../components/ui/confirm-dialog.tsx';

export interface CorrectionWorkspaceProps {
  onClose: () => void;
  onSavedVersion?: (versionNo: number) => void;
}

export const CorrectionWorkspace: React.FC<CorrectionWorkspaceProps> = ({
  onClose,
  onSavedVersion,
}) => {
  const {
    state,
    addCorrectionIssue,
    updateCorrectionIssueStatus,
    saveCorrectionVersion,
    navigateToCorrectionSection,
    getSerializableDraft,
  } = useWizard();
  const { saveActiveCertificateToWorkspace, recordAuditEvent } = useWorkspace();
  const { accessMode, user } = useAuth();

  const [issueTitle, setIssueTitle] = useState('');
  const [issueDescription, setIssueDescription] = useState('');
  const [issueSection, setIssueSection] = useState<CorrectionSectionKey>('applicant_details');
  const [issueSeverity, setIssueSeverity] = useState<CorrectionIssueSeverity>('medium');
  const [correctionReason, setCorrectionReason] = useState('');
  const [selectedResolveIds, setSelectedResolveIds] = useState<string[]>([]);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const openIssues = state.correctionIssues.filter(
    (i) => i.status === 'open' || i.status === 'in_progress'
  );
  const pendingReviewWarnings = state.warnings.filter(
    (w) => w.severity === 'blocking' || w.category === 'rounding' || w.category === 'accounting_rule'
  );

  const latestVersionSnapshot = state.versionHistory[0]?.snapshot as
    | Partial<WizardDraftPayload>
    | undefined;
  const currentDraft = getSerializableDraft();
  const pendingFieldDiffs = useMemo(
    () => computeDraftFieldDiff(latestVersionSnapshot, currentDraft),
    [latestVersionSnapshot, currentDraft]
  );

  const currencyCode = (state.currencyDetails.currencyCode || 'USD').toUpperCase();
  const currencySymbol = state.currencyDetails.currencySymbol || '$';

  const handleAddIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueTitle.trim()) return;
    setErrorMsg(null);
    const created = addCorrectionIssue({
      title: issueTitle.trim(),
      description: issueDescription.trim(),
      affectedSection: issueSection,
      severity: issueSeverity,
      createdBy: user?.fullName || state.caDetails.caName || 'Practitioner',
    });
    if (accessMode === 'authenticated' && !state.isDemoProfile) {
      try {
        await workspaceApi.createIssue(state.certificateId, {
          title: created.title,
          description: created.description,
          affectedSection: created.affectedSection,
          severity: created.severity,
        });
      } catch {
        // Local state already preserved cleanly
      }
    }
    setIssueTitle('');
    setIssueDescription('');
    setFeedback(`Added correction issue "${created.title}". Use "Edit Section" to jump directly to the field.`);
  };

  const executeSaveCorrection = async () => {
    setConfirmSaveOpen(false);
    setErrorMsg(null);
    setSaving(true);
    const reasonText =
      correctionReason.trim() ||
      (pendingFieldDiffs.length > 0
        ? `Updated ${pendingFieldDiffs.map((d) => d.label).join(', ')}`
        : `Review & correction update v${state.currentVersionNo + 1}`);

    try {
      const actor = user?.fullName || state.caDetails.caName || 'Practitioner';
      const result = saveCorrectionVersion({
        correctionReason: reasonText,
        actorName: actor,
        resolvedIssueIds: selectedResolveIds,
      });

      if (accessMode === 'authenticated' && !state.isDemoProfile) {
        try {
          await workspaceApi.saveCorrection(state.certificateId, {
            title: `${
              state.certificateType === 'student_visa'
                ? state.studentClientDetails.applicantName || 'Student Applicant'
                : state.touristClientDetails.applicants[0]?.fullName || 'Tourist Applicants'
            } — ${state.certificateType === 'student_visa' ? 'Student Visa' : 'Tourist Visa'}`,
            certificateType: state.certificateType,
            currencyCode,
            currencySymbol,
            correctionReason: reasonText,
            snapshot: getSerializableDraft(),
            resolvedIssueIds: selectedResolveIds,
          });
        } catch {
          // Fallback workspace save ensures state consistency
          saveActiveCertificateToWorkspace(actor);
        }
      } else {
        saveActiveCertificateToWorkspace(actor);
      }

      recordAuditEvent({
        actor,
        action: 'SAVE_CORRECTION_VERSION',
        entityType: 'certificate',
        entityId: state.certificateId,
        summary: `Saved correction v${result.version.versionNo}: ${reasonText}${result.approvalInvalidated ? ' (prior approval invalidated)' : ''}`,
      });

      setCorrectionReason('');
      setSelectedResolveIds([]);
      setFeedback(
        `Saved Version v${result.version.versionNo}. All financial totals recalculated (${currencySymbol}${formatFC(state.summary.totalAssetsFC)} ${currencyCode}).`
      );
      onSavedVersion?.(result.version.versionNo);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save correction version.');
    } finally {
      setSaving(false);
    }
  };

  const handleRequestSave = () => {
    if (
      state.isFinalized ||
      state.reviewDecision.status === 'approved' ||
      state.lifecycleStatus === 'exported'
    ) {
      setConfirmSaveOpen(true);
      return;
    }
    void executeSaveCorrection();
  };

  return (
    <div className="space-y-5 p-5 rounded-[16px] border border-[#0071E3]/25 bg-[#F5F5F7]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E5EA] pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="blue">Correction Mode</Badge>
            <Badge variant="outline">v{state.currentVersionNo}</Badge>
            <Badge variant="amber">{CERTIFICATE_STATUS_LABELS[state.lifecycleStatus]}</Badge>
          </div>
          <h3 className="text-lg font-semibold text-[#1D1D1F] mt-1">
            Certificate Review &amp; Correction Workspace
          </h3>
          <p className="text-xs text-[#6E6E73]">
            Log issues, jump directly to affected sections, inspect side-by-side field changes, and save a new immutable version.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          <X className="w-4 h-4" />
          Exit Correction Mode
        </Button>
      </div>

      {feedback && (
        <div
          role="status"
          className="p-3 rounded-[12px] border border-[#C6EBD0] bg-[#EAF7ED] text-xs text-[#1E7E34] font-medium flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="p-3 rounded-[12px] border border-[#F7C6CC] bg-[#FFECEF] text-xs text-[#D70015] font-medium flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* A. Correction Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <Card>
          <CardContent className="p-3">
            <div className="text-[11px] text-[#6E6E73]">Certificate ID</div>
            <div className="text-xs font-mono font-semibold text-[#1D1D1F] truncate">{state.certificateId}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3">
            <div className="text-[11px] text-[#6E6E73]">Current Version</div>
            <div className="text-sm font-semibold text-[#1D1D1F]">v{state.currentVersionNo}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3">
            <div className="text-[11px] text-[#6E6E73]">Last Modified</div>
            <div className="text-xs font-medium text-[#1D1D1F]">
              {state.versionHistory[0]?.createdAt
                ? new Date(state.versionHistory[0].createdAt).toLocaleString()
                : 'Current session'}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3">
            <div className="text-[11px] text-[#6E6E73]">Current Status</div>
            <div className="text-xs font-semibold text-[#1D1D1F]">
              {CERTIFICATE_STATUS_LABELS[state.lifecycleStatus]}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3">
            <div className="text-[11px] text-[#6E6E73]">Identified Issues</div>
            <div className="text-sm font-semibold text-[#D70015]">
              {openIssues.length} open / {state.correctionIssues.length} total
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3">
            <div className="text-[11px] text-[#6E6E73]">Pending CA Review</div>
            <div className="text-sm font-semibold text-[#9A5B00]">
              {pendingReviewWarnings.length} item(s)
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Quick Direct Section Shortcuts */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Direct Section Navigation</CardTitle>
          <CardDescription className="text-xs">
            Jump straight to any section without restarting the wizard.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {(Object.keys(CORRECTION_SECTION_META) as CorrectionSectionKey[]).map((key) => (
            <Button
              key={key}
              type="button"
              size="sm"
              variant="outline"
              onClick={() => navigateToCorrectionSection(key)}
            >
              <Edit3 className="w-3.5 h-3.5" />
              {CORRECTION_SECTION_META[key].label}
            </Button>
          ))}
        </CardContent>
      </Card>

      {/* B. Issue Tracking */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#0071E3]" />
              Add Correction Issue
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAddIssue} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="issueTitleInput">
                  Issue Title *
                </label>
                <Input
                  id="issueTitleInput"
                  value={issueTitle}
                  onChange={(e) => setIssueTitle(e.target.value)}
                  placeholder="e.g., Incorrect applicant passport number"
                  className="h-9 text-xs"
                  required
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="issueSectionSelect">
                    Affected Section
                  </label>
                  <Select
                    id="issueSectionSelect"
                    value={issueSection}
                    onChange={(e) => setIssueSection(e.target.value as CorrectionSectionKey)}
                    className="h-9 text-xs"
                  >
                    {(Object.keys(CORRECTION_SECTION_META) as CorrectionSectionKey[]).map((sec) => (
                      <option key={sec} value={sec}>
                        {CORRECTION_SECTION_META[sec].label}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="issueSeveritySelect">
                    Severity
                  </label>
                  <Select
                    id="issueSeveritySelect"
                    value={issueSeverity}
                    onChange={(e) => setIssueSeverity(e.target.value as CorrectionIssueSeverity)}
                    className="h-9 text-xs"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </Select>
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="issueDescInput">
                  Description
                </label>
                <textarea
                  id="issueDescInput"
                  rows={2}
                  value={issueDescription}
                  onChange={(e) => setIssueDescription(e.target.value)}
                  placeholder="Describe the discrepancy or required correction..."
                  className="w-full rounded-lg border border-[#E5E5EA] bg-white p-2.5 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                />
              </div>
              <Button type="submit" size="sm" variant="default">
                <Plus className="w-3.5 h-3.5" />
                Log Correction Issue
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-[#0071E3]" />
              Tracked Issues ({state.correctionIssues.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 max-h-[320px] overflow-y-auto">
            {state.correctionIssues.length === 0 ? (
              <div className="text-xs text-[#6E6E73] py-6 text-center">
                No manual correction issues logged yet. Add an issue on the left or edit any section directly.
              </div>
            ) : (
              state.correctionIssues.map((issue) => {
                const isOpen = issue.status === 'open' || issue.status === 'in_progress';
                const checkedForSave = selectedResolveIds.includes(issue.id);
                return (
                  <div
                    key={issue.id}
                    className="p-3 rounded-xl border border-[#E5E5EA] bg-white space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-[#1D1D1F]">{issue.title}</div>
                        <div className="text-[11px] text-[#6E6E73]">
                          {CORRECTION_SECTION_META[issue.affectedSection]?.label || issue.affectedSection}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Badge
                          variant={
                            issue.severity === 'critical' || issue.severity === 'high'
                              ? 'destructive'
                              : 'amber'
                          }
                        >
                          {issue.severity}
                        </Badge>
                        <Badge variant={isOpen ? 'amber' : 'emerald'}>
                          {issue.status.replace('_', ' ')}
                        </Badge>
                      </div>
                    </div>
                    {issue.description && (
                      <p className="text-[11px] text-[#475569]">{issue.description}</p>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            navigateToCorrectionSection(issue.affectedSection, issue.fieldHint)
                          }
                        >
                          <ArrowRight className="w-3.5 h-3.5" />
                          Edit Section
                        </Button>
                        {isOpen ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => updateCorrectionIssueStatus(issue.id, 'resolved')}
                          >
                            Mark Resolved
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => updateCorrectionIssueStatus(issue.id, 'open')}
                          >
                            Reopen
                          </Button>
                        )}
                      </div>
                      {isOpen && (
                        <label className="flex items-center gap-1.5 text-[11px] text-[#6E6E73] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checkedForSave}
                            onChange={(e) => {
                              setSelectedResolveIds((prev) =>
                                e.target.checked
                                  ? [...prev, issue.id]
                                  : prev.filter((id) => id !== issue.id)
                              );
                            }}
                          />
                          Resolve on save
                        </label>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      {/* D. Side-by-side Old vs New Value Diff & Save Version */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <History className="w-4 h-4 text-[#0071E3]" />
            Pending Changes &amp; Recalculated Summary
          </CardTitle>
          <CardDescription className="text-xs">
            Recalculated Net Worth: INR {formatINR(state.summary.totalAssetsINR)} ({currencySymbol}
            {formatFC(state.summary.totalAssetsFC)} {currencyCode}) • Annual Income (Excluded): INR{' '}
            {formatINR(state.summary.annualIncomeINR)}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {pendingFieldDiffs.length > 0 ? (
            <div className="overflow-x-auto rounded-lg border border-[#E5E5EA] bg-white">
              <table className="w-full text-xs">
                <thead className="bg-[#F5F5F7] text-[#6E6E73]">
                  <tr>
                    <th className="text-left p-2.5 font-semibold">Field</th>
                    <th className="text-left p-2.5 font-semibold">Old Value</th>
                    <th className="text-left p-2.5 font-semibold">New Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5EA]">
                  {pendingFieldDiffs.map((c) => (
                    <tr key={c.field}>
                      <td className="p-2.5 font-medium text-[#1D1D1F]">{c.label}</td>
                      <td className="p-2.5 text-[#D70015] bg-[#FFECEF]/40 font-mono">{c.previousValue}</td>
                      <td className="p-2.5 text-[#1E7E34] bg-[#EAF7ED]/40 font-mono">{c.newValue}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-xs text-[#6E6E73] p-3 rounded-lg bg-white border border-[#E5E5EA]">
              No unsaved field differences vs v{state.currentVersionNo} yet. Click any section above to edit fields, then return here to save a new version.
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
            <div className="flex-1 space-y-1">
              <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="correctionReasonInput">
                Correction Reason (recorded in Version History &amp; Audit Trail)
              </label>
              <Input
                id="correctionReasonInput"
                value={correctionReason}
                onChange={(e) => setCorrectionReason(e.target.value)}
                placeholder="e.g., Updated passport number and Annexure II bank balance per client statement"
                className="h-9 text-xs"
              />
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="default"
                size="sm"
                disabled={saving}
                onClick={handleRequestSave}
              >
                <Save className="w-4 h-4" />
                {saving ? 'Saving Version...' : `Save Changes as v${state.currentVersionNo + 1}`}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmSaveOpen}
        title="Apply Correction to Approved / Finalized Certificate?"
        description="Saving material corrections will create a new version, preserve the previous version in history, and invalidate prior CA approval so the updated certificate returns for CA review before final export."
        confirmLabel="Confirm & Save New Version"
        onCancel={() => setConfirmSaveOpen(false)}
        onConfirm={() => {
          void executeSaveCorrection();
        }}
      />
    </div>
  );
};
