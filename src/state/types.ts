/**
 * VisaCert Studio - Financial Certificate SaaS
 * Module: Wizard State & Storage Types (SPEC-UI-001, SPEC-DATA-001)
 */

import type {
  CADetailsInput,
  CurrencyDetailsInput,
  StudentVisaClientDetailsInput,
  TouristVisaClientDetailsInput,
  ClientDetailsInput,
} from '../domain/validation/schemas.ts';

import type {
  FinancialSummaryData,
  BaseAnnexureRow,
  CertificateCorrectionIssue,
  CertificateLifecycleStatus,
  CertificateVersionRecord,
  CAReviewDecision,
  CorrectionSectionKey,
  ExchangeRateMetadata,
  FinancialWarning,
} from '../domain/types.ts';

export type WizardStep =
  | 'entry'
  | 'cert_select'
  | 'ca_details'
  | 'currency'
  | 'client'
  | 'annexures'
  | 'preview';

export type CertificateType = 'student_visa' | 'tourist_visa';

export type StorageStatus =
  | 'available'
  | 'quota_exceeded'
  | 'unavailable'
  | 'malformed_recovered';

export interface StorageOperationResult {
  success: boolean;
  status: StorageStatus;
  warning?: string;
}

export interface LoadDraftResult {
  success: boolean;
  status: StorageStatus;
  data?: WizardDraftPayload;
  warning?: string;
}

// ============================================================================
// Financial Annexure Row Models (SPEC-DATA-001 Section 2.4)
// ============================================================================

export interface ImmovablePropertyRow extends BaseAnnexureRow {
  propertyType: string;
  measurement: string;
  address: string;
  heldInNameOf: string;
  relationshipWithApplicant: string;
}

export type BankAccountType = 'fixed_deposit' | 'savings_account' | 'current_account';

export interface BankBalanceRow extends BaseAnnexureRow {
  accountType: BankAccountType;
  bankName: string;
  accountNumber?: string;
}

export type IncomeCategory =
  | 'gross_total_income'
  | 'rental_income'
  | 'salary_income'
  | 'agricultural_income'
  | 'business_profession_income'
  | 'others';

export interface AnnualIncomeRow extends BaseAnnexureRow {
  category: IncomeCategory;
  description?: string;
  earnedBy?: string;
}

export interface EducationLoanRow extends BaseAnnexureRow {
  bankName: string;
  accountNumber: string;
  branch: string;
  loanHeldInNameOf: string;
}

export type FamilySavingsCategory = 'gold' | 'lic_policy' | 'pf_balance' | 'shares' | 'others';

export interface FamilySavingsRow extends BaseAnnexureRow {
  category: FamilySavingsCategory;
  particulars: string;
  goldHeldInName?: string;
  goldQuantityGrams?: string;
  licHeldInName?: string;
  licPolicyNumber?: string;
  licInsurerName?: string;
  pfAccountNumber?: string;
  sharesDetails?: string;
}

export interface AnnexureData {
  immovableProperties: ImmovablePropertyRow[];
  bankBalances: BankBalanceRow[];
  annualIncomes: AnnualIncomeRow[];
  educationLoans: EducationLoanRow[];
  familySavings: FamilySavingsRow[];
}

/**
 * Serializable draft payload saved in sessionStorage (R-STORE-001)
 */
export interface WizardDraftPayload {
  version: string;
  lastSavedAt: string;
  certificateId?: string;
  clientId?: string;
  isDemoProfile?: boolean;
  hasBeenGenerated?: boolean;
  isFinalized?: boolean;
  isExported?: boolean;
  exportMode?: 'draft' | 'final';
  finalizedAt?: string;
  udin?: string;
  activeStep: WizardStep;
  certificateType: CertificateType;
  caDetails: CADetailsInput;
  currencyDetails: CurrencyDetailsInput;
  exchangeRateMeta?: ExchangeRateMetadata;
  studentClientDetails: StudentVisaClientDetailsInput;
  touristClientDetails: TouristVisaClientDetailsInput;
  annexures?: AnnexureData;
  customNotes?: string[];
  reviewDecision?: CAReviewDecision;
  correctionIssues?: CertificateCorrectionIssue[];
  versionHistory?: CertificateVersionRecord[];
  currentVersionNo?: number;
}

/**
 * Wizard state managed in React Context
 */
