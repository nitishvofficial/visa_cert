/**
 * VisaCert Studio — Local Document Extraction / Structured TXT Import Adapter
 * Strictly client-side (zero external AI APIs or remote document uploads).
 * Parses local CSV / text / structured UTF-8 .txt statements into candidate annexure rows
 * that MUST be explicitly reviewed and confirmed by the CA before insertion.
 */

import {
  AnnualIncomeImportSchema,
  BankBalanceImportSchema,
  EducationLoanImportSchema,
  FamilySavingsImportSchema,
  ImmovablePropertyImportSchema,
} from '../../domain/validation/schemas.ts';
import type {
  AnnexureData,
  AnnualIncomeRow,
  BankAccountType,
  FamilySavingsCategory,
  IncomeCategory,
} from '../../state/types.ts';

export type ImportTargetAnnexure =
  | 'immovableProperties'
  | 'bankBalances'
  | 'annualIncomes'
  | 'educationLoans'
  | 'familySavings';

export interface StructuredImportedCandidate {
  id: string;
  targetAnnexure: ImportTargetAnnexure;
  primaryLabel: string;
  secondaryDetail: string;
  amountINR: number | null;
  ownershipPercentage?: number;
  fields: Record<string, string>;
  warnings: string[];
  validationErrors: string[];
  isAmbiguous: boolean;
  isDuplicate: boolean;
  selected: boolean;
  importOrigin: 'txt_import_unverified';
  rawBlock: string;
}

export interface StructuredTxtImportResult {
  ok: boolean;
  fatalError?: string;
  sourceFileName: string;
  parsedAt: string;
  candidates: StructuredImportedCandidate[];
  globalWarnings: string[];
  requiresCAConfirmation: true;
  disclaimer: string;
}

export const MAX_TXT_IMPORT_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_IMPORT_BLOCKS = 250;

const UNSAFE_PAYLOAD_PATTERNS = [
  /<\s*script\b/i,
  /<\s*iframe\b/i,
  /javascript\s*:/i,
  /vbscript\s*:/i,
  /\bonerror\s*=/i,
  /\bonload\s*=/i,
  /(?:^|\n)\s*=\s*(?:cmd|powershell|shell|hyperlink|system)\b/i,
];

/** Validate and UTF-8 decode a browser or buffer payload for `.txt` import cleanly. */
export function validateAndDecodeTxtBytes(params: {
  fileName: string;
  mimeType?: string;
  bytes: ArrayBuffer | Uint8Array;
}): { ok: true; text: string } | { ok: false; error: string } {
  const name = params.fileName.trim();
  const lowerExt = (name.includes('.') ? name.split('.').pop() || '' : '').toLowerCase();
  if (lowerExt !== 'txt') {
    return {
      ok: false,
      error: `Unsupported file format ".${lowerExt || 'unknown'}". Only UTF-8 .txt files are supported for local text import.`,
    };
  }

  const mime = (params.mimeType || '').trim().toLowerCase();
  if (mime && mime !== 'text/plain' && mime !== 'application/octet-stream') {
    return {
      ok: false,
      error: `Unsupported MIME type "${mime}". Expected plain UTF-8 text (.txt).`,
    };
  }

  const view = params.bytes instanceof Uint8Array ? params.bytes : new Uint8Array(params.bytes);
  if (view.byteLength === 0) {
    return { ok: false, error: 'Selected .txt file is empty.' };
  }
  if (view.byteLength > MAX_TXT_IMPORT_BYTES) {
    return { ok: false, error: 'Selected .txt file exceeds the 2 MB limit.' };
  }

  // Reject common binary magic headers (PDF, ZIP/XLSX, EXE/MZ, PNG, JPEG)
  if (
    (view[0] === 0x25 && view[1] === 0x50 && view[2] === 0x44 && view[3] === 0x46) || // %PDF
    (view[0] === 0x50 && view[1] === 0x4b) || // ZIP/XLSX
    (view[0] === 0x4d && view[1] === 0x5a) || // MZ/EXE
    view.includes(0x00)
  ) {
    return {
      ok: false,
      error: 'Invalid .txt file: binary content detected rather than plain UTF-8 text.',
    };
  }

  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    const text = decoder.decode(view).replace(/^\uFEFF/, '');
    return { ok: true, text };
  } catch {
    return {
      ok: false,
      error: 'Unable to decode file as valid UTF-8 text. Save the file with UTF-8 encoding and try again.',
    };
  }
}

function normalizeSectionToken(raw: string): ImportTargetAnnexure | null {
  const s = raw.trim().toLowerCase();
  if (/annexure\s*(?:1|i)\b|immovable\s*propert/.test(s)) return 'immovableProperties';
  if (/annexure\s*(?:2|ii)\b|bank\s*balance|deposit/.test(s)) return 'bankBalances';
  if (/annexure\s*(?:3|iii)\b|annual\s*(?:family\s*)?income/.test(s)) return 'annualIncomes';
  if (/annexure\s*(?:4|iv)\b|education\s*loan/.test(s)) return 'educationLoans';
  if (/annexure\s*(?:5|v)\b|family\s*saving|investment|gold|lic|pf/.test(s)) return 'familySavings';
  return null;
}

