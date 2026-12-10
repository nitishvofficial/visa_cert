/**
 * VisaCert Studio — Financial Domain Types
 * Based on SPEC-DATA-001 and SPEC-CALC-001.
 */

export interface BaseAnnexureRow {
  id: string;
  amountINR: number;
  amountFC: number;
  ownershipPercentage?: number;
  importOrigin?: 'txt_import_unverified';
}

export interface AnnexureSummaryLine {
  slNo: number;
  sourceOfFunds: string;
  amountINR: number;
  amountFC: number;
  referenceAnnexure: string;
}

export type LoanReviewStatus = 'pending_ca_review' | 'included' | 'excluded';
export type AccountingApprovalStatus = 'unresolved' | 'approved';
export type CertificateFinalEligibility = 'provisional_only' | 'final_certified';

export type CertificateLifecycleStatus =
  | 'draft'
  | 'data_complete'
  | 'generated'
  | 'correction_required'
  | 'pending_ca_review'
  | 'approved'
  | 'exported';

export type CorrectionSectionKey =
  | 'applicant_details'
  | 'annexure_1'
  | 'annexure_2'
  | 'annexure_3'
  | 'annexure_4'
  | 'annexure_5'
  | 'currency_fx'
  | 'certificate_notes'
  | 'financial_summary'
  | 'ca_details';

export type CorrectionIssueSeverity = 'low' | 'medium' | 'high' | 'critical';
export type CorrectionIssueStatus = 'open' | 'in_progress' | 'resolved' | 'dismissed';

export interface CertificateCorrectionIssue {
  id: string;
  title: string;
  description: string;
  affectedSection: CorrectionSectionKey;
  severity: CorrectionIssueSeverity;
  status: CorrectionIssueStatus;
  createdBy: string;
  createdAt: string;
  resolvedBy?: string;
  resolvedAt?: string;
  fieldHint?: string;
}

export interface FieldChangeEntry {
  field: string;
  label: string;
  section: CorrectionSectionKey;
  previousValue: string;
  newValue: string;
}

export interface CertificateVersionRecord {
  versionNo: number;
  createdAt: string;
  createdBy: string;
  correctionReason: string;
  changedFields: FieldChangeEntry[];
  validationResult: {
    valid: boolean;
    issues: string[];
  };
  snapshot: Record<string, unknown>;
}

export interface RoundingDiscrepancyInfo {
  hasDiscrepancy: boolean;
  displayedRowsSumFC: number;
  convertedAggregateFC: number;
  discrepancyDeltaFC: number;
  currencyCode: string;
  currencySymbol: string;
  accountingApprovalStatus: AccountingApprovalStatus;
  certificateFinalEligibility: CertificateFinalEligibility;
  warningMessage?: string;
}

export interface FinancialSummaryData {
  summaryLines: AnnexureSummaryLine[];

  // Confirmed Asset Totals (Annexures I + II + V)
  totalAssetsINR: number;
  totalAssetsFC: number;

  // Quarantined Education Loan (Annexure IV) per R-LOAN-001
  loanTotalINR: number;
  loanTotalFC: number;
  loanStatus: LoanReviewStatus;

  // Annual Income Totals (Annexure III) per R-INC-001 (Strictly Separated)
  annualIncomeINR: number;
  annualIncomeFC: number;

  // Subtotal Rounding Discrepancy Tracking per UNRES-ROUND-001
  roundingDiscrepancy: RoundingDiscrepancyInfo;
}

export interface CurrencyConfig {
  currencyCode: string;
  currencySymbol: string;
  exchangeRateINR: number | string;
}

export interface AnnexureRowAmountInput {
  id?: string;
  amountINR: number;
  ownershipPercentage?: number;
}

export interface AnnexureInputCollection {
  immovableProperties: Array<AnnexureRowAmountInput>;
  bankBalances: Array<AnnexureRowAmountInput>;
  familySavings: Array<AnnexureRowAmountInput>;
  annualIncomes: Array<AnnexureRowAmountInput>;
  educationLoans?: Array<AnnexureRowAmountInput>;
  isEducationLoanAvailed?: boolean;
}

export type WarningSeverity = 'info' | 'warning' | 'blocking';

export interface FinancialWarning {
  id: string;
  code: string;
  severity: WarningSeverity;
  category:
    | 'missing_value'
    | 'invalid_amount'
    | 'missing_evidence'
    | 'ownership'
    | 'exchange_rate'
    | 'duplicate'
    | 'rounding'
    | 'accounting_rule';
  message: string;
  annexureRef?: string;
  rowId?: string;
}

