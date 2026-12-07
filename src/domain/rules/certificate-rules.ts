/**
 * VisaCert Studio — Domain Rules, Country/Currency Catalog & Lifecycle Guards
 */

import type {
  CAReviewDecision,
  CertificateLifecycleStatus,
  FinancialWarning,
  RoundingDiscrepancyInfo,
} from '../types.ts';
import {
  CADetailsSchema,
  CurrencyDetailsSchema,
  StudentVisaClientDetailsSchema,
  TouristVisaClientDetailsSchema,
  validateIcaiUdin,
  type CADetailsInput,
  type CurrencyDetailsInput,
  type StudentVisaClientDetailsInput,
  type TouristVisaClientDetailsInput,
} from '../validation/schemas.ts';

export interface CountryCurrencyOption {
  country: string;
  currencyCode: string;
  currencyName: string;
  currencySymbol: string;
  indicativeRateINR: number;
}

/**
 * Offline country-to-currency catalog (REC-SEEDS-001).
 * Rates are purely indicative starter placeholders; CA must confirm actual RBI/SBI TT rate.
 */
export const COUNTRY_CURRENCY_CATALOG: CountryCurrencyOption[] = [
  { country: 'United States', currencyCode: 'USD', currencyName: 'US Dollar', currencySymbol: '$', indicativeRateINR: 84.50 },
  { country: 'United Kingdom', currencyCode: 'GBP', currencyName: 'British Pound', currencySymbol: '£', indicativeRateINR: 108.20 },
  { country: 'Germany', currencyCode: 'EUR', currencyName: 'Euro', currencySymbol: '€', indicativeRateINR: 91.80 },
  { country: 'France', currencyCode: 'EUR', currencyName: 'Euro', currencySymbol: '€', indicativeRateINR: 91.80 },
  { country: 'Ireland', currencyCode: 'EUR', currencyName: 'Euro', currencySymbol: '€', indicativeRateINR: 91.80 },
  { country: 'Netherlands', currencyCode: 'EUR', currencyName: 'Euro', currencySymbol: '€', indicativeRateINR: 91.80 },
  { country: 'Italy', currencyCode: 'EUR', currencyName: 'Euro', currencySymbol: '€', indicativeRateINR: 91.80 },
  { country: 'Canada', currencyCode: 'CAD', currencyName: 'Canadian Dollar', currencySymbol: 'C$', indicativeRateINR: 61.75 },
  { country: 'Australia', currencyCode: 'AUD', currencyName: 'Australian Dollar', currencySymbol: 'A$', indicativeRateINR: 54.80 },
  { country: 'New Zealand', currencyCode: 'NZD', currencyName: 'New Zealand Dollar', currencySymbol: 'NZ$', indicativeRateINR: 50.40 },
  { country: 'Singapore', currencyCode: 'SGD', currencyName: 'Singapore Dollar', currencySymbol: 'S$', indicativeRateINR: 63.10 },
  { country: 'India', currencyCode: 'INR', currencyName: 'Indian Rupee', currencySymbol: '₹', indicativeRateINR: 1.00 },
];

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return safe.toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