const IGNORED_SECTION_PATTERNS = [
  /^(?:warning|important|caution|disclaimer|notices?)$/i,
  /^certificate\s+details$/i,
  /^(?:client|applicant|sponsor)(?:\s*\/\s*(?:client|applicant|sponsor))?(?:\s+details)?$/i,
  /^expected\s+(?:calculation|qa)\s+checks$/i,
  /^(?:calculation|qa|summary|verification)\s+checks$/i,
  /^(?:importer\s+expectations|import\s+(?:expectations|test\s+notes|instructions|notes))$/i,
  /^(?:instructions|notes)$/i,
  /^end\s+of\b/i,
];

function isIgnoredSectionHeader(rawLine: string): boolean {
  const cleaned = rawLine
    .trim()
    .replace(/^[#/[\]]+|[\]]+$/g, '')
    .replace(/[:\-–—]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return false;
  return IGNORED_SECTION_PATTERNS.some((pattern) => pattern.test(cleaned));
}

function parseAnnexureSectionHeader(rawLine: string): ImportTargetAnnexure | null {
  const trimmed = rawLine.trim();
  if (!trimmed) return null;

  const isCommentedOrBracketed =
    trimmed.startsWith('#') || trimmed.startsWith('//') || /^\[[^\]]+\]$/.test(trimmed);
  const stripped = trimmed.replace(/^[#/[\]]+|[\]]+$/g, '').trim();

  // Reject summary/check lines such as "Annexure I Total INR: 6000000" or "Annexure IV Education Loan: Not enabled"
  if (/\b(?:total|expected|excluded|not\s+enabled|summary)\b/i.test(stripped)) {
    return null;
  }

  if (isCommentedOrBracketed) {
    return normalizeSectionToken(stripped);
  }

  const headerMatch = stripped.match(
    /^annexure\s*(1|2|3|4|5|i{1,3}|iv|v)\b(?:\s*[-–—:]\s*(.*))?$/i
  );
  if (!headerMatch) {
    return null;
  }

  const trailing = (headerMatch[2] || '').trim();
  if (/^(?:INR|Rs\.?|₹)?\s*-?[\d,.]+/i.test(trailing)) {
    return null;
  }

  return normalizeSectionToken(stripped);
}

function isEntryMarkerLine(rawLine: string): { isMarker: boolean; trailing: string } {
  const m = rawLine.trim().match(/^(?:entry|item|record|row)\s*#?\s*\d+\s*[:.-]?\s*(.*)$/i);
  if (!m) return { isMarker: false, trailing: '' };
  return { isMarker: true, trailing: (m[1] || '').trim() };
}

function isNegativeLoanFlag(raw: string | undefined): boolean {
  if (!raw) return false;
  return /^(?:no|false|none|nil|n\/a|na|not\s+enabled|not\s+availed|not\s+applicable|no\s+loan|0)\.?$/i.test(
    raw.trim()
  );
}

function isPositiveLoanFlag(raw: string | undefined): boolean {
  if (!raw) return false;
  return /^(?:yes|true|availed|enabled|1)\.?$/i.test(raw.trim());
}

function isNoLoanDescriptionLine(rawLine: string): boolean {
  return /^(?:no\s+(?:education\s+)?loan(?:\s+entry|\s+records?)?(?:\s+supplied|\s+availed|\s+taken)?|none|nil|n\/a|not\s+applicable|not\s+enabled)\.?$/i.test(
    rawLine.trim()
  );
}

function normalizeRelationshipLabel(raw: string | undefined): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  switch (trimmed.toLowerCase()) {
    case 'self':
      return 'Self';
    case 'father':
      return 'Father';
    case 'mother':
      return 'Mother';
    case 'spouse':
      return 'Spouse';
    case 'other':
      return 'Other';
    default:
      return trimmed;
  }
}

function parseAmountNumeric(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/^(?:INR|Rs\.?|₹)\s*/i, '')
    .replace(/\s*(?:INR|\/-)\s*$/i, '')
    .replace(/,/g, '')
    .trim();
  if (!/^-?\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function parseOwnershipNumeric(raw: string | undefined): { value?: number; invalid?: string } {
  if (!raw || !raw.trim()) return { value: undefined };
  const cleaned = raw.replace(/%/g, '').trim();
  if (!/^-?\d+(?:\.\d+)?$/.test(cleaned)) {
    return { invalid: `Ambiguous ownership share "${raw}". Enter a numeric percentage (1–100).` };
  }
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0 || num > 100) {
    return { invalid: `Invalid ownership share "${raw}". Ownership share must be > 0 and <= 100.` };
  }
  return { value: num };
}

function normalizeBankAccountType(raw: string | undefined): {
  value: BankAccountType;
  ambiguous: boolean;
} {
  const s = (raw || '').trim().toLowerCase();
  if (!s) return { value: 'savings_account', ambiguous: true };
  if (s.includes('fd') || s.includes('fixed') || s.includes('term')) {
    return { value: 'fixed_deposit', ambiguous: false };
  }
  if (s.includes('current')) return { value: 'current_account', ambiguous: false };
  if (s.includes('saving')) return { value: 'savings_account', ambiguous: false };
  return { value: 'savings_account', ambiguous: true };
}

function normalizeIncomeCategory(raw: string | undefined): {
  value: IncomeCategory;
  ambiguous: boolean;
} {
  const s = (raw || '').trim().toLowerCase();
  if (!s) return { value: 'others', ambiguous: true };
  if (s.includes('salary')) return { value: 'salary_income', ambiguous: false };
  if (s.includes('gross')) return { value: 'gross_total_income', ambiguous: false };
  if (s.includes('rent')) return { value: 'rental_income', ambiguous: false };
  if (s.includes('agri')) return { value: 'agricultural_income', ambiguous: false };
  if (s.includes('business') || s.includes('profession')) {
    return { value: 'business_profession_income', ambiguous: false };
  }
  if (s.includes('other')) return { value: 'others', ambiguous: false };
  return { value: 'others', ambiguous: true };
}

function normalizeFamilyCategory(raw: string | undefined): {
  value: FamilySavingsCategory;
  ambiguous: boolean;
} {
  const s = (raw || '').trim().toLowerCase();
  if (!s) return { value: 'others', ambiguous: true };
  if (s.includes('gold') || s.includes('jewel')) return { value: 'gold', ambiguous: false };
  if (s.includes('lic') || s.includes('insurance') || s.includes('policy')) {
    return { value: 'lic_policy', ambiguous: false };
  }
  if (s.includes('pf') || s.includes('epf') || s.includes('ppf') || s.includes('provident')) {
    return { value: 'pf_balance', ambiguous: false };
  }
  if (s.includes('share') || s.includes('equity') || s.includes('mutual') || s.includes('mf')) {
    return { value: 'shares', ambiguous: false };
  }
  if (s.includes('other')) return { value: 'others', ambiguous: false };
  return { value: 'others', ambiguous: true };
}

function normalizeFieldKey(rawKey: string): string {
  return rawKey.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

function mapKeyAlias(normKey: string): string {
  switch (normKey) {
    case 'annexure':
    case 'section':
    case 'type':
      return 'section';
    case 'property_type':
      return 'propertyType';
    case 'measurement':
    case 'area':
      return 'measurement';
    case 'address':
    case 'location':
    case 'property_address':
      return 'address';
    case 'held_in_name_of':
    case 'owner':
    case 'owner_name':
    case 'held_in':
      return 'heldInNameOf';
    case 'relationship':
    case 'relationship_with_applicant':
      return 'relationshipWithApplicant';
    case 'ownership_share':
    case 'share':
    case 'share_pct':
    case 'ownership_percentage':
    case 'ownership':
      return 'ownershipShare';
    case 'amount_inr':
    case 'amount':
    case 'annual_amount':
    case 'annual_amount_inr':
    case 'valuation_inr':
    case 'balance_inr':
    case 'balance':
    case 'value_inr':
    case 'loan_amount':
    case 'loan_amount_inr':
    case 'sanctioned_amount':
    case 'sanctioned_amount_inr':
    case 'market_value':
    case 'market_value_inr':
      return 'amountINR';
    case 'account_type':
      return 'accountType';
    case 'bank_name':
    case 'bank':
      return 'bankName';
    case 'account_fdr_reference':
    case 'account_fdr_ref':
    case 'account_or_fdr_reference':
    case 'account_fdr_number':
    case 'account_fdr_no':
    case 'fdr_reference':
    case 'fdr_ref':
    case 'fdr_number':
    case 'fdr_no':
    case 'account_reference':
    case 'account_ref':
    case 'account_number':
    case 'account_no':
    case 'loan_account_number':
    case 'loan_account_reference':
    case 'loan_account_ref':
    case 'loan_reference':
    case 'loan_ref':
      return 'accountNumber';
    case 'branch':
      return 'branch';
    case 'loan_held_in_name_of':
    case 'borrower':
      return 'loanHeldInNameOf';
    case 'education_loan_facility':
    case 'loan_facility':
    case 'education_loan_availed':
    case 'loan_availed':
    case 'education_loan_enabled':
    case 'education_loan':
      return 'educationLoanFacility';
    case 'income_category':
      return 'incomeCategory';
    case 'earned_by':
      return 'earnedBy';
    case 'description':
    case 'remarks':
      return 'description';
    case 'asset_category':
    case 'category':
      return 'assetCategory';
    case 'particulars':
      return 'particulars';
    default:
      return normKey;
  }
}

export function validateStructuredCandidateWithZod(
  candidate: StructuredImportedCandidate
): string[] {
  const errors: string[] = [];
  const amt = candidate.amountINR ?? -1;

  if (candidate.amountINR === null) {
    errors.push('Missing or non-numeric Amount INR.');
    return errors;
  }

  if (candidate.targetAnnexure === 'immovableProperties') {
    const res = ImmovablePropertyImportSchema.safeParse({
      propertyType: candidate.fields.propertyType || candidate.primaryLabel || '',
      measurement: candidate.fields.measurement || '',
      address: candidate.fields.address || '',
      heldInNameOf: candidate.fields.heldInNameOf || '',
      relationshipWithApplicant: candidate.fields.relationshipWithApplicant || '',
      ownershipPercentage: candidate.ownershipPercentage,
      amountINR: amt,
    });
    if (!res.success) {
      res.error.issues.forEach((i) => errors.push(i.message));
    }
  } else if (candidate.targetAnnexure === 'bankBalances') {
    const res = BankBalanceImportSchema.safeParse({
      accountType: normalizeBankAccountType(candidate.fields.accountType).value,
      bankName: candidate.fields.bankName || candidate.primaryLabel || '',
      accountNumber: candidate.fields.accountNumber || '',
      ownershipPercentage: candidate.ownershipPercentage,
      amountINR: amt,
    });
    if (!res.success) {
      res.error.issues.forEach((i) => errors.push(i.message));
    }
  } else if (candidate.targetAnnexure === 'annualIncomes') {
    const res = AnnualIncomeImportSchema.safeParse({
      category: normalizeIncomeCategory(candidate.fields.incomeCategory || candidate.fields.assetCategory).value,
      earnedBy: candidate.fields.earnedBy || candidate.primaryLabel || '',
      description: candidate.fields.description || '',
      amountINR: amt,
    });
    if (!res.success) {
      res.error.issues.forEach((i) => errors.push(i.message));
    }
  } else if (candidate.targetAnnexure === 'educationLoans') {
    const res = EducationLoanImportSchema.safeParse({
      bankName: candidate.fields.bankName || candidate.primaryLabel || '',
      accountNumber: candidate.fields.accountNumber || '',
      branch: candidate.fields.branch || '',
      loanHeldInNameOf: candidate.fields.loanHeldInNameOf || candidate.fields.heldInNameOf || '',
      amountINR: amt,
    });
    if (!res.success) {
      res.error.issues.forEach((i) => errors.push(i.message));
    }
  } else {
    const res = FamilySavingsImportSchema.safeParse({
      category: normalizeFamilyCategory(candidate.fields.assetCategory).value,
      particulars: candidate.fields.particulars || candidate.primaryLabel || '',
      ownershipPercentage: candidate.ownershipPercentage,
      amountINR: amt,
    });
    if (!res.success) {
      res.error.issues.forEach((i) => errors.push(i.message));
    }
  }

  return errors;
}

const NON_ANNEXURE_METADATA_KEYS = new Set([
  'certificate_type',
  'applicant_name',
  'additional_applicant_name',
  'inviter_name',
  'sponsor_name',
  'relationship_to_applicant',
  'reporting_currency',
  'manual_exchange_rate',
  'exchange_rate',
  'exchange_rate_source',
  'exchange_rate_effective_date',
]);

const SCHEMA_SUPPORTED_KEYS: Record<ImportTargetAnnexure, Set<string>> = {
  immovableProperties: new Set([
    'section',
    'propertyType',
    'measurement',
    'address',
    'heldInNameOf',
    'relationshipWithApplicant',
    'ownershipShare',
    'amountINR',
  ]),
  bankBalances: new Set([
    'section',
    'accountType',
    'bankName',
    'accountNumber',
    'ownershipShare',
    'amountINR',
  ]),
  annualIncomes: new Set([
    'section',
    'incomeCategory',
    'assetCategory',
    'earnedBy',
    'description',
    'amountINR',
  ]),
  educationLoans: new Set([
    'section',
    'educationLoanFacility',
    'bankName',
    'accountNumber',
    'branch',
    'loanHeldInNameOf',
    'heldInNameOf',
    'amountINR',
  ]),
  familySavings: new Set([
    'section',
    'assetCategory',
    'particulars',
    'heldInNameOf',
    'ownershipShare',
    'amountINR',
  ]),
};

function hasMeaningfulIdentifyingField(
  target: ImportTargetAnnexure | null,
  f: Record<string, string>
): boolean {
  if (f.propertyType || f.measurement || f.address) return true;
  if (f.bankName || f.accountType || f.accountNumber || f.branch || f.loanHeldInNameOf) return true;
  if (f.incomeCategory || f.earnedBy || f.description) return true;
  if (f.assetCategory || f.particulars) return true;
  if (target && (f.heldInNameOf || f.relationshipWithApplicant)) return true;
  return false;
}

export function candidateFingerprint(
  target: ImportTargetAnnexure,
  label: string,
  amountINR: number | null,
  accountNumber?: string
): string {
  return [
    target,
    label.trim().toLowerCase().replace(/\s+/g, ' '),
    amountINR !== null ? amountINR.toFixed(2) : 'na',
    (accountNumber || '').trim().toLowerCase().replace(/\s+/g, ''),
  ].join('|');
}

function collectExistingFingerprints(existing?: AnnexureData): Set<string> {
  const set = new Set<string>();
  if (!existing) return set;
  existing.immovableProperties.forEach((r) =>
    set.add(candidateFingerprint('immovableProperties', r.propertyType, r.amountINR))
  );
  existing.bankBalances.forEach((r) =>
    set.add(candidateFingerprint('bankBalances', r.bankName, r.amountINR, r.accountNumber))
  );
  existing.annualIncomes.forEach((r) =>
    set.add(candidateFingerprint('annualIncomes', r.earnedBy || r.category, r.amountINR))
  );
  existing.educationLoans.forEach((r) =>
    set.add(candidateFingerprint('educationLoans', r.bankName, r.amountINR, r.accountNumber))
  );
  existing.familySavings.forEach((r) =>
    set.add(candidateFingerprint('familySavings', r.particulars || r.category, r.amountINR))
  );
  return set;
}

export function buildRowPayloadFromCandidate(
  cand: StructuredImportedCandidate
): Record<string, unknown> {
  const amt = cand.amountINR ?? 0;
  if (cand.targetAnnexure === 'immovableProperties') {
    return {
      propertyType: (cand.fields.propertyType || cand.primaryLabel).trim(),
      measurement: (cand.fields.measurement || '').trim(),
      address: (cand.fields.address || '').trim(),
      heldInNameOf: (cand.fields.heldInNameOf || '').trim(),
      relationshipWithApplicant: normalizeRelationshipLabel(cand.fields.relationshipWithApplicant),
      ownershipPercentage: cand.ownershipPercentage,
      amountINR: amt,
      importOrigin: 'txt_import_unverified',
    };
  }
  if (cand.targetAnnexure === 'bankBalances') {
    return {
      accountType: normalizeBankAccountType(cand.fields.accountType).value,
      bankName: (cand.fields.bankName || cand.primaryLabel).trim(),
      accountNumber: (cand.fields.accountNumber || '').trim(),
      ownershipPercentage: cand.ownershipPercentage,
      amountINR: amt,
      importOrigin: 'txt_import_unverified',
    };
  }
  if (cand.targetAnnexure === 'annualIncomes') {
    return {
      category: normalizeIncomeCategory(cand.fields.incomeCategory || cand.fields.assetCategory).value,
      earnedBy: (cand.fields.earnedBy || cand.primaryLabel).trim(),
      description: (cand.fields.description || '').trim(),
      amountINR: amt,
      importOrigin: 'txt_import_unverified',
    };
  }
  if (cand.targetAnnexure === 'educationLoans') {
    return {
      bankName: (cand.fields.bankName || cand.primaryLabel).trim(),
      accountNumber: (cand.fields.accountNumber || '').trim(),
      branch: (cand.fields.branch || '').trim(),
      loanHeldInNameOf: (cand.fields.loanHeldInNameOf || cand.fields.heldInNameOf || '').trim(),
      amountINR: amt,
      importOrigin: 'txt_import_unverified',
    };
  }
  const famCategory = normalizeFamilyCategory(cand.fields.assetCategory).value;
  const heldName = (cand.fields.heldInNameOf || '').trim();
  return {
    category: famCategory,
    particulars: (cand.fields.particulars || cand.primaryLabel).trim(),
    ...(famCategory === 'gold' && heldName ? { goldHeldInName: heldName } : {}),
    ...(famCategory === 'lic_policy' && heldName ? { licHeldInName: heldName } : {}),
    ownershipPercentage: cand.ownershipPercentage,
    amountINR: amt,
    importOrigin: 'txt_import_unverified',
  };
}

/**
 * Deterministic structured parser for local UTF-8 .txt statements covering Annexures I-V.
 * Never fabricates missing details and requires explicit CA review/acceptance before insertion.
 */
export function parseStructuredFinancialTextImport(
  rawText: string,
  sourceFileName: string = 'local-import.txt',
  existingAnnexures?: AnnexureData
): StructuredTxtImportResult {
  const disclaimer =
    'User-provided text import (UNVERIFIED). Never treated as authentic bank statements or supporting evidence. Review, edit, and verify against original documents before accepting.';

  if (!rawText || !rawText.trim()) {
    return {
      ok: false,
      fatalError: 'The provided text file is empty.',
      sourceFileName,
      parsedAt: new Date().toISOString(),
      candidates: [],
      globalWarnings: [],
      requiresCAConfirmation: true,
      disclaimer,
    };
  }

  for (const pattern of UNSAFE_PAYLOAD_PATTERNS) {
    if (pattern.test(rawText)) {
      return {
        ok: false,
        fatalError:
          'Rejected unsafe script, HTML, or formula-macro directive in imported text.',
        sourceFileName,
        parsedAt: new Date().toISOString(),
        candidates: [],
        globalWarnings: [],
        requiresCAConfirmation: true,
        disclaimer,
      };
    }
  }

  const lines = rawText.replace(/\r\n?/g, '\n').split('\n');
  const globalWarnings: string[] = [];
  const rawBlocks: Array<{
    sectionHint: ImportTargetAnnexure | null;
    pairs: Record<string, string>;
    rawKeyLabels: Record<string, string>;
    rawLines: string[];
  }> = [];

  let sectionMode: 'preamble' | 'annexure' | 'ignored' = 'preamble';
  let activeSection: ImportTargetAnnexure | null = null;
  let sawExplicitAnnexureSection = false;
  let currentFields: Record<string, string> = {};
  let currentRawKeyLabels: Record<string, string> = {};
  let currentRawLines: string[] = [];

  const flushBlock = () => {
    if (Object.keys(currentFields).length > 0) {
      rawBlocks.push({
        sectionHint: activeSection,
        pairs: currentFields,
        rawKeyLabels: currentRawKeyLabels,
        rawLines: currentRawLines,
      });
      currentFields = {};
      currentRawKeyLabels = {};
      currentRawLines = [];
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushBlock();
      continue;
    }
    if (/^[-=]{3,}$/.test(trimmed)) {
      flushBlock();
      continue;
    }

    // 1. Check explicit Annexure I-V section headers first (transitions out of preamble/ignored cleanly)
    const explicitAnnexure = parseAnnexureSectionHeader(trimmed);
    if (explicitAnnexure) {
      flushBlock();
      activeSection = explicitAnnexure;
      sectionMode = 'annexure';
      sawExplicitAnnexureSection = true;
      continue;
    }

    // 2. Check ignored non-annexure section headers (WARNING, CERTIFICATE DETAILS, EXPECTED CALCULATION CHECKS, etc.)
    if (isIgnoredSectionHeader(trimmed)) {
      flushBlock();
      activeSection = null;
      sectionMode = 'ignored';
      continue;
    }

    // Ignore everything inside warning/metadata/calculation-check/instruction sections until next Annexure header
    if (sectionMode === 'ignored') {
      continue;
    }

    if (trimmed.startsWith('#') || trimmed.startsWith('//')) {
      continue;
    }

    // 3. Entry N: delimiter inside an Annexure section splits blocks cleanly and ignores empty markers
    const entryCheck = isEntryMarkerLine(trimmed);
    if (entryCheck.isMarker) {
      flushBlock();
      if (!entryCheck.trailing) {
        continue;
      }
      // If trailing text exists after "Entry 1: ...", continue parsing the trailing portion below if key=val
    }

    // 4. Explicit "No education loan..." prose inside Annexure IV
    if (activeSection === 'educationLoans' && isNoLoanDescriptionLine(trimmed)) {
      currentRawLines.push(trimmed);
      continue;
    }

    // 5. Structured Key: Value or Key=Value lines
    const effectiveLine = entryCheck.isMarker && entryCheck.trailing ? entryCheck.trailing : trimmed;
    const kvMatch = effectiveLine.match(/^([A-Za-z][A-Za-z0-9\s()/._-]{1,48}?)\s*[:=]\s*(.*)$/);
    if (kvMatch) {
      const rawKey = kvMatch[1].trim();
      const rawVal = kvMatch[2].trim();
      const normKey = normalizeFieldKey(rawKey);
      const mappedKey = mapKeyAlias(normKey);

      if (mappedKey === 'section') {
        const nextSection = normalizeSectionToken(rawVal);
        if (nextSection) {
          flushBlock();
          activeSection = nextSection;
          sectionMode = 'annexure';
          sawExplicitAnnexureSection = true;
          currentFields.section = rawVal;
          currentRawKeyLabels.section = rawKey;
          currentRawLines.push(trimmed);
          continue;
        }
      }

      if (!rawVal) {
        // Blank value in a label line (never emit spurious error or fabricate value)
        continue;
      }

      if (mappedKey in currentFields) {
        // Repeated key signals start of a new adjacent record block
        flushBlock();
      }
      currentFields[mappedKey] = mappedKey === 'relationshipWithApplicant' ? normalizeRelationshipLabel(rawVal) : rawVal;
      currentRawKeyLabels[mappedKey] = rawKey;
      currentRawLines.push(trimmed);
      continue;
    }

    // Ignore uppercase document banner lines in preamble (e.g. "VISACERT STUDIO - TOURIST VISA FINANCIAL DETAILS")
    if (
      sectionMode === 'preamble' &&
      /^[A-Z0-9][A-Z0-9\s\-–—/().]+$/.test(trimmed) &&
      trimmed.length >= 6
    ) {
      continue;
    }

    globalWarnings.push(`Skipped unrecognized line: "${trimmed.slice(0, 80)}"`);
  }
  flushBlock();

  if (rawBlocks.length > MAX_IMPORT_BLOCKS) {
    globalWarnings.push(`Truncated import to the first ${MAX_IMPORT_BLOCKS} records.`);
  }

  const seenFingerprints = collectExistingFingerprints(existingAnnexures);
  const candidates: StructuredImportedCandidate[] = [];
  let sawExplicitNoLoan = false;
  let skippedZeroValueCount = 0;

  rawBlocks.slice(0, MAX_IMPORT_BLOCKS).forEach((blk) => {
    const f = { ...blk.pairs };
    const warnings: string[] = [];

    // Drop pure non-annexure metadata blocks from headerless preambles
    const nonSectionKeys = Object.keys(f).filter((k) => k !== 'section');
    if (
      !blk.sectionHint &&
      nonSectionKeys.length > 0 &&
      nonSectionKeys.every((k) => NON_ANNEXURE_METADATA_KEYS.has(k))
    ) {
      return;
    }

    let target: ImportTargetAnnexure | null = f.section
      ? normalizeSectionToken(f.section)
      : blk.sectionHint;

    let sectionAmbiguous = false;
    if (!target) {
      if (f.propertyType || f.measurement) target = 'immovableProperties';
      else if (f.educationLoanFacility || f.loanHeldInNameOf || f.branch) target = 'educationLoans';
      else if (f.incomeCategory || f.earnedBy) target = 'annualIncomes';
      else if (f.accountType || f.bankName || f.accountNumber) target = 'bankBalances';
      else if (f.assetCategory || f.particulars) target = 'familySavings';
    }

    if (!target) {
      // Never convert blocks with no financial cues and no numeric amount into empty familySavings entries
      const parsedFallbackAmt = parseAmountNumeric(f.amountINR);
      if (parsedFallbackAmt === null && !hasMeaningfulIdentifyingField(null, f)) {
        return;
      }
      target = 'familySavings';
      sectionAmbiguous = true;
      warnings.push('Ambiguous annexure section — review and select the intended Annexure before accepting.');
    }

    // Enforce explicit Education Loan Facility rules (Annexure IV)
    if (target === 'educationLoans') {
      if (isNegativeLoanFlag(f.educationLoanFacility)) {
        sawExplicitNoLoan = true;
        const parsedLoanAmt = parseAmountNumeric(f.amountINR);
        if (f.bankName || (parsedLoanAmt !== null && parsedLoanAmt > 0)) {
          globalWarnings.push(
            'Annexure IV specifies "Education Loan Facility: No" — loan details in that block were ignored.'
          );
        } else {
          globalWarnings.push(
            'Annexure IV marked "Education Loan Facility: No" — no education loan candidate created.'
          );
        }
        return;
      }

      const hasLoanDetails = Boolean(
        f.bankName || f.accountNumber || f.branch || f.loanHeldInNameOf || f.heldInNameOf || f.amountINR
      );
      if (!hasLoanDetails) {
        if (isPositiveLoanFlag(f.educationLoanFacility)) {
          globalWarnings.push(
            'Education Loan Facility is marked Yes, but no loan record with meaningful details was provided.'
          );
        }
        return;
      }
    }

    // Drop empty blocks with no meaningful financial fields and no amount
    if (!f.amountINR && !hasMeaningfulIdentifyingField(target, f)) {
      return;
    }

    const parsedAmt = parseAmountNumeric(f.amountINR);
    if (parsedAmt !== null && parsedAmt <= 0) {
      skippedZeroValueCount += 1;
      const zeroLabel =
        f.propertyType || f.bankName || f.earnedBy || f.particulars || f.assetCategory || 'Unnamed entry';
      globalWarnings.push(
        `Skipped zero-value entry ("${zeroLabel}") — Amount INR must be greater than zero.`
      );
      return;
    }

    if (f.amountINR && parsedAmt === null) {
      warnings.push(`Malformed Amount INR value "${f.amountINR}".`);
    } else if (!f.amountINR) {
      warnings.push('Amount INR not specified — enter a verified amount before accepting.');
    }

    const ownershipParsed = parseOwnershipNumeric(f.ownershipShare);
    if (ownershipParsed.invalid) {
      warnings.push(ownershipParsed.invalid);
    } else if (
      (target === 'immovableProperties' || target === 'bankBalances' || target === 'familySavings') &&
      ownershipParsed.value === undefined
    ) {
      warnings.push('Ownership Share not specified — confirm actual ownership % (not invented).');
    }

    // Warn transparently about fields parsed in text that are not separate columns in this annexure's table schema
    const supportedKeys = SCHEMA_SUPPORTED_KEYS[target];
    const unsupportedLabels = Object.keys(f)
      .filter((k) => !supportedKeys.has(k) && !NON_ANNEXURE_METADATA_KEYS.has(k))
      .map((k) => blk.rawKeyLabels[k] || k);
    if (target === 'familySavings') {
      const famCat = normalizeFamilyCategory(f.assetCategory).value;
      if (f.heldInNameOf && famCat !== 'gold' && famCat !== 'lic_policy') {
        unsupportedLabels.push(blk.rawKeyLabels.heldInNameOf || 'Held In Name Of');
      }
    }
    if (unsupportedLabels.length > 0) {
      warnings.push(
        `Field(s) unsupported by ${target} table schema (${unsupportedLabels.join(', ')}) — preserved in preview only.`
      );
    }

    let categoryAmbiguous = false;
    if (target === 'immovableProperties') {
      if (!f.propertyType) warnings.push('Property Type not specified.');
      if (!f.measurement) warnings.push('Measurement not specified.');
      if (!f.address) warnings.push('Address not specified.');
      if (!f.heldInNameOf) warnings.push('Held In Name Of not specified.');
      if (!f.relationshipWithApplicant) warnings.push('Relationship not specified.');
    } else if (target === 'bankBalances') {
      if (!f.accountNumber) warnings.push('Account / FDR Reference not provided.');
      if (normalizeBankAccountType(f.accountType).ambiguous) {
        categoryAmbiguous = true;
        warnings.push('Account Type missing or ambiguous — verify before accepting.');
      }
    } else if (target === 'annualIncomes') {
      if (normalizeIncomeCategory(f.incomeCategory).ambiguous) {
        categoryAmbiguous = true;
        warnings.push('Income Category missing or ambiguous — verify before accepting.');
      }
    } else if (target === 'educationLoans') {
      if (!f.accountNumber) warnings.push('Loan Account Reference not provided.');
      warnings.push('Education loan remains quarantined ([Pending CA Review]) and excluded from Net Worth.');
    } else if (target === 'familySavings') {
      if (normalizeFamilyCategory(f.assetCategory).ambiguous) {
        categoryAmbiguous = true;
        warnings.push('Asset Category missing or ambiguous — verify before accepting.');
      }
    }

    const candIndex = candidates.length + 1;
    const primaryLabel =
      target === 'immovableProperties'
        ? f.propertyType || f.address || `Property ${candIndex}`
        : target === 'bankBalances'
          ? f.bankName || `Bank Account ${candIndex}`
          : target === 'annualIncomes'
            ? f.earnedBy || f.incomeCategory || `Income ${candIndex}`
            : target === 'educationLoans'
              ? f.bankName || `Education Loan ${candIndex}`
              : f.particulars || f.assetCategory || `Asset ${candIndex}`;

    const secondaryParts = [
      f.measurement,
      f.address,
      f.heldInNameOf ? `Held in: ${f.heldInNameOf}` : '',
      f.relationshipWithApplicant ? `Relationship: ${f.relationshipWithApplicant}` : '',
      f.accountNumber ? `Ref: ${f.accountNumber}` : '',
      f.branch ? `Branch: ${f.branch}` : '',
      f.loanHeldInNameOf ? `Borrower: ${f.loanHeldInNameOf}` : '',
      f.incomeCategory ? `Category: ${f.incomeCategory}` : '',
      f.description,
      f.assetCategory ? `Category: ${f.assetCategory}` : '',
    ].filter(Boolean);

    const fp = candidateFingerprint(target, primaryLabel, parsedAmt, f.accountNumber);
    const isDuplicate = parsedAmt !== null && seenFingerprints.has(fp);
    if (isDuplicate) {
      warnings.push('Potential duplicate entry detected (matches existing or earlier imported row).');
    } else if (parsedAmt !== null) {
      seenFingerprints.add(fp);
    }

    const isAmbiguous =
      sectionAmbiguous ||
      categoryAmbiguous ||
      parsedAmt === null ||
      Boolean(ownershipParsed.invalid);

    const candidate: StructuredImportedCandidate = {
      id: `txt-cand-${candIndex}`,
      targetAnnexure: target,
      primaryLabel,
      secondaryDetail: secondaryParts.join(' • ') || `From ${sourceFileName}`,
      amountINR: parsedAmt,
      ownershipPercentage: ownershipParsed.value,
      fields: f,
      warnings,
      validationErrors: [],
      isAmbiguous,
      isDuplicate,
      selected: false,
      importOrigin: 'txt_import_unverified',
      rawBlock: blk.rawLines.join('\n'),
    };

    if (ownershipParsed.invalid) {
      candidate.validationErrors.push(ownershipParsed.invalid);
    }
    candidate.validationErrors.push(...validateStructuredCandidateWithZod(candidate));
    candidate.selected =
      candidate.validationErrors.length === 0 && !candidate.isDuplicate && !candidate.isAmbiguous;
    candidates.push(candidate);
  });

  if (candidates.length === 0 && !sawExplicitNoLoan && skippedZeroValueCount === 0 && !sawExplicitAnnexureSection) {
    return {
      ok: false,
      fatalError:
        'No structured financial blocks found. Use "Label: Value" format inside Annexure sections (e.g., Property Type, Bank Name, Amount INR).',
      sourceFileName,
      parsedAt: new Date().toISOString(),
      candidates: [],
      globalWarnings,
      requiresCAConfirmation: true,
      disclaimer,
    };
  }

  return {
    ok: true,
    sourceFileName,
    parsedAt: new Date().toISOString(),
    candidates,
    globalWarnings,
    requiresCAConfirmation: true,
    disclaimer,
  };
}

export interface ExtractedRowCandidate {
  id: string;
  targetAnnexure: 'immovableProperties' | 'bankBalances' | 'annualIncomes' | 'familySavings';
  label: string;
  secondaryDetail: string;
  amountINR: number;
  confidence: 'high' | 'medium' | 'manual_verify';
  sourceLine: string;
}

export interface LocalExtractionResult {
  sourceFileName: string;
  extractedAt: string;
  candidates: ExtractedRowCandidate[];
  requiresCAConfirmation: true;
  disclaimer: string;
}

/**
 * Deterministic local parser for bank/valuation CSV or plain-text statement excerpts.
 * Never transmits files externally.
 */
export function extractCandidateFinancialRowsFromText(
  rawText: string,
  sourceFileName: string = 'local-statement.txt'
): LocalExtractionResult {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const candidates: ExtractedRowCandidate[] = [];

  lines.forEach((line, idx) => {
    // Match lines containing an INR number (supports comma-separated numbers like 12,50,000 or 850000.50)
    const amountMatch = line.match(/(?:INR|Rs\.?|₹)?\s*(\d[\d,]*(?:\.\d{1,2})?)\s*$/i)
      || line.match(/,\s*(\d[\d,]*(?:\.\d{1,2})?)/);

    if (!amountMatch) return;

    const cleanNum = Number(amountMatch[1].replace(/,/g, ''));
    if (!Number.isFinite(cleanNum) || cleanNum <= 0) return;

    const lower = line.toLowerCase();
    let targetAnnexure: ExtractedRowCandidate['targetAnnexure'] = 'bankBalances';
    if (lower.includes('flat') || lower.includes('plot') || lower.includes('land') || lower.includes('property') || lower.includes('house')) {
      targetAnnexure = 'immovableProperties';
    } else if (lower.includes('salary') || lower.includes('itr') || lower.includes('income') || lower.includes('rent')) {
      targetAnnexure = 'annualIncomes';
    } else if (lower.includes('gold') || lower.includes('lic') || lower.includes('pf') || lower.includes('epf') || lower.includes('share') || lower.includes('mutual')) {
      targetAnnexure = 'familySavings';
    }

    const label = line
      .replace(amountMatch[0], '')
      .replace(/[,|;]+$/g, '')
      .trim() || `Statement Line ${idx + 1}`;

    candidates.push({
      id: `ocr-cand-${idx + 1}`,
      targetAnnexure,
      label: label.slice(0, 80),
      secondaryDetail: `Extracted from ${sourceFileName}`,
      amountINR: cleanNum,
      confidence: cleanNum > 0 && label.length > 3 ? 'medium' : 'manual_verify',
      sourceLine: line.slice(0, 140),
    });
  });

  return {
    sourceFileName,
    extractedAt: new Date().toISOString(),
    candidates,
    requiresCAConfirmation: true,
    disclaimer:
      'Local extraction preview only. Every amount and classification must be independently verified and confirmed by the Chartered Accountant against original supporting documents.',
  };
}