export interface ExchangeRateMetadata {
  currencyCode: string;
  exchangeRateINR: number;
  rateDirection: 'INR_PER_FC';
  effectiveDate: string;
  source: string;
  manualOverrideReason?: string;
}

export type EvidenceCategory =
  | 'property_document'
  | 'valuation_report'
  | 'bank_statement'
  | 'balance_certificate'
  | 'itr'
  | 'salary_certificate'
  | 'income_statement'
  | 'loan_sanction_letter'
  | 'loan_statement'
  | 'fd_statement'
  | 'investment_statement';

export type EvidenceStatus =
  | 'missing'
  | 'pending_verification'
  | 'verified'
  | 'rejected';

export interface EvidenceRecord {
  id: string;
  certificateId: string;
  annexureKey:
    | 'immovableProperties'
    | 'bankBalances'
    | 'annualIncomes'
    | 'educationLoans'
    | 'familySavings';
  annexureRowId: string;
  documentName: string;
  documentCategory: EvidenceCategory;
  mimeType: string;
  fileSizeBytes: number;
  uploadDate: string;
  verificationStatus: EvidenceStatus;
  caRemarks: string;
  hasBinaryBlob?: boolean;
  storageBackend?: 's3' | 'indexeddb';
  s3Key?: string;
}

export interface CAReviewDecision {
  status: 'pending' | 'approved' | 'correction_requested';
  reviewedBy: string;
  reviewedAt?: string;
  notes: string;
  checklistConfirmed: boolean;
  statutoryWordingStatus?: 'not_reviewed' | 'changes_pending' | 'confirmed';
  statutoryWordingConfirmed?: boolean;
  roundingPolicyConfirmed?: boolean;
  fxDateConfirmed?: boolean;
  documentWaiverAuthorized?: boolean;
  documentWaiverReason?: string;
}

export interface BackendApprovalEligibility {
  eligible: boolean;
  current_status: CertificateLifecycleStatus;
  allowed_actions: string[];
  blockers: Array<{ code: string; category: string; message: string }>;
  warnings: Array<{ code: string; category: string; message: string }>;
  required_confirmations: {
    checklistConfirmed: boolean;
    statutoryWordingStatus: 'not_reviewed' | 'changes_pending' | 'confirmed';
    statutoryWordingConfirmed: boolean;
    roundingPolicyConfirmed: boolean;
    roundingPolicy: string;
    fxDateStatus: 'aligned' | 'future_fx_pending_confirmation' | 'future_fx_confirmed';
    fxDateConfirmed: boolean;
    documentWaiverAuthorized: boolean;
    documentWaiverReason: string;
  };
  rounding_summary: {
    has_discrepancy: boolean;
    displayed_rows_sum_fc: number;
    converted_aggregate_fc: number;
    discrepancy_delta_fc: number;
    provisional_total_fc: number;
    confirmed_total_fc: number | null;
    policy: string;
  };
  fx_date_check: {
    report_date: string;
    fx_effective_date: string;
    is_future_fx: boolean;
    rule_mode: string;
    confirmed: boolean;
  };
  supporting_documents: Array<{
    annexureKey: string;
    payloadKey?: string;
    annexureLabel: string;
    rowId: string;
    label: string;
    status: 'reviewed_by_ca' | 'uploaded_available' | 'missing' | 'waived';
    evidenceStatus?: 'evidence_missing' | 'uploaded' | 'pending_verification' | 'verified' | 'rejected' | 'waived';
    requiredEvidenceLabel?: string;
    recommendedCategories?: string[];
    defaultCategory?: string;
    documentCount: number;
    linkedDocuments?: Array<{
      id: string;
      annexureKey: string;
      annexureRowId: string;
      fileName: string;
      documentCategory: string;
      verificationStatus: string;
      caRemarks: string;
      uploadConfirmedAt: string | null;
    }>;
    waiverReason: string;
  }>;
  missing_document_count: number;
  open_issues_count: number;
  persisted_review_decision: Partial<CAReviewDecision>;
}

export interface AuditEvent {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  entityType: 'client' | 'certificate' | 'financial_row' | 'exchange_rate' | 'evidence' | 'review';
  entityId: string;
  summary: string;
}