export function formatFC(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function describeINRScale(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '';
  if (amount >= 10000000) {
    return `${(amount / 10000000).toFixed(2)} Cr`;
  }
  if (amount >= 100000) {
    return `${(amount / 100000).toFixed(2)} Lakhs`;
  }
  return '';
}

export interface ApprovalEligibilityResult {
  isDataComplete: boolean;
  canApprove: boolean;
  validationIssues: string[];
  blockingCalculationIssues: string[];
}

/**
 * Evaluates whether a certificate draft satisfies all schema and calculation gates
 * before a CA can explicitly approve it.
 */
export function evaluateApprovalEligibility(params: {
  certificateType: 'student_visa' | 'tourist_visa';
  caDetails: CADetailsInput;
  currencyDetails: CurrencyDetailsInput;
  studentClientDetails: StudentVisaClientDetailsInput;
  touristClientDetails: TouristVisaClientDetailsInput;
  totalAssetsINR: number;
  warnings: FinancialWarning[];
  roundingDiscrepancy?: RoundingDiscrepancyInfo;
  review?: CAReviewDecision;
  openCorrectionIssuesCount?: number;
  hasFutureFxDate?: boolean;
}): ApprovalEligibilityResult {
  const validationIssues: string[] = [];

  const caRes = CADetailsSchema.safeParse(params.caDetails);
  if (!caRes.success) {
    caRes.error.issues.forEach((i) => validationIssues.push(`CA Details: ${i.message}`));
  }

  const curRes = CurrencyDetailsSchema.safeParse(params.currencyDetails);
  if (!curRes.success) {
    curRes.error.issues.forEach((i) => validationIssues.push(`Currency: ${i.message}`));
  }

  if (params.certificateType === 'student_visa') {
    const cliRes = StudentVisaClientDetailsSchema.safeParse(params.studentClientDetails);
    if (!cliRes.success) {
      cliRes.error.issues.forEach((i) => validationIssues.push(`Student Client: ${i.message}`));
    }
  } else {
    const cliRes = TouristVisaClientDetailsSchema.safeParse(params.touristClientDetails);
    if (!cliRes.success) {
      cliRes.error.issues.forEach((i) => validationIssues.push(`Tourist Client: ${i.message}`));
    }
  }

  const blockingCalculationIssues = params.warnings
    .filter((w) => w.severity === 'blocking')
    .map((w) => w.message);

  if (params.roundingDiscrepancy?.hasDiscrepancy && params.review?.roundingPolicyConfirmed !== true) {
    blockingCalculationIssues.push(
      `Unresolved subtotal rounding discrepancy (UNRES-ROUND-001): row sum differs from aggregate total by ${params.roundingDiscrepancy.currencySymbol}${params.roundingDiscrepancy.discrepancyDeltaFC.toFixed(2)} ${params.roundingDiscrepancy.currencyCode}. Confirm the rounding policy before CA approval.`
    );
  }

  if (params.hasFutureFxDate && params.review?.fxDateConfirmed !== true) {
    blockingCalculationIssues.push(
      'FX effective date is later than Certificate Report Date. Explicit CA FX-date confirmation is required before approval.'
    );
  }

  if ((params.openCorrectionIssuesCount ?? 0) > 0) {
    blockingCalculationIssues.push(
      `${params.openCorrectionIssuesCount} open correction issue(s) must be resolved before CA approval.`
    );
  }

  const isDataComplete = validationIssues.length === 0 && params.totalAssetsINR > 0;
  const canApprove = isDataComplete && blockingCalculationIssues.length === 0;

  return {
    isDataComplete,
    canApprove,
    validationIssues,
    blockingCalculationIssues,
  };
}

export interface FinalExportEligibilityResult {
  allowed: boolean;
  issues: string[];
  mandatoryBlockers: string[];
  warnings: string[];
  optionalDocuments: string[];
  normalizedUdin?: string;
}

/**
 * Evaluates whether a certificate may be finalized/exported as a FINAL certificate.
 * Draft previews/exports remain allowed without UDIN; Final export strictly requires CA approval,
 * confirmed checklist & statutory wording, confirmed rounding policy (if discrepancy exists), and valid 18-char UDIN syntax.
 */
export function evaluateFinalExportEligibility(params: {
  certificateType: 'student_visa' | 'tourist_visa';
  caDetails: CADetailsInput;
  currencyDetails: CurrencyDetailsInput;
  studentClientDetails: StudentVisaClientDetailsInput;
  touristClientDetails: TouristVisaClientDetailsInput;
  totalAssetsINR: number;
  warnings: FinancialWarning[];
  review: CAReviewDecision;
  roundingDiscrepancy?: RoundingDiscrepancyInfo;
  openCorrectionIssuesCount?: number;
  uploadedDocumentsCount?: number;
}): FinalExportEligibilityResult {
  const mandatoryBlockers: string[] = [];
  const udinRes = validateIcaiUdin(params.caDetails.udin, params.caDetails.membershipNumber);
  if (!udinRes.valid && udinRes.message) {
    mandatoryBlockers.push(`${udinRes.message} (Syntax check only — does not verify ICAI portal registration.)`);
  }

  const approvalRes = evaluateApprovalEligibility({
    certificateType: params.certificateType,
    caDetails: params.caDetails,
    currencyDetails: params.currencyDetails,
    studentClientDetails: params.studentClientDetails,
    touristClientDetails: params.touristClientDetails,
    totalAssetsINR: params.totalAssetsINR,
    warnings: params.warnings,
    roundingDiscrepancy: params.roundingDiscrepancy,
    review: params.review,
    openCorrectionIssuesCount: params.openCorrectionIssuesCount,
  });
  mandatoryBlockers.push(...approvalRes.validationIssues, ...approvalRes.blockingCalculationIssues);

  if (params.review.status !== 'approved') {
    mandatoryBlockers.push('Certificate must be explicitly CA-approved in Review & Approval before final export.');
  }

  if (params.review.checklistConfirmed !== true) {
    mandatoryBlockers.push('CA review checklist confirmation is required before final export.');
  }

  if (params.review.statutoryWordingConfirmed !== true) {
    mandatoryBlockers.push(
      'Statutory wording adaptation ([ADAPTATION - PENDING CA APPROVAL per UNRES-NOTE-001 / UNRES-NOTE-002]) must be explicitly confirmed by a CA.'
    );
  }

  const warnings = params.warnings
    .filter((w) => w.severity !== 'blocking')
    .map((w) => w.message);

  if (params.roundingDiscrepancy?.hasDiscrepancy && params.review.roundingPolicyConfirmed === true) {
    warnings.push(
      `Subtotal rounding delta (${params.roundingDiscrepancy.currencySymbol}${params.roundingDiscrepancy.discrepancyDeltaFC.toFixed(2)} ${params.roundingDiscrepancy.currencyCode}) disclosed under CA-confirmed rounding policy.`
    );
  }

  const optionalDocuments: string[] = [];
  if ((params.uploadedDocumentsCount ?? 0) === 0) {
    optionalDocuments.push(
      'No supporting evidence files uploaded yet (optional unless required by CA engagement policy).'
    );
  }

  return {
    allowed: mandatoryBlockers.length === 0 && Boolean(udinRes.normalized),
    issues: mandatoryBlockers,
    mandatoryBlockers,
    warnings,
    optionalDocuments,
    normalizedUdin: udinRes.normalized,
  };
}

/**
 * Derives explicit lifecycle status from completion, CA review decision, correction state, and export state.
 * Completing the wizard or generating a draft PDF NEVER auto-approves a certificate.
 * Incomplete mandatory CA confirmations (checklist, statutory wording, rounding policy) downgrade 'approved' to 'pending_ca_review'.
 */
export function determineCertificateStatus(params: {
  isDataComplete: boolean;
  review: CAReviewDecision;
  hasBeenGenerated: boolean;
  isExported?: boolean;
  hasCorrectionRequest?: boolean;
  openCorrectionIssuesCount?: number;
  hasRoundingDiscrepancy?: boolean;
  hasFutureFxDate?: boolean;
}): CertificateLifecycleStatus {
  if (params.hasCorrectionRequest || (params.openCorrectionIssuesCount ?? 0) > 0) {
    return 'correction_required';
  }
  const hasCompleteCaConfirmations =
    params.review.checklistConfirmed === true &&
    params.review.statutoryWordingConfirmed === true &&
    (!params.hasRoundingDiscrepancy || params.review.roundingPolicyConfirmed === true) &&
    (!params.hasFutureFxDate || params.review.fxDateConfirmed === true);

  if (params.review.status === 'approved' && params.isDataComplete) {
    if (!hasCompleteCaConfirmations) {
      return 'pending_ca_review';
    }
    if (params.isExported) return 'exported';
    return params.hasBeenGenerated ? 'generated' : 'approved';
  }
  if (params.hasBeenGenerated) {
    return 'generated';
  }
  if (params.review.status === 'correction_requested') {
    return 'pending_ca_review';
  }
  if (params.isDataComplete) {
    return 'data_complete';
  }
  return 'draft';
}

export const CERTIFICATE_STATUS_LABELS: Record<CertificateLifecycleStatus, string> = {
  draft: 'Draft',
  data_complete: 'Data Complete',
  generated: 'Generated',
  correction_required: 'Correction Required',
  pending_ca_review: 'Under CA Review',
  approved: 'Approved by CA',
  exported: 'Exported',
};
