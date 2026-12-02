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
  if (/annexure\s*(?:3|iii)\b|annual\s*income/.test(s)) return 'annualIncomes';
  if (/annexure\s*(?:4|iv)\b|education\s*loan/.test(s)) return 'educationLoans';
  if (/annexure\s*(?:5|v)\b|family\s*saving|investment|gold|lic|pf/.test(s)) return 'familySavings';
  return null;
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
      return 'amountINR';
    case 'account_type':
      return 'accountType';
    case 'bank_name':
    case 'bank':
      return 'bankName';
    case 'account_reference':
    case 'account_ref':
    case 'account_number':
    case 'account_no':
      return 'accountNumber';
    case 'branch':
      return 'branch';
    case 'loan_held_in_name_of':
    case 'borrower':
      return 'loanHeldInNameOf';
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
    (accountNumber || '').trim().toLowerCase(),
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
      relationshipWithApplicant: (cand.fields.relationshipWithApplicant || '').trim(),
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
  return {
    category: normalizeFamilyCategory(cand.fields.assetCategory).value,
    particulars: (cand.fields.particulars || cand.primaryLabel).trim(),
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
  const rawBlocks: Array<{ sectionHint: ImportTargetAnnexure | null; pairs: Record<string, string>; rawLines: string[] }> = [];

  let activeSection: ImportTargetAnnexure | null = null;
  let currentFields: Record<string, string> = {};
  let currentRawLines: string[] = [];

  const flushBlock = () => {
    if (Object.keys(currentFields).length > 0) {
      rawBlocks.push({
        sectionHint: activeSection,
        pairs: currentFields,
        rawLines: currentRawLines,
      });
      currentFields = {};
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
    if (trimmed.startsWith('#') || trimmed.startsWith('//')) {
      const stripped = trimmed.replace(/^[#/[\]]+|[\]]+$/g, '').trim();
      const hdrSection = normalizeSectionToken(stripped);
      if (hdrSection) {
        flushBlock();
        activeSection = hdrSection;
      }
      continue;
    }

    // Standalone bracket/heading line such as "[Annexure II]" or "Annexure I: Immovable Property"
    if (/^\[[^\]]+\]$/.test(trimmed)) {
      const hdrSection = normalizeSectionToken(trimmed.slice(1, -1));
      if (hdrSection) {
        flushBlock();
        activeSection = hdrSection;
        continue;
      }
    }

    const kvMatch = trimmed.match(/^([A-Za-z][A-Za-z0-9\s()/._-]{1,48}?)\s*[:=]\s*(.+)$/);
    if (kvMatch) {
      const rawKey = kvMatch[1];
      const rawVal = kvMatch[2].trim();
      const mappedKey = mapKeyAlias(normalizeFieldKey(rawKey));

      if (mappedKey === 'section') {
        const nextSection = normalizeSectionToken(rawVal);
        if (nextSection) {
          flushBlock();
          activeSection = nextSection;
          currentFields.section = rawVal;
          currentRawLines.push(trimmed);
          continue;
        }
      }

      // If line is e.g. "Annexure I: Immovable Property" (heading, not a propertyType key)
      if (/^annexure\s*(?:1|2|3|4|5|i|ii|iii|iv|v)\b/i.test(rawKey)) {
        const hdrSection = normalizeSectionToken(`${rawKey} ${rawVal}`);
        if (hdrSection) {
          flushBlock();
          activeSection = hdrSection;
          continue;
        }
      }

      if (mappedKey in currentFields) {
        // Repeated key signals start of a new adjacent record block
        flushBlock();
      }
      currentFields[mappedKey] = rawVal;
      currentRawLines.push(trimmed);
      continue;
    }

    const standaloneHeading = normalizeSectionToken(trimmed);
    if (standaloneHeading) {
      flushBlock();
      activeSection = standaloneHeading;
      continue;
    }

    globalWarnings.push(`Skipped unrecognized line: "${trimmed.slice(0, 80)}"`);
  }
  flushBlock();

  if (rawBlocks.length === 0) {
    return {
      ok: false,
      fatalError:
        'No structured financial blocks found. Use "Label: Value" format (e.g., Property Type, Bank Name, Amount INR).',
      sourceFileName,
      parsedAt: new Date().toISOString(),
      candidates: [],
      globalWarnings,
      requiresCAConfirmation: true,
      disclaimer,
    };
  }

  if (rawBlocks.length > MAX_IMPORT_BLOCKS) {
    globalWarnings.push(`Truncated import to the first ${MAX_IMPORT_BLOCKS} records.`);
  }

  const seenFingerprints = collectExistingFingerprints(existingAnnexures);
  const candidates: StructuredImportedCandidate[] = [];

  rawBlocks.slice(0, MAX_IMPORT_BLOCKS).forEach((blk, idx) => {
    const f = { ...blk.pairs };
    const warnings: string[] = [];

    let target: ImportTargetAnnexure | null = f.section
      ? normalizeSectionToken(f.section)
      : blk.sectionHint;

    if (!target) {
      if (f.propertyType || f.measurement) target = 'immovableProperties';
      else if (f.loanHeldInNameOf || f.branch) target = 'educationLoans';
      else if (f.incomeCategory || f.earnedBy) target = 'annualIncomes';
      else if (f.accountType || f.bankName || f.accountNumber) target = 'bankBalances';
      else if (f.assetCategory || f.particulars) target = 'familySavings';
    }

    if (!target) {
      target = 'familySavings';
      warnings.push('Ambiguous annexure section — review and select the intended Annexure before accepting.');
    }

    const parsedAmt = parseAmountNumeric(f.amountINR);
    if (f.amountINR && parsedAmt === null) {
      warnings.push(`Malformed Amount INR value "${f.amountINR}".`);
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

    if (target === 'immovableProperties') {
      if (!f.measurement) warnings.push('Measurement not specified.');
      if (!f.address) warnings.push('Address not specified.');
      if (!f.relationshipWithApplicant) warnings.push('Relationship not specified.');
    } else if (target === 'bankBalances') {
      if (!f.accountNumber) warnings.push('Account Reference not provided.');
      if (normalizeBankAccountType(f.accountType).ambiguous) {
        warnings.push('Account Type missing or ambiguous — verify before accepting.');
      }
    } else if (target === 'annualIncomes') {
      if (normalizeIncomeCategory(f.incomeCategory).ambiguous) {
        warnings.push('Income Category missing or ambiguous — verify before accepting.');
      }
    } else if (target === 'educationLoans') {
      if (!f.accountNumber) warnings.push('Loan Account Reference not provided.');
      warnings.push('Education loan remains quarantined ([Pending CA Review]) and excluded from Net Worth.');
    } else if (target === 'familySavings') {
      if (normalizeFamilyCategory(f.assetCategory).ambiguous) {
        warnings.push('Asset Category missing or ambiguous — verify before accepting.');
      }
    }

    const primaryLabel =
      target === 'immovableProperties'
        ? f.propertyType || f.address || `Property ${idx + 1}`
        : target === 'bankBalances'
          ? f.bankName || `Bank Account ${idx + 1}`
          : target === 'annualIncomes'
            ? f.earnedBy || f.incomeCategory || `Income ${idx + 1}`
            : target === 'educationLoans'
              ? f.bankName || `Education Loan ${idx + 1}`
              : f.particulars || f.assetCategory || `Asset ${idx + 1}`;

    const secondaryParts = [
      f.measurement,
      f.address,
      f.heldInNameOf ? `Held in: ${f.heldInNameOf}` : '',
      f.accountNumber ? `Ref: ${f.accountNumber}` : '',
      f.branch ? `Branch: ${f.branch}` : '',
      f.incomeCategory ? `Category: ${f.incomeCategory}` : '',
      f.assetCategory ? `Category: ${f.assetCategory}` : '',
    ].filter(Boolean);

    const fp = candidateFingerprint(target, primaryLabel, parsedAmt, f.accountNumber);
    const isDuplicate = parsedAmt !== null && seenFingerprints.has(fp);
    if (isDuplicate) {
      warnings.push('Potential duplicate entry detected (matches existing or earlier imported row).');
    } else if (parsedAmt !== null) {
      seenFingerprints.add(fp);
    }

    const candidate: StructuredImportedCandidate = {
      id: `txt-cand-${idx + 1}`,
      targetAnnexure: target,
      primaryLabel,
      secondaryDetail: secondaryParts.join(' • ') || `From ${sourceFileName}`,
      amountINR: parsedAmt,
      ownershipPercentage: ownershipParsed.value,
      fields: f,
      warnings,
      validationErrors: [],
      isDuplicate,
      selected: false,
      importOrigin: 'txt_import_unverified',
      rawBlock: blk.rawLines.join('\n').slice(0, 400),
    };

    if (ownershipParsed.invalid) {
      candidate.validationErrors.push(ownershipParsed.invalid);
    }
    candidate.validationErrors.push(...validateStructuredCandidateWithZod(candidate));
    candidate.selected = candidate.validationErrors.length === 0 && !candidate.isDuplicate;
    candidates.push(candidate);
  });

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