export interface WizardState {
  certificateId: string;
  clientId: string;
  isDemoProfile: boolean;
  hasBeenGenerated: boolean;
  isFinalized: boolean;
  isExported: boolean;
  finalizedAt?: string;
  lifecycleStatus: CertificateLifecycleStatus;
  activeStep: WizardStep;
  certificateType: CertificateType;
  caDetails: CADetailsInput;
  currencyDetails: CurrencyDetailsInput;
  exchangeRateMeta: ExchangeRateMetadata;
  studentClientDetails: StudentVisaClientDetailsInput;
  touristClientDetails: TouristVisaClientDetailsInput;
  clientDetails: ClientDetailsInput;
  annexures: AnnexureData;
  customNotes?: string[];
  summary: FinancialSummaryData;
  rowConvertedFC: Record<string, number>;
  totalAssetsWords: string;
  annualIncomeWords: string;
  warnings: FinancialWarning[];
  blockingErrorCount: number;
  reviewDecision: CAReviewDecision;
  correctionIssues: CertificateCorrectionIssue[];
  versionHistory: CertificateVersionRecord[];
  currentVersionNo: number;
  correctionModeOpen: boolean;
  activeCorrectionFocus: { section: CorrectionSectionKey; fieldHint?: string } | null;
  storageStatus: StorageStatus;
  storageWarning?: string;
  stepErrors: Record<string, string>;
  isDirty: boolean;
}

export const INITIAL_CA_DETAILS: CADetailsInput = {
  caName: '',
  capacity: 'individual',
  membershipNumber: '',
  firmName: '',
  firmRegistrationNumber: '',
  registeredAddress: '',
  dateOfReport: new Date().toISOString().split('T')[0],
  place: '',
  udin: '',
};

export const INITIAL_CURRENCY_DETAILS: CurrencyDetailsInput = {
  proposedCountryOfVisit: 'United States',
  currencyCode: 'USD',
  currencyName: 'US Dollar',
  currencySymbol: '$',
  exchangeRateINR: 84.5,
  displayFormula: '1 USD = INR 84.50',
};

export const INITIAL_EXCHANGE_RATE_META: ExchangeRateMetadata = {
  currencyCode: 'USD',
  exchangeRateINR: 84.5,
  rateDirection: 'INR_PER_FC',
  effectiveDate: new Date().toISOString().split('T')[0],
  source: 'Manual CA Reference Rate',
  manualOverrideReason: '',
};

export const INITIAL_STUDENT_CLIENT_DETAILS: StudentVisaClientDetailsInput = {
  certificateType: 'student_visa',
  applicantName: '',
  relationshipPrefix: 'S/o',
  relativeName: '',
  residentialAddress: '',
  passportNumber: '',
  educationLoanAvailed: false,
};

export const INITIAL_TOURIST_CLIENT_DETAILS: TouristVisaClientDetailsInput = {
  certificateType: 'tourist_visa',
  applicants: [
    {
      id: 'app-1',
      fullName: '',
      relationshipToInviter: 'Father',
      passportNumber: '',
    },
  ],
  permanentAddress: '',
  inviterName: '',
  inviterGender: 'male',
  inviterForeignAddress: '',
  purposeOfVisit: 'tourist_visa',
  purposeOfVisitOther: '',
  inviterStatus: 'employed',
  employmentDetails: {
    designation: '',
    companyName: '',
    companyAddress: '',
  },
};

export const INITIAL_ANNEXURES: AnnexureData = {
  immovableProperties: [],
  bankBalances: [],
  annualIncomes: [],
  educationLoans: [],
  familySavings: [],
};

export const INITIAL_REVIEW_DECISION: CAReviewDecision = {
  status: 'pending',
  reviewedBy: '',
  notes: '',
  checklistConfirmed: false,
};

export const INITIAL_SUMMARY: FinancialSummaryData = {
  summaryLines: [],
  totalAssetsINR: 0,
  totalAssetsFC: 0,
  loanTotalINR: 0,
  loanTotalFC: 0,
  loanStatus: 'pending_ca_review',
  annualIncomeINR: 0,
  annualIncomeFC: 0,
  roundingDiscrepancy: {
    hasDiscrepancy: false,
    displayedRowsSumFC: 0,
    convertedAggregateFC: 0,
    discrepancyDeltaFC: 0,
    currencyCode: 'USD',
    currencySymbol: '$',
    accountingApprovalStatus: 'unresolved',
    certificateFinalEligibility: 'provisional_only',
  },
};

export const WIZARD_STEP_SEQUENCE: WizardStep[] = [
  'entry',
  'cert_select',
  'ca_details',
  'currency',
  'client',
  'annexures',
  'preview',
];

export const WIZARD_STEP_TITLES: Record<WizardStep, string> = {
  entry: 'Overview & Mode',
  cert_select: 'Certificate Type',
  ca_details: 'CA & Firm Details',
  currency: 'Currency & FX Rate',
  client: 'Client Details',
  annexures: 'Sources of Funds',
  preview: 'Summary & Certificate',
};
